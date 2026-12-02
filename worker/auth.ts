// Signing in: Google and Facebook (OAuth 2.0, the code flow on the server: the provider's secret never reaches the
// browser), plus a test sign-in that only exists on localhost with DEV_LOGIN=1. After the provider says who it is, the
// player is found or created, and a session cookie is set:
// - mb_sid: HttpOnly, the session token (the database keeps only its SHA-256);
// - mb_in=1: readable by the page, just so it knows to ask /api/me (signed-out visitors never call the Worker for it).
import type { Env, User } from "./env";
import {
  bad, cookie, cookies, device, hmacHex, isLocal, json, language, newId, now, randomToken, safeReturn, seal, sha256,
  sha256b64url, unseal, where,
} from "./util";

const SESSION_DAYS = 60;
const FB_GRAPH = "https://graph.facebook.com/v23.0";

type Profile = { provider: string; subject: string; email: string | null; emailVerified: boolean; name: string; avatar: string | null };
type OAuthState = { s: string; v?: string; r: string; p: string; t: number };

export function providers(env: Env, url?: URL) {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    facebook: Boolean(env.FACEBOOK_APP_ID && env.FACEBOOK_APP_SECRET),
    dev: isLocal(env, url),
  };
}

const callback = (url: URL, p: string) => `${url.origin}/auth/${p}/callback`;

export async function handleAuth(req: Request, env: Env, url: URL): Promise<Response> {
  const [, , p, step] = url.pathname.split("/"); // /auth/<provider>/<step>
  if (p === "logout") return logout(req, env, url);
  const on = providers(env, url);
  if (!(p === "google" || p === "facebook" || p === "dev") || !on[p]) return fail(url, "unavailable");
  if (req.method !== "GET") return bad("method", 405);

  if (!step) {
    // 1. off to the provider, with a signed note of where to come back to
    const state: OAuthState = { s: randomToken(16), r: safeReturn(url.searchParams.get("return")), p, t: now() };
    let to: string;
    if (p === "google") {
      state.v = randomToken(32);
      const q = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: callback(url, p), response_type: "code", scope: "openid email profile",
        state: state.s, code_challenge: await sha256b64url(state.v), code_challenge_method: "S256", prompt: "select_account",
      });
      to = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
    } else if (p === "facebook") {
      const q = new URLSearchParams({ client_id: env.FACEBOOK_APP_ID!, redirect_uri: callback(url, p), response_type: "code", scope: "public_profile,email", state: state.s });
      to = `https://www.facebook.com/v23.0/dialog/oauth?${q}`;
    } else {
      to = `${callback(url, p)}?state=${state.s}&name=${encodeURIComponent(url.searchParams.get("name") ?? "Test Player")}&email=${encodeURIComponent(url.searchParams.get("email") ?? "player@example.test")}`;
    }
    return new Response(null, { status: 302, headers: { location: to, "set-cookie": cookie("mb_oauth", await seal(env, state), { maxAge: 600, path: "/auth", secure: !isLocal(env, url) }), "cache-control": "no-store" } });
  }

  if (step !== "callback") return bad("not found", 404);
  // 2. back from the provider: check the state, swap the code for who the player is
  const st = await unseal<OAuthState>(env, cookies(req).mb_oauth);
  if (!st || st.p !== p || st.s !== url.searchParams.get("state") || now() - st.t > 600) return fail(url, "expired");
  if (url.searchParams.get("error")) return fail(url, "cancelled", st.r);
  let profile: Profile | null = null;
  try {
    if (p === "google") profile = await google(env, url, st);
    else if (p === "facebook") profile = await facebook(env, url);
    else profile = { provider: "dev", subject: `dev:${url.searchParams.get("email")}`, email: url.searchParams.get("email"), emailVerified: true, name: url.searchParams.get("name") ?? "Test Player", avatar: null };
  } catch (e) {
    console.error("sign-in failed", p, e);
  }
  if (!profile) return fail(url, "failed", st.r);

  const user = await upsertUser(env, req, profile);
  if (user.status === "banned") return fail(url, "banned", st.r);
  const token = randomToken(32);
  const t = now();
  const w = where(req);
  await env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at, last_used_at, device, country) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(await sha256(token), user.id, t, t + SESSION_DAYS * 86400, t, device(req), w.country).run();
  const h = new Headers({ location: st.r, "cache-control": "no-store" });
  const sec = !isLocal(env, url);
  h.append("set-cookie", cookie("mb_sid", token, { maxAge: SESSION_DAYS * 86400, secure: sec }));
  h.append("set-cookie", cookie("mb_in", "1", { maxAge: SESSION_DAYS * 86400, httpOnly: false, secure: sec }));
  h.append("set-cookie", cookie("mb_oauth", "", { maxAge: 0, path: "/auth", secure: sec }));
  return new Response(null, { status: 302, headers: h });
}

