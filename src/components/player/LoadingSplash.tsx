"use client";
// The loading screen every game shares, from the /play page's first paint until the game is ready to play.
//
// The MOMOBLOBS logo builds itself in 3D, in the spirit of a TV boot screen:
// - four brand-colour dots bounce in, swirl and merge;
// - the app icon flips out of that point as a thick 3D tile;
// - the wordmark's letters rise one by one in extruded 3D type, with "from BuBird" under it.
// The logo then keeps floating, turning, shining and waving, over a progress bar, until the game is ready.
//
// All of it is CSS transforms: no three.js, nothing in JS per frame, so it costs a phone nothing while the game's own
// files download. Reduced motion shows the finished logo, standing still.
//
// Every copy runs on one clock. The page's first splash hands over to the player's, and the animation carries on
// where it was instead of starting again.
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { AppIcon } from "@/components/brand/Logo";
import { FromBuBird } from "@/components/brand/BuBird";

const DOTS = ["#FFC94A", "#FF7A2A", "#FF3D7F", "#8B5CF6"];
const WORD = "MOMOBLOBS".split("");
const SPARKS = 8;
const DEPTH = 16;

type Props = {
  /** progress 0–1; left out, the bar just shows that something is opening */
  p?: number;
  label?: string;
  title?: string;
  tip?: string;
  /** where it sits: the whole window by default; the player passes "absolute inset-0 z-40" */
  className?: string;
};

type Clock = Window & { __mbSplashT0?: number | null };
let mounted = 0;
let firstOnPage = true;

export function LoadingSplash({ p, label = "Opening the clay box…", title, tip, className = "fixed inset-0 z-40" }: Props) {
  const root = useRef<HTMLDivElement>(null);

  // one clock for every copy, and each copy jumps its animations to it. The page's own copy is painted from the HTML
  // before any script runs, and the scripts then swap it for theirs: so the clock starts at the page's first paint.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || typeof el.getAnimations !== "function") return;
    const w = window as Clock;
    const anims = el.getAnimations({ subtree: true });
    const tl = document.timeline?.currentTime;
    const now = typeof tl === "number" ? tl : performance.now();
    if (w.__mbSplashT0 == null) {
      const painted = firstOnPage ? performance.getEntriesByName?.("first-contentful-paint")[0]?.startTime : undefined;
      w.__mbSplashT0 = painted ?? anims.reduce((m, a) => (typeof a.startTime === "number" ? Math.min(m, a.startTime) : m), now);
    }
    firstOnPage = false;
    const t = Math.max(0, now - w.__mbSplashT0);
    for (const a of anims) a.currentTime = t;
    mounted++;
    return () => {
      mounted--;
      // the next game opened later starts the show from the top again
      setTimeout(() => { if (!mounted) w.__mbSplashT0 = null; }, 800);
    };
  }, []);

  const frac = p == null ? null : Math.min(1, Math.max(0, p));
  return (
    <div ref={root} className={`sp-root ${className}`} role="status" aria-live="polite" aria-label={title ? `Loading ${title}` : "Loading"}>
      <style href="momoblobs-loading-splash" precedence="medium">{CSS}</style>
      <div className="sp-glow sp-glow-a" />
      <div className="sp-glow sp-glow-b" />
      <div className="sp-floor"><div className="sp-grid" /></div>

      <div className="sp-center" aria-hidden="true">
        <div className="sp-stage">
          <div className="sp-dots">
            {DOTS.map((c, i) => <span key={c} className="sp-dot" style={{ "--c": c, "--i": i, "--x": i - 1.5 } as CSSProperties} />)}
          </div>
          <span className="sp-burst" />
          <div className="sp-ring">
            <div className="sp-orbit">
              {Array.from({ length: SPARKS }, (_, i) => (
                <span key={i} className="sp-spark" style={{ "--a": `${(i * 360) / SPARKS}deg`, "--c": DOTS[i % DOTS.length], "--i": i } as CSSProperties} />
              ))}
            </div>
          </div>
          <div className="sp-icon-in">
            <div className="sp-icon-float">
              {Array.from({ length: DEPTH }, (_, i) => <span key={i} className="sp-slab" style={{ "--z": i + 1 } as CSSProperties} />)}
              <div className="sp-face"><AppIcon size={128} className="!size-full" /></div>
            </div>
          </div>
          <span className="sp-shadow" />
        </div>

        <div className="sp-word">
          {WORD.map((ch, i) => (
            <span key={i} className={`sp-l ${i < 4 ? "sp-momo" : "sp-blobs"}`} style={{ "--i": i } as CSSProperties}>
              <span className="sp-wave" data-l={ch}><span className="sp-glyph">{ch}</span></span>
            </span>
          ))}
        </div>
        <div className="sp-by"><FromBuBird size={12} /></div>
      </div>

      <div className="sp-foot">
        {title && <p className="sp-title">{title}</p>}
        <div className="sp-bar">
          <div className="sp-fill" style={{ width: `${Math.max(6, (frac ?? 0) * 100)}%` }} />
        </div>
        <div className="sp-meta">
          <span>{label}</span>
          {frac != null && <span className="sp-pct">{Math.round(frac * 100)}%</span>}
        </div>
        {tip && <p className="sp-tip">{tip}</p>}
      </div>
    </div>
  );
}

