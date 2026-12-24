import type { Env } from './env';
import { ApiError, isUniqueFailure } from './http';

const COOKIE = 'vaelmoor_session';
const SESSION_DAYS = 30;
// 100,000 is the most PBKDF2 iterations the Workers runtime allows.
const ITERATIONS = 100_000;
const enc = new TextEncoder();

export interface UserRow {
  id: string;
  email: string | null;
  password_hash: string | null;
  password_salt: string | null;
  password_iterations: number | null;
  is_guest: number;
  astral_shards: number;
  vip_until: number;
}

const toB64Url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const toHex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export function safeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}

export async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(data));
}

// ---------------------------------------------------------------- passwords

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return toB64Url(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: await pbkdf2(password, salt, ITERATIONS), salt: toB64Url(salt), iterations: ITERATIONS };
}

function checkCredentials(email: unknown, password: unknown) {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  if (typeof password !== 'string' || password.length < 8) throw new ApiError(400, 'Use a password of at least 8 characters.');
  if (password.length > 128) throw new ApiError(400, 'Use a password of at most 128 characters.');
  return { email: email.trim().toLowerCase(), password };
}

// ---------------------------------------------------------------- session cookie (JWT, HS256)

function secret(env: Env) {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) {
    console.error('JWT_SECRET is missing or too short. Set it with `wrangler secret put JWT_SECRET`.');
    throw new ApiError(500, 'The server is missing its session key.');
  }
  return env.JWT_SECRET;
}

export async function sessionCookie(env: Env, url: URL, userId: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = toB64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = toB64Url(enc.encode(JSON.stringify({ sub: userId, iat: now, exp: now + SESSION_DAYS * 86400 })));
  const sig = toB64Url(await hmac(secret(env), `${head}.${body}`));
  return cookie(url, `${head}.${body}.${sig}`, SESSION_DAYS * 86400);
}
export const clearCookie = (url: URL) => cookie(url, '', 0);

const cookie = (url: URL, value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`;

export async function sessionUserId(env: Env, req: Request): Promise<string | null> {
  const token = req.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  const [head, body, sig] = token?.split('.') ?? [];
  if (!head || !body || !sig) return null;
  if (!safeEqual(sig, toB64Url(await hmac(secret(env), `${head}.${body}`)))) return null;
  try {
    const claims = JSON.parse(new TextDecoder().decode(fromB64Url(body)));
    return claims.exp > Date.now() / 1000 && typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

export async function requireUser(env: Env, req: Request): Promise<UserRow> {
  const id = await sessionUserId(env, req);
  const user = id && (await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>());
  if (!user) throw new ApiError(401, 'Sign in to continue.');
  return user;
}

// ---------------------------------------------------------------- account operations

export async function createGuest(env: Env) {
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO users (id, is_guest, created_at) VALUES (?, 1, ?)').bind(id, Date.now()).run();
  return id;
}

export async function register(env: Env, emailIn: unknown, passwordIn: unknown) {
  const { email, password } = checkCredentials(emailIn, passwordIn);
  const p = await hashPassword(password);
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, password_salt, password_iterations, is_guest, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
    ).bind(id, email, p.hash, p.salt, p.iterations, Date.now()).run();
  } catch (e) {
    if (isUniqueFailure(e, 'email')) throw new ApiError(409, 'That email already has an account. Sign in instead.');
    throw e;
  }
  return id;
}

/** Attaches credentials to the guest's existing row, so characters, items and shards all stay. */
export async function upgradeGuest(env: Env, user: UserRow, emailIn: unknown, passwordIn: unknown) {
  if (!user.is_guest) throw new ApiError(409, 'This account already has an email and password.');
  const { email, password } = checkCredentials(emailIn, passwordIn);
  const p = await hashPassword(password);
  try {
    await env.DB.prepare(
      `UPDATE users SET email = ?, password_hash = ?, password_salt = ?, password_iterations = ?, is_guest = 0
       WHERE id = ? AND is_guest = 1`,
    ).bind(email, p.hash, p.salt, p.iterations, user.id).run();
  } catch (e) {
    if (isUniqueFailure(e, 'email')) throw new ApiError(409, 'That email already has an account.');
    throw e;
  }
}

export async function login(env: Env, emailIn: unknown, passwordIn: unknown) {
  if (typeof emailIn !== 'string' || typeof passwordIn !== 'string' || passwordIn.length > 128) {
    throw new ApiError(400, 'Enter your email and password.');
  }
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(emailIn.trim().toLowerCase()).first<UserRow>();
  // Hash even when the email is unknown, so response time does not reveal which emails exist.
  const salt = user?.password_salt ? fromB64Url(user.password_salt) : new Uint8Array(16);
  const hash = await pbkdf2(passwordIn, salt, user?.password_iterations ?? ITERATIONS);
  if (!user?.password_hash || !safeEqual(hash, user.password_hash)) throw new ApiError(401, 'Wrong email or password.');
  return user.id;
}
