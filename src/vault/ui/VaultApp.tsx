"use client";
// Vaultstrike: the screens around the raid — the home over the live 3D world (the camera circles your Vaultstriker at the
// saved checkpoint behind a mission card: the stage, the world, its codename, its sectors, where you left off), the HUD
// (hearts and health, the sector card with its objective and progress, the boss's bar, the core's bar in a hold, coins,
// gems, kills, running powers, the crosshair, hit marks, damage arrows and the waypoint marker), thumb controls (a move
// stick on the left, drag on the right to look, FIRE, AIM, JUMP, SLIDE, RELOAD, SWAP, BOMB, POWER), mouse and keys on
// computers, the banners for "Stage … started!", every sector, waves, the boss and the stage win with no pages in
// between, and the sheets: Shop (guns, cube bombs, powers, upgrades), Strikers, the twelve worlds, settings and help.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Map as MapIcon, Play, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Sparkles, Crosshair, Skull, ShoppingBag, Flame, Keyboard, Footprints, Hourglass,
  Heart as HeartIcon, Rocket, Swords, Mountain, Users, Info, Wind, Ghost, Infinity as InfinityIcon, Settings as SettingsIcon, Target, RefreshCw, ArrowLeftRight,
  ChevronsDown, ArrowBigUp, ScanEye, Castle, Gauge, Dumbbell, Boxes, Orbit, MousePointer2, Coins, Flag,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { PER_WORLD, STAGES, stagePlan, type RoomKind, type StagePlan } from "../stages";
import { BOMBS, BOSSES, GUNS, HEROES, MAX_UP, POWERS, UPGRADES, WORLDS, bombById, gunById, heartsMax, heroById, upCost, type GunDef, type HeroDef, type PowerId, type UpgradeId, type WorldDef } from "../data";
import { useVault, useVaultHydrated } from "../save";
import { UI_SOUNDS, VAULT_SOUNDS, sfx } from "../sound";
import { VAULT_CSS } from "./styles";

type Sheet = "" | "shop" | "heroes" | "worlds" | "settings" | "help";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string; ms: number }

const ROOM: Record<RoomKind, { title: string; col: string; icon: (c?: string) => React.ReactNode }> = {
  run: { title: "Parkour Run", col: "#2CF4FF", icon: (c) => <Footprints className="size-3.5" stroke={c ?? "currentColor"} /> },
  arena: { title: "Arena Hold", col: "#FF8A3A", icon: (c) => <Swords className="size-3.5" stroke={c ?? "currentColor"} /> },
  climb: { title: "Tower Climb", col: "#B8FF3A", icon: (c) => <Mountain className="size-3.5" stroke={c ?? "currentColor"} /> },
  gauntlet: { title: "Gauntlet", col: "#FFD23A", icon: (c) => <Flame className="size-3.5" stroke={c ?? "currentColor"} /> },
  defend: { title: "Core Defense", col: "#B07AFF", icon: (c) => <Shield className="size-3.5" stroke={c ?? "currentColor"} /> },
  boss: { title: "Vault Boss", col: "#FF3A78", icon: (c) => <Skull className="size-3.5" stroke={c ?? "currentColor"} /> },
};
const POWER_ICON: Record<PowerId, (c: string, cls?: string) => React.ReactNode> = {
  overdrive: (c, k = "size-5") => <Zap className={k} stroke={c} strokeWidth={2.6} />, shield: (c, k = "size-5") => <Shield className={k} stroke={c} strokeWidth={2.6} />,
  haste: (c, k = "size-5") => <Wind className={k} stroke={c} strokeWidth={2.6} />, magnet: (c, k = "size-5") => <Magnet className={k} stroke={c} strokeWidth={2.6} />,
  jetpack: (c, k = "size-5") => <Rocket className={k} stroke={c} strokeWidth={2.6} />, bullettime: (c, k = "size-5") => <Hourglass className={k} stroke={c} strokeWidth={2.6} />,
  ghost: (c, k = "size-5") => <Ghost className={k} stroke={c} strokeWidth={2.6} />, ammo: (c, k = "size-5") => <InfinityIcon className={k} stroke={c} strokeWidth={2.6} />,
};
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  health: <HeartIcon className="size-8" stroke="#5AF29A" />, hearts: <HeartIcon className="size-8" stroke="#FF3A5A" />, damage: <Target className="size-8" stroke="#FF8A3A" />,
  reload: <RefreshCw className="size-8" stroke="#2CF4FF" />, ammo: <Boxes className="size-8" stroke="#FFD23A" />, speed: <Gauge className="size-8" stroke="#B8FF3A" />,
  jump: <ArrowBigUp className="size-8" stroke="#7AF2FF" />, magnet: <Magnet className="size-8" stroke="#FFB02A" />, bombs: <Bomb className="size-8" stroke="#FF7A1A" />, armor: <Dumbbell className="size-8" stroke="#C8C8FF" />,
};

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" fill="#E8A010" /><rect x="5.5" y="5.5" width="13" height="13" rx="2" fill="#FFD23A" /><rect x="10" y="7.5" width="4" height="9" fill="#E8A010" /><rect x="6" y="6" width="5" height="2" fill="#FFF4B0" /></svg>;
}
function GemIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 7-8 13-8-13z" fill="#2CF4FF" /><path d="M12 2l8 7H4z" fill="#B0FAFF" /><path d="M12 2v20M4 9h16" stroke="#0A5A7A" strokeWidth="1.2" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v2h4V4h5v2h2v6h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V6h2z" fill={on ? "#FF3A5A" : "rgba(255,255,255,.14)"} stroke={on ? "#fff" : "none"} strokeWidth="1.2" /></svg>;
}
/** the logo's crest: a holo cube in a spinning ring of voxel teeth */
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="vsc1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#B8FF3A" /><stop offset="1" stopColor="#2CF4FF" /></linearGradient>
        <linearGradient id="vsc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF3AC8" /><stop offset="1" stopColor="#7A4AFF" /></linearGradient>
      </defs>
      <g className="spin" opacity=".85">{Array.from({ length: 20 }, (_, i) => <rect key={i} x="94" y="6" width="12" height="16" fill={i % 2 ? "#2CF4FF" : "#FF3AC8"} transform={`rotate(${i * 18} 100 100)`} />)}</g>
      <circle cx="100" cy="100" r="72" fill="#120A30" opacity=".85" />
      <path d="M100 46l46 26v54l-46 26-46-26V72z" fill="url(#vsc2)" stroke="#120A30" strokeWidth="6" strokeLinejoin="round" />
      <path d="M100 46l46 26-46 26-46-26z" fill="url(#vsc1)" stroke="#120A30" strokeWidth="5" strokeLinejoin="round" />
      <path d="M100 98v54" stroke="#120A30" strokeWidth="5" />
      <path d="M78 112l16 9v14l-16-9z" fill="#B8FF3A" opacity=".9" />
    </svg>
  );
}
function GunMark({ g, big = false }: { g: GunDef; big?: boolean }) {
  const c = big ? "size-8" : "size-4 shrink-0";
  return g.kind === "rocket" ? <Rocket className={c} stroke={g.color} strokeWidth={2.4} /> : g.kind === "arc" ? <Zap className={c} stroke={g.color} strokeWidth={2.4} /> : g.kind === "flame" ? <Flame className={c} stroke={g.color} strokeWidth={2.4} />
    : g.kind === "beam" ? <ScanEye className={c} stroke={g.color} strokeWidth={2.4} /> : g.kind === "gloop" ? <Orbit className={c} stroke={g.color} strokeWidth={2.4} /> : <Crosshair className={c} stroke={g.color} strokeWidth={2.4} />;
}
/** a voxel portrait of a Vaultstriker from their colours: a big square head, hair, hat and shirt */
function HeroFace({ h, dim = false }: { h: HeroDef; dim?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" shapeRendering="crispEdges" style={dim ? { filter: "grayscale(1) brightness(.55)" } : undefined}>
      <rect x="22" y="92" width="56" height="5" fill="rgba(0,0,0,.3)" />
      <rect x="24" y="70" width="52" height="26" fill={h.shirt} /><rect x="24" y="70" width="52" height="5" fill={h.shirt2} /><rect x="44" y="75" width="12" height="21" fill={h.shirt2} opacity=".8" />
      <rect x="42" y="64" width="16" height="8" fill={h.skin} />
      <rect x="26" y="20" width="48" height="46" fill={h.skin} stroke="#120A30" strokeWidth="2.5" />
      <rect x="26" y="20" width="48" height="12" fill={h.hair} /><rect x="26" y="20" width="8" height="24" fill={h.hair} /><rect x="66" y="20" width="8" height="20" fill={h.hair} />
      {h.hat === "cap" && <><rect x="24" y="14" width="52" height="12" fill={h.hatC} /><rect x="50" y="22" width="34" height="6" fill={h.hatC2} /></>}
      {h.hat === "helmet" && <><rect x="22" y="12" width="56" height="18" fill={h.hatC} stroke="#120A30" strokeWidth="2" /><rect x="22" y="26" width="56" height="5" fill={h.hatC2} /></>}
      {h.hat === "hood" && <><rect x="20" y="12" width="60" height="16" fill={h.hatC} /><rect x="20" y="12" width="8" height="54" fill={h.hatC} /><rect x="72" y="12" width="8" height="54" fill={h.hatC} /></>}
      {h.hat === "bun" && <><rect x="40" y="4" width="20" height="14" fill={h.hair} /><rect x="38" y="14" width="24" height="4" fill={h.hatC2} /></>}
      {h.hat === "ears" && <><rect x="26" y="6" width="14" height="16" fill={h.hatC} /><rect x="60" y="6" width="14" height="16" fill={h.hatC} /><rect x="30" y="10" width="6" height="8" fill={h.hatC2} /><rect x="64" y="10" width="6" height="8" fill={h.hatC2} /></>}
      {h.hat === "mohawk" && <rect x="44" y="4" width="12" height="18" fill={h.hatC} />}
      {h.hat === "beanie" && <><rect x="24" y="10" width="52" height="16" fill={h.hatC} /><rect x="24" y="22" width="52" height="5" fill={h.hatC2} /><rect x="45" y="4" width="10" height="8" fill={h.hatC2} /></>}
      {h.hat === "visor" && <rect x="24" y="36" width="52" height="10" fill={h.hatC} opacity=".9" />}
      {h.hat !== "visor" && <><rect x="36" y="40" width="7" height="9" fill="#120A30" /><rect x="57" y="40" width="7" height="9" fill="#120A30" /><rect x="37" y="41" width="3" height="3" fill={h.eye} /><rect x="58" y="41" width="3" height="3" fill={h.eye} /></>}
      <rect x="44" y="56" width="12" height="3" fill="#120A30" />
    </svg>
  );
}

