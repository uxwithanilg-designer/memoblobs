"use client";
// Writing a blog post: Markdown with a toolbar, a live preview (the same renderer as the live page), pictures uploaded to
// R2 (button, drag and drop, or paste), cover, category, tags, featured games, FAQ, and the SEO panel (score and checks,
// Google and social previews, SEO title, description, focus keyword, slug, canonical, noindex). Save as a draft, publish
// now, or schedule. A published post is on the site straight away.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold, CheckCircle2, CircleAlert, Code, Eye, Gamepad2, Heading2, Heading3, Image as ImageIcon, Italic, Lightbulb, Link2, List,
  ListOrdered, Minus, PenLine, Plus, Quote, Save, Send, Table, Trash2, Upload, XCircle, Video,
} from "lucide-react";
import { renderMarkdown, slugText, readingMinutes } from "@/lib/blog-md";
import { loadCatalog } from "@/lib/catalog-data";
import { cdn } from "@/lib/cdn";
import { api, uploadPicture, type Post, go } from "./lib";
import { analyze } from "./seo";
import { Card } from "./Overview";
import { statusOf } from "./Posts";

type Faq = { q: string; a: string };
type Form = {
  title: string; slug: string; slugTouched: boolean; seoTitle: string; description: string; keyword: string; body: string; cover: string; coverAlt: string;
  category: string; tags: string; games: string[]; faq: Faq[]; canonical: string; noindex: boolean; author: string; when: string;
};
type GameLite = { slug: string; title: string; hero: string };

