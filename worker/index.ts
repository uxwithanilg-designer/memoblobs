// The MOMOBLOBS Worker. The site itself is static files (out/), served straight by Cloudflare; this script only runs
// for the paths listed in wrangler.jsonc → assets.run_worker_first:
//   /auth/*   signing in (Google, Facebook)            → auth.ts
//   /api/*    accounts, scores, saves, admin           → api.ts, admin.ts
//   /blog…    the blog, live from the database         → blog.ts
// Everything else falls through to the static files.
import type { Env } from "./env";
import { handleAuth } from "./auth";
import { handleApi } from "./api";
import { handleBlog } from "./blog";
import { json, secure } from "./util";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p.startsWith("/auth/")) return secure(await handleAuth(req, env, url));
      if (p.startsWith("/api/")) return secure(await handleApi(req, env, url, ctx));
      if (p === "/blog" || p.startsWith("/blog/") || p === "/blog-post" || p === "/blog-sitemap.xml" || p.startsWith("/media/")) return secure(await handleBlog(req, env, url, ctx));
    } catch (err) {
      console.error("worker error", p, err);
      if (p.startsWith("/api/")) return json({ error: "Something went wrong. Please try again." }, 500);
      return new Response("Something went wrong. Please try again in a moment.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
