// The blog editor's SEO check: what a search engine (and a reader) will see, scored against the usual rules — title and
// description length, the focus keyword in the right places, headings, length, pictures with alt text, links,
// readability — so the admin can fix each red or amber point before publishing.
import { renderMarkdown, slugText } from "@/lib/blog-md";

export type Check = { ok: boolean | "warn"; label: string; tip?: string };
export type SeoReport = { score: number; checks: Check[]; words: number; minutes: number };

const has = (text: string, kw: string) => Boolean(kw) && text.toLowerCase().includes(kw.toLowerCase());

export function analyze(p: { title: string; seoTitle: string; description: string; keyword: string; slug: string; body: string; cover: string; coverAlt: string; faqCount: number }): SeoReport {
  const r = renderMarkdown(p.body);
  const title = p.seoTitle || p.title;
  const kw = p.keyword.trim();
  const checks: Check[] = [];
  const add = (ok: Check["ok"], label: string, tip?: string) => checks.push({ ok, label, tip });

  const tl = `${title} | MOMOBLOBS`.length;
  add(tl >= 35 && tl <= 65 ? true : tl < 25 || tl > 75 ? false : "warn", `SEO title length: ${tl} characters`, "Aim for 35–65 characters (with \" | MOMOBLOBS\"), so Google shows it whole.");
  const dl = p.description.trim().length;
  add(dl >= 120 && dl <= 160 ? true : dl === 0 || dl < 70 || dl > 180 ? false : "warn", `Meta description: ${dl} characters`, "Write 120–160 characters that make people want to click.");
  if (!kw) add(false, "No focus keyword", "Pick the main phrase people would search for (e.g. \"voxel vanguard tips\").");
  else {
    add(has(title, kw), "Focus keyword in the SEO title", "Put the keyword in the title, near the start if you can.");
    add(has(p.description, kw), "Focus keyword in the meta description");
    add(has(p.slug.replace(/-/g, " "), kw) || p.slug.includes(slugText(kw)), "Focus keyword in the URL (slug)");
    add(has(r.firstParagraph, kw), "Focus keyword in the first paragraph", "Mention the keyword in the opening lines.");
    add(r.headings.some((h) => has(h.text, kw)) ? true : "warn", "Focus keyword in a subheading (H2/H3)");
    const count = kw ? (p.body.toLowerCase().match(new RegExp(kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) ?? []).length : 0;
    const density = r.words ? (count * kw.split(/\s+/).length * 100) / r.words : 0;
    add(density >= 0.5 && density <= 2.5 ? true : count === 0 ? false : "warn", `Keyword used ${count}× (${density.toFixed(1)}%)`, "About 0.5–2.5% of the words is natural; don't stuff it.");
  }
  add(r.words >= 600 ? true : r.words >= 300 ? "warn" : false, `${r.words} words`, "Guides rank better with 600+ words of real help.");
  const h2 = r.headings.filter((h) => h.level === 2).length;
  add(h2 >= 2 ? true : h2 === 1 ? "warn" : false, `${h2} H2 subheadings`, "Break the post into sections with ## subheadings (they also make the table of contents).");
  add(Boolean(p.cover), "Cover picture", "Posts with a cover get a big picture in Google Discover and when shared.");
  add(!p.cover || p.coverAlt.trim().length >= 5, "Cover picture has alt text", "Describe the picture in a few words (for screen readers and Google Images).");
  const noAlt = r.images.filter((i) => !i.alt.trim()).length;
  add(noAlt === 0, noAlt ? `${noAlt} picture(s) without alt text` : `All ${r.images.length} pictures have alt text`);
  const internal = r.links.filter((l) => l.internal).length + (p.body.match(/\{\{game:/g) ?? []).length;
  add(internal >= 1 ? true : false, `${internal} link(s) to MOMOBLOBS pages or games`, "Link to the games you talk about ({{game:slug}} or /games/slug).");
  const external = r.links.filter((l) => !l.internal).length;
  add(external >= 1 ? true : "warn", `${external} link(s) to other sites`, "A link to a useful outside source can help.");
  add(p.faqCount > 0 ? true : "warn", p.faqCount ? `${p.faqCount} FAQ answers (FAQ rich results)` : "No FAQ", "A few questions and answers can show up right in Google's results.");
  // readability: average sentence length
  const text = r.html.replace(/<[^>]+>/g, " ");
  const sentences = text.split(/[.!?]+\s/).filter((x) => x.trim().split(/\s+/).length > 2);
  const avg = sentences.length ? r.words / sentences.length : 0;
  add(!sentences.length ? "warn" : avg <= 20 ? true : avg <= 26 ? "warn" : false, sentences.length ? `Average sentence: ${avg.toFixed(0)} words` : "Readability: write a few sentences first", "Short sentences (under ~20 words) are easier to read.");
  const paras = r.html.split("<p>").slice(1).map((x) => x.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length);
  const long = paras.filter((n) => n > 120).length;
  add(long === 0, long ? `${long} very long paragraph(s)` : "Paragraphs are a good length", "Keep paragraphs under ~120 words.");

  const score = Math.round((checks.reduce((s, c) => s + (c.ok === true ? 1 : c.ok === "warn" ? 0.5 : 0), 0) / checks.length) * 100);
  return { score, checks, words: r.words, minutes: Math.max(1, Math.round(r.words / 220)) };
}
