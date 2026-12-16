"use client";
// Valet Vendetta: the screens around the city — the home over the live district (the camera circles the job car behind
// a valet-ticket card: the stage, the district, its jobs and missions, where you left off), the HUD (hearts, the stage,
// the job card with its goal, timer, alert meter and job dots, the boss's bar, the car's dashboard with speed, damage and
// nitro, coins, score, running power-ups; pop-ups, "!" marks and the radar are drawn by the game), phone controls
// (steering arrows, GAS and BRAKE pedals, NITRO, DRIFT, BOMB, POWER, CAM, a joystick on foot and GET IN), the banners for
// "Stage … started!", every job, "PARKED! ★★★", "Wrecked!" and the stage win with no pages in between, the Shop (roof
// guns, bombs, power-ups, upgrades), the Garage, the districts map, help and the how-to.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Eye, Sparkles, Crosshair, Skull, ShoppingBag, Coins, Flame, Timer, Hand,
  Keyboard, KeyRound, SquareParking, Siren, CarFront, Gauge, Radar, Ghost, Wrench, Rocket, Moon, Minimize2, Camera, Warehouse, ChevronLeft, ChevronRight, Fuel,
  Footprints, Hourglass, Heart as HeartIcon, TrafficCone, Clover,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, type StagePlan } from "../stages";
