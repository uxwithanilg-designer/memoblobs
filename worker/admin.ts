// /api/admin/* — the admin dashboard's data. Only for admins (ADMIN_EMAILS or role 'admin'; checked in api.ts).
//   GET  /api/admin/overview            totals, sign-ups per day, countries, providers, devices, top games
//   GET  /api/admin/users               the players (search, country, provider, sort, pages)
//   GET  /api/admin/users.csv           every player as a spreadsheet
//   GET  /api/admin/users/<id>          one player: accounts, devices, games, scores
//   POST /api/admin/users/<id>          ban / unban, make admin
//   GET  /api/admin/posts · POST        the blog's posts · a new one
//   GET · PUT · DELETE /api/admin/posts/<id>
//   GET  /api/admin/media · POST        uploaded pictures · upload one (to R2, blog/…)
//   DELETE /api/admin/media/<id>
import type { Env, User } from "./env";
import { bad, clampInt, json, newId, now, readJson, SLUG_RE } from "./util";
import { countWords } from "../src/lib/blog-md";

export async function handleAdmin(req: Request, env: Env, url: URL, me: User, ctx: ExecutionContext): Promise<Response> {
  const parts = url.pathname.replace(/\/+$/, "").split("/").slice(3); // after /api/admin
  const [what, id] = parts;
  const m = req.method;
  if (what === "me") return json({ name: me.name, email: me.email, avatar: me.avatar });
  if (what === "overview" && m === "GET") return overview(env);
  if (what === "users.csv" && m === "GET") return usersCsv(env);
  if (what === "users" && !id && m === "GET") return users(env, url);
  if (what === "users" && id && m === "GET") return userDetail(env, id);
  if (what === "users" && id && m === "POST") return userUpdate(req, env, id, me);
  if (what === "posts") {
    if (!id && m === "GET") return listPosts(env);
    if (!id && m === "POST") return savePost(req, env, me, null);
    if (id && m === "GET") { const p = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first(); return p ? json({ post: p }) : bad("not found", 404); }
    if (id && m === "PUT") return savePost(req, env, me, id);
    if (id && m === "DELETE") { await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run(); return json({ ok: true }); }
  }
  if (what === "media") {
    if (!id && m === "GET") { const { results } = await env.DB.prepare("SELECT * FROM media ORDER BY created_at DESC LIMIT 200").all(); return json({ media: results }); }
    if (!id && m === "POST") return upload(req, env, me);
    if (id && m === "DELETE") {
      const row = await env.DB.prepare("SELECT key FROM media WHERE id = ?").bind(id).first<{ key: string }>();
      if (row) { ctx.waitUntil(env.BUCKET.delete(row.key)); await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id).run(); }
      return json({ ok: true });
    }
  }
  return bad("not found", 404);
}

// ---------- overview

