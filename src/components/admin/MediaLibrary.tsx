"use client";
// Media: every picture uploaded for the blog (stored in R2 under blog/…). Upload more, copy a picture's address or its
// Markdown, or delete one that's no longer used.
import { useEffect, useState } from "react";
import { Copy, Trash2, Upload } from "lucide-react";
import { api, day, uploadPicture, type Media } from "./lib";

export function MediaLibrary() {
  const [items, setItems] = useState<Media[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const load = () => api<{ media: Media[] }>("/media").then((d) => setItems(d.media)).catch((e: Error) => setNote(e.message));
  useEffect(() => { void load(); }, []);
  const upload = async (files: FileList) => {
    setBusy(true);
    try { for (const f of Array.from(files)) await uploadPicture(f, ""); setNote("Uploaded."); void load(); } catch (e) { setNote(`Upload failed: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); setNote(`${what} copied.`); } catch { setNote(text); } };
  const remove = async (m: Media) => {
    if (!window.confirm("Delete this picture? Posts that use it will show it as broken. This can't be undone.")) return;
    await api(`/media/${m.id}`, { method: "DELETE" });
    void load();
  };
  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="kicker text-[#ffc21a]">Blog pictures in R2</p><h1 className="h-arena text-3xl">Media {items && <span className="text-white/40">· {items.length}</span>}</h1></div>
        <label className="btn-y btn-sm cursor-pointer"><Upload className="size-4" /> {busy ? "Uploading…" : "Upload pictures"}<input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ""; }} /></label>
      </header>
      {note && <p className="text-sm text-white/60">{note}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items?.map((m) => (
          <figure key={m.id} className="panel overflow-hidden">
            <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="aspect-video w-full bg-white/[0.04] object-cover" />
            <figcaption className="p-2.5 text-xs">
              <p className="truncate font-semibold" title={m.key}>{m.key.split("/").pop()}</p>
              <p className="text-white/40">{m.width && m.height ? `${m.width}×${m.height} · ` : ""}{m.bytes ? `${Math.round(m.bytes / 1024)} KB · ` : ""}{day(m.created_at)}</p>
              <div className="mt-2 flex gap-1">
                <button onClick={() => copy(m.url, "Address")} className="flex-1 rounded-md bg-white/[0.07] py-1 font-semibold hover:bg-white/[0.12]"><Copy className="inline size-3" /> URL</button>
                <button onClick={() => copy(`![${m.alt ?? ""}](${m.url})`, "Markdown")} className="flex-1 rounded-md bg-white/[0.07] py-1 font-semibold hover:bg-white/[0.12]">Markdown</button>
                <button onClick={() => remove(m)} aria-label="Delete" className="rounded-md bg-white/[0.07] px-2 hover:bg-[#ff4d6d]/20"><Trash2 className="size-3" /></button>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
      {items && !items.length && <p className="text-white/45">No pictures yet.</p>}
    </div>
  );
}
