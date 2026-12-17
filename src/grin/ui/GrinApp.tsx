"use client";
// Grinjack: Backrooms Chase — the screens around the halls. The home over a live walk through the current level (the
// stage card: its level, its floors and their missions, the boss, where you left off), the HUD (health, hearts,
// battery and breath, power-up rings, the mission card with fragment dots or the exit distance, the boss bar, coins,
// the red pulse when he hunts you, the crosshair), the thumb controls (a floating stick under the left thumb, drag on
// the right to look, FIRE that also aims while you drag it, BOMB with a swap chip, SPRINT and the flashlight), mouse
// look with pointer lock on computers, the elevator doors between floors, banners that say "Stage … started!" with no
// pages in between, the Gear locker (light guns, bombs, upgrades), the twelve levels, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Play, HelpCircle, X, Lock, Check, ArrowUp, ArrowDown, Shield, Magnet, Zap, Keyboard, Crosshair, Clover, Coins, Repeat, Sparkles, Flashlight, Footprints, Ear, DoorOpen,
  BatteryMedium, Lightbulb, Gem, Eye, Sun, Snowflake, Ghost, Radar, Hourglass, Skull, Wind, Flame, Target, Rabbit, Map as MapIcon, Heart as HeartIcon, Users, Puzzle, Box, Atom, Orbit, Activity, Hand,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, stageLabel, stageMinutes, MISSION_INFO, DESIGNED_STAGES, type StagePlan } from "../stages";
import { LEVELS } from "../levels";
import { BOMBS, GUNS, MAX_UP, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, gunOf, type GunId, type PowerId, type UpgradeId, type BombId } from "../gear";
import { useGrin, useGrinHydrated, MAX_LIVES, START_LIVES } from "../save";
import { GRIN_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { GRIN_CSS } from "./styles";

type Sheet = "" | "gear" | "levels" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number; tape?: boolean }
interface Elev { id: number; from: number; to: number; stage: number; next: string; stageDone: boolean }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#C8861A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M8.2 10.4c.9-1.2 2.3-1.2 3 0M12.8 10.4c.9-1.2 2.3-1.2 3 0M8 13.6c1.6 2.6 6.4 2.6 8 0" stroke="#A86A0A" strokeWidth="1.5" fill="none" strokeLinecap="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4D6D" : "rgba(255,240,200,.18)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  sprint: <Rabbit className="size-4" stroke={POWER_COLOR.sprint} strokeWidth={2.6} />, ghost: <Ghost className="size-4" stroke={POWER_COLOR.ghost} strokeWidth={2.6} />,
  radar: <Radar className="size-4" stroke={POWER_COLOR.radar} strokeWidth={2.6} />, shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />,
  magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />, double: <Coins className="size-4" stroke={POWER_COLOR.double} strokeWidth={2.6} />,
  stop: <Hourglass className="size-4" stroke={POWER_COLOR.stop} strokeWidth={2.6} />,
};
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const c = { width: size, height: size, stroke: bombOf(id).color, strokeWidth: 2.4 };
  switch (id) {
    case "glow": return <Flame {...c} />;
    case "decoy": return <Box {...c} />;
    case "freeze": return <Snowflake {...c} />;
    case "ward": return <Orbit {...c} />;
    case "nova": return <Sun {...c} />;
    default: return <Sparkles {...c} />;
  }
}
function GunIcon({ id, color, size = 30 }: { id: GunId; color: string; size?: number }) {
  const c = { width: size, height: size, stroke: color, strokeWidth: 2.4 };
  switch (id) {
    case "strobe": return <Zap {...c} />;
    case "beam": return <Target {...c} />;
    case "prism": return <Gem {...c} />;
    case "arc": return <Activity {...c} />;
    case "flare": return <Flame {...c} />;
    case "laser": return <Crosshair {...c} />;
    case "sun": return <Atom {...c} />;
    default: return <Flashlight {...c} />;
  }
}
const KIND_ICON: Record<string, React.ReactNode> = {
  fragments: <Gem className="size-4" stroke="#FFE14A" />, blackout: <Lightbulb className="size-4" stroke="#7AD8FF" />, purge: <Skull className="size-4" stroke="#FF5A7A" />,
  rescue: <Users className="size-4" stroke="#7CFF8A" />, chase: <Footprints className="size-4" stroke="#FF8A3A" />, boss: <Puzzle className="size-4" stroke="#B06AFF" />,
};
const tc = (s: number) => { const m = Math.floor(s / 60), x = Math.floor(s % 60), f = Math.floor((s * 30) % 30); return `${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}:${String(f).padStart(2, "0")}`; };