import { BOMBS, CARS, GUNS, LANDS, MAX_UP, MISSION, POWERS, UPGRADES, DESIGNED_STAGES, STAGES_PER_LAND, bombOf, carOf, gunOf, heartsMax, upCost, type CarDef, type GunDef, type Mission, type PowerId, type UpgradeId, type BombId } from "../data";
import { useValet, useValetHydrated } from "../save";
import { VALET_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { ValetMusic } from "../music";
import { VALET_CSS } from "./styles";

type Sheet = "" | "shop" | "garage" | "map" | "help";
type PadKey = "gas" | "brake" | "left" | "right" | "hand" | "nitro";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number; stars?: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#E8A81A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M9.5 16V8h3.2a2.4 2.4 0 0 1 0 4.8H9.5" stroke="#B87A0A" strokeWidth="1.9" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A6A" : "rgba(255,255,255,.14)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
function Star({ size = 40, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.2 6.2 20.4l1.2-6.5L2.6 9.4l6.5-.8z" fill={on ? "#FFC93A" : "rgba(255,255,255,.18)"} stroke={on ? "#fff" : "rgba(255,255,255,.4)"} strokeWidth="1.3" strokeLinejoin="round" /></svg>;
}
/** the logo's crest: a gold valet key on a numbered ticket */
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="vvcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE08A" /><stop offset=".55" stopColor="#FFB03A" /><stop offset="1" stopColor="#E8603A" /></linearGradient>
        <linearGradient id="vvtk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF5A7A" /><stop offset="1" stopColor="#A81E4A" /></linearGradient>
      </defs>
      <g transform="rotate(-18 100 100)">
        <rect x="44" y="36" width="112" height="128" rx="14" fill="url(#vvtk)" opacity=".9" />
        <circle cx="100" cy="56" r="9" fill="#120A2A" />
        <path d="M58 88h84M58 104h84M58 120h56" stroke="#fff" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" strokeDasharray="10 8" />
      </g>
      <g transform="rotate(28 100 100)">
        <circle cx="100" cy="62" r="26" fill="url(#vvcg)" stroke="#120A2A" strokeWidth="6" />
        <circle cx="100" cy="62" r="9" fill="#120A2A" />
        <path d="M92 86h16v62l-8 10-8-10v-8h8v-8h-8v-8h8v-8h-8z" fill="url(#vvcg)" stroke="#120A2A" strokeWidth="6" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
const MISSION_ICON: Record<Mission, (c?: string) => React.ReactNode> = {
  park: (c) => <SquareParking className="size-3.5" stroke={c ?? "currentColor"} />, squeeze: (c) => <Minimize2 className="size-3.5" stroke={c ?? "currentColor"} />,
  sneak: (c) => <Moon className="size-3.5" stroke={c ?? "currentColor"} />, heist: (c) => <KeyRound className="size-3.5" stroke={c ?? "currentColor"} />,
  getaway: (c) => <Siren className="size-3.5" stroke={c ?? "currentColor"} />, rush: (c) => <Timer className="size-3.5" stroke={c ?? "currentColor"} />,
  convoy: (c) => <CarFront className="size-3.5" stroke={c ?? "currentColor"} />, boss: (c) => <Skull className="size-3.5" stroke={c ?? "currentColor"} />,
};
const POWER_ICON: Record<PowerId, (c: string) => React.ReactNode> = {
  repair: (c) => <Wrench className="size-5" stroke={c} strokeWidth={2.6} />, shield: (c) => <Shield className="size-5" stroke={c} strokeWidth={2.6} />,
  ghost: (c) => <Ghost className="size-5" stroke={c} strokeWidth={2.6} />, slowmo: (c) => <Hourglass className="size-5" stroke={c} strokeWidth={2.6} />,
  wave: (c) => <TrafficCone className="size-5" stroke={c} strokeWidth={2.6} />, radar: (c) => <Radar className="size-5" stroke={c} strokeWidth={2.6} />,
  magnet: (c) => <Magnet className="size-5" stroke={c} strokeWidth={2.6} />, double: (c) => <Coins className="size-5" stroke={c} strokeWidth={2.6} />,
};
function GunMark({ g, big = false }: { g: GunDef; big?: boolean }) {
  const c = big ? "size-8" : "size-4 shrink-0";
  return g.id === "rocket" || g.id === "plasma" ? <Rocket className={c} stroke={g.col} strokeWidth={2.4} /> : g.id === "tesla" ? <Zap className={c} stroke={g.col} strokeWidth={2.4} /> : g.id === "laser" ? <Flame className={c} stroke={g.col} strokeWidth={2.4} /> : <Crosshair className={c} stroke={g.col} strokeWidth={2.4} />;
}
/** a side view of a car body, from its size: wheels, cabin, windows, lights */
function CarSide({ def, color, dim = false }: { def: CarDef; color: string; dim?: boolean }) {
  const L = def.len * 22, H = def.hgt * 22, W = 180, y0 = 70, x0 = (W - L) / 2, r = 11 + def.hgt * 1.5;
  const open = def.id === "buggy", truck = def.id === "pickup" || def.id === "jeep", box = def.id === "van" || def.id === "food";
  const cabF = box ? 0.88 : truck ? 0.5 : def.id === "limo" ? 0.62 : 0.56, cabX = x0 + L * (box ? 0.04 : truck ? 0.08 : def.id === "super" ? 0.3 : 0.22);
  const bodyH = H * (box ? 0.92 : 0.5), cabH = H - bodyH;
  return (
    <svg viewBox={`0 0 ${W} 92`} aria-hidden="true" style={dim ? { filter: "grayscale(1) brightness(.6)" } : undefined}>
      <ellipse cx={W / 2} cy={y0 + 13} rx={L / 2 + 8} ry="5" fill="rgba(0,0,0,.35)" />
      {!open && <path d={`M${cabX} ${y0 - bodyH} L${cabX + 10} ${y0 - bodyH - cabH} H${cabX + L * cabF - 14} L${cabX + L * cabF} ${y0 - bodyH} Z`} fill={color} stroke="#120A2A" strokeWidth="2.5" strokeLinejoin="round" />}
      {!open && !box && <path d={`M${cabX + 6} ${y0 - bodyH - 2} L${cabX + 13} ${y0 - bodyH - cabH + 4} H${cabX + L * cabF - 16} L${cabX + L * cabF - 6} ${y0 - bodyH - 2} Z`} fill="#9AD8F0" opacity=".9" />}
      {box && <rect x={x0 + 8} y={y0 - bodyH + 6} width={L * 0.22} height={bodyH * 0.32} rx="3" fill="#9AD8F0" />}
      {open && <path d={`M${x0 + L * 0.3} ${y0 - bodyH} L${x0 + L * 0.42} ${y0 - H} H${x0 + L * 0.7} L${x0 + L * 0.78} ${y0 - bodyH}`} fill="none" stroke="#2A2A3A" strokeWidth="4" />}
      <rect x={x0} y={y0 - bodyH} width={L} height={bodyH} rx={def.id === "super" ? 10 : 7} fill={color} stroke="#120A2A" strokeWidth="2.5" />
      <rect x={x0 + L - 7} y={y0 - bodyH + 4} width="6" height="4" rx="1.5" fill="#FFF4C0" /><rect x={x0 + 1} y={y0 - bodyH + 4} width="5" height="4" rx="1.5" fill="#FF3A4A" />
      <path d={`M${x0 + 6} ${y0 - bodyH * 0.45} H${x0 + L - 6}`} stroke="rgba(255,255,255,.35)" strokeWidth="2" />
      {[x0 + L * 0.2, x0 + L * 0.8].map((wx, i) => <g key={i}><circle cx={wx} cy={y0 + 2} r={r} fill="#1A1A22" stroke="#120A2A" strokeWidth="2" /><circle cx={wx} cy={y0 + 2} r={r * 0.5} fill="#C8C8D0" /></g>)}
    </svg>
  );
}

export default function ValetApp({ slug }: { slug: string; title: string }) {
  const ready = useValetHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useValet();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [coins, setCoinsView] = useState(0);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [flash, setFlash] = useState<{ n: number; blue: boolean }>({ n: 0, blue: false });
  const [tray, setTray] = useState(false);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [press, setPress] = useState<Record<string, boolean>>({});
  const [knob, setKnob] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const stickId = useRef<number | null>(null);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 20000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners queue behind each other so "PARKED!" and the next job never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000, stars?: number) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, stars }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#F4F0FF") => { if (!text) return; const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2000); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Polishing the keys"); void audio.preload(UI_SOUNDS); void audio.preload(VALET_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<ValetMusic | null>(null);
  useEffect(() => { const m = new ValetMusic(); music.current = m; m.menu(); return () => { m.dispose(); music.current = null; }; }, []);
  /** every job gets its own tune: the district's band, a fresh seed per stage and job; calm for sneaking, hot for chases and bosses */
  const tune = useCallback((hostile = false) => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const p = g.plan, L = p.land, j = p.jobs[g.jobI], m = j?.mission ?? "park";
    const heat: 0 | 1 | 2 | 3 = m === "boss" ? 3 : m === "getaway" || m === "rush" || hostile ? 2 : m === "sneak" || m === "heist" ? 0 : 1;
    music.current?.play({ band: L.band, scale: L.scale, bpm: L.bpm, root: L.root, seed: p.seed * 31 + g.jobI * 7919 + 17, heat });
    music.current?.hitFill();
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.name} · ${e.land}${e.twist ? ` · ${e.twist}` : ""}`, "#7AF2E6", 2800);
        break;
      }
      case "job": {
        tune();
        const m = MISSION[e.mission];
        if (e.mission === "boss") say(`Showdown: ${e.boss}!`, "Wreck the boss machine, then park in its bay", m.col, 3000);
        else if (e.mission === "convoy") say(`Job ${e.i + 1} of ${e.n}: ${m.title}`, `${e.cars} cars to deliver · first up: the ${e.car}`, m.col, 2700);
        else say(`Job ${e.i + 1} of ${e.n}: ${m.title}`, `${e.reverse ? "Back it in · " : e.parallel ? "Parallel park · " : ""}${m.hint} · ${e.car}`, m.col, 2900);
        break;
      }
      case "parked": say(e.perfect ? "PERFECT PARK!" : "PARKED!", `+${e.coins} coins${e.more ? " · next car coming up" : ""}`, e.perfect ? "#FFC93A" : "#7AF2E6", 2100, e.stars); break;
      case "fail": {
        setFlash((f) => ({ n: f.n + 1, blue: false }));
        const t = e.reason === "wrecked" ? "Wrecked!" : e.reason === "busted" ? "Busted!" : "Out of time!";
        say(t, `${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left · this job starts again`, "#FF7A8A", 2400);
        break;
      }
      case "outOfHearts": setFlash((f) => ({ n: f.n + 1, blue: false })); say("Out of hearts!", "Back to the first job of this stage, hearts refilled", "#FF7A8A", 2800); break;
      case "stageClear": {
        say(`${e.label} won!`, `+${e.coins} coins${e.heart ? " · +1 heart" : ""} · next stage coming up`, "#FFC93A", 3200);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("valet_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "boss": music.current?.hitFill(); say(`${e.name}!`, e.title, "#FF5A7A", 2600); break;
      case "bossDown": say(`${e.name} is wrecked!`, "Now park in the glowing bay", "#FFC93A", 2600); break;
      case "newCar": { const c = carOf(e.body); say(`New car: ${c.name}!`, `${c.blurb} · in your Garage`, "#7AF2E6", 3000); break; }
      case "power": { const p = POWERS.find((q) => q.id === e.id)!; toastIt(e.free ? `Crate: +1 ${p.name}` : `${p.name} on!`, p.col); break; }
      case "unlock": say("Bay unlocked!", "Every ride wrecked · now park it", "#7AF2E6", 2200); break;
      case "spotted": setFlash((f) => ({ n: f.n + 1, blue: true })); break;
      case "toast": toastIt(e.text, e.tone === "bad" ? "#FF6A7A" : e.tone === "good" ? "#5AF29A" : "#F4F0FF"); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useValet.getState();
    coinsRef.current = s.coins; setCoinsView(s.coins);
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, job: s.job, coins: s.coins, hearts: Math.max(1, s.hearts), gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades }, garage: [...s.garage],
      onHud: (h) => { setHud(h); setCoinsView(coinsRef.current); },
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useValet.getState().setCoins(coinsRef.current); }, 900); },
      onHearts: (n) => useValet.getState().setHearts(n),
      onBombs: (b) => useValet.getState().setBombs(b),
      onPowers: (p) => useValet.getState().setPowers(p),
      onCheckpoint: (stage, job) => useValet.getState().checkpoint(stage, job),
      onTotals: (t) => useValet.getState().addTotals(t),
      onCar: (b) => useValet.getState().addCar(b),
    });
    gameRef.current = g;
    g.attract(s.stage, s.job);
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useValet.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  // the Watch turns hostile mid-job: the tune heats up
  const hostile = hud?.hostile ?? false;
  useEffect(() => { if (screen === "play" && hostile) tune(true); }, [hostile, screen, tune]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useValet.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades } });
    g.setCoins(s.coins); coinsRef.current = s.coins; setCoinsView(s.coins); g.setHearts(Math.max(1, s.hearts));
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useValet.getState(); resumed.current = s.job > 0;
    if (g.stage !== s.stage || g.jobI !== s.job) g.attract(s.stage, s.job);
    // the game held its stage and job news while the home screen was up: play() raises the banners now
    g.play(); tune();
    resumed.current = false;
  }, [refreshGear, tune]);
  const play = useCallback(() => { sfx("start"); if (!useValet.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useValet.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); setTray(false); if (g) { const s = useValet.getState(); g.attract(s.stage, s.job); music.current?.menu(); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this job", onSelect: () => { gameRef.current?.restartJob(); } },
      { id: "home", label: "Shop", onSelect: () => { home(); setSheet("shop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const firePower = useCallback((id: PowerId) => {
    const g = gameRef.current; if (!g) return;
    if (g.usePower(id)) setTray(false);
    else { sfx("tap", { rate: 0.7 }); const have = useValet.getState().powers[id] ?? 0; toastIt(have <= 0 ? "None left: get more in the Shop" : id === "repair" ? "The car isn't scratched" : "Already on (or get in the car first)", "#FF6A7A"); }
  }, [toastIt]);

  // ---------------------------------------------------------------- touch controls
  const padSet = useCallback((k: PadKey, on: boolean) => { gameRef.current?.setPad(k, on); setPress((p) => ({ ...p, [k]: on })); }, []);
  const hold = (k: PadKey) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); padSet(k, true); },
    onPointerUp: () => padSet(k, false),
    onPointerCancel: () => padSet(k, false),
    onLostPointerCapture: () => padSet(k, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const stickDown = (e: React.PointerEvent) => {
    if (stickId.current !== null) return;
    const r = (e.currentTarget as Element).getBoundingClientRect();
    stickId.current = e.pointerId; (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setKnob({ x: e.clientX - r.left, y: e.clientY - r.top, dx: 0, dy: 0 });
  };
  const stickMove = (e: React.PointerEvent) => {
    if (stickId.current !== e.pointerId || !knob) return;
    const r = (e.currentTarget as Element).getBoundingClientRect();
    let dx = e.clientX - r.left - knob.x, dy = e.clientY - r.top - knob.y; const l = Math.hypot(dx, dy), max = 50;
    if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
    setKnob({ ...knob, dx, dy }); gameRef.current?.setStick(dx / max, -dy / max);
  };
  const stickUp = (e: React.PointerEvent) => { if (stickId.current !== e.pointerId) return; stickId.current = null; setKnob(null); gameRef.current?.setStick(0, 0); };
  const onFoot = hud?.onFoot ?? true;
  // getting in the car lets go of the stick
  const [footWas, setFootWas] = useState(onFoot);
  if (footWas !== onFoot) { setFootWas(onFoot); if (!onFoot) setKnob(null); }
  useEffect(() => { if (!onFoot) { stickId.current = null; gameRef.current?.setStick(0, 0); } }, [onFoot]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && !!hud;
  const cine = playing && (hud.mode === "intro" || hud.mode === "bossintro" || hud.mode === "stageclear" || hud.mode === "parked");
  const driving = playing && hud.mode === "drive" && !hud.onFoot;
  const walking = playing && hud.onFoot && (hud.mode === "walk" || hud.mode === "enter");
  const bm = bombOf(save.bomb), bombsLeft = save.bombs[save.bomb] ?? 0;
  const powerCount = POWERS.reduce((a, p) => a + (save.powers[p.id] ?? 0), 0);
  const hearts = hud?.hearts ?? save.hearts, heartCap = heartsMax(save.upgrades.hearts);
  const mcol = hud ? MISSION[hud.mission].col : "#FFC93A";
  const firstJobs = save.totals.parks < 3;
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  return (
    <div ref={root} className={`vv-root ${touchDevice ? "vv-touch" : ""}`} data-slug={slug}>
      <style>{VALET_CSS}</style>
      <div ref={host} className="vv-stage" />
      <div className={`vv-bars ${cine ? "on" : ""}`} />

      {screen === "home" && (
        <div className="vv-ui">
          <div className="vv-home">
            <div className="flex flex-col items-center">
              <div className="vv-logo" aria-label="Valet Vendetta"><Crest /><span className="a">VALET</span><span className="b">VENDETTA</span></div>
              <p className="vv-tag">Take back the cars · Park them perfect</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageTicket plan={plan} job={save.job} />
              <div className="flex w-[min(470px,100%)] items-center justify-between gap-2 px-1">
                <span className="vv-pill vv-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="vv-pill vv-glass max-w-[44%] truncate"><GunMark g={gunOf(save.gun)} /><span className="truncate">{gunOf(save.gun).name}</span></span>
                <span className="vv-pill vv-glass"><Heart size={16} />{save.hearts}/{heartCap}</span>
              </div>
              <button type="button" className="vv-btn vv-cta w-[min(470px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="vv-display">{save.job > 0 ? `Resume job ${save.job + 1}` : save.stage === 1 ? "Start the shift" : `Play stage ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(470px,100%)] grid-cols-4 gap-2">
                <button type="button" className="vv-btn vv-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" stroke="#FF7A9A" /> Shop</button>
                <button type="button" className="vv-btn vv-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("garage"); }}><Warehouse className="size-5" stroke="#7AF2E6" /> Garage</button>
                <button type="button" className="vv-btn vv-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("map"); }}><MapIcon className="size-5" stroke="#FFC93A" /> Districts</button>
                <button type="button" className="vv-btn vv-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#B07AFF" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {playing && (
        <div className={`vv-hud ${cine ? "vv-cine" : ""}`}>
          {flash.n > 0 && <div key={flash.n} className={`vv-flash ${flash.blue ? "blue" : ""}`} />}
          {walking && touchDevice && (
            <div className="vv-stick" onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp}>
              {knob ? <div className="vv-knob" style={{ left: knob.x, top: knob.y }}><i style={{ transform: `translate(${knob.dx}px,${knob.dy}px)` }} /></div> : null}
            </div>
          )}
          {walking && touchDevice && !knob && <div className="vv-stickhint"><i /></div>}
          <div className="vv-tl">
            <div className="vv-hearts vv-glass">{Array.from({ length: heartCap }, (_, i) => <Heart key={i} size={15} on={i < hearts} />)}</div>
            <span className="vv-stg vv-glass">{hud.label} · {hud.land}</span>
          </div>
          {!hud.onFoot && (
            <div className="vv-dash vv-glass">
              <div className="row"><span className="car">{hud.car}</span><span className="kmh">{hud.kmh}<small>KM/H</small></span></div>
              <div className="vv-meter"><Wrench className="size-3" /><div className="m"><i style={{ width: `${hud.hp * 100}%`, background: hud.hp > 0.5 ? "linear-gradient(90deg,#3AE87A,#9AF25A)" : hud.hp > 0.25 ? "linear-gradient(90deg,#FFC93A,#FF9A3A)" : "linear-gradient(90deg,#FF3A5A,#FF7A3A)" }} /></div></div>
              <div className="vv-meter"><Fuel className="size-3" /><div className="m"><i style={{ width: `${hud.nitro * 100}%`, background: "linear-gradient(90deg,#3AA8FF,#3AE8FF)" }} /></div></div>
            </div>
          )}
          <div className="vv-tc vv-keep">
            {hud.bossHp >= 0 ? (
              <div className="vv-boss vv-glass"><Skull className="size-3.5" stroke="#FF3A5A" /><span className="truncate">{hud.bossName.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.bossHp * 100}%` }} /></div></div>
            ) : (
              <div className="vv-obj vv-glass">
                <p className="t" style={{ color: mcol }}>Job {hud.jobI + 1}/{hud.jobs} · {MISSION[hud.mission].title}</p>
                <p className="l">{hud.goal}{hud.total > 1 ? ` ${Math.min(hud.done, hud.total)}/${hud.total}` : ""}{hud.dist > 0 && !cine ? ` · ${hud.dist} m` : ""}</p>
                {hud.total > 1 && <div className="bar"><i style={{ width: `${Math.min(1, hud.done / Math.max(1, hud.total)) * 100}%` }} /></div>}
                {(hud.timer >= 0 || hud.reverse || hud.locked) && (
                  <div className="vv-chips">
                    {hud.timer >= 0 && <span className={`vv-chip ${hud.timer < 10 ? "hot" : ""}`}><Timer className="size-3" />{fmt(hud.timer)}</span>}
                    {hud.reverse && <span className="vv-chip" style={{ color: "#7AF2E6" }}><ArrowUp className="size-3 rotate-180" />REVERSE IN</span>}
                    {hud.locked && <span className="vv-chip" style={{ color: "#FF8A6A" }}><Lock className="size-3" />BAY LOCKED</span>}
                  </div>
                )}
                {hud.showAlert && (
                  <div className={`vv-alert ${hud.alert > 0.45 ? "hot" : ""}`} style={{ color: hud.alert > 0.45 ? undefined : "#C8B0FF" }}>
                    <Eye className="size-3.5" /><div className="m"><i style={{ width: `${Math.min(1, hud.alert) * 100}%` }} /></div><span>{hud.alert > 0.02 ? "SEEN" : "HIDDEN"}</span>
                  </div>
                )}
              </div>
            )}
            <div className="vv-dots" style={{ ["--c" as string]: mcol }}>{Array.from({ length: hud.jobs }, (_, i) => <i key={i} className={`${i < hud.jobI ? "done" : i === hud.jobI ? "now" : ""} ${i === hud.jobs - 1 && i !== hud.jobI ? "boss" : ""}`} />)}</div>
          </div>
          <div className="vv-tr">
            <span className="vv-pill vv-glass"><CoinIcon />{coins.toLocaleString()}</span>
            <span className="vv-score">{hud.score.toLocaleString()}</span>
            {Object.keys(hud.powers).length > 0 && (
              <div className="vv-armed">
                {(Object.keys(hud.powers) as PowerId[]).map((id) => { const p = POWERS.find((q) => q.id === id)!; return <span key={id} style={{ ["--c" as string]: p.col }} title={p.name}>{POWER_ICON[id](p.col)}<b>{Math.ceil(hud.powers[id] ?? 0)}</b></span>; })}
              </div>
            )}
          </div>

          {driving && hud.park > 0.02 && (
            <div className="vv-park vv-keep">
              <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="rgba(14,10,34,.8)" stroke="rgba(255,255,255,.2)" strokeWidth="6" /><circle cx="32" cy="32" r="26" fill="none" stroke="#3AE8D8" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${hud.park * 163.4} 163.4`} transform="rotate(-90 32 32)" /><text x="32" y="40" textAnchor="middle" fontSize="24" fontWeight="900" fill="#fff">P</text></svg>
              HOLD STILL
            </div>
          )}
          {walking && firstJobs && hud.dist > 4 && <div className="vv-hint vv-glass" style={{ color: "#7AF2E6" }}><Footprints className="size-5" />{touchDevice ? "Drag on the left to walk" : "WASD or arrows to walk"} · follow the gold key</div>}
          {driving && firstJobs && hud.park <= 0.02 && hud.dist > 25 && !hud.locked && hud.bossHp < 0 && <div className="vv-hint vv-glass" style={{ color: "#FFC93A" }}><SquareParking className="size-5" />Follow the arrows to the glowing bay</div>}
          {driving && hud.locked && <div className="vv-hint vv-glass" style={{ color: "#FF8A6A" }}><Crosshair className="size-5" />Your roof gun fires by itself: get close!</div>}

          {/* controls */}
          {touchDevice && driving && (
            <div className="vv-left">
              <div className="vv-row">
                <button type="button" aria-label="Top camera" className={`vv-act sm ${hud.cam ? "on" : ""}`} style={{ ["--b1" as string]: "#5A6AE8" }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.toggleCam(); }}><Camera className="size-5" /><small>CAM</small></button>
                <button type="button" aria-label="Power-ups" className={`vv-act sm ${tray ? "on" : ""}`} style={{ ["--b1" as string]: "#8A5AE8" }} onPointerDown={(e) => { e.stopPropagation(); sfx("open"); setTray((t) => !t); }}><Sparkles className="size-5" /><b className="cnt">{powerCount}</b><small>POWER</small></button>
              </div>
              {tray && <PowerTray powers={save.powers} onFire={firePower} />}
              <div className="vv-row">
                <button type="button" aria-label="Steer left" className={`vv-steer ${press.left ? "on" : ""}`} {...hold("left")}><ChevronLeft className="size-11" strokeWidth={3} /></button>
                <button type="button" aria-label="Steer right" className={`vv-steer ${press.right ? "on" : ""}`} {...hold("right")}><ChevronRight className="size-11" strokeWidth={3} /></button>
              </div>
            </div>
          )}
          {touchDevice && driving && (
            <div className="vv-right">
              <div className="vv-row">
                <button type="button" aria-label={bm.name} className={`vv-act sm ${bombsLeft <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: bm.col === "#3A3A5A" ? "#6A6A9A" : bm.col }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.dropBomb(); }}><Bomb className="size-5" /><b className="cnt">{bombsLeft}</b><small>BOMB</small></button>
                <button type="button" aria-label="Drift" className={`vv-act sm ${press.hand ? "press on" : ""}`} style={{ ["--b1" as string]: "#E8763A" }} {...hold("hand")}><Disc /><small>DRIFT</small></button>
                <button type="button" aria-label="Nitro" className={`vv-act ${press.nitro ? "press on" : ""} ${hud.nitro < 0.04 ? "off" : ""}`} style={{ ["--b1" as string]: "#2AA8FF" }} {...hold("nitro")}><Gauge className="size-7" strokeWidth={2.4} /><span className="fill" style={{ ["--f" as string]: `${hud.nitro * 100}%` }} /><small>NITRO</small></button>
              </div>
              <div className="vv-row">
                <button type="button" aria-label="Brake and reverse" className={`vv-pedal brake ${press.brake ? "on" : ""}`} {...hold("brake")}>BRAKE</button>
                <button type="button" aria-label="Gas" className={`vv-pedal gas ${press.gas ? "on" : ""}`} {...hold("gas")}>GAS</button>
              </div>
            </div>
          )}
          {!touchDevice && driving && (
            <div className="vv-right">
              {tray && <PowerTray powers={save.powers} onFire={firePower} />}
              <div className="vv-row">
                <button type="button" aria-label="Top camera (C)" className={`vv-act sm ${hud.cam ? "on" : ""}`} style={{ ["--b1" as string]: "#5A6AE8" }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.toggleCam(); }}><Camera className="size-5" /><small>CAM · C</small></button>
                <button type="button" aria-label="Power-ups" className={`vv-act sm ${tray ? "on" : ""}`} style={{ ["--b1" as string]: "#8A5AE8" }} onPointerDown={(e) => { e.stopPropagation(); sfx("open"); setTray((t) => !t); }}><Sparkles className="size-5" /><b className="cnt">{powerCount}</b><small>POWER · 1-8</small></button>
                <button type="button" aria-label={`${bm.name} (B)`} className={`vv-act ${bombsLeft <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: bm.col === "#3A3A5A" ? "#6A6A9A" : bm.col }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.dropBomb(); }}><Bomb className="size-7" /><b className="cnt">{bombsLeft}</b><small>BOMB · B</small></button>
              </div>
            </div>
          )}
          {walking && hud.dist < 5 && (
            <div className="vv-right">
              <button type="button" aria-label="Get in the car" className="vv-act" style={{ ["--b1" as string]: "#E8A81A", width: 76, height: 76 }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.enter(); }}><KeyRound className="size-8" strokeWidth={2.4} /><small>GET IN</small></button>
            </div>
          )}
          {!touchDevice && keysHint && (driving || walking) && <div className="vv-keys vv-glass">{walking ? "WASD / arrows walk · E get in" : "W / S gas & brake (hold S to reverse) · A / D steer · Space drift · Shift nitro · B bomb · 1-8 power-ups · C camera · Esc pause"}</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="vv-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="vv-shine" />
            <p className="vv-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.stars !== undefined && <div className="vv-stars">{[0, 1, 2].map((i) => <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.15 + i * 0.16, type: "spring", stiffness: 500, damping: 16 }}><Star size={44} on={i < (banner.stars ?? 0)} /></motion.span>)}</div>}
            {banner.sub && <p className="vv-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="vv-toast vv-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="vv-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="vv-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="vv-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "garage" ? "Garage" : sheet === "map" ? "The twelve districts" : "How to play"}</p>
                <button type="button" aria-label="Close" className="vv-btn vv-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="vv-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "garage" && <Garage />}
                {sheet === "map" && <Districts stage={save.stage} />}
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

function Disc() { return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#fff" strokeWidth="2.6" /><circle cx="12" cy="12" r="3" fill="#fff" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" stroke="#fff" strokeWidth="2.2" /></svg>; }

function PowerTray({ powers, onFire }: { powers: Record<PowerId, number>; onFire: (id: PowerId) => void }) {
  return (
    <div className="vv-tray vv-glass">
      {POWERS.map((p) => { const n = powers[p.id] ?? 0; return (
        <button key={p.id} type="button" aria-label={p.name} title={`${p.name}: ${p.blurb}`} className={`vv-act ${n <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: p.col }} onPointerDown={(e) => { e.stopPropagation(); onFire(p.id); }}>
          {POWER_ICON[p.id]("#fff")}<b className="cnt">{n}</b><small>{p.name.split(" ").pop()!.toUpperCase()}</small>
        </button>
      ); })}
    </div>
  );
}

function StageTicket({ plan, job }: { plan: StagePlan; job: number }) {
  const boss = plan.jobs[plan.jobs.length - 1]?.boss;
  return (
    <div className="vv-ticket vv-glass">
      <div className="stub"><small>STAGE</small><b>{plan.n}</b><small>{plan.remix ? "REMIX" : `OF ${DESIGNED_STAGES}`}</small></div>
      <div className="body">
        <div className="flex items-center justify-between gap-2">
          <span className="vv-kicker truncate"><KeyRound className="size-3.5" />{plan.land.name}{plan.land.night ? " · Night" : ""}</span>
          <span className="shrink-0 text-xs font-extrabold opacity-80">{plan.jobs.length} jobs</span>
        </div>
        <p className="vv-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
        <p className="truncate text-xs font-bold opacity-75">{plan.twist ? `${plan.twist} · ` : ""}{boss ? `Boss: ${boss.name}` : plan.land.blurb}</p>
        <div className="vv-jobs">{plan.jobs.map((j, i) => <span key={i} className={`vv-j ${i < job ? "done" : i === job ? "now" : ""} ${j.mission === "boss" ? "boss" : ""}`} style={{ ["--c" as string]: MISSION[j.mission].col }}>{i < job ? <Check className="size-3" /> : MISSION_ICON[j.mission]()}{MISSION[j.mission].title}</span>)}</div>
        {job > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#FFC93A" }}>Resume: job {job + 1} · {plan.jobs[job]?.name}</p>}
        <div className="vv-bar"><i style={{ width: `${(job / plan.jobs.length) * 100}%` }} /></div>
      </div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  engine: <Gauge className="size-8" stroke="#FF5A6A" />, grip: <Disc3Icon />, armor: <Shield className="size-8" stroke="#3AA8FF" />, gunner: <Crosshair className="size-8" stroke="#FFB03A" />,
  nitro: <Fuel className="size-8" stroke="#3AE8FF" />, stealth: <Ghost className="size-8" stroke="#B07AFF" />, coins: <Clover className="size-8" stroke="#5AE87A" />, hearts: <HeartIcon className="size-8" stroke="#FF4A6A" />,
};
function Disc3Icon() { return <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#E8E0FF" strokeWidth="2.4" /><circle cx="12" cy="12" r="4" fill="none" stroke="#E8E0FF" strokeWidth="2" /><path d="M12 3v5M12 16v5M3 12h5M16 12h5" stroke="#E8E0FF" strokeWidth="2" /></svg>; }
function Shop({ onChange }: { onChange: () => void }) {
  const s = useValet();
  const [tab, setTab] = useState<"guns" | "bombs" | "powers" | "upgrades">("guns");
  const price = (n: number, can: boolean) => <>{!can ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{n.toLocaleString()}</>;
  return (
    <div>
      <div className="vv-tabs">{([["guns", "Roof guns"], ["bombs", "Bombs"], ["powers", "Power-ups"], ["upgrades", "Upgrades"]] as const).map(([t, l]) => <button type="button" key={t} className={`vv-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{l}</button>)}</div>
      {tab === "guns" && <>
        <p className="mt-1 text-xs font-bold opacity-75">The roof gun aims and fires by itself at any Crusher ride, the Watch once it&apos;s after you, and the boss.</p>
        {GUNS.map((g) => { const own = s.guns.includes(g.id), on = s.gun === g.id; return (
          <div key={g.id} className={`vv-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><GunMark g={g} big /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{g.name}</p><p className="text-xs opacity-75">{g.blurb}</p><div className="vv-stat"><span>Damage {g.dmg * g.pellets}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash > 0 && <span>Blast {g.splash} m</span>}{g.chain > 0 && <span>Chains ×{g.chain}</span>}</div></div>
            {own ? <button type="button" disabled={on} className="vv-btn vv-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useGun(g.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
              : <button type="button" disabled={s.coins < g.price} className="vv-btn vv-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyGun(g.id)) { sfx("buy"); onChange(); } }}>{price(g.price, s.coins >= g.price)}</button>}
          </div>
        ); })}
      </>}
      {tab === "bombs" && <>
        <p className="mt-1 text-xs font-bold opacity-75">BOMB drops the one you picked out of the boot (the Sticky Bomb flies ahead). Crates on the streets hold more.</p>
        {BOMBS.map((b) => { const on = s.bomb === b.id, n = s.bombs[b.id] ?? 0; return (
          <div key={b.id} className={`vv-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><Bomb className="size-8" stroke={b.col === "#3A3A5A" ? "#8A8AC8" : b.col} strokeWidth={2.4} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{b.blurb}</p><div className="vv-stat">{b.dmg > 0 && <span>Power {b.dmg}</span>}<span>Size {b.radius} m</span><span>Pack of {b.pack}</span></div></div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" disabled={s.coins < b.price} className="vv-btn vv-cta px-3 py-2 text-sm" onClick={() => { if (s.buyBomb(b.id)) { sfx("buy"); onChange(); } }}>{price(b.price, s.coins >= b.price)}</button>
              {n > 0 && !on && <button type="button" className="vv-btn vv-ghost px-3 py-1 text-xs" onClick={() => { s.useBomb(b.id as BombId); sfx("equip"); onChange(); }}>Use</button>}
            </div>
          </div>
        ); })}
      </>}
      {tab === "powers" && POWERS.map((p) => { const n = s.powers[p.id] ?? 0; return (
        <div key={p.id} className="vv-item">
          <div className="grid size-12 shrink-0 place-items-center">{POWER_ICON[p.id](p.col)}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{p.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{p.blurb}</p></div>
          <button type="button" disabled={s.coins < p.price} className="vv-btn vv-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyPower(p.id)) { sfx("buy"); onChange(); } }}>{price(p.price, s.coins >= p.price)}</button>
        </div>
      ); })}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="vv-item">
          <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="vv-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="vv-btn vv-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · {s.totals.parks.toLocaleString()} cars parked · {s.totals.perfect} perfect · {s.totals.wrecks} rides wrecked</p>
    </div>
  );
}

const SHOW_PAINT = ["#FF4A5A", "#3A8AE8", "#F2D23A", "#2AB89A", "#E8E8F0", "#8A5AE8", "#FF7A3A", "#5AC8E8", "#E87AA8", "#7AC85A", "#C8A858", "#2A3A6A", "#F2F2F2", "#1A9A7A", "#FF3A6A", "#B8C0C8"];
function Garage() {
  const s = useValet();
  return (
    <div>
      <p className="mb-2 text-xs font-bold opacity-75">Every stage you win unlocks a new car for the jobs: the Syndicate stole them all, and they&apos;re coming home.</p>
      <div className="vv-cars">
        {CARS.map((c, i) => { const own = c.unlock <= s.best || s.garage.includes(c.id); return (
          <div key={c.id} className={`vv-car ${own ? "" : "lock"}`}>
            <CarSide def={c} color={SHOW_PAINT[i % SHOW_PAINT.length]} dim={!own} />
            <p className="mt-1 truncate font-extrabold">{own ? null : <Lock className="mr-1 inline size-3.5" />}{c.name}</p>
            <p className="truncate text-xs opacity-75">{own ? c.blurb : `Unlocks at stage ${c.unlock}`}</p>
            <div className="vv-stat"><span>Top {Math.round(c.top * 3.6)} km/h</span><span>Grip {c.grip}</span><span>Armour {c.hp}</span></div>
          </div>
        ); })}
      </div>
    </div>
  );
}

function LandThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const L = LANDS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.72);
    g.addColorStop(0, L.sky[0]); g.addColorStop(0.55, L.sky[1]); g.addColorStop(1, L.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let s = index * 97 + 13; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    if (L.stars > 0) { c.fillStyle = "rgba(255,255,255,.8)"; for (let i = 0; i < 26; i++) c.fillRect(r() * W, r() * H * 0.45, 1, 1); }
    // the moon or the sun
    const sx = W * 0.74, sy = H * (0.18 + (1 - L.discY) * 0.2), sg = c.createRadialGradient(sx, sy, 1, sx, sy, 24); sg.addColorStop(0, L.discCol); sg.addColorStop(0.35, L.discCol + "AA"); sg.addColorStop(1, L.discCol + "00"); c.fillStyle = sg; c.fillRect(sx - 26, sy - 26, 52, 52);
    // far shapes
    c.fillStyle = L.fog; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 6) {
      const k = x / W * 6 + index, y = L.far === "hills" || L.far === "pines" ? Math.sin(k) * 5 + 4 : L.far === "peaks" ? Math.abs(Math.sin(k * 1.4)) * 16 : L.far === "mesas" ? (Math.sin(k) > 0.2 ? 10 : 2) : L.far === "sea" || L.far === "runway" ? 0 : (r() * 18 + 4) * (x % 12 === 0 ? 1 : 0.7);
      c.lineTo(x, H * 0.62 - y);
    }
    c.lineTo(W, H * 0.62); c.closePath(); c.fill(); c.globalAlpha = 1;
    if (L.far === "cranes") { c.strokeStyle = "#FFB03A"; c.lineWidth = 2; for (const x of [30, 110]) { c.beginPath(); c.moveTo(x, H * 0.62); c.lineTo(x, H * 0.28); c.lineTo(x + 26, H * 0.28); c.stroke(); } }
    // the street-front buildings with lit windows and neon
    let x = -4;
    while (x < W) {
      const bw = 16 + r() * 18, bh = (L.tall[0] + r() * (L.tall[1] - L.tall[0])) * 1.6 + 14, top = H * 0.78 - bh;
      c.fillStyle = L.walls[Math.floor(r() * L.walls.length)]; c.fillRect(x, top, bw, bh);
      c.fillStyle = L.roofs[Math.floor(r() * L.roofs.length)]; c.fillRect(x - 1, top - 3, bw + 2, 4);
      for (let wy = top + 5; wy < H * 0.74; wy += 7) for (let wx = x + 3; wx < x + bw - 4; wx += 6) if (r() < (L.night ? 0.6 : 0.3)) { c.fillStyle = L.wins[Math.floor(r() * L.wins.length)]; c.fillRect(wx, wy, 3, 3.5); }
      if (r() < 0.4) { c.fillStyle = L.neon[Math.floor(r() * L.neon.length)]; c.fillRect(x + 3, top + bh * 0.55, bw - 6, 3); }
      x += bw + 2;
    }
    // the street, a curb, the lane dashes, a car in a glowing bay
    c.fillStyle = L.walk; c.fillRect(0, H * 0.78, W, 4); c.fillStyle = L.curb; c.fillRect(0, H * 0.815, W, 2);
    c.fillStyle = L.road; c.fillRect(0, H * 0.83, W, H * 0.17);
    c.fillStyle = L.paint; for (let dx = 4; dx < W; dx += 18) c.fillRect(dx, H * 0.92, 9, 2);
    c.strokeStyle = "#3AE8D8"; c.lineWidth = 2; c.shadowColor = "#3AE8D8"; c.shadowBlur = 8; c.strokeRect(96, H * 0.845, 34, 11); c.shadowBlur = 0;
    c.fillStyle = "#FF4A5A"; c.fillRect(100, H * 0.86, 26, 6); c.fillStyle = "#9AD8F0"; c.fillRect(106, H * 0.845, 12, 4);
    c.fillStyle = "#1A1A22"; c.beginPath(); c.arc(104, H * 0.93, 2.6, 0, Math.PI * 2); c.arc(122, H * 0.93, 2.6, 0, Math.PI * 2); c.fill();
    // a street lamp's pool
    const lg = c.createRadialGradient(40, H * 0.86, 1, 40, H * 0.86, 22); lg.addColorStop(0, L.lamp + "88"); lg.addColorStop(1, L.lamp + "00"); c.fillStyle = lg; c.fillRect(16, H * 0.74, 48, 30);
  }, [index]);
  return <canvas ref={ref} />;
}
function Districts({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_LAND);
  return (
    <div>
      <div className="vv-worlds">
        {LANDS.map((L, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_LAND, stage - 1 - i * STAGES_PER_LAND)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={L.id} className={`vv-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <LandThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{L.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{STAGES_PER_LAND} · {L.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages won! Remix stages never end.` : `Win all ${DESIGNED_STAGES} stages to unlock endless remix stages.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<KeyRound key="i" className="size-5" stroke="#FFC93A" />, "You are Rook, the best valet in Velvet City. The Crusher Syndicate stole the city's cars: walk to each car (follow the gold key), get in, drive it to the glowing bay and stop inside the lines. Hold still until the ring fills."],
        [<SquareParking key="i" className="size-5" stroke="#3AE8D8" />, "Park without a scratch for three stars, dead centre and straight for a PERFECT. The arrows over the car and on the road show the way."],
        [<Siren key="i" className="size-5" stroke="#FF6A3A" />, "Every stage is a shift of jobs: Park It, Tight Squeeze, Night Sneak (stay out of the Crusher Watch searchlights), Car Heist (sneak past the guards on foot), Getaway (wreck the rides on your tail), Rush Hour, Valet Run and a Boss Showdown at the end."],
        [<Bomb key="i" className="size-5" stroke="#FF5A3A" />, "Your roof gun aims and fires by itself. BOMB drops mines, oil, spikes, smoke or an EMP from the boot. POWER opens power-ups: Repair, Shield, Ghost, Slow-Mo, Green Wave, Radar, Magnet and Double Coins."],
        [<Coins key="i" className="size-5" stroke="#FFC93A" />, "Grab coins, crates, hearts, nitro cans and wrenches on the streets; drift for bonus coins. Spend coins in the Shop on roof guns, bombs, power-ups and upgrades. Win stages to unlock new cars."],
        [<HeartIcon key="i" className="size-5" stroke="#FF4A6A" />, "Wreck the car, get busted or run out of time and you lose a heart and try the job again; out of hearts and the stage starts over. You're saved after every job, and the next job and the next stage start by themselves."],
      ].map(([i, t], k) => <div key={k} className="vv-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="vv-btn vv-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="vv-btn vv-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`vv-key ${wide ? "wide" : ""}`}>{k}</span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Walk to the car", phone: <><div className="vv-demo"><Hand className="size-10" stroke="#3AE8D8" /><KeyRound className="size-10" stroke="#FFC93A" /></div><p>Drag on the left half of the screen to walk Rook. Follow the spinning gold key to the job car: walk up to it and Rook hops in (or tap GET IN).</p></>, web: <><div className="vv-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="E" /></div><p>WASD or the arrow keys walk Rook. Follow the spinning gold key to the job car: walk up to it and Rook hops in (or press E).</p></> },
  { title: "Drive and park", phone: <><div className="vv-demo"><ChevronLeft className="size-9" /><ChevronRight className="size-9" /><span className="vv-key wide" style={{ background: "#1AB85A" }}>GAS</span><span className="vv-key wide" style={{ background: "#E8344A" }}>BRAKE</span></div><p>◀ ▶ steer, GAS goes, BRAKE stops and (held) reverses. NITRO for speed, DRIFT for tight turns, CAM for a top view. Stop inside the glowing lines and hold still until the ring fills.</p></>, web: <><div className="vv-demo"><Key k="W" /><Key k="S" /><Key k="A" /><Key k="D" /><Key k="Space" wide /><Key k="Shift" wide /></div><p>W gas, S brake (hold to reverse), A / D steer, Space drift, Shift nitro, C top camera. Stop inside the glowing lines and hold still until the ring fills.</p></> },
  { title: "Jobs, the Watch and bosses", phone: <><p>Keep out of the searchlights on sneak jobs, wreck the Crusher rides on getaways (your roof gun fires by itself), beat the clock in rush hour and take down the boss machine at the end of each stage.</p><p className="flex items-center gap-2"><Bomb className="size-5" stroke="#FF5A3A" />BOMB drops a bomb from the boot; POWER opens your power-ups. You&apos;re saved after every job.</p></>, web: <><p>Keep out of the searchlights on sneak jobs, wreck the Crusher rides on getaways (your roof gun fires by itself), beat the clock in rush hour and take down the boss machine at the end of each stage.</p><p className="flex items-center gap-2"><Bomb className="size-5" stroke="#FF5A3A" />B drops a bomb from the boot, 1–8 fire power-ups, R repairs. Esc pauses. You&apos;re saved after every job.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="vv-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="vv-tutcard vv-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="vv-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="vv-tabs m-0 p-1"><button type="button" className={`vv-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`vv-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="vv-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="vv-tutbody">{phone ? st.phone : st.web}</div>
        <div className="vv-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="vv-btn vv-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="vv-btn vv-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="vv-btn vv-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's go!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
