"use client";
// Honk Out — the app shell: a title screen over the live city (the lot plays itself behind it) with PLAY / CONTINUE,
// and the in-game HUD made for phones: the stage, the goal and its progress, hearts, moves or the clock, which lot of
// the street you are on, stage banners and the first-time tip for each kind of goal. Tap a car to send it.
import { useCallback, useEffect, useRef, useState } from "react";
import { Handjet, Tiny5 } from "next/font/google";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { DESIGNED, LANDS } from "../lands";
import { useHonk, useHonkHydrated } from "../save";
import { HONK_SFX, HonkSession, honkSound, type Banner, type Hud } from "../session";
import { GOAL_INFO, stageDef, type Goal } from "../stages";

const display = Handjet({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-honk-display", display: "swap" });
const ui = Tiny5({ subsets: ["latin"], weight: "400", variable: "--font-honk", display: "swap" });

const PANEL = "border-2 border-[#1a1030] bg-[#1e1640]/80";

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
    <div className={`${display.variable} ${ui.variable} absolute inset-0 overflow-hidden select-none bg-[#140c28] text-white`} style={{ fontFamily: "var(--font-honk), system-ui, sans-serif" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { down.current = null; }} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(255,255,255,0) 58%, rgba(20,10,40,0.38) 100%)" }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#0c0818]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0c0818]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(20,12,40,0.62) 0%, rgba(20,12,40,0) 32%, rgba(20,12,40,0.05) 55%, rgba(14,8,30,0.9) 100%)" }}>
          <div className="mt-12 flex flex-col items-center">
            <p className="text-[11px] tracking-[0.35em] text-[#7affc8]">MOMOBLOBS</p>
            <h1 className="mt-1 text-[clamp(70px,21vw,132px)] font-extrabold leading-[0.78]" style={{ fontFamily: "var(--font-honk-display)", color: "#ffd23f", textShadow: "0 4px 0 #e0501a, 0 8px 0 #3a0a1a, 0 0 30px rgba(255,210,63,0.35)" }}>
              HONK<br /><span style={{ color: "#7affc8", textShadow: "0 4px 0 #1a9a7a, 0 8px 0 #0a2a2a, 0 0 30px rgba(122,255,200,0.35)" }}>OUT 3D</span>
            </h1>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Tap the cars out of the jam, fill them with passengers of their colour, keep the pickup bays moving. 20 districts, 1000 stages.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className={`w-full px-3 py-2 text-left shadow-[0_4px_0_#0c0818] ${PANEL}`}>
              <p className="text-[12px] text-[#7affc8]">{stageN > DESIGNED ? "Endless remix" : `District ${def.land2 + 1} of ${LANDS.length}`}</p>
              <p className="text-[26px] font-extrabold leading-none" style={{ fontFamily: "var(--font-honk-display)" }}>{land.name.toUpperCase()}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{GOAL_INFO[def.goal].icon} Stage {stageN}: {def.title}</p>
            </div>
            <button type="button" onClick={play} className="flex w-full items-center justify-center gap-3 border-2 border-[#3a0a1a] bg-[#ffd23f] px-6 py-3 text-[#3a0a1a] shadow-[0_6px_0_#e0501a] transition active:translate-y-1 active:shadow-[0_2px_0_#e0501a]">
              <Play className="size-7 fill-current" />
              <span className="text-left leading-tight">
                <span className="block text-[34px] font-extrabold leading-none" style={{ fontFamily: "var(--font-honk-display)" }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] opacity-80">Stage {stageN} · {stageN > DESIGNED ? "Endless city" : land.name}</span>
              </span>
            </button>
            <p className="text-[12px] text-white/65">Best stage {save.best} · {save.cars} cars sent home</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className={`px-2 py-0.5 text-[24px] font-extrabold leading-none text-[#ffd23f] ${PANEL}`} style={{ fontFamily: "var(--font-honk-display)" }}>STAGE {hud.n}</div>
                <div className={`flex gap-0.5 px-1.5 py-0.5 ${PANEL}`}>{Array.from({ length: hud.maxHearts }, (_, i) => <span key={i} className={`text-sm leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}</div>
              </div>
              <div className={`mx-auto min-w-0 max-w-[440px] flex-1 px-2 py-1 ${PANEL}`}>
                <div className="flex items-start gap-1.5 text-[12px] leading-tight"><span className="text-sm leading-none">{hud.goalIcon}</span><span className="line-clamp-2">{hud.goalText}</span></div>
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-2.5 flex-1 border border-[#0c0818] bg-[#3a2a6a]"><div className="h-full bg-[#7affc8] transition-[width] duration-150" style={{ width: `${pct * 100}%`, boxShadow: "inset 0 -2px 0 #1a9a7a" }} /></div>
                  <span className="text-[12px] tabular-nums text-[#7affc8]">{hud.progress}/{hud.target}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] tabular-nums">
                  {hud.lots > 0 && <span className="text-white/80">🅿️ Lot {Math.min(hud.lot, hud.lots)}/{hud.lots}</span>}
                  {hud.moves >= 0 && <span className={hud.moves <= 3 ? "text-[#ff6a7a]" : "text-white/90"}>👆 {hud.moves} moves</span>}
                  {hud.time >= 0 && <span className={hud.time <= 10 ? "text-[#ff6a7a]" : "text-white/90"}>⏱ {hud.time}s</span>}
                  {hud.combo >= 2 && <span className="text-[#ff9ad8]">🔥 x{hud.combo}</span>}
                </div>
              </div>
            </div>
          </div>
          {hud.n <= 2 && hud.phase === "play" && !tip && (
            <p className="pointer-events-none absolute inset-x-0 px-6 text-center text-[13px] leading-relaxed text-white/95" style={{ bottom: "max(26px, calc(env(safe-area-inset-bottom) + 18px))", textShadow: "0 1px 0 #000, 0 0 6px #000" }}>Tap a car with a clear way out<br />Passengers ride cars of their colour</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(24px, calc(env(safe-area-inset-bottom) + 16px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3 py-2 text-[12px] leading-snug shadow-[0_4px_0_#0c0818] ${PANEL} bg-[#1e1640]/92`}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "30%" : banner.kind === "info" ? "40%" : "24%", animation: `honkBanner ${banner.dur}s ease-out forwards` }}>
          <div className="w-full max-w-xl border-y-2 bg-[#0c0818]/72 px-3 py-2.5" style={{ borderColor: banner.color }}>
            <p className={`${banner.kind === "info" ? "text-[clamp(30px,9vw,54px)]" : "text-[clamp(38px,11vw,72px)]"} font-extrabold leading-[0.9]`} style={{ fontFamily: "var(--font-honk-display)", color: banner.color, textShadow: "0 3px 0 #0c0818" }}>{banner.title}</p>
            {banner.sub2 && <p className="mt-1 text-[14px]" style={{ color: banner.color }}>{banner.sub2}</p>}
            <p className="mt-0.5 text-[14px] text-white">{banner.sub}</p>
          </div>
        </div>
      )}
      <style>{`@keyframes honkBanner { 0% { opacity: 0; transform: translateY(-14px) scale(0.92); } 10% { opacity: 1; transform: translateY(0) scale(1.03); } 16% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }`}</style>
    </div>
  );
}