async function overview(env: Env): Promise<Response> {
  const t = now();
  const day = 86400;
  const today = t - (t % day);
  const one = <T>(sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b).first<T>();
  const all = async <T>(sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).all<T>()).results;
  const [totals, newToday, new7, new30, active1, active7, scoresToday, posts, perDay, countries, provs, devices, games, recent] = await Promise.all([
    one<{ users: number; plays: number; secs: number; coins: number }>("SELECT COUNT(*) AS users, COALESCE(SUM(plays),0) AS plays, COALESCE(SUM(play_seconds),0) AS secs, COALESCE(SUM(coins),0) AS coins FROM users"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?", today),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?", t - 7 * day),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?", t - 30 * day),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?", t - day),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= ?", t - 7 * day),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM scores WHERE created_at >= ?", today),
    one<{ live: number; drafts: number }>("SELECT SUM(status = 'published') AS live, SUM(status = 'draft') AS drafts FROM posts"),
    all<{ d: number; n: number }>("SELECT (created_at - created_at % 86400) AS d, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY d ORDER BY d", today - 29 * day),
    all<{ country: string | null; n: number }>("SELECT country, COUNT(*) AS n FROM users GROUP BY country ORDER BY n DESC LIMIT 50"),
    all<{ provider: string; n: number }>("SELECT provider, COUNT(*) AS n FROM users GROUP BY provider ORDER BY n DESC"),
    all<{ device: string | null; n: number }>("SELECT device, COUNT(*) AS n FROM users GROUP BY device ORDER BY n DESC LIMIT 12"),
    all<{ game: string; players: number; plays: number; secs: number; best: number | null }>("SELECT game, COUNT(*) AS players, SUM(plays) AS plays, SUM(play_seconds) AS secs, MAX(best_score) AS best FROM game_stats GROUP BY game ORDER BY plays DESC LIMIT 20"),
    all<User>("SELECT id, name, handle, avatar, country, provider, created_at FROM users ORDER BY created_at DESC LIMIT 8"),
  ]);
  return json({
    totals: { ...totals, newToday: newToday?.n ?? 0, new7: new7?.n ?? 0, new30: new30?.n ?? 0, active1: active1?.n ?? 0, active7: active7?.n ?? 0, scoresToday: scoresToday?.n ?? 0, postsLive: posts?.live ?? 0, postsDraft: posts?.drafts ?? 0 },
    perDay, countries, providers: provs, devices, games, recent,
  });
}

// ---------- players

const SORTS: Record<string, string> = { joined: "created_at", seen: "last_seen_at", name: "name COLLATE NOCASE", country: "country", plays: "plays", time: "play_seconds", coins: "coins", logins: "login_count" };

function userFilter(url: URL): { where: string; binds: unknown[] } {
  const w: string[] = [];
  const b: unknown[] = [];
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q) { w.push("(name LIKE ? OR email LIKE ? OR handle LIKE ? OR id = ?)"); b.push(`%${q}%`, `%${q}%`, `%${q}%`, q); }
  const country = url.searchParams.get("country");
  if (country && /^[A-Z]{2}$/.test(country)) { w.push("country = ?"); b.push(country); }
  const provider = url.searchParams.get("provider");
  if (provider && /^[a-z]{2,12}$/.test(provider)) { w.push("provider = ?"); b.push(provider); }
  const status = url.searchParams.get("status");
  if (status === "banned" || status === "active") { w.push("status = ?"); b.push(status); }
  return { where: w.length ? `WHERE ${w.join(" AND ")}` : "", binds: b };
}

