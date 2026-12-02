"use client";
// Blog posts: every post with its status (live, scheduled, draft), category, length and dates; open one to edit, view it
// on the site (drafts as a private preview), or delete it.
import { useEffect, useState } from "react";
import { ExternalLink, PenSquare, Plus, Trash2 } from "lucide-react";
import { api, day, num, type Post } from "./lib";
import { Card } from "./Overview";

export function statusOf(p: Pick<Post, "status" | "published_at">): { label: string; cls: string } {
  if (p.status !== "published") return { label: "Draft", cls: "bg-white/10 text-white/70" };
  if ((p.published_at ?? 0) > Date.now() / 1000) return { label: "Scheduled", cls: "bg-[#2fb2ff]/20 text-[#8fd3ff]" };
  return { label: "Live", cls: "bg-[#4ff0d6]/15 text-[#7ff5e2]" };
}

export function Posts() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => api<{ posts: Post[] }>("/posts").then((d) => setPosts(d.posts)).catch((e: Error) => setErr(e.message));
  useEffect(() => { void load(); }, []);
  const remove = async (p: Post) => {
    if (!window.confirm(`Delete "${p.title}"? It disappears from the blog straight away. This can't be undone.`)) return;
    try { await api(`/posts/${p.id}`, { method: "DELETE" }); void load(); } catch (e) { alert((e as Error).message); }
  };
  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="kicker text-[#ffc21a]">Blog</p><h1 className="h-arena text-3xl">Posts {posts && <span className="text-white/40">· {posts.length}</span>}</h1></div>
        <a href="#/posts/new" className="btn-y btn-sm"><Plus className="size-4" /> New post</a>
      </header>
      {err && <p className="text-[#ffb3c4]">{err}</p>}
      <Card className="!p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-white/[0.03] text-left text-[11px] tracking-wider text-white/45 uppercase">
              <tr><th className="px-4 py-2.5">Post</th><th>Status</th><th>Category</th><th>Words</th><th>Published</th><th>Updated</th><th className="pr-4 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {posts?.map((p) => {
                const st = statusOf(p);
                return (
                  <tr key={p.id} className="border-t border-white/[0.05]">
                    <td className="py-2.5 pr-3 pl-4">
                      <a href={`#/posts/${p.id}`} className="flex items-center gap-3">
                        <span className="h-11 w-[76px] shrink-0 overflow-hidden rounded-lg bg-white/[0.05]">{p.cover_url && <img src={p.cover_url} alt="" className="size-full object-cover" />}</span>
                        <span className="min-w-0"><span className="line-clamp-2 font-semibold hover:text-[#ffc21a]">{p.title}</span><span className="block truncate text-[11px] text-white/40">/blog/{p.slug}{p.noindex ? " · noindex" : ""}</span></span>
                      </a>
                    </td>
                    <td><span className={`rounded-md px-2 py-1 text-[11px] font-bold ${st.cls}`}>{st.label}</span></td>
                    <td className="text-white/70">{p.category ?? "—"}</td>
                    <td className="tabular-nums">{num(p.words)}</td>
                    <td className="text-white/70">{day(p.published_at)}</td>
                    <td className="text-white/70">{day(p.updated_at)}</td>
                    <td className="pr-4">
                      <span className="flex justify-end gap-1">
                        <a href={`#/posts/${p.id}`} title="Edit" className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"><PenSquare className="size-4" /></a>
                        <a href={`/blog/${p.slug}${st.label === "Live" ? "" : "?preview=1"}`} target="_blank" rel="noreferrer" title={st.label === "Live" ? "View on the site" : "Preview"} className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"><ExternalLink className="size-4" /></a>
                        <button onClick={() => remove(p)} title="Delete" className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-[#ff4d6d]/15 hover:text-[#ff8fa3]"><Trash2 className="size-4" /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {posts && !posts.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-white/45">No posts yet. <a href="#/posts/new" className="font-bold text-[#ffc21a]">Write the first one →</a></td></tr>}
              {!posts && !err && <tr><td colSpan={7} className="px-4 py-8 text-center text-white/45">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
