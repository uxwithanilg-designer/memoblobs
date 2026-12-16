"use client";
// Blockbound — the app shell, made for phones first: a title screen over a live run (Kubo hopping across the sky
// course by itself while the camera circles it) with PLAY / CONTINUE, the skin shop (try a skin on the live Kubo
// before you buy it) and your coin bank; then the HUD: the stage and what it asks, a big chip for the goal (stars,
// your race place, the lava below you, lanterns, the beacon, the waves, the Golem's switches), your hearts and coins.
// Thumb the left half to run (a floating stick), drag the right half to swing the camera; the big JUMP button jumps,
// BONK and BUILD show up on the stages that need them. Keys: WASD / arrows run, Space jumps, E / J bonks, Q / Shift
// held builds; drag the mouse to swing the camera.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { assistFor, useBlockbound, useBlockboundHydrated } from "../save";
import { BD_SFX, BdSession, bdSound, type Banner, type Hud, type Pop } from "../session";
import { SKINS, skinById, type Skin } from "../skins";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";
import { ordinal } from "../sim";

const FONT = `"Segoe UI", "SF Pro Rounded", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const DISPLAY = `"Arial Rounded MT Bold", "Segoe UI Black", "SF Pro Rounded", system-ui, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[14px] border-2 border-white/55 bg-[#16285a]/50 backdrop-blur-[3px]";
const OUT = "0 2px 0 rgba(20,24,60,0.55), 0 0 2px rgba(20,24,60,0.9)";
const GOLD = "#ffd23a";
const TIPS: Record<string, { icon: string; text: string }> = {
  move: { icon: "👆", text: "Left thumb runs, the JUMP button jumps. Drag the right side to swing the camera round." },
  crumble: { icon: "🧱", text: "Cracked blocks crumble a moment after you land — keep moving! They come back after a while." },
  spin: { icon: "🌀", text: "Spinning bars knock you away. Wait for the gap, or jump right over the bar." },
  gloom: { icon: "👻", text: "A Gloom! BONK it before it touches you — each touch costs a heart." },
  build: { icon: "🧱", text: "Hold BUILD and walk off the edge — a block appears under your feet each step." },
  wave: { icon: "💥", text: "Shockwave! Jump just as the ring reaches you." },
};
const HAT_ICON: Record<string, string> = { none: "", sprout: "🌱", cap: "🧢", crown: "👑", horns: "🔥", phones: "🎧", flower: "🌸", antenna: "📡", tophat: "🎩", halo: "✨", ears: "🐰", star: "⭐" };

export default function BlockboundApp(props: { slug: string; title: string }) {
  void props;
  const ready = useBlockboundHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useBlockbound();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [shop, setShop] = useState(false);
  const [trying, setTrying] = useState<string | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [building, setBuilding] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const sess = useRef<BdSession | null>(null);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const lookP = useRef<{ lx: number; ly: number; id: number; mouse: boolean } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Stacking the sky islands");
    void audio.preload(BD_SFX.map(bdSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useBlockbound.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useBlockbound.getState();
    const s = new BdSession(host.current, {
      stage: st.stage, title: true,
      skin: () => useBlockbound.getState().skin,
      hearts: () => useBlockbound.getState().hearts,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => setPops((l) => [...l.slice(-2), p]),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins, hearts, stars) => {
        if (sess.current?.isAuto) return;
        useBlockbound.getState().cleared(def.n, coins, hearts, def.type === "boss", stars);
        useProfile.getState().earnCoins(Math.round(coins / 4));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, coins) => { if (!sess.current?.isAuto) useBlockbound.getState().failed(def.n, coins); },
      onStageStart: (def) => {
        setTip(null); setPops([]); setBuilding(false);
        if (sess.current?.isAuto) return;
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 6000);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, key === "move" ? 900 : 200); },
      onFlash: (kind) => {
        if (kind === "win" || kind === "white") { white.current?.animate([{ opacity: 0 }, { opacity: 0.55 }, { opacity: 0 }], { duration: 700, easing: "ease-out" }); return; }
        const el = flash.current; if (!el) return;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 7000); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!pops.length) return; const t = window.setTimeout(() => setPops((l) => l.slice(1)), 1400); return () => window.clearTimeout(t); }, [pops]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);
  // the shop: the live Kubo wears the skin you're looking at
  useEffect(() => { sess.current?.setSkin(trying ?? save.skin); }, [trying, save.skin]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useBlockbound.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setPops([]); setBuilding(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(bdSound("select"), { gain: 0.6 });
    const st = useBlockbound.getState();
    st.started();
    setShop(false); setTrying(null);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(bdSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: left half runs (a floating stick), right half swings the camera
  const R = 58;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const left = e.pointerType !== "mouse" && e.clientX < window.innerWidth * 0.5;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
    if (left && !moveP.current) { moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
    else if (!lookP.current) lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId, mouse: e.pointerType === "mouse" };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    const m = moveP.current;
    if (m && m.id === e.pointerId) {
      let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
      const l = Math.hypot(dx, dy);
      if (l > R * 1.2) { const k = (l - R * 1.2) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
      const k = Math.min(1, Math.hypot(dx, dy) / R);
      const ang = Math.atan2(dy, dx);
      s.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
      setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
      return;
    }
    const L = lookP.current;
    if (L && L.id === e.pointerId) { s.look(e.clientX - L.lx, e.clientY - L.ly, L.mouse); L.lx = e.clientX; L.ly = e.clientY; }
  };
  const onUp = (e: React.PointerEvent) => {
    if (moveP.current?.id === e.pointerId) { moveP.current = null; sess.current?.stick(0, 0); setStick(null); }
    if (lookP.current?.id === e.pointerId) lookP.current = null;
  };
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d");
      sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, u && !d ? 1 : d && !u ? -1 : 0);
      const b = held.has("build"); sess.current?.build(b); setBuilding(b);
    };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : k === "Shift" || k === "q" || k === "Q" || k === "l" || k === "L" ? "build" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.code === "Space") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) sess.current?.jump(); return; }
      if (e.key === "e" || e.key === "E" || e.key === "j" || e.key === "J" || e.key === "k" || e.key === "K") { e.preventDefault(); if (!e.repeat) sess.current?.bonk(); return; }
      const k = map(e.key); if (!k) return; e.preventDefault(); held.add(k); apply();
    };
    const ku = (e: KeyboardEvent) => { if (e.key === " ") { e.preventDefault(); e.stopPropagation(); return; } const k = map(e.key); if (!k) return; held.delete(k); apply(); };
    const blur = () => { held.clear(); apply(); };
    window.addEventListener("keydown", kd, true); window.addEventListener("keyup", ku, true); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", kd, true); window.removeEventListener("keyup", ku, true); window.removeEventListener("blur", blur); };
  }, []);
  const press = (e: React.PointerEvent, k: "jump" | "bonk") => {
    e.stopPropagation(); e.preventDefault();
    const s = sess.current;
    if (k === "jump") s?.jump(); else s?.bonk();
    try { navigator.vibrate?.(8); } catch { /* ok */ }
  };
  const buildDown = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ } sess.current?.build(true); setBuilding(true); };
  const buildUp = (e: React.PointerEvent) => { e.stopPropagation(); sess.current?.build(false); setBuilding(false); };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const playing = screen === "game" && hud;
  const acc = hud ? hud.acc : W.accent;
  const hiddenHud = hud ? hud.phase === "intro" || hud.phase === "clear" : true;
  const wearing = skinById(trying ?? save.skin);

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#8cc8ff] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(10,20,60,0.32) 100%)" }} />
      {playing && hud.hearts <= 1 && hud.phase === "play" && !hud.auto && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 90px rgba(255,40,80,0.45)", animation: "bdBeat 1s ease-in-out infinite" }} />
      )}
      {playing && hud.lava >= 0 && hud.lava < 5 && hud.phase === "play" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3" style={{ background: `linear-gradient(0deg, rgba(255,90,20,${0.45 - hud.lava * 0.08}), transparent)`, animation: "bdBeat 0.7s ease-in-out infinite" }} />
      )}
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0, boxShadow: "inset 0 0 120px rgba(255,30,60,0.75)" }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#0a1030]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0a1030]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !shop && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(20,40,110,0.55) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 52%, rgba(14,24,70,0.78) 100%)" }}>
          <div className="mt-9 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/90" style={{ textShadow: OUT }}>MOMOBLOBS</p>
            <Logo />
            <p className="mt-2 rounded-full border-2 border-white/80 bg-[#2a6aff] px-4 py-0.5 text-[12px] font-black tracking-[0.3em]" style={{ boxShadow: "0 3px 0 #13348a" }}>SKY PARKOUR 3D</p>
            <p className="mt-3 max-w-xs text-[13px] font-semibold leading-snug text-white" style={{ textShadow: OUT }}>Run, jump and climb across floating block islands. Grab the stars, race rivals, outclimb the lava, bridge to the beacon and topple the Golem. 20 sky worlds, 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.accent}cc` }}>
              <p className="text-[11px] font-black tracking-[0.16em]" style={{ color: W.accent, textShadow: OUT }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `WORLD ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black leading-tight" style={{ fontFamily: DISPLAY, textShadow: OUT }}>{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] font-semibold text-white/90">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/75">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[20px] border-[3px] border-white px-6 py-3 transition active:translate-y-[3px] active:scale-[0.99]" style={{ background: "linear-gradient(180deg, #ffe066, #ffb020)", boxShadow: "0 6px 0 #b86a00, 0 10px 24px rgba(0,0,0,0.25)" }}>
              <Play className="size-8 fill-[#5a2a00] text-[#5a2a00]" />
              <span className="text-left leading-tight text-[#5a2a00]">
                <span className="block text-[32px] font-black leading-none tracking-wide" style={{ fontFamily: DISPLAY }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-bold text-[#5a2a00]/75">Stage {stageN} · {"❤".repeat(save.hearts)}{save.failStage === stageN && save.fails > 1 ? " · a little easier" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(bdSound("tap"), { gain: 0.5 }); setShop(true); }} className={`flex flex-1 items-center justify-center gap-2 px-3 py-2 text-[14px] font-black tracking-wide ${PANEL}`} style={{ textShadow: OUT }}>
                <SkinFace skin={skinById(save.skin)} size={30} /> SKINS
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="flex items-center gap-1 font-black text-[#ffe066]" style={{ textShadow: OUT }}><Coin size={13} /> {save.coins.toLocaleString("en-US")} coins</span>
                <span className="font-semibold text-white/85">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- the skin shop (a sheet; the live Kubo above wears what you tap) */}
      {screen === "title" && shop && (
        <div className="absolute inset-x-0 bottom-0 flex max-h-[62%] flex-col rounded-t-[24px] border-t-2 border-white/70 bg-[#14245a]/88 px-3 pt-3 backdrop-blur-md" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <div>
              <p className="text-[24px] font-black leading-none tracking-wide" style={{ fontFamily: DISPLAY, textShadow: OUT }}>SKINS</p>
              <p className="text-[11px] text-white/75">{wearing.name} — {wearing.blurb}</p>
            </div>
            <p className="flex items-center gap-1 text-[15px] font-black text-[#ffe066]"><Coin size={16} /> {save.coins.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-3 content-start gap-2 overflow-y-auto pb-2 sm:grid-cols-4">
            {SKINS.map((k) => {
              const own = save.owned.includes(k.id), on = save.skin === k.id, look = (trying ?? save.skin) === k.id, can = save.coins >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useBlockbound.getState().wear(k.id); setTrying(null); audio.play(bdSound("select"), { gain: 0.5 }); }
                  else if (look && useBlockbound.getState().buy(k.id, k.cost)) { setTrying(null); audio.play(bdSound("buy"), { gain: 0.6 }); }
                  else { setTrying(k.id); audio.play(bdSound("tap"), { gain: 0.4 }); }
                }} className="flex flex-col items-center gap-0.5 rounded-[14px] border-2 px-1 py-2 transition active:scale-95" style={{ borderColor: on ? GOLD : look ? "#ffffff" : "rgba(255,255,255,0.25)", background: on ? "rgba(255,210,58,0.16)" : "rgba(255,255,255,0.06)" }}>
                  <SkinFace skin={k} size={50} />
                  <span className="text-[12px] font-black">{k.name}</span>
                  <span className="text-[10px] font-bold" style={{ color: on ? GOLD : own ? "#ffffffaa" : look ? (can ? "#7aff9a" : "#ff9a9a") : can ? "#ffe066" : "#ffffff66" }}>
                    {on ? "WEARING" : own ? "TAP TO WEAR" : look && can ? "TAP TO BUY" : <span className="inline-flex items-center gap-0.5"><Coin size={10} /> {k.cost.toLocaleString("en-US")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/70">Tap a skin to try it on. Coins come from the courses — Golem fights pay the most.</p>
          <button type="button" onClick={() => { audio.play(bdSound("tap"), { gain: 0.5 }); setShop(false); setTrying(null); }} className="w-full rounded-[16px] border-2 border-white py-3 text-[18px] font-black tracking-wide text-[#5a2a00]" style={{ background: "linear-gradient(180deg, #ffe066, #ffb020)", boxShadow: "0 4px 0 #b86a00" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5 transition-opacity duration-500" style={{ paddingTop: "max(8px, env(safe-area-inset-top))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex items-stretch gap-2 pr-11">
              <TaskChip hud={hud} acc={acc} />
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1.5 ${PANEL}`} style={{ borderColor: `${acc}aa` }}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[14px] font-black" style={{ color: acc, fontFamily: DISPLAY, textShadow: OUT }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-bold text-white">{hud.typeIcon} {hud.typeName}</p>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-white">{hud.open ? "✨ The portal is open — go!" : hud.goal}</p>
                <p className="truncate text-[10px] text-white/70">{hud.world}{hud.remix ? " · REMIX" : ""}{hud.boss ? ` · ${hud.boss}` : ""}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <Hearts n={hud.hearts} />
              <div className={`flex items-center gap-2 px-2.5 py-[5px] text-[13px] font-black ${PANEL}`} style={{ textShadow: OUT }}>
                {hud.canBuild && <span style={{ color: hud.blocks > 0 ? "#f0c070" : "#ff8a8a" }}>🧱 {hud.blocks}</span>}
                <span className="flex items-center gap-1 text-[#ffe066]"><Coin size={14} /> {hud.coins}</span>
              </div>
            </div>
            {hud.core >= 0 && (
              <div className={`flex items-center gap-2 self-center px-3 py-1 ${PANEL}`}>
                <span className="text-[13px]">💎</span>
                <span className="relative inline-block h-[8px] w-[120px] overflow-hidden rounded-full bg-white/20">
                  <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300" style={{ width: `${hud.core * 100}%`, background: hud.core > 0.5 ? "#5af0ff" : hud.core > 0.25 ? "#ffd23a" : "#ff5a5a" }} />
                </span>
              </div>
            )}
          </div>
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[30%] flex flex-col items-center gap-1 px-4 text-center">
            {pops.map((p) => (
              <p key={p.id} className={`font-black tracking-wide ${p.big ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(14px,4.2vw,19px)]"}`} style={{ color: p.color, fontFamily: DISPLAY, textShadow: "0 3px 0 rgba(20,24,60,0.6), 0 0 3px rgba(20,24,60,0.95)", animation: "bdPop 1.4s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* the buttons */}
          <div className="pointer-events-none absolute bottom-0 right-0 flex items-end gap-3 px-3 transition-opacity duration-500" style={{ paddingBottom: "max(20px, calc(env(safe-area-inset-bottom) + 14px))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex flex-col items-end gap-3">
              {hud.canBuild && (
                <button type="button" aria-label="Build" onPointerDown={buildDown} onPointerUp={buildUp} onPointerCancel={buildUp} onLostPointerCapture={buildUp} onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-auto grid size-[70px] place-items-center rounded-full border-[3px] transition"
                  style={{ borderColor: building ? "#ffe066" : "rgba(255,255,255,0.8)", background: building ? "radial-gradient(circle, #ffd88a, #c8803a)" : "radial-gradient(circle, rgba(240,192,112,0.75), rgba(120,70,30,0.75))", transform: building ? "scale(0.94)" : undefined, opacity: hud.blocks > 0 ? 1 : 0.55 }}>
                  <span className="text-center leading-none"><span className="block text-[24px]">🧱</span><span className="mt-0.5 block text-[10px] font-black tracking-wider">BUILD</span></span>
                </button>
              )}
              {hud.canBonk && (
                <button type="button" aria-label="Bonk" onPointerDown={(e) => press(e, "bonk")} onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-auto grid size-[70px] place-items-center rounded-full border-[3px] border-white/80 transition active:scale-90"
                  style={{ background: "radial-gradient(circle, rgba(255,120,120,0.85), rgba(170,30,60,0.8))" }}>
                  <span className="text-center leading-none"><span className="block text-[24px]">👊</span><span className="mt-0.5 block text-[10px] font-black tracking-wider">BONK</span></span>
                </button>
              )}
            </div>
            <button type="button" aria-label="Jump" onPointerDown={(e) => press(e, "jump")} onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-auto grid size-[100px] place-items-center rounded-full border-[3px] border-white transition active:scale-90"
              style={{ background: "radial-gradient(circle at 50% 35%, #8ae0ff, #2a7aff)", boxShadow: "0 5px 0 #13348a, 0 8px 20px rgba(0,0,0,0.25)" }}>
              <span className="text-center leading-none"><span className="block text-[34px] font-black">⤒</span><span className="block text-[13px] font-black tracking-wider">JUMP</span></span>
            </button>
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-[3px] border-white/55 bg-white/[0.12]" />
              <div className="absolute size-[50px] rounded-full border-2 border-white bg-white/85" style={{ left: R - 25 + stick.dx, top: R - 25 + stick.dy, boxShadow: "0 3px 8px rgba(0,0,0,0.25)" }} />
            </div>
          )}
          {!stick && hud.phase === "play" && hud.n <= 2 && !hud.auto && (
            <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ left: "9%", bottom: "max(110px, calc(env(safe-area-inset-bottom) + 100px))", opacity: 0.8 }}>
              <div className="grid size-[96px] place-items-center rounded-full border-[3px] border-dashed border-white/70 text-[12px] font-black text-white" style={{ textShadow: OUT, animation: "bdPulse 1.6s ease-in-out infinite" }}>RUN</div>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 144px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}cc`, background: "rgba(16,30,80,0.78)" }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "22%" : banner.kind === "info" ? "max(150px, 22%)" : "19%", animation: `bdBanner ${banner.dur}s ease-out forwards` }}>
          <div className={`relative w-full overflow-hidden rounded-[18px] border-[3px] ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ background: "linear-gradient(180deg, rgba(30,60,160,0.92), rgba(16,30,90,0.88))", borderColor: banner.color, boxShadow: `0 6px 0 rgba(10,20,60,0.45), 0 0 26px ${banner.color}55` }}>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)", animation: "bdSweep 1.3s ease-out 1" }} />
            <p className={`relative font-black leading-[0.95] tracking-wide ${banner.kind === "info" ? "text-[clamp(20px,5.8vw,28px)]" : "text-[clamp(28px,8.6vw,48px)]"}`} style={{ fontFamily: DISPLAY, color: "#ffffff", textShadow: `0 3px 0 ${banner.color}, 0 5px 0 rgba(10,20,60,0.6)`, animation: banner.kind === "fail" ? "bdShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
            {banner.sub2 && <p className={`relative mt-1.5 font-black ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
            {banner.sub && <p className={`relative mt-0.5 font-semibold text-white ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
          </div>
        </div>
      )}
      <style>{`@keyframes bdBanner { 0% { opacity: 0; transform: translateY(-24px) scale(0.9); } 8% { opacity: 1; transform: translateY(3px) scale(1.04); } 14% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-16px); } }
@keyframes bdPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes bdBeat { 0%, 100% { opacity: 0.7; } 50% { opacity: 1; } }
@keyframes bdPop { 0% { opacity: 0; transform: translateY(14px) scale(0.6); } 14% { opacity: 1; transform: translateY(0) scale(1.1); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-26px); } }
@keyframes bdSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes bdShake { 0% { transform: translateX(-4px); } 50% { transform: translateX(4px); } 100% { transform: translateX(0); } }
@keyframes bdBob { 0%, 100% { transform: translateY(0) rotate(var(--r)); } 50% { transform: translateY(-5px) rotate(var(--r)); } }`}</style>
    </div>
  );
}

/** a gold coin (drawn, so it shows the same everywhere) */
function Coin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className="inline-block shrink-0">
      <circle cx={10} cy={10} r={9} fill="#ffd23a" stroke="#b8860b" strokeWidth={2} />
      <circle cx={10} cy={10} r={5.2} fill="none" stroke="#fff3a8" strokeWidth={1.6} />
    </svg>
  );
}
/** the logo: each letter a little block, bobbing out of step */
function Logo() {
  const cols = ["#ffb23a", "#5ad04a", "#5ab4ff", "#ff6aa0", "#ffd23a", "#9a5aff", "#5ae0b0", "#ff7a3a", "#5ab4ff", "#ffb23a"];
  return (
    <h1 className="mt-2 flex justify-center gap-[2px]" aria-label="Blockbound" style={{ fontFamily: DISPLAY }}>
      {"BLOCKBOUND".split("").map((ch, i) => (
        <span key={i} className="grid place-items-center rounded-[10px] border-[3px] border-white font-black text-white"
          style={{ width: "clamp(24px,8.1vw,60px)", height: "clamp(28px,9.2vw,68px)", fontSize: "clamp(17px,6.1vw,44px)", background: `linear-gradient(180deg, ${cols[i]}, ${cols[i]}cc)`, boxShadow: "0 5px 0 rgba(20,30,80,0.45), inset 0 -5px 0 rgba(0,0,0,0.14)", textShadow: "0 2px 0 rgba(0,0,0,0.25)", ["--r" as string]: `${((i * 37) % 9) - 4}deg`, animation: `bdBob ${1.6 + (i % 3) * 0.2}s ease-in-out ${i * 0.09}s infinite` } as React.CSSProperties}>
          {ch}
        </span>
      ))}
    </h1>
  );
}
/** a skin's face: the block body, its face patch and eyes, the scarf, and what's on top */
function SkinFace({ skin, size }: { skin: Skin; size: number }) {
  return (
    <span className="relative inline-block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
        <rect x={12} y={18} width={76} height={72} rx={16} fill={skin.body} stroke="rgba(0,0,0,0.25)" strokeWidth={3} />
        <rect x={24} y={30} width={52} height={38} rx={12} fill={skin.face} />
        <ellipse cx={39} cy={46} rx={5} ry={7} fill="#1a1a2a" /><ellipse cx={61} cy={46} rx={5} ry={7} fill="#1a1a2a" />
        <circle cx={40.5} cy={43.5} r={1.8} fill="#fff" /><circle cx={62.5} cy={43.5} r={1.8} fill="#fff" />
        <ellipse cx={31} cy={57} rx={4.5} ry={2.6} fill="#ff8aa8" opacity={0.7} /><ellipse cx={69} cy={57} rx={4.5} ry={2.6} fill="#ff8aa8" opacity={0.7} />
        <path d="M44 58 Q50 63 56 58" stroke="#1a1a2a" strokeWidth={3} fill="none" strokeLinecap="round" />
        <rect x={12} y={72} width={76} height={10} fill={skin.scarf} />
      </svg>
      {skin.hat !== "none" && <span className="absolute left-1/2 -translate-x-1/2" style={{ top: -size * 0.2, fontSize: size * 0.36 }}>{HAT_ICON[skin.hat]}</span>}
    </span>
  );
}
/** the big chip on the left: what this stage is about */
function TaskChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `${hud.got}/${hud.need}`, small = hud.typeName.toUpperCase(), col = "#ffffff", warn = false;
  switch (hud.type) {
    case "run": big = `${Math.round((hud.got / Math.max(1, hud.need)) * 100)}%`; small = "TO THE PORTAL"; break;
    case "stars": big = `${hud.got}/${hud.need}`; small = "⭐ STARS"; col = "#ffe14a"; break;
    case "race": big = ordinal(hud.place || 1); small = hud.places === 1 ? "NEED 1ST" : `NEED TOP ${hud.places}`; col = hud.place && hud.place <= hud.places ? "#7aff9a" : "#ffb02e"; break;
    case "tower": big = hud.lava >= 0 ? `${Math.floor(hud.lava)}m` : "↑"; small = "ABOVE LAVA"; col = hud.lava >= 0 && hud.lava < 4 ? "#ff7a3a" : "#ffe066"; warn = hud.lava >= 0 && hud.lava < 3; break;
    case "night": big = `${hud.got}/${hud.need}`; small = "🏮 LANTERNS"; col = "#ffc060"; break;
    case "bridge": big = `${Math.max(0, 3 - hud.beacon)}/3`; small = "💥 BEACON"; col = "#ff8aa8"; break;
    case "guard": big = `${Math.max(1, hud.wave)}/${hud.waves}`; small = "WAVE"; col = "#5af0ff"; break;
    case "boss": big = `${hud.got}/${hud.need}`; small = "🗿 SWITCHES"; col = "#ffe14a"; break;
  }
  if (hud.open) { col = "#7aff9a"; big = "✨"; small = "PORTAL OPEN"; }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}cc`, minWidth: 80, animation: warn ? "bdPulse 0.6s ease-in-out infinite" : undefined }}>
      <p key={big} className="text-[26px] font-black leading-none tabular-nums" style={{ color: col, fontFamily: DISPLAY, textShadow: OUT, animation: "bdPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[96px] truncate text-[9px] font-black text-white/85">{small}</p>
    </div>
  );
}
function Hearts({ n }: { n: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => { if (n !== last.current) setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }, [n]);
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[3px] px-2 py-[5px] ${PANEL}`} style={{ borderColor: n <= 1 ? "#ff4a6a" : undefined, animation: fx?.k === "lose" ? "bdShake 0.12s linear 3" : fx?.k === "gain" ? "bdPulse 0.35s ease-out 1" : undefined }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="text-[15px] leading-none" style={{ opacity: i < n ? 1 : 0.25, filter: i < n ? "drop-shadow(0 1px 0 rgba(0,0,0,0.3))" : "grayscale(1)", animation: i === n - 1 && n <= 1 ? "bdPulse 0.7s ease-in-out infinite" : undefined }}>❤️</span>
      ))}
    </div>
  );
}
