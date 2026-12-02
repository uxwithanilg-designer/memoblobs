"use client";
// The home page's hero: the owner's fixed set of games (HERO_SLUGS in src/lib/lists.ts; mostly 3D), one at a time. Each slide is an
// arena banner — the game's box art, its name in big type, a line about it, three facts and Play / Details — over the
// game's cover with its gameplay clip playing (public/games/<slug>/preview.mp4). It moves on by itself (paused while
// hovered or scrolled away), with arrows, a thumbnail rail and swipe on phones. No clip with Data Saver or reduced motion.
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Box, ChevronLeft, ChevronRight, Gift, Info, Layers, Monitor, Play, Smartphone } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { categoryLabel, gameHref, is3D, playHref, previewOf, thumbOf } from "@/lib/catalog";
import { cdn } from "@/lib/cdn";

export interface HeroSlide { g: GameCard; poster: string; modes: number }

const SLIDE_MS = 7000;
const CLIP_SLIDE_MS = 10000; // two loops of a clip

const clipsOk = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true;
const noSub = () => () => {};
const pad = (n: number) => String(n).padStart(2, "0");

export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [tick, setTick] = useState(0);
  const [onScreen, setOnScreen] = useState(true);
  const [playing, setPlaying] = useState(false);
  const clips = useSyncExternalStore(noSub, clipsOk, () => false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const n = slides.length;
  const { g, poster, modes } = slides[i];
  const d3 = is3D(g);
  const clip = clips ? previewOf(g) : undefined;
  const ms = clip ? CLIP_SLIDE_MS : SLIDE_MS;
  const go = useCallback((k: number) => { setI(((k % n) + n) % n); setTick((t) => t + 1); setPlaying(false); }, [n]);

  // pause the clip and the slideshow while the hero is scrolled away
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
  // keep the current thumbnail in view in the rail
  useEffect(() => {
    const r = rail.current, el = r?.children[i] as HTMLElement | undefined;
    if (r && el) r.scrollTo({ left: el.offsetLeft - r.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [i]);

  const running = !hold && onScreen;
  const stats: { icon: React.ReactNode; n: string; l: string }[] = [
    { icon: <Box className="size-5" />, n: d3 ? "3D" : "2D", l: d3 ? "WebGL graphics" : "Pixel art" },
    { icon: <Layers className="size-5" />, n: String(Math.max(1, modes)), l: modes > 1 ? "Game modes" : "Game mode" },
    { icon: <Gift className="size-5" />, n: "Free", l: "No download" },
  ];
  return (
    <section
      ref={box}
      aria-roledescription="carousel" aria-label="Featured games"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(i + 1); else if (e.key === "ArrowLeft") go(i - 1); }}
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (!s) return; const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1)); }}
      className="relative isolate overflow-hidden rounded-[26px] border border-[var(--line)] bg-[#10172a]"
    >
      {/* backdrop: navy to a glow in the game's colour, diagonal stripes */}
      <div aria-hidden className="absolute inset-0 -z-20 transition-[background] duration-700"
        style={{ background: `radial-gradient(80% 120% at 100% 0%, ${g.accent}55, transparent 60%), radial-gradient(60% 90% at 0% 100%, ${g.accent2 ?? g.accent}33, transparent 60%), linear-gradient(115deg, #111a2e 0%, #1a1740 55%, #3a1d78 100%)` }} />
      <div aria-hidden className="hero-stripes absolute inset-0 -z-20" />

      {/* the art: covers crossfade, the gameplay clip on top */}
      <div className="hero-art absolute inset-x-0 top-0 -z-10 aspect-video md:inset-y-0 md:left-auto md:aspect-auto md:w-[60%]">
        {slides.map((s, k) => (
          <Image key={s.g.slug} src={thumbOf(s.g)} alt={k === i ? `${s.g.title} game` : ""} fill priority={k === 0}
            sizes="(max-width: 768px) 100vw, 60vw"
            className={`object-cover transition-all duration-700 ${k === i ? "scale-100 opacity-100" : "scale-[1.05] opacity-0"}`} />
        ))}
        {clip && (
          <video key={g.slug} ref={video} src={cdn(clip)} muted autoPlay loop playsInline preload="auto" aria-hidden disablePictureInPicture
            onPlaying={() => setPlaying(true)}
            className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${playing ? "opacity-100" : "opacity-0"}`} />
        )}
        <span className="absolute inset-x-0 bottom-0 hidden h-28 bg-gradient-to-t from-[#10172a] to-transparent md:block" />
      </div>
      {clip && playing && (
        <span className="pointer-events-none absolute top-4 right-4 z-10 hidden items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1 font-display text-[11px] font-semibold tracking-[0.14em] text-white ring-1 ring-white/15 md:flex">
          <span className="live-dot" /> GAMEPLAY
        </span>
      )}

      <div className="relative grid min-h-0 grid-cols-1 md:min-h-[460px] md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* phones: the art's place */}
        <a href={gameHref(g)} aria-label={g.title} className="block aspect-video md:hidden" />

        <div key={g.slug} className="relative z-10 flex flex-col justify-center gap-4 px-5 pt-1 pb-5 sm:px-7 md:px-10 md:py-10">
          <div className="flex items-start gap-5">
            {/* box art */}
            <a href={gameHref(g)} className="hero-in relative hidden aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-2xl shadow-[0_24px_50px_-18px_rgb(0_0_0/0.9)] ring-2 ring-white/15 transition hover:ring-[#ffc21a]/70 sm:block lg:w-40">
              <Image src={poster} alt={`${g.title} poster`} fill sizes="160px" className="object-cover" />
            </a>
            <div className="min-w-0">
              <div className="hero-in flex flex-wrap items-center gap-1.5">
                <span className="tag tag-y"><span className="live-dot !bg-[#1d1400]" /> Featured</span>
                <span className="tag">{categoryLabel(g)}</span>
                {d3 ? <span className="tag tag-3d">3D</span> : <span className="tag">2D</span>}
                <span className="tag !hidden !px-1.5 2xl:!inline-flex" title="Computers"><Monitor className="size-3.5" /></span>
                <span className="tag !hidden !px-1.5 2xl:!inline-flex" title="Phones and tablets"><Smartphone className="size-3.5" /></span>
              </div>
              <h2 className="hero-title hero-in mt-3 text-[clamp(30px,4.6vw,60px)] text-white" style={{ textShadow: `0 4px 30px ${g.accent}66` }}>{g.title}</h2>
              <p className="hero-in mt-2.5 max-w-md text-[14.5px] leading-snug text-white/75 sm:text-[15.5px]">{g.tagline}</p>
            </div>
          </div>

          <div className="hero-in flex flex-wrap gap-x-6 gap-y-3">
            {stats.map((s) => (
              <div key={s.l} className="flex items-center gap-2.5">
                <span className="grid size-10 place-items-center rounded-xl bg-white/[0.07] text-white/80 ring-1 ring-white/10">{s.icon}</span>
                <span><span className="stat-n block">{s.n}</span><span className="stat-l block">{s.l}</span></span>
              </div>
            ))}
          </div>

          <div className="hero-in grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
            <Link href={playHref(g)} className="btn-y btn-lg btn-play"><Play className="size-5 fill-current" /> Play now</Link>
            <a href={gameHref(g)} className="btn-g btn-lg"><Info className="size-5" /> Details</a>
          </div>
        </div>
      </div>

      {/* bottom: thumbnails, counter, arrows */}
      <div className="relative z-10 flex items-center gap-3 border-t border-white/[0.07] bg-[#0b1120]/55 px-4 py-3 backdrop-blur-md sm:px-6">
        <span className="hidden shrink-0 font-display text-[11px] font-semibold tracking-[0.16em] text-white/45 uppercase sm:block">Up next</span>
        <div ref={rail} role="tablist" aria-label="Featured games" className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto py-1">
          {slides.map((s, k) => (
            <button key={s.g.slug} role="tab" aria-selected={k === i} aria-label={s.g.title} title={s.g.title} onClick={() => go(k)}
              className={`relative block h-10 w-16 shrink-0 overflow-hidden rounded-lg transition sm:h-11 sm:w-[76px] ${k === i ? "ring-2 ring-[#ffc21a]" : "opacity-60 ring-1 ring-white/10 hover:opacity-100"}`}>
              <Image src={thumbOf(s.g)} alt="" fill sizes="76px" className="object-cover" />
            </button>
          ))}
        </div>
        <span className="shrink-0 font-display text-sm font-bold tabular-nums text-white"><span className="text-[#ffc21a]">{pad(i + 1)}</span><span className="text-white/35"> / {pad(n)}</span></span>
        <div className="flex shrink-0 gap-1.5">
          <button onClick={() => go(i - 1)} aria-label="Previous game" className="arrow-btn"><ChevronLeft className="size-4" /></button>
          <button onClick={() => go(i + 1)} aria-label="Next game" className="arrow-btn"><ChevronRight className="size-4" /></button>
        </div>
        {/* how long until the next slide */}
        <span key={tick} aria-hidden className="absolute inset-x-0 top-0 h-[2px] origin-left bg-gradient-to-r from-[#ff7a1a] to-[#ffd43b]"
          style={{ animation: running ? `hero-bar ${ms}ms linear forwards` : "none", transform: running ? undefined : "scaleX(0)" }} />
      </div>
    </section>
  );
}