async function users(env: Env, url: URL): Promise<Response> {
  const { where, binds } = userFilter(url);
  const sort = SORTS[url.searchParams.get("sort") ?? "joined"] ?? "created_at";
  const dir = url.searchParams.get("dir") === "asc" ? "ASC" : "DESC";
  const size = clampInt(url.searchParams.get("size"), 10, 200) ?? 50;
  const page = clampInt(url.searchParams.get("page"), 1, 100_000) ?? 1;
  const [count, rows] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM users ${where}`).bind(...binds).first<{ n: number }>(),
    env.DB.prepare(`SELECT * FROM users ${where} ORDER BY ${sort} ${dir} LIMIT ? OFFSET ?`).bind(...binds, size, (page - 1) * size).all<User>(),
  ]);
  return json({ total: count?.n ?? 0, page, size, users: rows.results });
}

async function userDetail(env: Env, id: string): Promise<Response> {
  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<User>();
  if (!user) return bad("not found", 404);
  const [ids, sessions, games, scores, save] = await Promise.all([
    env.DB.prepare("SELECT provider, email, created_at FROM identities WHERE user_id = ?").bind(id).all(),
    env.DB.prepare("SELECT device, country, created_at, last_used_at, expires_at FROM sessions WHERE user_id = ? ORDER BY last_used_at DESC LIMIT 20").bind(id).all(),
    env.DB.prepare("SELECT * FROM game_stats WHERE user_id = ? ORDER BY last_played_at DESC").bind(id).all(),
    env.DB.prepare("SELECT game, score, level, mode, won, created_at FROM scores WHERE user_id = ? ORDER BY created_at DESC LIMIT 50").bind(id).all(),
    env.DB.prepare("SELECT size, updated_at FROM saves WHERE user_id = ?").bind(id).first(),
  ]);
  return json({ user, identities: ids.results, sessions: sessions.results, games: games.results, scores: scores.results, save });
}

async function userUpdate(req: Request, env: Env, id: string, me: User): Promise<Response> {
  const b = await readJson<{ status?: string; role?: string }>(req);
  if (!b) return bad("body");
  if (id === me.id) return bad("you can't change your own account here");
  if (b.status === "banned" || b.status === "active") {
    await env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(b.status, id).run();
    if (b.status === "banned") await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  }
  if (b.role === "admin" || b.role === "player") await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(b.role, id).run();
  return userDetail(env, id);
}

async function usersCsv(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare("SELECT * FROM users ORDER BY created_at").all<User>();
  const cols: (keyof User)[] = ["id", "handle", "name", "email", "email_verified", "provider", "country", "region", "city", "timezone", "language", "device", "role", "status", "created_at", "last_seen_at", "login_count", "plays", "play_seconds", "coins"];
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    // a leading = + - @ would run as a formula in a spreadsheet
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const iso = (n: unknown) => (typeof n === "number" ? new Date(n * 1000).toISOString() : "");
  const lines = [cols.join(","), ...results.map((u) => cols.map((c) => (c === "created_at" || c === "last_seen_at" ? iso(u[c]) : cell(u[c]))).join(","))];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="momoblobs-players-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}

// ---------- blog posts

async function listPosts(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare("SELECT id, slug, title, status, category, cover_url, words, published_at, updated_at, created_at, noindex FROM posts ORDER BY COALESCE(published_at, updated_at) DESC").all();
  return json({ posts: results });
}

type PostIn = {
  slug?: string; title?: string; seo_title?: string; description?: string; focus_keyword?: string; body?: string; cover_url?: string; cover_alt?: string;
  category?: string; tags?: string[]; games?: string[]; faq?: { q: string; a: string }[]; canonical?: string; noindex?: boolean;
  status?: "draft" | "published"; published_at?: number | null; author?: string;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

async function savePost(req: Request, env: Env, me: User, id: string | null): Promise<Response> {
  const b = await readJson<PostIn>(req, 600 * 1024);
  if (!b) return bad("body");
  const title = str(b.title, 200);
  if (!title) return bad("A post needs a title");
  const slug = slugify(str(b.slug, 100) || title);
  if (!SLUG_RE.test(slug)) return bad("The slug can only have letters, numbers and dashes");
  const clash = await env.DB.prepare("SELECT id FROM posts WHERE slug = ? AND id != ?").bind(slug, id ?? "").first();
  if (clash) return bad("Another post already uses this slug");
  const body = typeof b.body === "string" ? b.body.slice(0, 500_000) : "";
  const tags = Array.isArray(b.tags) ? [...new Set(b.tags.map((x) => str(x, 40).toLowerCase()).filter(Boolean))].slice(0, 12) : [];
  const games = Array.isArray(b.games) ? b.games.filter((g) => typeof g === "string" && SLUG_RE.test(g)).slice(0, 12) : [];
  const faq = Array.isArray(b.faq) ? b.faq.map((f) => ({ q: str(f?.q, 300), a: str(f?.a, 3000) })).filter((f) => f.q && f.a).slice(0, 20) : [];
  // https only (plus the local test server's own pictures)
  const url = (v: unknown) => { const s = str(v, 600); return /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)[^\s"<>]+$/.test(s) ? s : null; };
  const status = b.status === "published" ? "published" : "draft";
  const t = now();
  const old = id ? await env.DB.prepare("SELECT published_at, status FROM posts WHERE id = ?").bind(id).first<{ published_at: number | null; status: string }>() : null;
  if (id && !old) return bad("not found", 404);
  let publishedAt = typeof b.published_at === "number" && b.published_at > 0 ? Math.floor(b.published_at) : null;
  if (status === "published" && !publishedAt) publishedAt = old?.published_at ?? t;
  const v = {
    slug, title, seo_title: str(b.seo_title, 200) || null, description: str(b.description, 400) || null, focus_keyword: str(b.focus_keyword, 80) || null, body,
    cover_url: url(b.cover_url), cover_alt: str(b.cover_alt, 300) || null, category: str(b.category, 60) || null, tags: JSON.stringify(tags), games: JSON.stringify(games),
    faq: JSON.stringify(faq), canonical: url(b.canonical), noindex: b.noindex ? 1 : 0, status, author: str(b.author, 80) || me.name, words: countWords(body), published_at: publishedAt,
  };
  if (id) {
    await env.DB.prepare(`UPDATE posts SET slug = ?, title = ?, seo_title = ?, description = ?, focus_keyword = ?, body = ?, cover_url = ?, cover_alt = ?, category = ?, tags = ?, games = ?, faq = ?,
      canonical = ?, noindex = ?, status = ?, author = ?, words = ?, published_at = ?, updated_at = ? WHERE id = ?`)
      .bind(v.slug, v.title, v.seo_title, v.description, v.focus_keyword, v.body, v.cover_url, v.cover_alt, v.category, v.tags, v.games, v.faq, v.canonical, v.noindex, v.status, v.author, v.words, v.published_at, t, id).run();
  } else {
    id = newId("p");
    await env.DB.prepare(`INSERT INTO posts (id, slug, title, seo_title, description, focus_keyword, body, cover_url, cover_alt, category, tags, games, faq, canonical, noindex, status, author, author_id, words, created_at, updated_at, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, v.slug, v.title, v.seo_title, v.description, v.focus_keyword, v.body, v.cover_url, v.cover_alt, v.category, v.tags, v.games, v.faq, v.canonical, v.noindex, v.status, v.author, me.id, v.words, t, t, v.published_at).run();
  }
  return json({ post: await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first() });
}

