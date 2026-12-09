"use client";
// Orbit Up — the app shell: a title screen over the live space road (a planet rolls on by itself behind it) with
// PLAY / CONTINUE, and the in-game HUD made for phones: the stage and its galaxy, your level and what your planet has
// evolved into, how far along the stage you are (sector by sector, no clock), the bonus challenge, the guardian
// waiting at the end of this sector, the power-up you hold, your hearts, the speed meter (it climbs to MAX), the level
// number floating over your planet, stage banners, a red flash when you're hit and first-time tips. Drag anywhere
// (left and right) to steer; arrow keys or A / D on a keyboard.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { DESIGNED, GALAXIES } from "../galaxies";
import { short } from "../planets";
import { useOrbit, useOrbitHydrated } from "../save";
import { KIND_TIP, ORBIT_SFX, OrbitSession, orbitSound, type Banner, type Hud } from "../session";
import { CHALLENGE_INFO, stageDef, stageLabel } from "../stages";

const PANEL = "rounded-2xl border border-white/15 bg-[#191540]/72 shadow-[0_6px_18px_rgba(10,8,30,0.28)] backdrop-blur-sm";
const FONT = "var(--font-fredoka), system-ui, sans-serif";
/** big rounded title letters with a thick outline and a drop */
const outline = (d: string) => `0 3px 0 ${d}, 0 6px 0 ${d}, 2px 0 0 ${d}, -2px 0 0 ${d}, 0 -2px 0 ${d}, 0 10px 18px rgba(0,0,0,0.35)`;
const POWER_ICON = { magnet: "🧲", shield: "🛡️", giant: "⭐" } as const;

