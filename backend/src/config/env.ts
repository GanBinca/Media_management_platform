import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface BackendEnv {
  readonly nodeEnv: string;
  readonly port: number;
  readonly databaseUrl: string;
  readonly jwtSecret: string;
  readonly tokenEncryptionKey: string;
  readonly frontendUrl: string;
  readonly apiBaseUrl: string;
  readonly douyinClientKey: string;
  readonly douyinClientSecret: string;
  readonly douyinAuthScopes: string;
  readonly douyinEnterpriseEnabled: boolean;
  readonly aiProvider: AiProvider;
  readonly aiApiKey: string;
  readonly aiModel: string;
  readonly aiBaseUrl: string;
  readonly aiHttpProxy: string;
  readonly aiFeatureEnabled: boolean;
  readonly aiDailyLimitPerUser: number;
}

export type AiProvider = 'gemini' | 'tongyi';

const DEFAULT_PORT = 3000;
const DEFAULT_AI_PROVIDER: AiProvider = 'tongyi';
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_TONGYI_MODEL = 'qwen-plus';
const DEFAULT_TONGYI_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const DEFAULT_AI_DAILY_LIMIT_PER_USER = 20;

loadLocalEnvFile();

export function loadEnv(): BackendEnv {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const portValue = process.env.PORT ?? String(DEFAULT_PORT);
  const port = Number.parseInt(portValue, 10);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${portValue}`);
  }

  const databaseUrl = readEnv('DATABASE_URL', nodeEnv);
  const jwtSecret = readEnv('JWT_SECRET', nodeEnv);
  const tokenEncryptionKey = readEnv('TOKEN_ENCRYPTION_KEY', nodeEnv);
  const frontendUrl = readEnv('FRONTEND_URL', nodeEnv);
  const apiBaseUrl = readEnv('API_BASE_URL', nodeEnv);
  const douyinClientKey = readEnv('DOUYIN_CLIENT_KEY', nodeEnv, false);
  const douyinClientSecret = readEnv('DOUYIN_CLIENT_SECRET', nodeEnv, false);
  const douyinAuthScopes = readEnv('DOUYIN_AUTH_SCOPES', nodeEnv, false) || 'user_info,video.create,video.upload';
  const douyinEnterpriseEnabled = readBooleanEnv('DOUYIN_ENTERPRISE_ENABLED', false);
  const aiProvider = readAiProvider(readEnv('AI_PROVIDER', nodeEnv, false) || DEFAULT_AI_PROVIDER);
  const aiApiKey = readEnv('AI_API_KEY', nodeEnv, false);
  const aiModel = readEnv('AI_MODEL', nodeEnv, false) || getDefaultAiModel(aiProvider);
  const aiBaseUrl = readEnv('AI_BASE_URL', nodeEnv, false) || getDefaultAiBaseUrl(aiProvider);
  const aiHttpProxy = readEnv('AI_HTTP_PROXY', nodeEnv, false);
  const aiFeatureEnabled = readBooleanEnv('AI_FEATURE_ENABLED', false);
  const aiDailyLimitPerUser = readPositiveIntegerEnv('AI_DAILY_LIMIT_PER_USER', DEFAULT_AI_DAILY_LIMIT_PER_USER);

  return {
    nodeEnv,
    port,
    databaseUrl,
    jwtSecret,
    tokenEncryptionKey,
    frontendUrl,
    apiBaseUrl,
    douyinClientKey,
    douyinClientSecret,
    douyinAuthScopes,
    douyinEnterpriseEnabled,
    aiProvider,
    aiApiKey,
    aiModel,
    aiBaseUrl,
    aiHttpProxy,
    aiFeatureEnabled,
    aiDailyLimitPerUser
  };
}

function readAiProvider(value: string): AiProvider {
  if (value === 'gemini' || value === 'tongyi') {
    return value;
  }
  throw new Error(`Unsupported AI_PROVIDER value: ${value}`);
}

function getDefaultAiModel(provider: AiProvider): string {
  return provider === 'tongyi' ? DEFAULT_TONGYI_MODEL : DEFAULT_GEMINI_MODEL;
}

function getDefaultAiBaseUrl(provider: AiProvider): string {
  return provider === 'tongyi' ? DEFAULT_TONGYI_BASE_URL : DEFAULT_GEMINI_BASE_URL;
}

function readEnv(name: keyof NodeJS.ProcessEnv, nodeEnv: string, requiredInProduction = true): string {
  const value = process.env[name];

  if (value && value.trim().length > 0) {
    return value.trim();
  }

  if (nodeEnv === 'production' && requiredInProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return '';
}

function readBooleanEnv(name: keyof NodeJS.ProcessEnv, defaultValue: boolean): boolean {
  const value = process.env[name]?.trim().toLowerCase();
  if (!value) return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(value);
}

function readPositiveIntegerEnv(name: keyof NodeJS.ProcessEnv, defaultValue: number): number {
  const value = process.env[name]?.trim();
  if (!value) return defaultValue;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name} value: ${value}`);
  }
  return parsed;
}

function loadLocalEnvFile(): void {
  for (const envPath of getCandidateEnvPaths()) {
    if (!existsSync(envPath)) continue;
    const content = readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const parsed = parseEnvLine(line);
      if (!parsed || process.env[parsed.name] !== undefined) continue;
      process.env[parsed.name] = parsed.value;
    }
    return;
  }
}

function getCandidateEnvPaths(): string[] {
  const currentDirectory = process.cwd();
  const sourceDirectory = dirname(fileURLToPath(import.meta.url));
  return [
    resolve(currentDirectory, '.env'),
    resolve(currentDirectory, 'backend', '.env'),
    resolve(sourceDirectory, '../../.env'),
    resolve(sourceDirectory, '../../../.env'),
    join(sourceDirectory, '..', '..', '..', 'backend', '.env')
  ];
}

function parseEnvLine(line: string): { name: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const separatorIndex = trimmed.indexOf('=');
  if (separatorIndex <= 0) return null;
  const name = trimmed.slice(0, separatorIndex).trim();
  const rawValue = trimmed.slice(separatorIndex + 1).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return null;
  return {
    name,
    value: unquoteEnvValue(rawValue)
  };
}

function unquoteEnvValue(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}
