// Small helpers the MOMOBLOBS Worker shares: responses, cookies, ids, hashing and signing, request checks, and what
// Cloudflare tells us about where a request comes from.
import type { Env } from "./env";

export const now = () => Math.floor(Date.now() / 1000);

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export const bad = (error: string, status = 400) => json({ error }, status);

/** security headers for every page or answer the Worker makes itself (the static files get theirs from _headers) */
export function secure(res: Response): Response {
  const h = new Headers(res.headers);
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "strict-origin-when-cross-origin");
  if (!h.has("x-frame-options")) h.set("x-frame-options", "SAMEORIGIN");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// ---------- ids, hashing, signing

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
export const b64urlText = (s: string) => b64url(new TextEncoder().encode(s));
export const textFromB64url = (s: string) => new TextDecoder().decode(fromB64url(s));

export function randomToken(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return b64url(a);
}

/** a short random id with a prefix: u_8f3k2m9x1q */
export function newId(prefix: string): string {
  const abc = "0123456789abcdefghijklmnopqrstuvwxyz";
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return `${prefix}_${Array.from(a, (b) => abc[b % 36]).join("")}`;
}

export async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256b64url(text: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function hmac(secret: string, data: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(data))));
}

export async function hmacHex(secret: string, data: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(data)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** a value signed with the Worker's secret: "<payload>.<signature>" */
export async function seal(env: Env, value: unknown): Promise<string> {
  const body = b64urlText(JSON.stringify(value));
  return `${body}.${await hmac(secret(env), body)}`;
}

export async function unseal<T>(env: Env, token: string | undefined | null): Promise<T | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret(env)), fromB64url(sig), new TextEncoder().encode(body));
  if (!ok) return null;
  try { return JSON.parse(textFromB64url(body)) as T; } catch { return null; }
}

/** a JSON Web Token (HS256) — for the multiplayer servers to come, which check it with the same secret */
export async function jwt(env: Env, claims: Record<string, unknown>): Promise<string> {
  const head = b64urlText(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64urlText(JSON.stringify(claims));
  return `${head}.${body}.${await hmac(secret(env), `${head}.${body}`)}`;
}

export function secret(env: Env): string {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) return env.SESSION_SECRET;
  if (isLocal(env)) return "momoblobs-local-development-secret-not-for-production";
  throw new Error("SESSION_SECRET is not set (at least 32 characters)");
}

// ---------- cookies

export function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function cookie(name: string, value: string, o: { maxAge?: number; httpOnly?: boolean; path?: string; secure?: boolean } = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path ?? "/"}`, "SameSite=Lax"];
  if (o.maxAge !== undefined) parts.push(`Max-Age=${o.maxAge}`);
  if (o.httpOnly !== false) parts.push("HttpOnly");
  if (o.secure !== false) parts.push("Secure");
  return parts.join("; ");
}

// ---------- requests

export function isLocal(env: Env, url?: URL): boolean {
  const host = url?.hostname ?? new URL(env.SITE_URL).hostname;
  return env.DEV_LOGIN === "1" && (host === "localhost" || host === "127.0.0.1");
}

/** a change (POST / PUT / PATCH / DELETE) must come from the site itself */
export function sameSite(req: Request, url: URL): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  return origin === url.origin;
}

export async function readJson<T>(req: Request, max = 256 * 1024): Promise<T | null> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max) return null;
  const text = await req.text();
  if (text.length > max) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}

/** only a path on this site (never another site) can be the page to go back to after signing in */
export function safeReturn(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\") || value.length > 500) return "/";
  return value;
}

// ---------- where and on what

export type Where = { country: string | null; region: string | null; city: string | null; timezone: string | null };

export function where(req: Request): Where {
  const cf = (req as Request & { cf?: IncomingRequestCfProperties }).cf;
  const c = cf?.country ? String(cf.country) : "";
  const country = /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null;
  return { country, region: cf?.region ? String(cf.region) : null, city: cf?.city ? String(cf.city) : null, timezone: cf?.timezone ? String(cf.timezone) : null };
}

/** "Android · Chrome", "iPhone · Safari", "Windows · Edge" from the browser's user agent */
export function device(req: Request): string {
  const ua = req.headers.get("user-agent") ?? "";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Other";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other";
  return `${os} · ${browser}`;
}

export function language(req: Request): string | null {
  const l = (req.headers.get("accept-language") ?? "").split(",")[0]?.trim();
  return l ? l.slice(0, 16) : null;
}

export const clampInt = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