export default function OrbitApp(props: { slug: string; title: string }) {
  void props;
  const ready = useOrbitHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useOrbit();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [hint, setHint] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const ballTag = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const sess = useRef<OrbitSession | null>(null);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Lighting up the galaxy");
    void audio.preload(ORBIT_SFX.map(orbitSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useOrbit.getState();
    if (st.tips.includes(key)) return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useOrbit.getState();
    const s = new OrbitSession(host.current, {
      stage: st.stage, title: true,
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 8)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins, w, rows) => {
        useOrbit.getState().cleared(def.n, w.gulps, rows, !!def.boss, w.level);
        useProfile.getState().earnCoins(coins);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onCheckpoint: (cp) => useOrbit.getState().checkpoint(cp),
      onStageStart: (def) => {
        setTip(null);
        if (sess.current?.isAuto) return;
        if (def.n === 1) setHint(true);
        showTip(`ch:${def.challenge}`, { icon: CHALLENGE_INFO[def.challenge].icon, text: CHALLENGE_INFO[def.challenge].tip }, 4200);
      },
      onSector: (kind) => { const t = KIND_TIP[kind]; if (t && !sess.current?.isAuto) showTip(`k:${kind}`, t, 1900); },
      onFlash: (kind) => {
        const el = flash.current; if (!el) return;
        el.style.boxShadow = `inset 0 0 ${kind === "out" ? 140 : 90}px ${kind === "heart" ? "rgba(255,110,170,0.75)" : "rgba(255,30,60,0.85)"}`;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "out" ? 1400 : 650, easing: "ease-out" });
        if (kind === "hurt" && !sess.current?.isAuto) showTip("hearts", { icon: "❤️", text: "Every hit costs a heart. Run out and you go back to the last guardian gate. Grab the hearts on the road!" }, 500);
      },
    });
    s.setBallTag(ballTag.current);
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(false), 14000); return () => window.clearTimeout(t); }, [hint]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useOrbit.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setHint(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(orbitSound("select"), { gain: 0.6 });
    const st = useOrbit.getState();
    st.started();
    s.start(st.stage, st.cp);
    setScreen("game");
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; useOrbit.getState().clearCheckpoint(); audio.play(orbitSound("restart"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag anywhere to steer, or the keys
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, id: e.pointerId };
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, s = sess.current;
    if (!d || !s || d.id !== e.pointerId) return;
    s.steer(e.clientX - d.x);
    d.x = e.clientX;
    if (hint && Math.abs(e.movementX) > 0) setHint(false);
  };
  const onUp = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  useEffect(() => {
    const dirOf = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? -1 : k === "ArrowRight" || k === "d" || k === "D" ? 1 : 0);
    const held = new Set<number>();
    const apply = () => sess.current?.key(held.has(-1) && !held.has(1) ? -1 : held.has(1) && !held.has(-1) ? 1 : 0);
    const kd = (e: KeyboardEvent) => { const d = dirOf(e.key); if (!d || screenRef.current !== "game") return; e.preventDefault(); held.add(d); apply(); };
    const ku = (e: KeyboardEvent) => { const d = dirOf(e.key); if (!d) return; held.delete(d); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, []);

  const stageN = save.stage;
  const def = stageDef(stageN);
  const gal = GALAXIES[def.gal];
  const cp = save.cp && save.cp.stage === stageN && save.cp.sector > 0 ? save.cp : null;
  const playing = screen === "game" && hud;
  const chPct = hud ? (hud.chBroken ? 1 : Math.min(1, hud.chNow / Math.max(1, hud.chTarget))) : 0;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#1a1440] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(255,255,255,0) 60%, rgba(16,10,44,0.3) 100%)" }} />
      {/* the level over your planet */}
      <div ref={ballTag} className="pointer-events-none absolute left-0 top-0 rounded-full border-2 border-white/80 bg-gradient-to-b from-[#4aa8ff] to-[#2a6ae0] px-2.5 py-0.5 text-[17px] font-bold leading-tight tabular-nums text-white shadow-[0_3px_0_#173a8a,0_6px_14px_rgba(0,0,0,0.3)]" style={{ opacity: 0, transition: "opacity 0.2s", willChange: "transform", display: screen === "game" ? "block" : "none" }} />
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#0a0618]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0a0618]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(20,14,60,0.58) 0%, rgba(20,14,60,0) 36%, rgba(20,14,60,0.04) 55%, rgba(14,10,44,0.88) 100%)" }}>
          <div className="mt-12 flex flex-col items-center">
            <p className="text-[12px] font-semibold tracking-[0.3em] text-white/85" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(70px,20vw,130px)] font-bold leading-[0.86] tracking-tight" style={{ color: "#7ad8ff", textShadow: outline("#1e40af") }}>
              ORBIT<br /><span style={{ color: "#ffd23f", textShadow: outline("#c2410c") }}>UP!</span>
            </h1>
            <p className="mt-2 text-[15px] font-bold tracking-[0.18em] text-white" style={{ textShadow: "0 2px 4px rgba(0,0,0,0.6)" }}>LEVEL UP BALL 3D</p>
            <p className="mt-3 max-w-xs text-[14px] font-medium leading-snug text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.7)" }}>Roll your planet down the space highway, faster and faster. Swallow smaller planets, dodge bigger ones, keep your hearts, smash the Star Tower. 20 galaxies, 1000+ stages.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`}>
              <p className="text-[12px] font-semibold text-[#7ad8ff]">{stageN > DESIGNED ? "Endless remix" : `Galaxy ${def.gal + 1} of ${GALAXIES.length}`}</p>
              <p className="text-[24px] font-bold leading-tight">{stageLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{CHALLENGE_INFO[def.challenge].icon} Stage {stageN}: {def.title}{def.boss ? " · boss stage" : ""}</p>
            </div>
            <button type="button" onClick={play} className="flex w-full items-center justify-center gap-3 rounded-3xl bg-gradient-to-b from-[#7ae0ff] to-[#2a8aff] px-6 py-3 text-white shadow-[0_6px_0_#1e4fb0,0_12px_24px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#1e4fb0]">
              <Play className="size-7 fill-current" />
              <span className="text-left leading-tight">
                <span className="block text-[32px] font-bold leading-none" style={{ textShadow: "0 2px 0 rgba(20,40,120,0.5)" }}>{stageN > 1 || cp ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-medium opacity-90">Stage {stageN}{cp ? ` · sector ${cp.sector + 1} · level ${short(cp.level)}` : ` · ${gal.name}`}</span>
              </span>
            </button>
            <p className="text-[12px] font-medium text-white/75">Best stage {save.best} · {save.planets.toLocaleString("en-US")} planets swallowed</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className={`shrink-0 px-2.5 py-1 ${PANEL}`}>
                <p className="text-[18px] font-bold leading-none text-[#ffd23f]">Stage {hud.n}</p>
                <p className="mt-0.5 max-w-[96px] truncate text-[11px] font-medium leading-tight text-white/80">{hud.galaxy}</p>
              </div>
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1 ${PANEL}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="whitespace-nowrap text-[20px] font-bold leading-none tabular-nums text-[#7ad8ff]">LV {hud.level < 100000 ? hud.level.toLocaleString("en-US") : short(hud.level)}</p>
                  <p className="min-w-0 truncate text-[11px] font-semibold text-white/85">{hud.tierName}</p>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-[#7ad8ff] to-[#c07aff] transition-[width] duration-150" style={{ width: `${hud.prog * 100}%` }} /></div>
                <p className="mt-0.5 truncate text-[11px] font-medium leading-tight text-white/80">Sector {hud.sector}/{hud.sectors} · {hud.kind}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pr-11">
              <div key={`h${hud.hearts}`} className={`flex items-center gap-0.5 px-2 py-1 text-[14px] leading-none ${PANEL}`} style={{ animation: "orbitPop 0.35s ease-out", borderColor: hud.hearts <= 1 ? "#ff6a7a" : undefined }}>
                {Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} style={{ opacity: i < hud.hearts ? 1 : 0.22, filter: i < hud.hearts ? "none" : "grayscale(1)" }}>❤️</span>)}
              </div>
              <div className={`flex items-center gap-1.5 px-2 py-1 text-[12px] font-bold tabular-nums ${PANEL}`} style={{ borderColor: hud.topSpeed ? "#ffd23f" : undefined, color: hud.topSpeed ? "#ffd23f" : "#ffffff" }}>
                <span>⚡</span><span className="min-w-[52px]">{hud.topSpeed ? "MAX " : ""}{hud.kmh} km/h</span>
                <span className="h-1.5 w-8 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(6, hud.speedK * 100)}%`, background: hud.topSpeed ? "#ffd23f" : "linear-gradient(90deg,#7ad8ff,#ff9a3a)" }} /></span>
              </div>
              <div className={`flex items-center gap-1.5 px-2 py-1 text-[12px] font-semibold ${PANEL}`} style={{ borderColor: hud.chDone ? "#ffd23f" : hud.chBroken ? "#ff6a7a" : undefined }}>
                <span>{hud.chIcon}</span>
                <span className="tabular-nums">{hud.chTarget >= 10000 ? `${short(Math.min(hud.chNow, hud.chTarget))}/${short(hud.chTarget)}` : `${hud.chNow}/${hud.chTarget}`}</span>
                <span className="h-1.5 w-10 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full" style={{ width: `${chPct * 100}%`, background: hud.chBroken ? "#ff6a7a" : hud.chDone ? "#ffd23f" : "#7affa0" }} /></span>
              </div>
              {hud.guard && (
                <div className={`px-2 py-1 text-[12px] font-semibold ${PANEL}`} style={{ borderColor: hud.guard.ok ? "#7affa0" : "#ff6a7a", color: hud.guard.ok ? "#9affb8" : "#ff8a9a" }}>
                  {hud.guard.boss ? "☄️" : "👾"} {hud.guard.name} · {short(hud.guard.L)}
                </div>
              )}
              {hud.power && <div className={`px-2 py-1 text-[12px] font-semibold text-[#7affff] ${PANEL}`}>{POWER_ICON[hud.power]} {hud.power === "shield" ? "Shield" : `${hud.powerT}s`}</div>}
            </div>
          </div>
          {hint && hud.phase === "play" && !tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-6 text-center" style={{ bottom: "max(30px, calc(env(safe-area-inset-bottom) + 22px))" }}>
              <div className="text-3xl" style={{ animation: "orbitSwipe 1.6s ease-in-out infinite" }}>👆</div>
              <p className="mt-1 text-[14px] font-semibold leading-relaxed text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>Drag left and right to steer<br />Green tags: swallow them · Red tags: avoid</p>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(24px, calc(env(safe-area-inset-bottom) + 16px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium leading-snug ${PANEL}`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "28%" : banner.kind === "info" ? "max(112px, 17%)" : "22%", animation: `orbitBanner ${banner.dur}s ease-out forwards` }}>
          <div className={`w-full rounded-3xl border-2 bg-[#191540]/78 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-sm ${banner.kind === "info" ? "max-w-xs px-3 py-2" : "max-w-md px-4 py-3"}`} style={{ borderColor: banner.color }}>
            <p className={`${banner.kind === "info" ? "text-[clamp(22px,6.4vw,34px)]" : "text-[clamp(34px,10vw,60px)]"} font-bold leading-[0.95]`} style={{ color: banner.color, textShadow: "0 3px 0 rgba(10,8,30,0.7)" }}>{banner.title}</p>
            {banner.sub2 && <p className={`mt-1 font-semibold ${banner.kind === "info" ? "text-[13px]" : "text-[14px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
            <p className={`mt-0.5 font-medium text-white ${banner.kind === "info" ? "text-[12px]" : "text-[14px]"}`}>{banner.sub}</p>
          </div>
        </div>
      )}
      <style>{`@keyframes orbitBanner { 0% { opacity: 0; transform: translateY(-14px) scale(0.92); } 10% { opacity: 1; transform: translateY(0) scale(1.03); } 16% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }
@keyframes orbitPop { 0% { transform: scale(1.25); } 100% { transform: scale(1); } }
@keyframes orbitSwipe { 0%, 100% { transform: translateX(-34px) rotate(-8deg); } 50% { transform: translateX(34px) rotate(8deg); } }`}</style>
    </div>
  );
}
