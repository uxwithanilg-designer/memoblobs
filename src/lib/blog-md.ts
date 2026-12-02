// The blog's Markdown, turned into safe HTML. Shared by the Worker (the live post pages) and the admin editor (its
// preview), so what the admin sees is what goes live. Plain string work: no DOM, no imports.
//
// It supports:
// - headings ## / ### / #### (# becomes ## too: the page's title is the only <h1>), each with an id for the contents;
// - **bold**, *italic*, ~~struck~~, `code`, [links](https://…), ![pictures](url "caption");
// - lists (nested by indenting), > quotes and > [!TIP] / [!NOTE] / [!WARNING] boxes, ``` code blocks ```, tables, ---;
// - {{game:slug}} shows a game's card and {{youtube:ID}} a video.
// Raw HTML is shown as text, never run.

export type TocItem = { id: string; text: string; level: number };
export type Rendered = { html: string; toc: TocItem[]; words: number; firstParagraph: string; images: { src: string; alt: string }[]; links: { href: string; internal: boolean }[]; headings: { level: number; text: string }[] };
export type RenderOptions = { game?: (slug: string) => string | null; origin?: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const stripTags = (s: string) => unesc(s.replace(/<[^>]+>/g, ""));
export const slugText = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";

function safeUrl(u: string): string | null {
  const s = unesc(u).trim();
  if (/^(https?:\/\/|mailto:)/i.test(s) || (s.startsWith("/") && !s.startsWith("//")) || s.startsWith("#")) return esc(s);
  return null;
}

export function countWords(md: string): number {
  const text = md.replace(/```[\s\S]*?```/g, " ").replace(/\{\{[^}]*\}\}/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\]\([^)]*\)/g, "]").replace(/[#>*_`~|[\]-]/g, " ");
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu) ?? []).length;
}

