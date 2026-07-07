import { HttpError } from '../../shared/errors.js';
import net from 'node:net';
import tls from 'node:tls';

interface GeminiPart {
  readonly text?: string;
}

interface GeminiCandidate {
  readonly content?: {
    readonly parts?: GeminiPart[];
  };
}

interface GeminiResponse {
  readonly candidates?: GeminiCandidate[];
}

export interface GeminiClientOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly proxyUrl?: string;
  readonly fetch?: typeof fetch;
}

export class GeminiClient {
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: GeminiClientOptions) {
    this.fetcher = options.fetch ?? fetch;
  }

  async generateJson(prompt: string): Promise<unknown> {
    const url = new URL(`${this.options.baseUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(this.options.model)}:generateContent`);
    url.searchParams.set('key', this.options.apiKey);

    const requestBody = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7
      }
    };

    const payload = this.options.proxyUrl
      ? ((await postJsonThroughHttpProxy(url, requestBody, this.options.proxyUrl)) as GeminiResponse)
      : await postJsonWithFetch(this.fetcher, url, requestBody);

    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? '';
    if (!text) {
      throw new HttpError(502, 'Gemini returned empty content');
    }

    return parseJsonText(text);
  }
}

async function postJsonWithFetch(fetcher: typeof fetch, url: URL, body: unknown): Promise<GeminiResponse> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new HttpError(502, `Gemini request failed before response: ${String(error)}`);
  }

  if (!response.ok) {
    throw new HttpError(502, `Gemini request failed with status ${response.status}: ${sanitizeErrorText(await response.text())}`);
  }

  return (await response.json()) as GeminiResponse;
}

function postJsonThroughHttpProxy(targetUrl: URL, body: unknown, proxyUrl: string): Promise<unknown> {
  const proxy = new URL(proxyUrl);
  if (proxy.protocol !== 'http:') {
    throw new HttpError(500, 'AI_HTTP_PROXY only supports http proxy URLs');
  }

  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const proxySocket = net.connect(Number(proxy.port || 80), proxy.hostname);
    const timeout = setTimeout(() => {
      proxySocket.destroy();
      reject(new HttpError(502, 'Gemini proxy request timed out before response'));
    }, 30000);

    proxySocket.once('error', (error) => {
      clearTimeout(timeout);
      reject(new HttpError(502, `Gemini proxy connection failed: ${error.message}`));
    });

    proxySocket.once('connect', () => {
      proxySocket.write(`CONNECT ${targetUrl.hostname}:443 HTTP/1.1\r\nHost: ${targetUrl.hostname}:443\r\n\r\n`);
    });

    let connectHeader = Buffer.alloc(0);
    const handleConnectData = (chunk: Buffer) => {
      connectHeader = Buffer.concat([connectHeader, chunk]);
      const headerEnd = connectHeader.indexOf('\r\n\r\n');
      if (headerEnd === -1) return;

      proxySocket.off('data', handleConnectData);
      const headerText = connectHeader.subarray(0, headerEnd).toString('latin1');
      if (!headerText.startsWith('HTTP/1.1 200') && !headerText.startsWith('HTTP/1.0 200')) {
        clearTimeout(timeout);
        proxySocket.destroy();
        reject(new HttpError(502, 'Gemini proxy tunnel failed'));
        return;
      }

      const remainder = connectHeader.subarray(headerEnd + 4);
      const secureSocket = tls.connect({
        socket: proxySocket,
        servername: targetUrl.hostname
      });

      const responseChunks: Buffer[] = [];
      secureSocket.once('secureConnect', () => {
        const path = `${targetUrl.pathname}${targetUrl.search}`;
        secureSocket.write(
          [
            `POST ${path} HTTP/1.1`,
            `Host: ${targetUrl.hostname}`,
            'Content-Type: application/json',
            `Content-Length: ${Buffer.byteLength(payload)}`,
            'Connection: close',
            '',
            payload
          ].join('\r\n')
        );
      });
      secureSocket.on('data', (data) => responseChunks.push(data));
      if (remainder.length > 0) responseChunks.push(remainder);
      secureSocket.once('error', (error) => {
        clearTimeout(timeout);
        reject(new HttpError(502, `Gemini TLS request failed: ${error.message}`));
      });
      secureSocket.once('end', () => {
        clearTimeout(timeout);
        try {
          resolve(parseProxyHttpResponse(Buffer.concat(responseChunks)));
        } catch (error) {
          reject(error);
        }
      });
    };

    proxySocket.on('data', handleConnectData);
  });
}

function parseProxyHttpResponse(response: Buffer): unknown {
  const headerEnd = response.indexOf('\r\n\r\n');
  if (headerEnd === -1) {
    throw new HttpError(502, 'Gemini response is missing HTTP headers');
  }

  const headerText = response.subarray(0, headerEnd).toString('latin1');
  const [statusLine = '', ...headerLines] = headerText.split('\r\n');
  const statusMatch = statusLine.match(/^HTTP\/\d(?:\.\d)?\s+(\d+)/);
  const status = statusMatch ? Number.parseInt(statusMatch[1], 10) : 0;
  const headers = new Map<string, string>();
  for (const line of headerLines) {
    const separatorIndex = line.indexOf(':');
    if (separatorIndex <= 0) continue;
    headers.set(line.slice(0, separatorIndex).trim().toLowerCase(), line.slice(separatorIndex + 1).trim().toLowerCase());
  }

  const bodyBuffer = decodeHttpBody(headers, response.subarray(headerEnd + 4));
  if (status < 200 || status >= 300) {
    throw new HttpError(502, `Gemini request failed with status ${status}: ${sanitizeErrorText(bodyBuffer.toString('utf8'))}`);
  }

  try {
    return JSON.parse(bodyBuffer.toString('utf8')) as unknown;
  } catch (error) {
    throw new HttpError(502, `Gemini response is not valid JSON: ${String(error)}`);
  }
}

function sanitizeErrorText(value: string): string {
  return value.replace(/\s+/g, ' ').slice(0, 500);
}

function decodeHttpBody(headers: Map<string, string>, body: Buffer): Buffer {
  if (headers.get('transfer-encoding') !== 'chunked') {
    return body;
  }

  const chunks: Buffer[] = [];
  let offset = 0;
  while (offset < body.length) {
    const lineEnd = body.indexOf('\r\n', offset);
    if (lineEnd === -1) break;
    const sizeText = body.subarray(offset, lineEnd).toString('ascii').split(';')[0] ?? '0';
    const size = Number.parseInt(sizeText, 16);
    if (!Number.isFinite(size) || size < 0) break;
    offset = lineEnd + 2;
    if (size === 0) break;
    chunks.push(body.subarray(offset, offset + size));
    offset += size + 2;
  }
  return Buffer.concat(chunks);
}

export function parseJsonText(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const matched = trimmed.match(/\{[\s\S]*\}/);
    if (!matched) {
      throw new HttpError(502, '模型返回格式异常，请重新生成');
    }

    try {
      return JSON.parse(matched[0]);
    } catch {
      throw new HttpError(502, '模型返回格式异常，请重新生成');
    }
  }
}
