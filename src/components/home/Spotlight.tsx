"use client";
// The home page's hero stage: one featured game at a time — its gameplay clip playing over the cover on one side, its
// name, tagline and a big Play button on the other, lit in the game's colours — moving on by itself (swipe on phones,
// the "Up next" rail on computers). The cover is shown whole (most covers carry their own logo); the clip
// (public/games/<slug>/preview.mp4) fades in over it when it can play. No clip with Data Saver or reduced motion.
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Info, Play, Smartphone, Zap, Gift } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { categoryLabel as label, gameHref, is3D, isNew, playHref, previewOf, thumbOf } from "@/lib/catalog";
import { cdn } from "@/lib/cdn";

const SLIDE_MS = 6500;
const CLIP_SLIDE_MS = 10000; // two loops of a clip

/** clips only where they're welcome: not with reduced motion or Data Saver (and never in the server-built page) */
const clipsOk = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true;
const noSub = () => () => {};

export function Spotlight({ games }: { games: GameCard[] }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [tick, setTick] = useState(0);
  const clips = useSyncExternalStore(noSub, clipsOk, () => false);
  const [onScreen, setOnScreen] = useState(true);
  const [playing, setPlaying] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const n = games.length;
  const g = games[i];
  const clip = clips ? previewOf(g) : undefined;
  const ms = clip ? CLIP_SLIDE_MS : SLIDE_MS;
  const go = useCallback((k: number) => { setI(((k % n) + n) % n); setTick((t) => t + 1); setPlaying(false); }, [n]);

  // pause the clip (and the slideshow) while the hero is scrolled away
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (!onScreen) { v.pause(); return; }
    // muted, set here as well: browsers only autoplay silent clips, and React doesn't always set it before loading
    const start = () => { v.muted = true; v.play().catch(() => {}); };
    start();
    v.addEventListener("canplay", start);
    return () => v.removeEventListener("canplay", start);
  }, [onScreen, i, clip]);
  useEffect(() => {
    if (hold || !onScreen || n < 2) return;
    const t = setTimeout(() => go(i + 1), ms);
    return () => clearTimeout(t);
  }, [i, hold, onScreen, n, go, tick, ms]);

  const running = !hold && onScreen;
  return (
    <section
      ref={box}
      aria-roledescription="carousel" aria-label="Featured games"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (!s) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1)); }}
      className="relative isolate overflow-hidden rounded-[1.75rem] ring-1 ring-white/[0.1] transition-[background] duration-700"
      style={{ background: `radial-gradient(110% 140% at 0% 0%, ${g.accent}66 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, ${g.accent2}4d 0%, transparent 60%), #150b30` }}
    >
      {/* faint arcade grid + top light */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-[0.18]" style={{ backgroundImage: "linear-gradient(rgb(255 255 255 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.07) 1px, transparent 1px)", backgroundSize: "34px 34px", maskImage: "radial-gradient(80% 90% at 20% 30%, black, transparent)" }} />
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.38fr)]">
        {/* info */}
        <div className="relative order-2 flex flex-col justify-center gap-3 p-5 pt-4 sm:p-7 md:order-1 md:p-9">
          <div className="flex items-center gap-2 font-display text-[12px] tracking-[0.18em] text-sun"><span className="live-dot" /> FEATURED GAME</div>
          <div key={`chips${i}`} className="flex flex-wrap gap-1.5 animate-[rise_0.4s_ease-out_both]">
            <span className="rounded-md bg-white/12 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white/90 uppercase ring-1 ring-white/15">{label(g)}</span>
            {is3D(g) && <span className="rounded-md bg-[#6d4aff] px-2.5 py-1 font-display text-[11px] tracking-wide text-white">3D</span>}
            {isNew(g) && <span className="rounded-md bg-lime px-2.5 py-1 font-display text-[11px] tracking-wide text-[#0b2a00]">NEW</span>}
          </div>
          <h2 key={`t${i}`} className="font-display text-[clamp(32px,6.8vw,62px)] leading-[0.92] text-white animate-[rise_0.5s_ease-out_both]"
            style={{ textShadow: `0 3px 0 rgb(0 0 0 / 0.3), 0 0 34px ${g.accent}88` }}>{g.title}</h2>
          <p key={`p${i}`} className="max-w-md text-[15px] leading-snug text-white/80 sm:text-base animate-[rise_0.6s_ease-out_both]">{g.tagline}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <Link href={playHref(g)} className="btn-play flex items-center gap-2 rounded-2xl px-7 py-3.5 font-display text-lg tracking-wide text-ink transition hover:brightness-105">
              <Play className="size-5 fill-current" /> PLAY NOW
            </Link>
            <a href={gameHref(g)} className="flex items-center gap-1.5 rounded-2xl bg-white/10 px-5 py-3.5 font-bold text-white ring-1 ring-white/15 transition hover:bg-white/15"><Info className="size-4" /> Details</a>
          </div>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] font-semibold text-white/60">
            <li className="flex items-center gap-1.5"><Gift className="size-3.5 text-mint" /> Free</li>
            <li className="flex items-center gap-1.5"><Zap className="size-3.5 text-sun" /> Instant play</li>
            <li className="flex items-center gap-1.5"><Smartphone className="size-3.5 text-bubble" /> Phone &amp; PC</li>
          </ul>
          {/* progress dots (phones) */}
          <div className="mt-1 flex items-center gap-1.5 lg:hidden" role="tablist">
            {games.map((x, k) => (
              <button key={x.slug} role="tab" aria-selected={k === i} aria-label={x.title} onClick={() => go(k)} className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-300 ${k === i ? "w-9 bg-white/25" : "w-2.5 bg-white/25 hover:bg-white/40"}`}>
                {k === i && <span key={tick} className="absolute inset-y-0 left-0 rounded-full bg-sun" style={{ animation: running ? `spot-progress ${ms}ms linear forwards` : "none", width: running ? undefined : "100%" }} />}
              </button>
            ))}
          </div>
        </div>
        {/* the stage: cover + gameplay clip */}
        <div className="relative order-1 aspect-video md:order-2 md:aspect-auto md:min-h-[380px]">
          {games.map((x, k) => (
            <Image key={x.slug} src={thumbOf(x)} alt={k === i ? `${x.title} game` : ""} fill priority={k === 0} sizes="(max-width: 768px) 100vw, 60vw"
              className={`object-cover transition-all duration-700 ${k === i ? "scale-100 opacity-100" : "scale-[1.04] opacity-0"}`} />
          ))}
          {clip && (
            <video key={g.slug} ref={video} src={cdn(clip)} muted autoPlay loop playsInline preload="auto" aria-hidden disablePictureInPicture
              onPlaying={() => setPlaying(true)}
              className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${playing ? "opacity-100" : "opacity-0"}`} />
          )}
          {clip && playing && (
            <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 font-display text-[11px] tracking-[0.12em] text-white ring-1 ring-white/20">
              <span className="live-dot" /> GAMEPLAY
            </span>
          )}
          <span className="pointer-events-none absolute inset-y-0 left-0 hidden w-28 bg-gradient-to-r from-[#150b30] to-transparent md:block" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#150b30] to-transparent md:h-16 md:from-[#150b30]/70" />
          <a href={gameHref(g)} aria-label={g.title} className="absolute inset-0" />
        </div>
      </div>
      {/* up next (computers) */}
      <div className="hidden gap-2 px-9 pb-6 lg:flex">
        {games.map((x, k) => (
          <button key={x.slug} onClick={() => go(k)} className={`group relative flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-xl p-1.5 pr-2 text-left transition ${k === i ? "bg-white/14 ring-1 ring-white/30" : "bg-black/20 ring-1 ring-white/[0.06] hover:bg-white/8"}`}>
            <span className="relative block aspect-video w-[72px] shrink-0 overflow-hidden rounded-lg"><Image src={thumbOf(x)} alt="" fill sizes="72px" className="object-cover" /></span>
            <span className="min-w-0">
              <span className={`line-clamp-2 text-[12.5px] leading-tight font-bold ${k === i ? "text-white" : "text-white/70 group-hover:text-white"}`}>{x.title}</span>
              <span className="mt-0.5 block truncate text-[10.5px] font-semibold text-faint uppercase">{label(x)}</span>
            </span>
            {k === i && <span key={tick} className="absolute bottom-0 left-0 h-[3px] bg-sun" style={{ animation: running ? `spot-progress ${ms}ms linear forwards` : "none", width: running ? undefined : "100%" }} />}
          </button>
        ))}
      </div>
    </section>
  );
}