export default function VaultApp({ slug }: { slug: string; title: string }) {
  const ready = useVaultHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useVault();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [flash, setFlash] = useState<{ n: number; color: string }>({ n: 0, color: "" });
  const [white, setWhite] = useState(0);
  const [tray, setTray] = useState(false);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [hitm, setHitm] = useState<{ n: number; k: string }>({ n: 0, k: "" });
  const [dmg, setDmg] = useState<{ n: number; rot: number }[]>([]);
  const [streak, setStreak] = useState<{ n: number; text: string } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const wayRef = useRef<HTMLDivElement>(null);
  const wayD = useRef<HTMLElement>(null);
  const crossRef = useRef<HTMLDivElement>(null);
  const vigRef = useRef<HTMLDivElement>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  const [locked, setLocked] = useState(false);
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
  const toastIt = useCallback((text: string, color = "#F4F2FF") => { if (!text) return; const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Opening the sky vaults"); void audio.preload(UI_SOUNDS); void audio.preload(VAULT_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current || e.resumed; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.codename}${e.twist ? ` · ${e.twist}` : ""}${back && e.room > 0 ? ` · sector ${e.room + 1}` : ""}`, "#B8FF3A", 2600, e.world);
        break;
      }
      case "room": {
        const R = ROOM[e.kind];
        if (e.kind === "boss") say(`Final sector: ${R.title}`, e.hint, R.col, 2400, e.name);
        else say(e.name, `${R.title} · ${e.hint}`, R.col, 2300, `Sector ${e.i + 1} of ${e.n}`);
        break;
      }
      case "wave": say(`Wave ${e.n} of ${e.of}`, `${e.bots} Glitch bots warping in`, "#FF8A3A", 1500); break;
      case "roomClear": toastIt(`${e.name} cleared · +${e.coins} coins`, "#B8FF3A"); break;
      case "stageClear": {
        say(`${e.label} cleared!`, `+${e.coins} coins · +${e.gems} gems · next stage coming up`, "#FFD23A", 2800, "Vault cracked");
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("vault_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "world": setWhite((n) => n + 1); say(e.name, e.blurb, "#7AF2FF", 3000, "A new world"); break;
      case "boss": say(`${e.name}!`, e.title, "#FF5A8A", 2600, "Vault boss"); break;
      case "bossDown": say(`${e.name} is down!`, `+${e.coins} coins`, "#FFD23A", 2400); break;
      case "enrage": toastIt(`${e.name} is enraged!`, "#FFD23A"); break;
      case "died": say(e.hearts > 0 ? "Knocked out!" : "Out of hearts!", e.hearts > 0 ? `${e.why} · ${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left · back to the checkpoint` : `${e.why} · the sector starts again with full hearts`, "#FF6A7A", 2200); break;
      case "respawn": break;
      case "outOfHearts": break;
      case "hurt": if (e.ang !== 0) { const g = gameRef.current; const rot = -((e.ang - Math.PI) - (g?.yawNow ?? 0)) * 180 / Math.PI; setDmg((d) => [...d.slice(-3), { n: Math.random(), rot }]); } else setFlash((f) => ({ n: f.n + 1, color: "rgba(255,40,70,.5)" })); break;
      case "hit": setHitm((h) => ({ n: h.n + 1, k: e.kill ? "kill" : e.head ? "head" : "" })); break;
      case "power": { const p = POWERS.find((q) => q.id === e.id)!; toastIt(`${p.name}!${e.free ? "" : ""}`, p.color); break; }
      case "loot": say(`${e.gun}!`, "Stolen from a gun crate · SWAP to switch", "#FFD23A", 1700, "New gun"); break;
      case "streak": { const id = Math.random(); setStreak({ n: id, text: e.text }); window.setTimeout(() => setStreak((s) => (s?.n === id ? null : s)), 1200); break; }
      case "toast": toastIt(e.text, e.tone === "bad" ? "#FF6A7A" : e.tone === "good" ? "#B8FF3A" : "#F4F2FF"); break;
      case "flash": setFlash((f) => ({ n: f.n + 1, color: e.color === "#000000" ? "rgba(0,0,0,.8)" : `${e.color}88` })); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useVault.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, room: s.room, hero: s.hero, primary: s.primary, secondary: s.secondary, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades },
      hearts: Math.max(1, s.hearts), coins: s.coins, gems: s.gems, settings: { ...s.settings }, touch,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useVault.getState().setCoins(coinsRef.current); }, 900); },
      onGems: (n) => useVault.getState().setGems(n),
      onHearts: (n) => useVault.getState().setHearts(n),
      onBombs: (b) => useVault.getState().setBombs(b),
      onPowers: (p) => useVault.getState().setPowers(p),
      onCheckpoint: (stage, room) => useVault.getState().checkpoint(stage, room),
      onTotals: (t) => useVault.getState().addTotals(t),
    });
    gameRef.current = g;
    g.els = { way: wayRef.current, wayD: wayD.current, cross: crossRef.current, vig: vigRef.current };
    if (process.env.NODE_ENV !== "production") (window as unknown as { __vault: Game }).__vault = g;
    g.attract(s.stage, s.room);
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useVault.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);
  useEffect(() => { const g = gameRef.current; if (g) g.els = { way: wayRef.current, wayD: wayD.current, cross: crossRef.current, vig: vigRef.current }; });

  useEffect(() => { const g = gameRef.current; if (!g) return; g.pause(paused || !!tut); if (paused && document.pointerLockElement) document.exitPointerLock(); }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { gameRef.current?.setSettings({ ...save.settings }); }, [save.settings]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useVault.getState(), g = gameRef.current; if (!g) return;
    g.setHero(s.hero); g.setLoadout(s.primary, s.secondary);
    g.setInventory(s.bomb, { ...s.bombs }, { ...s.powers }, { ...s.upgrades }, s.coins, s.gems); coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useVault.getState(); resumed.current = s.room > 0;
    if (g.plan.n !== s.stage || g.roomI !== s.room) g.attract(s.stage, s.room);
    g.play(s.room > 0);
    resumed.current = false;
  }, [refreshGear]);
  const play = useCallback(() => { sfx("start"); if (!useVault.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useVault.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => {
    const g = gameRef.current; setScreen("home"); setTray(false); if (document.pointerLockElement) document.exitPointerLock();
    if (g) { const s = useVault.getState(); g.attract(s.stage, s.room); }
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this sector", icon: "🔄", onSelect: () => { gameRef.current?.restartRoom(); } },
      { id: "shop", label: "Shop & Strikers", icon: "🛒", onSelect: () => { home(); setSheet("shop"); } },
      { id: "home", label: "Mission menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);
  const firePower = useCallback((id: PowerId) => {
    const g = gameRef.current; if (!g) return;
    if (g.usePower(id)) setTray(false);
    else { sfx("tap", { rate: 0.7 }); toastIt("None left: get more in the Shop", "#FF6A7A"); }
  }, [toastIt]);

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
    const isLocked = () => document.pointerLockElement === el;
    const onLock = () => setLocked(isLocked());
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; if (isLocked() || (e.buttons & 1) || (e.buttons & 2)) gameRef.current?.look(e.movementX, e.movementY); };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".vs-noaim,button")) return;
      if (!isLocked()) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not allowed here: drag to look */ } }
      if (e.button === 0) gameRef.current?.setFire(true);
      if (e.button === 2) gameRef.current?.setAim(true);
    };
    const up = (e: PointerEvent) => { if (e.button === 0) gameRef.current?.setFire(false); if (e.button === 2) gameRef.current?.setAim(false); };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); moveFromKeys(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (k === " " || k === "c" || k === "control" || k === "tab") e.preventDefault();
      if (e.repeat) return;
      if (k === " ") g.jump();
      else if (k === "shift") g.setSprint(true);
      else if (k === "c" || k === "control") g.slide();
      else if (k === "1" || k === "2" || k === "3") g.selectSlot(Number(k) - 1);
      else if (k === "q") g.swap();
      else if (k === "r") g.reload();
      else if (k === "g") g.throwBomb();
      else if (k === "e") { const id = g.useNextPower(); if (!id) toastIt("No stored powers: get more in the Shop", "#FF6A7A"); }
      else if (k === "x") { const order = BOMBS.filter((b) => (useVault.getState().bombs[b.id] ?? 0) > 0); if (order.length) { const cur = order.findIndex((b) => b.id === useVault.getState().bomb); const nx = order[(cur + 1) % order.length]; useVault.getState().useBomb(nx.id); refreshGear(); toastIt(`Bomb: ${nx.name}`, "#FFB03A"); } }
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (keys.delete(k)) moveFromKeys(); if (k === "shift") gameRef.current?.setSprint(false); };
    let wheelT = 0;
    const wheel = () => { const g = gameRef.current; if (!g || sheetRef.current || performance.now() - wheelT < 150) return; wheelT = performance.now(); g.swap(); };
    const blur = () => { keys.clear(); gameRef.current?.setMove(0, 0); gameRef.current?.setFire(false); gameRef.current?.setAim(false); gameRef.current?.setSprint(false); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); window.addEventListener("pointerup", up); el.addEventListener("contextmenu", ctx);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); el.addEventListener("wheel", wheel, { passive: true }); window.addEventListener("blur", blur);
    document.addEventListener("pointerlockchange", onLock);
    return () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up); el.removeEventListener("contextmenu", ctx);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); el.removeEventListener("wheel", wheel); window.removeEventListener("blur", blur);
      document.removeEventListener("pointerlockchange", onLock);
      gameRef.current?.setFire(false); gameRef.current?.setMove(0, 0);
    };
  }, [screen, touch, toastIt, refreshGear]);

  // ---------------------------------------------------------------- thumbs (phones and tablets)
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number; run: boolean } | null>(null);
  const [fireOn, setFireOn] = useState(false);
  const [aimOn, setAimOn] = useState(false);
  useEffect(() => {
    if (screen !== "play" || !touch) return;
    const el = root.current; if (!el) return;
    let stickId = -1, lookId = -1, ox = 0, oy = 0, lx = 0, ly = 0;
    const R = 52;
    const down = (e: PointerEvent) => {
      if (sheetRef.current || (e.target as HTMLElement).closest(".vs-rb,.vs-noaim,button")) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < r.width * 0.42 && stickId === -1) { stickId = e.pointerId; ox = x; oy = y; setStick({ x, y, kx: 0, ky: 0, run: false }); }
      else if (lookId === -1) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    };
    const move = (e: PointerEvent) => {
      const g = gameRef.current; if (!g) return;
      if (e.pointerId === stickId) {
        const r = el.getBoundingClientRect(); let dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy; const L = Math.hypot(dx, dy);
        if (L > R) { dx = dx / L * R; dy = dy / L * R; }
        const run = -dy / R > 0.9; g.setMove(dx / R, -dy / R); g.setSprint(run);
        setStick({ x: ox, y: oy, kx: dx, ky: dy, run });
      } else if (e.pointerId === lookId) { g.look((e.clientX - lx) * 1.9, (e.clientY - ly) * 1.9); lx = e.clientX; ly = e.clientY; }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === stickId) { stickId = -1; gameRef.current?.setMove(0, 0); gameRef.current?.setSprint(false); setStick(null); }
      if (e.pointerId === lookId) lookId = -1;
    };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); gameRef.current?.setMove(0, 0); };
  }, [screen, touch]);
  // FIRE: hold to shoot, and drag on it to aim at the same time
  const fireLook = useRef<{ id: number; x: number; y: number } | null>(null);
  const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };
  const fireDown = (e: React.PointerEvent) => { stop(e); (e.currentTarget as Element).setPointerCapture?.(e.pointerId); fireLook.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; setFireOn(true); gameRef.current?.setFire(true); };
  const fireMove = (e: React.PointerEvent) => { const f = fireLook.current; if (!f || f.id !== e.pointerId) return; gameRef.current?.look((e.clientX - f.x) * 1.9, (e.clientY - f.y) * 1.9); f.x = e.clientX; f.y = e.clientY; };
  const fireUp = (e: React.PointerEvent) => { if (fireLook.current?.id !== e.pointerId) return; fireLook.current = null; setFireOn(false); gameRef.current?.setFire(false); };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && !!hud;
  const cine = playing && (hud.mode === "cine" || hud.mode === "clear" || hud.mode === "dead");
  const live = playing && hud.mode === "play";
  const bm = bombById(save.bomb), bombsLeft = save.bombs[save.bomb] ?? 0, anyBombs = BOMBS.reduce((a, b) => a + (save.bombs[b.id] ?? 0), 0);
  const powerCount = POWERS.reduce((a, p) => a + (save.powers[p.id] ?? 0), 0);
  const heartCap = heartsMax(save.upgrades.hearts, save.hero), hearts = hud?.hearts ?? save.hearts;
  const rcol = hud ? ROOM[hud.roomKind].col : "#2CF4FF";
  const g1 = gunById(save.primary);

  return (
    <div ref={root} className={`vs-root ${touch ? "vs-touch" : ""}`} data-slug={slug}>
      <style>{VAULT_CSS}</style>
      <div ref={host} className="vs-stage" />
      <div className={`vs-bars ${cine ? "on" : ""}`} />
      {white > 0 && <div key={`w${white}`} className="vs-white" />}

      {screen === "home" && (
        <div className="vs-ui">
          <div className="vs-home">
            <div className="flex flex-col items-center">
              <div className="vs-logo" aria-label="Vaultstrike"><Crest /><span className="a">VAULT<i>STRIKE</i></span></div>
              <p className="vs-tag">Parkour · Shoot · Crack the sky vaults</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <MissionCard plan={plan} room={save.room} />
              <div className="flex w-[min(480px,100%)] items-center justify-between gap-2 px-1">
                <span className="vs-pill vs-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="vs-pill vs-glass"><GemIcon />{save.gems}</span>
                <span className="vs-pill vs-glass max-w-[40%]"><GunMark g={g1} /><span className="truncate">{g1.name}</span></span>
                <span className="vs-pill vs-glass"><Heart size={16} />{Math.max(1, save.hearts)}/{heartCap}</span>
              </div>
              <button type="button" className="vs-btn vs-cta w-[min(480px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="vs-display">{save.room > 0 ? `Resume sector ${save.room + 1}` : save.stage === 1 ? "Strike!" : `Play stage ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(480px,100%)] grid-cols-5 gap-2">
                <button type="button" className="vs-btn vs-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" stroke="#B8FF3A" /> Shop</button>
                <button type="button" className="vs-btn vs-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("heroes"); }}><Users className="size-5" stroke="#2CF4FF" /> Strikers</button>
                <button type="button" className="vs-btn vs-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" stroke="#FFD23A" /> Worlds</button>
                <button type="button" className="vs-btn vs-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("settings"); }}><SettingsIcon className="size-5" stroke="#B07AFF" /> Setup</button>
                <button type="button" className="vs-btn vs-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("help"); }}><Info className="size-5" stroke="#FF5AC8" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* things the game moves every frame stay mounted so it can reach them */}
      <div className={`vs-hud ${cine ? "vs-cine" : ""}`} style={{ display: playing ? undefined : "none" }}>
        <div ref={vigRef} className="vs-vig" />
        <div ref={wayRef} className="vs-way"><div className="m"><Flag className="size-3.5" stroke="#120A30" strokeWidth={3} /></div><b ref={wayD as React.RefObject<HTMLElement>} /></div>
        <div ref={crossRef} className="vs-cross"><i className="u" /><i className="d" /><i className="l" /><i className="r" /><i className="c" /></div>
      </div>

      {playing && (
        <div className={`vs-hud ${cine ? "vs-cine" : ""}`}>
          {hitm.n > 0 && live && <div key={`h${hitm.n}`} className={`vs-hitm ${hitm.k}`}><i /><i /><i /><i /></div>}
          {dmg.map((d) => <div key={`d${d.n}`} className="vs-dmg" style={{ transform: `rotate(${d.rot}deg)` }}><i /></div>)}
          {flash.n > 0 && <div key={`f${flash.n}`} className="vs-flash" style={{ ["--fc" as string]: flash.color }} />}
          <div className="vs-tl">
            <div className="vs-hearts vs-glass">{Array.from({ length: hud.heartCap }, (_, i) => <Heart key={i} size={15} on={i < hearts} />)}</div>
            <div className={`vs-hp vs-glass ${hud.hp < hud.hpMax * 0.3 ? "low" : ""}`}><HeartIcon className="size-3.5" stroke="#5AF29A" /><div className="b"><i style={{ width: `${(hud.hp / hud.hpMax) * 100}%` }} /></div><span>{hud.hp}</span></div>
            {touch && <span className={`vs-stg vs-glass ${hud.loot ? "vs-loot" : ""}`}>{hud.gunName} · {hud.reload > 0 ? "reloading…" : `${hud.ammo}/${hud.mag}`}</span>}
            <span className="vs-stg vs-glass">{hud.label} · {hud.world}</span>
          </div>
          <div className="vs-tc vs-keep">
            {hud.boss ? (
              <div className={`vs-boss vs-glass ${hud.boss.rage ? "rage" : ""}`}><Skull className="size-3.5" stroke="#FF3A78" /><span className="truncate">{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} /></div></div>
            ) : (
              <div className="vs-obj vs-glass">
                <p className="t" style={{ color: rcol }}>Sector {hud.roomI + 1}/{hud.roomN} · {ROOM[hud.roomKind].title}</p>
                <p className="l">{hud.objective}</p>
                <div className="bar"><i style={{ width: `${Math.max(0, Math.min(1, hud.progress)) * 100}%` }} /></div>
              </div>
            )}
            {hud.core !== null && <div className={`vs-core vs-glass ${hud.core < 0.3 ? "hot" : ""}`}><Castle className="size-3.5" /><span>CORE</span><div className="m"><i style={{ width: `${hud.core * 100}%` }} /></div></div>}
            <div className="vs-dots" style={{ ["--c" as string]: rcol }}>{Array.from({ length: hud.roomN }, (_, i) => <i key={i} className={`${i < hud.roomI ? "done" : i === hud.roomI ? "now" : ""} ${i === hud.roomN - 1 && i !== hud.roomI ? "boss" : ""}`} />)}</div>
          </div>
          <div className="vs-tr">
            <span className="vs-pill vs-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="vs-pill vs-glass"><GemIcon size={16} />{hud.gems}</span>
            <span className="vs-kills"><Skull className="size-4" stroke="#FF5A8A" />{hud.kills}</span>
            {hud.powers.length > 0 && (
              <div className="vs-armed">
                {hud.powers.map((p) => { const d = POWERS.find((q) => q.id === p.id)!; return <span key={p.id} style={{ ["--c" as string]: d.color, ["--f" as string]: `${(p.t / Math.max(0.1, p.dur)) * 100}%` }} title={d.name}>{POWER_ICON[p.id](d.color, "size-4")}</span>; })}
              </div>
            )}
          </div>
          {streak && <motion.div key={`s${streak.n}`} className="vs-streak" initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>{streak.text}</motion.div>}

          {!touch && live && (
            <div className="vs-gun vs-glass">
              <GunMark g={gunById(hud.gun)} big />
              <div>
                <p className={`n ${hud.loot ? "vs-loot" : ""}`}>{hud.gunName}{hud.loot ? " · stolen" : ""}</p>
                <p className={`a ${hud.ammo <= Math.ceil(hud.mag * 0.2) ? "low" : ""}`}>{hud.ammo}<small>/{hud.mag}</small></p>
                {hud.reload > 0 && <div className="rl"><i style={{ width: `${hud.reload * 100}%` }} /></div>}
              </div>
              <div className="ml-2 flex flex-col items-center text-xs font-black"><Bomb className="size-5" stroke={bm.color === "#3A4A2A" ? "#B8FF3A" : bm.color} /><span>{anyBombs} · G</span></div>
              <div className="flex flex-col items-center text-xs font-black"><Sparkles className="size-5" stroke="#B07AFF" /><span>{powerCount} · E</span></div>
            </div>
          )}
          {!touch && live && !locked && <div className="vs-lock vs-glass"><MousePointer2 className="mr-1 inline size-4" />Click to aim with the mouse</div>}
          {!touch && keysHint && live && <div className="vs-keys vs-glass">WASD move · mouse aim · click fire · right-click zoom · Space jump (twice to double jump) · Shift sprint · C slide · R reload · Q / 1 2 3 swap · G bomb · X bomb type · E power · Esc pause</div>}

          {touch && live && (
            <>
              {stick ? <div className={`vs-stick ${stick.run ? "sprint" : ""}`} style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div> : <div className="vs-stickhint">MOVE</div>}
              {portrait && <div className="vs-rotate vs-glass">Turn your phone sideways for the widest view</div>}
              <div className="vs-pad" style={{ position: "absolute", right: "var(--safe-right)", bottom: "var(--safe-bottom)", width: 260, height: 240, pointerEvents: "none", transform: portrait ? "scale(.84)" : undefined, transformOrigin: "bottom right" }}>
                <div className={`vs-rb fire ${fireOn ? "on" : ""}`} style={{ right: 18, bottom: 24, width: 88, height: 88 }} onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={fireUp} onPointerCancel={fireUp}>
                  <span className="ic"><Crosshair className="size-9" strokeWidth={2.6} /></span><small>FIRE</small><b className="cnt">{hud.reload > 0 ? "…" : hud.ammo}</b>
                </div>
                <div className="vs-rb" style={{ right: 122, bottom: 12, width: 62, height: 62, ["--b1" as string]: "#2C8CFF" }} onPointerDown={(e) => { stop(e); gameRef.current?.jump(); }}><span className="ic"><ArrowBigUp className="size-7" /></span><small>JUMP</small></div>
                <div className="vs-rb" style={{ right: 196, bottom: 12, width: 54, height: 54, ["--b1" as string]: "#3A3AA8" }} onPointerDown={(e) => { stop(e); gameRef.current?.slide(); }}><span className="ic"><ChevronsDown className="size-6" /></span><small>SLIDE</small></div>
                <div className={`vs-rb ${aimOn ? "on" : ""}`} style={{ right: 26, bottom: 130, width: 56, height: 56, ["--b1" as string]: "#7A4AFF" }} onPointerDown={(e) => { stop(e); const v = !aimOn; setAimOn(v); gameRef.current?.setAim(v); }}><span className="ic"><ScanEye className="size-6" /></span><small>AIM</small></div>
                <div className="vs-rb" style={{ right: 124, bottom: 90, width: 50, height: 50, ["--b1" as string]: "#1E9AC8" }} onPointerDown={(e) => { stop(e); gameRef.current?.reload(); }}><span className="ic"><RefreshCw className="size-5" /></span><small>RELOAD</small></div>
                <div className="vs-rb" style={{ right: 194, bottom: 84, width: 48, height: 48, ["--b1" as string]: "#3A3AA8" }} onPointerDown={(e) => { stop(e); gameRef.current?.swap(); }}><span className="ic"><ArrowLeftRight className="size-5" /></span><small>SWAP</small></div>
                <div className={`vs-rb ${anyBombs <= 0 ? "off" : ""}`} style={{ right: 94, bottom: 158, width: 56, height: 56, ["--b1" as string]: "#FF7A1A" }} onPointerDown={(e) => { stop(e); gameRef.current?.throwBomb(); }}><span className="ic"><Bomb className="size-6" /></span><small>BOMB</small><b className="cnt">{bombsLeft > 0 ? bombsLeft : anyBombs}</b></div>
                <div className={`vs-rb ${tray ? "on" : ""} ${powerCount <= 0 ? "off" : ""}`} style={{ right: 164, bottom: 156, width: 52, height: 52, ["--b1" as string]: "#B07AFF" }} onPointerDown={(e) => { stop(e); sfx("open"); setTray((t) => !t); }}><span className="ic"><Sparkles className="size-5" /></span><small>POWER</small><b className="cnt">{powerCount}</b></div>
              </div>
            </>
          )}
          {live && tray && <PowerTray powers={save.powers} onFire={firePower} />}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="vs-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="vs-shine" />
            {banner.kick && <p className="vs-kick">{banner.kick}</p>}
            <p className="vs-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="vs-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="vs-toast vs-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="vs-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="vs-sheet vs-noaim" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="vs-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "heroes" ? "Vaultstrikers" : sheet === "worlds" ? "The twelve worlds" : sheet === "settings" ? "Setup" : "How to play"}</p>
                <button type="button" aria-label="Close" className="vs-btn vs-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="vs-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "heroes" && <Heroes onChange={refreshGear} />}
                {sheet === "worlds" && <Worlds stage={save.stage} best={save.best} onJump={(n) => { useVault.getState().jumpTo(n); const g = gameRef.current; if (g) g.attract(n, 0); setSheet(""); sfx("equip"); }} />}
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
    <div className="vs-tray vs-glass vs-noaim">
      {POWERS.map((p) => { const n = powers[p.id] ?? 0; return (
        <button key={p.id} type="button" aria-label={p.name} title={`${p.name}: ${p.blurb}`} className={`vs-rb ${n <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: p.color }} onPointerDown={(e) => { e.stopPropagation(); onFire(p.id); }}>
          <span className="ic">{POWER_ICON[p.id]("#fff")}</span><b className="cnt">{n}</b><small>{p.name.split(" ").pop()!.toUpperCase()}</small>
        </button>
      ); })}
    </div>
  );
}

function MissionCard({ plan, room }: { plan: StagePlan; room: number }) {
  const kinds = plan.rooms;
  return (
    <div className="vs-card vs-glass">
      <div className="stub"><small>STAGE</small><b>{plan.n}</b><small>{plan.endless ? "REMIX" : `OF ${STAGES}`}</small></div>
      <div className="body">
        <div className="flex items-center justify-between gap-2">
          <span className="vs-kicker truncate"><Castle className="size-3.5 shrink-0" /><span className="truncate">{plan.world.name}</span></span>
          <span className="shrink-0 text-xs font-extrabold opacity-80">{kinds.length} sectors</span>
        </div>
        <p className="vs-display mt-2 truncate text-[22px] leading-tight">{plan.codename}</p>
        <p className="truncate text-xs font-bold opacity-75">{plan.twistText ? `${plan.twistText} · ` : ""}Boss: {BOSSES[plan.boss].name}</p>
        <div className="vs-secs">{kinds.map((r, i) => <span key={i} className={`vs-s ${i < room ? "done" : i === room ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`} style={{ ["--c" as string]: ROOM[r.kind].col }}>{i < room ? <Check className="size-3" /> : ROOM[r.kind].icon()}{ROOM[r.kind].title}</span>)}</div>
        {room > 0 && <p className="mt-2 truncate text-xs font-extrabold" style={{ color: "#B8FF3A" }}>Resume: sector {room + 1} · {kinds[room]?.name}</p>}
        <div className="vs-bar"><i style={{ width: `${(room / kinds.length) * 100}%` }} /></div>
      </div>
    </div>
  );
}

function Shop({ onChange }: { onChange: () => void }) {
  const s = useVault();
  const [tab, setTab] = useState<"guns" | "bombs" | "powers" | "upgrades">("guns");
  const price = (n: number, can: boolean) => <>{!can ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{n.toLocaleString()}</>;
  return (
    <div>
      <div className="vs-tabs">{([["guns", "Guns"], ["bombs", "Cube bombs"], ["powers", "Powers"], ["upgrades", "Upgrades"]] as const).map(([t, l]) => <button type="button" key={t} className={`vs-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{l}</button>)}</div>
      {tab === "guns" && <>
        <p className="mt-1 text-xs font-bold opacity-75">You carry two guns: pick the main one and the backup. Gun crates in the sectors lend you a third one for a while.</p>
        {GUNS.map((g) => { const own = s.guns.includes(g.id), main = s.primary === g.id, back = s.secondary === g.id; return (
          <div key={g.id} className={`vs-item ${main || back ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><GunMark g={g} big /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{g.name}{main && <span className="vs-slot">MAIN</span>}{back && <span className="vs-slot" style={{ background: "#2CF4FF" }}>BACKUP</span>}</p><p className="text-xs opacity-75">{g.blurb}</p><div className="vs-stat"><span>Damage {g.pellets > 1 ? `${g.dmg}×${g.pellets}` : g.dmg}</span><span>{g.rpm} rpm</span><span>Mag {g.mag}</span><span>Range {g.range} m</span>{g.splash > 0 && <span>Blast {g.splash} m</span>}{g.pierce > 0 && <span>Pierces {g.pierce}</span>}</div></div>
            {own ? (
              <div className="flex shrink-0 flex-col gap-1">
                <button type="button" disabled={main} className="vs-btn vs-ghost px-3 py-1.5 text-xs" onClick={() => { s.equip(g.id, 0); sfx("equip"); onChange(); }}>{main ? <><Check className="size-4" /> Main</> : "Main"}</button>
                <button type="button" disabled={back} className="vs-btn vs-ghost px-3 py-1.5 text-xs" onClick={() => { s.equip(g.id, 1); sfx("equip"); onChange(); }}>{back ? <><Check className="size-4" /> Backup</> : "Backup"}</button>
              </div>
            ) : <button type="button" disabled={s.coins < g.price} className="vs-btn vs-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyGun(g.id)) { sfx("buy"); onChange(); } }}>{price(g.price, s.coins >= g.price)}</button>}
          </div>
        ); })}
      </>}
      {tab === "bombs" && <>
        <p className="mt-1 text-xs font-bold opacity-75">BOMB throws the cube you picked: it bounces, then blasts the Glitch Legion (and hurts the boss). Bomb crates in the sectors hold more.</p>
        {BOMBS.map((b) => { const on = s.bomb === b.id, n = s.bombs[b.id] ?? 0; return (
          <div key={b.id} className={`vs-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><Bomb className="size-8" stroke={b.id === "frag" ? "#B8FF3A" : b.color} strokeWidth={2.4} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{b.blurb}</p><div className="vs-stat"><span>Power {b.dmg}</span><span>Size {b.radius} m</span><span>Pack of {b.pack}</span></div></div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" disabled={s.coins < b.price} className="vs-btn vs-cta px-3 py-2 text-sm" onClick={() => { if (s.buyBomb(b.id)) { sfx("buy"); onChange(); } }}>{price(b.price, s.coins >= b.price)}</button>
              {n > 0 && !on && <button type="button" className="vs-btn vs-ghost px-3 py-1 text-xs" onClick={() => { s.useBomb(b.id); sfx("equip"); onChange(); }}>Use</button>}
            </div>
          </div>
        ); })}
      </>}
      {tab === "powers" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Glowing orbs in the sectors turn a power on by itself. Powers you buy wait on the POWER button (E on a keyboard).</p>
        {POWERS.map((p) => { const n = s.powers[p.id] ?? 0; return (
          <div key={p.id} className="vs-item">
            <div className="grid size-12 shrink-0 place-items-center">{POWER_ICON[p.id](p.color, "size-8")}</div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{p.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{p.blurb} · {p.dur} s</p></div>
            <button type="button" disabled={s.coins < p.price} className="vs-btn vs-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyPower(p.id)) { sfx("buy"); onChange(); } }}>{price(p.price, s.coins >= p.price)}</button>
          </div>
        ); })}
      </>}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="vs-item">
          <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="vs-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="vs-btn vs-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · <GemIcon size={15} />{s.gems} · {s.totals.kills.toLocaleString()} bots · {s.totals.heads.toLocaleString()} headshots · {s.totals.bosses} vaults</p>
    </div>
  );
}

function Heroes({ onChange }: { onChange: () => void }) {
  const s = useVault();
  return (
    <div>
      <p className="mb-2 text-xs font-bold opacity-75">Every Vaultstriker has a perk. Buy them with coins, or with the gems you find in the sectors and get for every vault you crack.</p>
      <div className="vs-heroes">
        {HEROES.map((h) => { const own = s.heroes.includes(h.id), on = s.hero === h.id, can = h.gems > 0 ? s.gems >= h.gems : s.coins >= h.price; return (
          <div key={h.id} className={`vs-hero ${on ? "sel" : ""}`}>
            <HeroFace h={h} dim={!own} />
            <p className="mt-1 truncate font-extrabold">{h.name}</p>
            <p className="truncate text-[11px] font-bold opacity-75">{h.title}</p>
            <p className="mt-1 text-[11px] font-extrabold" style={{ color: "#B8FF3A" }}>{h.perk}</p>
            <div className="mt-2">
              {own ? <button type="button" disabled={on} className="vs-btn vs-ghost w-full px-3 py-2 text-xs" onClick={() => { s.useHero(h.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> Playing</> : "Pick"}</button>
                : <button type="button" disabled={!can} className="vs-btn vs-cta w-full px-3 py-2 text-sm" onClick={() => { if (s.buyHero(h.id)) { sfx("buy"); onChange(); } }}>{!can && <Lock className="size-4" />}{h.gems > 0 ? <><GemIcon size={15} />{h.gems}</> : <><CoinIcon size={15} />{h.price.toLocaleString()}</>}</button>}
            </div>
          </div>
        ); })}
      </div>
      <p className="mt-3 text-center text-xs font-bold opacity-75">Playing now: {heroById(s.hero).name} · {heroById(s.hero).perk}</p>
    </div>
  );
}

/** a small pixel postcard of a world: its sky, sun or moon, floating block islands and what lies below */
function WorldThumb({ w, index }: { w: WorldDef; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = 96, H = 66; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, w.sky[0]); g.addColorStop(0.55, w.sky[1]); g.addColorStop(1, w.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let s = index * 97 + 13; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    if (w.night) { c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 22; i++) c.fillRect(Math.floor(r() * W), Math.floor(r() * H * 0.5), 1, 1); }
    c.fillStyle = w.sun; c.fillRect(66, 10, 10, 10); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(64, 8, 14, 14);
    const seaY = 50; const sg = c.createLinearGradient(0, seaY, 0, H); sg.addColorStop(0, w.seaA); sg.addColorStop(1, w.seaB); c.fillStyle = sg; c.fillRect(0, seaY, W, H - seaY);
    // floating islands of blocks
    const isl = [[8, 34, 18], [36, 40, 24], [70, 30, 18]];
    for (const [x, y, wd] of isl) {
      c.fillStyle = w.side[1]; c.fillRect(x + 2, y + 4, wd - 4, 6); c.fillRect(x + 5, y + 10, wd - 10, 4);
      c.fillStyle = w.side[0]; c.fillRect(x, y + 2, wd, 4);
      c.fillStyle = w.top[0]; c.fillRect(x, y, wd, 3); c.fillStyle = w.top[1]; for (let k = 0; k < wd; k += 4) c.fillRect(x + k, y, 2, 1);
      c.fillStyle = w.glow; c.fillRect(x + Math.floor(wd / 2), y - 3, 1, 3);
    }
    // the hero, tiny, on the middle island
    c.fillStyle = "#2C8CFF"; c.fillRect(46, 34, 3, 5); c.fillStyle = "#FFD2A8"; c.fillRect(45, 30, 5, 4); c.fillStyle = "#FF4A5A"; c.fillRect(45, 29, 5, 2);
  }, [w, index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage, best, onJump }: { stage: number; best: number; onJump: (n: number) => void }) {
  const cur = Math.floor((Math.min(stage, STAGES) - 1) / PER_WORLD);
  return (
    <div>
      <div className="vs-worlds">
        {WORLDS.map((w, i) => {
          const done = Math.max(0, Math.min(PER_WORLD, best - 1 - i * PER_WORLD)), lock = i * PER_WORLD + 1 > best;
          return (
            <button type="button" key={w.id} disabled={lock} className={`vs-world ${lock ? "lock" : ""} ${i === cur && stage <= STAGES ? "now" : ""}`} onClick={() => { if (!lock && i !== cur) onJump(i * PER_WORLD + 1); }}>
              <WorldThumb w={w} index={i} />
              <div className="lbl text-left"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{w.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{PER_WORLD} · {w.blurb}</p></div>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > STAGES ? `All ${STAGES} stages cleared! Remix stages never end.` : `Clear all ${STAGES} stages to unlock endless remix stages. Tap a world you've reached to replay it.`}</p>
    </div>
  );
}

function SetupSheet() {
  const s = useVault(), st = s.settings;
  return (
    <div>
      <div className="vs-set"><span>Look speed</span><input type="range" min={0.4} max={2.2} step={0.05} value={st.sens} onChange={(e) => s.setSettings({ sens: Number(e.target.value) })} /></div>
      <div className="vs-set"><span>Field of view · {Math.round(st.fov)}°</span><input type="range" min={64} max={96} step={1} value={st.fov} onChange={(e) => s.setSettings({ fov: Number(e.target.value) })} /></div>
      <div className="vs-set"><span>Auto-fire on phones<br /><small className="opacity-70">Shoots when the crosshair is on a bot</small></span><button type="button" aria-label="Auto-fire" className={`vs-sw ${st.autoFire ? "on" : ""}`} onClick={() => { s.setSettings({ autoFire: !st.autoFire }); sfx("tap"); }} /></div>
      <div className="vs-set"><span>Aim assist on phones<br /><small className="opacity-70">Gently pulls the crosshair onto bots</small></span><button type="button" aria-label="Aim assist" className={`vs-sw ${st.assist ? "on" : ""}`} onClick={() => { s.setSettings({ assist: !st.assist }); sfx("tap"); }} /></div>
      <div className="vs-set"><span>Invert look up / down</span><button type="button" aria-label="Invert look" className={`vs-sw ${st.invert ? "on" : ""}`} onClick={() => { s.setSettings({ invert: !st.invert }); sfx("tap"); }} /></div>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Castle key="i" className="size-5" stroke="#2CF4FF" />, "The Glitch Legion stole the sky vaults. Every stage is a raid: a codename, six to nine sectors floating over the clouds of twelve worlds, and a vault boss at the end."],
        [<Footprints key="i" className="size-5" stroke="#B8FF3A" />, "Parkour runs: jump the gaps (press jump again in the air to double jump), slide under lasers, bounce on pads, ride moving blocks and fly through rings. Fall and you lose a little health and land back where you stood."],
        [<Swords key="i" className="size-5" stroke="#FF8A3A" />, "Arenas lock behind you: wipe out every wave to open the gate. Climb sniper towers, cross gauntlets of belts, pushers and turrets, and hold the vault core until the timer runs out."],
        [<Bomb key="i" className="size-5" stroke="#FF7A1A" />, "Twelve guns, six cube bombs and eight powers. Grab coins, gems, hearts, medkits, ammo, bomb and gun crates, and power orbs. Spend coins in the Shop; gems buy the rarest Vaultstrikers."],
        [<HeartIcon key="i" className="size-5" stroke="#FF3A5A" />, "Get knocked out and a heart brings you back at the sector's checkpoint. Out of hearts and only that sector starts again. You're saved at every checkpoint, and the next stage starts by itself."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "1200 stages across twelve worlds, then endless remix stages that mix worlds, bosses and twists."],
      ].map(([i, t], k) => <div key={k} className="vs-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="vs-btn vs-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="vs-btn vs-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: React.ReactNode; wide?: boolean }) { return <span className={`vs-key ${wide ? "wide" : ""}`}>{k}</span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Move and look", phone: <><div className="vs-demo"><Footprints className="size-10" stroke="#2CF4FF" /><ScanEye className="size-10" stroke="#B8FF3A" /></div><p>Put your left thumb anywhere on the left side and slide it to move (push it all the way up to sprint). Drag anywhere on the right side to look around.</p></>, web: <><div className="vs-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Shift" wide /></div><p>WASD to move, Shift to sprint. Click the game and the mouse aims; Esc lets the mouse go and pauses.</p></> },
  { title: "Jump, slide, parkour", phone: <><p>JUMP jumps; tap it again in the air for a double jump. SLIDE while running slides under lasers and low bars. Bounce pads launch you over big gaps, and rings give you a boost.</p><p className="flex items-center gap-2"><Flag className="size-5" stroke="#B8FF3A" />The green marker always shows where to go.</p></>, web: <><div className="vs-demo"><Key k="Space" wide /><Key k="C" /></div><p>Space jumps; press it again in the air for a double jump. C slides while running. Bounce pads launch you over big gaps, and rings give you a boost.</p><p className="flex items-center gap-2"><Flag className="size-5" stroke="#B8FF3A" />The green marker always shows where to go.</p></> },
  { title: "Shoot, bomb, power up", phone: <><p>Hold FIRE to shoot and drag on it to aim at the same time. AIM zooms in. With auto-fire on, your gun shoots by itself when the crosshair is on a bot. BOMB throws a cube bomb, POWER opens your stored powers, SWAP changes guns.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF3A5A" />You&apos;re saved at every checkpoint.</p></>, web: <><div className="vs-demo"><Key k="Click" wide /><Key k="R" /><Key k="Q" /><Key k="G" /><Key k="E" /></div><p>Click to shoot, right-click to zoom, R reloads, Q or 1 2 3 swaps guns, G throws a cube bomb, X picks the bomb type, E uses a stored power.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF3A5A" />You&apos;re saved at every checkpoint.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="vs-tut vs-noaim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="vs-tutcard vs-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="vs-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="vs-tabs m-0 p-1"><button type="button" className={`vs-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`vs-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="vs-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="vs-tutbody">{phone ? st.phone : st.web}</div>
        <div className="vs-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="vs-btn vs-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="vs-btn vs-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="vs-btn vs-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's strike!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
