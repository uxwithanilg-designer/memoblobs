"use client";
// Cubeland Commando: the screens around the 3D valley — the home screen over your commando holding the line (the stage
// card with its mission, region and target, the commando picker, PLAY / CONTINUE, and an app-style tab bar for Squad,
// Armory, Forge, the region Map and Settings as bottom sheets), the first-person HUD (health in segments, the phase card
// with its job and progress, how much of Cubeland is saved, waves, gems, boss / champion / village / minecart bars,
// the ammo counter, the cross-hairs and the sniper scope, the Blight warning, the radar drawn by the game), thumb
// controls on phones (a floating stick, drag anywhere on the right to look, FIRE that aims while you hold it, AIM,
// JUMP, RELOAD, KNIFE, GRENADE, POWER, SWAP) and mouse + keys on computers, and the cinematic cards: "Stage 12
// started!", each mission's name and target, phase banners, waves, "PHASE COMPLETE", "BOSS", "STAGE CLEAR" and
// "YOU'RE DOWN" — none of them stop the game: phases and stages roll on by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { Jersey_10 } from "next/font/google";
import { Users, Crosshair, Hammer, Map as MapIcon, Settings, Lock, Check, X, Play, ChevronRight } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, CONCEPT_LABEL, PHASE_LABEL, type PhaseKind } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, worldOf } from "../worlds";
import { ABILITIES, ARMORY, GUNS, HEROES, NADES, UPGRADES, heroOf, upgradeCost, type ArmoryId, type Hero, type HeroLook } from "../gear";
import { useCommando, useCommandoHydrated, nadesOpen } from "../save";
import { FIRST_SOUNDS, COMMANDO_SOUNDS, sfx } from "../sound";
import { CommandoMusic } from "../music";
import { CC_CSS } from "./styles";

const display = Jersey_10({ subsets: ["latin"], weight: ["400"], variable: "--font-cc", display: "swap" });

type Sheet = "" | "squad" | "armory" | "forge" | "map" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }
const KIND_COLOR: Record<PhaseKind, string> = { waves: "#9CF06A", smash: "#FF6B5A", rifts: "#C84AFF", cleanse: "#3EE08F", rescue: "#5AB8FF", ore: "#FFD23F", village: "#FFB04A", beacon: "#FFD27A", cart: "#7CF5FF", tnt: "#FF5A3A", champ: "#FFD23F", boss: "#FF3AD8" };
const KIND_ICON: Record<PhaseKind, string> = { waves: "🛡️", smash: "💥", rifts: "🌀", cleanse: "🌱", rescue: "🆘", ore: "💎", village: "🏠", beacon: "🏮", cart: "🛤️", tnt: "🧨", champ: "🎯", boss: "👑" };

function Gem({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v3h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-3h1v-1h1z" fill="#1E9A6A" />
      <path d="M2 1h4v1h1v3h-1v1h-1v1h-1v-1h-1v-1h-1v-3h1z" fill="#3AE8A8" />
      <path d="M3 2h1v1h-1zM2 3h1v1h-1z" fill="#E8FFF4" />
    </svg>
  );
}

/** a commando's face in pixels (drawn once on a tiny canvas) */
function Face({ look, size = 52, bg }: { look: HeroLook; size?: number; bg?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 13; cv.height = 15;
    const c = cv.getContext("2d")!;
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    c.clearRect(0, 0, 13, 15);
    if (bg) px(0, 0, 13, 15, bg);
    px(1, 12, 11, 3, look.shirt); px(4, 12, 5, 1, look.shirt2);
    if (look.gear === "robot") {
      px(2, 3, 9, 9, look.skin); px(3, 6, 7, 3, look.gearC2); px(4, 7, 2, 1, look.gearC); px(7, 7, 2, 1, look.gearC); px(6, 0, 1, 3, "#8A98AC"); px(5, 0, 3, 1, look.extraC); px(4, 10, 5, 1, "#5A6A7A");
    } else {
      px(2, 3, 9, 9, look.skin); px(3, 11, 7, 1, look.skin);
      px(4, 7, 2, 2, "#FFFFFF"); px(7, 7, 2, 2, "#FFFFFF"); px(5, 7, 1, 2, look.eye); px(7, 7, 1, 2, look.eye);
      px(5, 10, 3, 1, "#7A2A2A");
      const hair = look.hair;
      switch (look.hairStyle) {
        case "short": px(2, 2, 9, 3, hair); px(2, 5, 1, 2, hair); px(10, 5, 1, 2, hair); break;
        case "beard": px(2, 2, 9, 2, hair); px(2, 9, 9, 3, hair); px(4, 9, 5, 1, look.skin); px(5, 10, 3, 1, "#7A2A2A"); break;
        case "spiky": px(2, 2, 9, 2, hair); px(2, 1, 1, 1, hair); px(4, 0, 1, 2, hair); px(6, 1, 1, 1, hair); px(8, 0, 1, 2, hair); px(10, 1, 1, 1, hair); break;
        case "ponytail": px(2, 2, 9, 3, hair); px(11, 4, 2, 5, hair); break;
        case "mop": px(1, 2, 11, 4, hair); break;
        case "bob": px(1, 2, 11, 3, hair); px(1, 5, 2, 6, hair); px(10, 5, 2, 6, hair); break;
        case "braids": px(2, 2, 9, 3, hair); px(1, 5, 1, 7, hair); px(11, 5, 1, 7, hair); break;
        case "flame": px(2, 2, 9, 2, hair); px(3, 0, 1, 2, "#FFD23F"); px(5, 1, 1, 1, hair); px(7, 0, 1, 2, "#FFD23F"); px(9, 1, 1, 1, hair); break;
        default: break;
      }
      const g = look.gearC, g2 = look.gearC2;
      switch (look.gear) {
        case "minerlamp": px(2, 1, 9, 3, g); px(1, 3, 11, 1, g); px(5, 1, 3, 2, g2); break;
        case "leafhood": px(1, 1, 11, 3, g); px(1, 1, 2, 10, g); px(10, 1, 2, 10, g); px(3, 0, 2, 1, g2); px(8, 0, 2, 1, g2); break;
        case "viking": px(2, 2, 9, 3, g); px(0, 1, 2, 3, g2); px(11, 1, 2, 3, g2); px(6, 5, 1, 2, g); break;
        case "goggles": px(2, 5, 9, 1, "#2E2E36"); px(3, 4, 3, 2, g); px(7, 4, 3, 2, g); px(4, 4, 1, 1, g2); px(8, 4, 1, 1, g2); break;
        case "foxhood": px(2, 2, 9, 3, g); px(2, 0, 2, 2, g); px(9, 0, 2, 2, g); px(1, 4, 1, 5, g); px(11, 4, 1, 5, g); break;
        case "tricorn": px(0, 2, 13, 2, g); px(3, 0, 7, 2, g); px(0, 3, 13, 1, g2); break;
        case "knight": px(1, 1, 11, 3, g); px(1, 1, 1, 11, g); px(11, 1, 1, 11, g); px(2, 9, 9, 2, g); px(6, 0, 1, 1, g2); break;
        case "circlet": px(2, 4, 9, 1, g); px(6, 4, 1, 1, g2); break;
        case "voidhood": px(1, 1, 11, 3, g); px(1, 1, 2, 11, g); px(10, 1, 2, 11, g); px(3, 9, 7, 3, "#1A1228"); px(3, 9, 7, 1, g2); break;
        default: break;
      }
    }
  }, [look, bg]);
  return <canvas ref={ref} width={13} height={15} style={{ width: size, height: size * 15 / 13, imageRendering: "pixelated" }} aria-hidden="true" />;
}

