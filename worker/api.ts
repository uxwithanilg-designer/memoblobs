// /api/* — what the site's pages and games ask the Worker:
//   GET    /api/providers           which sign-in buttons to show
//   GET    /api/me                  the signed-in player (401 when signed out)
//   PATCH  /api/me                  change the display name
//   DELETE /api/me                  delete the account and everything saved with it
//   GET    /api/me/stats            the player's games: plays, time, coins, best score / level
//   POST   /api/events              plays, play time, coins and scores from the games (batched by the page)
//   GET    /api/leaderboard?game=   the best players of a game
//   GET    /api/save · PUT /api/save   the player's saved progress, kept with the account
//   GET    /api/token               a short-lived signed pass for the multiplayer servers to come
//   /api/admin/*                    the admin dashboard (admin.ts)
import type { Env, User } from "./env";
import { cleanName, currentUser, isAdmin, providers, signedOutCookies } from "./auth";
import { handleAdmin } from "./admin";
import { bad, clampInt, json, jwt, now, readJson, sameSite, SLUG_RE } from "./util";

export async function handleApi(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const m = req.method;
  if (m !== "GET" && m !== "HEAD" && !sameSite(req, url)) return bad("cross-site request", 403);

  if (path === "/api/providers") return json(providers(env, url), 200, { "cache-control": "public, max-age=300" });
  if (path === "/api/leaderboard" && m === "GET") return leaderboard(req, env, url);

  const user = await currentUser(req, env);
  if (path.startsWith("/api/admin/") || path === "/api/admin") {
    if (!user) return bad("sign in", 401);
    if (!isAdmin(env, user)) return bad("not an admin", 403);
    return handleAdmin(req, env, url, user, ctx);
  }
  if (!user) {
    const res = bad("signed out", 401);
    if (req.headers.get("cookie")?.includes("mb_in=")) for (const c of signedOutCookies(url, env)) res.headers.append("set-cookie", c);
    return res;
  }

  if (path === "/api/me") {
    if (m === "GET") return json({ user: publicMe(env, user) });
    if (m === "PATCH") {
      const b = await readJson<{ name?: string }>(req);
      if (!b?.name) return bad("name");
      const name = cleanName(b.name);
      await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, user.id).run();
      return json({ user: publicMe(env, { ...user, name }) });
    }
    if (m === "DELETE") {
      await env.DB.batch(["scores", "game_stats", "saves", "sessions", "identities"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id))
        .concat(env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id)));
      const res = json({ ok: true });
      for (const c of signedOutCookies(url, env)) res.headers.append("set-cookie", c);
      return res;
    }
  }
  if (path === "/api/me/stats" && m === "GET") {
    const { results } = await env.DB.prepare("SELECT game, plays, play_seconds, coins, wins, best_score, best_level, last_played_at FROM game_stats WHERE user_id = ? ORDER BY last_played_at DESC LIMIT 200").bind(user.id).all();
    return json({ games: results });
  }
  if (path === "/api/events" && m === "POST") return events(req, env, user);
  if (path === "/api/save") {
    if (m === "GET") {
      const row = await env.DB.prepare("SELECT data, updated_at FROM saves WHERE user_id = ?").bind(user.id).first<{ data: string; updated_at: number }>();
      return json(row ? { data: row.data, updated: row.updated_at } : { data: null });
    }
    if (m === "PUT") {
      const b = await readJson<{ data?: string }>(req, 1024 * 1024);
      if (!b || typeof b.data !== "string" || b.data.length > 900_000) return bad("save too big or broken");
      await env.DB.prepare("INSERT INTO saves (user_id, data, size, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, size = excluded.size, updated_at = excluded.updated_at")
        .bind(user.id, b.data, b.data.length, now()).run();
      return json({ ok: true, updated: now() });
    }
  }
  if (path === "/api/token" && m === "GET") {
    const t = now();
    return json({ token: await jwt(env, { sub: user.id, name: user.name, handle: user.handle, avatar: user.avatar, country: user.country, aud: "momoblobs-play", iat: t, exp: t + 900 }), expires: t + 900 });
  }
  return bad("not found", 404);
}

export function publicMe(env: Env, u: User) {
  return { id: u.id, handle: u.handle, name: u.name, avatar: u.avatar, email: u.email, country: u.country, provider: u.provider, joined: u.created_at, coins: u.coins, plays: u.plays, admin: isAdmin(env, u) };
}

// ---------- events from the games