function fail(url: URL, why: string, back = "/"): Response {
  return new Response(null, { status: 302, headers: { location: `/login?error=${why}&return=${encodeURIComponent(back)}`, "cache-control": "no-store" } });
}

async function google(env: Env, url: URL, st: OAuthState): Promise<Profile | null> {
  const code = url.searchParams.get("code");
  if (!code || !st.v) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: callback(url, "google"), grant_type: "authorization_code", code_verifier: st.v }),
  });
  if (!r.ok) { console.error("google token", r.status, await r.text()); return null; }
  const tok = (await r.json()) as { id_token?: string };
  if (!tok.id_token) return null;
  // the ID token came straight from Google over TLS (OpenID Connect: no need to check its signature); check who it's for
  const c = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
  if (c.aud !== env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(String(c.iss)) || Number(c.exp) < now()) return null;
  return {
    provider: "google", subject: String(c.sub), email: c.email ? String(c.email).toLowerCase() : null, emailVerified: c.email_verified === true || c.email_verified === "true",
    name: String(c.name ?? c.given_name ?? "Player"), avatar: c.picture ? String(c.picture) : null,
  };
}

async function facebook(env: Env, url: URL): Promise<Profile | null> {
  const code = url.searchParams.get("code");
  if (!code) return null;
  const q = new URLSearchParams({ client_id: env.FACEBOOK_APP_ID!, client_secret: env.FACEBOOK_APP_SECRET!, redirect_uri: callback(url, "facebook"), code });
  const r = await fetch(`${FB_GRAPH}/oauth/access_token?${q}`);
  if (!r.ok) { console.error("facebook token", r.status, await r.text()); return null; }
  const { access_token } = (await r.json()) as { access_token?: string };
  if (!access_token) return null;
  const proof = await hmacHex(env.FACEBOOK_APP_SECRET!, access_token);
  const me = await fetch(`${FB_GRAPH}/me?fields=id,name,email,picture.width(256).height(256)&access_token=${encodeURIComponent(access_token)}&appsecret_proof=${proof}`);
  if (!me.ok) { console.error("facebook me", me.status, await me.text()); return null; }
  const m = (await me.json()) as { id?: string; name?: string; email?: string; picture?: { data?: { url?: string; is_silhouette?: boolean } } };
  if (!m.id) return null;
  // Facebook only returns an email it has confirmed
  return { provider: "facebook", subject: m.id, email: m.email ? m.email.toLowerCase() : null, emailVerified: Boolean(m.email), name: m.name ?? "Player", avatar: m.picture?.data?.is_silhouette ? null : m.picture?.data?.url ?? null };
}