const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };

export default function CommandoApp({ slug }: { slug: string; title: string }) {
  const ready = useCommandoHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape } = usePlayer();
  const save = useCommando();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; next: boolean } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; title: string; kills: number; gems: number; rescued: number; boss: boolean; saved: number } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);
  const [down, setDown] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<CommandoMusic | null>(null);
  const tipShown = useRef(true);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1800, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#7CE84A", ms = 1700) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Building the valley");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(COMMANDO_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new CommandoMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useCommando.getState(); music.current?.title(WORLDS[worldIndexOf(s.stage)], s.stage); } }, [ready, screen]);

  const saveProgress = useCallback(() => { const g = gameRef.current; if (g && g.mode === "play") useCommando.getState().setProgress(g.progress()); }, []);
  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": setCleared(null); setDown(false); setIntro({ n: e.n, title: e.title, target: e.target, brief: e.brief, world: e.world, concept: e.concept, resume: e.resume, next: e.next }); if (e.next) say(`STAGE ${e.n} STARTED!`, e.title, "#9CF06A", 2600, e.world); break;
      case "go": setIntro(null); if (!tipShown.current) { tipShown.current = true; setTip(touch ? "Left thumb moves · drag on the right to look · FIRE shoots (it fires by itself when the sights are on a mob) · AIM zooms" : "WASD move · mouse look · click fire · right-click aim · R reload · F knife · G grenade · Q power · Space jump · Shift run"); setTimeout(() => setTip(null), 6500); } break;
      case "phase": {
        say(e.name.toUpperCase(), e.goal, KIND_COLOR[e.kind], 3000, `Phase ${e.i + 1} of ${e.of} · ${PHASE_LABEL[e.kind]}`);
        if (g) music.current?.phase(g.plan, e.i);
        break;
      }
      case "phaseClear": if (e.i + 1 < e.of) say("PHASE COMPLETE!", `Phase ${e.i + 2} of ${e.of} coming up…`, "#9CF06A", 2600, e.name); useCommando.getState().setGems(g?.gems ?? useCommando.getState().gems); break;
      case "wave": say(`WAVE ${e.n}`, e.n === e.of ? "The last wave — hold on!" : `of ${e.of}`, "#FFB04A", 1500); break;
      case "waveClear": toastIt(`✔ Wave ${e.n} cleared`, "#9CF06A", 1400); break;
      case "clear": {
        setCleared({ n: e.n, title: e.title, kills: e.kills, gems: e.gems, rescued: e.rescued, boss: e.boss, saved: e.saved });
        const s = useCommando.getState();
        s.setGems(g?.gems ?? s.gems);
        s.clear(e.n, e.kills, e.rescued, e.boss, e.saved);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        if (e.n % STAGES_PER_WORLD === 0) toastIt(`🌍 ${worldOf(stagePlan(e.n).world).name} is saved!`, "#FFD23F", 3000);
        track("commando_clear", { stage: e.n });
        break;
      }
      case "down": setDown(true); say("YOU'RE DOWN!", `${e.reason} Back in at the start of this wave…`, "#FF4A4A", 2600); saveProgress(); break;
      case "respawn": setDown(false); toastIt("Back in the fight!", "#9CF06A"); break;
      case "boss": say(e.name.toUpperCase(), e.title, "#FF3AD8", 3200, "BOSS"); break;
      case "bossDown": say("BOSS DOWN!", e.name, "#FFD23F", 2400); break;
      case "champ": toastIt(`🎯 ${e.name} is leading the Legion!`, "#FFD23F", 2200); break;
      case "champDown": toastIt(`🎯 ${e.name} is down!`, "#9CF06A", 1800); break;
      case "power": say("POWER WEAPON!", `${e.name} · 25 seconds`, "#B98AFF", 1500); break;
      case "boost": toastIt(e.what === "nuke" ? "☢ NUKE!" : e.what === "x2" ? "⚡ Double damage — 15 s" : "🛡 Shield — 10 s", e.what === "nuke" ? "#FF8A3D" : e.what === "x2" ? "#FFD23F" : "#3AF0FF", 1800); break;
      case "heart": if (e.hp > 0) toastIt(`❤ +${e.hp}`, "#FF5A7A", 1000); break;
      case "ability": toastIt(`${heroOf(useCommando.getState().hero).name}: ${e.name}!`, "#7CF5FF", 1200); break;
      case "ready": toastIt(`${ABILITIES[heroOf(useCommando.getState().hero).ability].icon} Power ready`, "#9CF06A", 1100); break;
      case "toast": toastIt(e.text, e.color, 1800); break;
      case "combo": toastIt(`🔥 ${e.n} kill combo!`, "#FF8A3D", 1200); break;
      case "progress": useCommando.getState().setProgress({ stage: e.stage, phase: e.phase, wave: e.wave, done: e.done }); if (g) useCommando.getState().setGems(g.gems); break;
      case "objLost": say(`${e.name.toUpperCase()} IS LOST`, "This phase starts over — keep the Legion off it!", "#FF4A4A", 2800); break;
      default: break;
    }
  }, [say, toastIt, touch, saveProgress]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useCommando.getState();
    const g = new Game(host.current, {
      hero: s.hero, levels: s.levels, loadout: s.loadout, nade: s.nade, nades: nadesOpen(s.stage), autoFire: s.autoFire || touch, sens: s.sens, cine: s.cine, gems: s.gems, touch,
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
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useCommando.getState().setGems(gg.gems); }, 4000);
    return () => { clearInterval(flush); ro.disconnect(); useCommando.getState().setGems(g.gems); g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  const fever = !!hud?.boss || !!hud?.champ;
  useEffect(() => { music.current?.fever(fever); }, [fever]);
  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); saveProgress(); if (document.pointerLockElement) document.exitPointerLock(); } else { g.start(); music.current?.resume(); }
  }, [paused, saveProgress]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 4800); return () => clearTimeout(id); } }, [cleared]);
  useEffect(() => { const h = () => saveProgress(); window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [saveProgress]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    if (touch) void goLandscape().catch(() => undefined);
    setSheet(""); setScreen("play");
    const s = useCommando.getState();
    const p = s.prog && s.prog.stage === s.stage ? s.prog : null;
    g.setGems(s.gems); g.setLoadout(s.loadout); g.setNades(nadesOpen(s.stage), s.nade); g.setLevels(s.levels);
    if (g.heroId !== s.hero) g.setHero(s.hero);
    g.load(s.stage, "intro", p ? { phase: p.phase, wave: p.wave, done: p.done } : {});
    tipShown.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    saveProgress();
    if (document.pointerLockElement) document.exitPointerLock();
    setCleared(null); setIntro(null); setBanner(null); setDown(false); setScreen("home");
    const s = useCommando.getState();
    if (g) { s.setGems(g.gems); g.load(s.stage, "attract"); }
  }, [saveProgress]);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this stage", icon: "🔄", onSelect: () => { setCleared(null); useCommando.setState({ prog: null }); const g = gameRef.current; if (g) g.load(g.stage, "intro"); } },
      { id: "armory", label: "Armory & squad", icon: "🔫", onSelect: () => { home(); setSheet("armory"); } },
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
      if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".cc-noaim")) return;
      if (!locked()) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not allowed here: drag to look */ } }
      if (e.button === 0) gameRef.current?.setFire(true);
      if (e.button === 2) gameRef.current?.setAim(true);
    };
    const up = (e: PointerEvent) => { if (e.button === 0) gameRef.current?.setFire(false); if (e.button === 2) gameRef.current?.setAim(false); };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); moveFromKeys(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (k === "f") e.preventDefault();
      if (e.repeat) return;
      if (k === " ") { e.preventDefault(); g.jump(); }
      else if (k === "shift") g.setSprint(true);
      else if (k === "1" || k === "2" || k === "3") g.selectSlot(Number(k) - 1);
      else if (k === "r") g.reload();
      else if (k === "f" || k === "v") g.knife();
      else if (k === "g") g.throwNade();
      else if (k === "x") { const n = g.nextNade(); if (n) useCommando.getState().pickNade(n); }
      else if (k === "q" || k === "e") g.ability();
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (keys.delete(k)) moveFromKeys(); if (k === "shift") gameRef.current?.setSprint(false); };
    let wheelT = 0;
    const wheel = (e: WheelEvent) => { const g = gameRef.current; if (!g || sheetRef.current || performance.now() - wheelT < 150) return; wheelT = performance.now(); g.swap(); void e; };
    const blur = () => { keys.clear(); gameRef.current?.setMove(0, 0); gameRef.current?.setFire(false); gameRef.current?.setAim(false); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); window.addEventListener("pointerup", up); el.addEventListener("contextmenu", ctx);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); el.addEventListener("wheel", wheel, { passive: true }); window.addEventListener("blur", blur);
    return () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up); el.removeEventListener("contextmenu", ctx);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); el.removeEventListener("wheel", wheel); window.removeEventListener("blur", blur);
      gameRef.current?.setFire(false); gameRef.current?.setMove(0, 0);
    };
  }, [screen, touch]);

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
      if (sheetRef.current || (e.target as HTMLElement).closest(".cc-rb,.cc-slot,.cc-noaim,button")) return;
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

  // ---------------------------------------------------------------- picking commandos, guns, upgrades
  const pickHero = useCallback((h: Hero) => {
    const s = useCommando.getState();
    if (s.heroes.includes(h.id)) { s.pickHero(h.id); gameRef.current?.setHero(h.id); sfx("equip"); }
    else if (s.gems >= h.price && s.buyHero(h.id)) { gameRef.current?.setHero(h.id); gameRef.current?.setGems(useCommando.getState().gems); sfx("buy"); toastIt(`${h.name} joins the squad!`, "#9CF06A"); }
    else toastIt(`${h.name} joins at stage ${h.unlockAt} — or recruit now for ${h.price.toLocaleString()} gems`, "#FFD23F", 2400);
  }, [toastIt]);
  const buyGun = useCallback((id: ArmoryId) => {
    const s = useCommando.getState();
    if (s.buyGun(id)) { sfx("buy"); gameRef.current?.setGems(useCommando.getState().gems); toastIt(`${GUNS[id].name} unlocked!`, "#9CF06A"); }
    else toastIt(`${GUNS[id].name} unlocks at stage ${GUNS[id].unlockAt} — or buy it for ${GUNS[id].price.toLocaleString()} gems`, "#FFD23F", 2400);
  }, [toastIt]);
  const equip = useCallback((id: ArmoryId, slot: 0 | 1) => { const s = useCommando.getState(); s.equipGun(id, slot); gameRef.current?.setLoadout(useCommando.getState().loadout); sfx("equip"); }, []);
  const upgrade = useCallback((u: (typeof UPGRADES)[number]) => {
    const s = useCommando.getState();
    if (s.upgrade(u.id)) { sfx("upgrade"); gameRef.current?.setGems(useCommando.getState().gems); gameRef.current?.setLevels(useCommando.getState().levels); }
    else toastIt(s.levels[u.id] >= u.max ? "Maxed out!" : "Not enough gems yet", "#FFD23F");
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const w = worldOf(plan.world);
  const acc = hud?.accent ?? w.accent;
  const resume = save.prog && save.prog.stage === save.stage ? save.prog : null;
  const me = heroOf(save.hero);
  const hpK = hud ? hud.hp / Math.max(1, hud.maxHp) : 1;
  const open = (s: Sheet) => { sfx("open"); setSheet(s); };
  const playing = !!hud && hud.mode === "play" && !intro && !cleared;

  return (
    <div ref={root} className={`cc-root ${display.variable}`} style={{ ["--acc" as string]: acc }} data-slug={slug}>
      <style>{CC_CSS}</style>
      <div ref={host} className="cc-host" />
      <div className="cc-vig" />

      {screen === "home" && (
        <div className="cc-ui">
          <div className="cc-shade" />
          <div className="cc-home">
            <div className="cc-logo mt-[clamp(34px,7vh,56px)]" aria-label="Cubeland Commando">
              <span className="grass" style={{ ["--c" as string]: "#8CE65A", ["--d" as string]: "#7A4A2A", ["--d2" as string]: "#5A3418", ["--g" as string]: "rgba(124,232,74,.35)", fontSize: "clamp(34px,min(11vw,8.6vh),78px)" }}>CUBELAND</span>
              <span style={{ ["--c" as string]: "#FFD23F", ["--d" as string]: "#8A4A0A", ["--d2" as string]: "#5A2E06", ["--g" as string]: "rgba(255,210,63,.45)", animationDelay: ".12s", fontSize: "clamp(26px,min(8.4vw,6.6vh),60px)" }}>COMMANDO</span>
            </div>
            <p className="cc-tag mt-4">Save your block world · 1,000 stages · then forever</p>
            <div className="flex-1" />
            <div className="cc-bottom flex w-full flex-col items-center gap-2.5">
              <div className="a-p flex w-[min(560px,100%)] items-center justify-between gap-2">
                <span className="cc-pill"><Gem />{save.gems.toLocaleString()}</span>
                <span className="cc-pill">⭐ Stage {save.stage > DESIGNED_STAGES ? `${save.stage}` : `${save.stage} / ${DESIGNED_STAGES}`}</span>
              </div>
              <div className="a-c cc-card cc-panel" style={{ ["--edge" as string]: w.land.top[0], ["--edge2" as string]: w.land.top[1], ["--edge3" as string]: w.accent }}>
                <p className="truncate text-[10.5px] font-black tracking-[.16em] uppercase opacity-75">{plan.remix ? `Endless remix · ${w.name}` : `Region ${worldIndexOf(save.stage) + 1} · ${w.name}`} · {CONCEPT_LABEL[plan.concept]}</p>
                <p className="cc-px truncate text-2xl sm:text-[26px]">{plan.title}</p>
                <p className="truncate text-[13px] font-bold opacity-90">🎯 {plan.target}</p>
                <div className="mt-2">
                  <div className="mb-1 flex justify-between gap-2 text-[11px] font-bold opacity-80"><span className="truncate">{resume ? `In progress · phase ${resume.phase + 1} of ${plan.phases.length}${resume.wave ? ` · wave ${resume.wave}` : ""}` : `Stage ${plan.local} of ${STAGES_PER_WORLD} in this region · ${plan.phases.length} phases`}</span><span className="shrink-0">{plan.phases.map((p) => KIND_ICON[p.kind]).join("")}</span></div>
                  <div className="cc-bar"><i style={{ width: `${(resume ? resume.phase / plan.phases.length : (plan.local - 1) / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <div className="a-h cc-heroes" role="listbox" aria-label="Pick your commando">
                {HEROES.map((h) => {
                  const owned = save.heroes.includes(h.id), on = save.hero === h.id;
                  return (
                    <button type="button" key={h.id} className={`cc-hero ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickHero(h)} aria-selected={on} role="option">
                      <Face look={h.look} size={44} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{h.name}</p>
                      <small>{owned ? h.role : `Stage ${h.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="a-i -mt-1 text-center text-[11.5px] font-bold opacity-85">{me.name} · {me.perk.text} · {ABILITIES[me.ability].icon} {ABILITIES[me.ability].name}</p>
              <button type="button" className="a-b cc-btn cc-play" onClick={play} disabled={!gameReady}><Play className="size-7" fill="currentColor" />{resume ? "CONTINUE" : "PLAY"}</button>
              <nav className="a-n cc-nav" aria-label="Game menu">
                <button type="button" className="cc-tab" onClick={() => open("squad")}><Users />Squad</button>
                <button type="button" className="cc-tab" onClick={() => open("armory")}><Crosshair />Armory</button>
                <button type="button" className="cc-tab" onClick={() => open("forge")}><Hammer />Forge</button>
                <button type="button" className="cc-tab" onClick={() => open("map")}><MapIcon />Map</button>
                <button type="button" className="cc-tab" onClick={() => open("settings")}><Settings />Settings</button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="cc-hud">
          {hpK < 0.3 && !down && <div className="cc-red pulse" />}
          {hud.onBlight && !down && <div className="cc-blight" />}
          {hud.scope && <div className="cc-scope"><i /></div>}
          {playing && !hud.scope && <div className={`cc-cross ${hud.aimOn ? "on" : ""} ${hud.ads ? "ads" : ""}`}><i className="a" /><i className="b" /><i className="c" /><i className="d" /><i className="e" /></div>}
          {(intro || cleared || down) && <><div className="cc-letter" style={{ top: 0 }} /><div className="cc-letter" style={{ bottom: 0 }} /></>}
          {!intro && !cleared && (
            <>
              <div className="tl">
                <div className="cc-panel cc-face" style={{ paddingTop: 7 }}><Face look={me.look} size={40} /></div>
                <div className="flex flex-col gap-1.5">
                  <div className="cc-hp">
                    <div className="cc-hpbar"><i className={hpK < 0.3 ? "low" : ""} style={{ width: `${hpK * 100}%` }} /><s /></div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-black"><span>{hud.hp} / {hud.maxHp}</span>{hud.shield > 0 && <span className="cc-chip" style={{ color: "#3AF0FF" }}>🛡 {Math.ceil(hud.shield)}</span>}{hud.x2 > 0 && <span className="cc-chip" style={{ color: "#FFD23F" }}>⚡x2 {Math.ceil(hud.x2)}</span>}{hud.combo >= 5 && <span className="cc-chip" style={{ color: "#FF8A3D" }}>🔥{hud.combo}</span>}{touch && <span className="cc-chip" style={{ color: "#3AE8A8" }}><Gem size={12} />{hud.gems.toLocaleString()}</span>}</div>
                  </div>
                  {touch && (
                    <div className="cc-slots cc-tslots">
                      {hud.slots.map((s, i) => <button type="button" key={i} className={`cc-slot ${hud.slot === i ? "sel" : ""}`} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(i); }}><small>{i + 1}</small>{s.name}</button>)}
                      {hud.power && <button type="button" className={`cc-slot ${hud.slot === 2 ? "sel" : ""}`} style={{ borderColor: hud.power.color }} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(2); }}><small>POWER · {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                    </div>
                  )}
                </div>
              </div>
              <div className="tc">
                <div className="cc-panel cc-phasecard" style={{ ["--edge" as string]: KIND_COLOR[hud.kind], ["--edge2" as string]: KIND_COLOR[hud.kind], ["--edge3" as string]: "#FFFFFF" }}>
                  <div className="flex items-center justify-between gap-2"><span className="k">{KIND_ICON[hud.kind]} Phase {hud.phase + 1}/{hud.phases} · {PHASE_LABEL[hud.kind]}</span><span className="k" style={{ color: KIND_COLOR[hud.kind], opacity: 1 }}>{hud.count}</span></div>
                  <div className="n">{hud.phaseName}</div>
                  <div className="g">{hud.goal}</div>
                  <div className="cc-bar mt-1.5" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}><i style={{ width: `${hud.prog * 100}%` }} /></div>
                  <div className="cc-saved mt-1.5"><span style={{ color: hud.saved < 0.6 ? "#E08AFF" : "#9CF06A" }}>🌱 {Math.round(hud.saved * 100)}% saved</span><div className="cc-bar"><i style={{ width: `${hud.saved * 100}%` }} /></div></div>
                </div>
                {hud.boss && <div className="cc-panel cc-bossbar" style={{ ["--edge" as string]: "#C84AFF", ["--edge2" as string]: "#FF3AD8", ["--edge3" as string]: "#FFFFFF" }}><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>👑 {hud.boss.name}</span><span>{Math.ceil(hud.boss.hp * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
                {hud.champ && <div className="cc-panel cc-bossbar" style={{ ["--edge" as string]: "#FFD23F", ["--edge2" as string]: "#FF8A3D", ["--edge3" as string]: "#FFFFFF" }}><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>🎯 {hud.champ.name}</span></div><div className="bar"><i style={{ width: `${hud.champ.hp * 100}%`, background: "linear-gradient(90deg,#FFD23F,#FF8A3D)" }} /></div></div>}
                {hud.obj && <div className="cc-panel cc-bossbar" style={{ ["--edge" as string]: "#7CF5FF", ["--edge2" as string]: "#3A8AE8", ["--edge3" as string]: "#FFFFFF" }}><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>{hud.kind === "cart" ? "🛤️" : "🏠"} {hud.obj.name}</span><span>{Math.ceil(hud.obj.hp * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.obj.hp * 100}%`, background: hud.obj.hp < 0.3 ? "linear-gradient(90deg,#FF4A4A,#FF8A3D)" : "linear-gradient(90deg,#7CF5FF,#3A8AE8)" }} /></div></div>}
              </div>
              <div className="tr" style={touch ? { display: "none" } : undefined}>
                <span className="cc-pill"><Gem />{hud.gems.toLocaleString()}</span>
                <span className="cc-chip cc-px" style={{ fontSize: 13 }}>Stage {hud.stage}</span>
              </div>
            </>
          )}

          {playing && !touch && (
            <>
              <div className="cc-slots" style={{ left: 16, bottom: 30 }}>
                {hud.slots.map((s, i) => <button type="button" key={i} className={`cc-slot cc-noaim ${hud.slot === i ? "sel" : ""}`} onClick={() => gameRef.current?.selectSlot(i)}><small>{i + 1}</small>{s.name}</button>)}
                {hud.power && <button type="button" className={`cc-slot cc-noaim ${hud.slot === 2 ? "sel" : ""}`} style={{ borderColor: hud.power.color }} onClick={() => gameRef.current?.selectSlot(2)}><small>3 · POWER {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                <div className="cc-slot" style={{ opacity: hud.nade.ready >= 1 ? 1 : 0.55 }}><small>G · X next</small>{hud.nade.icon} {hud.nade.name}{hud.nade.ready < 1 ? ` ${Math.round(hud.nade.ready * 100)}%` : ""}</div>
                <div className="cc-slot" style={{ opacity: hud.ability.ready >= 1 ? 1 : 0.55, borderColor: hud.ability.ready >= 1 ? "#9CF06A" : undefined }}><small>Q · power</small>{hud.ability.icon} {hud.ability.name}{hud.ability.ready < 1 ? ` ${Math.round(hud.ability.ready * 100)}%` : ""}</div>
              </div>
              <div className="cc-ammo">
                {hud.ammo ? <div className="n" style={{ color: hud.ammo.mag <= Math.ceil(hud.ammo.max * 0.2) ? "#FF6A5A" : "#FFFFFF" }}>{hud.ammo.reload >= 0 ? "··" : hud.ammo.mag}<small> / {hud.ammo.max}</small></div> : <div className="n" style={{ color: hud.power?.color }}>∞</div>}
                <div className="w">{hud.power && hud.slot === 2 ? hud.power.name : hud.slots[Math.min(1, hud.slot)]?.name}</div>
                {hud.ammo && hud.ammo.reload >= 0 && <div className="cc-bar rl"><i style={{ width: `${hud.ammo.reload * 100}%`, background: "linear-gradient(90deg,#FFD23F,#FFF0A0)" }} /></div>}
              </div>
              <div className="cc-keys"><b>WASD</b> move <b>⇧</b> run <b>Space</b> jump <b>Click</b> fire <b>R-click</b> aim <b>R</b> reload <b>F</b> knife · <b>Esc</b> pause</div>
            </>
          )}

          {touch && playing && !down && (
            <div className="cc-touch">
              {stick ? <div className="cc-stick" style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div> : <div className="cc-sticky-hint" />}
              <div className={`cc-rb fire ${fireOn ? "on" : ""}`} style={{ right: "max(22px,env(safe-area-inset-right))", bottom: "max(28px,env(safe-area-inset-bottom))" }} onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={fireUp} onPointerCancel={fireUp}><span className="ic">💥</span>{hud.ammo ? (hud.ammo.reload >= 0 ? "···" : `${hud.ammo.mag}`) : "FIRE"}</div>
              <div className={`cc-rb ${aimOn ? "on2" : ""}`} style={{ right: "max(128px,calc(env(safe-area-inset-right) + 106px))", bottom: "max(84px,calc(env(safe-area-inset-bottom) + 64px))", width: 58, height: 58 }} onPointerDown={(e) => { stop(e); const v = !aimOn; setAimOn(v); gameRef.current?.setAim(v); }}><span className="ic" style={{ fontSize: 17 }}>◎</span>AIM</div>
              <div className="cc-rb" style={{ right: "max(130px,calc(env(safe-area-inset-right) + 108px))", bottom: "max(14px,env(safe-area-inset-bottom))", width: 56, height: 56 }} onPointerDown={(e) => { stop(e); gameRef.current?.jump(); }}><span className="ic">⤒</span>JUMP</div>
              <div className="cc-rb" style={{ right: "max(196px,calc(env(safe-area-inset-right) + 174px))", bottom: "max(22px,env(safe-area-inset-bottom))", width: 50, height: 50 }} onPointerDown={(e) => { stop(e); gameRef.current?.reload(); }}><span className="ic" style={{ fontSize: 15 }}>⟳</span>RELOAD</div>
              <div className="cc-rb" style={{ right: "max(26px,env(safe-area-inset-right))", bottom: 136, width: 58, height: 58 }} onPointerDown={(e) => { stop(e); gameRef.current?.knife(); }}><span className="ic">🗡️</span>KNIFE</div>
              <div className={`cc-rb ${hud.nade.ready >= 1 ? "ready" : ""}`} style={{ right: 96, bottom: 150, width: 58, height: 58, ["--p" as string]: hud.nade.ready, ["--rc" as string]: "#FFB060" }} onPointerDown={(e) => { stop(e); gameRef.current?.throwNade(); }}><i className="ring" /><span className="ic">{hud.nade.icon}</span>THROW</div>
              <div className={`cc-rb ${hud.ability.ready >= 1 ? "ready" : ""}`} style={{ right: 164, bottom: 150, width: 58, height: 58, ["--p" as string]: hud.ability.ready }} onPointerDown={(e) => { stop(e); gameRef.current?.ability(); }}><i className="ring" /><span className="ic">{hud.ability.icon}</span>POWER</div>
              <div className="cc-rb" style={{ right: 26, bottom: 204, width: 46, height: 46 }} onPointerDown={(e) => { stop(e); gameRef.current?.swap(); }}><span className="ic" style={{ fontSize: 15 }}>⇄</span>SWAP</div>
              <div className="cc-rb" style={{ right: 80, bottom: 214, width: 36, height: 36, fontSize: 9 }} onPointerDown={(e) => { stop(e); const n = gameRef.current?.nextNade(); if (n) useCommando.getState().pickNade(n); }}><span className="ic" style={{ fontSize: 13 }}>↻</span></div>
            </div>
          )}

          {intro && (
            <>
              <div className="cc-intro cc-panel" style={{ ["--edge" as string]: w.land.top[0], ["--edge2" as string]: w.land.top[1], ["--edge3" as string]: w.accent }}>
                <p className="text-[10.5px] font-black tracking-[.2em] uppercase opacity-75">{intro.resume ? "Resuming · " : ""}Stage {intro.n} · {intro.world} · {CONCEPT_LABEL[intro.concept as keyof typeof CONCEPT_LABEL]}</p>
                <p className="op">{intro.title}</p>
                <p className="mt-1 text-[13px] font-bold opacity-90">{intro.brief}</p>
                <p className="mt-1.5 text-[13px] font-black" style={{ color: "#9CF06A" }}>🎯 {intro.target}</p>
              </div>
              <button type="button" className="cc-btn g cc-noaim absolute right-4 px-3 py-2 text-xs" style={{ bottom: "max(10vh,64px)", pointerEvents: "auto" }} onClick={() => gameRef.current?.skipIntro()}>Skip <ChevronRight className="size-4" /></button>
            </>
          )}
          {cleared && (
            <div className="cc-clear cc-panel" style={{ ["--edge" as string]: "#FFD23F", ["--edge2" as string]: "#FFB627", ["--edge3" as string]: "#FFFFFF" }}>
              <p className="text-[11px] font-black tracking-[.24em] uppercase opacity-75">Stage {cleared.n} cleared</p>
              <p className="cc-px text-4xl" style={{ color: "#9CF06A" }}>STAGE CLEAR!</p>
              <p className="mt-1 truncate font-bold opacity-90">{cleared.title}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-4 text-sm font-black">
                <span>💥 {cleared.kills.toLocaleString()}</span><span><Gem /> {cleared.gems.toLocaleString()}</span>{cleared.rescued > 0 && <span>🆘 {cleared.rescued}</span>}{cleared.boss && <span>👑 Boss</span>}<span style={{ color: "#9CF06A" }}>🌱 Valley saved</span>
              </div>
              <p className="mt-3 text-[12px] font-bold opacity-80">Stage {cleared.n + 1} is rolling in…</p>
            </div>
          )}
          {banner && (
            <div key={banner.id} className="cc-banner" style={{ ["--bc" as string]: banner.color ?? "#9CF06A" }}>
              {banner.kick && <span className="kick">{banner.kick}</span>}
              <span className="big">{banner.big}</span>
              {banner.sub && <span className="sub">{banner.sub}</span>}
            </div>
          )}
          {toast && <div key={toast.id} className="cc-toast" style={{ ["--tc" as string]: toast.color }}>{toast.text}</div>}
          {tip && <div className="cc-tip">{tip}</div>}
        </div>
      )}

      {sheet && (
        <div className="cc-sheetwrap" onClick={() => setSheet("")}>
          <div className="cc-sheet cc-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="cc-grab" />
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2>{sheet === "squad" ? "Squad" : sheet === "armory" ? "Armory" : sheet === "forge" ? "Forge" : sheet === "map" ? "Region Map" : "Settings"}</h2>
              <div className="flex items-center gap-2"><span className="cc-pill"><Gem />{save.gems.toLocaleString()}</span><button type="button" className="cc-btn g p-2" onClick={() => setSheet("")} aria-label="Close"><X className="size-5" /></button></div>
            </div>
            <div className="cc-scroll flex flex-col gap-2 pb-2">
              {sheet === "squad" && HEROES.map((h) => {
                const owned = save.heroes.includes(h.id), on = save.hero === h.id, ab = ABILITIES[h.ability];
                return (
                  <div key={h.id} className="cc-row" style={on ? { borderColor: "#FFD23F" } : undefined}>
                    <div className="shrink-0 rounded-md bg-black/30 p-1"><Face look={h.look} size={46} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{h.name} <span className="text-xs opacity-70">· {h.role}</span></p>
                      <p className="text-[12px] opacity-80">{h.blurb}</p>
                      <p className="text-[12px] font-bold" style={{ color: "#C8FFA0" }}>{h.perk.text} · {ab.icon} {ab.name}: {ab.desc}</p>
                    </div>
                    {owned ? <button type="button" className={`cc-btn ${on ? "e" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => pickHero(h)}>{on ? <><Check className="size-4" />Playing</> : "Play"}</button>
                      : <button type="button" className="cc-btn v shrink-0 px-3 py-2 text-xs" onClick={() => pickHero(h)}><Gem />{h.price.toLocaleString()}</button>}
                  </div>
                );
              })}
              {sheet === "armory" && (
                <>
                  <p className="text-[12px] font-bold opacity-80">You carry two guns, each with its own magazine (R to reload — it also reloads by itself when it runs dry). Power weapons (Mega Minigun, Block Bazooka, Star Laser, TNT Cannon) drop out of supply crates and from champions. Your knife is always in hand.</p>
                  {ARMORY.map((id) => {
                    const g = GUNS[id], owned = save.guns.includes(id), slot = save.loadout.indexOf(id);
                    return (
                      <div key={id} className="cc-row" style={slot >= 0 ? { borderColor: "#FFD23F" } : undefined}>
                        <div className="h-10 w-2 shrink-0 rounded-sm" style={{ background: g.color }} />
                        <div className="min-w-0 flex-1">
                          <p className="font-black">{g.name}</p>
                          <p className="text-[12px] opacity-80">{g.desc}</p>
                          <div className="mt-1 flex flex-wrap gap-2"><span className="cc-stat"><b>{Math.round(g.dmg * g.pellets)}</b><i>DMG</i></span><span className="cc-stat"><b>{g.rate}</b><i>RATE</i></span><span className="cc-stat"><b>{g.mag}</b><i>MAG</i></span><span className="cc-stat"><b>{g.range}</b><i>RANGE</i></span>{g.splash > 0 && <span className="cc-stat"><b>{g.splash}</b><i>BLAST</i></span>}{g.pierce > 0 && <span className="cc-stat"><b>{g.pierce}</b><i>PIERCE</i></span>}{g.zoom > 2 && <span className="cc-stat"><b>{g.zoom}×</b><i>SCOPE</i></span>}</div>
                        </div>
                        {owned ? (
                          <div className="flex shrink-0 flex-col gap-1">
                            {([0, 1] as const).map((k) => <button type="button" key={k} className={`cc-btn ${slot === k ? "e" : "g"} px-2.5 py-1.5 text-[11px]`} onClick={() => equip(id, k)}>{slot === k ? <Check className="size-3.5" /> : null}Slot {k + 1}</button>)}
                          </div>
                        ) : <button type="button" className="cc-btn v shrink-0 px-3 py-2 text-xs" onClick={() => buyGun(id)}>{save.stage >= g.unlockAt ? "Claim" : <><Gem />{g.price.toLocaleString()}</>}</button>}
                      </div>
                    );
                  })}
                  <p className="mt-1 text-[12px] font-black uppercase tracking-wider opacity-80">Grenades (unlimited, each on its own recharge)</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.values(NADES).map((n) => { const opened = n.unlockAt <= save.stage; return <button type="button" key={n.id} className={`cc-btn ${save.nade === n.id ? "e" : "g"} px-3 py-2 text-xs`} disabled={!opened} onClick={() => { useCommando.getState().pickNade(n.id); gameRef.current?.setNades(nadesOpen(save.stage), n.id); sfx("equip"); }}>{n.icon} {n.name}{opened ? "" : ` · stage ${n.unlockAt}`}</button>; })}
                  </div>
                </>
              )}
              {sheet === "forge" && UPGRADES.map((u) => {
                const lv = save.levels[u.id], max = lv >= u.max, cost = upgradeCost(u.id, lv);
                return (
                  <div key={u.id} className="cc-row">
                    <span className="text-2xl">{u.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{u.name} <span className="text-xs opacity-70">Lv {lv}/{u.max}</span></p>
                      <p className="text-[12px] opacity-80">{u.per} per level</p>
                      <div className="cc-bar mt-1"><i style={{ width: `${(lv / u.max) * 100}%` }} /></div>
                    </div>
                    <button type="button" className="cc-btn shrink-0 px-3 py-2 text-xs" disabled={max || save.gems < cost} onClick={() => upgrade(u)}>{max ? "MAX" : <><Gem />{cost.toLocaleString()}</>}</button>
                  </div>
                );
              })}
              {sheet === "map" && WORLDS.map((wd, i) => {
                const first = i * STAGES_PER_WORLD + 1, last = first + STAGES_PER_WORLD - 1, here = save.stage >= first && save.stage <= last, done = save.stage > last, lockd = save.stage < first;
                return (
                  <div key={wd.id} className="cc-row" style={here ? { borderColor: wd.accent } : undefined}>
                    <div className="cc-px grid h-11 w-11 shrink-0 place-items-center rounded-md text-xl" style={{ background: `linear-gradient(180deg,${wd.land.top[0]} 0 30%,${wd.dirt} 30% 100%)`, color: "#fff", textShadow: "0 2px 0 #000" }}>{i + 1}</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{wd.name} {here && <span className="cc-chip ml-1" style={{ color: wd.accent }}>You are here</span>}</p>
                      <p className="text-[12px] opacity-80">{wd.blurb}</p>
                      <p className="text-[11px] font-bold opacity-70">Stages {first}–{last} · Boss: {wd.boss.name}</p>
                    </div>
                    <span className="shrink-0 text-lg">{done ? "✅" : lockd ? "🔒" : "⚔️"}</span>
                  </div>
                );
              })}
              {sheet === "map" && <p className="text-[12px] font-bold opacity-80">After stage 1,000 the remix stages never end: every one mixes a region&rsquo;s valley with another region&rsquo;s Legion, its weather and a twist or two.</p>}
              {sheet === "settings" && (
                <>
                  <label className="cc-row justify-between"><span className="font-black">Auto-fire <span className="block text-[12px] font-bold opacity-70">Shoots by itself when the sights are on a mob</span></span><input type="checkbox" className="size-5 accent-lime-400" checked={save.autoFire || touch} disabled={touch} onChange={(e) => { useCommando.getState().setAutoFire(e.target.checked); gameRef.current?.setAutoFire(e.target.checked); }} /></label>
                  <label className="cc-row justify-between"><span className="font-black">Cinematic cameras <span className="block text-[12px] font-bold opacity-70">Region fly-ins, boss entrances, kill cams</span></span><input type="checkbox" className="size-5 accent-lime-400" checked={save.cine} onChange={(e) => { useCommando.getState().setCine(e.target.checked); gameRef.current?.setCine(e.target.checked); }} /></label>
                  <label className="cc-row flex-col !items-stretch"><span className="font-black">Look speed · {save.sens.toFixed(1)}×</span><input type="range" min={0.4} max={2.4} step={0.1} value={save.sens} onChange={(e) => { const v = Number(e.target.value); useCommando.getState().setSens(v); gameRef.current?.setSens(v); }} /></label>
                  <div className="cc-row flex-col !items-start text-[12.5px] font-bold leading-relaxed">
                    <p className="font-black">How to play</p>
                    <p>Every stage is one big mission in eight or nine phases: hold out against waves, smash a body count, seal the Rift portals, light purifier totems, rescue villagers, mine ore, guard the village, light the lanterns, escort the minecart, defuse TNT, hunt champions — and on every tenth stage, beat the boss. The Blight spreads where the Legion walks; kill mobs on it and light totems to purify it. Phases and stages roll on by themselves; if you go down you&rsquo;re back at the start of that wave.</p>
                    <p><b>Phone:</b> left thumb moves (push it all the way to run), drag on the right to look, hold FIRE (drag on it to aim). AIM zooms, RELOAD, KNIFE, grenade, your commando&rsquo;s POWER, SWAP guns.</p>
                    <p><b>Computer:</b> WASD move · mouse look (click to lock the mouse) · click fire · right-click aim · R reload · F knife · G grenade · X next grenade · Q power · Space jump · Shift run · 1 2 3 / wheel guns · Esc pause.</p>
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
