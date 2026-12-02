"use client";
// Pixel Snake Saga — the app shell: a title screen over a live pixel arena (pick your hero, then PLAY / CONTINUE),
// and the in-game HUD made for phones: the stage goal with its progress bar, hearts, the top snakes, power-up timers,
// the boss's health, a drag-anywhere joystick and a big BOOST button. Stages flow into each other with no menus; the
// stage you are on is saved, so the saga carries on from there next time.
import { useCallback, useEffect, useRef, useState } from "react";
import { Pixelify_Sans } from "next/font/google";
import { ChevronLeft, ChevronRight, Lock, Play, Zap } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { HEROES } from "../heroes";
import { DESIGNED, LANDS } from "../lands";
import { Renderer } from "../render";
import { heroOpen, useSaga, useSagaHydrated } from "../save";
import { SAGA_SFX, SagaSession, sagaSound, type Hud } from "../session";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const pixel = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-saga", display: "swap" });

function Portrait({ i, scale = 4, locked = false }: { i: number; scale?: number; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const p = Renderer.portrait(i, 8);
    c.width = p.width * scale; c.height = p.height * scale;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);
    x.filter = locked ? "brightness(0.15)" : "none";
    x.drawImage(p, 0, 0, c.width, c.height);
  }, [i, scale, locked]);
  return <canvas ref={ref} className="max-w-full" style={{ imageRendering: "pixelated" }} />;
}

const STICK_MAX = 46;

