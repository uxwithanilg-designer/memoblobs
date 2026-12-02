"use client";
// Where a blog page's content goes. The Worker (worker/blog.ts) fills this element in the HTML it sends, from the
// database, and writes the page's real title on it (data-title); React keeps that HTML as it is.
// - Head: the Worker marks every head tag it sets (description, canonical, robots, Open Graph, Twitter) with data-mb.
//   Once the page's scripts run, Next puts the shell page's own title and tags back; this restores the title and removes
//   the unmarked copies — for the tab, and for search engines that run scripts.
// - Back / Forward: if the in-app router ever draws this page by itself (after leaving it), it only has the placeholder,
//   so the page reloads once to get the real content from the Worker.
import { useEffect, useRef } from "react";

const KEY = "momoblobs:blog-reload";
const SHELL_TAGS = ['meta[name="description"]', 'link[rel="canonical"]', 'meta[name="robots"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]']
  .map((s) => `${s}:not([data-mb])`).join(",");

export function BlogSlot({ fallback }: { fallback: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const title = el.dataset.title;
    if (title) {
      const fix = () => {
        if (document.title !== title) document.title = title;
        document.head.querySelectorAll(SHELL_TAGS).forEach((t) => t.remove());
      };
      fix();
      const mo = new MutationObserver(fix);
      mo.observe(document.head, { childList: true, subtree: true, characterData: true });
      return () => mo.disconnect();
    }
    if (!el.querySelector("[data-blog-fallback]")) return;
    const here = window.location.pathname + window.location.search;
    try {
      const last = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { u: string; at: number } | null;
      // the static site alone (no Worker yet) only ever has the placeholder: reload once, not forever
      if (last?.u === here && Date.now() - last.at < 15_000) return;
      sessionStorage.setItem(KEY, JSON.stringify({ u: here, at: Date.now() }));
    } catch { return; }
    window.location.reload();
  }, []);
  return <div id="mb-blog" ref={ref} dangerouslySetInnerHTML={{ __html: fallback }} suppressHydrationWarning />;
}

export const BLOG_FALLBACK = `<p class="blog-empty" data-blog-fallback>New posts are on their way — check back soon.</p>`;