// the timeline (seconds): dots 0–1.3 · burst 1.05 · icon 1.05–2.05 · letters 1.3–2.5 · byline 2.0 · then the loops
const CSS = `
.sp-root {
  --s: clamp(72px, 21vmin, 150px);
  --w: clamp(34px, 10.5vmin, 76px);
  overflow: hidden; color: #fff; isolation: isolate;
  background:
    radial-gradient(120% 80% at 50% 115%, #1d1145 0%, transparent 60%),
    radial-gradient(80% 60% at 50% 36%, #17224b 0%, transparent 70%),
    #070b16;
}
.sp-glow { position: absolute; left: 50%; top: 40%; width: 70vmax; height: 70vmax; margin: -35vmax 0 0 -35vmax;
  border-radius: 50%; pointer-events: none; animation: sp-drift 9s ease-in-out infinite alternate; }
.sp-glow-a { background: radial-gradient(closest-side, rgb(255 122 26 / 0.26), transparent); }
.sp-glow-b { background: radial-gradient(closest-side, rgb(139 92 246 / 0.24), transparent); animation-duration: 12s; animation-direction: alternate-reverse; }
@keyframes sp-drift { from { transform: translate(-14%, -6%) scale(0.9); } to { transform: translate(14%, 8%) scale(1.1); } }

.sp-floor { position: absolute; left: -50%; right: -50%; bottom: 0; height: 46%; perspective: 360px; perspective-origin: 50% 0%;
  overflow: hidden; opacity: 0.3; pointer-events: none;
  -webkit-mask-image: linear-gradient(to top, #000 0%, transparent 90%); mask-image: linear-gradient(to top, #000 0%, transparent 90%); }
.sp-grid { position: absolute; left: 0; right: 0; top: -100%; bottom: 0; transform-origin: 50% 100%;
  background-image: linear-gradient(rgb(255 140 60 / 0.6) 1px, transparent 1px), linear-gradient(90deg, rgb(150 120 255 / 0.5) 1px, transparent 1px);
  background-size: 52px 52px; animation: sp-grid 1.8s linear infinite; }
@keyframes sp-grid { from { transform: rotateX(64deg) translateY(0); } to { transform: rotateX(64deg) translateY(52px); } }

.sp-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding-bottom: 16vh; perspective: 900px; }
.sp-stage { position: relative; width: var(--s); height: var(--s); transform-style: preserve-3d; }

/* the dots: drop, bounce, swirl into the middle */
.sp-dots { position: absolute; inset: 0; animation: sp-swirl 0.5s cubic-bezier(0.5, 0, 0.75, 0) 0.85s both; }
.sp-dot { position: absolute; left: 50%; top: 50%; width: calc(var(--s) * 0.17); height: calc(var(--s) * 0.17);
  margin: calc(var(--s) * -0.085) 0 0 calc(var(--s) * -0.085); border-radius: 50%;
  background: radial-gradient(circle at 32% 28%, #fff8 0, transparent 38%), var(--c);
  box-shadow: 0 0 18px color-mix(in srgb, var(--c) 70%, transparent);
  --dx: calc(var(--x) * var(--s) * 0.34);
  animation: sp-dot 1.35s cubic-bezier(0.3, 0.7, 0.4, 1) calc(var(--i) * 70ms) both; }
@keyframes sp-dot {
  0% { opacity: 0; transform: translate(var(--dx), calc(var(--s) * -1.4)) scale(0.6); }
  16% { opacity: 1; transform: translate(var(--dx), 0) scale(1.25, 0.75); }
  26% { transform: translate(var(--dx), calc(var(--s) * -0.32)) scale(0.92, 1.08); }
  36% { transform: translate(var(--dx), 0) scale(1.12, 0.88); }
  44% { transform: translate(var(--dx), calc(var(--s) * -0.1)) scale(1); }
  52%, 62% { transform: translate(var(--dx), 0) scale(1); }
  100% { opacity: 1; transform: translate(0, 0) scale(0); }
}
@keyframes sp-swirl { from { transform: rotate(0); } to { transform: rotate(220deg); } }
.sp-burst { position: absolute; inset: 0; border-radius: 30%; border: 2px solid rgb(255 200 110 / 0.9);
  box-shadow: 0 0 26px rgb(255 140 40 / 0.7), inset 0 0 18px rgb(255 140 40 / 0.5);
  animation: sp-burst 0.75s ease-out 1.05s both; }
@keyframes sp-burst { 0% { opacity: 0; transform: scale(0.2) rotate(0); } 15% { opacity: 1; } 100% { opacity: 0; transform: scale(2.5) rotate(45deg); } }

/* the icon: a thick tile that flips in, then floats and turns */
.sp-icon-in, .sp-icon-float { position: absolute; inset: 0; transform-style: preserve-3d; }
.sp-icon-in { animation: sp-icon-in 1s cubic-bezier(0.2, 0.9, 0.25, 1.15) 1.05s both; }
@keyframes sp-icon-in {
  0% { transform: translateZ(-260px) rotateY(-220deg) rotateX(30deg) scale(0.001); }
  62% { transform: translateZ(40px) rotateY(14deg) rotateX(-6deg) scale(1.07); }
  100% { transform: none; }
}
.sp-icon-float { animation: sp-float 5.6s ease-in-out 2.05s infinite; }
@keyframes sp-float {
  0%, 100% { transform: none; }
  25% { transform: translateY(calc(var(--s) * -0.06)) rotateY(-26deg) rotateX(12deg); }
  75% { transform: translateY(calc(var(--s) * 0.03)) rotateY(26deg) rotateX(-6deg); }
}
.sp-slab { position: absolute; inset: 0; border-radius: 25%;
  transform: translateZ(calc(var(--z) * var(--s) * -0.013));
  background: #c2410c; background: color-mix(in oklab, #f06a22, #4a0a2e calc(var(--z) * 6%)); }
.sp-face { position: absolute; inset: 0; border-radius: 25%; overflow: hidden; transform: translateZ(1px);
  box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.35); }
.sp-face svg { width: 100%; height: 100%; }
.sp-face::after { content: ""; position: absolute; inset: -20%; pointer-events: none;
  background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.6) 50%, transparent 62%);
  transform: translateX(-130%); animation: sp-shine 3.4s ease-in-out 2.2s infinite; }
@keyframes sp-shine { 0% { transform: translateX(-130%); } 30%, 100% { transform: translateX(130%); } }
.sp-shadow { position: absolute; left: 8%; right: 8%; bottom: calc(var(--s) * -0.3); height: calc(var(--s) * 0.16); border-radius: 50%;
  background: radial-gradient(closest-side, rgb(0 0 0 / 0.55), transparent);
  animation: sp-fade 0.6s ease 1.4s both, sp-shadow 5.6s ease-in-out 2.05s infinite; }
@keyframes sp-shadow { 0%, 100% { transform: scale(1); } 25% { transform: scale(0.82); } 75% { transform: scale(1.06); } }

/* sparks orbiting the icon on a tilted ring (they pass behind it) */
.sp-ring { position: absolute; inset: 0; transform-style: preserve-3d; transform: rotateX(74deg); }
.sp-orbit { position: absolute; inset: 0; transform-style: preserve-3d; animation: sp-orbit 7s linear infinite; }
@keyframes sp-orbit { to { transform: rotateZ(360deg); } }
.sp-spark { position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%;
  background: var(--c); box-shadow: 0 0 10px var(--c);
  transform: rotateZ(var(--a)) translateX(calc(var(--s) * 0.95)) rotateX(-74deg);
  animation: sp-fade 0.6s ease 1.7s both, sp-twinkle 1.6s ease-in-out calc(1.7s + var(--i) * 0.2s) infinite alternate; }
@keyframes sp-twinkle { from { opacity: 1; } to { opacity: 0.25; } }

/* the wordmark: extruded letters rising one by one, then a wave and a shine running along them */
.sp-word { display: flex; margin-top: calc(var(--s) * 0.42); perspective: 600px;
  font-family: var(--font-display); font-size: var(--w); line-height: 1; letter-spacing: 0.02em; }
.sp-l { display: inline-block; transform-origin: 50% 90%;
  animation: sp-l-in 0.75s cubic-bezier(0.2, 0.85, 0.25, 1.3) calc(1.3s + var(--i) * 55ms) both; }
@keyframes sp-l-in {
  0% { opacity: 0; transform: translateY(0.6em) rotateX(-95deg) scale(0.7); }
  55% { opacity: 1; }
  100% { opacity: 1; transform: none; }
}
.sp-wave { position: relative; display: inline-block; animation: sp-wave 3.8s ease-in-out calc(2.6s + var(--i) * 90ms) infinite; }
@keyframes sp-wave { 0%, 16%, 100% { transform: none; } 8% { transform: translateY(-0.12em); } }
.sp-wave::before { content: attr(data-l); position: absolute; left: 0; top: 0; color: var(--ex);
  text-shadow: 0 0.025em 0 var(--ex), 0 0.05em 0 var(--ex), 0 0.075em 0 var(--ex2), 0 0.1em 0 var(--ex2), 0 0.125em 0 var(--ex2),
    0 0.2em 0.25em rgb(0 0 0 / 0.5); }
.sp-glyph { position: relative; display: inline-block; color: transparent; -webkit-background-clip: text; background-clip: text;
  background-size: 300% 100%, 100% 100%; background-repeat: no-repeat;
  animation: sp-gleam 4.2s ease-in-out calc(2.4s + var(--i) * 45ms) infinite both; }
.sp-momo { --ex: #d4500f; --ex2: #7c2410; }
.sp-momo .sp-glyph { background-image: linear-gradient(110deg, transparent 38%, rgb(255 255 255 / 0.95) 50%, transparent 62%), linear-gradient(180deg, #ffe46b 0%, #ffb321 45%, #ff7a1a 100%); }
.sp-blobs { --ex: #6a5ae0; --ex2: #2c2275; }
.sp-blobs .sp-glyph { background-image: linear-gradient(110deg, transparent 38%, rgb(255 255 255 / 0.95) 50%, transparent 62%), linear-gradient(180deg, #ffffff 0%, #e6ebff 55%, #b9c4ff 100%); }
@keyframes sp-gleam { 0% { background-position: 150% 0, 0 0; } 24%, 100% { background-position: -50% 0, 0 0; } }
.sp-by { margin-top: calc(var(--w) * 0.42); animation: sp-fade 0.6s ease 2s both; }

/* the bar */
.sp-foot { position: absolute; left: 50%; bottom: max(9vh, 40px); width: min(80vw, 380px); transform: translateX(-50%);
  text-align: center; animation: sp-fade 0.5s ease 0.15s both; }
.sp-title { margin: 0 0 10px; font-family: var(--font-display); font-size: clamp(15px, 3.6vmin, 22px); letter-spacing: 0.02em;
  color: rgb(255 255 255 / 0.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sp-bar { position: relative; height: 6px; border-radius: 99px; background: rgb(255 255 255 / 0.09); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.07); }
.sp-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; overflow: hidden;
  background: linear-gradient(90deg, #ffd43b, #ff7a1a 55%, #ff3d7f); box-shadow: 0 0 14px rgb(255 122 26 / 0.55);
  transition: width 0.7s cubic-bezier(0.22, 0.8, 0.24, 1); }
.sp-fill::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.65), transparent);
  transform: translateX(-100%); animation: sp-run 1.5s ease-in-out infinite; }
@keyframes sp-run { to { transform: translateX(100%); } }
.sp-meta { display: flex; justify-content: space-between; gap: 12px; margin-top: 9px; font-size: 11px; font-weight: 700;
  letter-spacing: 0.08em; text-transform: uppercase; color: rgb(226 232 255 / 0.6); }
.sp-pct { font-variant-numeric: tabular-nums; color: rgb(255 212 59 / 0.9); }
.sp-tip { margin: 14px 0 0; min-height: 2.6em; font-size: 13px; line-height: 1.3; color: rgb(226 232 255 / 0.45); }
@media (max-height: 420px) { .sp-tip { display: none; } .sp-center { padding-bottom: 20vh; } }

@keyframes sp-fade { from { opacity: 0; } to { opacity: 1; } }

@media (prefers-reduced-motion: reduce) {
  .sp-root *, .sp-root *::before, .sp-root *::after { animation: none !important; }
  .sp-dots, .sp-burst { display: none; }
}
`;
