"use client";
// Thunderback: the screens around the rampage — the home over the live 3D city (the camera circles your silverback at the
// saved checkpoint behind a mission card: the stage, the city, its codename, its sectors, where you left off), the HUD
// (hearts and health, the sector card with its objective and progress, the titan's bar, coins, gems, the combo, running
// powers, damage arrows), thumb controls (a move stick on the left, drag on the right to turn the camera, SMASH, JUMP,
// GRAB / THROW, FIRE, BOMB, ROAR, POWER, CAM), mouse and keys on computers, the banners for "Stage … started!", every
// sector, waves, titans and the stage win with no pages in between, and the sheets: Shop (gauntlets, bombs, powers,
// upgrades), Apes, the twelve cities, setup and help.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Map as MapIcon, Play, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Sparkles, Crosshair, Skull, ShoppingBag, Flame, Keyboard, Hourglass,
  Heart as HeartIcon, Info, Users, Settings as SettingsIcon, Target, Gauge, Dumbbell, Coins, Building2, Truck, Crown, RadioTower, Swords, Hand,
  ArrowBigUp, Megaphone, Video, Banana, CloudLightning, Maximize2, Rocket, Orbit, Mountain, Snowflake, ScanEye, Sun, Waves, Wind,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { PER_REGION, STAGES, stagePlan, type SectorKind, type StagePlan } from "../stages";
import { APES, BOMBS, BOSSES, GAUNTS, MAX_UP, POWERS, REGIONS, UPGRADES, apeById, bombById, gauntById, heartsMax, upCost, type ApeDef, type GauntDef, type PowerId, type RegionDef, type UpgradeId } from "../data";
import { useThunder, useThunderHydrated } from "../save";
import { THUNDER_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { THUNDER_CSS } from "./styles";

type Sheet = "" | "shop" | "apes" | "cities" | "settings" | "help";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string; ms: number }

const SEC: Record<SectorKind, { title: string; col: string; icon: (c?: string) => React.ReactNode }> = {
  rampage: { title: "Rampage", col: "#FFC23A", icon: (c) => <Building2 className="size-3.5" stroke={c ?? "currentColor"} /> },
  army: { title: "Army Clash", col: "#FF8A3A", icon: (c) => <Swords className="size-3.5" stroke={c ?? "currentColor"} /> },
  crown: { title: "Crown Topple", col: "#FFE07A", icon: (c) => <Crown className="size-3.5" stroke={c ?? "currentColor"} /> },
  convoy: { title: "Gem Convoy", col: "#5AE8FF", icon: (c) => <Truck className="size-3.5" stroke={c ?? "currentColor"} /> },
  siege: { title: "Tower Siege", col: "#B07AFF", icon: (c) => <RadioTower className="size-3.5" stroke={c ?? "currentColor"} /> },
  boss: { title: "Titan Fight", col: "#FF4A3A", icon: (c) => <Skull className="size-3.5" stroke={c ?? "currentColor"} /> },
};
const POWER_ICON: Record<PowerId, (c: string, cls?: string) => React.ReactNode> = {
  rage: (c, k = "size-5") => <Flame className={k} stroke={c} strokeWidth={2.6} />, clap: (c, k = "size-5") => <Waves className={k} stroke={c} strokeWidth={2.6} />,
  hide: (c, k = "size-5") => <Shield className={k} stroke={c} strokeWidth={2.6} />, storm: (c, k = "size-5") => <CloudLightning className={k} stroke={c} strokeWidth={2.6} />,
  feast: (c, k = "size-5") => <Banana className={k} stroke={c} strokeWidth={2.6} />, magnet: (c, k = "size-5") => <Magnet className={k} stroke={c} strokeWidth={2.6} />,
  titan: (c, k = "size-5") => <Maximize2 className={k} stroke={c} strokeWidth={2.6} />, slowmo: (c, k = "size-5") => <Hourglass className={k} stroke={c} strokeWidth={2.6} />,
};
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  health: <HeartIcon className="size-8" stroke="#7AF29A" />, hearts: <HeartIcon className="size-8" stroke="#FF4A5A" />, power: <Dumbbell className="size-8" stroke="#FF8A3A" />,
  smash: <Waves className="size-8" stroke="#3AD8FF" />, speed: <Gauge className="size-8" stroke="#FFC23A" />, throw: <Truck className="size-8" stroke="#FFB02A" />,
  gaunt: <Zap className="size-8" stroke="#5AE8FF" />, armor: <Shield className="size-8" stroke="#C8D0DA" />, magnet: <Magnet className="size-8" stroke="#FFB02A" />, roar: <Megaphone className="size-8" stroke="#FF5A2A" />,
};

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#E8A010" /><circle cx="12" cy="12" r="7.5" fill="#FFD23A" /><path d="M13 5.5l-4.5 7h3l-1 6 4.5-7h-3z" fill="#E8A010" /></svg>;
}
function GemIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 7-8 13-8-13z" fill="#5AE8FF" /><path d="M12 2l8 7H4z" fill="#C0F6FF" /><path d="M12 2v20M4 9h16" stroke="#1A5A8A" strokeWidth="1.2" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.4-9.2C1.2 8.4 3.3 4.5 7 4.5c2.1 0 3.6 1.2 5 2.9 1.4-1.7 2.9-2.9 5-2.9 3.7 0 5.8 3.9 4.4 7.3C19.5 16.4 12 21 12 21z" fill={on ? "#FF4A5A" : "rgba(255,255,255,.14)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** the logo's crest: a fist in a ring of lightning */
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="tbc1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFE07A" /><stop offset="1" stopColor="#FF7A1A" /></linearGradient>
        <linearGradient id="tbc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7AE0FF" /><stop offset="1" stopColor="#2A5AD8" /></linearGradient>
      </defs>
      <g className="spin" opacity=".9">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M100 4l7 14h-5l6 12-12-14h5z" fill={i % 2 ? "#3AD8FF" : "#FFC23A"} transform={`rotate(${i * 30} 100 100)`} />)}</g>
      <circle cx="100" cy="100" r="70" fill="#0A0F1C" opacity=".88" />
      <circle cx="100" cy="100" r="62" fill="none" stroke="url(#tbc2)" strokeWidth="5" />
      <path d="M70 92c0-10 7-16 15-16h30c9 0 16 7 16 16v20c0 14-11 26-26 26H96c-14 0-26-11-26-26z" fill="url(#tbc2)" stroke="#0A0F1C" strokeWidth="5" />
      <path d="M78 76v-8c0-5 4-8 8-8s8 3 8 8v8M94 74v-10c0-5 4-8 8-8s8 3 8 8v10M110 76v-8c0-5 4-8 8-8s8 3 8 8v10" fill="#3A6AE8" stroke="#0A0F1C" strokeWidth="5" />
      <path d="M108 84l-16 24h12l-6 22 20-28h-12l8-18z" fill="url(#tbc1)" stroke="#0A0F1C" strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}
