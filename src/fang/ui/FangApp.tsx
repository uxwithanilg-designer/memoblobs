"use client";
// Sunfang Run: the screens around the run — the home over the live 3D world (the camera circles the runner at the start
// of the saved leg behind a carved expedition card: the stage, the world, its legs, where you left off), the HUD (hearts,
// the stage, the leg card with its progress, the boss's bar, the colossus meter, coins, gems, distance, running powers;
// coin pops are drawn by the game), swipe controls anywhere on the screen plus BOMB, POWER and CAM buttons, the banners
// for "Stage … started!", every leg, the boss, "Caught!" and the stage win with no pages in between, the Shop (wrist
// guns, bombs, powers, upgrades), the Runners, the twelve worlds, help and the how-to.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Map as MapIcon, Play, X, Lock, Check, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Bomb, Shield, Magnet, Zap, Sparkles, Crosshair, Skull, ShoppingBag, Coins, Flame,
  Keyboard, Footprints, Hourglass, Heart as HeartIcon, Camera, Gem, Rocket, Feather, Swords, TrainTrack, Cable, Waves, Bridge, Mountain, Bird, Users, Sun, Info, Wind, Clover,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
type InputDir = "left" | "right" | "up" | "down";
import { TWIST_NAME, stagePlan, type StagePlan } from "../stages";
import {
  BOMBS, GUNS, LEG, MAX_UP, POWERS, RUNNERS, UPGRADES, WORLDS, DESIGNED_STAGES, STAGES_PER_WORLD, bombOf, gunOf, heartsMax, runnerOf, upCost,
  type GunDef, type LegKind, type PowerId, type RunnerDef, type UpgradeId,
} from "../data";
import { useFang, useFangHydrated } from "../save";
import { FANG_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { FangMusic } from "../music";
import { FANG_CSS } from "./styles";

type Sheet = "" | "shop" | "runners" | "worlds" | "help";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#E8A81A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8l1.5 3.3 3.6.4-2.7 2.4.8 3.5-3.2-1.8-3.2 1.8.8-3.5-2.7-2.4 3.6-.4z" fill="#C8860A" /></svg>;
}
function GemIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12l4 5-10 12L2 9z" fill="#2ED8F2" /><path d="M6 4l3 5h6l3-5M2 9h20M9 9l3 12 3-12" stroke="#0A6A8A" strokeWidth="1.3" fill="none" strokeLinejoin="round" /><path d="M7 5.5l1.6 2.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A6A" : "rgba(255,255,255,.14)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** the logo's crest: a golden sun medallion with a fanged colossus face */
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="sfcg" cx=".5" cy=".4" r=".6"><stop offset="0" stopColor="#FFF4B8" /><stop offset=".55" stopColor="#FFC83A" /><stop offset="1" stopColor="#D8701A" /></radialGradient>
        <linearGradient id="sfst" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3EE8C8" /><stop offset="1" stopColor="#0E7A72" /></linearGradient>
      </defs>
      <g className="rays" opacity=".9">{Array.from({ length: 16 }, (_, i) => <path key={i} d="M100 8l9 34h-18z" fill={i % 2 ? "#FFB03A" : "#FFE27A"} transform={`rotate(${i * 22.5} 100 100)`} />)}</g>
      <circle cx="100" cy="100" r="56" fill="url(#sfcg)" stroke="#2A1404" strokeWidth="6" />
      <circle cx="100" cy="100" r="44" fill="none" stroke="#B8600E" strokeWidth="3" strokeDasharray="6 6" />
      <path d="M74 92l14-8M126 92l-14-8" stroke="#2A1404" strokeWidth="6" strokeLinecap="round" />
      <circle cx="84" cy="98" r="6" fill="url(#sfst)" stroke="#2A1404" strokeWidth="3" /><circle cx="116" cy="98" r="6" fill="url(#sfst)" stroke="#2A1404" strokeWidth="3" />
      <path d="M80 118q20 14 40 0" fill="none" stroke="#2A1404" strokeWidth="5" strokeLinecap="round" />
      <path d="M86 120l4 10 4-8M114 120l-4 10-4-8" fill="#FFF8EA" stroke="#2A1404" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
