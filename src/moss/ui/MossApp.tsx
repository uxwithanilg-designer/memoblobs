"use client";
// Mossblade — the app shell: a title screen over the live forest (Pip runs the stage by himself behind it) with your
// cloak and PLAY / CONTINUE, and the in-game HUD made for phones: hearts, the stage, the goal and its progress, the
// combo, the boss's health, letterbox bars for the cinematic moments, stage banners, a stick that rests bottom-left
// and follows the thumb, and big JUMP (tap again in the air to double jump), DASH and SHOOT (hold to fire) buttons on
// the right. Keyboard: arrows/WASD, Space/Z jump, X/Shift dash, C/F shoot.
import { useCallback, useEffect, useRef, useState } from "react";
import { Handjet, Tiny5 } from "next/font/google";
import { ChevronLeft, ChevronRight, Lock, Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { DESIGNED, LANDS } from "../lands";
import { CLOAKS, useMoss, useMossHydrated } from "../save";
import { MOSS_SFX, MossSession, mossSound, type Banner, type Hud } from "../session";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const display = Handjet({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-moss-display", display: "swap" });
const ui = Tiny5({ subsets: ["latin"], weight: "400", variable: "--font-moss", display: "swap" });
const PANEL = "border-2 border-[#10201a] bg-[#0e2a1e]/80";
const STICK = 44;
/** where the stick waits when no thumb is on it */
const STICK_HOME = { left: "max(18px, env(safe-area-inset-left))", bottom: "max(30px, calc(env(safe-area-inset-bottom) + 20px))" };

export default function MossApp(props: { slug: string; title: string }) {
  void props;
  const ready = useMossHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useMoss();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [cloak, setCloak] = useState(save.cloak);
  const [touch, setTouch] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<MossSession | null>(null);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const stickEl = useRef<HTMLDivElement>(null), knobEl = useRef<HTMLDivElement>(null);
  const stickId = useRef<number | null>(null), origin = useRef({ x: 0, y: 0 });
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { const m = window.matchMedia("(pointer: coarse)"); const f = () => setTouch(m.matches || navigator.maxTouchPoints > 0); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadingRef.current(0.4, "Growing the forest"); void audio.preload(MOSS_SFX.map(mossSound)); void audio.stopMusic(); }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useMoss.getState();
    setCloak(st.cloak);
    const s = new MossSession(host.current, {
      stage: st.stage, title: true, cloak: st.cloak,
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 9)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins, kills, seeds) => { useMoss.getState().cleared(def.n, kills, seeds, !!def.boss); useProfile.getState().earnCoins(coins); scoreRef.current(def.n, { level: def.n, won: true }); },
      onStageStart: (def) => {
        setTip(null);
        const seen = useMoss.getState().tips, key = def.goal as Goal;
        if (!seen.includes(key)) { useMoss.getState().sawTip(key); window.setTimeout(() => setTip({ icon: GOAL_INFO[key].icon, text: GOAL_INFO[key].tip }), 3200); }
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);
  useEffect(() => { sess.current?.setCloak(cloak); }, [cloak]);

  const toTitle = useCallback(() => { const s = sess.current; if (!s) return; s.setStick(0, 0); s.load(useMoss.getState().stage, true); setScreen("title"); setHud(null); setBanner(null); }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure(); audio.play(mossSound("select"), { gain: 0.6 });
    useMoss.getState().setCloak(cloak); useMoss.getState().started();
    s.setCloak(cloak); s.start(useMoss.getState().stage); setScreen("game");
  }, [cloak]);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) { useMoss.getState().setCheckpoint(0, -1); s.start(s.def.n); } } },
      { id: "title", label: "Cloak & title", icon: "🌿", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- touch: a stick that rests bottom-left and follows the thumb
  /** put the stick under the thumb (client px), or back home in the corner (null) */
  const placeStick = (x: number | null, y = 0) => {
    const s = stickEl.current, k = knobEl.current; if (!s || !k) return;
    if (x === null) { s.style.left = STICK_HOME.left; s.style.top = ""; s.style.bottom = STICK_HOME.bottom; s.dataset.on = ""; k.style.transform = ""; return; }
    const b = host.current?.getBoundingClientRect();
    s.style.left = `${x - (b?.left ?? 0) - 55}px`; s.style.top = `${y - (b?.top ?? 0) - 55}px`; s.style.bottom = ""; s.dataset.on = "1";
  };
  const moveStick = (kx: number, ky: number) => { const k = knobEl.current; if (k) k.style.transform = `translate(${kx}px, ${ky}px)`; };
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game" || e.pointerType === "mouse" || stickId.current !== null) return;
    stickId.current = e.pointerId; origin.current = { x: e.clientX, y: e.clientY };
    placeStick(e.clientX, e.clientY); moveStick(0, 0);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    let dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > STICK) { const k = (d - STICK) / d; origin.current.x += dx * k; origin.current.y += dy * k; dx = e.clientX - origin.current.x; dy = e.clientY - origin.current.y; }
    const nx = Math.abs(dx) < 8 ? 0 : dx / STICK, ny = Math.abs(dy) < 14 ? 0 : dy / STICK;
    sess.current?.setStick(Math.max(-1, Math.min(1, nx * 1.4)), Math.max(-1, Math.min(1, ny * 1.2)));
    placeStick(origin.current.x, origin.current.y); moveStick(dx, dy);
  };
  const onUp = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = null; sess.current?.setStick(0, 0);
    placeStick(null);
  };
  const keyOf = (e: React.PointerEvent) => (e.currentTarget as HTMLElement).dataset.k as "jump" | "dash" | "shoot";
  const onBtnDown = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); sess.current?.press(keyOf(e), true); (e.currentTarget as HTMLElement).dataset.on = "1"; };
  const onBtnUp = (e: React.PointerEvent) => { e.stopPropagation(); sess.current?.press(keyOf(e), false); (e.currentTarget as HTMLElement).dataset.on = ""; };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const land = LANDS[def.sky];
  const C = CLOAKS[cloak], open = C.unlock <= save.best;
  const pct = hud ? Math.min(1, hud.progress / Math.max(1, hud.target)) : 0;

  return (
    <div className={`${display.variable} ${ui.variable} absolute inset-0 overflow-hidden select-none bg-[#0a1a12] text-white`} style={{ fontFamily: "var(--font-moss), system-ui, sans-serif" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(4,12,8,0.4) 100%)" }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#040a06]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#040a06]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(4,16,10,0.55) 0%, rgba(4,16,10,0) 32%, rgba(4,16,10,0.05) 55%, rgba(4,12,8,0.9) 100%)" }}>
          <div className="mt-12 flex flex-col items-center">
            <p className="text-[11px] tracking-[0.35em] text-[#bff0a0]">MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(66px,20vw,128px)] font-extrabold leading-[0.8]" style={{ fontFamily: "var(--font-moss-display)", color: "#8aff6a", textShadow: "0 4px 0 #2a8a3a, 0 8px 0 #0a2a14, 0 0 30px rgba(138,255,106,0.35)" }}>
              MOSS<span style={{ color: "#ffe07a", textShadow: "0 4px 0 #c8801a, 0 8px 0 #3a2008, 0 0 30px rgba(255,224,122,0.35)" }}>BLADE</span>
            </h1>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Run, jump and dash-slash through 20 enchanted forests. Chain hits in the air, beat the bosses, reach the glowing door. 1000 stages.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`flex w-full items-center gap-2 p-2.5 shadow-[0_4px_0_#040a06] ${PANEL}`}>
              <button type="button" aria-label="Previous cloak" onClick={() => { audio.play(mossSound("tap"), { gain: 0.4 }); setCloak((c) => (c + CLOAKS.length - 1) % CLOAKS.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#10201a] bg-[#1a4a2a] active:translate-y-0.5"><ChevronLeft className="size-6" /></button>
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <div className="mb-1 size-10 border-2 border-[#10201a]" style={{ background: open ? C.col : "#3a4a44" }} />
                <p className="text-[26px] font-extrabold leading-none" style={{ fontFamily: "var(--font-moss-display)", color: open ? C.col : "#7a8a84" }}>{open ? `${C.name.toUpperCase()} CLOAK` : "???"}</p>
                <p className="mt-0.5 text-[12px] text-white/75">{open ? `${land.name} · Stage ${stageN}` : `Unlocks at stage ${C.unlock}`}</p>
              </div>
              <button type="button" aria-label="Next cloak" onClick={() => { audio.play(mossSound("tap"), { gain: 0.4 }); setCloak((c) => (c + 1) % CLOAKS.length); }} className="grid size-11 shrink-0 place-items-center border-2 border-[#10201a] bg-[#1a4a2a] active:translate-y-0.5"><ChevronRight className="size-6" /></button>
            </div>
            <button type="button" disabled={!open} onClick={play} className="flex w-full items-center justify-center gap-3 border-2 border-[#0a2a14] bg-[#8aff6a] px-6 py-3 text-[#0a2a14] shadow-[0_6px_0_#2a8a3a] transition active:translate-y-1 active:shadow-[0_2px_0_#2a8a3a] disabled:opacity-50">
              {open ? <Play className="size-7 fill-current" /> : <Lock className="size-6" />}
              <span className="text-left leading-tight">
                <span className="block text-[34px] font-extrabold leading-none" style={{ fontFamily: "var(--font-moss-display)" }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] opacity-80">Stage {stageN}{stageN > DESIGNED ? " · Endless forest" : ""} · {GOAL_INFO[def.goal].icon} {def.title}</span>
              </span>
            </button>
            <p className="text-[12px] text-white/65">Best stage {save.best} · {save.bosses} bosses beaten</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className={`px-2 py-0.5 text-[22px] font-extrabold leading-none text-[#ffe07a] ${PANEL}`} style={{ fontFamily: "var(--font-moss-display)" }}>STAGE {hud.n}</div>
                <div className={`flex gap-0.5 px-1.5 py-0.5 ${PANEL}`}>{Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}</div>
              </div>
              <div className={`mx-auto min-w-0 max-w-[420px] flex-1 px-2 py-1 ${PANEL}`}>
                <div className="flex items-start gap-1.5 text-[12px] leading-tight"><span className="text-sm leading-none">{hud.goalIcon}</span><span className="line-clamp-2">{hud.goalText}</span></div>
                {hud.showProgress && (
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-2.5 flex-1 border border-[#040a06] bg-[#1a3a2a]"><div className="h-full bg-[#8aff6a] transition-[width] duration-150" style={{ width: `${pct * 100}%`, boxShadow: "inset 0 -2px 0 #2a8a3a" }} /></div>
                    <span className="text-[12px] tabular-nums text-[#8aff6a]">{hud.progress}/{hud.target}</span>
                  </div>
                )}
                {hud.time >= 0 && <p className={`mt-0.5 text-[11px] tabular-nums ${hud.time <= 10 ? "text-[#ff6a7a]" : "text-white/85"}`}>⏱ {hud.time}s</p>}
              </div>
            </div>
            {hud.boss && (
              <div className="mx-auto w-[min(88%,360px)] border-2 border-[#3a0a14] bg-[#0e1a14]/85 px-2 py-1">
                <p className="text-center text-[12px] text-[#ff6a7a]">👑 {hud.boss.name.toUpperCase()}</p>
                <div className="mt-0.5 h-2.5 border border-[#040a06] bg-[#2a1a1e]"><div className="h-full bg-[#ff4a5a]" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} /></div>
              </div>
            )}
          </div>
          {hud.combo >= 2 && <p className="pointer-events-none absolute right-3 text-[28px] font-extrabold" style={{ top: "max(64px, calc(env(safe-area-inset-top) + 56px))", fontFamily: "var(--font-moss-display)", color: hud.combo >= 5 ? "#ff7af0" : "#ffe07a", textShadow: "0 3px 0 #000" }}>x{hud.combo}</p>}

          {touch ? (
            <>
              <div className="absolute" style={{ right: "max(12px, env(safe-area-inset-right))", bottom: "max(20px, env(safe-area-inset-bottom))", width: 184, height: 172 }}>
                <button type="button" aria-label="Shoot" data-k="shoot" onPointerDown={onBtnDown} onPointerUp={onBtnUp} onPointerCancel={onBtnUp} onPointerLeave={onBtnUp} className="absolute right-[12px] top-0 grid size-[64px] place-items-center rounded-full border-4 border-[#2a0a0a] bg-[#ff8a5a] text-[#2a0a0a] shadow-[0_5px_0_#2a0a0a] data-[on='1']:translate-y-1 data-[on='1']:bg-[#ffb08a]" style={{ touchAction: "none" }}>
                  <span className="text-[17px] font-extrabold leading-none" style={{ fontFamily: "var(--font-moss-display)" }}>SHOOT</span>
                </button>
                <button type="button" aria-label="Dash" data-k="dash" onPointerDown={onBtnDown} onPointerUp={onBtnUp} onPointerCancel={onBtnUp} onPointerLeave={onBtnUp} className="absolute left-0 top-[48px] grid size-[74px] place-items-center rounded-full border-4 border-[#0a2a14] bg-[#ffe07a] text-[#3a2008] shadow-[0_5px_0_#0a2a14] data-[on='1']:translate-y-1 data-[on='1']:bg-[#fff0a0]" style={{ touchAction: "none" }}>
                  <span className="text-[20px] font-extrabold leading-none" style={{ fontFamily: "var(--font-moss-display)" }}>DASH</span>
                </button>
                <button type="button" aria-label="Jump" data-k="jump" onPointerDown={onBtnDown} onPointerUp={onBtnUp} onPointerCancel={onBtnUp} onPointerLeave={onBtnUp} className="absolute bottom-0 right-0 grid size-[88px] place-items-center rounded-full border-4 border-[#0a2a14] bg-[#8aff6a] text-[#0a2a14] shadow-[0_5px_0_#0a2a14] data-[on='1']:translate-y-1 data-[on='1']:bg-[#c8ffb0]" style={{ touchAction: "none" }}>
                  <span className="text-[22px] font-extrabold leading-none" style={{ fontFamily: "var(--font-moss-display)" }}>JUMP</span>
                </button>
              </div>
              <div ref={stickEl} className="group pointer-events-none absolute" style={{ width: 110, height: 110, left: STICK_HOME.left, bottom: STICK_HOME.bottom }}>
                <div className="absolute inset-0 rounded-full border-[3px] border-white/50 bg-[#0a2a14]/30 shadow-[0_4px_0_rgba(0,0,0,0.35)] transition-colors group-data-[on='1']:border-white/80 group-data-[on='1']:bg-white/15" />
                <div className="absolute inset-[30%] rounded-full border border-white/20" />
                {[0, 90, 180, 270].map((a) => <div key={a} className="absolute left-1/2 top-1/2 size-0 border-x-[6px] border-b-[8px] border-x-transparent border-b-white/55" style={{ transform: `rotate(${a}deg) translate(-50%, -46px)`, transformOrigin: "0 0" }} />)}
                <div ref={knobEl} className="absolute size-12 rounded-full border-[3px] border-[#0a2a14] bg-[#8aff6a]/85 shadow-[0_3px_0_#0a2a14] group-data-[on='1']:bg-[#b8ff9a]" style={{ left: 31, top: 31 }} />
              </div>
              {hud.n <= 2 && hud.phase === "play" && !tip && <p className="pointer-events-none absolute left-4 max-w-[52%] text-left text-[12px] leading-relaxed text-white/90" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 140px))", textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Drag the stick to move · tap JUMP twice to double jump<br />Hold SHOOT to fire · DASH to slash</p>}
            </>
          ) : (
            hud.n <= 3 && hud.phase === "play" && !tip && <p className="pointer-events-none absolute inset-x-0 text-center text-[12px] text-white/85" style={{ bottom: 18, textShadow: "0 1px 0 #000" }}>Arrows / WASD move · Space or Z jump (again in the air: double jump) · X or Shift dash-slash · hold C or F to shoot</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ top: "max(120px, calc(env(safe-area-inset-top) + 110px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3 py-2 text-[12px] leading-snug shadow-[0_4px_0_#040a06] ${PANEL} bg-[#0e2a1e]/92`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "30%" : banner.kind === "info" ? "34%" : "24%", animation: `mossBanner ${banner.dur}s ease-out forwards` }}>
          <div className="w-full max-w-xl border-y-2 bg-[#040a06]/72 px-3 py-2.5" style={{ borderColor: banner.color }}>
            <p className="text-[clamp(36px,10.5vw,68px)] font-extrabold leading-[0.9]" style={{ fontFamily: "var(--font-moss-display)", color: banner.color, textShadow: "0 3px 0 #040a06" }}>{banner.title}</p>
            {banner.sub2 && <p className="mt-1 text-[14px]" style={{ color: banner.color }}>{banner.sub2}</p>}
            <p className="mt-0.5 text-[14px] text-white">{banner.sub}</p>
          </div>
        </div>
      )}
      <style>{`@keyframes mossBanner { 0% { opacity: 0; transform: translateY(-14px) scale(0.92); } 10% { opacity: 1; transform: translateY(0) scale(1.03); } 16% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }`}</style>
    </div>
  );
}
