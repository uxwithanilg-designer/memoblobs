import type { MetadataRoute } from "next";
import { abs, SITE } from "@/lib/site";

/** built once into a static file (the whole site is prerendered; Cloudflare serves it as files) */
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/play", "/profile", "/settings", "/login", "/admin", "/blog-post", "/api/", "/auth/"] },
      // AI answer engines may read and cite the public pages (GEO / AI search visibility)
      { userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"], allow: "/", disallow: ["/play"] },
    ],
    // the blog's own sitemap is made by the Worker from the database (worker/blog.ts), so new posts are in it at once
    sitemap: [abs("/sitemap.xml"), abs("/blog-sitemap.xml")],
    host: SITE.url,
  };
}
