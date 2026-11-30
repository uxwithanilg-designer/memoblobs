"use client";
// The parts of the home page that depend on this device: "Continue playing", saved games and the add-to-home-screen card.
import { useEffect, useState } from "react";
import { Clock, Bookmark, Download, X } from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";
import { GameRow } from "@/components/home/GameRow";
import { cardsOf, useCatalog } from "@/lib/catalog-data";
import { ROW_SIZE } from "@/lib/catalog";
import { useLibrary } from "@/lib/library";
import { useHydrated } from "@/lib/store";

// these rows depend on this device, so they appear after the page loads: the games list is fetched only when there's
// something to show

export function ContinueRow() {
  const ok = useHydrated();
  const recent = useLibrary((s) => s.recent);
  const catalog = useCatalog(ok && recent.length > 0);
  if (!ok || !recent.length || !catalog) return null;
  return <GameRow title="Continue playing" sub="Jump back into your games" href="/recent" games={cardsOf(catalog, recent.map((r) => r.slug)).slice(0, ROW_SIZE)} icon={<Clock className="size-5 text-white/70" />} variant="wide" />;
}

export function SavedRow() {
  const ok = useHydrated();
  const saved = useLibrary((s) => s.saved);
  const catalog = useCatalog(ok && saved.length > 0);
  if (!ok || !saved.length || !catalog) return null;
  return <GameRow title="Your saved games" sub="Games you bookmarked" href="/saved" games={cardsOf(catalog, saved).slice(0, ROW_SIZE)} icon={<Bookmark className="size-5 text-bubble" />} />;
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Play it like an app": installs the site to the home screen where the browser allows it */
export function AppCard() {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [help, setHelp] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  if (gone) return null;
  const install = async () => {
    if (evt) { await evt.prompt(); await evt.userChoice.catch(() => null); setEvt(null); }
    else setHelp(true);
  };
  return (
    <section className="relative overflow-hidden rounded-[22px] border border-[#2fb2ff]/25 bg-gradient-to-r from-[#0f3554] via-[#152a4a] to-[#2a1d5c] p-5 sm:p-7">
      <div className="hero-stripes pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -top-16 right-10 size-56 rounded-full bg-[#2fb2ff]/25 blur-3xl" />
      <button onClick={() => setGone(true)} aria-label="Hide" className="absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex items-center gap-4 pr-8 sm:contents">
          <AppIcon size={60} className="shadow-[0_10px_24px_-8px_rgb(0_0_0/0.6)] ring-2 ring-white/25" />
          <div className="min-w-0 sm:flex-1">
            <p className="kicker text-[#4ff0d6]">Momoblobs app</p>
            <p className="h-arena mt-1 text-xl text-white sm:text-[26px]">Play MOMOBLOBS like an app</p>
            <p className="mt-1 text-sm text-white/70">{help ? "On iPhone: tap Share → Add to Home Screen. On Android: open the browser menu → Install app." : "Add it to your home screen — full screen, one tap away, every game ready."}</p>
          </div>
        </div>
        <button onClick={install} className="btn-c sm:mr-8"><Download className="size-4" /> {evt ? "Install" : "Get the app"}</button>
      </div>
    </section>
  );
}