const LEG_ICON: Record<LegKind, (c?: string) => React.ReactNode> = {
  run: (c) => <Footprints className="size-3.5" stroke={c ?? "currentColor"} />, gauntlet: (c) => <Flame className="size-3.5" stroke={c ?? "currentColor"} />,
  cart: (c) => <TrainTrack className="size-3.5" stroke={c ?? "currentColor"} />, zip: (c) => <Cable className="size-3.5" stroke={c ?? "currentColor"} />,
  river: (c) => <Waves className="size-3.5" stroke={c ?? "currentColor"} />, bridges: (c) => <Bridge className="size-3.5" stroke={c ?? "currentColor"} />,
  ambush: (c) => <Swords className="size-3.5" stroke={c ?? "currentColor"} />, crumble: (c) => <Mountain className="size-3.5" stroke={c ?? "currentColor"} />,
  glide: (c) => <Feather className="size-3.5" stroke={c ?? "currentColor"} />, boss: (c) => <Skull className="size-3.5" stroke={c ?? "currentColor"} />,
};
const POWER_ICON: Record<PowerId, (c: string, cls?: string) => React.ReactNode> = {
  magnet: (c, k = "size-5") => <Magnet className={k} stroke={c} strokeWidth={2.6} />, shield: (c, k = "size-5") => <Shield className={k} stroke={c} strokeWidth={2.6} />,
  boost: (c, k = "size-5") => <Wind className={k} stroke={c} strokeWidth={2.6} />, wings: (c, k = "size-5") => <Bird className={k} stroke={c} strokeWidth={2.6} />,
  double: (c, k = "size-5") => <Coins className={k} stroke={c} strokeWidth={2.6} />, slowmo: (c, k = "size-5") => <Hourglass className={k} stroke={c} strokeWidth={2.6} />,
};
function GunMark({ g, big = false }: { g: GunDef; big?: boolean }) {
  const c = big ? "size-8" : "size-4 shrink-0";
  return g.kind === "rocket" ? <Rocket className={c} stroke={g.col} strokeWidth={2.4} /> : g.kind === "chain" ? <Zap className={c} stroke={g.col} strokeWidth={2.4} /> : g.kind === "flame" ? <Flame className={c} stroke={g.col} strokeWidth={2.4} /> : <Crosshair className={c} stroke={g.col} strokeWidth={2.4} />;
}
/** a portrait of a runner from their colours: face, hair, hat, jacket and scarf */
function RunnerFace({ r, dim = false }: { r: RunnerDef; dim?: boolean }) {
  const hair = r.hair, w = 30 * r.build;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" style={dim ? { filter: "grayscale(1) brightness(.55)" } : undefined}>
      <ellipse cx="50" cy="94" rx="30" ry="5" fill="rgba(0,0,0,.3)" />
      {r.hairStyle === "long" && <path d="M30 40q-4 34 6 46h28q10-12 6-46z" fill={hair} />}
      <path d={`M${50 - w} 96q0-26 ${w} -30q${w} 4 ${w} 30z`} fill={r.top} stroke="#1A1004" strokeWidth="2.5" />
      <path d={`M${50 - w * 0.4} 70l${w * 0.4} 10 ${w * 0.4}-10`} fill="none" stroke={r.top2} strokeWidth="4" />
      <path d="M36 64q14 10 28 0l-2 7q-12 7-24 0z" fill={r.scarf} stroke="#1A1004" strokeWidth="2" />
      <path d="M62 66l10 14-6 2-8-12z" fill={r.scarf} stroke="#1A1004" strokeWidth="2" />
      <rect x="44" y="54" width="12" height="10" rx="3" fill={r.skin} />
      <ellipse cx="50" cy="40" rx="17" ry="19" fill={r.skin} stroke="#1A1004" strokeWidth="2.5" />
      {r.hairStyle === "pony" && <><path d="M33 36q2-20 17-20t17 20q-6-9-17-9t-17 9z" fill={hair} /><path d="M64 30q14 6 10 26q-4-10-10-12z" fill={hair} /></>}
      {r.hairStyle === "short" && <path d="M33 36q1-19 17-19t17 19q-4-7-17-7t-17 7z" fill={hair} />}
      {r.hairStyle === "bun" && <><circle cx="50" cy="16" r="7" fill={hair} /><path d="M33 36q2-19 17-19t17 19q-6-8-17-8t-17 8z" fill={hair} /></>}
      {r.hairStyle === "spiky" && <path d="M33 34l2-12 6 5 3-10 6 7 5-8 4 9 6-4 1 13q-8-6-17-6t-16 6z" fill={hair} />}
      {r.hairStyle === "long" && <path d="M33 38q1-21 17-21t17 21q-5-9-17-9t-17 9z" fill={hair} />}
      {r.hairStyle === "mohawk" && <path d="M45 30l2-16 3 4 3-4 2 16z" fill={hair} />}
      {r.hairStyle === "braid" && <><path d="M33 36q2-19 17-19t17 19q-6-8-17-8t-17 8z" fill={hair} /><path d="M64 38q6 12 2 26" stroke={hair} strokeWidth="5" strokeLinecap="round" strokeDasharray="4 2" fill="none" /></>}
      {r.hat === "goggles" && <><rect x="33" y="24" width="34" height="6" rx="3" fill="#4A2E1E" /><circle cx="43" cy="27" r="5" fill="#7AF2E6" stroke="#1A1004" strokeWidth="2" /><circle cx="57" cy="27" r="5" fill="#7AF2E6" stroke="#1A1004" strokeWidth="2" /></>}
      {r.hat === "helmet" && <path d="M31 34q0-20 19-20t19 20h4v4H27v-4z" fill={r.top2} stroke="#1A1004" strokeWidth="2.5" />}
      {r.hat === "hood" && <path d="M28 46q-2-32 22-32t22 32q-4-14-22-14t-22 14z" fill={r.top} stroke="#1A1004" strokeWidth="2.5" />}
      {r.hat === "wide" && <><ellipse cx="50" cy="26" rx="28" ry="6" fill="#8A6A3A" stroke="#1A1004" strokeWidth="2.5" /><path d="M38 26q0-12 12-12t12 12z" fill="#8A6A3A" stroke="#1A1004" strokeWidth="2.5" /></>}
      {r.hat === "visor" && <path d="M32 34h36l-3 8H35z" fill={r.top2} opacity=".85" stroke="#1A1004" strokeWidth="2" />}
      {r.hat === "band" && <rect x="33" y="27" width="34" height="5" rx="2" fill={r.scarf} />}
      {r.hat === "captain" && <><path d="M32 28q0-14 18-14t18 14z" fill="#1A2A5A" stroke="#1A1004" strokeWidth="2.5" /><rect x="30" y="27" width="40" height="5" rx="2" fill="#1A1004" /><circle cx="50" cy="21" r="3" fill="#F2C23A" /></>}
      {r.hat !== "visor" && <><circle cx="44" cy="41" r="2.4" fill="#1A1004" /><circle cx="56" cy="41" r="2.4" fill="#1A1004" /></>}
      <path d="M45 49q5 4 10 0" fill="none" stroke="#1A1004" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function FangApp({ slug }: { slug: string; title: string }) {
  const ready = useFangHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useFang();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [flash, setFlash] = useState<{ n: number; color: string }>({ n: 0, color: "" });
  const [white, setWhite] = useState(0);
  const [tray, setTray] = useState(false);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [cam, setCam] = useState("classic");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const gemsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  const [swipeHint, setSwipeHint] = useState(false);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 20000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners queue behind each other so "Stage started" and the first leg never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000, kick?: string) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, kick }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#FFF8EA") => { if (!text) return; const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Waking the colossus"); void audio.preload(UI_SOUNDS); void audio.preload(FANG_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<FangMusic | null>(null);
  useEffect(() => { const m = new FangMusic(); music.current = m; m.menu(); if (process.env.NODE_ENV !== "production") (window as unknown as { __fangMusic: FangMusic }).__fangMusic = m; return () => { m.dispose(); music.current = null; }; }, []);
  /** every leg gets its own tune: the world's band, a fresh seed per stage and leg; set pieces hotter, bosses hottest */
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const p = g.plan, W = p.world, l = p.legs[g.legI], k = l?.kind ?? "run";
    const heat: 0 | 1 | 2 | 3 = k === "boss" ? 3 : k === "run" || k === "bridges" ? 1 : 2;
    music.current?.play({ band: p.remix ? WORLDS[(p.n * 7) % WORLDS.length].band : W.band, scale: W.scale, bpm: W.bpm, root: W.root, seed: p.seed * 31 + g.legI * 7919 + 17, heat });
    music.current?.hitFill();
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current || e.resumed; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.codename}${e.twist ? ` · ${e.twist}` : ""}${back && e.leg > 0 ? ` · leg ${e.leg + 1}` : ""}`, "#FFE27A", 2600, e.world);
        break;
      }
      case "leg": {
        tune();
        const L = LEG[e.kind];
        if (e.kind === "boss") say(`Final leg: ${L.title}`, e.hint, L.col, 2400, e.name);
        else say(L.title, `${e.name} · ${e.hint}`, L.col, 2300, `Leg ${e.i + 1} of ${e.n}`);
        break;
      }
      case "stageClear": {
        say(`${e.label} cleared!`, `+${e.coins} coins${e.gems ? ` · +${e.gems} gem` : ""}${e.heart ? " · +1 heart" : ""} · next stage coming up`, "#FFC83A", 2800, "Through the sun gate");
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("fang_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "world": setWhite((n) => n + 1); say(e.name, e.blurb, "#8AF4DE", 3000, "A new world"); break;
      case "boss": music.current?.hitFill(); say(`${e.name}!`, e.title, "#FF6A7A", 2600, "Boss"); break;
      case "bossDown": say(`${e.name} defeated!`, `+${e.coins} coins · run for the sun gate!`, "#FFC83A", 2600); break;
      case "hit": toastIt(`${e.why} · ${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left`, "#FF7A8A"); break;
      case "caught": say("Caught!", "The Sunfang got you · this leg starts again, hearts refilled", "#FF7A8A", 2600); break;
      case "power": { const p = POWERS.find((q) => q.id === e.id)!; toastIt(`${p.name}!`, p.col); break; }
      case "pickup": if (e.what === "heart") toastIt("+1 heart", "#FF7A9A"); else if (e.what === "full") toastIt(`Hearts full · +${e.n} coins`, "#FFD23A"); break;
      case "combo": toastIt(`${e.n} combo! +${e.coins} coins`, "#FFE27A"); break;
      case "toast": toastIt(e.text, e.tone === "bad" ? "#FF6A7A" : e.tone === "good" ? "#5AF2A8" : "#FFF8EA"); break;
      case "flash": if (e.color.toUpperCase() === "#FF3A4A") setFlash((f) => ({ n: f.n + 1, color: "rgba(255,40,70,.55)" })); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useFang.getState();
    coinsRef.current = s.coins; gemsRef.current = s.gems;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, leg: s.leg, coins: s.coins, gems: s.gems, hearts: Math.max(1, s.hearts), runner: s.runner, gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useFang.getState().setCoins(coinsRef.current); }, 900); },
      onGems: (n) => { gemsRef.current = n; useFang.getState().setGems(n); },
      onHearts: (n) => useFang.getState().setHearts(n),
      onBombs: (b) => useFang.getState().setBombs(b),
      onPowers: (p) => useFang.getState().setPowers(p),
      onCheckpoint: (stage, leg) => useFang.getState().checkpoint(stage, leg),
      onTotals: (t) => useFang.getState().addTotals(t),
      onBestRun: (m) => useFang.getState().setBestRun(m),
    });
    gameRef.current = g;
    g.attract(s.stage, s.leg);
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useFang.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useFang.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ runner: s.runner, gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades } });
    g.setCoins(s.coins); coinsRef.current = s.coins; g.setGems(s.gems); gemsRef.current = s.gems; g.setHearts(Math.max(1, s.hearts));
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useFang.getState(); resumed.current = s.leg > 0;
    if (g.stage !== s.stage || g.legI !== s.leg) g.attract(s.stage, s.leg);
    // the game held its stage and leg news while the home screen was up: play() raises the banners now
    g.play(); tune();
    resumed.current = false;
    if (s.totals.metres < 600) { setSwipeHint(true); window.setTimeout(() => setSwipeHint(false), 9000); }
  }, [refreshGear, tune]);
  const play = useCallback(() => { sfx("start"); if (!useFang.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useFang.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); setTray(false); if (g) { const s = useFang.getState(); g.attract(s.stage, s.leg); music.current?.menu(); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this leg", onSelect: () => { gameRef.current?.restartLeg(); } },
      { id: "home", label: "Shop", onSelect: () => { home(); setSheet("shop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const firePower = useCallback((id: PowerId) => {
    const g = gameRef.current; if (!g) return;
    if (g.useStored(id)) setTray(false);
    else { sfx("tap", { rate: 0.7 }); const have = useFang.getState().powers[id] ?? 0; toastIt(have <= 0 ? "None left: get more in the Shop" : "Already on", "#FF6A7A"); }
  }, [toastIt]);

  // ---------------------------------------------------------------- swipes
  const sw = useRef<{ id: number; x: number; y: number; last: InputDir | null } | null>(null);
  const onDown = (e: React.PointerEvent) => { if (sw.current) return; sw.current = { id: e.pointerId, x: e.clientX, y: e.clientY, last: null }; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const s = sw.current; if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y, th = Math.max(22, Math.min(window.innerWidth, window.innerHeight) * 0.045);
    if (Math.hypot(dx, dy) < th) return;
    const g = gameRef.current; if (!g) return;
    const dir: InputDir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
    // the finger keeps going the same way: one swipe, one move (a long swipe never jumps two lanes)
    s.x = e.clientX; s.y = e.clientY;
    if (dir === s.last) return;
    // a new direction without lifting the finger is a new swipe (left then up, say)
    g.input(dir); s.last = dir;
  };
  const onUp = (e: React.PointerEvent) => { if (sw.current?.id === e.pointerId) sw.current = null; };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && !!hud;
  const cine = playing && (hud.mode === "intro" || hud.mode === "caught");
  const running = playing && (hud.mode === "run" || hud.mode === "clear" || hud.mode === "intro");
  const bm = bombOf(save.bomb), bombsLeft = save.bombs[save.bomb] ?? 0, anyBombs = BOMBS.reduce((a, b) => a + (save.bombs[b.id] ?? 0), 0);
  const powerCount = POWERS.reduce((a, p) => a + (save.powers[p.id] ?? 0), 0);
  const hearts = hud?.hearts ?? save.hearts, heartCap = heartsMax(save.upgrades.hearts, save.runner);
  const lcol = hud ? LEG[hud.legKind].col : "#FFC83A";

  return (
    <div className={`sf-root ${touchDevice ? "sf-touch" : ""}`} data-slug={slug}>
      <style>{FANG_CSS}</style>
      <div ref={host} className="sf-stage" />
      <div className={`sf-bars ${cine ? "on" : ""}`} />
      {white > 0 && <div key={white} className="sf-white" />}

      {screen === "home" && (
        <div className="sf-ui">
          <div className="sf-home">
            <div className="flex flex-col items-center">
              <div className="sf-logo" aria-label="Sunfang Run"><Crest /><span className="a">SUNFANG</span><span className="b">RUN</span></div>
              <p className="sf-tag">Grab the idol · Outrun the colossus</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} leg={save.leg} />
              <div className="flex w-[min(470px,100%)] items-center justify-between gap-2 px-1">
                <span className="sf-pill sf-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="sf-pill sf-glass"><GemIcon />{save.gems}</span>
                <span className="sf-pill sf-glass max-w-[38%]"><GunMark g={gunOf(save.gun)} /><span className="truncate">{gunOf(save.gun).name}</span></span>
                <span className="sf-pill sf-glass"><Heart size={16} />{Math.max(1, save.hearts)}/{heartCap}</span>
              </div>
              <button type="button" className="sf-btn sf-cta w-[min(470px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sf-display">{save.leg > 0 ? `Resume leg ${save.leg + 1}` : save.stage === 1 ? "Run!" : `Run stage ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(470px,100%)] grid-cols-4 gap-2">
                <button type="button" className="sf-btn sf-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" stroke="#FFB03A" /> Shop</button>
                <button type="button" className="sf-btn sf-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("runners"); }}><Users className="size-5" stroke="#3EE8C8" /> Runners</button>
                <button type="button" className="sf-btn sf-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" stroke="#FFE27A" /> Worlds</button>
                <button type="button" className="sf-btn sf-ghost flex-col gap-1 py-2.5 text-xs" onClick={() => { sfx("open"); setSheet("help"); }}><Info className="size-5" stroke="#FF8AAA" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {playing && (
        <div className={`sf-hud ${cine ? "sf-cine" : ""}`}>
          <div className="sf-swipe" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
          <div className="sf-danger" style={{ ["--d" as string]: String(hud.chase > 0.55 && hud.mode === "run" ? (hud.chase - 0.55) * 1.1 : 0) }} />
          {flash.n > 0 && <div key={flash.n} className="sf-flash" style={{ ["--fc" as string]: flash.color }} />}
          <div className="sf-tl">
            <div className="sf-hearts sf-glass">{Array.from({ length: heartCap }, (_, i) => <Heart key={i} size={15} on={i < hearts} />)}</div>
            <span className="sf-stg sf-glass">{hud.label} · {hud.world}</span>
          </div>
          <div className="sf-tc sf-keep">
            {hud.boss ? (
              <div className="sf-boss sf-glass"><Skull className="size-3.5" stroke="#FF4A6A" /><span className="truncate">{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} /></div></div>
            ) : (
              <div className="sf-obj sf-glass">
                <p className="t" style={{ color: lcol }}>Leg {hud.legI + 1}/{hud.legN} · {LEG[hud.legKind].title}</p>
                <p className="l">{hud.legName}{hud.twist ? ` · ${hud.twist}` : ""}</p>
                <div className="bar"><i style={{ width: `${hud.legT * 100}%` }} /></div>
              </div>
            )}
            <div className="sf-dots" style={{ ["--c" as string]: lcol }}>{Array.from({ length: hud.legN }, (_, i) => <i key={i} className={`${i < hud.legI ? "done" : i === hud.legI ? "now" : ""} ${i === hud.legN - 1 && i !== hud.legI ? "boss" : ""}`} />)}</div>
            {hud.chase > 0.25 && hud.ride !== "zip" && hud.ride !== "glide" && !hud.boss && (
              <div className={`sf-chase sf-glass ${hud.chase > 0.7 ? "hot" : ""}`}><Sun className="size-3.5" /><span>SUNFANG</span><div className="m"><i style={{ width: `${hud.chase * 100}%` }} /></div></div>
            )}
          </div>
          <div className="sf-tr">
            <span className="sf-pill sf-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="sf-pill sf-glass"><GemIcon size={16} />{hud.gems}</span>
            <span className="sf-dist">{hud.dist.toLocaleString()}<small>m</small></span>
            {hud.combo >= 5 && <span className="sf-combo">×{hud.combo}</span>}
            {hud.powers.length > 0 && (
              <div className="sf-armed">
                {hud.powers.map((p) => { const d = POWERS.find((q) => q.id === p.id)!; return <span key={p.id} style={{ ["--c" as string]: d.col, ["--f" as string]: `${(p.t / Math.max(0.1, p.dur)) * 100}%` }} title={d.name}>{POWER_ICON[p.id](d.col, "size-4")}</span>; })}
              </div>
            )}
          </div>

          {swipeHint && touchDevice && running && hud.mode !== "intro" && <div className="sf-swipehint"><div className="hand" /><span>Swipe ← → to turn & dodge · ↑ jump · ↓ slide</span></div>}
          {swipeHint && !touchDevice && running && hud.mode !== "intro" && <div className="sf-hint sf-glass" style={{ color: "#FFE27A" }}><Keyboard className="size-5" />← → turn & dodge · ↑ jump · ↓ slide</div>}

          {/* buttons */}
          {running && (
            <div className="sf-left">
              <button type="button" aria-label="Camera (C)" className="sf-act sm" style={{ ["--b1" as string]: "#2A8A9A" }} onPointerDown={(e) => { e.stopPropagation(); const m = gameRef.current?.cycleCam(); if (m) setCam(m); }}><Camera className="size-5" /><small>{touchDevice ? cam.toUpperCase() : `CAM · C`}</small></button>
            </div>
          )}
          {running && (
            <div className="sf-right">
              {tray && <PowerTray powers={save.powers} onFire={firePower} />}
              <div className="sf-row">
                <button type="button" aria-label="Powers" className={`sf-act sm ${tray ? "on" : ""} ${powerCount <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: "#8A5AE8" }} onPointerDown={(e) => { e.stopPropagation(); sfx("open"); setTray((t) => !t); }}><Sparkles className="size-5" /><b className="cnt">{powerCount}</b><small>{touchDevice ? "POWER" : "POWER · Q"}</small></button>
                <button type="button" aria-label={`${bm.name} (B)`} className={`sf-act ${anyBombs <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: bm.col }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.throwBomb(); }}><Bomb className="size-7" /><b className="cnt">{bombsLeft > 0 ? bombsLeft : anyBombs}</b><small>{touchDevice ? "BOMB" : "BOMB · B"}</small></button>
              </div>
            </div>
          )}
          {!touchDevice && keysHint && running && !swipeHint && <div className="sf-keys sf-glass">← → or A / D turn & dodge · ↑ / W / Space jump · ↓ / S slide · B bomb · Q power · C camera · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sf-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="sf-shine" />
            {banner.kick && <p className="sf-kick">{banner.kick}</p>}
            <p className="sf-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="sf-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="sf-toast sf-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="sf-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="sf-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="sf-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "runners" ? "Runners" : sheet === "worlds" ? "The twelve worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="sf-btn sf-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sf-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "runners" && <Runners onChange={refreshGear} />}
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

function PowerTray({ powers, onFire }: { powers: Record<PowerId, number>; onFire: (id: PowerId) => void }) {
  return (
    <div className="sf-tray sf-glass">
      {POWERS.map((p) => { const n = powers[p.id] ?? 0; return (
        <button key={p.id} type="button" aria-label={p.name} title={`${p.name}: ${p.blurb}`} className={`sf-act ${n <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: p.col }} onPointerDown={(e) => { e.stopPropagation(); onFire(p.id); }}>
          {POWER_ICON[p.id]("#fff")}<b className="cnt">{n}</b><small>{p.name.split(" ").pop()!.toUpperCase()}</small>
        </button>
      ); })}
    </div>
  );
}

function StageCard({ plan, leg }: { plan: StagePlan; leg: number }) {
  return (
    <div className="sf-card sf-glass">
      <div className="stub"><small>STAGE</small><b>{plan.n}</b><small>{plan.remix ? "REMIX" : `OF ${DESIGNED_STAGES}`}</small></div>
      <div className="body">
        <div className="flex items-center justify-between gap-2">
          <span className="sf-kicker truncate"><Sun className="size-3.5 shrink-0" /><span className="truncate">{plan.world.name}{plan.night ? " · Night" : ""}</span></span>
          <span className="shrink-0 text-xs font-extrabold opacity-80">{plan.legs.length} legs</span>
        </div>
        <p className="sf-display mt-2 truncate text-[22px] leading-tight">{plan.codename}</p>
        <p className="truncate text-xs font-bold opacity-75">{plan.twist ? `${TWIST_NAME[plan.twist]} · ` : ""}Boss: {plan.boss.name}</p>
        <div className="sf-legs">{plan.legs.map((l, i) => <span key={i} className={`sf-l ${i < leg ? "done" : i === leg ? "now" : ""} ${l.kind === "boss" ? "boss" : ""}`} style={{ ["--c" as string]: LEG[l.kind].col }}>{i < leg ? <Check className="size-3" /> : LEG_ICON[l.kind]()}{LEG[l.kind].title}</span>)}</div>
        {leg > 0 && <p className="mt-2 truncate text-xs font-extrabold" style={{ color: "#FFC83A" }}>Resume: leg {leg + 1} · {plan.legs[leg]?.name}</p>}
        <div className="sf-bar"><i style={{ width: `${(leg / plan.legs.length) * 100}%` }} /></div>
      </div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  hearts: <HeartIcon className="size-8" stroke="#FF4A6A" />, gun: <Crosshair className="size-8" stroke="#FFD23A" />, magnet: <Magnet className="size-8" stroke="#FF5A7A" />,
  shield: <Shield className="size-8" stroke="#5AB8FF" />, boost: <Wind className="size-8" stroke="#FFB03A" />, wings: <Bird className="size-8" stroke="#B07AFF" />,
  coins: <Clover className="size-8" stroke="#FFE27A" />, bombs: <Bomb className="size-8" stroke="#FF8A3A" />, chase: <Footprints className="size-8" stroke="#7AF2E6" />,
};
function Shop({ onChange }: { onChange: () => void }) {
  const s = useFang();
  const [tab, setTab] = useState<"guns" | "bombs" | "powers" | "upgrades">("guns");
  const price = (n: number, can: boolean) => <>{!can ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{n.toLocaleString()}</>;
  return (
    <div>
      <div className="sf-tabs">{([["guns", "Wrist guns"], ["bombs", "Bombs"], ["powers", "Powers"], ["upgrades", "Upgrades"]] as const).map(([t, l]) => <button type="button" key={t} className={`sf-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{l}</button>)}</div>
      {tab === "guns" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Your wrist gun aims and fires by itself at guardians, totems, flyers, raiders and the boss ahead of you.</p>
        {GUNS.map((g) => { const own = s.guns.includes(g.id), on = s.gun === g.id; return (
          <div key={g.id} className={`sf-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><GunMark g={g} big /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{g.name}</p><p className="text-xs opacity-75">{g.blurb}</p><div className="sf-stat"><span>Damage {g.kind === "spread" ? `${g.dmg}×5` : g.dmg}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash > 0 && <span>Blast {g.splash} m</span>}{g.kind === "chain" && <span>Chains ×3</span>}</div></div>
            {own ? <button type="button" disabled={on} className="sf-btn sf-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useGun(g.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
              : <button type="button" disabled={s.coins < g.price} className="sf-btn sf-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyGun(g.id)) { sfx("buy"); onChange(); } }}>{price(g.price, s.coins >= g.price)}</button>}
          </div>
        ); })}
      </>}
      {tab === "bombs" && <>
        <p className="mt-1 text-xs font-bold opacity-75">BOMB throws the one you picked down the path: it blasts traps and foes out of the way (and hits the boss). Crates on the path hold more.</p>
        {BOMBS.map((b) => { const on = s.bomb === b.id, n = s.bombs[b.id] ?? 0; return (
          <div key={b.id} className={`sf-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><Bomb className="size-8" stroke={b.col} strokeWidth={2.4} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{b.blurb}</p><div className="sf-stat">{b.dmg > 0 && <span>Power {b.dmg}</span>}{b.radius > 0 && <span>Size {b.radius} m</span>}<span>Pack of {b.pack}</span></div></div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" disabled={s.coins < b.price} className="sf-btn sf-cta px-3 py-2 text-sm" onClick={() => { if (s.buyBomb(b.id)) { sfx("buy"); onChange(); } }}>{price(b.price, s.coins >= b.price)}</button>
              {n > 0 && !on && <button type="button" className="sf-btn sf-ghost px-3 py-1 text-xs" onClick={() => { s.useBomb(b.id); sfx("equip"); onChange(); }}>Use</button>}
            </div>
          </div>
        ); })}
      </>}
      {tab === "powers" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Glowing orbs on the path turn a power on by itself. Powers you buy wait on the POWER button.</p>
        {POWERS.map((p) => { const n = s.powers[p.id] ?? 0; return (
          <div key={p.id} className="sf-item">
            <div className="grid size-12 shrink-0 place-items-center">{POWER_ICON[p.id](p.col, "size-8")}</div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{p.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{p.blurb} · {p.dur} s</p></div>
            <button type="button" disabled={s.coins < p.price} className="sf-btn sf-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyPower(p.id)) { sfx("buy"); onChange(); } }}>{price(p.price, s.coins >= p.price)}</button>
          </div>
        ); })}
      </>}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="sf-item">
          <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="sf-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="sf-btn sf-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · <GemIcon size={15} />{s.gems} · {Math.round(s.totals.metres / 1000).toLocaleString()} km run · {s.totals.foes.toLocaleString()} foes · {s.totals.bosses} bosses</p>
    </div>
  );
}

function Runners({ onChange }: { onChange: () => void }) {
  const s = useFang();
  return (
    <div>
      <p className="mb-2 text-xs font-bold opacity-75">Every runner has a perk. Buy them with coins, or with the gems you find on the path and get for every fifth stage.</p>
      <div className="sf-runners">
        {RUNNERS.map((r) => { const own = s.runners.includes(r.id), on = s.runner === r.id, can = r.gems > 0 ? s.gems >= r.gems : s.coins >= r.price; return (
          <div key={r.id} className={`sf-runner ${on ? "sel" : ""}`}>
            <RunnerFace r={r} dim={!own} />
            <p className="mt-1 truncate font-extrabold">{r.name}</p>
            <p className="truncate text-[11px] font-bold opacity-75">{r.title}</p>
            <p className="mt-1 text-[11px] font-extrabold" style={{ color: "#8AF4DE" }}>{r.perk}</p>
            <div className="mt-2">
              {own ? <button type="button" disabled={on} className="sf-btn sf-ghost w-full px-3 py-2 text-xs" onClick={() => { s.useRunner(r.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> Running</> : "Pick"}</button>
                : <button type="button" disabled={!can} className="sf-btn sf-cta w-full px-3 py-2 text-sm" onClick={() => { if (s.buyRunner(r.id)) { sfx("buy"); onChange(); } }}>{!can && <Lock className="size-4" />}{r.gems > 0 ? <><GemIcon size={15} />{r.gems}</> : <><CoinIcon size={15} />{r.price.toLocaleString()}</>}</button>}
            </div>
          </div>
        ); })}
      </div>
      <p className="mt-3 text-center text-xs font-bold opacity-75">Running now: {runnerOf(s.runner).name} · {runnerOf(s.runner).blurb}</p>
    </div>
  );
}

function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const w = WORLDS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.7);
    g.addColorStop(0, w.sky[0]); g.addColorStop(0.55, w.sky[1]); g.addColorStop(1, w.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let s = index * 97 + 13; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    if (w.stars) { c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 28; i++) c.fillRect(r() * W, r() * H * 0.45, 1, 1); }
    if (w.aurora) { c.globalAlpha = 0.35; const ag = c.createLinearGradient(0, 0, W, 0); ag.addColorStop(0, "#3AF2A8"); ag.addColorStop(0.5, "#7A8AFF"); ag.addColorStop(1, "#3AF2A8"); c.fillStyle = ag; c.beginPath(); c.moveTo(0, 22); for (let x = 0; x <= W; x += 8) c.lineTo(x, 18 + Math.sin(x / 18) * 8); c.lineTo(W, 40); c.lineTo(0, 40); c.fill(); c.globalAlpha = 1; }
    // the sun or the moon
    const sx = W * 0.72, sy = H * (0.42 - w.sun.elev * 0.006), sr = 6 + w.sun.size * 3, sg = c.createRadialGradient(sx, sy, 1, sx, sy, sr * 3);
    sg.addColorStop(0, w.sun.col); sg.addColorStop(0.3, w.sun.col + "AA"); sg.addColorStop(1, w.sun.col + "00"); c.fillStyle = sg; c.fillRect(sx - sr * 3, sy - sr * 3, sr * 6, sr * 6);
    c.fillStyle = w.sun.moon ? "#F2F2FF" : "#FFFDF0"; c.beginPath(); c.arc(sx, sy, sr * 0.6, 0, Math.PI * 2); c.fill();
    // far silhouettes
    const horizon = H * 0.6;
    for (let layer = 0; layer < 2; layer++) {
      c.fillStyle = layer ? w.far.b : w.far.a; c.globalAlpha = layer ? 1 : 0.6; c.beginPath(); c.moveTo(0, horizon);
      for (let x = 0; x <= W; x += 4) {
        const k = x / W * 7 + index * 3 + layer * 2; let y = 0;
        switch (w.far.kind) {
          case "peaks": case "icepeaks": y = Math.abs(Math.sin(k * 1.3)) * 22 + Math.abs(Math.sin(k * 3.1)) * 6; break;
          case "jungle": y = 8 + Math.sin(k * 3) * 3 + Math.abs(Math.sin(k * 7)) * 4; break;
          case "pyramids": { const p = ((x + index * 13 + layer * 30) % 60) / 60; y = (1 - Math.abs(p - 0.5) * 2) * (layer ? 16 : 26); break; }
          case "volcano": y = Math.max(0, 30 - Math.abs(x - W * 0.35) * 0.5) + 3; break;
          case "pagodas": case "sakura": y = 6 + (Math.floor(x / 9 + layer) % 4 === 0 ? 18 : 0) + Math.sin(k * 2) * 3; break;
          case "spires": case "crystals": y = 4 + (Math.floor(x / 6 + index) % 5 === 0 ? 26 : Math.floor(x / 6) % 3 === 0 ? 12 : 0); break;
          case "citadel": y = 10 + (Math.floor(x / 8) % 3 === 0 ? 14 : 4); break;
          case "ruins": y = 6 + (Math.floor(x / 7) % 4 === 0 ? 12 : 2); break;
          case "ziggurat": { const p = Math.abs(x - W * 0.5) / (W * 0.4); y = Math.max(0, Math.floor((1 - p) * 6) * 5); break; }
        }
        c.lineTo(x, horizon - y * (layer ? 0.7 : 1));
      }
      c.lineTo(W, horizon); c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
    // what lies below the cliff path
    const bg = c.createLinearGradient(0, horizon, 0, H); bg.addColorStop(0, w.below.a); bg.addColorStop(1, w.below.b); c.fillStyle = bg; c.fillRect(0, horizon, W, H - horizon);
    // the cliff path running into the distance, with pillars
    c.fillStyle = w.path.trim; c.beginPath(); c.moveTo(W * 0.47, horizon); c.lineTo(W * 0.53, horizon); c.lineTo(W * 0.86, H); c.lineTo(W * 0.14, H); c.closePath(); c.fill();
    c.fillStyle = w.path.base; c.beginPath(); c.moveTo(W * 0.48, horizon); c.lineTo(W * 0.52, horizon); c.lineTo(W * 0.8, H); c.lineTo(W * 0.2, H); c.closePath(); c.fill();
    c.strokeStyle = w.path.accent; c.lineWidth = 1; for (let i = 1; i < 6; i++) { const y = horizon + (H - horizon) * Math.pow(i / 6, 1.6), hw = (0.02 + 0.3 * Math.pow(i / 6, 1.6)) * W; c.beginPath(); c.moveTo(W / 2 - hw, y); c.lineTo(W / 2 + hw, y); c.stroke(); }
    if (w.path.glow) { c.strokeStyle = w.path.accent; c.shadowColor = w.path.accent; c.shadowBlur = 6; c.beginPath(); c.moveTo(W / 2, horizon + 4); c.lineTo(W / 2, H); c.stroke(); c.shadowBlur = 0; }
    c.fillStyle = w.path.trim;
    for (let i = 1; i < 5; i++) { const t = Math.pow(i / 5, 1.5), y = horizon + (H - horizon) * t, hw = (0.03 + 0.34 * t) * W, ph = 6 + t * 28, pw = 1 + t * 5; c.fillRect(W / 2 - hw - pw, y - ph, pw, ph); c.fillRect(W / 2 + hw, y - ph, pw, ph); }
    // the runner, tiny, and the golden glow of the colossus behind
    const rg = c.createRadialGradient(W / 2, H * 0.96, 1, W / 2, H * 0.96, 22); rg.addColorStop(0, "rgba(255,200,80,.6)"); rg.addColorStop(1, "rgba(255,200,80,0)"); c.fillStyle = rg; c.fillRect(W / 2 - 22, H * 0.8, 44, 22);
    c.fillStyle = "#2EC8C0"; c.fillRect(W / 2 - 2, H * 0.8, 4, 9); c.fillStyle = "#C8906A"; c.beginPath(); c.arc(W / 2, H * 0.78, 2.6, 0, Math.PI * 2); c.fill();
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD);
  return (
    <div>
      <div className="sf-worlds">
        {WORLDS.map((w, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_WORLD, stage - 1 - i * STAGES_PER_WORLD)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={w.id} className={`sf-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{w.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{STAGES_PER_WORLD} · {w.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix stages never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix stages.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Sun key="i" className="size-5" stroke="#FFC83A" />, "You took the Sunfang Idol, and the stone colossus that guarded it woke up. Run! Follow the cliff paths of twelve worlds and never stop: the Sunfang is right behind you."],
        [<ArrowLeft key="i" className="size-5" stroke="#3EE8C8" />, "Swipe left or right to change lanes, and to turn at the corners (swipe just before the edge). Swipe up to jump gaps and low beams, down to slide under gates and blades."],
        [<TrainTrack key="i" className="size-5" stroke="#C8A86A" />, "Every stage is an expedition of legs: cliff runs, trap gauntlets, mine-cart descents, zip-lines, river rapids, rope bridges, guardian ambushes, crumbling halls and glide canyons, and a boss chase at the end."],
        [<Bomb key="i" className="size-5" stroke="#FF8A3A" />, "Your wrist gun aims and fires by itself. BOMB throws a bomb down the path that blasts traps and foes away. POWER opens your stored powers: Magnet, Shield, Boost, Wings, Double Coins and Slow Time."],
        [<Gem key="i" className="size-5" stroke="#2ED8F2" />, "Grab coins, gems, hearts, bomb crates and power orbs. Spend coins in the Shop on wrist guns, bombs, powers and upgrades; gems and coins buy new runners."],
        [<HeartIcon key="i" className="size-5" stroke="#FF4A6A" />, "Hit a trap and you lose a heart and the colossus closes in. Out of hearts and it catches you: the leg starts again with your hearts refilled. You're saved at every shrine, and the next leg and the next stage start by themselves."],
      ].map(([i, t], k) => <div key={k} className="sf-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sf-btn sf-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sf-btn sf-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: React.ReactNode; wide?: boolean }) { return <span className={`sf-key ${wide ? "wide" : ""}`}>{k}</span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Swipe to run", phone: <><div className="sf-demo"><ArrowLeft className="size-10" stroke="#3EE8C8" /><ArrowRight className="size-10" stroke="#3EE8C8" /><ArrowUp className="size-10" stroke="#FFC83A" /><ArrowDown className="size-10" stroke="#FF8AAA" /></div><p>Swipe left or right anywhere on the screen to change lanes and to turn at the corners. Swipe up to jump, down to slide.</p></>, web: <><div className="sf-demo"><Key k="←" /><Key k="→" /><Key k="↑" /><Key k="↓" /><Key k="Space" wide /></div><p>← → (or A / D) change lanes and turn at the corners, ↑ / W / Space jump, ↓ / S slide.</p></> },
  { title: "Corners and gaps", phone: <><p>When the path ends in a wall, swipe toward the way it turns, just before the edge. At a T you can pick either way. Jump the gaps in the floor, slide under gates, blades and low flyers.</p><p className="flex items-center gap-2"><Footprints className="size-5" stroke="#FFC83A" />Glowing arrows on the floor show every turn.</p></>, web: <><p>When the path ends in a wall, press the arrow toward the way it turns, just before the edge. At a T you can pick either way. Jump the gaps, slide under gates, blades and low flyers.</p><p className="flex items-center gap-2"><Footprints className="size-5" stroke="#FFC83A" />Glowing arrows on the floor show every turn.</p></> },
  { title: "Guns, bombs and the boss", phone: <><p>Your wrist gun fires by itself at what&apos;s ahead. Tap BOMB to blast traps and foes out of the path, POWER for your stored powers, the camera button for another view. Every stage ends in a boss chase: shoot it, bomb it, dodge what it throws.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4A6A" />You&apos;re saved at every shrine.</p></>, web: <><p>Your wrist gun fires by itself at what&apos;s ahead. B throws a bomb that blasts traps and foes away, Q uses a stored power, C changes the camera, Esc pauses. Every stage ends in a boss chase: shoot it, bomb it, dodge what it throws.</p><p className="flex items-center gap-2"><HeartIcon className="size-5" stroke="#FF4A6A" />You&apos;re saved at every shrine.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sf-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sf-tutcard sf-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sf-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="sf-tabs m-0 p-1"><button type="button" className={`sf-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sf-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sf-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sf-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sf-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sf-btn sf-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sf-btn sf-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sf-btn sf-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's run!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