/** the player behind this sign-in: the linked one, else one with the same confirmed email (a second provider), else new */
async function upsertUser(env: Env, req: Request, p: Profile): Promise<User> {
  const t = now();
  const w = where(req);
  const dev = device(req);
  const lang = language(req);
  let user = await env.DB.prepare("SELECT u.* FROM identities i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.subject = ?").bind(p.provider, p.subject).first<User>();
  if (!user && p.email && p.emailVerified) {
    user = await env.DB.prepare("SELECT * FROM users WHERE email = ? AND email_verified = 1 ORDER BY created_at LIMIT 1").bind(p.email).first<User>();
    if (user) await env.DB.prepare("INSERT OR IGNORE INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)").bind(p.provider, p.subject, user.id, p.email, t).run();
  }
  if (user) {
    await env.DB.prepare(`UPDATE users SET last_seen_at = ?, login_count = login_count + 1, country = COALESCE(?, country), region = COALESCE(?, region),
      city = COALESCE(?, city), timezone = COALESCE(?, timezone), language = COALESCE(?, language), device = ?, avatar = COALESCE(avatar, ?),
      email = COALESCE(email, ?), email_verified = MAX(email_verified, ?) WHERE id = ?`)
      .bind(t, w.country, w.region, w.city, w.timezone, lang, dev, p.avatar, p.email, p.emailVerified ? 1 : 0, user.id).run();
    return (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first<User>())!;
  }
  const id = newId("u");
  const name = cleanName(p.name);
  for (let i = 0; i < 5; i++) {
    const handle = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "player"}${1000 + Math.floor(Math.random() * 9000)}`;
    try {
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO users (id, handle, name, email, email_verified, avatar, provider, country, region, city, timezone, language, device, created_at, last_seen_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, handle, name, p.email, p.emailVerified ? 1 : 0, p.avatar, p.provider, w.country, w.region, w.city, w.timezone, lang, dev, t, t),
        env.DB.prepare("INSERT INTO identities (provider, subject, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)").bind(p.provider, p.subject, id, p.email, t),
      ]);
      return (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<User>())!;
    } catch (e) {
      if (!String(e).includes("UNIQUE") || String(e).includes("identities")) throw e; // a taken handle: try another number
    }
  }
  throw new Error("could not pick a handle");
}

export function cleanName(n: string): string {
  const s = n.replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
  return s.length >= 2 ? s : "Player";
}

/** the signed-in player, or null (an expired or unknown session is just "signed out") */
export async function currentUser(req: Request, env: Env): Promise<User | null> {
  const token = cookies(req).mb_sid;
  if (!token || token.length < 20) return null;
  const id = await sha256(token);
  const row = await env.DB.prepare("SELECT u.*, s.expires_at AS s_exp, s.last_used_at AS s_used FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?").bind(id).first<User & { s_exp: number; s_used: number }>();
  if (!row || row.s_exp < now() || row.status === "banned") return null;
  const t = now();
  // touch the session and the player's last seen at most every 10 minutes (keeps database writes low)
  if (t - row.s_used > 600) {
    await env.DB.batch([
      env.DB.prepare("UPDATE sessions SET last_used_at = ? WHERE id = ?").bind(t, id),
      env.DB.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").bind(t, row.id),
    ]);
  }
  return row;
}

export function isAdmin(env: Env, u: User | null): boolean {
  if (!u) return false;
  if (u.role === "admin") return true;
  const list = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return Boolean(u.email && u.email_verified && list.includes(u.email.toLowerCase()));
}

/** the cookies that sign a browser out */
export function signedOutCookies(url: URL, env: Env): string[] {
  const sec = !isLocal(env, url);
  return [cookie("mb_sid", "", { maxAge: 0, secure: sec }), cookie("mb_in", "", { maxAge: 0, httpOnly: false, secure: sec })];
}

async function logout(req: Request, env: Env, url: URL): Promise<Response> {
  const token = cookies(req).mb_sid;
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  const out = signedOutCookies(url, env);
  if (req.method === "POST") {
    const res = json({ ok: true });
    for (const c of out) res.headers.append("set-cookie", c);
    return res;
  }
  const h = new Headers({ location: safeReturn(url.searchParams.get("return")), "cache-control": "no-store" });
  for (const c of out) h.append("set-cookie", c);
  return new Response(null, { status: 302, headers: h });
}
