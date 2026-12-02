"use client";
// Blockshot Rivals: the screens around the 3D arena — the home screen over the arena with the two squads already going at
// it (tonight's match night: its event name, arena, rival crew, rounds and target, the agent picker, PLAY / CONTINUE,
// and an app-style tab bar for Agents, Locker, Upgrades, Arenas and Settings as bottom sheets), the first-person HUD in
// an esports-broadcast style (a blue-vs-red score bug with the round and its target, the objective line, A/B/C zone
// lights, segmented health, ammo, the kill feed, hit and kill pops, streak banners, the 3-2-1 countdown, the
// plant / defuse bar, champion and VIP bars, the knocked-out card with the respawn timer or who you're spectating, the
// scoreboard, the radar drawn by the game), thumb controls on phones (a floating stick, drag anywhere on the right to
// look, FIRE that aims while you hold it, AIM, JUMP, SLIDE, RELOAD, BLADE, THROW, POWER, SWAP) and mouse + keys on
// computers, and the cinematic cards: "Match night 12 started!", the event and its target, round banners, ROUND WON /
// REMATCH, the champion's entrance and NIGHT WON — none of them stop the game: rounds and nights roll on by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { Tiny5 } from "next/font/google";
import { Users, Crosshair, Zap, Map as MapIcon, Settings, Lock, Check, X, Play, ChevronRight, ListOrdered } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, CONCEPT_LABEL, KIND_LABEL, type RoundKind } from "../stages";
import { ARENAS, DESIGNED_STAGES, STAGES_PER_ARENA, arenaIndexOf, arenaOf } from "../arenas";
import { AGENTS, BLADES, BLADE_IDS, GUNS, NADES, POWERS, PRIMARIES, SECONDARIES, UPGRADES, agentOf, upgradeCost, type Agent, type BladeId, type GunId, type Look } from "../gear";
import { CREWS } from "../crews";
import { useRivals, useRivalsHydrated, nadesOpen } from "../save";
import { FIRST_SOUNDS, RIVALS_SOUNDS, sfx } from "../sound";
import { RivalsMusic } from "../music";
import { RV_CSS } from "./styles";

const display = Tiny5({ subsets: ["latin"], weight: ["400"], variable: "--font-rv", display: "swap" });

type Sheet = "" | "agents" | "locker" | "upgrades" | "arenas" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }
interface Feed { id: number; a: string; ac: string; b: string; bc: string; w: string; head: boolean; extra: string; t: number }
const KIND_COLOR: Record<RoundKind, string> = { ffa: "#FF4AD8", tdm: "#3AF0FF", gungame: "#FFD23F", koth: "#7CFF8A", dom: "#5AB8FF", ctf: "#FF6A5A", bomb: "#FF8A3D", elim: "#FF4A6A", hunt: "#FFD23F", vip: "#FFE07A", blades: "#D8DCE4", snipers: "#9CF06A", champion: "#FFD23F" };
const KIND_ICON: Record<RoundKind, string> = { ffa: "⚔️", tdm: "🎯", gungame: "🔫", koth: "⛰️", dom: "🏳️", ctf: "🚩", bomb: "💣", elim: "☠️", hunt: "💰", vip: "👑", blades: "🗡️", snipers: "🔭", champion: "🏆" };

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C88A10" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFD23F" />
      <path d="M3 2h2v1h-2zM3 5h2v1h-2zM3 3h1v2h-1z" fill="#FFF4B0" />
    </svg>
  );
}

/** an agent's face in pixels (drawn once on a tiny canvas) */
function Face({ look, size = 52, bg }: { look: Look; size?: number; bg?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 13; cv.height = 15;
    const c = cv.getContext("2d")!;
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    c.clearRect(0, 0, 13, 15);
    if (bg) px(0, 0, 13, 15, bg);
    px(1, 12, 11, 3, look.topC); px(4, 12, 5, 1, look.topC2);
    const g = look.headC, g2 = look.headC2;
    if (look.head === "robot") { px(2, 3, 9, 9, look.skin); px(3, 6, 7, 3, "#1E2430"); px(4, 7, 2, 1, look.eye); px(7, 7, 2, 1, look.eye); px(6, 0, 1, 3, "#8A98AC"); px(5, 0, 3, 1, look.accent); return; }
    if (look.head === "pumpkin") { px(1, 2, 11, 10, "#E8742A"); px(6, 0, 1, 2, "#3A6A2A"); px(3, 5, 2, 2, "#FFD23F"); px(8, 5, 2, 2, "#FFD23F"); px(4, 9, 5, 1, "#FFD23F"); return; }
    px(2, 3, 9, 9, look.skin); px(3, 11, 7, 1, look.skin);
    px(4, 7, 2, 2, "#FFFFFF"); px(7, 7, 2, 2, "#FFFFFF"); px(5, 7, 1, 2, look.eye); px(7, 7, 1, 2, look.eye);
    px(5, 10, 3, 1, "#6A2A2A");
    const hair = look.hair;
    switch (look.hairStyle) {
      case "short": case "buzz": px(2, 2, 9, 2, hair); break;
      case "spiky": px(2, 2, 9, 2, hair); px(3, 0, 1, 2, hair); px(6, 0, 1, 2, hair); px(9, 0, 1, 2, hair); break;
      case "ponytail": px(2, 2, 9, 2, hair); px(11, 4, 2, 5, hair); break;
      case "mop": case "curly": px(1, 1, 11, 4, hair); break;
      case "bob": px(1, 2, 11, 3, hair); px(1, 5, 2, 6, hair); px(10, 5, 2, 6, hair); break;
      case "braids": px(2, 2, 9, 2, hair); px(1, 4, 1, 8, hair); px(11, 4, 1, 8, hair); break;
      case "mohawk": px(5, 0, 3, 3, hair); break;
      default: break;
    }
    switch (look.head) {
      case "visor": case "horns": case "shark": px(1, 1, 11, 4, g); px(1, 5, 1, 4, g); px(11, 5, 1, 4, g); px(2, 6, 9, 2, g2); if (look.head === "horns") { px(0, 0, 2, 3, g2); px(11, 0, 2, 3, g2); } if (look.head === "shark") px(5, 0, 3, 2, g); break;
      case "cap": px(2, 1, 9, 3, g); px(2, 4, 11, 1, g2); break;
      case "beanie": px(2, 0, 9, 4, g); px(1, 4, 11, 1, g2); px(6, 0, 1, 1, g2); break;
      case "headset": px(3, 1, 7, 1, "#2A2A34"); px(1, 5, 2, 4, g); px(10, 5, 2, 4, g); px(10, 9, 1, 2, g2); break;
      case "ninja": px(1, 2, 11, 10, g); px(3, 7, 7, 2, look.skin); px(4, 7, 2, 2, "#FFFFFF"); px(7, 7, 2, 2, "#FFFFFF"); px(5, 7, 1, 2, look.eye); px(7, 7, 1, 2, look.eye); px(1, 5, 11, 1, g2); break;
      case "astro": px(0, 1, 13, 12, g); px(2, 3, 9, 8, "#3A6AA8"); px(3, 4, 2, 3, "#BFE8FF"); break;
      case "samurai": px(1, 1, 11, 4, g); px(0, 4, 2, 5, g); px(11, 4, 2, 5, g); px(5, 0, 3, 1, g2); px(4, 1, 1, 1, g2); px(8, 1, 1, 1, g2); break;
      case "wolf": px(1, 1, 11, 4, g); px(1, 1, 2, 10, g); px(10, 1, 2, 10, g); px(2, 0, 2, 1, g); px(9, 0, 2, 1, g); px(2, 11, 9, 1, g2); break;
      case "bandana": px(2, 9, 9, 3, g); px(2, 2, 9, 2, g2); break;
      case "tricorn": px(0, 2, 13, 2, g); px(3, 0, 7, 2, g); px(0, 3, 13, 1, g2); break;
      case "boonie": px(2, 1, 9, 3, g); px(0, 3, 13, 1, g); px(2, 3, 9, 1, g2); break;
      case "crown": px(2, 1, 9, 2, g); px(2, 0, 1, 1, g); px(6, 0, 1, 1, g); px(10, 0, 1, 1, g); px(6, 1, 1, 1, g2); break;
      case "void": px(1, 1, 11, 4, g); px(1, 1, 2, 11, g); px(10, 1, 2, 11, g); px(3, 4, 7, 8, "#140E1E"); px(4, 7, 2, 1, g2); px(7, 7, 2, 1, g2); break;
      case "goggles": px(2, 5, 9, 1, "#2E2E36"); px(3, 4, 3, 2, g); px(7, 4, 3, 2, g); px(4, 4, 1, 1, g2); px(8, 4, 1, 1, g2); break;
      case "knight": px(1, 1, 11, 11, g); px(2, 6, 9, 2, "#1A1A22"); px(6, 0, 1, 1, g2); break;
      case "gasmask": px(1, 1, 11, 4, g); px(1, 1, 1, 10, g); px(11, 1, 1, 10, g); px(3, 5, 7, 6, "#3A3E46"); px(3, 6, 3, 2, g2); px(7, 6, 3, 2, g2); px(5, 9, 3, 2, "#2A2E36"); break;
      default: break;
    }
  }, [look, bg]);
  return <canvas ref={ref} width={13} height={15} style={{ width: size, height: size * 15 / 13, imageRendering: "pixelated" }} aria-hidden="true" />;
}