export default function SagaApp(props: { slug: string; title: string }) {
  void props;
  const ready = useSagaHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useSaga();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [pick, setPick] = useState(save.hero);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  // the joystick is moved straight in the DOM (no React render on every finger move)
  const stickEl = useRef<HTMLDivElement>(null), knobEl = useRef<HTMLDivElement>(null);
  const [stickOn, setStickOn] = useState(false);
  const moveStick = (x: number, y: number, kx: number, ky: number) => {
    const s = stickEl.current, k = knobEl.current; if (!s || !k) return;
    s.style.transform = `translate(${x - 50}px, ${y - 50}px)`;
    k.style.transform = `translate(${kx}px, ${ky}px)`;
  };
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<SagaSession | null>(null);
  const touchId = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot
  // the player's callbacks can change identity on any render: keep the latest in refs, so the session is made once
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  // boot once: the splash shows our label while the sounds come in
  useEffect(() => {
    loadingRef.current(0.4, "Painting the pixel lands");
    void audio.preload(SAGA_SFX.map(sagaSound));
    void audio.stopMusic();
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useSaga.getState();
    setPick(st.hero);
    const s = new SagaSession(host.current, {
      hero: st.hero, stage: st.stage, title: true,
      onHud: (h) => setHud(h),
      onClear: (def, kills, coins) => {
        useSaga.getState().cleared(def.n, kills, !!def.boss);
        useProfile.getState().earnCoins(coins);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onStageStart: (def) => {
        setTip(null);
        const seen = useSaga.getState().tips;
        const key = def.goal as Goal;
        if (!seen.includes(key)) {
          useSaga.getState().sawTip(key);
          window.setTimeout(() => setTip({ icon: GOAL_INFO[key].icon, text: GOAL_INFO[key].tip }), 2600);
        }
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 5200); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.setBoost(false); s.setAim(null);
    s.load(useSaga.getState().stage, true);
    setScreen("title"); setHud(null);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(sagaSound("select"), { gain: 0.6 });
    useSaga.getState().setHero(pick);
    useSaga.getState().started();
    s.setHero(pick);
    s.start(useSaga.getState().stage);
    setScreen("game");
  }, [pick]);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) s.start(s.def.n); } },
      { id: "heroes", label: "Heroes & title", icon: "🐍", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag anywhere to steer, hold BOOST
  const onDown = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") {
      if (e.button === 0) s.setBoost(true);
      return;
    }
    if (touchId.current !== null) return;
    touchId.current = e.pointerId;
    origin.current = { x: e.clientX, y: e.clientY };
    setStickOn(true); moveStick(e.clientX, e.clientY, 0, 0);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { const b = host.current!.getBoundingClientRect(); s.aimAt(e.clientX - b.left, e.clientY - b.top); return; }
    if (e.pointerId !== touchId.current) return;
    let dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > 7) s.setAim(Math.atan2(dy, dx));
    // the stick follows a finger that goes too far
    if (d > STICK_MAX) { const k = (d - STICK_MAX) / d; origin.current.x += dx * k; origin.current.y += dy * k; dx = e.clientX - origin.current.x; dy = e.clientY - origin.current.y; }
    moveStick(origin.current.x, origin.current.y, dx, dy);
  };
  const onUp = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") { s.setBoost(false); return; }
    if (e.pointerId !== touchId.current) return;
    touchId.current = null;
    setStickOn(false);
  };

  const hero = HEROES[pick];
  const open = heroOpen(pick, save.best);
  const stageN = save.stage;
  const def = stageDef(stageN);
  const land = LANDS[def.land];
  const pct = hud ? Math.min(1, hud.progress / Math.max(1, hud.target)) : 0;
  const wide = typeof window !== "undefined" && window.innerWidth > 720;

  return (
    <div className={`${pixel.variable} absolute inset-0 overflow-hidden select-none bg-[#140c24] text-white`} style={{ fontFamily: "var(--font-saga), system-ui, sans-serif" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      {/* a soft vignette and a warm tint over the pixel canvas (a GPU layer, free every frame) */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(255,246,216,0.05) 0%, rgba(0,0,0,0) 55%, rgba(12,6,28,0.42) 100%)" }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(20,12,36,0.78) 0%, rgba(20,12,36,0.1) 34%, rgba(20,12,36,0.15) 60%, rgba(20,12,36,0.88) 100%)" }}>
          <div className="mt-6 flex flex-col items-center">
            <p className="text-[11px] font-semibold tracking-[0.35em] text-[#7affc9]">MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(40px,12vw,76px)] font-bold leading-[0.88] tracking-tight" style={{ color: "#ffd84a", textShadow: "0 4px 0 #b8501a, 0 8px 0 #3a1a0e, 0 0 24px rgba(255,216,74,0.35)" }}>PIXEL<br /><span style={{ color: "#7affc9", textShadow: "0 4px 0 #1a7a5a, 0 8px 0 #0e2a1e" }}>SNAKE SAGA</span></h1>
            <p className="mt-3 max-w-xs text-sm font-medium text-white/80">Slither, grow and clash across 20 pixel lands — 1000 stages and an endless saga.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className="flex w-full items-center gap-2 rounded-none border-2 border-[#3a2a5a] bg-[#140c24]/85 p-3 shadow-[0_4px_0_#07040f]">
              <button type="button" aria-label="Previous hero" onClick={() => { audio.play(sagaSound("tap"), { gain: 0.4 }); setPick((p) => (p + HEROES.length - 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#3a2a5a] bg-[#24183e] active:translate-y-0.5"><ChevronLeft className="size-6" /></button>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <Portrait i={pick} scale={3} locked={!open} />
                <p className="mt-1 text-xl font-bold" style={{ color: open ? hero.body : "#8a7aa8" }}>{open ? hero.name : "???"}</p>
                <p className="text-xs font-medium text-white/70">{open ? `${hero.title} · ${hero.perkText}` : `Joins at stage ${hero.unlock}`}</p>
              </div>
              <button type="button" aria-label="Next hero" onClick={() => { audio.play(sagaSound("tap"), { gain: 0.4 }); setPick((p) => (p + 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#3a2a5a] bg-[#24183e] active:translate-y-0.5"><ChevronRight className="size-6" /></button>
            </div>
            <button type="button" disabled={!open} onClick={play} className="flex w-full items-center justify-center gap-3 border-2 border-[#3a1a0e] bg-[#ffd84a] px-6 py-4 text-[#3a1a0e] shadow-[0_6px_0_#b8501a] transition active:translate-y-1 active:shadow-[0_2px_0_#b8501a] disabled:opacity-50">
              {open ? <Play className="size-7 fill-current" /> : <Lock className="size-6" />}
              <span className="text-left leading-tight">
                <span className="block text-2xl font-bold">{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-xs font-semibold opacity-80">Stage {stageN}{stageN > DESIGNED ? " · Endless saga" : ""} · {land.name}</span>
              </span>
            </button>
            <p className="text-[11px] font-medium text-white/60">Best stage {save.best} · Drag to steer · Hold BOOST to dash</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className="border-2 border-[#3a2a5a] bg-[#140c24]/80 px-2 py-0.5 text-sm font-bold leading-tight text-[#ffd84a]">STAGE {hud.n}</div>
                <div className="flex gap-0.5 border-2 border-[#3a2a5a] bg-[#140c24]/80 px-1.5 py-0.5">
                  {Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}
                </div>
              </div>
              <div className="mx-auto min-w-0 max-w-[440px] flex-1 border-2 border-[#3a2a5a] bg-[#140c24]/80 px-2 py-1">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                  <span className="text-base leading-none">{hud.goalIcon}</span>
                  <span className="truncate">{hud.goalText}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-2.5 flex-1 border border-[#07040f] bg-[#2a1e44]"><div className="h-full bg-[#7affc9] transition-[width] duration-150" style={{ width: `${pct * 100}%`, boxShadow: "inset 0 -2px 0 #2fbf8a" }} /></div>
                  <span className="text-xs font-bold tabular-nums text-[#7affc9]">{hud.progress}/{hud.target}</span>
                </div>
                {hud.timeLeft > 0 && <p className={`mt-0.5 text-[11px] font-bold tabular-nums ${hud.timeLeft <= 8 ? "text-[#ff6a7a]" : "text-white/80"}`}>⏱ {hud.timeLeft}s</p>}
                {hud.contested && <p className="mt-0.5 text-[11px] font-bold text-[#ff8a5a]">Contested! Push them out</p>}
                {hud.carrying > 0 && <p className="mt-0.5 text-[11px] font-bold text-[#ffd84a]">🐣 ×{hud.carrying} — take them to the nest</p>}
              </div>
            </div>
            {hud.boss && (
              <div className="mx-auto w-[min(88%,360px)] border-2 border-[#3a0a14] bg-[#140c24]/85 px-2 py-1">
                <p className="text-center text-xs font-bold text-[#ff6a7a]">💀 {hud.boss.name.toUpperCase()}</p>
                <div className="mt-0.5 flex gap-0.5">{Array.from({ length: hud.boss.max }, (_, i) => <div key={i} className={`h-2 flex-1 ${i < hud.boss!.hp ? "bg-[#ff4a5a]" : "bg-[#3a2a3e]"}`} />)}</div>
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {hud.powers.map((p) => <span key={p.kind} className="border-2 border-[#07040f] px-1.5 py-0.5 text-[11px] font-bold uppercase tabular-nums text-[#140c24]" style={{ background: p.col }}>{p.kind} {Math.ceil(p.t)}</span>)}
              </div>
              <div className="border-2 border-[#3a2a5a] bg-[#140c24]/75 px-1.5 py-0.5 text-[11px] font-semibold leading-snug">
                {hud.leaders.slice(0, wide ? 5 : 3).map((l, i) => <div key={i} className={`flex justify-between gap-3 tabular-nums ${l.me ? "text-[#ffd84a]" : "text-white/85"}`}><span className="max-w-[78px] truncate">{i + 1}. {l.name}</span><span>{l.len}</span></div>)}
              </div>
            </div>
          </div>

          {/* boost */}
          <div className="absolute" style={{ right: "max(16px, env(safe-area-inset-right))", bottom: "max(22px, env(safe-area-inset-bottom))" }}>
            <button type="button" aria-label="Boost"
              onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); sess.current?.setBoost(true); }}
              onPointerUp={(e) => { e.stopPropagation(); sess.current?.setBoost(false); }}
              onPointerCancel={() => sess.current?.setBoost(false)}
              className={`relative grid size-[84px] place-items-center rounded-full border-4 border-[#07040f] text-[#3a1a0e] shadow-[0_5px_0_#07040f] active:translate-y-1 ${hud.boosting ? "bg-[#fff2a0]" : "bg-[#ffd84a]"}`}>
              <svg className="absolute inset-[-8px] -rotate-90" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#2a1e44" strokeWidth="6" /><circle cx="50" cy="50" r="46" fill="none" stroke="#7affc9" strokeWidth="6" strokeDasharray={`${hud.energy * 289} 289`} /></svg>
              <span className="flex flex-col items-center text-xs font-bold leading-none"><Zap className="mb-0.5 size-6 fill-current" />BOOST</span>
            </button>
          </div>

          {/* the joystick */}
          <div ref={stickEl} className="pointer-events-none absolute left-0 top-0" style={{ width: 100, height: 100, display: stickOn ? "block" : "none" }}>
            <div className="absolute inset-0 rounded-full border-2 border-white/40 bg-white/10" />
            <div ref={knobEl} className="absolute size-11 rounded-full border-2 border-[#07040f] bg-[#7affc9]/90" style={{ left: 28, top: 28 }} />
          </div>
          {hud.n <= 2 && !stickOn && hud.phase === "play" && (
            <p className="pointer-events-none absolute inset-x-0 text-center text-sm font-semibold text-white/80" style={{ bottom: "max(130px, calc(env(safe-area-inset-bottom) + 120px))" }}>Drag anywhere to steer · hold BOOST to dash</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(128px, calc(env(safe-area-inset-bottom) + 118px))" }}>
              <div className="flex max-w-sm items-center gap-2 border-2 border-[#3a2a5a] bg-[#140c24]/90 px-3 py-2 text-sm font-semibold shadow-[0_4px_0_#07040f]"><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
