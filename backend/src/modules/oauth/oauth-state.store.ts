import { randomBytes } from 'node:crypto';

export interface OAuthStateRecord {
  readonly state: string;
  readonly userId: string;
  readonly accountId: string;
  readonly platformId: string;
  readonly platformCode: string;
  readonly redirectPath: string;
  readonly expiresAt: Date;
}

const stateMap = new Map<string, OAuthStateRecord>();
const STATE_TTL_MS = 10 * 60 * 1000;

export function createOAuthState(input: Omit<OAuthStateRecord, 'state' | 'expiresAt'>): OAuthStateRecord {
  const state = randomBytes(24).toString('base64url');
  const record: OAuthStateRecord = {
    ...input,
    state,
    expiresAt: new Date(Date.now() + STATE_TTL_MS)
  };

  stateMap.set(state, record);
  return record;
}

export function consumeOAuthState(state: string): OAuthStateRecord | null {
  const record = stateMap.get(state);
  stateMap.delete(state);

  if (!record || record.expiresAt.getTime() < Date.now()) {
    return null;
  }

  return record;
}