function GauntMark({ g, big = false }: { g: GauntDef; big?: boolean }) {
  const c = big ? "size-8" : "size-4 shrink-0";
  return g.kind === "rocket" ? (g.id === "nova" ? <Orbit className={c} stroke={g.color} strokeWidth={2.4} /> : <Rocket className={c} stroke={g.color} strokeWidth={2.4} />)
    : g.kind === "lob" ? (g.id === "banana" ? <Banana className={c} stroke={g.color} strokeWidth={2.4} /> : <Mountain className={c} stroke={g.color} strokeWidth={2.4} />)
    : g.kind === "chain" ? <CloudLightning className={c} stroke={g.color} strokeWidth={2.4} /> : g.kind === "beam" ? <ScanEye className={c} stroke={g.color} strokeWidth={2.4} />
    : g.kind === "gatling" ? <Wind className={c} stroke={g.color} strokeWidth={2.4} /> : g.id === "frost" ? <Snowflake className={c} stroke={g.color} strokeWidth={2.4} />
    : g.id === "magma" ? <Flame className={c} stroke={g.color} strokeWidth={2.4} /> : <Zap className={c} stroke={g.color} strokeWidth={2.4} />;
}
/** a portrait of a silverback from its colours: the crested head, brow, muzzle and glowing eyes */
function ApeFace({ a, dim = false }: { a: ApeDef; dim?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" style={dim ? { filter: "grayscale(1) brightness(.55)" } : undefined}>
      <ellipse cx="50" cy="94" rx="34" ry="4" fill="rgba(0,0,0,.35)" />
      <path d="M10 96c2-22 16-34 40-34s38 12 40 34z" fill={a.fur} />
      <path d="M26 96c2-14 10-22 24-22s22 8 24 22z" fill={a.back} opacity=".85" />
      <ellipse cx="50" cy="42" rx="30" ry="32" fill={a.fur} stroke="#0A0F1C" strokeWidth="2.5" />
      <path d="M30 22c6-12 34-12 40 0-6-4-34-4-40 0z" fill={a.fur2} />
      <ellipse cx="22" cy="44" rx="6" ry="8" fill={a.skin} /><ellipse cx="78" cy="44" rx="6" ry="8" fill={a.skin} />
      <path d="M28 40c4-6 40-6 44 0v18c0 12-10 20-22 20S28 70 28 58z" fill={a.skin} />
      <path d="M26 38c6-6 42-6 48 0-4 4-44 4-48 0z" fill={a.fur2} stroke="#0A0F1C" strokeWidth="2" />
      <ellipse cx="39" cy="45" rx="5" ry="4" fill="#0A0F1C" /><ellipse cx="61" cy="45" rx="5" ry="4" fill="#0A0F1C" />
      <circle cx="40" cy="45" r="2.2" fill={a.eye} /><circle cx="62" cy="45" r="2.2" fill={a.eye} />
      <ellipse cx="50" cy="62" rx="14" ry="10" fill={a.skin} stroke="#0A0F1C" strokeWidth="1.5" />
      <ellipse cx="45" cy="58" rx="2.4" ry="2" fill="#0A0F1C" /><ellipse cx="55" cy="58" rx="2.4" ry="2" fill="#0A0F1C" />
      <path d="M42 67c4 3 12 3 16 0" stroke="#0A0F1C" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="20" y="84" width="60" height="6" rx="3" fill={a.gaunt} /><rect x="30" y="85.5" width="40" height="3" rx="1.5" fill={a.glow} />
    </svg>
  );
}

