"use client";
// Honk Out — the app shell: a title screen over the live city (the lot plays itself behind it) with PLAY / CONTINUE,
// and the in-game HUD made for phones: the stage, the goal and its progress, hearts, moves or the clock, which lot of
// the street you are on, stage banners and the first-time tip for each kind of goal. Tap a car to send it.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { DESIGNED, LANDS } from "../lands";
import { useHonk, useHonkHydrated } from "../save";
import { HONK_SFX, HonkSession, honkSound, type Banner, type Hud } from "../session";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const PANEL = "rounded-2xl border border-white/15 bg-[#1b1d3c]/75 shadow-[0_6px_18px_rgba(10,8,30,0.28)] backdrop-blur-sm";
const FONT = "var(--font-fredoka), system-ui, sans-serif";
/** big rounded title letters with a thick outline and a drop */
const outline = (d: string) => `0 3px 0 ${d}, 0 6px 0 ${d}, 2px 0 0 ${d}, -2px 0 0 ${d}, 0 -2px 0 ${d}, 0 10px 18px rgba(0,0,0,0.35)`;

export default function HonkApp(props: { slug: string; title: string }) {
  void props;
  const ready = useHonkHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useHonk();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<HonkSession | null>(null);
  const down = useRef<{ x: number; y: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Parking the cars");
    void audio.preload(HONK_SFX.map(honkSound));
    void audio.stopMusic();
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useHonk.getState();
    const s = new HonkSession(host.current, {
      stage: st.stage, title: true,
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 8)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins, cars, riders) => {
        useHonk.getState().cleared(def.n, cars, riders, !!def.boss);
        useProfile.getState().earnCoins(coins);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onStageStart: (def) => {
        setTip(null);
        const seen = useHonk.getState().tips, key = def.goal as Goal;
        if (!seen.includes(key)) { useHonk.getState().sawTip(key); window.setTimeout(() => setTip({ icon: GOAL_INFO[key].icon, text: GOAL_INFO[key].tip }), 3400); }
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6200); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useHonk.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(honkSound("select"), { gain: 0.6 });
    useHonk.getState().started();
    s.start(useHonk.getState().stage);
    setScreen("game");
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: a tap (not a drag) sends a car
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    down.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onUp = (e: React.PointerEvent) => {
    const s = sess.current, d = down.current;
    down.current = null;
    if (!s || !d || d.id !== e.pointerId || screenRef.current !== "game") return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 24) return;
    const b = host.current!.getBoundingClientRect();
    s.tap(e.clientX - b.left, e.clientY - b.top);
  };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const land = LANDS[def.land2];
  const pct = hud ? Math.min(1, hud.progress / Math.max(1, hud.target)) : 0;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#2a2f55] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; }} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(255,255,255,0) 62%, rgba(20,16,50,0.28) 100%)" }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#0c0818]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0c0818]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(24,20,60,0.55) 0%, rgba(24,20,60,0) 34%, rgba(24,20,60,0.04) 55%, rgba(18,14,44,0.86) 100%)" }}>
          <div className="mt-12 flex flex-col items-center">
            <p className="text-[12px] font-semibold tracking-[0.3em] text-white/85" style={{ textShadow: "0 1px 2px rgba(0,0,0,0.5)" }}>MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(66px,19vw,124px)] font-bold leading-[0.86] tracking-tight" style={{ color: "#ffd23f", textShadow: outline("#c2410c") }}>
              HONK<br /><span style={{ color: "#7affc8", textShadow: outline("#0f766e") }}>OUT 3D</span>
            </h1>
            <p className="mt-4 max-w-xs text-[14px] font-medium leading-snug text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.7)" }}>Tap the cars out of the jam, fill them with passengers of their colour, keep the pickup bays moving. 20 districts, 1000 stages.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`}>
              <p className="text-[12px] font-semibold text-[#7affc8]">{stageN > DESIGNED ? "Endless remix" : `District ${def.land2 + 1} of ${LANDS.length}`}</p>
              <p className="text-[24px] font-bold leading-tight">{land.name}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{GOAL_INFO[def.goal].icon} Stage {stageN}: {def.title}</p>
            </div>
            <button type="button" onClick={play} className="flex w-full items-center justify-center gap-3 rounded-3xl bg-gradient-to-b from-[#ffe066] to-[#ffb020] px-6 py-3 text-[#5a2a00] shadow-[0_6px_0_#d97706,0_12px_24px_rgba(0,0,0,0.3)] transition active:translate-y-1 active:shadow-[0_2px_0_#d97706]">
              <Play className="size-7 fill-current" />
              <span className="text-left leading-tight">
                <span className="block text-[32px] font-bold leading-none">{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-medium opacity-80">Stage {stageN} · {stageN > DESIGNED ? "Endless city" : land.name}</span>
              </span>
            </button>
            <p className="text-[12px] font-medium text-white/75">Best stage {save.best} · {save.cars} cars sent home</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className={`px-3 py-1 text-[20px] font-bold leading-none text-[#ffd23f] ${PANEL}`}>Stage {hud.n}</div>
                <div className={`flex gap-0.5 px-2 py-1 ${PANEL}`}>{Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}</div>
              </div>
              <div className={`mx-auto min-w-0 max-w-[440px] flex-1 px-3 py-1.5 ${PANEL}`}>
                <div className="flex items-start gap-1.5 text-[13px] font-semibold leading-tight"><span className="text-sm leading-none">{hud.goalIcon}</span><span className="line-clamp-2">{hud.goalText}</span></div>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-[#7affc8] to-[#3ad0a0] transition-[width] duration-150" style={{ width: `${pct * 100}%` }} /></div>
                  <span className="text-[12px] font-bold tabular-nums text-[#7affc8]">{hud.progress}/{hud.target}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] font-medium tabular-nums">
                  {hud.lots > 0 && <span className="text-white/80">🅿️ Lot {Math.min(hud.lot, hud.lots)}/{hud.lots}</span>}
                  {hud.moves >= 0 && <span className={hud.moves <= 3 ? "text-[#ff6a7a]" : "text-white/90"}>👆 {hud.moves} moves</span>}
                  {hud.time >= 0 && <span className={hud.time <= 10 ? "text-[#ff6a7a]" : "text-white/90"}>⏱ {hud.time}s</span>}
                  {hud.combo >= 2 && <span className="text-[#ff9ad8]">🔥 x{hud.combo}</span>}
                </div>
              </div>
            </div>
          </div>
          {hud.n <= 2 && hud.phase === "play" && !tip && (
            <p className="pointer-events-none absolute inset-x-0 px-6 text-center text-[14px] font-semibold leading-relaxed text-white" style={{ bottom: "max(26px, calc(env(safe-area-inset-bottom) + 18px))", textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>Tap a car with a clear way out<br />Passengers ride cars of their colour</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(24px, calc(env(safe-area-inset-bottom) + 16px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[13px] font-medium leading-snug ${PANEL}`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "30%" : banner.kind === "info" ? "40%" : "24%", animation: `honkBanner ${banner.dur}s ease-out forwards` }}>
          <div className="w-full max-w-md rounded-3xl border-2 bg-[#1b1d3c]/80 px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.35)] backdrop-blur-sm" style={{ borderColor: banner.color }}>
            <p className={`${banner.kind === "info" ? "text-[clamp(28px,8vw,46px)]" : "text-[clamp(34px,10vw,60px)]"} font-bold leading-[0.95]`} style={{ color: banner.color, textShadow: "0 3px 0 rgba(10,8,30,0.7)" }}>{banner.title}</p>
            {banner.sub2 && <p className="mt-1 text-[14px] font-semibold" style={{ color: banner.color }}>{banner.sub2}</p>}
            <p className="mt-0.5 text-[14px] font-medium text-white">{banner.sub}</p>
          </div>
        </div>
      )}
      <style>{`@keyframes honkBanner { 0% { opacity: 0; transform: translateY(-14px) scale(0.92); } 10% { opacity: 1; transform: translateY(0) scale(1.03); } 16% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }`}</style>
    </div>
  );
}
