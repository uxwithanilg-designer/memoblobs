"use client";
// Ribbon Rush: the screens around the track — the home over a live stunt track (cars race the ribbon behind the stage
// card: the stage, its world, its heats and boss, where you left off), the HUD (health, hearts, power-up rings, the
// heat card with the clock and the next medal or your place, checkpoint pips and the track bar, the boss bar, coins,
// combo, stunt points, the speedometer with its nitro ring), the 3-2-1-GO lights, the thumb controls (left / right
// steering pads on the left; NITRO, BRAKE, BOMB with a swap chip, FIRE when auto-fire is off and GAS when auto-gas is
// off on the right), the banners that say "Stage … started!" and every heat with no pages in between, the Garage, the
// Workshop (guns, bombs, upgrades), the twelve worlds, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Crosshair, Gauge, Clover, Target, Coins, Rocket, Repeat, Sparkles, Hand, Timer,
  Flame, Droplets, Snowflake, Star, Map as MapIcon, Flag, Trophy, Ghost, Hourglass, Car as CarIcon, ChevronLeft, ChevronRight, Radar, Orbit, Waves, Atom, Medal as MedalIcon, Skull, Activity, Wind, Mountain,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, MEDAL_NAME, ordinal, type GameEvent, type Hud } from "../game";
import { stagePlan, stageLabel, stageMinutes, HEAT_INFO, DESIGNED_STAGES, type StagePlan } from "../stages";
import { THEMES, lightFor, MOOD_NAME } from "../themes";
import { BOMBS, CARS, GUNS, MAX_UP, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, carOf, type Car, type GunId, type PowerId, type UpgradeId, type BombId } from "../gear";
import { useRibbon, useRibbonHydrated, MAX_LIVES, START_LIVES, type Medal } from "../save";
import { RIBBON_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { RIBBON_CSS } from "./styles";

type Sheet = "" | "garage" | "workshop" | "worlds" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number; flag?: boolean; medal?: Medal }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const MEDAL_COLOR = ["#8a94c8", "#e09a5a", "#d8e4f0", "#ffd23a", "#2af0ff"];
const fmt = (t: number) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`; };

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#D8961A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8 13.6 10.2 17.2 10.6 14.5 13 15.2 16.6 12 14.8 8.8 16.6 9.5 13 6.8 10.6 10.4 10.2Z" fill="#FFF3B0" stroke="#A86A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4D6D" : "rgba(122,140,255,.2)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
function MedalBadge({ m, size = 26 }: { m: Medal; size?: number }) {
  const c = MEDAL_COLOR[m];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M9 2h5l2 8-5 1zM23 2h-5l-2 8 5 1z" fill={m === 4 ? "#ff4d6d" : "#2a7bff"} />
      <circle cx="16" cy="19" r="10.5" fill={c} stroke="#0a0b24" strokeWidth="2" />
      <circle cx="16" cy="19" r="6.8" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.4" />
      {m === 4 ? <path d="M16 13.5 17.6 17.4 21.6 17.6 18.5 20.2 19.6 24.2 16 22 12.4 24.2 13.5 20.2 10.4 17.6 14.4 17.4Z" fill="#fff" /> : <text x="16" y="23" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0a0b24">{m || "–"}</text>}
    </svg>
  );
}
/** a side view of a car in its paint: each body style has its own outline */
function CarArt({ c, w = 100 }: { c: Car; w?: number }) {
  const s = c.style, wheel = s === "buggy" ? 9 : s === "formula" ? 7.5 : 7, hover = s === "hover";
  const body: Record<string, string> = {
    formula: "M6 40 L20 36 L44 34 L52 26 L62 26 L68 34 L100 35 L114 37 L114 42 L6 43Z",
    wedge: "M6 41 L10 35 L40 31 L58 23 L80 24 L104 31 L114 34 L114 42 L6 43Z",
    rally: "M8 42 L8 33 L22 30 L38 20 L78 20 L92 30 L112 32 L112 42Z",
    buggy: "M10 38 L26 30 L44 28 L54 18 L78 18 L86 28 L108 30 L110 38Z",
    fins: "M6 41 L14 35 L42 31 L56 22 L76 22 L98 30 L114 33 L114 42 L6 43Z",
    muscle: "M6 42 L6 33 L30 30 L44 21 L76 21 L88 30 L114 31 L114 42Z",
    hover: "M8 38 L22 31 L44 28 L56 20 L78 20 L96 28 L112 31 L114 37 L104 40 L16 40Z",
    proto: "M6 41 L12 35 L40 30 L54 21 L74 20 L96 28 L114 32 L114 42 L6 43Z",
  };
  return (
    <svg width={w} height={w * 0.5} viewBox="0 0 120 60" aria-hidden="true">
      <ellipse cx="60" cy="53" rx="52" ry="3.5" fill={hover ? "rgba(255,58,176,.5)" : "rgba(0,0,0,.45)"} />
      {s === "formula" && <><rect x="98" y="24" width="16" height="4" rx="1" fill={c.trim} /><rect x="104" y="27" width="3" height="9" fill="#16181e" /><rect x="2" y="38" width="14" height="3" rx="1" fill={c.trim} /></>}
      {s === "wedge" && <><rect x="96" y="19" width="20" height="4" rx="1.5" fill="#16181e" /><rect x="102" y="22" width="3" height="9" fill="#16181e" /></>}
      {s === "fins" && <><path d="M88 30 L100 12 L104 12 L98 30Z" fill={c.trim} /><path d="M80 30 L92 14 L95 14 L90 30Z" fill={c.trim} opacity=".7" /></>}
      {s === "proto" && <><path d="M64 21 L104 16 L108 30 L70 28Z" fill={c.body} stroke={c.trim} strokeWidth="1.2" /><rect x="100" y="14" width="16" height="4" rx="1" fill={c.trim} /></>}
      {s === "rally" && <><rect x="44" y="15" width="30" height="4" rx="2" fill="#16181e" />{[48, 55, 62, 69].map((x) => <circle key={x} cx={x} cy="17" r="1.6" fill="#fff6c8" />)}</>}
      {s === "buggy" && <path d="M40 30 L50 10 L84 10 L92 28" stroke="#d8dde6" strokeWidth="2.6" fill="none" />}
      <path d={body[s]} fill={c.body} stroke="rgba(0,0,0,.35)" strokeWidth="1" />
      <path d={s === "formula" ? "M50 30 L56 27 L62 27 L64 31Z" : s === "buggy" ? "M56 20 L76 20 L82 28 L52 28Z" : "M48 30 L58 23 L76 23 L88 30Z"} fill="#bfe4ff" opacity=".9" />
      <rect x="10" y="37" width="100" height="2.6" rx="1" fill={c.trim} />
      {s === "muscle" && <rect x="108" y="34" width="8" height="8" rx="1" fill="#5a6070" />}
      {hover ? <><rect x="16" y="42" width="30" height="5" rx="2.5" fill={c.trim} /><rect x="74" y="42" width="30" height="5" rx="2.5" fill={c.trim} /></> : <>
        <circle cx="28" cy="44" r={wheel} fill="#15171c" /><circle cx="28" cy="44" r={wheel * 0.45} fill={c.trim} />
        <circle cx="92" cy="44" r={wheel} fill="#15171c" /><circle cx="92" cy="44" r={wheel * 0.45} fill={c.trim} /></>}
      <rect x="110" y="35" width="4" height="3" rx="1" fill="#fff6dc" /><rect x="5" y="36" width="3" height="3" rx="1" fill="#ff2a3a" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  slowmo: <Hourglass className="size-4" stroke={POWER_COLOR.slowmo} strokeWidth={2.6} />, ghost: <Ghost className="size-4" stroke={POWER_COLOR.ghost} strokeWidth={2.6} />,
  double: <Coins className="size-4" stroke={POWER_COLOR.double} strokeWidth={2.6} />, overdrive: <Crosshair className="size-4" stroke={POWER_COLOR.overdrive} strokeWidth={2.6} />,
};
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const c = { width: size, height: size, stroke: bombOf(id).color, strokeWidth: 2.4 };
  switch (id) {
    case "spike": return <Star {...c} />;
    case "oil": return <Droplets {...c} />;
    case "emp": return <Radar {...c} />;
    case "cluster": return <Sparkles {...c} />;
    case "shock": return <Orbit {...c} />;
    case "strike": return <Rocket {...c} />;
    default: return <Bomb {...c} />;
  }
}
function GunIcon({ id, color, size = 30 }: { id: GunId; color: string; size?: number }) {
  const c = { width: size, height: size, stroke: color, strokeWidth: 2.4 };
  switch (id) {
    case "twin": return <Activity {...c} />;
    case "scatter": return <Wind {...c} />;
    case "rail": return <Zap {...c} />;
    case "homing": return <Rocket {...c} />;
    case "arc": return <Waves {...c} />;
    case "frost": return <Snowflake {...c} />;
    case "plasma": return <Atom {...c} />;
    default: return <Crosshair {...c} />;
  }
}

export default function RibbonApp({ slug }: { slug: string; title: string }) {
  const ready = useRibbonHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useRibbon();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [warp, setWarp] = useState(0);
  const [count, setCount] = useState(-1);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 18000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners wait for each other so "Stage cleared!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2300, flag = false, medal?: Medal) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, flag, medal }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#e8ecff") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Unrolling the ribbon track"); void audio.preload(UI_SOUNDS); void audio.preload(RIBBON_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${e.label}` : e.fresh ? `${e.label} started!` : `${e.label}`, `${e.cup} · ${e.world} · ${e.heats} heats · ~${e.minutes} min${e.remix ? " · Remix" : ""}`, "#FFD23A", 3000, true);
        break;
      }
      case "heat": say(`Heat ${e.no}/${e.of}: ${e.title}`, e.retry > 0 ? `Try again · ${e.hint}` : `${e.track} · ${e.mood} · ${e.hint}`, e.color, 2800); break;
      case "count": setCount(e.n); if (e.n === 0) window.setTimeout(() => setCount((c) => (c === 0 ? -1 : c)), 850); break;
      case "cp": if (e.split !== null) toastIt(`Checkpoint ${e.no}/${e.of} · ${e.split <= 0 ? "-" : "+"}${Math.abs(e.split).toFixed(2)}s`, e.split <= 0 ? "#7CFF4F" : "#FF8A9A"); break;
      case "heatDone": {
        const m = e.medal, pos = e.kind === "race" || e.kind === "elim" ? ` · ${ordinal(e.pos)} place` : "";
        say(m > 0 ? `${MEDAL_NAME[m]} medal!` : "Heat clear!", `${fmt(e.time)}${pos} · +${e.coins.toLocaleString()} coins${e.record ? " · New record!" : ""} · next heat rolling`, MEDAL_COLOR[m] ?? "#7CFF4F", 2500, false, m);
        break;
      }
      case "heatFail": say("Not this time!", e.text, "#FF5A6A", 2400); break;
      case "stageDone": {
        say(`${e.label} cleared!`, `+${e.coins.toLocaleString()} coins · the next stage starts by itself`, "#FFD23A", 3200, true);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("ribbon_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "warp": setWarp((w) => w + 1); break;
      case "boss": say(`${e.name}!`, "Your gun fires by itself · drop bombs · dodge the red rings", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} destroyed!`, "The finish line is open", "#FFD23A", 2800); break;
      case "stunt": toastIt(`${e.text} +${e.pts.toLocaleString()}`, "#FF7AD8"); break;
      case "takedown": if (e.combo > 0 && e.combo % 6 === 0) toastIt(`Combo ×${e.combo}!`, "#FFD23A"); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "heart": setHurt((h) => h + 1); if (e.lives > 0) say("Wrecked!", `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left`, "#FF5A6A", 1700); break;
      case "toast": toastIt(e.text, e.color); break;
      case "warn": toastIt(e.text, "#FF9AA8"); break;
      case "fall": setHurt((h) => h + 1); toastIt("Off the track! Back on the ribbon", "#7AD8FF"); break;
      case "elim": toastIt(e.you ? "You were eliminated!" : `${e.who} is out!`, e.you ? "#FF5A6A" : "#B06AFF"); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s0 = useRibbon.getState();
    if (touchDevice && !s0.tutorial && !s0.autoGas) s0.setAutoGas(true);
    const s = useRibbon.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, heat: s.heat, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire, autoGas: s.autoGas,
      car: s.car, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, records: s.records,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useRibbon.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useRibbon.getState().setLives(n),
      onCheckpoint: (stage, heat) => useRibbon.getState().checkpoint(stage, heat),
      onHeat: (key, time, medal, idx) => { const st = useRibbon.getState(); const rec = st.finishHeat(key, time, medal, idx); g.opts.records = useRibbon.getState().records; return rec; },
      onTotals: (km, b, sec, st) => useRibbon.getState().addTotals(km, b, sec, st),
    });
    gameRef.current = g;
    g.load(s.stage, s.heat, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useRibbon.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.music.pause(); } else { g.start(); g.music.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useRibbon.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ car: s.car, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire, autoGas: s.autoGas });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear(); setCount(-1);
    const s = useRibbon.getState(); resumed.current = s.heat > 0; g.stage = s.stage; g.heatI = s.heat; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useRibbon.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useRibbon.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); setCount(-1); if (g) { const s = useRibbon.getState(); g.lives = Math.max(1, s.lives); g.load(s.stage, s.heat, "attract"); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this heat", onSelect: () => gameRef.current?.restartHeat() },
      { id: "respawn", label: "Back on the track", onSelect: () => gameRef.current?.respawnNow() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "garage", label: "Garage and workshop", onSelect: () => { home(); setSheet("garage"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useRibbon.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#2AF0FF"); }, [refreshGear, toastIt]);
  const toggleGas = useCallback(() => { const s = useRibbon.getState(); s.setAutoGas(!s.autoGas); refreshGear(); sfx("tap"); toastIt(!s.autoGas ? "Auto-gas on: you steer, the car drives" : "Auto-gas off: hold GAS", "#2AF0FF"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode === "intro" || hud.mode === "finish" || hud.cine);
  const car = carOf(save.car);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;
  const racing = hud ? hud.kind === "race" || hud.kind === "elim" : false;
  const kmh = hud ? hud.speed : 0;
  const arc = clamp(kmh / 340, 0, 1);

  return (
    <div className="rr-root" data-slug={slug}>
      <style>{RIBBON_CSS}</style>
      <div ref={host} className="rr-stage" />

      {screen === "home" && (
        <div className="rr-ui">
          <div className="rr-home">
            <div className="rr-col">
              <div className="rr-logo" aria-label="Ribbon Rush">
                <span className="a">Ribbon</span><span className="b">Rush</span>
                <svg className="ribbon" viewBox="0 0 440 26" aria-hidden="true"><path d="M4 18 C70 2 120 26 180 12 S300 2 330 14 C350 22 372 4 360 2 C346 0 344 22 380 18 S430 8 436 10" fill="none" stroke="#2af0ff" strokeWidth="5" strokeLinecap="round" /><path d="M4 18 C70 2 120 26 180 12 S300 2 330 14 C350 22 372 4 360 2 C346 0 344 22 380 18 S430 8 436 10" fill="none" stroke="#ff4d6d" strokeWidth="2" strokeLinecap="round" opacity=".9" /></svg>
              </div>
              <p className="rr-tag">Stunt track racer 3D · Loops, jumps and wall rides in the sky</p>
            </div>
            <div className="rr-col">
              <StageCard plan={plan} heat={save.heat} medals={save.heatMedals} />
              <div className="rr-w flex items-center justify-between gap-2 px-1">
                <span className="rr-pill rr-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="rr-pill rr-glass max-w-[46%] truncate"><CarIcon className="size-4 shrink-0" stroke="#2AF0FF" /><span className="truncate">{car.name}</span></span>
                <span className="rr-pill rr-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="rr-btn rr-cta rr-w py-4" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="rr-display rr-slant text-[26px]">{save.heat > 0 ? "Resume the stage" : save.stage === 1 ? "Start racing" : "Next stage"}</span>
              </button>
              <div className="rr-w grid grid-cols-4 gap-2">
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("garage"); }}><CarIcon className="size-5" stroke="#2AF0FF" />Garage</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("workshop"); }}><Crosshair className="size-5" stroke="#FF4D6D" />Workshop</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" stroke="#7CFF4F" />Worlds</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#FFD23A" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`rr-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="rr-flash rr-keep" />}
          {hud.nitroOn && <div className="rr-nitrofx" />}
          <div className="rr-tl">
            <div className="rr-stat rr-glass edge">
              <div className="rr-row"><Shield className="size-4 shrink-0" stroke="#7CFF4F" strokeWidth={2.6} /><div className="rr-hb"><i className={lowHp ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="rr-hearts">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="rr-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="rr-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(122,140,255,.2)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rr-tc">
            <div className="rr-obj rr-glass edge">
              <p className="t"><b>{hud.label}</b> · Heat {hud.heat}/{hud.heats} · <span style={{ color: hud.color }}>{hud.title}</span></p>
              <div className="l">
                <span className="rr-time">{fmt(hud.time)}</span>
                {racing ? <span className="rr-pos">{ordinal(hud.pos)}<small>/{hud.field}</small></span>
                  : hud.boss ? <span className="rr-target"><Skull className="size-4" stroke="#FF4A5A" />Beat the boss</span>
                    : hud.medalNext ? <span className="rr-target"><MedalBadge m={hud.medalNext.medal} size={22} />{fmt(hud.medalNext.t)}</span>
                      : hud.kind === "stunt" ? <span className="rr-target"><Sparkles className="size-4" stroke="#FF7AD8" />{hud.stunt.toLocaleString()} pts</span>
                        : <span className="rr-target"><Flag className="size-4" stroke="#7CFF4F" />To the line</span>}
              </div>
              {hud.cps > 0 && <div className="rr-cps">{Array.from({ length: hud.cps }, (_, i) => <i key={i} className={i < hud.cp ? "on" : i === hud.cp ? "next" : ""} />)}</div>}
              <div className="rr-track"><i style={{ width: `${hud.progress * 100}%` }} /><b style={{ left: `${hud.progress * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="rr-boss rr-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span className="truncate">{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            <div className="rr-chipline">
              {hud.danger ? <span className="rr-hint hot">Incoming! Change lanes</span> : hud.air ? <span className="rr-hint"><Wind className="size-3.5" />Airborne · steer to spin</span> : null}
            </div>
          </div>
          <div className="rr-tr">
            <span className="rr-pill rr-glass"><CoinIcon />{coins.toLocaleString()}</span>
            {hud.combo >= 3 && <span key={hud.combo} className="rr-combo">×{hud.combo}</span>}
          </div>
          <div className="rr-chips">
            <button type="button" className={`rr-chip ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO FIRE {save.autoFire ? "ON" : "OFF"}</button>
            <button type="button" className={`rr-chip ${save.autoGas ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleGas(); }}>AUTO GAS {save.autoGas ? "ON" : "OFF"}</button>
          </div>
          <div className="rr-speedo">
            <svg viewBox="0 0 150 96" aria-hidden="true">
              <path d="M18 86 A60 60 0 1 1 132 86" fill="none" stroke="rgba(10,11,36,.78)" strokeWidth="14" strokeLinecap="round" />
              <path d="M18 86 A60 60 0 1 1 132 86" fill="none" stroke="rgba(122,140,255,.22)" strokeWidth="8" strokeLinecap="round" />
              <path d="M18 86 A60 60 0 1 1 132 86" fill="none" stroke="url(#rr-spd)" strokeWidth="8" strokeLinecap="round" pathLength={100} strokeDasharray={`${arc * 100} 200`} />
              <path d="M30 84 A48 48 0 1 1 120 84" fill="none" stroke="rgba(42,123,255,.25)" strokeWidth="4" strokeLinecap="round" />
              <path d="M30 84 A48 48 0 1 1 120 84" fill="none" stroke={hud.nitroOn ? "#8ad8ff" : "#2a7bff"} strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${hud.nitro * 100} 200`} />
              <defs><linearGradient id="rr-spd" x1="0" x2="1"><stop offset="0" stopColor="#2af0ff" /><stop offset=".6" stopColor="#ffd23a" /><stop offset="1" stopColor="#ff4d6d" /></linearGradient></defs>
            </svg>
            <div className="n"><b>{kmh}</b><small>KM/H</small></div>
          </div>
          {touchDevice && <SteerPads game={gameRef} />}
          <div className="rr-pad">
            <button type="button" aria-label="Swap bomb" className="rr-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
            <ActBtn cls="rr-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => gameRef.current?.act.dropBomb()}><BombIcon id={hud.bomb} size={30} /></ActBtn>
            {!save.autoFire && <ActBtn cls="rr-fire" label="FIRE" c1="#ff3a5a" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-8" strokeWidth={2.4} /></ActBtn>}
            {!save.autoGas && <ActBtn cls="rr-gas" label="GAS" c1="#22c46a" onDown={() => { if (gameRef.current) gameRef.current.gasHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.gasHeld = false; }}><Gauge className="size-8" strokeWidth={2.6} /></ActBtn>}
            <ActBtn cls="rr-brake" label="BRAKE" c1="#e8453a" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.6} /></ActBtn>
            <ActBtn cls={`rr-nitro ${hud.nitroOn ? "burn" : ""}`} label="NITRO" c1="#2a7bff" off={hud.nitro < 0.03} charge={hud.nitro} onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Flame className="size-9" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="rr-keys rr-glass">Arrows / WASD drive · Shift nitro · Q bomb · X swap · Space fire · R back on track · Esc pause</div>}
        </div>
      )}

      {screen === "play" && count >= 0 && (
        <div className="rr-count rr-keep">
          <div className="rr-lights">{[3, 2, 1].map((n) => <i key={n} className={count === 0 ? "g" : count <= n ? "r" : ""} />)}</div>
          <motion.b key={count} className={count === 0 ? "go" : ""} initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 24 }}>{count === 0 ? "GO!" : count}</motion.b>
        </div>
      )}
      {warp > 0 && <div key={warp} className="rr-warp" />}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="rr-banner" initial={{ opacity: 0, x: -60, scale: 0.8 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 60, scale: 0.92 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            {banner.flag ? <div className="rr-flag"><p className="rr-big">{banner.big}</p></div> : <p className="rr-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>}
            {banner.medal !== undefined && banner.medal > 0 && <div className="rr-medal"><MedalBadge m={banner.medal} size={34} /><b style={{ color: MEDAL_COLOR[banner.medal] }}>{MEDAL_NAME[banner.medal]}</b></div>}
            {banner.sub && <p className="rr-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="rr-toast rr-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="rr-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="rr-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="rr-display rr-slant text-[28px]">{sheet === "garage" ? "Garage" : sheet === "workshop" ? "Workshop" : sheet === "worlds" ? "The twelve worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="rr-btn rr-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="rr-scroll">
                {sheet === "garage" && <Garage onChange={refreshGear} />}
                {sheet === "workshop" && <Workshop onChange={refreshGear} />}
                {sheet === "worlds" && <Worlds stage={save.stage} />}
                {sheet === "help" && <Help onPlay={play} onControls={() => { setSheet(""); setTut("help"); }} />}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>{tut && <Tutorial key="tut" touch={touchDevice} first={tut === "first"} onDone={tutDone} />}</AnimatePresence>
    </div>
  );
}

/** keep the thumb's moves on this control; some browsers refuse a pointer that has already lifted, which must never block the control */
function capture(e: React.PointerEvent<HTMLElement>) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is gone: nothing to keep */ } }

/** a round thumb button; BOMB and NITRO show their charge rings */
function ActBtn({ cls, label, c1, off, cnt, charge = -1, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; charge?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`rr-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {charge >= 0 && <svg className="chg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${Math.min(1, charge) * 116} 200`} /></svg>}
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}
/** left and right steering pads: either thumb can hold one; holding both cancels out; sliding across swaps sides */
function SteerPads({ game }: { game: React.RefObject<Game | null> }) {
  const [l, setL] = useState(false), [r, setR] = useState(false);
  const held = useRef({ l: new Set<number>(), r: new Set<number>() });
  const push = () => { const h = held.current, x = (h.r.size > 0 ? 1 : 0) - (h.l.size > 0 ? 1 : 0); setL(h.l.size > 0); setR(h.r.size > 0); game.current?.setSteer(x); };
  const sideOf = (e: React.PointerEvent<HTMLButtonElement>) => (e.currentTarget.dataset.side === "l" ? "l" : "r");
  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => { e.stopPropagation(); capture(e); held.current[sideOf(e)].add(e.pointerId); push(); };
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    // a thumb that slides onto the other pad steers that way
    const side = sideOf(e), other = side === "l" ? "r" : "l", rect = e.currentTarget.getBoundingClientRect(), h = held.current;
    const over = side === "l" ? e.clientX > rect.right + 6 : e.clientX < rect.left - 6;
    if (over && h[side].has(e.pointerId)) { h[side].delete(e.pointerId); h[other].add(e.pointerId); push(); }
    else if (!over && h[other].has(e.pointerId) && e.clientX >= rect.left && e.clientX <= rect.right) { h[other].delete(e.pointerId); h[side].add(e.pointerId); push(); }
  };
  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => { held.current.l.delete(e.pointerId); held.current.r.delete(e.pointerId); push(); };
  useEffect(() => () => { game.current?.setSteer(0); }, [game]);
  return (
    <div className="rr-steer">
      <button type="button" aria-label="Steer left" data-side="l" className={`rr-sp ${l ? "on" : ""}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}><ChevronLeft className="size-12" strokeWidth={3} /><small>LEFT</small></button>
      <button type="button" aria-label="Steer right" data-side="r" className={`rr-sp ${r ? "on" : ""}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}><ChevronRight className="size-12" strokeWidth={3} /><small>RIGHT</small></button>
    </div>
  );
}

