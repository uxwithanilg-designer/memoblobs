// The blog, live from the database: a post is on the site the moment the admin publishes it (no rebuild).
// The page around it is the site's own: the static shells /blog and /blog-post (built by Next with the site's frame,
// fonts and styles) are filled in here with HTMLRewriter — the content, and the head's title, description, canonical,
// robots, Open Graph / Twitter tags and structured data (BlogPosting, BreadcrumbList, FAQPage, Blog).
//   /blog  ·  /blog?page=2  ·  /blog?q=…  ·  /blog/category/<c>  ·  /blog/tag/<t>  ·  /blog/<slug>
//   /blog/rss.xml  ·  /blog-sitemap.xml  ·  /media/<key> (localhost only: the local bucket's pictures)
import type { Env } from "./env";
import { currentUser, isAdmin } from "./auth";
import { escapeHtml as e, isLocal, now, SLUG_RE } from "./util";
import { readingMinutes, renderMarkdown, slugText } from "../src/lib/blog-md";

type Post = {
  id: string; slug: string; title: string; seo_title: string | null; description: string | null; focus_keyword: string | null; body: string; cover_url: string | null;
  cover_alt: string | null; category: string | null; tags: string; games: string; faq: string; canonical: string | null; noindex: number; status: string;
  author: string | null; words: number; created_at: number; updated_at: number; published_at: number | null;
};
type Card = { slug: string; title: string; short?: string; hero: string; category?: string };

const PAGE = 12;
const LIVE = "status = 'published' AND published_at IS NOT NULL AND published_at <= ?";
const SITE_NAME = "MOMOBLOBS";

let catalog: { at: number; games: Map<string, Card> } | null = null;
async function games(env: Env, url: URL): Promise<Map<string, Card>> {
  if (catalog && Date.now() - catalog.at < 10 * 60_000) return catalog.games;
  const map = new Map<string, Card>();
  try {
    const r = await env.ASSETS.fetch(new Request(new URL("/data/catalog.json", url)));
    if (r.ok) for (const g of ((await r.json()) as { games: Card[] }).games) map.set(g.slug, g);
  } catch { /* no catalog: posts just show no game cards */ }
  catalog = { at: Date.now(), games: map };
  return map;
}

const date = (t: number) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const iso = (t: number) => new Date(t * 1000).toISOString();
const list = (s: string): unknown[] => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };

export async function handleBlog(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const p = url.pathname.replace(/\/+$/, "") || "/";
  if (p.startsWith("/media/")) return media(env, url);
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
  if (p === "/blog-sitemap.xml") return sitemap(env, url);
  if (p === "/blog/rss.xml") return rss(env, url);
  if (p === "/blog") return listPage(req, env, url, {});
  if (p === "/blog-post") return notFound(env, url); // the posts' shell itself is never a page
  const [, , a, b] = p.split("/");
  if (a === "category" && b) return listPage(req, env, url, { category: decodeURIComponent(b) });
  if (a === "tag" && b) return listPage(req, env, url, { tag: decodeURIComponent(b) });
  if (a && !b && SLUG_RE.test(a)) return postPage(req, env, url, a, ctx);
  return notFound(env, url);
}

// ---------- pages

async function shell(env: Env, url: URL, path: string): Promise<Response> {
  return env.ASSETS.fetch(new Request(new URL(path, url)));
}

