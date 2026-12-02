"use client";
// Burrow Worms — the app shell: a title screen over a live dig (pick your worm, then PLAY / CONTINUE), and the in-game
// HUD made for phones: the stage goal with its progress bar, hearts, your length, the longest worms, elixir timers,
// the boss's health, a depth gauge down the right edge (you, the goal's things and the rising lava), a drag-anywhere
// joystick and a big BOOST button. Stages flow into each other with no menus; the stage you are on is saved.
import { useCallback, useEffect, useRef, useState } from "react";
import { Jersey_10, Silkscreen } from "next/font/google";
import { ChevronLeft, ChevronRight, Lock, Play, Zap } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { HEROES } from "../heroes";
import { DESIGNED, LANDS } from "../lands";
import { Renderer } from "../render";
import { heroOpen, useBurrow, useBurrowHydrated } from "../save";
import { BURROW_SFX, BurrowSession, burrowSound, type Hud } from "../session";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const display = Jersey_10({ subsets: ["latin"], weight: "400", variable: "--font-burrow-display", display: "swap" });
const ui = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-burrow", display: "swap" });

function Portrait({ i, scale = 3, locked = false }: { i: number; scale?: number; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const p = Renderer.portrait(i, 6);
    c.width = p.width * scale; c.height = p.height * scale;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);
    x.filter = locked ? "brightness(0.12)" : "none";
    x.drawImage(p, 0, 0, c.width, c.height);
  }, [i, scale, locked]);
  return <canvas ref={ref} className="max-w-full" style={{ imageRendering: "pixelated" }} />;
}

const STICK_MAX = 46;
const PANEL = "border-2 border-[#3a2418] bg-[#1a0f0a]/80";

