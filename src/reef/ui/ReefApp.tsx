"use client";
// Chomp Reef — the app shell: a title screen over the live reef (pick your fish, then PLAY / CONTINUE) and the in-game
// HUD made for phones: the stage goal and its progress, hearts, your size and how close you are to the next one, the
// combo, the boss's health, an arrow at the screen edge toward the goal, letterbox bars for the cinematic moments,
// stage banners, a drag-anywhere joystick and a big button for your fish's special move.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Handjet, Tiny5 } from "next/font/google";
import { ChevronLeft, ChevronRight, Lock, Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { DESIGNED, LANDS } from "../lands";
import { Reef3D } from "../render3d";
import { heroOpen, useReef, useReefHydrated } from "../save";
import { REEF_SFX, ReefSession, reefSound, type Banner, type Hud } from "../session";
import { HEROES } from "../species";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const display = Handjet({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-reef-display", display: "swap" });
const ui = Tiny5({ subsets: ["latin"], weight: "400", variable: "--font-reef", display: "swap" });

const portraits = new Map<number, string>();
function Portrait({ i, locked }: { i: number; locked: boolean }) {
  // drawn once per fish with a small offscreen renderer, then kept
  const src = useMemo(() => {
    let url = portraits.get(i);
    if (!url) { try { url = Reef3D.portrait(i, 240); portraits.set(i, url); } catch { url = ""; } }
    return url || null;
  }, [i]);
  if (!src) return <div className="size-[150px]" />;
  // eslint-disable-next-line @next/next/no-img-element -- a generated data URL, drawn pixel-sharp
  return <img src={src} alt="" className="size-[150px]" style={{ imageRendering: "pixelated", filter: locked ? "brightness(0.1)" : "drop-shadow(0 6px 0 rgba(0,0,0,0.35))" }} />;
}

const STICK_MAX = 50;
const PANEL = "border-2 border-[#0a2a3a] bg-[#062030]/80";

export default function ReefApp(props: { slug: string; title: string }) {
  void props;
  const ready = useReefHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useReef();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pick, setPick] = useState(save.hero);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const stickEl = useRef<HTMLDivElement>(null), knobEl = useRef<HTMLDivElement>(null), arrowEl = useRef<HTMLDivElement>(null);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const [stickOn, setStickOn] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<ReefSession | null>(null);
  const touchId = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  const moveStick = (x: number, y: number, kx: number, ky: number) => {
    const s = stickEl.current, k = knobEl.current; if (!s || !k) return;
    s.style.transform = `translate(${x - 55}px, ${y - 55}px)`;
    k.style.transform = `translate(${kx}px, ${ky}px)`;
  };

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Filling the reef with fish");
    void audio.preload(REEF_SFX.map(reefSound));
    void audio.stopMusic();
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useReef.getState();
    setPick(st.hero);
    const s = new ReefSession(host.current, {
      hero: st.hero, stage: st.stage, title: true,
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPointer: (p) => { const a = arrowEl.current; if (!a) return; if (!p) { a.style.display = "none"; return; } a.style.display = "block"; a.style.transform = `translate(${p.x - 14}px, ${p.y - 14}px) rotate(${p.a}rad)`; a.style.color = p.col; },
      onBars: (k) => { const h = `${Math.round(k * 9)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins) => {
        useReef.getState().cleared(def.n, 0, !!def.boss);
        useProfile.getState().earnCoins(coins);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onStageStart: (def) => {
        setTip(null);
        const seen = useReef.getState().tips, key = def.goal as Goal;
        if (!seen.includes(key)) { useReef.getState().sawTip(key); window.setTimeout(() => setTip({ icon: GOAL_INFO[key].icon, text: GOAL_INFO[key].tip }), 3000); }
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
  // the title shows the fish you pick, swimming
  useEffect(() => { const s = sess.current; if (s && screen === "title" && s.r.hero !== pick) s.setHero(pick); }, [pick, screen]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.setStick(0, 0, false); s.setMouse(null);
    s.load(useReef.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(reefSound("select"), { gain: 0.6 });
    useReef.getState().setHero(pick);
    useReef.getState().started();
    s.hero = pick;
    s.start(useReef.getState().stage);
    setScreen("game");
  }, [pick]);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) s.start(s.def.n); } },
      { id: "fish", label: "Fish & title", icon: "🐠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input
  const onDown = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { if (e.button === 0) s.useAbility(); return; }
    if (touchId.current !== null) return;
    touchId.current = e.pointerId;
    origin.current = { x: e.clientX, y: e.clientY };
    setStickOn(true); moveStick(e.clientX, e.clientY, 0, 0);
    s.setStick(0, 0, true);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { const b = host.current!.getBoundingClientRect(); s.setMouse(e.clientX - b.left, e.clientY - b.top); return; }
    if (e.pointerId !== touchId.current) return;
    let dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > STICK_MAX) { const k = (d - STICK_MAX) / d; origin.current.x += dx * k; origin.current.y += dy * k; dx = e.clientX - origin.current.x; dy = e.clientY - origin.current.y; }
    const k = Math.min(1, Math.hypot(dx, dy) / STICK_MAX);
    const l = Math.hypot(dx, dy) || 1;
    s.setStick((dx / l) * k, (-dy / l) * k, true);
    moveStick(origin.current.x, origin.current.y, dx, dy);
  };
  const onUp = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") return;
    if (e.pointerId !== touchId.current) return;
    touchId.current = null;
    setStickOn(false); s.setStick(0, 0, false);
  };

  const hero = HEROES[pick];
  const open = heroOpen(pick, save.best);
  const stageN = save.stage;
  const def = stageDef(stageN);
  const land = LANDS[def.land];
  const pct = hud ? Math.min(1, hud.progress / Math.max(1, hud.target)) : 0;

  return (
    <div className={`${display.variable} ${ui.variable} absolute inset-0 overflow-hidden select-none bg-[#04121c] text-white`} style={{ fontFamily: "var(--font-reef), system-ui, sans-serif" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={(e) => { if (e.pointerType === "mouse") sess.current?.setMouse(null); }} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(200,250,255,0.05) 0%, rgba(0,0,0,0) 55%, rgba(0,10,20,0.45) 100%)" }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#020a10] transition-none" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#020a10] transition-none" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(2,20,32,0.5) 0%, rgba(2,20,32,0) 30%, rgba(2,20,32,0.1) 55%, rgba(2,14,24,0.92) 100%)" }}>
          <div className="mt-14 flex flex-col items-center">
            <p className="text-[11px] tracking-[0.35em] text-[#7afff0]">MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(64px,19vw,124px)] font-extrabold leading-[0.78]" style={{ fontFamily: "var(--font-reef-display)", color: "#ffd23f", textShadow: "0 4px 0 #e0701a, 0 8px 0 #4a1a08, 0 0 30px rgba(255,210,63,0.35)" }}>
              CHOMP<br /><span style={{ color: "#7afff0", textShadow: "0 4px 0 #1a8aa8, 0 8px 0 #06283a, 0 0 30px rgba(122,255,240,0.35)" }}>REEF 3D</span>
            </h1>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 0 #000" }}>Eat the small fry, flee the big ones, grow to the top of the food chain. 20 seas, 1000 stages.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`flex w-full items-center gap-2 p-2.5 shadow-[0_4px_0_#020a10] ${PANEL}`}>
              <button type="button" aria-label="Previous fish" onClick={() => { audio.play(reefSound("tap"), { gain: 0.4 }); setPick((p) => (p + HEROES.length - 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#0a2a3a] bg-[#0a3a50] active:translate-y-0.5"><ChevronLeft className="size-6" /></button>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <Portrait i={pick} locked={!open} />
                <p className="-mt-2 text-[30px] font-extrabold leading-none" style={{ fontFamily: "var(--font-reef-display)", color: open ? hero.look.body === "#ffffff" ? "#ffb43a" : hero.look.body : "#7a8a9a" }}>{open ? hero.name.toUpperCase() : "???"}</p>
                <p className="mt-0.5 text-[12px] text-white/80">{open ? `${hero.title} · ${hero.abilityName}: ${hero.abilityText}` : `Joins at stage ${hero.unlock}`}</p>
              </div>
              <button type="button" aria-label="Next fish" onClick={() => { audio.play(reefSound("tap"), { gain: 0.4 }); setPick((p) => (p + 1) % HEROES.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#0a2a3a] bg-[#0a3a50] active:translate-y-0.5"><ChevronRight className="size-6" /></button>
            </div>
            <button type="button" disabled={!open} onClick={play} className="flex w-full items-center justify-center gap-3 border-2 border-[#4a1a08] bg-[#ffd23f] px-6 py-3 text-[#4a1a08] shadow-[0_6px_0_#e0701a] transition active:translate-y-1 active:shadow-[0_2px_0_#e0701a] disabled:opacity-50">
              {open ? <Play className="size-7 fill-current" /> : <Lock className="size-6" />}
              <span className="text-left leading-tight">
                <span className="block text-[34px] font-extrabold leading-none" style={{ fontFamily: "var(--font-reef-display)" }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] opacity-80">Stage {stageN}{stageN > DESIGNED ? " · Endless sea" : ""} · {land.name}</span>
              </span>
            </button>
            <p className="text-[12px] text-white/65">Best stage {save.best} · Drag to swim · Tap the button for your move</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className={`px-2 py-0.5 text-[24px] font-extrabold leading-none text-[#ffd23f] ${PANEL}`} style={{ fontFamily: "var(--font-reef-display)" }}>STAGE {hud.n}</div>
                <div className={`flex gap-0.5 px-1.5 py-0.5 ${PANEL}`}>{Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}</div>
              </div>
              <div className={`mx-auto min-w-0 max-w-[440px] flex-1 px-2 py-1 ${PANEL}`}>
                <div className="flex items-start gap-1.5 text-[12px] leading-tight"><span className="text-sm leading-none">{hud.goalIcon}</span><span className="line-clamp-2">{hud.goalText}</span></div>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-2.5 flex-1 border border-[#020a10] bg-[#0a3a50]"><div className="h-full bg-[#7afff0] transition-[width] duration-150" style={{ width: `${pct * 100}%`, boxShadow: "inset 0 -2px 0 #1a8aa8" }} /></div>
                  <span className="text-[12px] tabular-nums text-[#7afff0]">{hud.progress}/{hud.target}</span>
                </div>
                {hud.timeLeft > 0 && <p className={`mt-0.5 text-[11px] tabular-nums ${hud.timeLeft <= 8 ? "text-[#ff6a7a]" : "text-white/80"}`}>⏱ {hud.timeLeft}s</p>}
                {hud.carrying > 0 && <p className="mt-0.5 text-[11px] text-[#ffd23f]">🐟 ×{hud.carrying} — lead them home!</p>}
              </div>
            </div>
            {hud.boss && (
              <div className="mx-auto w-[min(88%,360px)] border-2 border-[#3a0a14] bg-[#062030]/85 px-2 py-1">
                <p className="text-center text-[12px] text-[#ff6a7a]">💀 {hud.boss.name.toUpperCase()}</p>
                <div className="mt-0.5 flex gap-0.5">{Array.from({ length: hud.boss.max }, (_, i) => <div key={i} className={`h-2 flex-1 ${i < hud.boss!.hp ? "bg-[#ff4a5a]" : "bg-[#2a3a44]"}`} />)}</div>
              </div>
            )}
          </div>

          {/* your size: pips and the growth bar */}
          <div className={`pointer-events-none absolute px-2 py-1 ${PANEL}`} style={{ left: "max(10px, env(safe-area-inset-left))", bottom: "max(20px, env(safe-area-inset-bottom))" }}>
            <div className="flex items-center gap-1.5">
              <span className="text-[20px] font-extrabold leading-none text-[#ffd23f]" style={{ fontFamily: "var(--font-reef-display)" }}>SIZE {hud.tier}</span>
              <div className="flex gap-0.5">{Array.from({ length: hud.tiers }, (_, i) => <div key={i} className={`h-2.5 w-1.5 ${i < hud.tier ? "bg-[#ffd23f]" : "bg-[#0a3a50]"}`} />)}</div>
            </div>
            <div className="mt-1 h-1.5 w-[124px] border border-[#020a10] bg-[#0a3a50]"><div className="h-full bg-[#7aff9a]" style={{ width: `${hud.growth * 100}%` }} /></div>
            {hud.combo >= 3 && <p className="mt-0.5 text-[12px] text-[#ff9ad8]">COMBO ×{hud.combo}</p>}
            <p className="mt-0.5 text-[10px] text-white/60">{hud.depth} m deep</p>
          </div>

          {/* the special move */}
          <div className="absolute" style={{ right: "max(16px, env(safe-area-inset-right))", bottom: "max(22px, env(safe-area-inset-bottom))" }}>
            <button type="button" aria-label={hud.ability.name}
              onPointerDown={(e) => { e.stopPropagation(); sess.current?.useAbility(); }}
              className={`relative grid size-[86px] place-items-center rounded-full border-4 border-[#020a10] text-[#06283a] shadow-[0_5px_0_#020a10] active:translate-y-1 ${hud.ability.active ? "bg-[#fff6a0]" : hud.ability.cd > 0 ? "bg-[#5a7a8a]" : "bg-[#7afff0]"}`}>
              <svg className="absolute inset-[-8px] -rotate-90" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#062030" strokeWidth="6" /><circle cx="50" cy="50" r="46" fill="none" stroke="#ffd23f" strokeWidth="6" strokeDasharray={`${(1 - hud.ability.cd / Math.max(1, hud.ability.max)) * 289} 289`} /></svg>
              <span className="flex flex-col items-center leading-none"><span className="text-[19px] font-extrabold uppercase" style={{ fontFamily: "var(--font-reef-display)" }}>{hud.ability.name}</span>{hud.ability.cd > 0 && <span className="mt-0.5 text-[12px] tabular-nums">{hud.ability.cd}s</span>}</span>
            </button>
          </div>

          <div ref={stickEl} className="pointer-events-none absolute left-0 top-0" style={{ width: 110, height: 110, display: stickOn ? "block" : "none" }}>
            <div className="absolute inset-0 rounded-full border-2 border-white/40 bg-white/10" />
            <div ref={knobEl} className="absolute size-12 rounded-full border-2 border-[#020a10] bg-[#7afff0]/90" style={{ left: 31, top: 31 }} />
          </div>
          {hud.n <= 2 && !stickOn && hud.phase === "play" && !tip && (
            <p className="pointer-events-none absolute inset-x-0 px-6 text-center text-[13px] leading-relaxed text-white/90" style={{ bottom: "max(132px, calc(env(safe-area-inset-bottom) + 122px))", textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Drag anywhere to swim<br />Eat smaller fish · avoid bigger ones</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(130px, calc(env(safe-area-inset-bottom) + 120px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3 py-2 text-[12px] leading-snug shadow-[0_4px_0_#020a10] ${PANEL} bg-[#062030]/92`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* the edge arrow toward the goal */}
      <div ref={arrowEl} className="pointer-events-none absolute left-0 top-0 size-7" style={{ display: "none" }}>
        <svg viewBox="0 0 28 28" className="size-7 drop-shadow-[0_2px_0_#000]"><path d="M4 6 L24 14 L4 22 L9 14 Z" fill="currentColor" stroke="#020a10" strokeWidth="2" /></svg>
      </div>
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "32%" : "26%", animation: `reefBanner ${banner.dur}s ease-out forwards` }}>
          <div className="w-full max-w-xl border-y-2 bg-[#020a10]/70 px-3 py-2.5" style={{ borderColor: banner.color }}>
            <p className="text-[clamp(38px,11vw,72px)] font-extrabold leading-[0.9]" style={{ fontFamily: "var(--font-reef-display)", color: banner.color, textShadow: "0 3px 0 #020a10" }}>{banner.title}</p>
            {banner.sub2 && <p className="mt-1 text-[14px]" style={{ color: banner.color }}>{banner.sub2}</p>}
            <p className="mt-0.5 text-[14px] text-white">{banner.sub}</p>
          </div>
        </div>
      )}
      <style>{`@keyframes reefBanner { 0% { opacity: 0; transform: translateY(-14px) scale(0.92); } 10% { opacity: 1; transform: translateY(0) scale(1.03); } 16% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }`}</style>
    </div>
  );
}
