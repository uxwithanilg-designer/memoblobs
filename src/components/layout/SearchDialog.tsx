"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { CATEGORIES } from "@/lib/game-index";
import { categoryHref, gameHref, thumbOf } from "@/lib/catalog";
import { useCatalog } from "@/lib/catalog-data";
import { ALL_PAGES } from "@/components/layout/nav";

type Item = { href: string; title: string; sub: string; img?: string; emoji?: string; accent?: string; thumb?: boolean; game?: boolean };

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  // the games list loads the first time search opens (it isn't part of the site's code)
  const catalog = useCatalog(open);
  const items = useMemo<Item[]>(() => {
    const games: Item[] = (catalog?.games ?? []).map((g) => ({
      href: gameHref(g),
      title: g.title,
      sub: `${g.short} · ${CATEGORIES.find((x) => x.id === g.category)?.label ?? ""}`,
      img: thumbOf(g),
      thumb: true,
      game: true,
    }));
    const cats: Item[] = CATEGORIES.map((c) => ({ href: categoryHref(c.id), title: `${c.label} games`, sub: c.blurb, emoji: c.emoji }));
    const pages: Item[] = ALL_PAGES.map((p) => ({ href: p.href, title: p.label, sub: p.desc, emoji: p.emoji }));
    const all = [...games, ...cats, ...pages];
    const s = q.trim().toLowerCase();
    if (!s) return games.slice(0, 8);
    return all.filter((i) => `${i.title} ${i.sub}`.toLowerCase().includes(s)).slice(0, 12);
  }, [q, catalog]);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setQ(""); setSel(0); }
  }

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus(), 50);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); };
  }, [open, onClose]);

  // game pages are plain pages (see gameHref): a normal page load; everything else navigates in the app
  const go = (i: Item) => { onClose(); if (i.game) window.location.assign(i.href); else router.push(i.href); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center p-3 pt-[calc(var(--safe-top)+4rem)] sm:pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#05080f]/75 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            initial={{ y: -16, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -16, scale: 0.97 }}
            className="relative w-full max-w-xl overflow-hidden rounded-[20px] border border-[rgb(148_163_205/0.2)] bg-[#131b2d] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)]"
          >
            <div className="flex items-center gap-3 border-b border-[rgb(148_163_205/0.14)] px-4">
              <Search className="size-5 text-[#ffc21a]" />
              <input
                ref={input}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  if (e.key === "Enter" && items[sel]) go(items[sel]);
                }}
                placeholder="Search games and categories…"
                className="h-14 flex-1 bg-transparent text-lg font-medium outline-none placeholder:text-white/35"
                aria-label="Search games and pages"
              />
              <button onClick={onClose} aria-label="Close search" className="grid size-9 place-items-center rounded-[10px] border border-white/10 bg-white/[0.05] hover:bg-white/10"><X className="size-4" /></button>
            </div>
            <ul className="max-h-[60dvh] overflow-y-auto p-2" role="listbox">
              {!q.trim() && <li className="kicker px-3 pt-2 pb-1.5 text-[#ffc21a]">Top picks</li>}
              {items.length === 0 && <li className="p-6 text-center text-muted">No results. Try “race”, “jungle” or “memory”.</li>}
              {items.map((i, k) => (
                <li key={i.href + i.title} role="option" aria-selected={k === sel}>
                  <button
                    onMouseEnter={() => setSel(k)}
                    onClick={() => go(i)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition ${k === sel ? "border-[#ffc21a]/40 bg-[#222e46]" : "border-transparent"}`}
                  >
                    {i.thumb && i.img ? (
                      <Image src={i.img} alt="" width={96} height={54} className="aspect-video w-20 shrink-0 rounded-lg object-cover ring-1 ring-white/10" />
                    ) : (
                      <span className="grid aspect-video w-20 shrink-0 place-items-center rounded-lg bg-white/[0.07] text-2xl">{i.emoji}</span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display font-bold text-white">{i.title}</span>
                      <span className="block truncate text-sm text-white/50">{i.sub}</span>
                    </span>
                    {k === sel && <CornerDownLeft className="size-4 text-faint" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