// ---------- pictures

const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/avif": "avif" };

async function upload(req: Request, env: Env, me: User): Promise<Response> {
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  const ext = TYPES[type];
  if (!ext) return bad("Only WebP, JPEG, PNG, GIF or AVIF pictures");
  const bytes = Number(req.headers.get("content-length") ?? 0);
  if (!bytes || bytes > 8 * 1024 * 1024) return bad("Pictures can be up to 8 MB");
  const name = slugify(decodeURIComponent(req.headers.get("x-file-name") ?? "picture").replace(/\.[a-z0-9]+$/i, "")) || "picture";
  const id = newId("m");
  const d = new Date();
  const key = `blog/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${name.slice(0, 50)}-${id.slice(2, 8)}.${ext}`;
  const body = await req.arrayBuffer();
  if (body.byteLength > 8 * 1024 * 1024) return bad("Pictures can be up to 8 MB");
  await env.BUCKET.put(key, body, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
  const url = `${(env.MEDIA_BASE || env.ASSET_BASE).replace(/\/$/, "")}/${key}`;
  const width = clampInt(req.headers.get("x-width"), 0, 20000);
  const height = clampInt(req.headers.get("x-height"), 0, 20000);
  const alt = decodeURIComponent(req.headers.get("x-alt") ?? "").slice(0, 300) || null;
  await env.DB.prepare("INSERT INTO media (id, key, url, alt, width, height, bytes, type, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, key, url, alt, width, height, body.byteLength, type, now(), me.id).run();
  return json({ media: { id, key, url, alt, width, height, bytes: body.byteLength, type } });
}