function StageCard({ plan, heat, medals }: { plan: StagePlan; heat: number; medals: Medal[] }) {
  return (
    <div className="rr-card rr-glass edge rr-w">
      <div className="flex items-center justify-between gap-2">
        <span className="rr-kicker truncate"><Mountain className="size-3.5" />{plan.theme.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-bold text-[#d8e4ff]">{stageLabel(plan.n)} · ~{stageMinutes(plan)} min</span>
      </div>
      <p className="rr-display rr-slant mt-1.5 max-w-full truncate text-[25px] leading-tight">{plan.cup}</p>
      <p className="truncate text-xs font-bold text-[#a8b4ff]">{plan.heats.length} heats · {plan.theme.crew} · Boss: {plan.bossName}</p>
      <div className="rr-heats">{plan.heats.map((h, i) => <span key={i} className={`rr-heatchip ${i < heat ? "done" : i === heat ? "now" : ""} ${h.kind === "boss" ? "boss" : ""}`}><span className="inline-flex items-center gap-1">{i < heat ? (medals[i] ? <MedalBadge m={medals[i]} size={14} /> : <Check className="size-3" />) : null}{HEAT_INFO[h.kind].title}</span></span>)}</div>
      {heat > 0 && <p className="mt-2 text-xs font-bold text-[#ffb04a]">Resume: heat {heat + 1} · {plan.heats[heat]?.name} · {MOOD_NAME[plan.heats[heat]?.mood ?? "day"]}</p>}
      <div className="rr-prog"><i style={{ width: `${(heat / plan.heats.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="rr-mtr">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Garage({ onChange }: { onChange: () => void }) {
  const s = useRibbon();
  return (
    <div>
      {CARS.map((c) => {
        const owned = s.cars.includes(c.id), on = s.car === c.id;
        return (
          <div key={c.id} className={`rr-item ${on ? "sel" : ""}`}>
            <div className="rr-ic wide"><CarArt c={c} w={100} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{c.name}</p><p className="text-xs text-[#a8b4ff]">{c.blurb}</p>
              <div className="flex flex-wrap gap-x-3"><Meter label="Speed" v={(c.top - 54) / 20} /><Meter label="Pickup" v={(c.accel - 13) / 8} /><Meter label="Grip" v={(c.grip - 19) / 8} /><Meter label="Armour" v={c.armor / 2.4} /><Meter label="Air" v={c.air / 1.6} /></div>
            </div>
            {owned ? <button type="button" disabled={on} className="rr-btn rr-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useCar(c.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Drive"}</button>
              : <button type="button" disabled={s.coins < c.price} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyCar(c.id)) { sfx("buy"); onChange(); } }}>{s.coins < c.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{c.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#d8e4ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)}</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  engine: <Gauge className="size-7" stroke="#FF4D6D" />, nitro: <Flame className="size-7" stroke="#2A7BFF" />, grip: <Hand className="size-7" stroke="#7CFF4F" />, armor: <Shield className="size-7" stroke="#7AD8FF" />,
  power: <Target className="size-7" stroke="#FFB02A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, recharge: <Bomb className="size-7" stroke="#FF8A3A" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Workshop({ onChange }: { onChange: () => void }) {
  const s = useRibbon();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`rr-item ${on ? "sel" : ""}`}>
      <div className="rr-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-bold">{name}</p>{line && <p className="text-xs text-[#a8b4ff]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="rr-btn rr-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="rr-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`rr-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t === "guns" ? "Roof guns" : t === "bombs" ? "Bombs" : "Upgrades"}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon id={g.id} color={g.color} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="rr-stats"><span>Power {g.dmg}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Splash</span> : null}{g.home ? <span>Homing</span> : null}{g.chain ? <span>Chains</span> : null}{g.slow ? <span>Freezes</span> : null}{g.beam ? <span>Beam</span> : null}{g.pellets > 1 ? <span>{g.pellets} pellets</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#a8b4ff]">You carry every bomb kind you own and swap between them on the track; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="rr-stats"><span>Power {b.dmg}</span><span>Area {b.radius} m</span><span>Recharge {b.recharge}s</span><span>{b.ahead ? "Ahead" : "Behind / around"}</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="rr-item">
          <div className="rr-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-bold">{u.name}</p><p className="text-xs text-[#a8b4ff]">{u.blurb}</p><div className="rr-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="rr-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF4D6D" />Auto-fire (the roof gun shoots the nearest target by itself)</span><input type="checkbox" className="size-5 accent-[#ff4d6d]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <label className="rr-switch"><span className="flex items-center gap-2"><Gauge className="size-5" stroke="#7CFF4F" />Auto-gas (the car drives at a safe speed; you steer, brake and boost)</span><input type="checkbox" className="size-5 accent-[#7cff4f]" checked={s.autoGas} onChange={(e) => { s.setAutoGas(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#d8e4ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.heats.toLocaleString()} heats · {s.bosses} bosses</p>
      <div className="mt-2 flex items-center justify-center gap-3 text-sm font-bold">{([4, 3, 2, 1] as Medal[]).map((m) => <span key={m} className="inline-flex items-center gap-1"><MedalBadge m={m} size={20} />{s.medals[m - 1]}</span>)}</div>
    </div>
  );
}

function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const t = THEMES[index], L = lightFor(t, t.moods[Math.min(1, t.moods.length - 1)]), W = 176, H = 121; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.62);
    g.addColorStop(0, L.sky[0]); g.addColorStop(0.6, L.sky[1]); g.addColorStop(1, L.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (L.stars > 0) { c.fillStyle = "#fff"; for (let k = 0; k < 40; k++) c.fillRect((k * 53 + index * 7) % W, (k * 29) % 50, 1.2, 1.2); }
    if (t.far === "planets") { c.fillStyle = "#c8a0ff"; c.beginPath(); c.arc(130, 26, 14, 0, Math.PI * 2); c.fill(); c.strokeStyle = "#ffd8a0"; c.lineWidth = 2; c.beginPath(); c.ellipse(130, 26, 24, 6, -0.3, 0, Math.PI * 2); c.stroke(); }
    // the far silhouettes
    const hz = 64;
    c.fillStyle = t.farColor2; c.beginPath(); c.moveTo(0, hz);
    for (let x = 0; x <= W; x += 6) {
      const k = x / W, n = Math.sin(k * 9 + index) * 0.5 + Math.sin(k * 23 + index * 2) * 0.25;
      const h = t.far === "mesas" ? (Math.sin(k * 6 + index) > 0 ? 22 : 8) : t.far === "skyline" ? 10 + ((x * 13 + index * 7) % 30) : t.far === "dunes" ? 8 + n * 6 : t.far === "floating" || t.far === "planets" ? 2 : t.far === "peaks" || t.far === "volcano" ? 18 + Math.abs(n) * 26 : 14 + n * 14;
      c.lineTo(x, hz - Math.max(0, h));
    }
    c.lineTo(W, hz); c.fill();
    if (t.far === "floating") for (let k = 0; k < 4; k++) { c.fillStyle = t.rock; c.beginPath(); c.moveTo(10 + k * 44, 34 + (k % 2) * 12); c.lineTo(40 + k * 44, 34 + (k % 2) * 12); c.lineTo(25 + k * 44, 48 + (k % 2) * 12); c.fill(); c.fillStyle = t.grass; c.fillRect(10 + k * 44, 30 + (k % 2) * 12, 30, 4); }
    // the floor
    c.fillStyle = t.floor === "sea" || t.floor === "lava" || t.floor === "clouds" || t.floor === "space" ? t.water[0] : t.grass2; c.fillRect(0, hz, W, H - hz);
    if (t.floor === "sea" || t.floor === "lava" || t.floor === "clouds") { c.fillStyle = t.water[1]; c.globalAlpha = 0.45; for (let y = hz + 6; y < H; y += 9) c.fillRect(0, y, W, 2); c.globalAlpha = 1; }
    else { c.fillStyle = t.grass; c.beginPath(); c.ellipse(W * 0.3, H, W * 0.5, 34, 0, 0, Math.PI * 2); c.fill(); }
    // the ribbon track: a swooping road with a loop
    c.lineCap = "round";
    const road = (w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-6, H - 14); c.bezierCurveTo(W * 0.35, H - 40, W * 0.45, hz + 10, W * 0.62, hz - 6); c.arc(W * 0.62, hz - 22, 16, Math.PI / 2, Math.PI / 2 + Math.PI * 1.9); c.bezierCurveTo(W * 0.8, hz - 10, W * 0.9, hz + 4, W + 6, hz - 4); c.stroke(); };
    road(10, t.under); road(7, t.road); c.setLineDash([4, 4]); road(2, t.kerbA); c.setLineDash([]);
    c.fillStyle = "#ff4d6d"; c.fillRect(W * 0.26, H - 33, 10, 5); c.fillStyle = "#2af0ff"; c.fillRect(W * 0.28, H - 35, 5, 2);
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = (Math.min(stage, DESIGNED_STAGES) - 1) % THEMES.length;
  return (
    <div>
      <div className="rr-worlds">
        {THEMES.map((t, i) => {
          const lock = stage <= i && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`rr-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold text-[#c8d4ff]">{lock ? `Opens at stage ${i + 1}` : t.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#d8e4ff]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix stages never end.` : `The tour visits every world in turn. Clear all ${DESIGNED_STAGES} stages for endless remix stages.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] font-semibold text-[#e8ecff]">
      {[
        [<Flag key="i" className="size-5" stroke="#7CFF4F" />, "Race a stunt car along a ribbon track floating high above twelve worlds: loops, corkscrews, wall rides, jumps over chasms, half-pipes and helixes. Pass every checkpoint and cross the line."],
        [<Timer key="i" className="size-5" stroke="#FFD23A" />, "Every stage is a run of heats: time trials against medal times (bronze, silver, gold and the rare apex), rival races, coin rushes, stunt shows, gauntlets, eliminations and a boss duel at the end."],
        [<Gauge key="i" className="size-5" stroke="#2AF0FF" />, "Phone: hold the LEFT and RIGHT pads to steer. The car drives itself at a safe speed with auto-gas; hold BRAKE before tight bends and NITRO on straights. Turn auto-gas off for full control with GAS. Computer: arrows or W A S D, Shift for nitro."],
        [<Crosshair key="i" className="size-5" stroke="#FF5A6A" />, "Drones, turrets, mines, laser gates and rival crews stand in the way. Your roof gun fires by itself; BOMB drops spike mines and oil, or throws EMP pulses, cluster bombs, shock rings and air strikes, and SWAP changes the kind."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Sweep coin lines through the loops and over the jumps, smash crates, grab hearts and power-ups: shield, coin magnet, slow-mo, ghost mode, double coins and gun overdrive. Coins buy cars, guns, bombs and upgrades."],
        [<Trophy key="i" className="size-5" stroke="#FF7AD8" />, "Fall off the track and you're back on it in a moment. The next heat and the next stage start by themselves, you're saved at the start of every heat, and after 1200 stages the remix stages never end."],
      ].map(([i, t], k) => <div key={k} className="rr-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="rr-btn rr-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="rr-btn rr-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`rr-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="rr-dpad" style={{ ["--b1" as string]: c }}>{children}<small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Steer the ribbon", phone: <><div className="rr-demo"><Pad c="#2a2e78" label="LEFT"><ChevronLeft className="size-8" /></Pad><Pad c="#2a2e78" label="RIGHT"><ChevronRight className="size-8" /></Pad></div><p>Hold LEFT or RIGHT with your left thumb to steer. Auto-gas drives the car at a safe speed for you; the track has walls in the bends but open edges on the jumps.</p></>, web: <><div className="rr-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /></div><p>W / up for gas, S / down to brake, A D or the arrows to steer. The track has walls in the bends but open edges on the jumps.</p></> },
  { title: "Brake, then boost", phone: <><div className="rr-demo"><Pad c="#e8453a" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#2a7bff" label="NITRO"><Flame className="size-7" /></Pad></div><p>Tap BRAKE before a hairpin, then hold NITRO out of it. Loops and wall rides need speed: keep your foot down through them. Stunts, near misses and takedowns refill nitro.</p></>, web: <><div className="rr-demo"><Key k="S" /><Key k="Shift" wide /></div><p>Brake before a hairpin, then hold Shift for nitro out of it. Loops and wall rides need speed. Stunts, near misses and takedowns refill nitro.</p></> },
  { title: "Gun and bombs", phone: <><div className="rr-demo"><Pad c="#c8ccd4" label="BOMB"><Star className="size-7" /></Pad><Pad c="#2a2e78" label="SWAP"><Repeat className="size-6" /></Pad></div><p>The roof gun shoots drones, turrets, mines and rivals by itself. BOMB drops or throws your bomb and SWAP changes the kind. Red rings on the track mean a shell is landing: steer away!</p></>, web: <><div className="rr-demo"><Key k="Q" /><Key k="X" /><Key k="Space" wide /></div><p>The roof gun fires by itself (Space fires when auto-fire is off). Q uses a bomb, X swaps the kind. Red rings on the track mean a shell is landing: steer away!</p></> },
  { title: "Heats and medals", phone: <><p>Each stage is a run of heats with a boss duel at the end. Beat the medal times, finish in the top three, then the next heat starts by itself. You&apos;re saved at every heat.</p><p className="flex items-center gap-2"><MedalIcon className="size-5" stroke="#FFD23A" />Fly off the track and you&apos;re back on it in a second.</p></>, web: <><p>Each stage is a run of heats with a boss duel at the end. Beat the medal times, finish in the top three, then the next heat starts by itself. You&apos;re saved at every heat.</p><p className="flex items-center gap-2"><MedalIcon className="size-5" stroke="#FFD23A" />R puts you back on the track. Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="rr-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="rr-tutcard rr-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="rr-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="rr-tabs m-0 p-1"><button type="button" className={`rr-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`rr-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="rr-display rr-slant mt-3 text-[28px] leading-tight">{st.title}</p>
        <div className="rr-tutbody">{phone ? st.phone : st.web}</div>
        <div className="rr-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="rr-btn rr-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="rr-btn rr-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="rr-btn rr-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's race!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