export default function GrinApp({ slug }: { slug: string; title: string }) {
  const ready = useGrinHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useGrin();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [white, setWhite] = useState(0);
  const [spot, setSpot] = useState(0);
  const [caught, setCaught] = useState(0);
  const [elev, setElev] = useState<Elev | null>(null);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [locked, setLocked] = useState(false);
  const [sprintLock, setSprintLock] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const touchEl = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const lookP = useRef<{ lx: number; ly: number; id: number } | null>(null);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 20000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);
  const [rec, setRec] = useState(0);
  useEffect(() => { if (screen !== "home") return; const t0 = performance.now(); const id = window.setInterval(() => setRec((performance.now() - t0) / 1000), 250); return () => window.clearInterval(id); }, [screen]);

  /** banners wait for each other so "Floor cleared!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2300, tape = false) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, tape }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#fff6dc") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Noclipping into the backrooms"); void audio.preload(UI_SOUNDS); void audio.preload(GRIN_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.name} · ${e.level} · ${e.floors} floors · ~${e.minutes} min${e.remix ? " · Remix" : ""}`, "#FFE14A", 3000, true);
        break;
      }
      case "floor": say(`Floor ${e.no}/${e.of} · ${e.title}`, e.retry > 0 ? `Try again · ${e.hint}` : e.noclip ? `You noclipped into ${e.level}! ${e.hint}` : `${e.name} · ${e.hint}`, e.color, 3000); break;
      case "elevator": setElev({ id: Math.random(), ...e }); break;
      case "floorDone": say("Floor cleared!", `+${e.coins.toLocaleString()} coins · to the elevator`, "#7CFF8A", 1600); break;
      case "stageDone": {
        say(`${e.label} cleared!`, `+${e.coins.toLocaleString()} coins · the next stage starts by itself`, "#FFE14A", 2600, true);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("grinjack_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "exitOpen": say("The exit is open!", e.kind === "chase" ? "Run to the green marker!" : "Follow the green marker to the elevator", "#3AFF8A", 2400); break;
      case "objective": toastIt(e.text, e.color); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "toast": toastIt(e.text, e.color); break;
      case "warn": toastIt(e.text, "#FF9AA8"); break;
      case "hurt": setHurt((h) => h + 1); break;
      case "heart": setHurt((h) => h + 1); say(e.reason, `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · back at the checkpoint`, "#FF5A6A", 2200); break;
      case "outOfHearts": say("Out of hearts!", "The floor starts again with 3 hearts", "#FF5A6A", 2600); break;
      case "spot": setSpot((s) => s + 1); break;
      case "grinAwake": say("Grinjack is awake!", "Listen for his music box · light stuns him · run!", "#C08AFF", 2800); break;
      case "grinSoon": toastIt("Something is winding up…", "#C08AFF"); break;
      case "caught": setCaught((c) => c + 1); break;
      case "boss": say(`${e.name}!`, "Keep your light on him · dodge the red rings · bombs hurt him", "#FF4A6A", 3200); break;
      case "bossPhase": say(`Phase ${e.n + 1}!`, "He's winding up faster", "#FF4A6A", 1800); break;
      case "bossDown": say(`${e.name} unwound!`, "The exit is open", "#FFE14A", 2800, true); break;
      case "checkpoint": toastIt("Checkpoint saved", "#3AFF8A"); break;
      case "flash": setWhite((w) => w + 1); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useGrin.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, floor: s.floor, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire, sens: s.sens,
      gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useGrin.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useGrin.getState().setLives(n),
      onCheckpoint: (stage, floor) => useGrin.getState().checkpoint(stage, floor),
      onTotals: (f, b, p, sec, c) => useGrin.getState().addTotals(f, b, p, sec, c),
    });
    g.touch = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.floor, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useGrin.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.music.pause(); } else { g.start(); g.music.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  // pointer lock on computers
  useEffect(() => {
    const on = () => setLocked(document.pointerLockElement === touchEl.current);
    document.addEventListener("pointerlockchange", on);
    return () => document.removeEventListener("pointerlockchange", on);
  }, []);
  useEffect(() => { if ((screen !== "play" || paused || tut || sheet) && document.pointerLockElement) document.exitPointerLock?.(); }, [screen, paused, tut, sheet]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useGrin.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire, sens: s.sens });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useGrin.getState(); resumed.current = s.floor > 0; g.stage = s.stage; g.floorI = s.floor; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("start"); if (!useGrin.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useGrin.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); setElev(null); if (g) { const s = useGrin.getState(); g.lives = Math.max(1, s.lives); g.load(s.stage, s.floor, "attract"); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this floor", onSelect: () => gameRef.current?.restartFloor() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "gear", label: "Gear locker", onSelect: () => { home(); setSheet("gear"); } },
      { id: "home", label: "Back to the lobby", onSelect: () => home() },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useGrin.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#FFE14A"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- touch and mouse: the left part walks (a floating stick), the rest looks
  const R = 56;
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current; if (!g || screen !== "play") return;
    if (e.pointerType === "mouse") {
      const el = touchEl.current;
      if (el && document.pointerLockElement !== el) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not here: drag to look */ } }
      else if (e.button === 0) g.fireHeld = true;
      else if (e.button === 2) g.useBomb();
      lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId };
      return;
    }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
    const left = e.clientX < window.innerWidth * (window.innerWidth > window.innerHeight ? 0.42 : 0.5);
    if (left && !moveP.current) { moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
    else if (!lookP.current) lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current; if (!g) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === touchEl.current) g.look(e.movementX, e.movementY, true);
      else if (e.buttons) { const L = lookP.current; if (L) { g.look(e.clientX - L.lx, e.clientY - L.ly, true); L.lx = e.clientX; L.ly = e.clientY; } }
      return;
    }
    const m = moveP.current;
    if (m && m.id === e.pointerId) {
      let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
      const l = Math.hypot(dx, dy);
      if (l > R * 1.25) { const k = (l - R * 1.25) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
      const k = Math.min(1, Math.hypot(dx, dy) / R), ang = Math.atan2(dy, dx);
      g.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
      // pushing the stick all the way up runs
      g.sprintHeld = k > 0.96 && -Math.sin(ang) > 0.6;
      setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
      return;
    }
    const L = lookP.current;
    if (L && L.id === e.pointerId) { g.look(e.clientX - L.lx, e.clientY - L.ly, false); L.lx = e.clientX; L.ly = e.clientY; }
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current;
    if (e.pointerType === "mouse" && g && e.button === 0) g.fireHeld = false;
    if (moveP.current?.id === e.pointerId) { moveP.current = null; g?.stick(0, 0); if (g) g.sprintHeld = false; setStick(null); }
    if (lookP.current?.id === e.pointerId) lookP.current = null;
  };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;
  const gun = gunOf(save.gun);
  const dangerO = hud ? Math.min(0.85, hud.danger * (hud.hunted ? 1 : 0.5)) : 0;

  return (
    <div className="gj-root" data-slug={slug}>
      <style>{GRIN_CSS}</style>
      <div ref={host} className="gj-stage" />
      {screen === "play" && <div ref={touchEl} className="gj-touch" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />}

      {screen === "home" && (
        <div className="gj-ui">
          <div className="gj-rec" aria-hidden="true"><i />REC {tc(rec)}</div>
          <div className="gj-home">
            <div className="gj-col">
              <div className="gj-logo" aria-label="Grinjack">
                <span className="a">Grinjack</span>
                <svg className="grin" viewBox="0 0 360 34" aria-hidden="true"><path d="M8 6 Q180 52 352 6" fill="none" stroke="#1a1206" strokeWidth="9" strokeLinecap="round" /><path d="M8 6 Q180 52 352 6" fill="none" stroke="#ffe36a" strokeWidth="4" strokeLinecap="round" />{[40, 80, 120, 160, 200, 240, 280, 320].map((x, i) => <path key={x} d={`M${x} ${10 + Math.sin((i / 7) * Math.PI) * 14} l0 ${i % 2 ? 7 : -7}`} stroke="#ffe36a" strokeWidth="3" strokeLinecap="round" />)}</svg>
                <span className="b">Backrooms Chase</span>
              </div>
              <p className="gj-tag">Find the way out before the grin finds you</p>
            </div>
            <div className="gj-col">
              <StageCard plan={plan} floor={save.floor} />
              <div className="gj-w flex items-center justify-between gap-2 px-1">
                <span className="gj-pill gj-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="gj-pill gj-glass max-w-[46%] truncate"><GunIcon id={gun.id} color={gun.color} size={16} /><span className="truncate">{gun.name}</span></span>
                <span className="gj-pill gj-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="gj-btn gj-cta gj-w py-4" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="gj-display text-[26px]">{save.floor > 0 ? "Resume the stage" : save.stage === 1 ? "Enter the backrooms" : "Next stage"}</span>
              </button>
              <div className="gj-w grid grid-cols-3 gap-2">
                <button type="button" className="gj-btn gj-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("gear"); }}><Flashlight className="size-5" stroke="#FFE14A" />Gear</button>
                <button type="button" className="gj-btn gj-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("levels"); }}><MapIcon className="size-5" stroke="#7AD8FF" />Levels</button>
                <button type="button" className="gj-btn gj-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#C08AFF" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`gj-hud ${cine ? "cine" : ""}`}>
          {hud.blackout && <div className="gj-dark" />}
          <div className={`gj-danger ${dangerO > 0.05 ? "on" : ""}`} style={{ ["--o" as string]: dangerO }} />
          {hurt > 0 && <div key={`hurt${hurt}`} className="gj-flash gj-keep" />}
          {spot > 0 && <div key={`spot${spot}`} className="gj-spot gj-keep">HE SEES YOU</div>}
          <div className="gj-cross" style={{ ["--c" as string]: hud.gunColor }}><i /><i /><i /><i /><b /></div>
          <div className="gj-tl">
            <div className="gj-stat gj-glass edge">
              <div className="gj-row"><HeartIcon className="size-4 shrink-0" stroke="#7CFF8A" strokeWidth={2.6} /><div className="gj-bar hp"><i className={hud.hp < 0.3 ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="gj-row"><BatteryMedium className="size-4 shrink-0" stroke="#FFE14A" strokeWidth={2.6} /><div className="gj-bar bat"><i className={hud.battery < 0.15 ? "low" : ""} style={{ width: `${hud.battery * 100}%` }} /></div></div>
              <div className="gj-row"><Wind className="size-4 shrink-0" stroke="#7AD8FF" strokeWidth={2.6} /><div className="gj-bar sta"><i style={{ width: `${hud.stamina * 100}%` }} /></div></div>
              <div className="gj-hearts">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="gj-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="gj-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,240,200,.2)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="gj-tc">
            <div className="gj-obj gj-glass edge">
              <p className="t"><b>{hud.label}</b> · Floor {hud.floor}/{hud.floors} · <span style={{ color: hud.color }}>{hud.title}</span></p>
              <div className="l">
                {hud.exitOpen ? <span className="gj-exit"><DoorOpen className="size-5" />Exit {hud.exitDist} m</span>
                  : hud.boss ? <span className="inline-flex items-center gap-1.5"><Skull className="size-4" stroke="#FF4A6A" />Beat the boss</span>
                    : hud.kind === "chase" ? <span className="inline-flex items-center gap-1.5"><Footprints className="size-4" stroke="#FF8A3A" />Run to the exit</span>
                      : <span className="inline-flex items-center gap-1.5">{KIND_ICON[hud.kind]}{hud.goal} {hud.got}/{hud.need}</span>}
              </div>
              {!hud.exitOpen && hud.need > 0 && hud.need <= 12 && <div className="gj-dots" style={{ ["--c" as string]: hud.color }}>{Array.from({ length: hud.need }, (_, i) => <i key={i} className={i < hud.got ? "on" : ""} />)}</div>}
            </div>
            {hud.boss && <div className="gj-boss gj-glass"><Skull className="size-4 shrink-0" stroke="#C08AFF" /><span className="max-w-[45%] truncate">{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {hud.hunted ? <span className="gj-hint hot"><Eye className="size-3.5" />He&apos;s hunting you! Run or light him up</span>
              : hud.danger > 0.3 ? <span className="gj-hint"><Ear className="size-3.5" />You hear a music box…</span>
                : hud.battery < 0.12 ? <span className="gj-hint"><BatteryMedium className="size-3.5" />Battery low · find batteries</span> : null}
          </div>
          <div className="gj-tr">
            <span className="gj-pill gj-glass"><CoinIcon />{coins.toLocaleString()}</span>
          </div>
          {touchDevice && (
            <>
              <div className="gj-chips">
                <button type="button" className={`gj-chip ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO FIRE {save.autoFire ? "ON" : "OFF"}</button>
              </div>
              {stick ? (
                <div className="gj-stick" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
                  <div className={`ring ${Math.hypot(stick.dx, stick.dy) > R * 0.93 && stick.dy < -R * 0.55 ? "max" : ""}`} />
                  <div className="knob" style={{ left: R - 25 + stick.dx, top: R - 25 + stick.dy }} />
                </div>
              ) : playing && hud.time < 40 ? <div className="gj-ghoststick">MOVE</div> : null}
              <div className="gj-pad">
                <button type="button" aria-label="Swap bomb" className="gj-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
                <ActBtn cls="gj-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1="#5a3a9a" off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => gameRef.current?.useBomb()}><BombIcon id={hud.bomb} size={30} /></ActBtn>
                <ActBtn cls={`gj-sprint ${sprintLock ? "lock" : ""}`} label="RUN" c1="#2a8ac8" onDown={() => { const g = gameRef.current; if (!g) return; g.sprintToggle = !g.sprintToggle; setSprintLock(g.sprintToggle); }}><Footprints className="size-7" strokeWidth={2.6} /></ActBtn>
                <ActBtn cls="gj-light" label="LIGHT" c1="#8a7a3a" onDown={() => { const g = gameRef.current; if (!g) return; g.flashOn = !g.flashOn; sfx("tap"); }}><Flashlight className="size-5" strokeWidth={2.6} /></ActBtn>
                <FireBtn color={hud.gunColor} onFire={(on) => { if (gameRef.current) gameRef.current.fireHeld = on; }} onLook={(dx, dy) => gameRef.current?.look(dx, dy, false)} />
              </div>
            </>
          )}
          {!touchDevice && playing && !locked && <div className="gj-lockmsg gj-glass">Click to look around</div>}
          {!touchDevice && playing && keysHint && <div className="gj-keys gj-glass">W A S D move · Mouse look · Click fire · Shift run · Q bomb · X swap · F light · Esc pause</div>}
        </div>
      )}
      {white > 0 && <div key={`white${white}`} className="gj-white" />}
      {caught > 0 && screen === "play" && <div key={`caught${caught}`} className="gj-caught"><b>CAUGHT!</b></div>}
      {elev && screen === "play" && (
        <div key={`elev${elev.id}`} className="gj-elev" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setElev((v) => (v?.id === elev.id ? null : v)); }}>
          <div className="door l" /><div className="door r" />
          <div className="panel">
            <ArrowDown className="arrow size-6" stroke="#FF8A3A" strokeWidth={3} />
            <span className="n">{elev.stageDone ? `S${elev.stage}` : `B${elev.to}`}</span>
            <span className="s">{elev.stageDone ? `Stage ${elev.stage} · ${elev.next}` : `Floor ${elev.to} · ${elev.next}`}</span>
          </div>
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="gj-banner" initial={{ opacity: 0, y: -24, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: 0.94 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            {banner.tape ? <div className="gj-tape"><p className="gj-big">{banner.big}</p></div> : <p className="gj-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>}
            {banner.sub && <p className="gj-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="gj-toast gj-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="gj-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="gj-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="gj-display text-[28px]">{sheet === "gear" ? "Gear locker" : sheet === "levels" ? "The twelve levels" : "How to play"}</p>
                <button type="button" aria-label="Close" className="gj-btn gj-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="gj-scroll">
                {sheet === "gear" && <Gear onChange={refreshGear} />}
                {sheet === "levels" && <Levels stage={save.stage} />}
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

/** a round thumb button; BOMB shows its charge ring */
function ActBtn({ cls, label, c1, off, cnt, charge = -1, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; charge?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`gj-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {charge >= 0 && <svg className="chg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${Math.min(1, charge) * 116} 200`} /></svg>}
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}
/** FIRE: hold to shoot; slide the thumb while holding it to aim, like the look area */
function FireBtn({ color, onFire, onLook }: { color: string; onFire: (on: boolean) => void; onLook: (dx: number, dy: number) => void }) {
  const [on, setOn] = useState(false);
  const last = useRef<{ x: number; y: number; id: number } | null>(null);
  const up = (e: React.PointerEvent<HTMLButtonElement>) => { if (last.current?.id !== e.pointerId) return; last.current = null; setOn(false); onFire(false); };
  return (
    <button type="button" aria-label="Fire" className={`gj-act gj-fire ${on ? "on" : ""}`} style={{ ["--b1" as string]: "#d83a4a" }}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); last.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; setOn(true); onFire(true); }}
      onPointerMove={(e) => { const L = last.current; if (!L || L.id !== e.pointerId) return; onLook(e.clientX - L.x, e.clientY - L.y); L.x = e.clientX; L.y = e.clientY; }}
      onPointerUp={up} onPointerCancel={up}>
      <Crosshair className="size-10" strokeWidth={2.4} style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
      <small>FIRE</small>
    </button>
  );
}

function StageCard({ plan, floor }: { plan: StagePlan; floor: number }) {
  return (
    <div className="gj-card gj-glass edge gj-w">
      <div className="flex items-center justify-between gap-2">
        <span className="gj-kicker truncate"><DoorOpen className="size-3.5" />{plan.level.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-bold text-[#f0e2b0]">{stageLabel(plan.n)} · ~{stageMinutes(plan)} min</span>
      </div>
      <p className="gj-display mt-1.5 max-w-full truncate text-[25px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#d8c890]">{plan.floors.length} floors · Boss: {plan.level.boss}</p>
      <div className="gj-floors">{plan.floors.map((f, i) => <span key={i} className={`gj-fchip ${i < floor ? "done" : i === floor ? "now" : ""} ${f.kind === "boss" ? "boss" : ""}`}>{i < floor ? <Check className="size-3" /> : null}{MISSION_INFO[f.kind].title}</span>)}</div>
      {floor > 0 && <p className="mt-2 text-xs font-bold text-[#ffb04a]">Resume: floor {floor + 1} · {plan.floors[floor]?.name} · {plan.floors[floor]?.level.name}</p>}
      <div className="gj-prog"><i style={{ width: `${(floor / plan.floors.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  legs: <Footprints className="size-7" stroke="#FF8A3A" />, lungs: <Wind className="size-7" stroke="#7AD8FF" />, battery: <BatteryMedium className="size-7" stroke="#FFE14A" />, armor: <Shield className="size-7" stroke="#7CFF8A" />,
  light: <Lightbulb className="size-7" stroke="#FFF3B0" />, magnet: <Magnet className="size-7" stroke="#FF4D6D" />, luck: <Clover className="size-7" stroke="#3AFF8A" />, ears: <Ear className="size-7" stroke="#C08AFF" />,
};
function Gear({ onChange }: { onChange: () => void }) {
  const s = useGrin();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`gj-item ${on ? "sel" : ""}`}>
      <div className="gj-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-bold">{name}</p>{line && <p className="text-xs text-[#d8c890]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="gj-btn gj-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="gj-btn gj-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="gj-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`gj-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t === "guns" ? "Light guns" : t === "bombs" ? "Bombs" : "Upgrades"}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.desc, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon id={g.id} color={g.color} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="gj-stats"><span>Power {g.dmg}</span><span>{(1 / g.rate).toFixed(1)}/s</span><span>Range {g.range} m</span><span>Battery {g.cost}</span>{g.splash ? <span>Splash</span> : null}{g.chain ? <span>Chains</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.beam ? <span>Beam</span> : null}{g.pellets > 1 ? <span>{g.pellets} rays</span> : null}<span>Stun {g.stun}</span></div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#d8c890]">You carry every bomb kind you own and swap between them; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.desc, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="gj-stats"><span>Area {b.radius} m</span><span>Recharge {b.recharge}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="gj-item">
          <div className="gj-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-bold">{u.name}</p><p className="text-xs text-[#d8c890]">{u.desc}</p><div className="gj-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="gj-btn gj-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="gj-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF5A6A" />Auto-fire (shoots by itself when a creature is under your crosshair)</span><input type="checkbox" className="size-5 accent-[#e8c84a]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <label className="gj-switch"><span className="flex items-center gap-2"><Hand className="size-5" stroke="#7AD8FF" />Look speed</span><input type="range" min={0.4} max={2.2} step={0.1} value={s.sens} className="w-36 accent-[#e8c84a]" onChange={(e) => { s.setSens(Number(e.target.value)); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#f0e2b0]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.floors.toLocaleString()} floors · {s.bosses} bosses · Best {stageLabel(s.best)}</p>
    </div>
  );
}

/** a one-point view down a hall of the level, in its own colours */
function LevelThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const L = LEVELS[index], W = 176, H = 121; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, cx = W / 2, cy = H * 0.5, vw = 26, vh = 18;
    const poly = (pts: number[], col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); };
    poly([0, 0, W, 0, cx + vw, cy - vh, cx - vw, cy - vh], L.ceilPat === 3 ? "#0a0806" : L.ceil);
    poly([0, H, W, H, cx + vw, cy + vh, cx - vw, cy + vh], L.water > 0 ? L.waterColor : L.floor);
    poly([0, 0, cx - vw, cy - vh, cx - vw, cy + vh, 0, H], L.wall);
    poly([W, 0, cx + vw, cy - vh, cx + vw, cy + vh, W, H], L.wall2);
    // wall stripes and the floor lines
    c.strokeStyle = L.wall2; c.globalAlpha = 0.5; c.lineWidth = 1;
    for (let k = 1; k < 6; k++) { const t = k / 6, x = (cx - vw) * t; c.beginPath(); c.moveTo(x, (cy - vh) * t); c.lineTo(x, H - (H - cy - vh) * t); c.stroke(); c.beginPath(); c.moveTo(W - x, (cy - vh) * t); c.lineTo(W - x, H - (H - cy - vh) * t); c.stroke(); }
    c.strokeStyle = L.floor2; for (let k = 0; k < 5; k++) { const y = cy + vh + (H - cy - vh) * Math.pow(k / 5, 1.6); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.globalAlpha = 1;
    // lamps down the ceiling
    for (let k = 0; k < 4; k++) { const t = Math.pow(0.55, k), w = 30 * t, y = (cy - vh) * (1 - t) + 6 * t; c.fillStyle = k === 2 && L.flicker > 0.4 ? "rgba(255,255,255,.25)" : L.lamp; c.shadowColor = L.lamp; c.shadowBlur = 12 * t; c.fillRect(cx - w / 2, y, w, 5 * t + 1); }
    c.shadowBlur = 0;
    // the fog at the end of the hall
    const g = c.createRadialGradient(cx, cy, 2, cx, cy, 80); g.addColorStop(0, L.fog); g.addColorStop(0.4, L.fog + "cc"); g.addColorStop(1, L.fog + "00");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the grin in the dark
    c.strokeStyle = L.bossColor; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy - 2, 7, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = "#ffe14a"; c.fillRect(cx - 5, cy - 7, 2.4, 2.4); c.fillRect(cx + 3, cy - 7, 2.4, 2.4);
  }, [index]);
  return <canvas ref={ref} />;
}
function Levels({ stage }: { stage: number }) {
  const cur = (Math.min(stage, DESIGNED_STAGES) - 1) % LEVELS.length;
  return (
    <div>
      <div className="gj-levels">
        {LEVELS.map((l, i) => {
          const lock = stage <= i && stage <= DESIGNED_STAGES;
          return (
            <div key={l.id} className={`gj-level ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <LevelThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{l.name}</p><p className="line-clamp-2 text-[11px] font-bold text-[#d8c890]">{lock ? `Opens at stage ${i + 1}` : l.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#f0e2b0]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix stages never end.` : `Each stage goes deeper into a level, and from stage 13 you may noclip into others. After ${DESIGNED_STAGES} stages the remix stages never end.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] font-semibold text-[#fff0c8]">
      {[
        [<DoorOpen key="i" className="size-5" stroke="#3AFF8A" />, "You fell out of the real world into the backrooms: endless yellow halls, flooded pools, dark garages, party rooms and worse. Every floor asks for something, then the exit opens and the elevator takes you down."],
        [<Gem key="i" className="size-5" stroke="#FFE14A" />, "Floors ask you to find glowing fragments, bring the power back with fuses, free explorers stuck in cages, clear out the creatures or just run for it. The last floor of every stage is a boss fight."],
        [<Puzzle key="i" className="size-5" stroke="#C08AFF" />, "Grinjack is a jack-in-the-box who wakes up somewhere on every floor. He hunts you by sight and sound: running and shooting are loud. Shine your light on him to stun him, throw a music-box decoy to lure him away."],
        [<Flashlight key="i" className="size-5" stroke="#FFF3B0" />, "Your light gun runs on battery: hounds, moths, balloons, smilers that live in the dark, crawlers on the ceiling and mannequins that only move when you look away all pop under it. Bombs: flashbangs, glow fire, decoys, freeze, wards and nova."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Collect coins, batteries, almond water, hearts, bomb crates and power-ups (rocket shoes, ghost mode, radar, shield, magnet, double coins and time stop). Coins buy light guns, bombs and upgrades."],
        [<Radar key="i" className="size-5" stroke="#7AD8FF" />, "The map in the corner fills in as you explore. You're saved at the start of every floor, checkpoints catch you on the way, the next floor and stage start by themselves, and after 1200 stages the remix stages never end."],
      ].map(([i, t], k) => <div key={k} className="gj-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="gj-btn gj-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="gj-btn gj-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`gj-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="gj-dpad" style={{ ["--b1" as string]: c }}>{children}<small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Walk and look", phone: <><div className="gj-demo"><Pad c="#8a7a3a" label="MOVE"><Footprints className="size-7" /></Pad><Pad c="#4a3e24" label="LOOK"><Eye className="size-7" /></Pad></div><p>Put your left thumb down anywhere on the left side and slide it to walk; push it all the way up to run. Drag on the right side to look around.</p></>, web: <><div className="gj-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Shift" wide /></div><p>Click the game to look with the mouse. W A S D walk, Shift runs (it uses your breath), F switches your flashlight, Esc pauses.</p></> },
  { title: "Light gun and bombs", phone: <><div className="gj-demo"><Pad c="#d83a4a" label="FIRE"><Crosshair className="size-7" /></Pad><Pad c="#5a3a9a" label="BOMB"><Sparkles className="size-7" /></Pad><Pad c="#3a3020" label="SWAP"><Repeat className="size-6" /></Pad></div><p>Auto-fire shoots when a creature is under your crosshair. Hold FIRE and slide it to aim while shooting. BOMB throws your bomb and SWAP changes the kind.</p></>, web: <><div className="gj-demo"><Key k="Click" wide /><Key k="Q" /><Key k="X" /></div><p>Click or hold to fire your light gun; it uses battery, so pick up batteries. Q (or right-click) throws a bomb and X swaps the kind.</p></> },
  { title: "Grinjack is coming", phone: <><div className="gj-demo"><Puzzle className="size-10" stroke="#C08AFF" /><Ear className="size-8" stroke="#FFE14A" /></div><p>He wakes up somewhere on every floor. When you hear his music box, he&apos;s close. Light stuns him, a flashbang stops him cold, and he loses you if you break his line of sight.</p></>, web: <><div className="gj-demo"><Puzzle className="size-10" stroke="#C08AFF" /><Ear className="size-8" stroke="#FFE14A" /></div><p>He wakes up somewhere on every floor. When you hear his music box, he&apos;s close. Light stuns him, a flashbang stops him cold, and he loses you if you break his line of sight.</p></> },
  { title: "Floors and stages", phone: <><p>Do what the floor asks, then follow the green marker to the exit. The elevator takes you down and the next floor starts by itself. You&apos;re saved at every floor.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4D6D" />If he catches you, you lose a heart and wake at the last checkpoint.</p></>, web: <><p>Do what the floor asks, then follow the green marker to the exit. The elevator takes you down and the next floor starts by itself. You&apos;re saved at every floor.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4D6D" />If he catches you, you lose a heart and wake at the last checkpoint.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="gj-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="gj-tutcard gj-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="gj-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="gj-tabs m-0 p-1"><button type="button" className={`gj-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`gj-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="gj-display mt-3 text-[28px] leading-tight">{st.title}</p>
        <div className="gj-tutbody">{phone ? st.phone : st.web}</div>
        <div className="gj-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="gj-btn gj-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="gj-btn gj-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="gj-btn gj-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's go!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
