import type { Metadata } from "next";
import { BlogSlot, BLOG_FALLBACK } from "@/components/blog/BlogSlot";

// The blog's list page is a shell: the Worker (worker/blog.ts) fills in the posts from the database on every visit,
// with this page's frame around them, and rewrites the title, description and canonical for each list (category, tag,
// page 2…). Link here with a plain <a href="/blog">, never next/link (the in-app router only has the empty shell).
export const metadata: Metadata = {
  title: "MOMOBLOBS Blog — game guides, tips and news",
  description: "Guides, tips, tricks and news about MOMOBLOBS's free browser games — how to beat levels, new games and updates.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <section className="relative mx-auto max-w-7xl px-4 pt-5 pb-10 sm:px-6 lg:pt-7">
      <div className="relative isolate mb-6 overflow-hidden rounded-[24px] border border-[var(--line)] p-5 sm:p-8"
        style={{ background: "radial-gradient(70% 140% at 0% 0%, rgb(255 194 26 / 0.14), transparent 60%), radial-gradient(60% 120% at 100% 100%, rgb(124 58 237 / 0.22), transparent 60%), linear-gradient(115deg, #121a2e, #17183a)" }}>
        <div aria-hidden className="hero-stripes absolute inset-0 -z-10" />
        <p className="kicker mb-2 text-[#ffc21a]">The MOMOBLOBS blog</p>
        <h1 className="h-arena text-[clamp(28px,4.4vw,52px)] text-white">Guides, tips &amp; news</h1>
        <p className="mt-3 max-w-2xl text-[16px] text-white/65">How to beat the hardest levels, the best tricks for every game, and what&apos;s new on MOMOBLOBS.</p>
      </div>
      <BlogSlot fallback={BLOG_FALLBACK} />
    </section>
  );
}