const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };

export default function RivalsApp({ slug }: { slug: string; title: string }) {
  const ready = useRivalsHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape } = usePlayer();
  const save = useRivals();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [elim, setElim] = useState<{ id: number; name: string; head: boolean; pts: number } | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; target: string; brief: string; arena: string; crew: string; concept: string; resume: boolean; next: boolean } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; title: string; kills: number; coins: number; wins: number; champ: boolean; heads: number } | null>(null);
  const [downBy, setDownBy] = useState<{ by: string; crew: string; color: string } | null>(null);
  const [board, setBoard] = useState<ReturnType<Game["board"]> | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<RivalsMusic | null>(null);
  const tipShown = useRef(true);
  const boardOpen = useRef(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1800, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#3AF0FF", ms = 1700) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Filling the stands");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(RIVALS_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new RivalsMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useRivals.getState(); music.current?.title(ARENAS[arenaIndexOf(s.stage)], s.stage); } }, [ready, screen]);
  useEffect(() => { const id = setInterval(() => setFeed((f) => (f.length && performance.now() - f[0].t > 6000 ? f.slice(1) : f)), 800); return () => clearInterval(id); }, []);

  const saveProgress = useCallback(() => { const g = gameRef.current; if (g && (g.mode === "play" || g.mode === "end")) useRivals.getState().setProgress(g.progress()); }, []);
  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": setCleared(null); setDownBy(null); setIntro({ n: e.n, title: e.title, target: e.target, brief: e.brief, arena: e.arena, crew: e.crew, concept: e.concept, resume: e.resume, next: e.next }); if (e.next) say(`MATCH NIGHT ${e.n} STARTED!`, e.title, "#3AF0FF", 2800, e.arena); break;
      case "go": setIntro(null); say("GO!", undefined, "#7CFF8A", 900); if (!tipShown.current) { tipShown.current = true; setTip(touch ? "Left thumb moves · drag on the right to look · FIRE shoots (the sights pull onto rivals) · AIM zooms · SLIDE while running" : "WASD move · mouse look · click fire · right-click aim · Shift run · C slide · R reload · F blade · G throw · Q power · Tab scores"); setTimeout(() => setTip(null), 7000); } break;
      case "round": setIntro(null); say(e.name.toUpperCase(), e.goal, KIND_COLOR[e.kind], 3200, `Round ${e.i + 1} of ${e.of} · ${e.label}`); if (g) music.current?.round(g.plan, e.i); break;
      case "roundWin": say("ROUND WON!", e.i + 1 < e.of ? `Round ${e.i + 2} of ${e.of} coming up…` : "That's the night!", "#7CFF8A", 3000, e.name); useRivals.getState().setCoins(g?.coins ?? useRivals.getState().coins); break;
      case "roundLose": say("REMATCH!", `${e.by} took “${e.name}” — run it back`, "#FF4A6A", 3000, "Round lost"); break;
      case "clear": {
        setCleared({ n: e.n, title: e.title, kills: e.kills, coins: e.coins, wins: e.wins, champ: e.champ, heads: e.heads });
        const s = useRivals.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.kills, e.wins, e.champ, e.heads);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        if (e.n % STAGES_PER_ARENA === 0) toastIt(`🏆 ${arenaOf(stagePlan(e.n).arena).name} trophy won!`, "#FFD23F", 3200);
        track("rivals_clear", { stage: e.n });
        break;
      }
      case "down": setDownBy({ by: e.by, crew: e.crew, color: e.color }); saveProgress(); break;
      case "respawn": setDownBy(null); break;
      case "feed": setFeed((f) => [...f.slice(-4), { id: Math.random(), a: e.a, ac: e.ac, b: e.b, bc: e.bc, w: e.w, head: e.head, extra: e.extra, t: performance.now() }]); break;
      case "elim": { const id = Math.random(); setElim({ id, name: e.name, head: e.head, pts: e.pts }); setTimeout(() => setElim((x) => (x?.id === id ? null : x)), 1300); break; }
      case "streak": say(e.label, e.n >= 5 ? `${e.n} in a row` : undefined, e.n >= 10 ? "#FFD23F" : "#FF4AD8", 1600); break;
      case "champ": say(e.name.toUpperCase(), e.title, "#FFD23F", 3600, "CHAMPION"); break;
      case "power": say("SUPPLY WEAPON!", `${e.name} · 25 seconds`, "#B98AFF", 1500); break;
      case "ability": toastIt(`${agentOf(useRivals.getState().agent).name}: ${e.name}!`, "#3AF0FF", 1200); break;
      case "ready": toastIt(`${POWERS[agentOf(useRivals.getState().agent).power].icon} Power ready`, "#7CFF8A", 1100); break;
      case "heal": if (e.hp > 0) toastIt(`➕ +${e.hp}`, "#3EE08F", 1000); break;
      case "toast": toastIt(e.text, e.color, 1900); break;
      case "banner": say(e.big, e.sub, e.color, 2600, e.kick); break;
      case "progress": useRivals.getState().setProgress({ stage: e.stage, round: e.round, us: e.us, them: e.them, extra: e.extra }); if (g) useRivals.getState().setCoins(g.coins); break;
      default: break;
    }
  }, [say, toastIt, touch, saveProgress]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useRivals.getState();
    const g = new Game(host.current, {
      agent: s.agent, levels: s.levels, primary: s.primary, secondary: s.secondary, blade: s.blade, nade: s.nade, nades: nadesOpen(s.stage), autoFire: s.autoFire || touch, sens: s.sens, cine: s.cine, coins: s.coins, touch,
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
    });
    gameRef.current = g;
    const size = () => { const r = host.current?.getBoundingClientRect(); if (r) g.resize(r.width, r.height); };
    size();
    const ro = new ResizeObserver(size); ro.observe(host.current);
    g.load(s.stage, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useRivals.getState().setCoins(gg.coins); if (boardOpen.current && gg) setBoard(gg.board()); }, 600);
    return () => { clearInterval(flush); ro.disconnect(); useRivals.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  const fever = !!hud?.champ || (!!hud && hud.target > 1 && (hud.us === hud.target - 1 || hud.them === hud.target - 1));
  useEffect(() => { music.current?.fever(fever); }, [fever]);
  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); saveProgress(); if (document.pointerLockElement) document.exitPointerLock(); } else { g.start(); music.current?.resume(); }
  }, [paused, saveProgress]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 6000); return () => clearTimeout(id); } }, [cleared]);
  useEffect(() => { const h = () => saveProgress(); window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [saveProgress]);
  const showBoard = useCallback((on: boolean) => { boardOpen.current = on; setBoard(on && gameRef.current ? gameRef.current.board() : null); }, []);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    if (touch) void goLandscape().catch(() => undefined);
    setSheet(""); setScreen("play"); setFeed([]);
    const s = useRivals.getState();
    const p = s.prog && s.prog.stage === s.stage ? s.prog : null;
    g.setCoins(s.coins); g.setLoadout(s.primary, s.secondary, s.blade); g.setNades(nadesOpen(s.stage), s.nade); g.setLevels(s.levels);
    if (g.agentId !== s.agent) g.setAgent(s.agent);
    g.load(s.stage, "intro", p ? { round: p.round, us: p.us, them: p.them, extra: p.extra } : {});
    tipShown.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    saveProgress();
    if (document.pointerLockElement) document.exitPointerLock();
    setCleared(null); setIntro(null); setBanner(null); setDownBy(null); showBoard(false); setScreen("home");
    const s = useRivals.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract"); }
  }, [saveProgress, showBoard]);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this match night", icon: "🔄", onSelect: () => { setCleared(null); useRivals.setState({ prog: null }); const g = gameRef.current; if (g) g.load(g.stage, "intro"); } },
      { id: "locker", label: "Locker & agents", icon: "🔫", onSelect: () => { home(); setSheet("locker"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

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
    const locked = () => document.pointerLockElement === el;
    const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; if (locked() || (e.buttons & 1) || (e.buttons & 2)) gameRef.current?.look(e.movementX, e.movementY); };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".rv-noaim")) return;
      if (!locked()) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not allowed here: drag to look */ } }
      if (e.button === 0) gameRef.current?.setFire(true);
      if (e.button === 2) gameRef.current?.setAim(true);
    };
    const up = (e: PointerEvent) => { if (e.button === 0) gameRef.current?.setFire(false); if (e.button === 2) gameRef.current?.setAim(false); };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); moveFromKeys(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (k === "tab") { e.preventDefault(); showBoard(true); return; }
      if (k === "f" || k === "c") e.preventDefault();
      if (e.repeat) return;
      if (k === " ") { e.preventDefault(); g.jump(); }
      else if (k === "shift") g.setSprint(true);
      else if (k === "c" || k === "control") g.slide();
      else if (k === "1" || k === "2" || k === "3") g.selectSlot(Number(k) - 1);
      else if (k === "r") g.reload();
      else if (k === "f" || k === "v") g.slash();
      else if (k === "g") g.throwNade();
      else if (k === "x") { const n = g.nextNade(); if (n) useRivals.getState().pickNade(n); }
      else if (k === "q" || k === "e") g.ability();
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (keys.delete(k)) moveFromKeys(); if (k === "shift") gameRef.current?.setSprint(false); if (k === "tab") showBoard(false); };
    let wheelT = 0;
    const wheel = (e: WheelEvent) => { const g = gameRef.current; if (!g || sheetRef.current || performance.now() - wheelT < 150) return; wheelT = performance.now(); g.swap(); void e; };
    const blur = () => { keys.clear(); gameRef.current?.setMove(0, 0); gameRef.current?.setFire(false); gameRef.current?.setAim(false); showBoard(false); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); window.addEventListener("pointerup", up); el.addEventListener("contextmenu", ctx);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); el.addEventListener("wheel", wheel, { passive: true }); window.addEventListener("blur", blur);
    return () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up); el.removeEventListener("contextmenu", ctx);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); el.removeEventListener("wheel", wheel); window.removeEventListener("blur", blur);
      gameRef.current?.setFire(false); gameRef.current?.setMove(0, 0);
    };
  }, [screen, touch, showBoard]);

  // ---------------------------------------------------------------- thumbs (phones and tablets)
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [fireOn, setFireOn] = useState(false);
  const [aimOn, setAimOn] = useState(false);
  useEffect(() => {
    if (screen !== "play" || !touch) return;
    const el = root.current; if (!el) return;
    let stickId = -1, lookId = -1, ox = 0, oy = 0, lx = 0, ly = 0;
    const R = 52;
    const down = (e: PointerEvent) => {
      if (sheetRef.current || (e.target as HTMLElement).closest(".rv-rb,.rv-slot,.rv-noaim,button")) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < r.width * 0.42 && stickId === -1) { stickId = e.pointerId; ox = x; oy = y; setStick({ x, y, kx: 0, ky: 0 }); }
      else if (lookId === -1) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    };
    const move = (e: PointerEvent) => {
      const g = gameRef.current; if (!g) return;
      if (e.pointerId === stickId) {
        const r = el.getBoundingClientRect(); let dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy; const L = Math.hypot(dx, dy);
        if (L > R) { dx = dx / L * R; dy = dy / L * R; }
        g.setMove(dx / R, -dy / R); g.setSprint(-dy / R > 0.92);
        setStick({ x: ox, y: oy, kx: dx, ky: dy });
      } else if (e.pointerId === lookId) { g.look((e.clientX - lx) * 1.7, (e.clientY - ly) * 1.7); lx = e.clientX; ly = e.clientY; }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === stickId) { stickId = -1; gameRef.current?.setMove(0, 0); gameRef.current?.setSprint(false); setStick(null); }
      if (e.pointerId === lookId) lookId = -1;
    };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); gameRef.current?.setMove(0, 0); };
  }, [screen, touch]);
  const fireDrag = useRef<{ id: number; x: number; y: number } | null>(null);
  const fireDown = (e: React.PointerEvent) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); fireDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; gameRef.current?.setFire(true); setFireOn(true); };
  const fireMove = (e: React.PointerEvent) => { const f = fireDrag.current; if (!f || f.id !== e.pointerId) return; gameRef.current?.look((e.clientX - f.x) * 1.5, (e.clientY - f.y) * 1.5); f.x = e.clientX; f.y = e.clientY; };
  const fireUp = (e: React.PointerEvent) => { if (fireDrag.current?.id !== e.pointerId) return; fireDrag.current = null; gameRef.current?.setFire(false); setFireOn(false); };

  // ---------------------------------------------------------------- picking agents, gear, upgrades
  const pickAgent = useCallback((a: Agent) => {
    const s = useRivals.getState();
    if (s.agents.includes(a.id)) { s.pickAgent(a.id); gameRef.current?.setAgent(a.id); sfx("equip"); }
    else if (s.coins >= a.price && s.buyAgent(a.id)) { gameRef.current?.setAgent(a.id); gameRef.current?.setCoins(useRivals.getState().coins); sfx("buy"); toastIt(`${a.name} joins your squad!`, "#7CFF8A"); }
    else toastIt(`${a.name} joins at night ${a.unlockAt} — or sign now for ${a.price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const buyGun = useCallback((id: GunId) => {
    const s = useRivals.getState();
    if (s.buyGun(id)) { sfx("buy"); gameRef.current?.setCoins(useRivals.getState().coins); toastIt(`${GUNS[id].name} unlocked!`, "#7CFF8A"); }
    else toastIt(`${GUNS[id].name} unlocks at night ${GUNS[id].unlockAt} — or buy it for ${GUNS[id].price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const buyBlade = useCallback((id: BladeId) => {
    const s = useRivals.getState();
    if (s.buyBlade(id)) { sfx("buy"); const st = useRivals.getState(); gameRef.current?.setCoins(st.coins); gameRef.current?.setLoadout(st.primary, st.secondary, st.blade); toastIt(`${BLADES[id].name} unlocked!`, "#7CFF8A"); }
    else toastIt(`${BLADES[id].name} unlocks at night ${BLADES[id].unlockAt} — or buy it for ${BLADES[id].price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const equip = useCallback((id: GunId) => { const s = useRivals.getState(); s.equipGun(id); const st = useRivals.getState(); gameRef.current?.setLoadout(st.primary, st.secondary, st.blade); sfx("equip"); }, []);
  const equipBlade = useCallback((id: BladeId) => { useRivals.getState().equipBlade(id); const st = useRivals.getState(); gameRef.current?.setLoadout(st.primary, st.secondary, st.blade); sfx("equip"); }, []);
  const upgrade = useCallback((u: (typeof UPGRADES)[number]) => {
    const s = useRivals.getState();
    if (s.upgrade(u.id)) { sfx("upgrade"); gameRef.current?.setCoins(useRivals.getState().coins); gameRef.current?.setLevels(useRivals.getState().levels); }
    else toastIt(s.levels[u.id] >= u.max ? "Maxed out!" : "Not enough coins yet", "#FFD23F");
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const w = arenaOf(plan.arena);
  const crew = CREWS[plan.crew];
  const acc = hud?.accent ?? w.accent;
  const resume = save.prog && save.prog.stage === save.stage ? save.prog : null;
  const me = agentOf(save.agent);
  const hpK = hud ? hud.hp / Math.max(1, hud.maxHp) : 1;
  const open = (s: Sheet) => { sfx("open"); setSheet(s); };
  const shot = !!hud && (hud.cine === "champ" || hud.cine === "round" || hud.cine === "end" || hud.cine === "clear");
  const playing = !!hud && (hud.mode === "play" || hud.mode === "end") && !intro && !cleared && !shot;
  const ffaRound = hud?.mine === "YOU";

  return (
    <div ref={root} className={`rv-root ${display.variable}`} style={{ ["--acc" as string]: acc }} data-slug={slug}>
      <style>{RV_CSS}</style>
      <div ref={host} className="rv-host" />
      <div className="rv-vig" />

      {screen === "home" && (
        <div className="rv-ui">
          <div className="rv-shade" />
          <div className="rv-home">
            <div className="rv-logo mt-[clamp(30px,6.5vh,52px)]" aria-label="Blockshot Rivals">
              <span className="a" style={{ fontSize: "clamp(40px,min(12.5vw,9.4vh),90px)" }}>BLOCKSHOT</span>
              <span className="b" style={{ fontSize: "clamp(30px,min(9.2vw,7vh),66px)" }}>RIVALS</span>
            </div>
            <p className="rv-tag mt-4">The pixel arena league · 1,000 match nights · then forever</p>
            <div className="flex-1" />
            <div className="rv-bottom flex w-full flex-col items-center gap-2.5">
              <div className="a-p flex w-[min(580px,100%)] items-center justify-between gap-2">
                <span className="rv-pill"><Coin />{save.coins.toLocaleString()}</span>
                <span className="rv-pill">🏆 Night {save.stage > DESIGNED_STAGES ? `${save.stage}` : `${save.stage} / ${DESIGNED_STAGES}`}</span>
              </div>
              <div className="a-c rv-card rv-panel" style={{ ["--e1" as string]: w.accent, ["--e2" as string]: crew.color, ["--e3" as string]: "#FF4AD8" }}>
                <p className="truncate text-[10.5px] font-black tracking-[.16em] uppercase opacity-75">{plan.remix ? `Endless remix · ${w.name}` : `Arena ${arenaIndexOf(save.stage) + 1} · ${w.name}`} · {CONCEPT_LABEL[plan.concept]}</p>
                <p className="rv-px truncate text-[26px] sm:text-[30px]">{plan.title}</p>
                <div className="rv-vs my-1.5"><div className="t" style={{ background: "linear-gradient(90deg,#1E6AD8,#5AB0FF)" }}><span>Blockshot Rookies</span></div><span className="x">VS</span><div className="t" style={{ background: `linear-gradient(90deg,${crew.color},${crew.color2})` }}><span style={{ textShadow: "0 1px 0 #000" }}>{crew.name}</span></div></div>
                <p className="truncate text-[13px] font-bold opacity-90">🎯 {plan.target}</p>
                <div className="mt-2">
                  <div className="mb-1 flex justify-between gap-2 text-[11px] font-bold opacity-80"><span className="truncate">{resume ? `In progress · round ${resume.round + 1} of ${plan.rounds.length}` : `Night ${plan.local} of ${STAGES_PER_ARENA} here · ${plan.rounds.length} rounds`}</span><span className="shrink-0">{plan.rounds.map((r) => KIND_ICON[r.kind]).join("")}</span></div>
                  <div className="rv-bar"><i style={{ width: `${(resume ? resume.round / plan.rounds.length : (plan.local - 1) / STAGES_PER_ARENA) * 100}%` }} /></div>
                </div>
              </div>
              <div className="a-h rv-agents" role="listbox" aria-label="Pick your agent">
                {AGENTS.map((a) => {
                  const owned = save.agents.includes(a.id), on = save.agent === a.id;
                  return (
                    <button type="button" key={a.id} className={`rv-agent ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickAgent(a)} aria-selected={on} role="option">
                      <Face look={a.look} size={44} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{a.name}</p>
                      <small>{owned ? a.role : `Night ${a.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="a-i -mt-1 text-center text-[11.5px] font-bold opacity-85">{me.name} · {me.perk.text} · {POWERS[me.power].icon} {POWERS[me.power].name}</p>
              <button type="button" className="a-b rv-btn rv-play" onClick={play} disabled={!gameReady}><Play className="size-7" fill="currentColor" />{resume ? "CONTINUE" : "PLAY"}</button>
              <nav className="a-n rv-nav" aria-label="Game menu">
                <button type="button" className="rv-tab" onClick={() => open("agents")}><Users />Agents</button>
                <button type="button" className="rv-tab" onClick={() => open("locker")}><Crosshair />Locker</button>
                <button type="button" className="rv-tab" onClick={() => open("upgrades")}><Zap />Upgrades</button>
                <button type="button" className="rv-tab" onClick={() => open("arenas")}><MapIcon />Arenas</button>
                <button type="button" className="rv-tab" onClick={() => open("settings")}><Settings />Settings</button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="rv-hud">
          {hpK < 0.3 && hud.alive && <div className="rv-red pulse" />}
          {hud.sliding && <div className="rv-slidefx" />}
          {hud.scope && <div className="rv-scope"><i /></div>}
          {playing && hud.alive && !hud.scope && hud.countdown <= 0 && <div className={`rv-cross ${hud.aimOn ? "on" : ""} ${hud.ads ? "ads" : ""}`}><i className="a" /><i className="b" /><i className="c" /><i className="d" /><i className="e" /></div>}
          {hud.flash > 0 && <div className="rv-flash" style={{ opacity: Math.min(1, hud.flash / 1.6) }} />}
          {(intro || cleared || shot || hud.cine === "kill") && <><div className="rv-letter" style={{ top: 0 }} /><div className="rv-letter" style={{ bottom: 0 }} /></>}
          {!intro && !cleared && !shot && (
            <>
              <div className="tl">
                <div className="rv-panel rv-face" style={{ paddingTop: 6 }}><Face look={me.look} size={40} /></div>
                <div className="flex flex-col gap-1.5">
                  <div className="rv-hp">
                    <div className="rv-hpbar"><i className={hpK < 0.3 ? "low" : hpK < 0.6 ? "mid" : ""} style={{ width: `${hpK * 100}%` }} /><s /></div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-black"><span>{hud.hp} / {hud.maxHp}</span>{hud.shield > 0 && <span className="rv-chip" style={{ color: "#3AF0FF" }}>🛡 {Math.ceil(hud.shield)}</span>}{hud.streak >= 3 && <span className="rv-chip" style={{ color: "#FF8A3D" }}>🔥{hud.streak}</span>}{touch && <span className="rv-chip" style={{ color: "#FFD23F" }}><Coin size={12} />{hud.coins.toLocaleString()}</span>}</div>
                  </div>
                  {touch && (
                    <div className="rv-slots rv-tslots">
                      {hud.slots.map((s, i) => <button type="button" key={i} className={`rv-slot ${hud.slot === i ? "sel" : ""}`} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(i); }}><small>{i + 1}</small>{s.name}</button>)}
                      {hud.power && <button type="button" className={`rv-slot ${hud.slot === 2 ? "sel" : ""}`} style={{ borderLeftColor: hud.power.color }} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(2); }}><small>SUPPLY · {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                    </div>
                  )}
                  {touch && <div className="rv-feed l">{feed.slice(-3).map((f) => <div key={f.id} className={f.a === "You" || f.b === "You" ? "me" : ""} style={{ ["--fc" as string]: f.ac }}><span style={{ color: f.ac }}>{f.a}</span><em>{f.head ? "🎯" : "›"}</em><span style={{ color: f.bc }}>{f.b}</span></div>)}</div>}
                </div>
              </div>
              <div className="tc">
                <div className="rv-bug">
                  <div className={`s ${ffaRound ? "y" : "u"}`}>{hud.us}</div>
                  <div className="m"><span className="k">{KIND_ICON[hud.kind]} R{hud.round + 1}/{hud.rounds} · {KIND_LABEL[hud.kind]} · to {hud.target}</span><span className="n">{hud.roundName}</span></div>
                  <div className="s t" title={hud.theirs}>{hud.them}</div>
                </div>
                <div className="rv-goal" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}>
                  <div className="flex justify-between gap-2"><span className="truncate">{hud.carry || hud.goal}</span>{hud.line && <span className="shrink-0 opacity-90" style={{ color: KIND_COLOR[hud.kind] }}>{hud.line}</span>}</div>
                  {ffaRound && <div className="truncate text-[10.5px] opacity-80">Leader: {hud.theirs} · {hud.them}</div>}
                  <div className="rv-bar" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}><i style={{ width: `${hud.prog * 100}%` }} /></div>
                </div>
                {hud.zones.length > 0 && <div className="rv-zones">{hud.zones.map((o, i) => <b key={i} style={{ background: o === 0 ? "#1E6AD8" : o === 1 ? "#C8242A" : o === 2 ? "#C89A10" : "rgba(10,14,26,.8)" }}><span>{hud.kind === "koth" ? "⛰" : "ABC"[i]}</span></b>)}</div>}
                {hud.champ && <div className="rv-panel rv-bossbar" style={{ ["--e1" as string]: "#FFD23F", ["--e2" as string]: "#FF8A3D", ["--e3" as string]: "#FFD23F" }}><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>👑 {hud.champ.name}</span><span>{Math.ceil(hud.champ.hp * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.champ.hp * 100}%` }} /></div></div>}
                {hud.vip >= 0 && <div className="rv-panel rv-bossbar" style={{ ["--e1" as string]: "#FFE07A", ["--e2" as string]: "#3AF0FF", ["--e3" as string]: "#FFE07A" }}><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>⭐ VIP</span><span>{Math.ceil(hud.vip * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.vip * 100}%`, background: hud.vip < 0.3 ? "linear-gradient(90deg,#FF4A6A,#FF8A3D)" : "linear-gradient(90deg,#FFE07A,#3AF0FF)" }} /></div></div>}
              </div>
              <div className="tr">
                {!touch && <span className="rv-pill"><Coin />{hud.coins.toLocaleString()}</span>}
                {!touch && <div className="rv-feed">{feed.map((f) => <div key={f.id} className={f.a === "You" || f.b === "You" ? "me" : ""} style={{ ["--fc" as string]: f.ac }}><span style={{ color: f.ac }}>{f.a}</span><em>{f.w}{f.head ? " 🎯" : ""}</em><span style={{ color: f.bc }}>{f.b}</span>{f.extra && <em style={{ color: "#FFD23F" }}>{f.extra}</em>}</div>)}</div>}
              </div>
              {touch && <button type="button" className="rv-btn g rv-noaim absolute px-2 py-1.5" style={{ right: "max(10px,env(safe-area-inset-right))", top: "max(6px,env(safe-area-inset-top))", pointerEvents: "auto" }} onPointerDown={(e) => { stop(e); showBoard(!boardOpen.current); }} aria-label="Scores"><ListOrdered className="size-4" /></button>}
            </>
          )}

          {hud.countdown > 0 && !intro && !shot && hud.mode === "play" && <div key={Math.ceil(hud.countdown)} className="rv-count">{Math.ceil(hud.countdown)}</div>}
          {hud.plant > 0 && <div className="rv-plant"><div className="mb-1">{hud.carry ? "Planting…" : "Defusing…"}</div><div className="rv-bar"><i style={{ width: `${hud.plant * 100}%`, background: "linear-gradient(90deg,#FFD23F,#FF8A3D)" }} /></div></div>}
          {elim && <div key={elim.id} className="rv-elim"><span className="t">{elim.head ? "HEADSHOT" : "ELIMINATED"}</span><span className="n">{elim.name}</span><span className="p">+{elim.pts} coins</span></div>}
          {!hud.alive && hud.mode === "play" && !intro && (
            <div className="rv-dead rv-panel" style={{ ["--e1" as string]: downBy?.color ?? "#FF4A6A", ["--e2" as string]: "#FF4A6A", ["--e3" as string]: "#FF4AD8" }}>
              <p className="text-[11px] font-black tracking-[.24em] uppercase opacity-80">You&rsquo;re out</p>
              {downBy && <p className="rv-px text-2xl" style={{ color: downBy.color }}>{downBy.by}</p>}
              {downBy?.crew && <p className="text-[12px] font-bold opacity-80">{downBy.crew}</p>}
              <p className="mt-1 text-[12.5px] font-black">{hud.respawn >= 0 ? `Back in ${Math.max(1, Math.ceil(hud.respawn))}…` : hud.spectate ? `Spectating ${hud.spectate} — no respawns this round` : "No respawns this round"}</p>
            </div>
          )}

          {playing && !touch && (
            <>
              <div className="rv-slots" style={{ left: 16, bottom: 30 }}>
                {hud.slots.map((s, i) => <button type="button" key={i} className={`rv-slot rv-noaim ${hud.slot === i ? "sel" : ""}`} onClick={() => gameRef.current?.selectSlot(i)}><small>{i + 1}</small>{s.name}</button>)}
                {hud.power && <button type="button" className={`rv-slot rv-noaim ${hud.slot === 2 ? "sel" : ""}`} style={{ borderLeftColor: hud.power.color }} onClick={() => gameRef.current?.selectSlot(2)}><small>3 · SUPPLY {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                <div className="rv-slot"><small>F · blade</small>🗡 {hud.blade}</div>
                <div className="rv-slot" style={{ opacity: hud.nade.ready >= 1 ? 1 : 0.55 }}><small>G · X next</small>{hud.nade.icon} {hud.nade.name}{hud.nade.ready < 1 ? ` ${Math.round(hud.nade.ready * 100)}%` : ""}</div>
                <div className="rv-slot" style={{ opacity: hud.ability.ready >= 1 ? 1 : 0.55, borderLeftColor: hud.ability.ready >= 1 ? "#7CFF8A" : undefined }}><small>Q · power</small>{hud.ability.icon} {hud.ability.name}{hud.ability.ready < 1 ? ` ${Math.round(hud.ability.ready * 100)}%` : ""}</div>
              </div>
              <div className="rv-ammo">
                {hud.ammo ? <div className="n" style={{ color: hud.ammo.mag <= Math.ceil(hud.ammo.max * 0.2) ? "#FF6A7A" : "#FFFFFF" }}>{hud.ammo.reload >= 0 ? "··" : hud.ammo.mag >= 999 ? "∞" : hud.ammo.mag}<small> / {hud.ammo.max}</small></div> : <div className="n" style={{ color: hud.power?.color ?? "#D8DCE4" }}>{hud.power ? "∞" : "🗡"}</div>}
                <div className="w">{hud.power && hud.slot === 2 ? hud.power.name : hud.ammo ? hud.slots[Math.min(1, hud.slot)]?.name : hud.blade}</div>
                {hud.ammo && hud.ammo.reload >= 0 && <div className="rv-bar rl"><i style={{ width: `${hud.ammo.reload * 100}%`, background: "linear-gradient(90deg,#FFD23F,#FFF0A0)" }} /></div>}
              </div>
              <div className="rv-keys"><b>WASD</b> move <b>⇧</b> run <b>C</b> slide <b>Space</b> jump <b>R-click</b> aim <b>R</b> reload <b>F</b> blade <b>Tab</b> scores · <b>Esc</b> pause</div>
            </>
          )}

          {touch && playing && hud.alive && (
            <div className="rv-touch">
              {stick ? <div className="rv-stick" style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div> : <div className="rv-sticky-hint" />}
              <div className={`rv-rb fire ${fireOn ? "on" : ""}`} style={{ right: "max(22px,env(safe-area-inset-right))", bottom: "max(28px,env(safe-area-inset-bottom))" }} onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={fireUp} onPointerCancel={fireUp}><span className="ic">{hud.ammo ? "💥" : "🗡"}</span>{hud.ammo ? (hud.ammo.reload >= 0 ? "···" : hud.ammo.mag >= 999 ? "∞" : `${hud.ammo.mag}`) : "SLASH"}</div>
              <div className={`rv-rb ${aimOn ? "on2" : ""}`} style={{ right: "max(128px,calc(env(safe-area-inset-right) + 106px))", bottom: "max(84px,calc(env(safe-area-inset-bottom) + 64px))", width: 58, height: 58 }} onPointerDown={(e) => { stop(e); const v = !aimOn; setAimOn(v); gameRef.current?.setAim(v); }}><span className="ic" style={{ fontSize: 17 }}>◎</span>AIM</div>
              <div className="rv-rb" style={{ right: "max(130px,calc(env(safe-area-inset-right) + 108px))", bottom: "max(14px,env(safe-area-inset-bottom))", width: 56, height: 56 }} onPointerDown={(e) => { stop(e); gameRef.current?.jump(); }}><span className="ic">⤒</span>JUMP</div>
              <div className="rv-rb" style={{ right: "max(194px,calc(env(safe-area-inset-right) + 172px))", bottom: "max(16px,env(safe-area-inset-bottom))", width: 52, height: 52 }} onPointerDown={(e) => { stop(e); gameRef.current?.slide(); }}><span className="ic" style={{ fontSize: 16 }}>⤵</span>SLIDE</div>
              <div className="rv-rb" style={{ right: "max(196px,calc(env(safe-area-inset-right) + 174px))", bottom: 80, width: 48, height: 48 }} onPointerDown={(e) => { stop(e); gameRef.current?.reload(); }}><span className="ic" style={{ fontSize: 15 }}>⟳</span>RELOAD</div>
              <div className="rv-rb" style={{ right: "max(26px,env(safe-area-inset-right))", bottom: 136, width: 58, height: 58 }} onPointerDown={(e) => { stop(e); gameRef.current?.slash(); }}><span className="ic">🗡️</span>BLADE</div>
              <div className={`rv-rb ${hud.nade.ready >= 1 ? "ready" : ""}`} style={{ right: 96, bottom: 150, width: 58, height: 58, ["--p" as string]: hud.nade.ready, ["--rc" as string]: "#FFB060" }} onPointerDown={(e) => { stop(e); gameRef.current?.throwNade(); }}><i className="ring" /><span className="ic">{hud.nade.icon}</span>THROW</div>
              <div className={`rv-rb ${hud.ability.ready >= 1 ? "ready" : ""}`} style={{ right: 164, bottom: 150, width: 58, height: 58, ["--p" as string]: hud.ability.ready }} onPointerDown={(e) => { stop(e); gameRef.current?.ability(); }}><i className="ring" /><span className="ic">{hud.ability.icon}</span>POWER</div>
              <div className="rv-rb" style={{ right: 26, bottom: 204, width: 46, height: 46 }} onPointerDown={(e) => { stop(e); gameRef.current?.swap(); }}><span className="ic" style={{ fontSize: 15 }}>⇄</span>SWAP</div>
              <div className="rv-rb" style={{ right: 80, bottom: 214, width: 36, height: 36, fontSize: 9 }} onPointerDown={(e) => { stop(e); const n = gameRef.current?.nextNade(); if (n) useRivals.getState().pickNade(n); }}><span className="ic" style={{ fontSize: 13 }}>↻</span></div>
            </div>
          )}

          {board && (
            <div className="rv-board rv-panel">
              <div className="flex items-center justify-between"><span className="rv-px text-xl">SCORES</span><span className="text-[11px] font-black opacity-75">{board.ffa ? "Free-for-all" : `Rookies vs ${board.crew}`}</span></div>
              <table><tbody>{board.rows.slice(0, 14).map((r, i) => <tr key={i} style={{ background: r.me ? "rgba(58,240,255,.14)" : undefined }}><td style={{ color: r.color }}>{i + 1}. {r.name}</td><td className="k">{r.kills}</td><td className="k" style={{ opacity: 0.6 }}>{r.deaths}</td></tr>)}</tbody></table>
              <p className="text-right text-[10px] font-black opacity-60">KILLS · DEATHS</p>
            </div>
          )}

          {intro && (
            <>
              <div className="rv-intro rv-panel" style={{ ["--e1" as string]: w.accent, ["--e2" as string]: crew.color, ["--e3" as string]: "#FF4AD8" }}>
                <p className="text-[10.5px] font-black tracking-[.2em] uppercase opacity-75">{intro.resume ? "Resuming · " : ""}Match night {intro.n} · {intro.arena} · {CONCEPT_LABEL[intro.concept as keyof typeof CONCEPT_LABEL]}</p>
                <p className="op">{intro.title}</p>
                <div className="rv-vs my-1.5"><div className="t" style={{ background: "linear-gradient(90deg,#1E6AD8,#5AB0FF)" }}><span>Rookies</span></div><span className="x">VS</span><div className="t" style={{ background: `linear-gradient(90deg,${crew.color},${crew.color2})` }}><span style={{ textShadow: "0 1px 0 #000" }}>{intro.crew}</span></div></div>
                <p className="mt-1 text-[13px] font-bold opacity-90">{intro.brief}</p>
                <p className="mt-1.5 text-[13px] font-black" style={{ color: "#7CFF8A" }}>🎯 {intro.target}</p>
              </div>
              <button type="button" className="rv-btn g rv-noaim absolute right-4 px-3 py-2 text-xs" style={{ bottom: "max(10vh,64px)", pointerEvents: "auto" }} onClick={() => gameRef.current?.skipIntro()}>Skip <ChevronRight className="size-4" /></button>
            </>
          )}
          {cleared && (
            <div className="rv-clear rv-panel" style={{ ["--e1" as string]: "#FFD23F", ["--e2" as string]: "#FF4AD8", ["--e3" as string]: "#3AF0FF" }}>
              <p className="text-[11px] font-black tracking-[.24em] uppercase opacity-75">Match night {cleared.n} won</p>
              <p className="rv-px text-[40px] leading-none" style={{ color: "#FFD23F" }}>NIGHT WON!</p>
              <p className="mt-1 truncate font-bold opacity-90">{cleared.title}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-4 text-sm font-black">
                <span>☠️ {cleared.kills.toLocaleString()}</span><span>🎯 {cleared.heads}</span><span>🏁 {cleared.wins} rounds</span><span><Coin /> {cleared.coins.toLocaleString()}</span>{cleared.champ && <span style={{ color: "#FFD23F" }}>👑 Champion down</span>}
              </div>
              <p className="mt-3 text-[12px] font-bold opacity-80">Match night {cleared.n + 1} is about to start…</p>
            </div>
          )}
          {banner && (
            <div key={banner.id} className="rv-banner" style={{ ["--bc" as string]: banner.color ?? "#3AF0FF" }}>
              {banner.kick && <span className="kick">{banner.kick}</span>}
              <span className="big">{banner.big}</span>
              {banner.sub && <span className="sub">{banner.sub}</span>}
            </div>
          )}
          {toast && <div key={toast.id} className="rv-toast" style={{ ["--tc" as string]: toast.color }}>{toast.text}</div>}
          {tip && <div className="rv-tip">{tip}</div>}
        </div>
      )}

      {sheet && (
        <div className="rv-sheetwrap" onClick={() => setSheet("")}>
          <div className="rv-sheet rv-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="rv-grab" />
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2>{sheet === "agents" ? "Agents" : sheet === "locker" ? "Locker" : sheet === "upgrades" ? "Upgrades" : sheet === "arenas" ? "Arenas" : "Settings"}</h2>
              <div className="flex items-center gap-2"><span className="rv-pill"><Coin />{save.coins.toLocaleString()}</span><button type="button" className="rv-btn g p-2" onClick={() => setSheet("")} aria-label="Close"><X className="size-5" /></button></div>
            </div>
            <div className="rv-scroll flex flex-col gap-2 pb-2">
              {sheet === "agents" && AGENTS.map((a) => {
                const owned = save.agents.includes(a.id), on = save.agent === a.id, pw = POWERS[a.power];
                return (
                  <div key={a.id} className="rv-row" style={on ? { borderColor: "#FF4AD8" } : undefined}>
                    <div className="shrink-0 rounded-sm bg-black/30 p-1"><Face look={a.look} size={46} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{a.name} <span className="text-xs opacity-70">· {a.role}</span></p>
                      <p className="text-[12px] opacity-80">{a.blurb}</p>
                      <p className="text-[12px] font-bold" style={{ color: "#9AF8FF" }}>{a.perk.text} · {pw.icon} {pw.name}: {pw.desc}</p>
                    </div>
                    {owned ? <button type="button" className={`rv-btn ${on ? "m" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => pickAgent(a)}>{on ? <><Check className="size-4" />Playing</> : "Play"}</button>
                      : <button type="button" className="rv-btn y shrink-0 px-3 py-2 text-xs" onClick={() => pickAgent(a)}><Coin />{a.price.toLocaleString()}</button>}
                  </div>
                );
              })}
              {sheet === "locker" && (
                <>
                  <p className="text-[12px] font-bold opacity-80">Carry one primary and one sidearm (each with its own magazine — R to reload), a blade on F and a throwable on G. Supply crates drop power weapons (Spinner, Blockrocket, Party Popper, Prism Beam). Gun Game, Blades Only and Sniper Showdown rounds hand everyone the same kit.</p>
                  {([["Primary guns", PRIMARIES], ["Sidearms", SECONDARIES]] as [string, GunId[]][]).map(([label, list]) => (
                    <div key={label} className="flex flex-col gap-2">
                      <p className="rv-sec">{label}</p>
                      {list.map((id) => {
                        const g = GUNS[id], owned = save.guns.includes(id), on = save.primary === id || save.secondary === id;
                        return (
                          <div key={id} className="rv-row" style={on ? { borderColor: "#3AF0FF" } : undefined}>
                            <div className="h-10 w-2 shrink-0" style={{ background: g.color }} />
                            <div className="min-w-0 flex-1">
                              <p className="font-black">{g.name}</p>
                              <p className="text-[12px] opacity-80">{g.desc}</p>
                              <div className="mt-1 flex flex-wrap gap-2"><span className="rv-stat"><b>{Math.round(g.dmg * g.pellets)}</b><i>DMG</i></span><span className="rv-stat"><b>{g.rate}</b><i>RATE</i></span><span className="rv-stat"><b>{g.mag}</b><i>MAG</i></span><span className="rv-stat"><b>{g.range}</b><i>RANGE</i></span>{g.splash > 0 && <span className="rv-stat"><b>{g.splash}</b><i>BLAST</i></span>}{g.zoom > 2 && <span className="rv-stat"><b>{g.zoom}×</b><i>SCOPE</i></span>}</div>
                            </div>
                            {owned ? <button type="button" className={`rv-btn ${on ? "m" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => equip(id)}>{on ? <><Check className="size-4" />Equipped</> : "Equip"}</button>
                              : <button type="button" className="rv-btn y shrink-0 px-3 py-2 text-xs" onClick={() => buyGun(id)}>{save.stage >= g.unlockAt ? "Claim" : <><Coin />{g.price.toLocaleString()}</>}</button>}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  <p className="rv-sec">Blades</p>
                  {BLADE_IDS.map((id) => {
                    const b = BLADES[id], owned = save.blades.includes(id), on = save.blade === id;
                    return (
                      <div key={id} className="rv-row" style={on ? { borderColor: "#3AF0FF" } : undefined}>
                        <span className="text-2xl">🗡️</span>
                        <div className="min-w-0 flex-1"><p className="font-black">{b.name}</p><p className="text-[12px] opacity-80">{b.desc} · {b.dmg} damage · {b.reach} m reach</p></div>
                        {owned ? <button type="button" className={`rv-btn ${on ? "m" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => equipBlade(id)}>{on ? <><Check className="size-4" />Equipped</> : "Equip"}</button>
                          : <button type="button" className="rv-btn y shrink-0 px-3 py-2 text-xs" onClick={() => buyBlade(id)}>{save.stage >= b.unlockAt ? "Claim" : <><Coin />{b.price.toLocaleString()}</>}</button>}
                      </div>
                    );
                  })}
                  <p className="rv-sec">Throwables (unlimited, each on its own recharge)</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.values(NADES).map((n) => { const opened = n.unlockAt <= save.stage; return <button type="button" key={n.id} className={`rv-btn ${save.nade === n.id ? "m" : "g"} px-3 py-2 text-xs`} disabled={!opened} onClick={() => { useRivals.getState().pickNade(n.id); gameRef.current?.setNades(nadesOpen(save.stage), n.id); sfx("equip"); }}>{n.icon} {n.name}{opened ? "" : ` · night ${n.unlockAt}`}</button>; })}
                  </div>
                </>
              )}
              {sheet === "upgrades" && UPGRADES.map((u) => {
                const lv = save.levels[u.id], max = lv >= u.max, cost = upgradeCost(u.id, lv);
                return (
                  <div key={u.id} className="rv-row">
                    <span className="text-2xl">{u.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{u.name} <span className="text-xs opacity-70">Lv {lv}/{u.max}</span></p>
                      <p className="text-[12px] opacity-80">{u.per} per level</p>
                      <div className="rv-bar mt-1"><i style={{ width: `${(lv / u.max) * 100}%` }} /></div>
                    </div>
                    <button type="button" className="rv-btn y shrink-0 px-3 py-2 text-xs" disabled={max || save.coins < cost} onClick={() => upgrade(u)}>{max ? "MAX" : <><Coin />{cost.toLocaleString()}</>}</button>
                  </div>
                );
              })}
              {sheet === "arenas" && ARENAS.map((a, i) => {
                const first = i * STAGES_PER_ARENA + 1, last = first + STAGES_PER_ARENA - 1, here = save.stage >= first && save.stage <= last, done = save.stage > last, lockd = save.stage < first, c = CREWS[a.crew];
                return (
                  <div key={a.id} className="rv-row" style={here ? { borderColor: a.accent } : undefined}>
                    <div className="rv-px grid h-11 w-11 shrink-0 place-items-center text-xl" style={{ background: `linear-gradient(160deg,${a.sky.mid},${a.ground[0]})`, color: "#fff", textShadow: "0 2px 0 #000" }}>{i + 1}</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{a.name} {here && <span className="rv-chip ml-1" style={{ color: a.accent }}>You are here</span>}</p>
                      <p className="text-[12px] opacity-80">{a.blurb}</p>
                      <p className="text-[11px] font-bold opacity-75">Nights {first}–{last} · Home crew: <span style={{ color: c.color === "#14161C" ? c.accent : c.color }}>{c.name}</span> · Champion: {c.champ.name}</p>
                    </div>
                    <span className="shrink-0 text-lg">{done ? "🏆" : lockd ? "🔒" : "⚔️"}</span>
                  </div>
                );
              })}
              {sheet === "arenas" && <p className="text-[12px] font-bold opacity-80">After night 1,000 the remix nights never end: any arena, any crew, a new mix of rounds and a twist or two (low gravity, big heads, headshot bonus, vampire kills…).</p>}
              {sheet === "settings" && (
                <>
                  <label className="rv-row justify-between"><span className="font-black">Auto-fire <span className="block text-[12px] font-bold opacity-70">Shoots by itself when the sights are on a rival</span></span><input type="checkbox" className="size-5 accent-cyan-400" checked={save.autoFire || touch} disabled={touch} onChange={(e) => { useRivals.getState().setAutoFire(e.target.checked); gameRef.current?.setAutoFire(e.target.checked); }} /></label>
                  <label className="rv-row justify-between"><span className="font-black">Cinematic cameras <span className="block text-[12px] font-bold opacity-70">Arena fly-ins, crew lineups, champion entrances, kill cams</span></span><input type="checkbox" className="size-5 accent-cyan-400" checked={save.cine} onChange={(e) => { useRivals.getState().setCine(e.target.checked); gameRef.current?.setCine(e.target.checked); }} /></label>
                  <label className="rv-row flex-col !items-stretch"><span className="font-black">Look speed · {save.sens.toFixed(1)}×</span><input type="range" min={0.4} max={2.4} step={0.1} value={save.sens} onChange={(e) => { const v = Number(e.target.value); useRivals.getState().setSens(v); gameRef.current?.setSens(v); }} /></label>
                  <div className="rv-row flex-col !items-start text-[12.5px] font-bold leading-relaxed">
                    <p className="font-black">How to play</p>
                    <p>Every match night is a named event in eight or nine rounds against a rival crew: Free-for-All, Team Deathmatch, Gun Game, King of the Hill, Domination, Capture the Flag, Bomb Strike, Elimination, Bounty Hunt, VIP Escort, Blades Only, Sniper Showdown — and on every tenth night, the crew&rsquo;s Champion. Win a round to move on; lose it and it&rsquo;s a rematch. Rounds and nights roll on by themselves, and you come back to the same round if you leave.</p>
                    <p><b>Phone:</b> left thumb moves (push it all the way to run), drag on the right to look, hold FIRE (drag on it to aim). AIM zooms, JUMP, SLIDE, RELOAD, BLADE, THROW, your agent&rsquo;s POWER, SWAP guns.</p>
                    <p><b>Computer:</b> WASD move · mouse look (click to lock the mouse) · click fire · right-click aim · Shift run · C slide · Space jump · R reload · F blade · G throw · X next throwable · Q power · 1 2 3 / wheel guns · Tab scores · Esc pause.</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