export default function BurrowApp(props: { slug: string; title: string }) {
  void props;
  const ready = useBurrowHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useBurrow();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [pick, setPick] = useState(save.hero);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const stickEl = useRef<HTMLDivElement>(null), knobEl = useRef<HTMLDivElement>(null);
  const [stickOn, setStickOn] = useState(false);
  const moveStick = (x: number, y: number, kx: number, ky: number) => {
    const s = stickEl.current, k = knobEl.current; if (!s || !k) return;
    s.style.transform = `translate(${x - 50}px, ${y - 50}px)`;
    k.style.transform = `translate(${kx}px, ${ky}px)`;
  };
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<BurrowSession | null>(null);
  const touchId = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Digging the burrows");
    void audio.preload(BURROW_SFX.map(burrowSound));
    void audio.stopMusic();
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useBurrow.getState();
    setPick(st.hero);
    const s = new BurrowSession(host.current, {
      hero: st.hero, stage: st.stage, title: true,
      onHud: (h) => setHud(h),
      onClear: (def, kills, coins) => {
        useBurrow.getState().cleared(def.n, kills, !!def.boss);
        useProfile.getState().earnCoins(coins);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onStageStart: (def) => {
        setTip(null);
        const seen = useBurrow.getState().tips, key = def.goal as Goal;
        if (!seen.includes(key)) {
          useBurrow.getState().sawTip(key);
          window.setTimeout(() => setTip({ icon: GOAL_INFO[key].icon, text: GOAL_INFO[key].tip }), 2800);
        }
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 5600); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.setBoost(false); s.setAim(null);
    s.load(useBurrow.getState().stage, true);
    setScreen("title"); setHud(null);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(burrowSound("select"), { gain: 0.6 });
    useBurrow.getState().setHero(pick);
    useBurrow.getState().started();
    s.setHero(pick);
    s.start(useBurrow.getState().stage);
    setScreen("game");
  }, [pick]);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) s.start(s.def.n); } },
      { id: "worms", label: "Worms & title", icon: "🪱", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag anywhere to steer, hold BOOST
  const onDown = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { if (e.button === 0) s.setBoost(true); return; }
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
    <div className={`${display.variable} ${ui.variable} absolute inset-0 overflow-hidden select-none bg-[#140a06] text-white`} style={{ fontFamily: "var(--font-burrow), system-ui, sans-serif" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(255,236,200,0.04) 0%, rgba(0,0,0,0) 55%, rgba(10,4,2,0.45) 100%)" }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(20,10,6,0.55) 0%, rgba(20,10,6,0.05) 34%, rgba(20,10,6,0.2) 58%, rgba(20,10,6,0.92) 100%)" }}>
          <div className="mt-14 flex flex-col items-center">
            <p className="text-[10px] font-bold tracking-[0.35em] text-[#ffd27a]">MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(64px,19vw,120px)] leading-[0.78] tracking-wide" style={{ fontFamily: "var(--font-burrow-display)", color: "#ffb4c8", textShadow: "0 4px 0 #c0406a, 0 8px 0 #4a1a12, 0 0 28px rgba(255,140,170,0.35)" }}>
              BURROW<br /><span style={{ color: "#ffd23f", textShadow: "0 4px 0 #c07a1a, 0 8px 0 #4a2a08, 0 0 28px rgba(255,210,63,0.3)" }}>WORMS</span>
            </h1>
            <p className="mt-3 max-w-xs text-[11px] leading-relaxed text-white/85">Dig, grow and leap out of the ground. 20 underground lands, 1000 stages and an endless dig.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`flex w-full items-center gap-2 p-3 shadow-[0_4px_0_#0a0503] ${PANEL}`}>
              <button type="button" aria-label="Previous worm" onClick={() => { audio.play(burrowSound("tap"), { gain: 0.4 }); setPick((p) => (p + HEROES.length - 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#3a2418] bg-[#2a1810] active:translate-y-0.5"><ChevronLeft className="size-6" /></button>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <Portrait i={pick} scale={3} locked={!open} />
                <p className="mt-1 text-[26px] leading-none" style={{ fontFamily: "var(--font-burrow-display)", color: open ? hero.body : "#8a7a70" }}>{open ? hero.name.toUpperCase() : "???"}</p>
                <p className="mt-0.5 text-[10px] text-white/75">{open ? `${hero.title} · ${hero.perkText}` : `Joins at stage ${hero.unlock}`}</p>
              </div>
              <button type="button" aria-label="Next worm" onClick={() => { audio.play(burrowSound("tap"), { gain: 0.4 }); setPick((p) => (p + 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#3a2418] bg-[#2a1810] active:translate-y-0.5"><ChevronRight className="size-6" /></button>
            </div>
            <button type="button" disabled={!open} onClick={play} className="flex w-full items-center justify-center gap-3 border-2 border-[#4a1a12] bg-[#ffd23f] px-6 py-3.5 text-[#4a1a12] shadow-[0_6px_0_#c07a1a] transition active:translate-y-1 active:shadow-[0_2px_0_#c07a1a] disabled:opacity-50">
              {open ? <Play className="size-7 fill-current" /> : <Lock className="size-6" />}
              <span className="text-left leading-tight">
                <span className="block text-[30px] leading-none" style={{ fontFamily: "var(--font-burrow-display)" }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[10px] font-bold opacity-80">Stage {stageN}{stageN > DESIGNED ? " · Endless dig" : ""} · {land.name}</span>
              </span>
            </button>
            <p className="text-[10px] text-white/60">Best stage {save.best} · Drag to dig · Hold BOOST to leap</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className={`px-2 py-0.5 text-[22px] leading-none text-[#ffd23f] ${PANEL}`} style={{ fontFamily: "var(--font-burrow-display)" }}>STAGE {hud.n}</div>
                <div className={`flex gap-0.5 px-1.5 py-0.5 ${PANEL}`}>
                  {Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}
                </div>
              </div>
              <div className={`mx-auto min-w-0 max-w-[440px] flex-1 px-2 py-1 ${PANEL}`}>
                <div className="flex items-start gap-1.5 text-[10px] font-bold leading-tight">
                  <span className="text-sm leading-none">{hud.goalIcon}</span>
                  <span className="line-clamp-2">{hud.goalText}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-2.5 flex-1 border border-[#0a0503] bg-[#3a2418]"><div className="h-full bg-[#ffd23f] transition-[width] duration-150" style={{ width: `${pct * 100}%`, boxShadow: "inset 0 -2px 0 #c07a1a" }} /></div>
                  <span className="text-[11px] font-bold tabular-nums text-[#ffd23f]">{hud.progress}/{hud.target}</span>
                </div>
                {hud.timeLeft > 0 && <p className={`mt-0.5 text-[10px] font-bold tabular-nums ${hud.timeLeft <= 8 ? "text-[#ff6a7a]" : "text-white/80"}`}>⏱ {hud.timeLeft}s to the next beacon</p>}
                {hud.contested && <p className="mt-0.5 text-[10px] font-bold text-[#ff8a5a]">Grow past the leader!</p>}
                {hud.carrying > 0 && <p className="mt-0.5 text-[10px] font-bold text-[#ffb4c8]">🐛 ×{hud.carrying} — up to the nest!</p>}
              </div>
            </div>
            {hud.boss && (
              <div className="mx-auto w-[min(88%,360px)] border-2 border-[#3a0a14] bg-[#1a0f0a]/85 px-2 py-1">
                <p className="text-center text-[11px] font-bold text-[#ff6a7a]">💀 {hud.boss.name.toUpperCase()}</p>
                <div className="mt-0.5 flex gap-0.5">{Array.from({ length: hud.boss.max }, (_, i) => <div key={i} className={`h-2 flex-1 ${i < hud.boss!.hp ? "bg-[#ff4a5a]" : "bg-[#3a2a2e]"}`} />)}</div>
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex max-w-[60%] flex-wrap gap-1">
                {hud.powers.map((p) => <span key={p.kind} className="border-2 border-[#0a0503] px-1.5 py-0.5 text-[10px] font-bold uppercase tabular-nums text-[#140a06]" style={{ background: p.col }}>{p.label} {Math.ceil(p.t)}</span>)}
              </div>
              <div className={`px-1.5 py-0.5 text-[10px] leading-snug ${PANEL}`}>
                {hud.leaders.slice(0, wide ? 5 : 3).map((l, i) => <div key={i} className={`flex justify-between gap-3 tabular-nums ${l.me ? "text-[#ffd23f]" : "text-white/85"}`}><span className="max-w-[76px] truncate">{i + 1}. {l.name}</span><span>{l.len}</span></div>)}
              </div>
            </div>
          </div>

          {/* the depth gauge */}
          <div className="pointer-events-none absolute right-1.5 flex flex-col items-center" style={{ top: "max(150px, calc(env(safe-area-inset-top) + 140px))", bottom: "max(130px, calc(env(safe-area-inset-bottom) + 124px))" }}>
            <span className="text-[9px] font-bold text-[#9ae06a]">0m</span>
            <div className="relative my-1 w-2.5 flex-1 border border-[#0a0503] bg-gradient-to-b from-[#6a4a2a] via-[#3a2418] to-[#1a0a06]">
              {hud.gauge.flood <= 1 && <div className="absolute inset-x-0 bottom-0 bg-[#ff7a1a]" style={{ top: `${hud.gauge.flood * 100}%` }} />}
              {hud.gauge.marks.map((m, i) => <div key={i} className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-[#0a0503]" style={{ top: `${m.f * 100}%`, background: m.col }} />)}
              <div className="absolute left-1/2 h-1.5 w-4 -translate-x-1/2 -translate-y-1/2 border border-[#0a0503] bg-white" style={{ top: `${hud.gauge.me * 100}%` }} />
            </div>
            <span className="text-[9px] font-bold tabular-nums text-white/80">{hud.depth}m</span>
          </div>

          {/* length */}
          <div className={`pointer-events-none absolute px-2 py-1 text-[11px] font-bold tabular-nums ${PANEL}`} style={{ left: "max(12px, env(safe-area-inset-left))", bottom: "max(22px, env(safe-area-inset-bottom))" }}>
            🪱 <span className="text-[#ffd23f]">{hud.len}</span>
          </div>

          {/* boost */}
          <div className="absolute" style={{ right: "max(18px, env(safe-area-inset-right))", bottom: "max(22px, env(safe-area-inset-bottom))" }}>
            <button type="button" aria-label="Boost"
              onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); sess.current?.setBoost(true); }}
              onPointerUp={(e) => { e.stopPropagation(); sess.current?.setBoost(false); }}
              onPointerCancel={() => sess.current?.setBoost(false)}
              className={`relative grid size-[82px] place-items-center rounded-full border-4 border-[#0a0503] text-[#4a1a12] shadow-[0_5px_0_#0a0503] active:translate-y-1 ${hud.boosting ? "bg-[#fff2a0]" : hud.canBoost ? "bg-[#ffd23f]" : "bg-[#8a7a5a]"}`}>
              <span className="flex flex-col items-center text-[11px] font-bold leading-none"><Zap className="mb-0.5 size-6 fill-current" />BOOST</span>
            </button>
          </div>

          {/* the joystick */}
          <div ref={stickEl} className="pointer-events-none absolute left-0 top-0" style={{ width: 100, height: 100, display: stickOn ? "block" : "none" }}>
            <div className="absolute inset-0 rounded-full border-2 border-white/40 bg-white/10" />
            <div ref={knobEl} className="absolute size-11 rounded-full border-2 border-[#0a0503] bg-[#ffb4c8]/90" style={{ left: 28, top: 28 }} />
          </div>
          {hud.n <= 2 && !stickOn && hud.phase === "play" && (
            <p className="pointer-events-none absolute inset-x-0 px-6 text-center text-[10px] font-bold leading-relaxed text-white/90" style={{ bottom: "max(128px, calc(env(safe-area-inset-bottom) + 118px))", textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Drag anywhere to dig<br />Hold BOOST to leap out</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(126px, calc(env(safe-area-inset-bottom) + 116px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3 py-2 text-[11px] font-bold leading-snug shadow-[0_4px_0_#0a0503] ${PANEL} bg-[#1a0f0a]/92`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