const empty: Form = { title: "", slug: "", slugTouched: false, seoTitle: "", description: "", keyword: "", body: "", cover: "", coverAlt: "", category: "", tags: "", games: [], faq: [], canonical: "", noindex: false, author: "", when: "" };
const parse = <T,>(s: string, d: T): T => { try { return JSON.parse(s) as T; } catch { return d; } };
const toLocal = (t: number | null) => (t ? new Date(t * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const fromLocal = (s: string) => (s ? Math.floor(new Date(s).getTime() / 1000) : null);
const CATEGORIES = ["Guides", "Tips & tricks", "News", "Updates", "Game reviews", "Lists"];
const TOOLS: { id: string; icon: React.ComponentType<{ className?: string }>; label: string }[] = [
  { id: "h2", icon: Heading2, label: "Heading" }, { id: "h3", icon: Heading3, label: "Subheading" }, { id: "b", icon: Bold, label: "Bold" },
  { id: "i", icon: Italic, label: "Italic" }, { id: "link", icon: Link2, label: "Link" }, { id: "ul", icon: List, label: "List" },
  { id: "ol", icon: ListOrdered, label: "Numbered list" }, { id: "quote", icon: Quote, label: "Quote" }, { id: "tip", icon: Lightbulb, label: "Tip box" },
  { id: "code", icon: Code, label: "Code" }, { id: "table", icon: Table, label: "Table" }, { id: "hr", icon: Minus, label: "Divider" },
  { id: "game", icon: Gamepad2, label: "Game card" }, { id: "yt", icon: Video, label: "YouTube video" },
];

export function PostEditor({ id }: { id: string | null }) {
  const [f, setF] = useState<Form>(empty);
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [view, setView] = useState<"write" | "split" | "preview">("split");
  const [games, setGames] = useState<GameLite[]>([]);
  const [dirty, setDirty] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { loadCatalog().then(({ games }) => setGames(games.map((g) => ({ slug: g.slug, title: g.title, hero: g.hero })))).catch(() => {}); }, []);
  useEffect(() => {
    if (!id) return;
    api<{ post: Post }>(`/posts/${id}`).then(({ post: p }) => {
      setPost(p);
      setF({
        title: p.title, slug: p.slug, slugTouched: true, seoTitle: p.seo_title ?? "", description: p.description ?? "", keyword: p.focus_keyword ?? "", body: p.body,
        cover: p.cover_url ?? "", coverAlt: p.cover_alt ?? "", category: p.category ?? "", tags: parse<string[]>(p.tags, []).join(", "), games: parse<string[]>(p.games, []),
        faq: parse<Faq[]>(p.faq, []), canonical: p.canonical ?? "", noindex: Boolean(p.noindex), author: p.author ?? "", when: p.status === "published" ? toLocal(p.published_at) : "",
      });
    }).catch((e: Error) => setMsg({ ok: false, text: e.message })).finally(() => setLoading(false));
  }, [id]);

  const set = useCallback(<K extends keyof Form>(k: K, v: Form[K]) => {
    setDirty(true);
    setF((s) => {
      const n = { ...s, [k]: v };
      if (k === "title" && !s.slugTouched) n.slug = slugText(String(v)).slice(0, 80);
      return n;
    });
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---------- the toolbar: wrap the selection or insert at the cursor
  const insert = useCallback((before: string, after = "", placeholder = "") => {
    const ta = area.current;
    if (!ta) { set("body", f.body + before + placeholder + after); return; }
    const { selectionStart: a, selectionEnd: b, value } = ta;
    const sel = value.slice(a, b) || placeholder;
    const next = value.slice(0, a) + before + sel + after + value.slice(b);
    set("body", next);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(a + before.length, a + before.length + sel.length); });
  }, [f.body, set]);
  const block = useCallback((text: string) => {
    const ta = area.current;
    const v = ta?.value ?? f.body;
    const at = ta?.selectionStart ?? v.length;
    const pre = v.slice(0, at);
    const gap = !pre || pre.endsWith("\n\n") ? "" : pre.endsWith("\n") ? "\n" : "\n\n";
    insert(`${gap}${text}\n\n`);
  }, [f.body, insert]);

  const [uploading, setUploading] = useState(false);
  const addPictures = useCallback(async (files: FileList | File[], cover = false) => {
    const list = Array.from(files).filter((x) => x.type.startsWith("image/"));
    if (!list.length) return;
    setUploading(true);
    try {
      for (const file of list) {
        const alt = cover ? f.coverAlt || f.title : window.prompt(`Describe "${file.name}" in a few words (alt text, for Google and screen readers):`, "") ?? "";
        const m = await uploadPicture(file, alt);
        if (cover) { set("cover", m.url); if (!f.coverAlt) set("coverAlt", alt); }
        else block(`![${alt.replace(/[[\]]/g, "")}](${m.url})`);
      }
    } catch (e) { setMsg({ ok: false, text: `Upload failed: ${(e as Error).message}` }); } finally { setUploading(false); }
  }, [block, f.coverAlt, f.title, set]);

  const runTool = useCallback((id: string) => {
    if (id === "h2") block("## Heading");
    else if (id === "h3") block("### Subheading");
    else if (id === "b") insert("**", "**", "bold text");
    else if (id === "i") insert("*", "*", "italic text");
    else if (id === "link") { const u = window.prompt("Link address (https://… or /games/…):", "https://"); if (u) insert("[", `](${u})`, "link text"); }
    else if (id === "ul") block("- First point\n- Second point\n- Third point");
    else if (id === "ol") block("1. First step\n2. Second step\n3. Third step");
    else if (id === "quote") block("> A quote");
    else if (id === "tip") block("> [!TIP] A helpful tip.");
    else if (id === "code") insert("`", "`", "code");
    else if (id === "table") block("| Column | Column |\n|---|---|\n| Cell | Cell |");
    else if (id === "hr") block("---");
    else if (id === "game") { const g = window.prompt(`Game slug (e.g. ${games[0]?.slug ?? "voxel-vanguard"}):`, ""); if (g) block(`{{game:${g.trim()}}}`); }
    else if (id === "yt") {
      const v = window.prompt("YouTube link or video id:", "");
      const m = v && (/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{6,20})/.exec(v)?.[1] ?? (/^[\w-]{6,20}$/.test(v) ? v : null));
      if (m) block(`{{youtube:${m}}}`);
    }
  }, [block, insert, games]);

  // a publish time in the future: the button schedules instead (checked when the time changes, not on every draw)
  const [future, setFuture] = useState(false);
  useEffect(() => { const t = setTimeout(() => setFuture(Boolean(f.when) && (fromLocal(f.when) ?? 0) > Date.now() / 1000), 0); return () => clearTimeout(t); }, [f.when]);

  // ---------- save
  const save = useCallback(async (status: "draft" | "published") => {
    if (!f.title.trim()) { setMsg({ ok: false, text: "Give the post a title first." }); return; }
    setSaving(true); setMsg(null);
    const body = {
      title: f.title, slug: f.slug || slugText(f.title), seo_title: f.seoTitle, description: f.description, focus_keyword: f.keyword, body: f.body,
      cover_url: f.cover, cover_alt: f.coverAlt, category: f.category, tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean), games: f.games,
      faq: f.faq.filter((x) => x.q.trim() && x.a.trim()), canonical: f.canonical, noindex: f.noindex, author: f.author, status,
      published_at: status === "published" ? fromLocal(f.when) : null,
    };
    try {
      const r = await api<{ post: Post }>(id ? `/posts/${id}` : "/posts", { method: id ? "PUT" : "POST", json: body });
      setPost(r.post);
      setDirty(false);
      const st = statusOf(r.post);
      setMsg({ ok: true, text: st.label === "Live" ? "Published — it's live on the blog." : st.label === "Scheduled" ? "Scheduled — it goes live at the time you set." : "Draft saved." });
      if (!id) { window.history.replaceState(null, "", `#/posts/${r.post.id}`); go(`posts/${r.post.id}`); }
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setSaving(false); }
  }, [f, id]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); void save(post?.status === "published" ? "published" : "draft"); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [save, post?.status]);

  // ---------- preview and SEO
  const byslug = useMemo(() => new Map(games.map((g) => [g.slug, g])), [games]);
  const preview = useMemo(() => renderMarkdown(f.body, {
    game: (s) => { const g = byslug.get(s); return g ? `<a class="blog-game" href="/games/${g.slug}"><img src="${cdn(g.hero.replace(/\.webp$/, "-sm.webp"))}" alt=""><span class="blog-game-body"><strong>${g.title}</strong><span class="btn-y btn-sm">Play free</span></span></a>` : `<p class="blog-callout blog-warning"><strong>Unknown game</strong> "${s}"</p>`; },
  }), [f.body, byslug]);
  const seo = useMemo(() => analyze({ title: f.title, seoTitle: f.seoTitle, description: f.description, keyword: f.keyword, slug: f.slug, body: f.body, cover: f.cover, coverAlt: f.coverAlt, faqCount: f.faq.filter((x) => x.q && x.a).length }), [f]);

  if (loading) return <p className="text-white/50">Loading the post…</p>;
  const st = post ? statusOf(post) : null;
  const live = st?.label === "Live";
  const input = "h-10 w-full rounded-xl border border-[var(--line)] bg-[#0f1626] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#ffc21a]/60";

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="kicker text-[#ffc21a]"><a href="#/posts" className="hover:underline">Blog posts</a> › {id ? "Edit" : "New post"}</p>
          <h1 className="h-arena truncate text-2xl">{f.title || "Untitled post"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {st && <span className={`rounded-md px-2 py-1 text-[11px] font-bold ${st.cls}`}>{st.label}</span>}
          {post && <a href={`/blog/${post.slug}${live ? "" : "?preview=1"}`} target="_blank" rel="noreferrer" className="btn-g btn-sm"><Eye className="size-4" /> {live ? "View" : "Preview"}</a>}
          <button disabled={saving} onClick={() => save("draft")} className="btn-g btn-sm"><Save className="size-4" /> {live ? "Unpublish" : "Save draft"}</button>
          <button disabled={saving} onClick={() => save("published")} className="btn-y btn-sm"><Send className="size-4" /> {live ? "Update" : future ? "Schedule" : "Publish"}</button>
        </div>
      </header>
      {msg && <p role="status" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${msg.ok ? "bg-[#4ff0d6]/10 text-[#7ff5e2]" : "bg-[#ff4d6d]/12 text-[#ffb3c4]"}`}>{msg.text}</p>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-4">
          <input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Post title" className="w-full rounded-2xl border border-[var(--line)] bg-[#0f1626] px-4 py-3.5 font-display text-2xl font-bold outline-none placeholder:text-white/25 focus:border-[#ffc21a]/60" />
          <Card className="!p-0">
            <div className="flex flex-wrap items-center gap-0.5 border-b border-white/[0.06] p-2">
              {TOOLS.map((t) => <button key={t.id} type="button" onClick={() => runTool(t.id)} title={t.label} aria-label={t.label} className="grid size-9 place-items-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white"><t.icon className="size-[17px]" /></button>)}
              <label title="Add pictures" className="grid size-9 cursor-pointer place-items-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white">
                <ImageIcon className="size-[17px]" /><input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void addPictures(e.target.files); e.target.value = ""; }} />
              </label>
              {uploading && <span className="ml-2 text-xs text-[#ffc21a]">Uploading…</span>}
              <span className="ml-auto flex rounded-lg bg-white/[0.05] p-0.5 text-xs font-bold">
                {(["write", "split", "preview"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={`rounded-md px-2.5 py-1.5 capitalize ${view === v ? "bg-white/15 text-white" : "text-white/55"}`}>{v === "write" ? <PenLine className="inline size-3.5" /> : v === "preview" ? <Eye className="inline size-3.5" /> : null} {v}</button>)}
              </span>
            </div>
            <div className={`grid ${view === "split" ? "lg:grid-cols-2" : ""}`}>
              {view !== "preview" && (
                <textarea ref={area} value={f.body} onChange={(e) => set("body", e.target.value)} spellCheck
                  onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addPictures(e.dataTransfer.files); } }}
                  onPaste={(e) => { const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); void addPictures(files); } }}
                  placeholder={"Start writing…\n\n## A section heading\n\nText with **bold**, *italic* and [links](/games/voxel-vanguard).\n\n{{game:voxel-vanguard}}"}
                  className="min-h-[560px] w-full resize-y bg-transparent p-4 font-mono text-[13.5px] leading-relaxed text-white/90 outline-none placeholder:text-white/25" />
              )}
              {view !== "write" && (
                <div className={`blog-body prose-page max-h-[760px] min-h-[560px] overflow-y-auto p-5 ${view === "split" ? "border-t border-white/[0.06] lg:border-t-0 lg:border-l" : ""}`}>
                  {preview.html ? <div dangerouslySetInnerHTML={{ __html: preview.html }} /> : <p className="text-white/35">The preview shows here.</p>}
                </div>
              )}
            </div>
            <div className="flex justify-between border-t border-white/[0.06] px-4 py-2 text-xs text-white/45">
              <span>{seo.words} words · {readingMinutes(seo.words)} min read · {preview.toc.length} sections</span>
              <span>Markdown · Ctrl+S saves · drop or paste pictures</span>
            </div>
          </Card>

          <Card title="FAQ (shows as rich results in Google)" right={<button onClick={() => set("faq", [...f.faq, { q: "", a: "" }])} className="btn-g btn-sm"><Plus className="size-4" /> Add a question</button>}>
            <div className="grid gap-3">
              {f.faq.map((x, i) => (
                <div key={i} className="grid gap-2 rounded-xl border border-white/[0.06] p-3">
                  <div className="flex gap-2">
                    <input value={x.q} onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)))} placeholder="Question" className={input} />
                    <button onClick={() => set("faq", f.faq.filter((_, j) => j !== i))} aria-label="Remove question" className="grid size-10 shrink-0 place-items-center rounded-xl text-white/50 hover:bg-[#ff4d6d]/15 hover:text-[#ff8fa3]"><Trash2 className="size-4" /></button>
                  </div>
                  <textarea value={x.a} onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} placeholder="Answer (Markdown works)" rows={2} className={`${input} h-auto py-2`} />
                </div>
              ))}
              {!f.faq.length && <p className="text-sm text-white/40">No questions yet. Two to five real questions players ask is ideal.</p>}
            </div>
          </Card>
        </div>

        <div className="grid gap-4 xl:sticky xl:top-4">
          <Card title="Publish">
            <label className="block text-xs font-semibold text-white/55">Publish date and time (leave empty for now; a future time schedules it)</label>
            <input type="datetime-local" value={f.when} onChange={(e) => set("when", e.target.value)} className={`${input} mt-1.5`} />
            <label className="mt-3 block text-xs font-semibold text-white/55">Author</label>
            <input value={f.author} onChange={(e) => set("author", e.target.value)} placeholder="Your name (default)" className={`${input} mt-1.5`} />
            <p className="mt-3 text-xs text-white/40">{post ? `Last saved ${new Date(post.updated_at * 1000).toLocaleString()}` : "Not saved yet"}{dirty ? " · unsaved changes" : ""}</p>
          </Card>

          <Card title="SEO score" right={<span className={`rounded-lg px-2.5 py-1 font-display text-lg font-bold ${seo.score >= 80 ? "bg-[#4ff0d6]/15 text-[#7ff5e2]" : seo.score >= 55 ? "bg-[#ffc21a]/15 text-[#ffd76a]" : "bg-[#ff4d6d]/15 text-[#ff8fa3]"}`}>{seo.score}</span>}>
            <ul className="grid gap-1.5">
              {seo.checks.map((c, i) => (
                <li key={i} className="flex gap-2 text-[13px]" title={c.tip}>
                  {c.ok === true ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#4ff0d6]" /> : c.ok === "warn" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#ffc21a]" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-[#ff6f91]" />}
                  <span><span className={c.ok === true ? "text-white/75" : "text-white"}>{c.label}</span>{c.ok !== true && c.tip && <span className="block text-[11.5px] text-white/40">{c.tip}</span>}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Search & social">
            <div className="rounded-xl bg-white p-3.5 text-left">
              <p className="truncate text-[12px] text-[#4d5156]">momoblobs.com › blog › {f.slug || "your-post"}</p>
              <p className="mt-0.5 line-clamp-1 text-[17px] leading-snug text-[#1a0dab]">{(f.seoTitle || f.title || "Your post title")} | MOMOBLOBS</p>
              <p className="mt-0.5 line-clamp-2 text-[13px] text-[#4d5156]">{f.description || preview.firstParagraph || "Your meta description shows here."}</p>
            </div>
            <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
              <div className="aspect-[1.91/1] bg-white/[0.05]">{f.cover && <img src={f.cover} alt="" className="size-full object-cover" />}</div>
              <div className="bg-white/[0.04] p-2.5"><p className="text-[11px] text-white/40 uppercase">momoblobs.com</p><p className="line-clamp-1 text-sm font-bold">{f.seoTitle || f.title || "Your post title"}</p></div>
            </div>
            <Field label="SEO title" hint={`${(f.seoTitle || f.title).length + 12}/65`}><input value={f.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={f.title || "Defaults to the post title"} className={input} /></Field>
            <Field label="Meta description" hint={`${f.description.length}/160`}><textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} placeholder="What the post gives the reader, in one or two sentences." className={`${input} h-auto py-2`} /></Field>
            <Field label="Focus keyword"><input value={f.keyword} onChange={(e) => set("keyword", e.target.value)} placeholder="e.g. voxel vanguard tips" className={input} /></Field>
            <Field label="URL" hint={`/blog/${f.slug || "…"}`}><input value={f.slug} onChange={(e) => { set("slug", slugText(e.target.value)); set("slugTouched", true); }} placeholder="post-url" className={input} /></Field>
            <Field label="Canonical URL (only if this post first appeared elsewhere)"><input value={f.canonical} onChange={(e) => set("canonical", e.target.value)} placeholder="https://…" className={input} /></Field>
            <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.noindex} onChange={(e) => set("noindex", e.target.checked)} className="accent-[#ff9a1f]" /> Hide from search engines (noindex)</label>
          </Card>

          <Card title="Cover picture">
            {f.cover ? (
              <div className="relative overflow-hidden rounded-xl"><img src={f.cover} alt={f.coverAlt} className="aspect-video w-full object-cover" /><button onClick={() => set("cover", "")} className="absolute top-2 right-2 rounded-lg bg-black/70 px-2 py-1 text-xs font-bold">Remove</button></div>
            ) : (
              <label className="grid aspect-video cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 text-center text-sm text-white/50 hover:border-[#ffc21a]/60 hover:text-white">
                <span><Upload className="mx-auto mb-1.5 size-6" />Upload a cover (1600×900 is ideal)</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files) void addPictures(e.target.files, true); e.target.value = ""; }} />
              </label>
            )}
            <Field label="Cover alt text"><input value={f.coverAlt} onChange={(e) => set("coverAlt", e.target.value)} placeholder="What's in the picture" className={input} /></Field>
          </Card>

          <Card title="Category, tags & games">
            <Field label="Category">
              <input list="blog-cats" value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Guides" className={input} />
              <datalist id="blog-cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <Field label="Tags (comma separated)"><input value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="shooting, tips, 3d" className={input} /></Field>
            <Field label="Games to feature under the post">
              <select value="" onChange={(e) => { if (e.target.value && !f.games.includes(e.target.value)) set("games", [...f.games, e.target.value]); }} className={input}>
                <option value="">Add a game…</option>
                {games.filter((g) => !f.games.includes(g.slug)).map((g) => <option key={g.slug} value={g.slug}>{g.title}</option>)}
              </select>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {f.games.map((s) => <button key={s} onClick={() => set("games", f.games.filter((x) => x !== s))} className="rounded-lg bg-white/[0.07] px-2 py-1 text-xs font-semibold hover:bg-[#ff4d6d]/20">{byslug.get(s)?.title ?? s} ✕</button>)}
              </div>
            </Field>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex justify-between gap-2 text-xs font-semibold text-white/55"><span>{label}</span>{hint && <span className="text-white/35">{hint}</span>}</div>
      {children}
    </div>
  );
}
