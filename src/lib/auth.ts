import crypto from "crypto";
import { loadDB, saveDB, id, now } from "./store";
import { User, defaultPrefs } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const bad = (m: string) => new ApiError(400, m);
export const unauthorized = (m = "Sign in required") => new ApiError(401, m);
export const forbidden = (m = "You do not have access to this resource") => new ApiError(403, m);
export const notFound = (m = "Not found") => new ApiError(404, m);

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [, salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}
const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export async function createSession(userId: string, userAgent?: string): Promise<string> {
  const db = loadDB();
  const token = crypto.randomBytes(32).toString("hex");
  db.sessions.push({
    id: id(), userId, tokenHash: tokenHash(token), createdAt: now(),
    expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(), userAgent,
  });
  await saveDB();
  return token;
}
export function userFromToken(token: string | undefined | null): User | null {
  if (!token) return null;
  const db = loadDB();
  const s = db.sessions.find((x) => x.tokenHash === tokenHash(token) && x.expiresAt > now());
  if (!s) return null;
  const u = db.users.find((x) => x.id === s.userId);
  return u && !u.disabled ? u : null;
}
export async function destroySession(token: string): Promise<void> {
  const db = loadDB();
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash(token));
  await saveDB();
}
export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" && !process.env.NEXSTEP_INSECURE_COOKIE;
  return `nexstep_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}${secure ? "; Secure" : ""}`;
}
export const clearCookie = "nexstep_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0";
export function tokenFromRequest(req: Request): string | null {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/nexstep_session=([a-f0-9]+)/);
  return m ? m[1] : null;
}
export function requireUser(req: Request): User {
  const u = userFromToken(tokenFromRequest(req));
  if (!u) throw unauthorized();
  return u;
}
export async function registerUser(name: string, email: string, password: string): Promise<User> {
  const db = loadDB();
  const normalized = email.trim().toLowerCase();
  if (db.users.some((u) => u.email === normalized)) throw bad("An account with this email already exists");
  const user: User = {
    id: id(), name: name.trim(), email: normalized, passwordHash: hashPassword(password),
    emailVerified: false, plan: "free", onboarded: false, prefs: defaultPrefs(),
    createdAt: now(), updatedAt: now(),
  };
  db.users.push(user);
  await saveDB();
  return user;
}
export async function createResetToken(email: string): Promise<string | null> {
  const db = loadDB();
  const u = db.users.find((x) => x.email === email.trim().toLowerCase());
  if (!u) return null;
  const token = crypto.randomBytes(24).toString("hex");
  db.passwordResets.push({ id: id(), userId: u.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 3600_000).toISOString() });
  await saveDB();
  return token;
}
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const db = loadDB();
  const r = db.passwordResets.find((x) => x.tokenHash === tokenHash(token) && !x.usedAt && x.expiresAt > now());
  if (!r) throw bad("This reset link is invalid or has expired");
  const u = db.users.find((x) => x.id === r.userId);
  if (!u) throw bad("Account not found");
  u.passwordHash = hashPassword(newPassword);
  u.updatedAt = now();
  r.usedAt = now();
  db.sessions = db.sessions.filter((s) => s.userId !== u.id);
  await saveDB();
}

// Simple in-process rate limiter (documented; use a shared store when scaling out).
const buckets = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number): void {
  const t = Date.now();
  const arr = (buckets.get(key) || []).filter((x) => t - x < windowMs);
  if (arr.length >= max) throw new ApiError(429, "Too many requests — please wait and try again");
  arr.push(t);
  buckets.set(key, arr);
}
export function publicUser(u: User) {
  const { passwordHash: _pw, ...rest } = u;
  return rest;
}