type Ev = { t?: string; g?: string; s?: number; n?: number; score?: number; level?: number; mode?: string; won?: boolean };
type Agg = { plays: number; secs: number; coins: number; wins: number; best: number | null; level: number | null; at: number };

async function events(req: Request, env: Env, user: User): Promise<Response> {
  const b = await readJson<{ events?: Ev[] }>(req, 64 * 1024);
  const list = Array.isArray(b?.events) ? b!.events.slice(0, 200) : [];
  if (!list.length) return json({ ok: true, n: 0 });
  const t = now();
  const per = new Map<string, Agg>();
  const scores: { g: string; score: number; level: number | null; mode: string | null; won: number | null }[] = [];
  let totalSecs = 0, totalCoins = 0, totalPlays = 0;
  const agg = (g: string) => { let a = per.get(g); if (!a) per.set(g, (a = { plays: 0, secs: 0, coins: 0, wins: 0, best: null, level: null, at: t })); return a; };
  for (const e of list) {
    const g = typeof e.g === "string" && SLUG_RE.test(e.g) ? e.g : null;
    if (e.t === "start" && g) { agg(g).plays++; totalPlays++; }
    else if (e.t === "play" && g) { const s = clampInt(e.s, 0, 3600) ?? 0; agg(g).secs += s; totalSecs += s; }
    else if (e.t === "coins") { const n = clampInt(e.n, 0, 50_000) ?? 0; totalCoins += n; if (g) agg(g).coins += n; }
    else if (e.t === "score" && g) {
      const score = clampInt(e.score, 0, 2_000_000_000);
      if (score === null) continue;
      const level = clampInt(e.level, 0, 1_000_000);
      const a = agg(g);
      a.best = Math.max(a.best ?? 0, score);
      if (level !== null) a.level = Math.max(a.level ?? 0, level);
      if (e.won) a.wins++;
      if (scores.length < 40) scores.push({ g, score, level, mode: typeof e.mode === "string" ? e.mode.slice(0, 24) : null, won: e.won === undefined ? null : e.won ? 1 : 0 });
    }
  }
  totalSecs = Math.min(totalSecs, 4 * 3600);
  totalCoins = Math.min(totalCoins, 100_000);
  const stmts: D1PreparedStatement[] = [];
  for (const [g, a] of per) {
    stmts.push(env.DB.prepare(`INSERT INTO game_stats (user_id, game, plays, play_seconds, coins, wins, best_score, best_level, last_played_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, game) DO UPDATE SET plays = plays + excluded.plays, play_seconds = play_seconds + excluded.play_seconds, coins = coins + excluded.coins,
      wins = wins + excluded.wins,
      best_score = CASE WHEN excluded.best_score IS NOT NULL AND (best_score IS NULL OR excluded.best_score > best_score) THEN excluded.best_score ELSE best_score END,
      best_level = CASE WHEN excluded.best_level IS NOT NULL AND (best_level IS NULL OR excluded.best_level > best_level) THEN excluded.best_level ELSE best_level END,
      last_played_at = excluded.last_played_at`).bind(user.id, g, a.plays, Math.min(a.secs, 4 * 3600), a.coins, a.wins, a.best, a.level, a.at));
  }
  for (const s of scores) stmts.push(env.DB.prepare("INSERT INTO scores (user_id, game, score, level, mode, won, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(user.id, s.g, s.score, s.level, s.mode, s.won, t));
  stmts.push(env.DB.prepare("UPDATE users SET plays = plays + ?, play_seconds = play_seconds + ?, coins = coins + ?, last_seen_at = ? WHERE id = ?").bind(totalPlays, totalSecs, totalCoins, t, user.id));
  await env.DB.batch(stmts);
  return json({ ok: true, n: list.length });
}

async function leaderboard(req: Request, env: Env, url: URL): Promise<Response> {
  const game = url.searchParams.get("game") ?? "";
  if (!SLUG_RE.test(game)) return bad("game");
  const limit = clampInt(url.searchParams.get("limit"), 1, 100) ?? 20;
  const { results } = await env.DB.prepare(`SELECT u.handle, u.name, u.avatar, u.country, g.best_score AS score, g.best_level AS level
    FROM game_stats g JOIN users u ON u.id = g.user_id WHERE g.game = ? AND g.best_score IS NOT NULL AND u.status = 'active'
    ORDER BY g.best_score DESC, g.last_played_at ASC LIMIT ?`).bind(game, limit).all();
  const rows = results.map((r, i) => ({ rank: i + 1, ...r }));
  return json({ game, rows }, 200, { "cache-control": "public, max-age=60" });
}