export function renderMarkdown(md: string, opts: RenderOptions = {}): Rendered {
  const out: string[] = [];
  const toc: TocItem[] = [];
  const images: Rendered["images"] = [];
  const links: Rendered["links"] = [];
  const headings: Rendered["headings"] = [];
  const ids = new Map<string, number>();
  let firstParagraph = "";
  const lines = md.replace(/\r\n?/g, "\n").split("\n");

  const inline = (raw: string): string => {
    const code: string[] = [];
    let s = raw.replace(/`([^`]+)`/g, (_, c: string) => `\u0000${code.push(`<code>${esc(c)}</code>`) - 1}\u0000`);
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt: string, url: string) => {
      const u = safeUrl(url);
      if (!u) return alt;
      images.push({ src: unesc(u), alt: unesc(alt) });
      return `<img src="${u}" alt="${alt}" loading="lazy" decoding="async">`;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, url: string) => {
      const u = safeUrl(url);
      if (!u) return text;
      const href = unesc(u);
      const internal = href.startsWith("/") || href.startsWith("#") || (!!opts.origin && href.startsWith(opts.origin));
      links.push({ href, internal });
      return internal ? `<a href="${u}">${text}</a>` : `<a href="${u}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    });
    s = s.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (_, url: string) => { links.push({ href: url, internal: false }); return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`; });
    s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a?: string, b?: string) => `<strong>${a ?? b}</strong>`);
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)|(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, (_, p1?: string, a?: string, p2?: string, b?: string) => `${p1 ?? p2 ?? ""}<em>${a ?? b}</em>`);
    s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => code[Number(i)]);
  };

  const heading = (level: number, text: string) => {
    const lv = Math.min(4, Math.max(2, level));
    const html = inline(text);
    const plain = stripTags(html);
    let id = slugText(plain);
    const n = ids.get(id) ?? 0;
    ids.set(id, n + 1);
    if (n) id = `${id}-${n + 1}`;
    if (lv <= 3) toc.push({ id, text: plain, level: lv });
    headings.push({ level: lv, text: plain });
    out.push(`<h${lv} id="${id}"><a class="blog-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${html}</h${lv}>`);
  };

  const isList = (l: string) => /^\s*([-*+]|\d+[.)])\s+/.test(l);
  const isTableSep = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

  const list = (block: string[]): string => {
    // nested lists by indent: a deeper item opens a list inside the one before it
    type Item = { indent: number; ordered: boolean; text: string };
    const items: Item[] = [];
    for (const l of block) {
      const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
      if (m) items.push({ indent: m[1].replace(/\t/g, "  ").length, ordered: /\d/.test(m[2]), text: m[3] });
      else if (items.length) items[items.length - 1].text += ` ${l.trim()}`;
    }
    let i = 0;
    const build = (indent: number): string => {
      const ordered = items[i].ordered;
      let html = ordered ? "<ol>" : "<ul>";
      while (i < items.length && items[i].indent >= indent) {
        const it = items[i++];
        let li = inline(it.text);
        const task = /^\[( |x)\]\s+/i.exec(it.text);
        if (task) li = `<input type="checkbox" disabled${task[1] !== " " ? " checked" : ""}> ${inline(it.text.slice(task[0].length))}`;
        if (i < items.length && items[i].indent > it.indent) li += build(items[i].indent);
        html += `<li>${li}</li>`;
      }
      return html + (ordered ? "</ol>" : "</ul>");
    };
    let html = "";
    while (i < items.length) html += build(items[i].indent);
    return html;
  };

  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    const html = para.map((l, k) => inline(l.replace(/\s{2,}$/, "")) + (k < para.length - 1 && /\s{2,}$/.test(l) ? "<br>" : "")).join(" ");
    if (!firstParagraph) firstParagraph = stripTags(html);
    out.push(`<p>${html}</p>`);
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { flush(); continue; }
    const fence = /^```\s*([\w+-]*)/.exec(t);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i].trim()); i++) body.push(lines[i]);
      out.push(`<pre><code${fence[1] ? ` class="language-${esc(fence[1])}"` : ""}>${esc(body.join("\n"))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(t);
    if (h) { flush(); heading(h[1].length, h[2]); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { flush(); out.push("<hr>"); continue; }
    const embed = /^\{\{\s*(game|youtube)\s*:\s*([\w-]+)\s*\}\}$/.exec(t);
    if (embed) {
      flush();
      if (embed[1] === "youtube" && /^[\w-]{6,20}$/.test(embed[2])) {
        out.push(`<div class="blog-video"><iframe src="https://www.youtube-nocookie.com/embed/${embed[2]}" title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`);
      } else if (embed[1] === "game") {
        const card = opts.game?.(embed[2].toLowerCase());
        if (card) out.push(card);
      }
      continue;
    }
    const fig = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(t);
    if (fig) {
      flush();
      const u = safeUrl(esc(fig[2]));
      if (u) {
        images.push({ src: unesc(u), alt: fig[1] });
        out.push(`<figure><img src="${u}" alt="${esc(fig[1])}" loading="lazy" decoding="async">${fig[3] ? `<figcaption>${inline(fig[3])}</figcaption>` : ""}</figure>`);
      }
      continue;
    }
    if (/^>/.test(t)) {
      flush();
      const body: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].trim().replace(/^>\s?/, ""));
      i--;
      const call = /^\[!(TIP|NOTE|WARNING|INFO)\]\s*(.*)$/i.exec(body[0] ?? "");
      if (call) {
        const kind = call[1].toLowerCase();
        const rest = [call[2], ...body.slice(1)].filter(Boolean).join(" ");
        out.push(`<div class="blog-callout blog-${kind}"><strong>${kind === "tip" ? "Tip" : kind === "warning" ? "Heads up" : "Note"}</strong> ${inline(rest)}</div>`);
      } else {
        out.push(`<blockquote>${body.join("\n").split(/\n{2,}/).map((p) => `<p>${inline(p.replace(/\n/g, " "))}</p>`).join("")}</blockquote>`);
      }
      continue;
    }
    if (t.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      flush();
      const head = cells(t);
      const aligns = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : ""));
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|") && lines[i].trim(); i++) rows.push(cells(lines[i]));
      i--;
      const td = (tag: string, c: string, k: number) => `<${tag}${aligns[k] ? ` style="text-align:${aligns[k]}"` : ""}>${inline(c)}</${tag}>`;
      out.push(`<div class="blog-table"><table><thead><tr>${head.map((c, k) => td("th", c, k)).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, k) => td("td", r[k] ?? "", k)).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    if (isList(line)) {
      flush();
      const block: string[] = [];
      for (; i < lines.length && (isList(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && block.length)); i++) block.push(lines[i]);
      i--;
      out.push(list(block));
      continue;
    }
    para.push(t);
  }
  flush();
  return { html: out.join("\n"), toc, words: countWords(md), firstParagraph, images, links, headings };
}

export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 220));