async function notFound(env: Env, url: URL): Promise<Response> {
  const r = await shell(env, url, "/404");
  return new Response(r.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

type Head = { title: string; description: string; canonical: string; robots: string; type: "website" | "article"; image: string; imageAlt?: string; jsonld: unknown[]; extra?: string };

function fill(res: Response, head: Head, content: string): Response {
  // every head tag the Worker sets carries data-mb: the page's scripts add the shell's own copies back, and the blog slot
  // (src/components/blog/BlogSlot.tsx) removes the unmarked ones
  const meta = [
    `<meta data-mb property="og:type" content="${head.type}">`, `<meta data-mb property="og:site_name" content="${SITE_NAME}">`,
    `<meta data-mb property="og:title" content="${e(head.title)}">`, `<meta data-mb property="og:description" content="${e(head.description)}">`,
    `<meta data-mb property="og:url" content="${e(head.canonical)}">`, `<meta data-mb property="og:image" content="${e(head.image)}">`,
    head.imageAlt ? `<meta data-mb property="og:image:alt" content="${e(head.imageAlt)}">` : "",
    `<meta data-mb name="twitter:card" content="summary_large_image">`, `<meta data-mb name="twitter:title" content="${e(head.title)}">`,
    `<meta data-mb name="twitter:description" content="${e(head.description)}">`, `<meta data-mb name="twitter:image" content="${e(head.image)}">`,
    ...head.jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`),
    head.extra ?? "",
  ].join("");
  let robotsSeen = false, descSeen = false, canonSeen = false;
  const out = new HTMLRewriter()
    .on("title", { element: (el) => { el.setInnerContent(head.title); } })
    .on('meta[name="description"]', { element: (el) => { descSeen = true; el.setAttribute("content", head.description); el.setAttribute("data-mb", ""); } })
    .on('link[rel="canonical"]', { element: (el) => { canonSeen = true; el.setAttribute("href", head.canonical); el.setAttribute("data-mb", ""); } })
    .on('meta[name="robots"]', { element: (el) => { robotsSeen = true; el.setAttribute("content", head.robots); el.setAttribute("data-mb", ""); } })
    .on('meta[property^="og:"]', { element: (el) => { el.remove(); } })
    .on('meta[name^="twitter:"]', { element: (el) => { el.remove(); } })
    .on("head", {
      element: (el) => {
        el.onEndTag((end) => {
          end.before(meta
            + (robotsSeen ? "" : `<meta data-mb name="robots" content="${head.robots}">`)
            + (descSeen ? "" : `<meta data-mb name="description" content="${e(head.description)}">`)
            + (canonSeen ? "" : `<link data-mb rel="canonical" href="${e(head.canonical)}">`), { html: true });
        });
      },
    })
    .on("#mb-blog", { element: (el) => { el.setAttribute("data-title", head.title); el.setInnerContent(content, { html: true }); } })
    .transform(res);
  const h = new Headers(out.headers);
  h.set("content-type", "text/html; charset=utf-8");
  h.set("cache-control", "no-cache");
  h.delete("etag");
  h.delete("content-length");
  return new Response(out.body, { status: 200, headers: h });
}

function card(p: Post, big = false): string {
  const mins = readingMinutes(p.words);
  return `<article class="blog-card${big ? " blog-card-big" : ""}">
    <a class="blog-card-media" href="/blog/${p.slug}" tabindex="-1" aria-hidden="true">${p.cover_url ? `<img src="${e(p.cover_url)}" alt="" loading="${big ? "eager" : "lazy"}" decoding="async">` : `<span class="blog-card-blank"></span>`}</a>
    <div class="blog-card-body">
      ${p.category ? `<a class="tag tag-y" href="/blog/category/${encodeURIComponent(slugText(p.category))}">${e(p.category)}</a>` : ""}
      <h2 class="blog-card-title"><a href="/blog/${p.slug}">${e(p.title)}</a></h2>
      ${p.description ? `<p class="blog-card-dek">${e(p.description)}</p>` : ""}
      <p class="blog-card-meta"><time datetime="${iso(p.published_at ?? p.updated_at)}">${date(p.published_at ?? p.updated_at)}</time> · ${mins} min read</p>
    </div>
  </article>`;
}

async function listPage(req: Request, env: Env, url: URL, f: { category?: string; tag?: string }): Promise<Response> {
  const t = now();
  const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page")) || 1));
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const where = [LIVE];
  const binds: unknown[] = [t];
  if (q) { where.push("(title LIKE ? OR description LIKE ? OR body LIKE ?)"); binds.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const { results: all } = await env.DB.prepare(`SELECT id, slug, title, description, cover_url, category, tags, words, published_at, updated_at FROM posts WHERE ${where.join(" AND ")} ORDER BY published_at DESC LIMIT 500`).bind(...binds).all<Post>();
  const cats = [...new Map(all.filter((p) => p.category).map((p) => [slugText(p.category!), p.category!])).entries()];
  let rows = all;
  let label = "";
  if (f.category) { const c = cats.find(([k]) => k === slugText(f.category!)); if (!c) return notFound(env, url); label = c[1]; rows = all.filter((p) => p.category && slugText(p.category) === c[0]); }
  if (f.tag) { label = `#${f.tag}`; rows = all.filter((p) => list(p.tags).includes(f.tag!.toLowerCase())); if (!rows.length) return notFound(env, url); }
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  if (page > pages) return notFound(env, url);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const base = f.category ? `/blog/category/${encodeURIComponent(slugText(f.category))}` : f.tag ? `/blog/tag/${encodeURIComponent(f.tag)}` : "/blog";
  const pageUrl = (n: number) => `${url.origin}${base}${n > 1 ? `?page=${n}` : ""}`;

  const chips = `<nav class="blog-chips" aria-label="Categories"><a class="chip-a${!f.category && !f.tag ? " on" : ""}" href="/blog">All posts</a>${cats.map(([k, n]) => `<a class="chip-a${f.category && slugText(f.category) === k ? " on" : ""}" href="/blog/category/${encodeURIComponent(k)}">${e(n)}</a>`).join("")}</nav>`;
  const search = `<form class="blog-search" action="/blog" method="get" role="search"><input type="search" name="q" value="${e(q)}" placeholder="Search the blog…" aria-label="Search the blog"><button class="btn-y btn-sm" type="submit">Search</button></form>`;
  const heading = label ? `<h2 class="blog-list-label">${e(label)}</h2>` : q ? `<h2 class="blog-list-label">Results for “${e(q)}”</h2>` : "";
  let body: string;
  if (!shown.length) body = `<p class="blog-empty">${q ? "No posts match that search yet." : "New posts are on their way — check back soon."}</p>`;
  else {
    const [first, ...rest] = shown;
    const lead = page === 1 && !q && !label;
    body = `${lead ? card(first, true) : ""}<div class="blog-grid">${(lead ? rest : shown).map((p) => card(p)).join("")}</div>`;
  }
  const nav = pages > 1 ? `<nav class="blog-pager" aria-label="Pages">${page > 1 ? `<a class="btn-g btn-sm" href="${pageUrl(page - 1)}" rel="prev">← Newer</a>` : "<span></span>"}<span class="blog-pager-n">Page ${page} of ${pages}</span>${page < pages ? `<a class="btn-g btn-sm" href="${pageUrl(page + 1)}" rel="next">Older →</a>` : "<span></span>"}</nav>` : "";
  const content = `<div class="blog-list">${search}${chips}${heading}${body}${nav}</div>`;

  const title = label ? `${label} — ${SITE_NAME} Blog` : page > 1 ? `${SITE_NAME} Blog — page ${page}` : `${SITE_NAME} Blog — game guides, tips and news`;
  const description = label ? `Posts about ${label.replace(/^#/, "")} on the ${SITE_NAME} blog: guides, tips and news about free browser games.` : `Guides, tips, tricks and news about ${SITE_NAME}'s free browser games — how to beat levels, new games and updates.`;
  const canonical = pageUrl(page);
  return fill(await shell(env, url, "/blog"), {
    title, description, canonical, robots: q ? "noindex, follow" : "index, follow, max-image-preview:large", type: "website", image: `${url.origin}/og.jpg`,
    jsonld: [
      { "@context": "https://schema.org", "@type": "Blog", name: `${SITE_NAME} Blog`, url: `${url.origin}/blog`, description,
        blogPost: shown.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${url.origin}/blog/${p.slug}`, datePublished: iso(p.published_at ?? p.updated_at), image: p.cover_url ?? undefined })) },
      breadcrumbs(url, [["Blog", "/blog"], ...(label ? [[label, base] as [string, string]] : [])]),
    ],
    extra: `<link rel="alternate" type="application/rss+xml" title="${SITE_NAME} Blog" href="${url.origin}/blog/rss.xml">${page > 1 ? `<link rel="prev" href="${pageUrl(page - 1)}">` : ""}${page < pages ? `<link rel="next" href="${pageUrl(page + 1)}">` : ""}`,
  }, content);
}

function breadcrumbs(url: URL, items: [string, string][]) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"] as [string, string], ...items].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${url.origin}${path}` })) };
}

async function postPage(req: Request, env: Env, url: URL, slug: string, ctx: ExecutionContext): Promise<Response> {
  const t = now();
  let post = await env.DB.prepare(`SELECT * FROM posts WHERE slug = ? AND ${LIVE}`).bind(slug, t).first<Post>();
  let preview = false;
  if (!post && url.searchParams.has("preview")) {
    const u = await currentUser(req, env);
    if (isAdmin(env, u)) { post = await env.DB.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first<Post>(); preview = Boolean(post); }
  }
  if (!post) return notFound(env, url);
  const catalog = await games(env, url);
  const gameCard = (s: string) => {
    const g = catalog.get(s);
    if (!g) return null;
    const img = `${env.ASSET_BASE}${g.hero.replace(/\.webp$/, "-sm.webp")}`;
    return `<a class="blog-game" href="/games/${g.slug}"><img src="${e(img)}" alt="${e(g.title)}" loading="lazy" decoding="async"><span class="blog-game-body"><strong>${e(g.title)}</strong>${g.short ? `<span>${e(g.short)}</span>` : ""}<span class="btn-y btn-sm">Play free</span></span></a>`;
  };
  const r = renderMarkdown(post.body, { game: gameCard, origin: url.origin });
  const faq = list(post.faq) as { q: string; a: string }[];
  const tags = list(post.tags) as string[];
  const linked = (list(post.games) as string[]).map(gameCard).filter(Boolean);
  const mins = readingMinutes(post.words || r.words);
  const pub = post.published_at ?? post.updated_at;
  const canonical = post.canonical || `${url.origin}/blog/${post.slug}`;
  const share = encodeURIComponent(`${url.origin}/blog/${post.slug}`);
  const shareText = encodeURIComponent(post.title);

  const { results: related } = await env.DB.prepare(`SELECT id, slug, title, description, cover_url, category, words, published_at, updated_at FROM posts
    WHERE ${LIVE} AND id != ? ORDER BY (category = ?) DESC, published_at DESC LIMIT 3`).bind(t, post.id, post.category ?? "").all<Post>();

  const toc = r.toc.length >= 3 ? `<aside class="blog-toc" aria-label="On this page"><p class="kicker">On this page</p><ol>${r.toc.map((x) => `<li class="lv${x.level}"><a href="#${x.id}">${e(x.text)}</a></li>`).join("")}${faq.length ? `<li class="lv2"><a href="#faq">FAQ</a></li>` : ""}</ol></aside>` : "";
  const content = `<div class="blog-post">
    ${preview ? `<p class="blog-preview">Preview — this post is a ${post.status === "published" ? "scheduled post" : "draft"} and isn't public yet.</p>` : ""}
    <nav class="blog-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>›</span><a href="/blog">Blog</a>${post.category ? `<span>›</span><a href="/blog/category/${encodeURIComponent(slugText(post.category))}">${e(post.category)}</a>` : ""}</nav>
    <article class="blog-article">
      <header class="blog-head">
        ${post.category ? `<a class="tag tag-y" href="/blog/category/${encodeURIComponent(slugText(post.category))}">${e(post.category)}</a>` : ""}
        <h1 class="h-arena blog-title">${e(post.title)}</h1>
        ${post.description ? `<p class="blog-dek">${e(post.description)}</p>` : ""}
        <p class="blog-meta"><span>By ${e(post.author ?? SITE_NAME)}</span><span>·</span><time datetime="${iso(pub)}">${date(pub)}</time><span>·</span><span>${mins} min read</span>${post.updated_at - pub > 86400 ? `<span>·</span><span>Updated <time datetime="${iso(post.updated_at)}">${date(post.updated_at)}</time></span>` : ""}</p>
      </header>
      ${post.cover_url ? `<figure class="blog-cover"><img src="${e(post.cover_url)}" alt="${e(post.cover_alt ?? post.title)}" fetchpriority="high" decoding="async"></figure>` : ""}
      <div class="blog-layout${toc ? " has-toc" : ""}">
        ${toc}
        <div class="blog-body prose-page">${r.html}
          ${faq.length ? `<section class="blog-faq" aria-labelledby="faq"><h2 id="faq">Frequently asked questions</h2>${faq.map((x) => `<details><summary>${e(x.q)}</summary><div>${renderMarkdown(x.a).html}</div></details>`).join("")}</section>` : ""}
        </div>
      </div>
      ${linked.length ? `<section class="blog-games" aria-label="Games in this post"><h2 class="sec-title">Play the games in this post</h2><div class="blog-game-grid">${linked.join("")}</div></section>` : ""}
      <footer class="blog-foot">
        ${tags.length ? `<div class="blog-tags">${tags.map((x) => `<a href="/blog/tag/${encodeURIComponent(x)}">#${e(x)}</a>`).join("")}</div>` : ""}
        <div class="blog-share"><span class="kicker">Share</span>
          <a href="https://wa.me/?text=${shareText}%20${share}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a href="https://twitter.com/intent/tweet?url=${share}&text=${shareText}" target="_blank" rel="noopener noreferrer">X</a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=${share}" target="_blank" rel="noopener noreferrer">Facebook</a>
          <a href="https://www.linkedin.com/sharing/share-offsite/?url=${share}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </div>
      </footer>
    </article>
    ${related.length ? `<section class="blog-related" aria-label="More posts"><h2 class="sec-title">Keep reading</h2><div class="blog-grid">${related.map((p) => card(p)).join("")}</div></section>` : ""}
  </div>`;

  const image = post.cover_url || `${url.origin}/og.jpg`;
  const description = post.description || r.firstParagraph.slice(0, 160);
  const jsonld: unknown[] = [
    {
      "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title.slice(0, 110), description, image: [image], datePublished: iso(pub), dateModified: iso(post.updated_at),
      author: { "@type": "Person", name: post.author ?? SITE_NAME }, publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: `${url.origin}/icon.png` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical }, url: canonical, wordCount: post.words || r.words, timeRequired: `PT${mins}M`, inLanguage: "en",
      keywords: [post.focus_keyword, ...tags].filter(Boolean).join(", ") || undefined, articleSection: post.category ?? undefined,
    },
    breadcrumbs(url, [["Blog", "/blog"], ...(post.category ? [[post.category, `/blog/category/${encodeURIComponent(slugText(post.category))}`] as [string, string]] : []), [post.title, `/blog/${post.slug}`]]),
  ];
  if (faq.length) jsonld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) });
  void ctx;
  return fill(await shell(env, url, "/blog-post"), {
    title: `${post.seo_title || post.title} | ${SITE_NAME}`, description, canonical, robots: post.noindex || preview ? "noindex, nofollow" : "index, follow, max-image-preview:large, max-snippet:-1",
    type: "article", image, imageAlt: post.cover_alt ?? undefined, jsonld,
    extra: `<meta property="article:published_time" content="${iso(pub)}"><meta property="article:modified_time" content="${iso(post.updated_at)}">${post.category ? `<meta property="article:section" content="${e(post.category)}">` : ""}${tags.map((x) => `<meta property="article:tag" content="${e(x)}">`).join("")}<link rel="alternate" type="application/rss+xml" title="${SITE_NAME} Blog" href="${url.origin}/blog/rss.xml">`,
  }, content);
}

// ---------- feeds

async function sitemap(env: Env, url: URL): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT slug, cover_url, title, updated_at, published_at, noindex, canonical FROM posts WHERE ${LIVE} ORDER BY published_at DESC LIMIT 45000`).bind(now()).all<Post>();
  const newest = results[0]?.updated_at;
  const items = results.filter((p) => !p.noindex && !p.canonical).map((p) => `<url><loc>${url.origin}/blog/${p.slug}</loc><lastmod>${iso(Math.max(p.updated_at, p.published_at ?? 0))}</lastmod>${p.cover_url ? `<image:image><image:loc>${e(p.cover_url)}</image:loc><image:title>${e(p.title)}</image:title></image:image>` : ""}</url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>${url.origin}/blog</loc>${newest ? `<lastmod>${iso(newest)}</lastmod>` : ""}</url>${items.join("")}</urlset>`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}

async function rss(env: Env, url: URL): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT slug, title, description, cover_url, category, author, published_at, updated_at FROM posts WHERE ${LIVE} AND noindex = 0 ORDER BY published_at DESC LIMIT 30`).bind(now()).all<Post>();
  const items = results.map((p) => `<item><title>${e(p.title)}</title><link>${url.origin}/blog/${p.slug}</link><guid isPermaLink="true">${url.origin}/blog/${p.slug}</guid><pubDate>${new Date((p.published_at ?? p.updated_at) * 1000).toUTCString()}</pubDate>${p.category ? `<category>${e(p.category)}</category>` : ""}${p.description ? `<description>${e(p.description)}</description>` : ""}${p.cover_url ? `<enclosure url="${e(p.cover_url)}" type="image/${p.cover_url.split(".").pop() === "jpg" ? "jpeg" : p.cover_url.split(".").pop()}" length="0"/>` : ""}</item>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${SITE_NAME} Blog</title><link>${url.origin}/blog</link><description>Guides, tips and news about ${SITE_NAME}'s free browser games.</description><language>en</language><atom:link href="${url.origin}/blog/rss.xml" rel="self" type="application/rss+xml"/>${items.join("")}</channel></rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}

async function media(env: Env, url: URL): Promise<Response> {
  if (!isLocal(env, url)) return new Response("Not found", { status: 404 });
  const obj = await env.BUCKET.get(decodeURIComponent(url.pathname.slice("/media/".length)));
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, { headers: { "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream", "cache-control": "public, max-age=3600" } });
}