export default function ThunderApp({ slug }: { slug: string; title: string }) {
  const ready = useThunderHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useThunder();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [flash, setFlash] = useState<{ n: number; color: string }>({ n: 0, color: "" });
  const [white, setWhite] = useState(0);
  const [tray, setTray] = useState(false);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [dmg, setDmg] = useState<{ n: number; rot: number }[]>([]);
  const [streak, setStreak] = useState<{ n: number; text: string } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  const [portrait, setPortrait] = useState(false);
  const [gameReady, setGameReady] = useState(false);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 24000); return () => window.clearTimeout(t); }, [screen]);
  useEffect(() => { const on = () => setPortrait(window.innerHeight > window.innerWidth * 1.15); on(); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);

  /** banners queue behind each other so "Stage started" and the first sector never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000, kick?: string) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, kick }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#F2F6FF") => { if (!text) return; const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Waking the silverback"); void audio.preload(UI_SOUNDS); void audio.preload(THUNDER_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current || e.resumed; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.codename}${e.twist ? ` · ${e.twist}` : ""}${back && e.sector > 0 ? ` · sector ${e.sector + 1}` : ""}`, "#FFC23A", 2600, e.region);
        break;
      }
      case "sector": {
        const S = SEC[e.kind];
        if (e.kind === "boss") say(`Final sector: ${S.title}`, e.hint, S.col, 2400, e.name);
        else say(e.name, `${S.title} · ${e.hint}`, S.col, 2300, `Sector ${e.i + 1} of ${e.n}`);
        break;
      }
      case "wave": say(`Wave ${e.n} of ${e.of}`, "The robot army is coming", "#FF8A3A", 1500); break;
      case "sectorClear": say("Sector clear!", `+${e.coins} coins · the energy gate is opening`, "#7AF29A", 1800, e.name); break;
      case "stageClear": {
        say(`${e.label} cleared!`, `+${e.coins.toLocaleString()} coins · +${e.gems} gems · the next city is coming`, "#FFD23A", 2800, "City smashed");
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("thunder_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "region": setWhite((n) => n + 1); say(e.name, e.blurb, "#7AE0FF", 3000, "A new city"); break;
      case "boss": say(`${e.name}!`, e.title, "#FF6A4A", 2600, "Titan incoming"); break;
      case "bossDown": say(`${e.name} is down!`, `+${e.coins.toLocaleString()} coins`, "#FFD23A", 2400); break;
      case "enrage": toastIt(`${e.name} is enraged!`, "#FFD23A"); break;
      case "crown": toastIt(e.left > 0 ? `Crown toppled! ${e.left} to go` : "Every crown toppled!", "#FFE07A"); break;
      case "died": say(e.hearts > 0 ? "Knocked down!" : "Out of hearts!", e.hearts > 0 ? `${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left · back at the sector gate` : "The sector starts again with full hearts", "#FF6A5A", 2200); break;
      case "respawn": case "outOfHearts": break;
      case "hurt": setDmg((d) => [...d.slice(-3), { n: Math.random(), rot: e.ang }]); break;
      case "power": { const p = POWERS.find((q) => q.id === e.id)!; toastIt(`${p.name}!`, p.color); break; }
      case "streak": { const id = Math.random(); setStreak({ n: id, text: e.text }); window.setTimeout(() => setStreak((s) => (s?.n === id ? null : s)), 1300); break; }
      case "toast": toastIt(e.text, e.tone === "bad" ? "#FF6A5A" : e.tone === "good" ? "#7AF29A" : "#F2F6FF"); break;
      case "flash": setFlash((f) => ({ n: f.n + 1, color: `${e.color}88` })); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useThunder.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, sector: s.sector, ape: s.ape, gaunt: s.gaunt, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades },
      hearts: Math.max(1, s.hearts), coins: s.coins, gems: s.gems, settings: { ...s.settings }, touch,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useThunder.getState().setCoins(coinsRef.current); }, 900); },
      onGems: (n) => useThunder.getState().setGems(n),
      onHearts: (n) => useThunder.getState().setHearts(n),
      onBombs: (b) => useThunder.getState().setBombs(b),
      onPowers: (p) => useThunder.getState().setPowers(p),
      onCheckpoint: (stage, sector) => useThunder.getState().checkpoint(stage, sector),
      onTotals: (t) => useThunder.getState().addTotals(t),
    });
    gameRef.current = g;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __thunder: Game }).__thunder = g;
    g.attract(s.stage, s.sector);
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useThunder.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  useEffect(() => { gameRef.current?.setPaused(paused || !!tut); }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { gameRef.current?.setSettings({ ...save.settings }); }, [save.settings]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useThunder.getState(), g = gameRef.current; if (!g) return;
    g.setApe(s.ape); g.setGaunt(s.gaunt); g.setBomb(s.bomb);
    g.setLoadout({ bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades }, coins: s.coins, gems: s.gems, hearts: Math.max(1, s.hearts) }); coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useThunder.getState(); resumed.current = s.sector > 0;
    g.attract(s.stage, s.sector);
    g.play(s.sector > 0);
    resumed.current = false;
  }, [refreshGear]);
  const play = useCallback(() => { sfx("start"); if (!useThunder.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useThunder.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => {
    const g = gameRef.current; setScreen("home"); setTray(false);
    if (g) { const s = useThunder.getState(); g.attract(s.stage, s.sector); }
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this sector", icon: "🔄", onSelect: () => { gameRef.current?.restartSector(); } },
      { id: "shop", label: "Shop & Apes", icon: "🛒", onSelect: () => { home(); setSheet("shop"); } },
      { id: "home", label: "Mission menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);
  const firePower = useCallback((id: PowerId) => {
    const g = gameRef.current; if (!g) return;
    if (g.usePower(id)) setTray(false);
    else { sfx("tap", { rate: 0.7 }); toastIt("None left: get more in the Shop", "#FF6A5A"); }
  }, [toastIt]);
  const nextPower = useCallback(() => {
    const s = useThunder.getState(), p = POWERS.find((q) => (s.powers[q.id] ?? 0) > 0);
    if (!p) { toastIt("No stored powers: get more in the Shop", "#FF6A5A"); return; }
    gameRef.current?.usePower(p.id);
  }, [toastIt]);
  const cycleBomb = useCallback(() => {
    const s = useThunder.getState(), order = BOMBS.filter((b) => (s.bombs[b.id] ?? 0) > 0); if (!order.length) return;
    const cur = order.findIndex((b) => b.id === s.bomb), nx = order[(cur + 1) % order.length];
    s.useBomb(nx.id); gameRef.current?.setBomb(nx.id); toastIt(`Bomb: ${nx.name}`, "#FFB03A");
  }, [toastIt]);
  const toggleCam = useCallback(() => { const s = useThunder.getState(); s.setSettings({ far: !s.settings.far }); sfx("tap"); }, []);

  // ---------------------------------------------------------------- mouse and keys (computers)
  const sheetRef = useRef<Sheet>("");
  useEffect(() => { sheetRef.current = sheet; }, [sheet]);
  useEffect(() => {
    if (screen !== "play" || touch) return;
    const el = root.current; if (!el) return;
    const keys = new Set<string>();
    const moveFromKeys = () => {
      const g = gameRef.current; if (!g) return;
      const x = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      const y = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      g.setMove(x, y);
    };
    let drag = false, lx = 0, ly = 0, moved = 0;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".tb-noaim,button")) return;
      drag = true; lx = e.clientX; ly = e.clientY; moved = 0;
      if (e.button === 2) gameRef.current?.setFire(true);
    };
    const move = (e: PointerEvent) => { if (!drag || e.pointerType !== "mouse") return; const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); gameRef.current?.look(dx * 1.4, dy * 1.4); lx = e.clientX; ly = e.clientY; };
    const up = (e: PointerEvent) => { if (!drag) return; drag = false; if (e.button === 0 && moved < 8) gameRef.current?.smash(); if (e.button === 2) gameRef.current?.setFire(false); };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); moveFromKeys(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (k === " ") e.preventDefault();
      if (k === "f") { g.setFire(true); return; }
      if (e.repeat) return;
      if (k === " ") g.jump();
      else if (k === "j" || k === "enter") g.smash();
      else if (k === "e") g.grab();
      else if (k === "g") g.throwBomb();
      else if (k === "r") g.roar();
      else if (k === "q") nextPower();
      else if (k === "x") cycleBomb();
      else if (k === "c") toggleCam();
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (keys.delete(k)) moveFromKeys(); if (k === "f") gameRef.current?.setFire(false); };
    const blur = () => { keys.clear(); gameRef.current?.setMove(0, 0); gameRef.current?.setFire(false); };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); el.addEventListener("contextmenu", ctx);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", blur);
    return () => {
      el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); el.removeEventListener("contextmenu", ctx);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", blur);
      gameRef.current?.setFire(false); gameRef.current?.setMove(0, 0);
    };
  }, [screen, touch, nextPower, cycleBomb, toggleCam]);

  // ---------------------------------------------------------------- thumbs (phones and tablets)
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [fireOn, setFireOn] = useState(false);
  useEffect(() => {
    if (screen !== "play" || !touch) return;
    const el = root.current; if (!el) return;
    let stickId = -1, lookId = -1, ox = 0, oy = 0, lx = 0, ly = 0;
    const R = 54;
    const down = (e: PointerEvent) => {
      if (sheetRef.current || (e.target as HTMLElement).closest(".tb-rb,.tb-noaim,button")) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < r.width * 0.45 && stickId === -1) { stickId = e.pointerId; ox = x; oy = y; setStick({ x, y, kx: 0, ky: 0 }); }
      else if (lookId === -1) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    };
    const move = (e: PointerEvent) => {
      const g = gameRef.current; if (!g) return;
      if (e.pointerId === stickId) {
        const r = el.getBoundingClientRect(); let dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy; const L = Math.hypot(dx, dy);
        if (L > R) { dx = dx / L * R; dy = dy / L * R; }
        g.setMove(dx / R, -dy / R);
        setStick({ x: ox, y: oy, kx: dx, ky: dy });
      } else if (e.pointerId === lookId) { g.look((e.clientX - lx) * 1.6, (e.clientY - ly) * 1.6); lx = e.clientX; ly = e.clientY; }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === stickId) { stickId = -1; gameRef.current?.setMove(0, 0); setStick(null); }
      if (e.pointerId === lookId) lookId = -1;
    };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); gameRef.current?.setMove(0, 0); };
  }, [screen, touch]);
  const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };
  const fireDown = (e: React.PointerEvent) => { stop(e); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); setFireOn(true); gameRef.current?.setFire(true); };
  const fireUp = () => { setFireOn(false); gameRef.current?.setFire(false); };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && !!hud;
  const cine = playing && (hud.mode === "cine" || hud.mode === "clear" || hud.mode === "dead");
  const live = playing && hud.mode === "play";
  const bombsLeft = save.bombs[save.bomb] ?? 0, anyBombs = BOMBS.reduce((a, b) => a + (save.bombs[b.id] ?? 0), 0);
  const powerCount = POWERS.reduce((a, p) => a + (save.powers[p.id] ?? 0), 0);
  const heartCap = heartsMax(save.upgrades.hearts), hearts = hud?.hearts ?? save.hearts;
  const scol = hud ? SEC[hud.secKind].col : "#3AD8FF";
  const g1 = gauntById(save.gaunt);
  const roarP = hud ? Math.max(0, Math.min(1, hud.roar)) : 1;

  return (
    <div ref={root} className={`tb-root ${touch ? "tb-touch" : ""}`} data-slug={slug}>
      <style>{THUNDER_CSS}</style>
      <div ref={host} className="tb-stage" />
      <div className={`tb-bars ${cine ? "on" : ""}`} />
      {white > 0 && <div key={`w${white}`} className="tb-white" />}

      {screen === "home" && (
        <div className="tb-ui">
          <div className="tb-home">
            <div className="flex flex-col items-center">
              <div className="tb-logo" aria-label="Thunderback"><Crest /><span className="a">THUNDER<i>BACK</i></span></div>
              <p className="tb-tag">Smash · Throw · Roar through the robot cities</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <MissionCard plan={plan} sector={save.sector} />
              <div className="flex w-[min(480px,100%)] items-center justify-between gap-2 px-1">
                <span className="tb-pill tb-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="tb-pill tb-glass"><GemIcon />{save.gems}</span>
                <span className="tb-pill tb-glass max-w-[40%]"><GauntMark g={g1} /><span className="truncate">{g1.name}</span></span>
                <span className="tb-pill tb-glass"><Heart size={16} />{Math.max(1, save.hearts)}/{heartCap}</span>
              </div>
              <button type="button" className="tb-btn tb-cta w-[min(480px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="tb-display">{save.sector > 0 ? `Resume sector ${save.sector + 1}` : save.stage === 1 ? "Rampage!" : `Play stage ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(480px,100%)] grid-cols-5 gap-2">
                <button type="button" className="tb-btn tb-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" stroke="#FFC23A" /> Shop</button>
                <button type="button" className="tb-btn tb-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("apes"); }}><Users className="size-5" stroke="#3AD8FF" /> Apes</button>
                <button type="button" className="tb-btn tb-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("cities"); }}><MapIcon className="size-5" stroke="#FFE07A" /> Cities</button>
                <button type="button" className="tb-btn tb-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("settings"); }}><SettingsIcon className="size-5" stroke="#B07AFF" /> Setup</button>
                <button type="button" className="tb-btn tb-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("help"); }}><Info className="size-5" stroke="#FF8A3A" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {playing && (
        <div className={`tb-hud ${cine ? "tb-cine" : ""}`}>
          {hud.rage && live && <div className="tb-rage" />}
          {dmg.map((d) => <div key={`d${d.n}`} className="tb-dmg" style={{ transform: `rotate(${d.rot}deg)` }}><i /></div>)}
          {flash.n > 0 && <div key={`f${flash.n}`} className="tb-flash" style={{ ["--fc" as string]: flash.color }} />}
          <div className="tb-tl">
            <div className="tb-hearts tb-glass">{Array.from({ length: hud.heartCap }, (_, i) => <Heart key={i} size={15} on={i < hearts} />)}</div>
            <div className={`tb-hp tb-glass ${hud.hp < hud.hpMax * 0.3 ? "low" : ""}`}><HeartIcon className="size-3.5" stroke="#7AF29A" /><div className="b"><i style={{ width: `${(hud.hp / hud.hpMax) * 100}%` }} /></div><span>{Math.ceil(hud.hp)}</span></div>
            {touch && <span className="tb-stg tb-glass">{hud.gauntName} · {Math.floor(hud.ammo)}/{hud.ammoMax}</span>}
            <span className="tb-stg tb-glass">{hud.label} · {hud.region}</span>
          </div>
          <div className="tb-tc tb-keep">
            {hud.boss ? (
              <div className={`tb-boss tb-glass ${hud.boss.rage ? "rage" : ""}`}><Skull className="size-3.5" stroke="#FF4A3A" /><span className="truncate">{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} /></div></div>
            ) : (
              <div className="tb-obj tb-glass">
                <p className="t" style={{ color: scol }}>Sector {hud.secI + 1}/{hud.secN} · {SEC[hud.secKind].title}</p>
                <p className="l">{hud.objective}</p>
                <div className="bar"><i style={{ width: `${Math.max(0, Math.min(1, hud.progress)) * 100}%` }} /></div>
              </div>
            )}
            <div className="tb-dots" style={{ ["--c" as string]: scol }}>{Array.from({ length: hud.secN }, (_, i) => <i key={i} className={`${i < hud.secI ? "done" : i === hud.secI ? "now" : ""} ${i === hud.secN - 1 && i !== hud.secI ? "boss" : ""}`} />)}</div>
          </div>
          <div className="tb-tr">
            <span className="tb-pill tb-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="tb-pill tb-glass"><GemIcon size={16} />{hud.gems}</span>
            {hud.powers.length > 0 && (
              <div className="tb-armed">
                {hud.powers.map((p) => { const d = POWERS.find((q) => q.id === p.id)!; return <span key={p.id} style={{ ["--c" as string]: d.color, ["--f" as string]: `${(p.t / Math.max(0.1, p.dur)) * 100}%` }} title={d.name}>{POWER_ICON[p.id](d.color, "size-4")}</span>; })}
              </div>
            )}
          </div>
          {live && hud.combo >= 3 && <div className="tb-combo">x{hud.combo}<small>SMASH COMBO</small></div>}
          {streak && <motion.div key={`s${streak.n}`} className="tb-streak" initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>{streak.text}</motion.div>}

          {!touch && live && (
            <div className="tb-gun tb-glass">
              <GauntMark g={gauntById(hud.gaunt)} big />
              <div>
                <p className="n">{hud.gauntName}</p>
                <p className={`a ${hud.ammo < hud.ammoMax * 0.2 ? "low" : ""}`}>{Math.floor(hud.ammo)}<small>/{hud.ammoMax}</small></p>
              </div>
              <div className="ml-2 flex flex-col items-center text-xs font-black"><Bomb className="size-5" stroke={bombById(hud.bomb).color} /><span>{anyBombs} · G</span></div>
              <div className="flex flex-col items-center text-xs font-black"><Megaphone className="size-5" stroke={roarP >= 1 ? "#FFC23A" : "#5A6A84"} /><span>{roarP >= 1 ? "R" : `${Math.round(roarP * 100)}%`}</span></div>
              <div className="flex flex-col items-center text-xs font-black"><Sparkles className="size-5" stroke="#B07AFF" /><span>{powerCount} · Q</span></div>
            </div>
          )}
          {!touch && keysHint && live && <div className="tb-keys tb-glass">WASD move · drag to turn · click SMASH (in the air: ground slam) · Space jump ×2 · E grab / throw a car · right-click or F fire · G bomb · X bomb type · R roar · Q power · C camera · Esc pause</div>}

          {touch && live && (
            <>
              {stick ? <div className="tb-stick" style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div> : <div className="tb-stickhint">MOVE</div>}
              {portrait && <div className="tb-rotate tb-glass">Turn your phone sideways for the widest view</div>}
              <div className="tb-pad" style={{ position: "absolute", right: "var(--safe-right)", bottom: "var(--safe-bottom)", width: 270, height: 250, pointerEvents: "none", transform: portrait ? "scale(.86)" : undefined, transformOrigin: "bottom right" }}>
                <div className="tb-rb smash" style={{ right: 18, bottom: 24, width: 92, height: 92 }} onPointerDown={(e) => { stop(e); gameRef.current?.smash(); }}>
                  <span className="ic"><Hand className="size-9" strokeWidth={2.6} /></span><small>{hud.holding ? "THROW" : "SMASH"}</small>
                </div>
                <div className="tb-rb" style={{ right: 126, bottom: 12, width: 62, height: 62, ["--b1" as string]: "#2A7AD8" }} onPointerDown={(e) => { stop(e); gameRef.current?.jump(); }}><span className="ic"><ArrowBigUp className="size-7" /></span><small>JUMP</small></div>
                <div className={`tb-rb ${hud.holding ? "on" : ""}`} style={{ right: 200, bottom: 14, width: 56, height: 56, ["--b1" as string]: "#C8760A" }} onPointerDown={(e) => { stop(e); gameRef.current?.grab(); }}><span className="ic"><Truck className="size-6" /></span><small>{hud.holding ? "THROW" : "GRAB"}</small></div>
                <div className={`tb-rb ${fireOn ? "on" : ""}`} style={{ right: 28, bottom: 132, width: 60, height: 60, ["--b1" as string]: "#1E8AC8" }} onPointerDown={fireDown} onPointerUp={fireUp} onPointerCancel={fireUp}><span className="ic"><Crosshair className="size-6" /></span><small>FIRE</small><b className="cnt">{Math.floor(hud.ammo)}</b></div>
                <div className={`tb-rb ${anyBombs <= 0 ? "off" : ""}`} style={{ right: 102, bottom: 92, width: 52, height: 52, ["--b1" as string]: "#E8541A" }} onPointerDown={(e) => { stop(e); gameRef.current?.throwBomb(); }}><span className="ic"><Bomb className="size-6" /></span><small>BOMB</small><b className="cnt">{bombsLeft > 0 ? bombsLeft : anyBombs}</b></div>
                <div className={`tb-rb ${roarP >= 1 ? "ready" : "off"}`} style={{ right: 176, bottom: 88, width: 54, height: 54, ["--b1" as string]: "#FF7A1A", ["--p" as string]: roarP }} onPointerDown={(e) => { stop(e); gameRef.current?.roar(); }}><span className="tb-roar" /><span className="ic"><Megaphone className="size-6" /></span><small>ROAR</small></div>
                <div className={`tb-rb ${tray ? "on" : ""} ${powerCount <= 0 ? "off" : ""}`} style={{ right: 104, bottom: 166, width: 50, height: 50, ["--b1" as string]: "#8A5AE8" }} onPointerDown={(e) => { stop(e); sfx("open"); setTray((t) => !t); }}><span className="ic"><Sparkles className="size-5" /></span><small>POWER</small><b className="cnt">{powerCount}</b></div>
                <div className={`tb-rb ${save.settings.far ? "on" : ""}`} style={{ right: 176, bottom: 164, width: 44, height: 44, ["--b1" as string]: "#34507A" }} onPointerDown={(e) => { stop(e); toggleCam(); }}><span className="ic"><Video className="size-5" /></span><small>CAM</small></div>
              </div>
            </>
          )}
          {live && tray && <PowerTray powers={save.powers} onFire={firePower} />}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="tb-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="tb-shine" />
            {banner.kick && <p className="tb-kick">{banner.kick}</p>}
            <p className="tb-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="tb-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="tb-toast tb-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="tb-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="tb-sheet tb-noaim" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="tb-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "apes" ? "Silverbacks" : sheet === "cities" ? "The twelve cities" : sheet === "settings" ? "Setup" : "How to play"}</p>
                <button type="button" aria-label="Close" className="tb-btn tb-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="tb-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "apes" && <Apes onChange={refreshGear} />}
                {sheet === "cities" && <Cities stage={save.stage} best={save.best} onJump={(n) => { useThunder.getState().jumpTo(n); const g = gameRef.current; if (g) g.attract(n, 0); setSheet(""); sfx("equip"); }} />}
                {sheet === "settings" && <SetupSheet />}
                {sheet === "help" && <Help onPlay={play} onControls={() => { setSheet(""); setTut("help"); }} />}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>{tut && <Tutorial key="tut" touch={touch} first={tut === "first"} onDone={tutDone} />}</AnimatePresence>
    </div>
  );
}

function PowerTray({ powers, onFire }: { powers: Record<PowerId, number>; onFire: (id: PowerId) => void }) {
  return (
    <div className="tb-tray tb-glass tb-noaim">
      {POWERS.map((p) => { const n = powers[p.id] ?? 0; return (
        <button key={p.id} type="button" aria-label={p.name} title={`${p.name}: ${p.blurb}`} className={`tb-rb ${n <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: p.color }} onPointerDown={(e) => { e.stopPropagation(); onFire(p.id); }}>
          <span className="ic">{POWER_ICON[p.id]("#fff")}</span><b className="cnt">{n}</b><small>{p.name.split(" ").pop()!.toUpperCase()}</small>
        </button>
      ); })}
    </div>
  );
}

function MissionCard({ plan, sector }: { plan: StagePlan; sector: number }) {
  const kinds = plan.sectors;
  return (
    <div className="tb-card tb-glass">
      <div className="stub"><small>STAGE</small><b>{plan.n}</b><small>{plan.endless ? "REMIX" : `OF ${STAGES}`}</small></div>
      <div className="body">
        <div className="flex items-center justify-between gap-2">
          <span className="tb-kicker truncate"><Building2 className="size-3.5 shrink-0" /><span className="truncate">{plan.region.name}</span></span>
          <span className="shrink-0 text-xs font-extrabold opacity-80">{kinds.length} sectors</span>
        </div>
        <p className="tb-display mt-2 truncate text-[22px] leading-tight">{plan.codename}</p>
        <p className="truncate text-xs font-bold opacity-75">{plan.twistText ? `${plan.twistText} · ` : ""}Titan: {BOSSES[plan.boss].name}</p>
        <div className="tb-secs">{kinds.map((r, i) => <span key={i} className={`tb-s ${i < sector ? "done" : i === sector ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`} style={{ ["--c" as string]: SEC[r.kind].col }}>{i < sector ? <Check className="size-3" /> : SEC[r.kind].icon()}{SEC[r.kind].title}</span>)}</div>
        {sector > 0 && <p className="mt-2 truncate text-xs font-extrabold" style={{ color: "#FFC23A" }}>Resume: sector {sector + 1} · {kinds[sector]?.name}</p>}
        <div className="tb-bar"><i style={{ width: `${(sector / kinds.length) * 100}%` }} /></div>
      </div>
    </div>
  );
}

function Shop({ onChange }: { onChange: () => void }) {
  const s = useThunder();
  const [tab, setTab] = useState<"gaunts" | "bombs" | "powers" | "upgrades">("gaunts");
  const price = (n: number, can: boolean) => <>{!can ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{n.toLocaleString()}</>;
  return (
    <div>
      <div className="tb-tabs">{([["gaunts", "Gauntlets"], ["bombs", "Bombs"], ["powers", "Powers"], ["upgrades", "Upgrades"]] as const).map(([t, l]) => <button type="button" key={t} className={`tb-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{l}</button>)}</div>
      {tab === "gaunts" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Your gauntlet is what FIRE shoots: it aims by itself at the nearest robot, jet or titan. Storm cells you find in crates fill it up.</p>
        {GAUNTS.map((g) => { const own = s.gaunts.includes(g.id), on = s.gaunt === g.id; return (
          <div key={g.id} className={`tb-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><GauntMark g={g} big /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{g.name}{on && <span className="tb-slot">WORN</span>}</p><p className="text-xs opacity-75">{g.blurb}</p><div className="tb-stat"><span>Damage {g.dmg}{g.kind === "beam" ? "/s" : ""}</span>{g.kind !== "beam" && <span>{g.rate}/s</span>}<span>Charge {g.ammo}</span>{g.splash > 0 && <span>Blast {g.splash} m</span>}</div></div>
            {own ? <button type="button" disabled={on} className="tb-btn tb-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.wear(g.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> Worn</> : "Wear"}</button>
              : <button type="button" disabled={s.coins < g.price} className="tb-btn tb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyGaunt(g.id)) { sfx("buy"); onChange(); } }}>{price(g.price, s.coins >= g.price)}</button>}
          </div>
        ); })}
      </>}
      {tab === "bombs" && <>
        <p className="mt-1 text-xs font-bold opacity-75">BOMB lobs the bomb you picked at the nearest target. It flattens buildings and the robot army, and hurts titans.</p>
        {BOMBS.map((b) => { const on = s.bomb === b.id, n = s.bombs[b.id] ?? 0; return (
          <div key={b.id} className={`tb-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><Bomb className="size-8" stroke={b.color} strokeWidth={2.4} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{b.blurb}</p><div className="tb-stat"><span>Power {b.dmg}</span><span>Size {b.radius} m</span><span>Pack of {b.pack}</span></div></div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" disabled={s.coins < b.price} className="tb-btn tb-cta px-3 py-2 text-sm" onClick={() => { if (s.buyBomb(b.id)) { sfx("buy"); onChange(); } }}>{price(b.price, s.coins >= b.price)}</button>
              {n > 0 && !on && <button type="button" className="tb-btn tb-ghost px-3 py-1 text-xs" onClick={() => { s.useBomb(b.id); sfx("equip"); onChange(); }}>Use</button>}
            </div>
          </div>
        ); })}
      </>}
      {tab === "powers" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Powers wait on the POWER button (Q on a keyboard). Purple power orbs in crates and wrecked towers give you more.</p>
        {POWERS.map((p) => { const n = s.powers[p.id] ?? 0; return (
          <div key={p.id} className="tb-item">
            <div className="grid size-12 shrink-0 place-items-center">{POWER_ICON[p.id](p.color, "size-8")}</div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{p.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{p.blurb}{p.dur > 0 ? ` · ${p.dur} s` : ""}</p></div>
            <button type="button" disabled={s.coins < p.price} className="tb-btn tb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyPower(p.id)) { sfx("buy"); onChange(); } }}>{price(p.price, s.coins >= p.price)}</button>
          </div>
        ); })}
      </>}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="tb-item">
          <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="tb-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="tb-btn tb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · <GemIcon size={15} />{s.gems} · {s.totals.buildings.toLocaleString()} buildings · {s.totals.robots.toLocaleString()} robots · {s.totals.titans} titans</p>
    </div>
  );
}

function Apes({ onChange }: { onChange: () => void }) {
  const s = useThunder();
  return (
    <div>
      <p className="mb-2 text-xs font-bold opacity-75">Every silverback has a perk. Buy them with coins, or with the gems from gem trucks, crowns and titans.</p>
      <div className="tb-heroes">
        {APES.map((a) => { const own = s.apes.includes(a.id), on = s.ape === a.id, can = a.gems > 0 ? s.gems >= a.gems : s.coins >= a.price; return (
          <div key={a.id} className={`tb-hero tb-ape ${on ? "sel" : ""}`}>
            <ApeFace a={a} dim={!own} />
            <p className="mt-1 truncate font-extrabold">{a.name}</p>
            <p className="truncate text-[11px] font-bold opacity-75">{a.title}</p>
            <p className="mt-1 text-[11px] font-extrabold" style={{ color: "#FFC23A" }}>{a.perk}</p>
            <div className="mt-2">
              {own ? <button type="button" disabled={on} className="tb-btn tb-ghost w-full px-3 py-2 text-xs" onClick={() => { s.useApe(a.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> Playing</> : "Pick"}</button>
                : <button type="button" disabled={!can} className="tb-btn tb-cta w-full px-3 py-2 text-sm" onClick={() => { if (s.buyApe(a.id)) { sfx("buy"); onChange(); } }}>{!can && <Lock className="size-4" />}{a.gems > 0 ? <><GemIcon size={15} />{a.gems}</> : <><CoinIcon size={15} />{a.price.toLocaleString()}</>}</button>}
            </div>
          </div>
        ); })}
      </div>
      <p className="mt-3 text-center text-xs font-bold opacity-75">Playing now: {apeById(s.ape).name} · {apeById(s.ape).perk}</p>
    </div>
  );
}

/** a small postcard of a city: its sky, sun or moon, a skyline in its colours and lit windows at night */
function CityThumb({ r, index }: { r: RegionDef; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = 192, H = 132; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, r.sky[0]); g.addColorStop(0.6, r.sky[1]); g.addColorStop(1, r.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let s = index * 97 + 13; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    if (r.night) { c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 30; i++) c.fillRect(rnd() * W, rnd() * H * 0.5, 1.2, 1.2); }
    c.fillStyle = r.sun; c.beginPath(); c.arc(148, 34, 13, 0, Math.PI * 2); c.fill(); c.fillStyle = "rgba(255,255,255,.18)"; c.beginPath(); c.arc(148, 34, 22, 0, Math.PI * 2); c.fill();
    // far skyline in haze, then the near one in the city's wall colours
    c.fillStyle = r.fog; c.globalAlpha = 0.55; for (let x = 0; x < W; x += 9) { const h = 20 + rnd() * 40; c.fillRect(x, H - 30 - h, 8, h + 30); } c.globalAlpha = 1;
    for (let x = -4; x < W; x += 16 + Math.floor(rnd() * 8)) {
      const w = 12 + rnd() * 14, h = 18 + rnd() * 62 * r.tall, y = H - 18 - h;
      c.fillStyle = r.walls[Math.floor(rnd() * r.walls.length)]; c.fillRect(x, y, w, h + 18);
      c.fillStyle = r.night ? r.glow : "rgba(255,255,255,.35)"; for (let wy = y + 4; wy < H - 20; wy += 7) for (let wx = x + 2; wx < x + w - 3; wx += 5) if (rnd() < (r.night ? 0.55 : 0.4)) c.fillRect(wx, wy, 2.5, 3);
      c.fillStyle = r.roofs[0]; c.fillRect(x - 1, y - 2, w + 2, 3);
    }
    c.fillStyle = r.road; c.fillRect(0, H - 18, W, 18); c.fillStyle = r.line; for (let x = 4; x < W; x += 18) c.fillRect(x, H - 10, 9, 2);
    // the silverback, tiny, mid-leap
    c.fillStyle = "#2A2A32"; c.beginPath(); c.ellipse(52, H - 40, 10, 12, -0.3, 0, Math.PI * 2); c.fill(); c.fillStyle = "#C8CCD8"; c.fillRect(46, H - 48, 10, 4); c.fillStyle = "#5AE8FF"; c.fillRect(50, H - 46, 4, 2);
  }, [r, index]);
  return <canvas ref={ref} />;
}
function Cities({ stage, best, onJump }: { stage: number; best: number; onJump: (n: number) => void }) {
  const cur = Math.floor((Math.min(stage, STAGES) - 1) / PER_REGION);
  return (
    <div>
      <div className="tb-worlds">
        {REGIONS.map((r, i) => {
          const done = Math.max(0, Math.min(PER_REGION, best - 1 - i * PER_REGION)), lock = i * PER_REGION + 1 > best;
          return (
            <button type="button" key={r.id} disabled={lock} className={`tb-world ${lock ? "lock" : ""} ${i === cur && stage <= STAGES ? "now" : ""}`} onClick={() => { if (!lock && i !== cur) onJump(i * PER_REGION + 1); }}>
              <CityThumb r={r} index={i} />
              <div className="lbl text-left"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{r.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{PER_REGION} · {r.blurb}</p></div>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > STAGES ? `All ${STAGES} stages cleared! Remix stages never end.` : `Clear all ${STAGES} stages to unlock endless remix stages. Tap a city you've reached to replay it.`}</p>
    </div>
  );
}

function SetupSheet() {
  const s = useThunder(), st = s.settings;
  return (
    <div>
      <div className="tb-set"><span>Camera turn speed</span><input type="range" min={0.4} max={2.2} step={0.05} value={st.sens} onChange={(e) => s.setSettings({ sens: Number(e.target.value) })} /></div>
      <div className="tb-set"><span>Far camera<br /><small className="opacity-70">See more of the city around you (CAM)</small></span><button type="button" aria-label="Far camera" className={`tb-sw ${st.far ? "on" : ""}`} onClick={() => { s.setSettings({ far: !st.far }); sfx("tap"); }} /></div>
      <div className="tb-set"><span>Screen shake<br /><small className="opacity-70">Stomps, slams and blasts shake the camera</small></span><button type="button" aria-label="Screen shake" className={`tb-sw ${st.shake ? "on" : ""}`} onClick={() => { s.setSettings({ shake: !st.shake }); sfx("tap"); }} /></div>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Building2 key="i" className="size-5" stroke="#FFC23A" />, "The Vexcorp robot army took over twelve cities. Every stage is a rampage down one long boulevard: a codename, five to eight sectors, and a giant titan at the end."],
        [<Hand key="i" className="size-5" stroke="#FF8A3A" />, "SMASH punches (every fourth punch is a double-fisted slam). Jump, then SMASH in the air to dive into a ground slam. Push into a building to climb it, and punch it down floor by floor."],
        [<Truck key="i" className="size-5" stroke="#5AE8FF" />, "GRAB picks up a car, taxi, van or bus: throw it at tanks, choppers and titans. FIRE shoots your gauntlet, BOMB lobs a bomb, and ROAR stuns everything near you and makes you stronger for a while."],
        [<Crown key="i" className="size-5" stroke="#FFE07A" />, "Sectors ask for different things: wreck the blocks, beat the army's waves, topple the crowned landmarks, stop the gem convoy, smash the shield towers (their turrets protect them). Then the energy gate opens."],
        [<HeartIcon key="i" className="size-5" stroke="#FF4A5A" />, "Get knocked down and a heart puts you back at the sector's gate. Out of hearts and only that sector starts again. You're saved at every gate, and the next stage starts by itself."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Coins, gems, hearts, bananas, storm cells and power orbs fall out of everything you wreck. 1200 stages across twelve cities, then endless remix stages."],
      ].map(([i, t], k) => <div key={k} className="tb-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="tb-btn tb-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="tb-btn tb-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: React.ReactNode; wide?: boolean }) { return <span className={`tb-key ${wide ? "wide" : ""}`}>{k}</span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Move and turn", phone: <><div className="tb-demo"><Target className="size-10" stroke="#3AD8FF" /><Video className="size-10" stroke="#FFC23A" /></div><p>Put your left thumb anywhere on the left side and slide it to run. Drag anywhere on the right side to turn the camera. Run into a building to climb it.</p></>, web: <><div className="tb-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /></div><p>WASD to run, drag the mouse to turn the camera, Space to jump (twice for a double jump). Run into a building to climb it.</p></> },
  { title: "Smash and slam", phone: <><p>SMASH punches whatever is closest: buildings, robots, tanks, titans. Four punches in a row end in a double-fisted slam. JUMP, then SMASH in the air for a ground slam that flattens everything around you.</p><p className="flex items-center gap-2"><Sun className="size-5" stroke="#FFC23A" />The arrow over your head always points at the goal.</p></>, web: <><div className="tb-demo"><Key k="Click" wide /><Key k="Space" wide /></div><p>Click to SMASH (four in a row end in a slam). Jump, then click in the air for a ground slam.</p><p className="flex items-center gap-2"><Sun className="size-5" stroke="#FFC23A" />The arrow over your head always points at the goal.</p></> },
  { title: "Throw, shoot, roar", phone: <><p>GRAB lifts a car and SMASH or GRAB throws it. Hold FIRE to shoot your gauntlet: it aims by itself. BOMB lobs a bomb, ROAR stuns the army when its ring is full, POWER opens your stored powers, CAM pulls the camera out.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4A5A" />You&apos;re saved at every sector gate.</p></>, web: <><div className="tb-demo"><Key k="E" /><Key k="F" /><Key k="G" /><Key k="R" /><Key k="Q" /><Key k="C" /></div><p>E grabs and throws a car, F or right-click fires the gauntlet, G throws a bomb (X picks which), R roars, Q uses a stored power, C changes the camera.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4A5A" />You&apos;re saved at every sector gate.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="tb-tut tb-noaim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="tb-tutcard tb-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="tb-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="tb-tabs m-0 p-1"><button type="button" className={`tb-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`tb-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="tb-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="tb-tutbody">{phone ? st.phone : st.web}</div>
        <div className="tb-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="tb-btn tb-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="tb-btn tb-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="tb-btn tb-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's rampage!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
