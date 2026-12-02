import type { Metadata } from "next";
import { BlogSlot, BLOG_FALLBACK } from "@/components/blog/BlogSlot";

// The shell every blog post is shown in: /blog/<slug> is answered by the Worker (worker/blog.ts), which takes this page
// and fills in the post and its head (title, description, canonical, robots, Open Graph, structured data). This address
// itself answers 404 (the Worker) and is closed to crawlers in robots.txt. No robots rule here: the page's scripts would
// copy it onto every post.
export const metadata: Metadata = {
  title: "Blog post",
  description: "A post from the MOMOBLOBS blog.",
  alternates: { canonical: "/blog-post" },
};

export default function BlogPostShell() {
  return (
    <section className="relative mx-auto max-w-7xl px-4 pt-5 pb-10 sm:px-6 lg:pt-7">
      <BlogSlot fallback={BLOG_FALLBACK} />
    </section>
  );
}
