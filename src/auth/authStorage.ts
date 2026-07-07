export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  createdAt: string;
}

interface StoredUser extends AuthUser {
  passwordHash: string;
  salt: string;
}

const USERS_STORAGE_KEY = 'media-ops-workbench-users-v1';
const SESSION_STORAGE_KEY = 'media-ops-workbench-session-v1';

export const DEMO_USER_ID = 'demo-user';
export const DEMO_USER_EMAIL = 'demo@example.com';

let initializationPromise: Promise<StoredUser[]> | null = null;

export async function getCurrentUser(): Promise<AuthUser | null> {
  const users = await ensureUsers();
  const userId = readSessionUserId();
  return users.find((user) => user.id === userId) ?? null;
}

export async function loginWithPassword(email: string, password: string): Promise<AuthUser> {
  const normalizedEmail = normalizeEmail(email);
  const users = await ensureUsers();
  const user = users.find((candidate) => candidate.email === normalizedEmail);

  if (!user) {
    throw new Error('邮箱或密码错误');
  }

  const passwordHash = await hashPassword(password, user.salt);
  if (passwordHash !== user.passwordHash) {
    throw new Error('邮箱或密码错误');
  }

  saveSession(user.id);
  return toAuthUser(user);
}

export async function loginDemoAccount(): Promise<AuthUser> {
  const users = await ensureUsers();
  const demoUser = users.find((user) => user.id === DEMO_USER_ID);
  if (!demoUser) {
    throw new Error('演示账号初始化失败');
  }

  saveSession(demoUser.id);
  return toAuthUser(demoUser);
}

export async function registerWithPassword(name: string, email: string, password: string): Promise<AuthUser> {
  const normalizedName = name.trim();
  const normalizedEmail = normalizeEmail(email);
  validateRegistrationInput(normalizedName, normalizedEmail, password);

  const users = await ensureUsers();
  if (users.some((user) => user.email === normalizedEmail)) {
    throw new Error('该邮箱已注册');
  }

  const salt = createSalt();
  const user: StoredUser = {
    id: createUserId(),
    name: normalizedName,
    email: normalizedEmail,
    avatarUrl: '',
    passwordHash: await hashPassword(password, salt),
    salt,
    createdAt: new Date().toISOString()
  };

  saveUsers([...users, user]);
  saveSession(user.id);
  return toAuthUser(user);
}

export async function updateCurrentUserProfile(patch: Pick<AuthUser, 'name' | 'avatarUrl'>): Promise<AuthUser> {
  const normalizedName = patch.name.trim();
  validateProfileInput(normalizedName, patch.avatarUrl);

  const users = await ensureUsers();
  const userId = readSessionUserId();
  const target = users.find((user) => user.id === userId);
  if (!target) {
    throw new Error('当前登录状态已失效，请重新登录');
  }

  const nextUser: StoredUser = {
    ...target,
    name: normalizedName,
    avatarUrl: patch.avatarUrl.trim()
  };
  saveUsers(users.map((user) => (user.id === userId ? nextUser : user)));
  return toAuthUser(nextUser);
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

async function ensureUsers(): Promise<StoredUser[]> {
  if (typeof window === 'undefined') return [];

  const existingUsers = readUsers();
  if (existingUsers.length > 0) return existingUsers;

  if (!initializationPromise) {
    initializationPromise = createDefaultDemoUser().then((user) => {
      const currentUsers = readUsers();
      if (currentUsers.length > 0) return currentUsers;
      saveUsers([user]);
      return [user];
    });
  }

  return initializationPromise;
}

async function createDefaultDemoUser(): Promise<StoredUser> {
  const salt = createSalt();
  const generatedPassword = createSalt();
  return {
    id: DEMO_USER_ID,
    name: '演示用户',
    email: DEMO_USER_EMAIL,
    avatarUrl: '',
    passwordHash: await hashPassword(generatedPassword, salt),
    salt,
    createdAt: new Date().toISOString()
  };
}

function readUsers(): StoredUser[] {
  const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isStoredUser) : [];
  } catch (error) {
    console.error('Failed to parse local demo users.', error);
    return [];
  }
}

function saveUsers(users: StoredUser[]) {
  window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
}

function readSessionUserId() {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(SESSION_STORAGE_KEY) ?? '';
}

function saveSession(userId: string) {
  window.localStorage.setItem(SESSION_STORAGE_KEY, userId);
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function validateRegistrationInput(name: string, email: string, password: string) {
  validateProfileInput(name, '');
  if (name.length < 2 || name.length > 30) {
    throw new Error('昵称需为 2 至 30 个字符');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('请输入有效的邮箱地址');
  }
  if (password.length < 8 || password.length > 64) {
    throw new Error('密码需为 8 至 64 个字符');
  }
}

function validateProfileInput(name: string, avatarUrl: string) {
  if (name.length < 2 || name.length > 30) {
    throw new Error('昵称需为 2 至 30 个字符');
  }
  const trimmedAvatarUrl = avatarUrl.trim();
  if (trimmedAvatarUrl && !isValidAvatarSource(trimmedAvatarUrl)) {
    throw new Error('头像需为有效的图片');
  }
}

function isValidAvatarSource(value: string) {
  return /^https?:\/\/\S+$/i.test(value) || /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(value);
}

async function hashPassword(password: string, salt: string) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('当前浏览器不支持本地密码摘要');
  }

  const input = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function createSalt() {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('当前浏览器不支持安全随机数');
  }

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function createUserId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `user-${Date.now()}-${createSalt()}`;
}

function toAuthUser(user: StoredUser): AuthUser {
  const { passwordHash: _passwordHash, salt: _salt, ...authUser } = user;
  return {
    ...authUser,
    avatarUrl: authUser.avatarUrl ?? ''
  };
}

function isStoredUser(value: unknown): value is StoredUser {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    (typeof candidate.avatarUrl === 'undefined' || typeof candidate.avatarUrl === 'string') &&
    typeof candidate.passwordHash === 'string' &&
    typeof candidate.salt === 'string' &&
    typeof candidate.createdAt === 'string'
  );
}
