export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientConfig {
  useMock: boolean;
  baseUrl: string;
}

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

const DEFAULT_API_BASE_URL = '';

export const apiClientConfig: ApiClientConfig = {
  useMock: readMockFlag(import.meta.env.VITE_USE_MOCK),
  baseUrl: import.meta.env.VITE_API_BASE_URL?.trim() ?? DEFAULT_API_BASE_URL
};

export class ApiClient {
  constructor(readonly config: ApiClientConfig) {}

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    if (this.config.useMock) {
      throw new Error(`API request is disabled in mock mode. Path: ${path}`);
    }

    if (!this.config.baseUrl) {
      throw new Error(`API base URL is required when VITE_USE_MOCK=false. Path: ${path}`);
    }

    const method = options.method ?? 'GET';
    const url = buildUrl(this.config.baseUrl, path);
    const headers = {
      Accept: 'application/json',
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers
    };

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal
      });
    } catch (error) {
      throw new Error(`API request failed before response. Method: ${method}. URL: ${url}. Detail: ${String(error)}`);
    }

    if (!response.ok) {
      const detail = await readResponseText(response);
      throw new Error(`API request failed. Method: ${method}. URL: ${url}. Status: ${response.status}. Detail: ${detail}`);
    }

    if (response.status === 204) return null as T;

    try {
      return (await response.json()) as T;
    } catch (error) {
      throw new Error(`API response is not valid JSON. Method: ${method}. URL: ${url}. Detail: ${String(error)}`);
    }
  }
}

export const apiClient = new ApiClient(apiClientConfig);

export function isMockApiMode() {
  return apiClientConfig.useMock;
}

function readMockFlag(value: string | undefined) {
  if (value === undefined || value.trim() === '') return true;
  return value.trim().toLowerCase() !== 'false';
}

function buildUrl(baseUrl: string, path: string) {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

async function readResponseText(response: Response) {
  try {
    const text = await response.text();
    return text.slice(0, 500);
  } catch (error) {
    return `Failed to read response body: ${String(error)}`;
  }
}

