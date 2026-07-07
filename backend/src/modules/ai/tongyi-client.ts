import { HttpError } from '../../shared/errors.js';
import { parseJsonText } from './gemini-client.js';

interface TongyiChoice {
  readonly message?: {
    readonly content?: string;
  };
}

interface TongyiResponse {
  readonly choices?: TongyiChoice[];
}

export interface TongyiClientOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
}

export class TongyiClient {
  private readonly fetcher: typeof fetch;

  constructor(private readonly options: TongyiClientOptions) {
    this.fetcher = options.fetch ?? fetch;
  }

  async generateJson(prompt: string): Promise<unknown> {
    const url = new URL(`${this.options.baseUrl.replace(/\/+$/, '')}/chat/completions`);
    const payload = await postTongyiJson(this.fetcher, url, this.options.apiKey, {
      model: this.options.model,
      messages: [
        {
          role: 'system',
          content: 'You are a content strategy assistant. Return only valid JSON that matches the requested schema.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: {
        type: 'json_object'
      },
      temperature: 0.7
    });

    const text = payload.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      throw new HttpError(502, 'Tongyi returned empty content');
    }

    return parseJsonText(text);
  }
}

async function postTongyiJson(fetcher: typeof fetch, url: URL, apiKey: string, body: unknown): Promise<TongyiResponse> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new HttpError(502, `Tongyi request failed before response: ${String(error)}`);
  }

  if (!response.ok) {
    throw new HttpError(502, `Tongyi request failed with status ${response.status}: ${sanitizeErrorText(await response.text())}`);
  }

  try {
    return (await response.json()) as TongyiResponse;
  } catch (error) {
    throw new HttpError(502, `Tongyi response is not valid JSON: ${String(error)}`);
  }
}

function sanitizeErrorText(value: string): string {
  return value.replace(/\s+/g, ' ').slice(0, 500);
}
