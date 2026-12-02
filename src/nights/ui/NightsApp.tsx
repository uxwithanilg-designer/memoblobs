"use client";
// Emberwood Nights: the screens around the 3D forest (built on Last Block Standing's): the campfire's fuel, day and
// night, the logs on your back, AXE and RIDE thumb buttons and the nightfall / dawn cards are new here.
// Last Block Standing: the screens around the 3D arena — the home screen over the hero holding the line against the
// horde (the stage card with its operation and target, the hero picker, PLAY / CONTINUE, and an app-style tab bar
// for Heroes, Armory, Workshop, the world Map and Settings as bottom sheets), the HUD (health in segments, the phase
// card with its job and progress, wave count, coins, boss / elite / objective bars, the cross-hairs, the radar drawn by
// the game), thumb controls on phones (a floating stick, drag anywhere on the right to look, FIRE that aims while you
// hold it, JUMP, GRENADE, ABILITY, SWAP, AIM) and mouse + keys on computers, and the cinematic cards: "Stage 12
// started!", each operation's name and target, phase banners, waves, "PHASE COMPLETE", "BOSS", "STAGE CLEAR" and
// "YOU'RE DOWN" — none of them stop the game: phases and stages roll on by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { Silkscreen } from "next/font/google";
import { Users, Crosshair, Wrench, Map as MapIcon, Settings, Lock, Check, X, Play, ChevronRight } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, CONCEPT_LABEL, PHASE_LABEL, type PhaseKind } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, worldOf } from "../worlds";
import { ABILITIES, ARMORY, GUNS, HEROES, NADES, UPGRADES, heroOf, upgradeCost, type ArmoryId, type Hero, type HeroLook } from "../gear";
import { useStand, useStandHydrated, nadesOpen } from "../save";
import { FIRST_SOUNDS, STAND_SOUNDS, sfx } from "../sound";
import { StandMusic } from "../music";
import { LBS_CSS } from "./styles";

const pixel = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-pixel", display: "swap" });

type Sheet = "" | "heroes" | "armory" | "workshop" | "map" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }
const KIND_COLOR: Record<PhaseKind, string> = { hold: "#9AB8FF", purge: "#FF6B5A", nests: "#C84AFF", power: "#FFD23F", rescue: "#5AE8C8", supply: "#FFB627", defend: "#FFB04A", beacon: "#FF8A2A", elite: "#FFD23F", boss: "#FF3A5A", chop: "#C8A070", wreck: "#FF6A2A" };
const KIND_ICON: Record<PhaseKind, string> = { hold: "🌙", purge: "💀", nests: "🗿", power: "⚡", rescue: "🧸", supply: "📦", defend: "🔥", beacon: "🏮", elite: "🐺", boss: "👑", chop: "🪓", wreck: "💥" };

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C86A17" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFB627" />
      <path d="M3 2h2v1h-2zM2 3h1v2h-1zM3 5h2v1h-2z" fill="#FFF0B0" />
    </svg>
  );
}

/** a hero's face in pixels (drawn once on a tiny canvas) */
function Face({ look, size = 52, bg }: { look: HeroLook; size?: number; bg?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 13; cv.height = 15;
    const c = cv.getContext("2d")!;
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    c.clearRect(0, 0, 13, 15);
    if (bg) px(0, 0, 13, 15, bg);
    // shoulders
    px(1, 12, 11, 3, look.shirt); px(5, 12, 3, 1, look.shirt2); if (look.extra === "scarf") px(3, 11, 7, 2, look.extraC);
    // head
    px(2, 3, 9, 9, look.skin); px(3, 11, 7, 1, look.skin);
    // eyes, brows, mouth, cheeks
    px(4, 7, 2, 2, look.eye); px(7, 7, 2, 2, look.eye); px(4, 7, 1, 1, "#FFFFFF"); px(7, 7, 1, 1, "#FFFFFF");
    px(5, 10, 3, 1, "#7A2A2A");
    const hair = look.hair;
    switch (look.hairStyle) {
      case "short": px(2, 2, 9, 3, hair); px(2, 5, 1, 2, hair); px(10, 5, 1, 2, hair); break;
      case "buns": px(2, 2, 9, 3, hair); px(1, 0, 3, 3, hair); px(9, 0, 3, 3, hair); break;
      case "beard": px(2, 2, 9, 2, hair); px(2, 9, 9, 3, hair); px(4, 9, 5, 1, look.skin); px(5, 10, 3, 1, "#7A2A2A"); break;
      case "spiky": px(2, 2, 9, 2, hair); px(2, 1, 1, 1, hair); px(4, 0, 1, 2, hair); px(6, 1, 1, 1, hair); px(8, 0, 1, 2, hair); px(10, 1, 1, 1, hair); break;
      case "ponytail": px(2, 2, 9, 3, hair); px(11, 4, 2, 5, hair); break;
      case "mop": px(1, 2, 11, 4, hair); break;
      case "bob": px(1, 2, 11, 3, hair); px(1, 5, 2, 6, hair); px(10, 5, 2, 6, hair); break;
      default: break;
    }
    const g = look.gearC;
    switch (look.gear) {
      case "cap": px(2, 1, 9, 3, g); px(1, 3, 6, 1, g); break;
      case "capback": px(2, 1, 9, 3, g); px(8, 3, 5, 1, g); break;
      case "hardhat": px(2, 1, 9, 3, g); px(1, 3, 11, 1, g); break;
      case "goggles": px(2, 5, 9, 1, "#2E2E36"); px(3, 4, 3, 2, g); px(7, 4, 3, 2, g); break;
      case "headband": px(2, 4, 9, 1, g); break;
      case "astro": px(1, 1, 11, 1, "#E8ECF4"); px(1, 1, 1, 11, "#E8ECF4"); px(11, 1, 1, 11, "#E8ECF4"); px(1, 11, 11, 1, "#E8ECF4"); break;
      case "firehelm": px(2, 1, 9, 3, g); px(1, 3, 11, 1, g); px(5, 1, 3, 2, "#FFD23F"); break;
      case "hood": px(1, 1, 11, 3, g); px(1, 1, 2, 11, g); px(10, 1, 2, 11, g); px(3, 9, 7, 3, "#1A1A24"); px(3, 9, 7, 1, look.accent); break;
      default: break;
    }
  }, [look, bg]);
  return <canvas ref={ref} width={13} height={15} style={{ width: size, height: size * 15 / 13, imageRendering: "pixelated" }} aria-hidden="true" />;
}

const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };

/** a little pixel log (the 🪵 emoji is missing on many phones and PCs) */
function LogIcon() {
  return (
    <svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true" shapeRendering="crispEdges" style={{ display: "inline-block", verticalAlign: "-1px" }}>
      <rect x="2" y="1" width="12" height="8" fill="#7A5232" /><rect x="2" y="1" width="12" height="2" fill="#8A6040" /><rect x="0" y="1" width="3" height="8" fill="#C8A070" />
      <rect x="1" y="4" width="1" height="2" fill="#8A6A44" /><rect x="7" y="4" width="4" height="1" fill="#5A3A22" />
    </svg>
  );
}
export default function NightsApp({ slug }: { slug: string; title: string }) {
  const ready = useStandHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape } = usePlayer();
  const save = useStand();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; next: boolean } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; title: string; kills: number; coins: number; rescued: number; boss: boolean } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);
  const [down, setDown] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<StandMusic | null>(null);
  const tipShown = useRef(true);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1800, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#FFB03A", ms = 1700) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Barricading the doors");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(STAND_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new StandMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useStand.getState(); music.current?.title(WORLDS[worldIndexOf(s.stage)], s.stage); } }, [ready, screen]);

  const saveProgress = useCallback(() => { const g = gameRef.current; if (g && g.mode === "play") useStand.getState().setProgress(g.progress()); }, []);
  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": setCleared(null); setDown(false); setIntro({ n: e.n, title: e.title, target: e.target, brief: e.brief, world: e.world, concept: e.concept, resume: e.resume, next: e.next }); if (e.next) say(`STAGE ${e.n} STARTED!`, e.title, "#FFB03A", 2600, e.world); break;
      case "go": setIntro(null); if (!tipShown.current) { tipShown.current = true; setTip(touch ? "Left thumb moves · drag on the right to look · FIRE shoots · 🪓 AXE chops trees: carry the logs to the fire · 🏍️ RIDE the quad by camp" : "WASD move · mouse look · click fire · right-click aim · Space jump · G grenade · E ability · 1 2 3 guns"); setTimeout(() => setTip(null), 6000); } break;
      case "phase": {
        say(e.name.toUpperCase(), e.goal, KIND_COLOR[e.kind], 3000, `Phase ${e.i + 1} of ${e.of} · ${PHASE_LABEL[e.kind]}`);
        if (g) music.current?.phase(g.plan, e.i);
        break;
      }
      case "phaseClear": say("PHASE COMPLETE!", e.i + 1 < e.of ? `Phase ${e.i + 2} of ${e.of} coming up…` : "The stage is yours!", "#FFB03A", 2600, e.name); useStand.getState().setCoins(g?.coins ?? useStand.getState().coins); break;
      case "wave": say(`WAVE ${e.n}`, e.n === e.of ? "The last wave — hold on!" : `of ${e.of}`, "#FF8A3D", 1500); break;
      case "waveClear": toastIt(`✔ Wave ${e.n} cleared`, "#FFB03A", 1400); break;
      case "clear": {
        setCleared({ n: e.n, title: e.title, kills: e.kills, coins: e.coins, rescued: e.rescued, boss: e.boss });
        const s = useStand.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.kills, e.rescued, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        if (e.n % STAGES_PER_WORLD === 0) toastIt(`🌍 ${worldOf(stagePlan(e.n).world).name} conquered!`, "#FFD23F", 3000);
        track("nights_clear", { stage: e.n });
        break;
      }
      case "down": setDown(true); say("YOU'RE DOWN!", `${e.reason} Back in at the start of this wave…`, "#FF4A4A", 2600); saveProgress(); break;
      case "respawn": setDown(false); toastIt("Back in the fight!", "#FFB03A"); break;
      case "boss": say(e.name.toUpperCase(), e.title, "#FF3AD8", 3200, "BOSS"); break;
      case "bossDown": say("BOSS DOWN!", e.name, "#FFD23F", 2400); break;
      case "elite": toastIt(`🎯 ${e.name} is leading the pack!`, "#FFD23F", 2200); break;
      case "eliteDown": toastIt(`🎯 ${e.name} is down!`, "#FFB03A", 1800); break;
      case "power": say("POWER WEAPON!", `${e.name} · 25 seconds`, "#B98AFF", 1500); break;
      case "boost": toastIt(e.what === "nuke" ? "☢ NUKE!" : e.what === "x2" ? "⚡ Double damage — 15 s" : "🛡 Shield — 10 s", e.what === "nuke" ? "#FF8A3D" : e.what === "x2" ? "#FFD23F" : "#3AF0FF", 1800); break;
      case "heart": if (e.hp > 0) toastIt(`❤ +${e.hp}`, "#FF5A7A", 1000); break;
      case "ability": toastIt(`${heroOf(useStand.getState().hero).name}: ${e.name}!`, "#7CF5FF", 1200); break;
      case "ready": toastIt(`${ABILITIES[heroOf(useStand.getState().hero).ability].icon} Ability ready`, "#FFB03A", 1100); break;
      case "toast": toastIt(e.text, e.color, 1800); break;
      case "combo": toastIt(`🔥 ${e.n} kill combo!`, "#FF8A3D", 1200); break;
      case "progress": useStand.getState().setProgress({ stage: e.stage, phase: e.phase, wave: e.wave, done: e.done }); if (g) useStand.getState().setCoins(g.coins); break;
      case "objLost": say(`${e.name.toUpperCase()} WENT OUT`, "This phase starts over — keep the creatures off it!", "#FF4A4A", 2800); break;
      case "hint": toastIt(e.text, "#FFD23F", 2200); break;
      case "nightfall": say(`NIGHT ${e.no} FALLS`, "Keep the fire burning until dawn", "#9AB8FF", 3200, "🌙 Nightfall"); break;
      case "dawn": say("DAWN", e.no ? `You survived Night ${e.no}` : "The sun is up", "#FFD27A", 2800, "☀ Morning"); break;
      case "fireOut": if (e.night) say("THE FIRE WENT OUT!", "The dark rushes in — the night starts over", "#FF6A3A", 3200); else toastIt("🔥 The fire is out — bring logs to light it again!", "#FF8A3D", 2600); break;
      case "logs": toastIt(`🔥 +${e.n} log${e.n > 1 ? "s" : ""} on the fire · ${Math.round(e.fuel * 100)}%`, "#FFD27A", 1400); break;
      case "raider": toastIt(`🔥 ${e.name} riding in!`, "#FF8A3D", 1600); break;
      case "wreck": toastIt(`💥 ${e.name} wrecked!`, "#FFD23F", 1400); break;
      case "ride": toastIt(e.on ? `🏍️ On the ${e.name} — ${touch ? "EXIT" : "R"} to hop off` : `Off the ${e.name}`, "#7CF5FF", 1600); break;
      case "felled": break;
      default: break;
    }
  }, [say, toastIt, touch, saveProgress]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useStand.getState();
    const g = new Game(host.current, {
      hero: s.hero, levels: s.levels, loadout: s.loadout, nade: s.nade, nades: nadesOpen(s.stage), autoFire: s.autoFire || touch, sens: s.sens, cine: s.cine, coins: s.coins, touch,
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
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useStand.getState().setCoins(gg.coins); }, 4000);
    return () => { clearInterval(flush); ro.disconnect(); useStand.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  // the band steps up for a boss or an elite
  const fever = !!hud?.boss || !!hud?.elite;
  useEffect(() => { music.current?.fever(fever); }, [fever]);
  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); saveProgress(); if (document.pointerLockElement) document.exitPointerLock(); } else { g.start(); music.current?.resume(); }
  }, [paused, saveProgress]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 4600); return () => clearTimeout(id); } }, [cleared]);
  useEffect(() => { const h = () => saveProgress(); window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [saveProgress]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    if (touch) void goLandscape().catch(() => undefined);
    setSheet(""); setScreen("play");
    const s = useStand.getState();
    const p = s.prog && s.prog.stage === s.stage ? s.prog : null;
    g.setCoins(s.coins); g.setLoadout(s.loadout); g.setNades(nadesOpen(s.stage), s.nade); g.setLevels(s.levels);
    if (g.heroId !== s.hero) g.setHero(s.hero);
    g.load(s.stage, "intro", p ? { phase: p.phase, wave: p.wave, done: p.done } : {});
    tipShown.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    saveProgress();
    if (document.pointerLockElement) document.exitPointerLock();
    setCleared(null); setIntro(null); setBanner(null); setDown(false); setScreen("home");
    const s = useStand.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract"); }
  }, [saveProgress]);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this stage", icon: "🔄", onSelect: () => { setCleared(null); useStand.setState({ prog: null }); const g = gameRef.current; if (g) g.load(g.stage, "intro"); } },
      { id: "armory", label: "Armory & heroes", icon: "🔫", onSelect: () => { home(); setSheet("armory"); } },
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
      if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".lbs-noaim")) return;
      if (!locked()) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not allowed here: drag to look */ } }
      if (e.button === 0) gameRef.current?.setFire(true);
      if (e.button === 2) gameRef.current?.setAim(true);
    };
    const up = (e: PointerEvent) => { if (e.button === 0) gameRef.current?.setFire(false); if (e.button === 2) gameRef.current?.setAim(false); };
    const ctx = (e: Event) => e.preventDefault();
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); moveFromKeys(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (e.repeat) return;
      if (k === " ") { e.preventDefault(); g.jump(); }
      else if (k === "shift") g.setSprint(true);
      else if (k === "1" || k === "2" || k === "3") g.selectSlot(Number(k) - 1);
      else if (k === "q") g.swap();
      else if (k === "g") g.throwNade();
      else if (k === "x") { const n = g.nextNade(); if (n) useStand.getState().pickNade(n); }
      else if (k === "e") g.ability();
      else if (k === "f") g.chop(true);
      else if (k === "r") g.ride();
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (keys.delete(k)) moveFromKeys(); if (k === "shift") gameRef.current?.setSprint(false); if (k === "f") gameRef.current?.chop(false); };
    let wheelT = 0;
    const wheel = (e: WheelEvent) => { const g = gameRef.current; if (!g || sheetRef.current || performance.now() - wheelT < 150) return; wheelT = performance.now(); g.swap(); void e; };
    const blur = () => { keys.clear(); gameRef.current?.setMove(0, 0); gameRef.current?.setFire(false); gameRef.current?.chop(false); };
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
      if (sheetRef.current || (e.target as HTMLElement).closest(".lbs-rb,.lbs-slot,.lbs-noaim,button")) return;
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
  // FIRE: hold to shoot, drag on it to aim
  const fireDrag = useRef<{ id: number; x: number; y: number } | null>(null);
  const fireDown = (e: React.PointerEvent) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); fireDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; gameRef.current?.setFire(true); setFireOn(true); };
  const fireMove = (e: React.PointerEvent) => { const f = fireDrag.current; if (!f || f.id !== e.pointerId) return; gameRef.current?.look((e.clientX - f.x) * 1.5, (e.clientY - f.y) * 1.5); f.x = e.clientX; f.y = e.clientY; };
  const fireUp = (e: React.PointerEvent) => { if (fireDrag.current?.id !== e.pointerId) return; fireDrag.current = null; gameRef.current?.setFire(false); setFireOn(false); };

  // ---------------------------------------------------------------- picking heroes, guns, upgrades
  const pickHero = useCallback((h: Hero) => {
    const s = useStand.getState();
    if (s.heroes.includes(h.id)) { s.pickHero(h.id); gameRef.current?.setHero(h.id); sfx("equip"); }
    else if (s.coins >= h.price && s.buyHero(h.id)) { gameRef.current?.setHero(h.id); gameRef.current?.setCoins(useStand.getState().coins); sfx("buy"); toastIt(`${h.name} joins the squad!`, "#FFB03A"); }
    else toastIt(`${h.name} joins at stage ${h.unlockAt} — or hire now for ${h.price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const buyGun = useCallback((id: ArmoryId) => {
    const s = useStand.getState();
    if (s.buyGun(id)) { sfx("buy"); gameRef.current?.setCoins(useStand.getState().coins); toastIt(`${GUNS[id].name} unlocked!`, "#FFB03A"); }
    else toastIt(`${GUNS[id].name} unlocks at stage ${GUNS[id].unlockAt} — or buy it for ${GUNS[id].price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const equip = useCallback((id: ArmoryId, slot: 0 | 1) => { const s = useStand.getState(); s.equipGun(id, slot); gameRef.current?.setLoadout(useStand.getState().loadout); sfx("equip"); }, []);
  const upgrade = useCallback((u: (typeof UPGRADES)[number]) => {
    const s = useStand.getState();
    if (s.upgrade(u.id)) { sfx("upgrade"); gameRef.current?.setCoins(useStand.getState().coins); gameRef.current?.setLevels(useStand.getState().levels); }
    else toastIt(s.levels[u.id] >= u.max ? "Maxed out!" : "Not enough coins yet", "#FFD23F");
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const w = worldOf(plan.world);
  const acc = hud?.accent ?? w.accent;
  const resume = save.prog && save.prog.stage === save.stage ? save.prog : null;
  const me = heroOf(save.hero);
  const hpK = hud ? hud.hp / Math.max(1, hud.maxHp) : 1;
  const open = (s: Sheet) => { sfx("open"); setSheet(s); };

  return (
    <div ref={root} className={`lbs-root ${pixel.variable}`} style={{ ["--acc" as string]: acc }} data-slug={slug}>
      <style>{LBS_CSS}</style>
      <div ref={host} className="lbs-host" />
      <div className="lbs-vig" />

      {screen === "home" && (
        <div className="lbs-ui">
          <div className="lbs-shade" />
          <div className="lbs-home">
            <div className="lbs-logo mt-[clamp(34px,7vh,56px)]" aria-label="Emberwood Nights">
              <span style={{ ["--c" as string]: "#FFE6B0", ["--d" as string]: "#5A2A0A", fontSize: "clamp(26px,min(8.4vw,6.4vh),58px)" }}>EMBERWOOD</span>
              <span style={{ ["--c" as string]: "#FFB03A", ["--d" as string]: "#7A2A0A", ["--g" as string]: "rgba(255,150,40,.55)", animationDelay: ".12s", fontSize: "clamp(30px,min(11vw,8.6vh),80px)" }}>NIGHTS</span>
            </div>
            <p className="lbs-tag mt-4">Keep the fire burning · 1,000 stages of nights · then forever</p>
            <div className="flex-1" />
            <div className="lbs-bottom flex w-full flex-col items-center gap-2.5">
              <div className="a-p flex w-[min(560px,100%)] items-center justify-between gap-2">
                <span className="lbs-pill"><Coin />{save.coins.toLocaleString()}</span>
                <span className="lbs-pill">⭐ Stage {save.stage > DESIGNED_STAGES ? `${save.stage}` : `${save.stage} / ${DESIGNED_STAGES}`}</span>
              </div>
              <div className="a-c lbs-card lbs-panel lbs-edge">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10.5px] font-black tracking-[.16em] uppercase opacity-75">{plan.remix ? `Endless remix · ${w.name}` : `World ${worldIndexOf(save.stage) + 1} · ${w.name}`} · {CONCEPT_LABEL[plan.concept]}</p>
                    <p className="lbs-px truncate text-lg font-bold sm:text-xl">{plan.title}</p>
                    <p className="truncate text-[13px] font-bold opacity-90">🎯 {plan.target}</p>
                  </div>
                </div>
                <div className="mt-2">
                  <div className="mb-1 flex justify-between gap-2 text-[11px] font-bold opacity-80"><span className="truncate">{resume ? `In progress · phase ${resume.phase + 1} of ${plan.phases.length}${resume.wave ? ` · wave ${resume.wave}` : ""}` : `Stage ${plan.local} of ${STAGES_PER_WORLD} in this world · ${plan.phases.length} phases`}</span><span className="shrink-0">{plan.phases.map((p) => KIND_ICON[p.kind]).join(" ")}</span></div>
                  <div className="lbs-bar"><i style={{ width: `${(resume ? resume.phase / plan.phases.length : (plan.local - 1) / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <div className="a-h lbs-heroes" role="listbox" aria-label="Pick your hero">
                {HEROES.map((h) => {
                  const owned = save.heroes.includes(h.id), on = save.hero === h.id;
                  return (
                    <button type="button" key={h.id} className={`lbs-hero ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickHero(h)} aria-selected={on} role="option">
                      <Face look={h.look} size={44} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{h.name}</p>
                      <small>{owned ? h.role : `Stage ${h.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="a-i -mt-1 text-center text-[11.5px] font-bold opacity-85">{me.name} · {me.perk.text} · {ABILITIES[me.ability].icon} {ABILITIES[me.ability].name}</p>
              <button type="button" className="a-b lbs-btn lbs-play" onClick={play} disabled={!gameReady}><Play className="size-7" fill="currentColor" />{resume ? "CONTINUE" : "PLAY"}</button>
              <nav className="a-n lbs-nav" aria-label="Game menu">
                <button type="button" className="lbs-tab" onClick={() => open("heroes")}><Users />Heroes</button>
                <button type="button" className="lbs-tab" onClick={() => open("armory")}><Crosshair />Armory</button>
                <button type="button" className="lbs-tab" onClick={() => open("workshop")}><Wrench />Workshop</button>
                <button type="button" className="lbs-tab" onClick={() => open("map")}><MapIcon />Map</button>
                <button type="button" className="lbs-tab" onClick={() => open("settings")}><Settings />Settings</button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="lbs-hud">
          {hpK < 0.3 && !down && <div className="lbs-red pulse" />}
          {hud.fire.dark && !down && <div className="ewn-dark" />}
          {!intro && hud.mode === "play" && <div className={`lbs-cross ${hud.aimOn ? "on" : ""}`}><i className="a" /><i className="b" /><i className="c" /><i className="d" /><i className="e" /></div>}
          {(intro || cleared || down) && <><div className="lbs-letter" style={{ top: 0 }} /><div className="lbs-letter" style={{ bottom: 0 }} /></>}
          {!intro && !cleared && (
            <>
              <div className="tl">
                <div className="lbs-panel lbs-face" style={{ background: "rgba(12,14,32,.8)" }}><Face look={me.look} size={40} /></div>
                <div className="flex flex-col gap-1.5">
                  <div className="lbs-hp">
                    <div className="lbs-hpbar"><i className={hpK < 0.3 ? "low" : ""} style={{ width: `${hpK * 100}%` }} /><s /></div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-black"><span>{hud.hp} / {hud.maxHp}</span>{hud.shield > 0 && <span className="lbs-chip" style={{ color: "#3AF0FF" }}>🛡 {Math.ceil(hud.shield)}</span>}{hud.x2 > 0 && <span className="lbs-chip" style={{ color: "#FFD23F" }}>⚡x2 {Math.ceil(hud.x2)}</span>}{hud.combo >= 5 && <span className="lbs-chip" style={{ color: "#FF8A3D" }}>🔥{hud.combo}</span>}{touch && <span className="lbs-chip" style={{ color: "#FFD23F" }}><Coin size={12} />{hud.coins.toLocaleString()}</span>}</div>
                  </div>
                  {touch && (
                    <div className="lbs-slots lbs-tslots">
                      {hud.slots.map((s, i) => <button type="button" key={i} className={`lbs-slot ${hud.slot === i ? "sel" : ""}`} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(i); }}><small>{i + 1}</small>{s.name}</button>)}
                      {hud.power && <button type="button" className={`lbs-slot ${hud.slot === 2 ? "sel" : ""}`} style={{ borderColor: hud.power.color }} onPointerDown={(e) => { stop(e); gameRef.current?.selectSlot(2); }}><small>POWER · {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                    </div>
                  )}
                </div>
              </div>
              <div className="tc">
                <div className="lbs-panel lbs-phasecard lbs-edge" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}>
                  <div className="flex items-center justify-between gap-2"><span className="k">{KIND_ICON[hud.kind]} Phase {hud.phase + 1}/{hud.phases} · {PHASE_LABEL[hud.kind]}</span><span className="k" style={{ color: KIND_COLOR[hud.kind], opacity: 1 }}>{hud.count}</span></div>
                  <div className="n">{hud.phaseName}</div>
                  <div className="g">{hud.goal}</div>
                  <div className="lbs-bar mt-1.5" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}><i style={{ width: `${hud.prog * 100}%` }} /></div>
                </div>
                <div className={`lbs-panel ewn-fire ${hud.fire.fuel < 0.25 ? "low" : ""} ${hud.isNight ? "night" : ""}`}>
                  <span className="ewn-time">{hud.isNight ? `🌙 Night ${hud.nightNo}` : "☀ Day"}</span>
                  <span className="ewn-flame">🔥</span>
                  <div className="ewn-fuel"><i style={{ width: `${Math.round(hud.fire.fuel * 100)}%` }} /></div>
                  <span className="ewn-pct">{hud.fire.out ? "OUT" : `${Math.round(hud.fire.fuel * 100)}%`}</span>
                  <span className={`ewn-logs ${hud.carry >= hud.carryMax ? "full" : ""}`}><LogIcon /> {hud.carry}/{hud.carryMax}</span>
                </div>
                {hud.riding && <div className="lbs-panel lbs-bossbar"><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>🏍️ {hud.riding.name}</span><span>{Math.round(hud.riding.speed * 3.6)} km/h</span></div><div className="bar"><i style={{ width: `${hud.riding.hp * 100}%`, background: "linear-gradient(90deg,#3AF0FF,#7CF5FF)" }} /></div></div>}
                {hud.boss && <div className="lbs-panel lbs-bossbar"><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>👑 {hud.boss.name}</span><span>{Math.ceil(hud.boss.hp * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
                {hud.elite && <div className="lbs-panel lbs-bossbar"><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>🎯 {hud.elite.name}</span></div><div className="bar"><i style={{ width: `${hud.elite.hp * 100}%`, background: "linear-gradient(90deg,#FFD23F,#FF8A3D)" }} /></div></div>}
                {hud.obj && <div className="lbs-panel lbs-bossbar"><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>📻 {hud.obj.name}</span><span>{Math.ceil(hud.obj.hp * 100)}%</span></div><div className="bar"><i style={{ width: `${hud.obj.hp * 100}%`, background: hud.obj.hp < 0.3 ? "linear-gradient(90deg,#FF4A4A,#FF8A3D)" : "linear-gradient(90deg,#7CF5FF,#3A8AE8)" }} /></div></div>}
              </div>
              <div className="tr" style={touch ? { display: "none" } : undefined}>
                <span className="lbs-pill"><Coin />{hud.coins.toLocaleString()}</span>
                <span className="lbs-chip lbs-px" style={{ fontSize: 10 }}>Stage {hud.stage}</span>
              </div>
            </>
          )}

          {/* computers: guns, grenade, ability along the bottom */}
          {!touch && !intro && !cleared && hud.mode === "play" && (
            <>
              <div className="lbs-slots" style={{ left: "50%", bottom: 34, transform: "translateX(-50%)" }}>
                {hud.slots.map((s, i) => <button type="button" key={i} className={`lbs-slot lbs-noaim ${hud.slot === i ? "sel" : ""}`} onClick={() => gameRef.current?.selectSlot(i)}><small>{i + 1}</small>{s.name}</button>)}
                {hud.power && <button type="button" className={`lbs-slot lbs-noaim ${hud.slot === 2 ? "sel" : ""}`} style={{ borderColor: hud.power.color }} onClick={() => gameRef.current?.selectSlot(2)}><small>3 · POWER {Math.ceil(hud.power.t * 25)}s</small>{hud.power.name}</button>}
                <div className="lbs-slot" style={{ opacity: hud.nade.ready >= 1 ? 1 : 0.55 }}><small>G · X next</small>{hud.nade.icon} {hud.nade.name}{hud.nade.ready < 1 ? ` ${Math.round(hud.nade.ready * 100)}%` : ""}</div>
                <div className="lbs-slot" style={{ opacity: hud.ability.ready >= 1 ? 1 : 0.55, borderColor: hud.ability.ready >= 1 ? "#FFB03A" : undefined }}><small>E · ability</small>{hud.ability.icon} {hud.ability.name}{hud.ability.ready < 1 ? ` ${Math.round(hud.ability.ready * 100)}%` : ""}</div>
              </div>
              <div className="lbs-keys"><b>WASD</b> move <b>⇧</b> run <b>Space</b> jump <b>Click</b> fire <b>R-click</b> aim <b>F</b> axe <b>R</b> ride <b>Q</b>/wheel swap · <b>Esc</b> pause</div>
              {(hud.ride || hud.riding || hud.chopNear || (hud.carry > 0 && hud.fire.near)) && <div className="ewn-prompt">{hud.riding ? <><b>R</b> hop off · <b>W/S</b> throttle · <b>A/D</b> steer</> : hud.ride ? <><b>R</b> ride the {hud.ride.name}</> : hud.chopNear ? <><b>F</b> chop the tree</> : <>Logs on the fire!</>}</div>}
            </>
          )}

          {/* phones: the stick and the buttons */}
          {touch && !intro && !cleared && hud.mode === "play" && !down && (
            <div className="lbs-touch">
              {stick ? <div className="lbs-stick" style={{ left: stick.x, top: stick.y }}><i style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div> : <div className="lbs-sticky-hint" />}
              <div className={`lbs-rb fire ${fireOn ? "on" : ""}`} style={{ right: "max(22px,env(safe-area-inset-right))", bottom: "max(28px,env(safe-area-inset-bottom))" }} onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={fireUp} onPointerCancel={fireUp}><span className="ic">💥</span>FIRE</div>
              <div className="lbs-rb" style={{ right: "max(128px,calc(env(safe-area-inset-right) + 106px))", bottom: "max(22px,env(safe-area-inset-bottom))", width: 60, height: 60 }} onPointerDown={(e) => { stop(e); gameRef.current?.jump(); }}><span className="ic">⤒</span>JUMP</div>
              {!hud.riding && <div className={`lbs-rb ${hud.chopNear ? "ready ewn-glow" : ""}`} style={{ right: "max(200px,calc(env(safe-area-inset-right) + 178px))", bottom: "max(22px,env(safe-area-inset-bottom))", width: 60, height: 60, ["--p" as string]: 1, ["--rc" as string]: "#C8A070" }} onPointerDown={(e) => { stop(e); gameRef.current?.chop(true); }} onPointerUp={() => gameRef.current?.chop(false)} onPointerCancel={() => gameRef.current?.chop(false)} onPointerLeave={() => gameRef.current?.chop(false)}><span className="ic">🪓</span>AXE</div>}
              {(hud.ride || hud.riding) && <div className="lbs-rb ready ewn-glow" style={{ right: "max(244px,calc(env(safe-area-inset-right) + 222px))", bottom: 104, width: 62, height: 62, ["--p" as string]: 1, ["--rc" as string]: "#7CF5FF" }} onPointerDown={(e) => { stop(e); gameRef.current?.ride(); }}><span className="ic">{hud.riding ? "⏏" : "🏍️"}</span>{hud.riding ? "EXIT" : "RIDE"}</div>}
              <div className={`lbs-rb ${hud.nade.ready >= 1 ? "ready" : ""}`} style={{ right: "max(26px,env(safe-area-inset-right))", bottom: 136, width: 62, height: 62, ["--p" as string]: hud.nade.ready, ["--rc" as string]: "#FFB060" }} onPointerDown={(e) => { stop(e); gameRef.current?.throwNade(); }}><i className="ring" /><span className="ic">{hud.nade.icon}</span>{hud.nade.name}</div>
              <div className={`lbs-rb ${hud.ability.ready >= 1 ? "ready" : ""}`} style={{ right: 98, bottom: 112, width: 64, height: 64, ["--p" as string]: hud.ability.ready }} onPointerDown={(e) => { stop(e); gameRef.current?.ability(); }}><i className="ring" /><span className="ic">{hud.ability.icon}</span>POWER</div>
              <div className="lbs-rb" style={{ right: 170, bottom: 92, width: 50, height: 50 }} onPointerDown={(e) => { stop(e); gameRef.current?.swap(); }}><span className="ic" style={{ fontSize: 16 }}>⇄</span>SWAP</div>
              <div className="lbs-rb" style={{ right: 178, bottom: 156, width: 46, height: 46, borderColor: aimOn ? "#FFB03A" : undefined }} onPointerDown={(e) => { stop(e); const v = !aimOn; setAimOn(v); gameRef.current?.setAim(v); }}><span className="ic" style={{ fontSize: 15 }}>◎</span>AIM</div>
              <div className="lbs-rb" style={{ right: 108, bottom: 188, width: 38, height: 38, fontSize: 9 }} onPointerDown={(e) => { stop(e); const n = gameRef.current?.nextNade(); if (n) useStand.getState().pickNade(n); }}><span className="ic" style={{ fontSize: 13 }}>↻</span></div>
            </div>
          )}

          {intro && (
            <>
              <div className="lbs-intro lbs-panel lbs-edge">
                <p className="text-[10.5px] font-black tracking-[.2em] uppercase opacity-75">{intro.resume ? "Resuming · " : ""}Stage {intro.n} · {intro.world} · {CONCEPT_LABEL[intro.concept as keyof typeof CONCEPT_LABEL]}</p>
                <p className="op">{intro.title}</p>
                <p className="mt-1 text-[13px] font-bold opacity-90">{intro.brief}</p>
                <p className="mt-1.5 text-[13px] font-black" style={{ color: "#FFB03A" }}>🎯 {intro.target}</p>
              </div>
              <button type="button" className="lbs-btn g lbs-noaim absolute right-4 px-3 py-2 text-xs" style={{ bottom: "max(10vh,64px)", pointerEvents: "auto" }} onClick={() => gameRef.current?.skipIntro()}>Skip <ChevronRight className="size-4" /></button>
            </>
          )}
          {cleared && (
            <div className="lbs-clear lbs-panel lbs-edge">
              <p className="text-[11px] font-black tracking-[.24em] uppercase opacity-75">Stage {cleared.n} cleared</p>
              <p className="lbs-px text-3xl font-bold" style={{ color: "#FFB03A" }}>STAGE CLEAR!</p>
              <p className="mt-1 truncate font-bold opacity-90">{cleared.title}</p>
              <div className="mt-3 flex justify-center gap-5 text-sm font-black">
                <span>💀 {cleared.kills.toLocaleString()}</span><span><Coin /> {cleared.coins.toLocaleString()}</span>{cleared.rescued > 0 && <span>🆘 {cleared.rescued}</span>}{cleared.boss && <span>👑 Boss</span>}
              </div>
              <p className="mt-3 text-[12px] font-bold opacity-80">Stage {cleared.n + 1} is rolling in…</p>
            </div>
          )}
          {banner && (
            <div key={banner.id} className="lbs-banner" style={{ ["--bc" as string]: banner.color ?? "#FFB03A" }}>
              {banner.kick && <span className="kick">{banner.kick}</span>}
              <span className="big">{banner.big}</span>
              {banner.sub && <span className="sub">{banner.sub}</span>}
            </div>
          )}
          {toast && <div key={toast.id} className="lbs-toast" style={{ ["--tc" as string]: toast.color }}>{toast.text}</div>}
          {tip && <div className="lbs-tip">{tip}</div>}
        </div>
      )}

      {sheet && (
        <div className="lbs-sheetwrap" onClick={() => setSheet("")}>
          <div className="lbs-sheet lbs-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="lbs-grab" />
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2>{sheet === "heroes" ? "Heroes" : sheet === "armory" ? "Armory" : sheet === "workshop" ? "Workshop" : sheet === "map" ? "World Map" : "Settings"}</h2>
              <div className="flex items-center gap-2"><span className="lbs-pill"><Coin />{save.coins.toLocaleString()}</span><button type="button" className="lbs-btn g p-2" onClick={() => setSheet("")} aria-label="Close"><X className="size-5" /></button></div>
            </div>
            <div className="lbs-scroll flex flex-col gap-2 pb-2">
              {sheet === "heroes" && HEROES.map((h) => {
                const owned = save.heroes.includes(h.id), on = save.hero === h.id, ab = ABILITIES[h.ability];
                return (
                  <div key={h.id} className="lbs-row" style={on ? { borderColor: "#FFB03A" } : undefined}>
                    <div className="lbs-panel shrink-0 p-1" style={{ borderRadius: 12 }}><Face look={h.look} size={46} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{h.name} <span className="text-xs opacity-70">· {h.role}</span></p>
                      <p className="text-[12px] opacity-80">{h.blurb}</p>
                      <p className="text-[12px] font-bold" style={{ color: "#C8FFA0" }}>{h.perk.text} · {ab.icon} {ab.name}: {ab.desc}</p>
                    </div>
                    {owned ? <button type="button" className={`lbs-btn ${on ? "" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => pickHero(h)}>{on ? <><Check className="size-4" />Playing</> : "Play"}</button>
                      : <button type="button" className="lbs-btn v shrink-0 px-3 py-2 text-xs" onClick={() => pickHero(h)}><Coin />{h.price.toLocaleString()}</button>}
                  </div>
                );
              })}
              {sheet === "armory" && (
                <>
                  <p className="text-[12px] font-bold opacity-80">You carry two guns. Power weapons (Minigun, Rocket Launcher, Sun Laser, Doom Cannon) drop out of supply crates and from elites. Every gun has unlimited ammo.</p>
                  {ARMORY.map((id) => {
                    const g = GUNS[id], owned = save.guns.includes(id), slot = save.loadout.indexOf(id);
                    return (
                      <div key={id} className="lbs-row" style={slot >= 0 ? { borderColor: "#FFB03A" } : undefined}>
                        <div className="h-10 w-2 shrink-0 rounded" style={{ background: g.color }} />
                        <div className="min-w-0 flex-1">
                          <p className="font-black">{g.name}</p>
                          <p className="text-[12px] opacity-80">{g.desc}</p>
                          <div className="mt-1 flex gap-2"><span className="lbs-stat"><b>{Math.round(g.dmg * g.pellets)}</b><i>DMG</i></span><span className="lbs-stat"><b>{g.rate}</b><i>RATE</i></span><span className="lbs-stat"><b>{g.range}</b><i>RANGE</i></span>{g.splash > 0 && <span className="lbs-stat"><b>{g.splash}</b><i>BLAST</i></span>}{g.pierce > 0 && <span className="lbs-stat"><b>{g.pierce}</b><i>PIERCE</i></span>}</div>
                        </div>
                        {owned ? (
                          <div className="flex shrink-0 flex-col gap-1">
                            {([0, 1] as const).map((k) => <button type="button" key={k} className={`lbs-btn ${slot === k ? "" : "g"} px-2.5 py-1.5 text-[11px]`} onClick={() => equip(id, k)}>{slot === k ? <Check className="size-3.5" /> : null}Slot {k + 1}</button>)}
                          </div>
                        ) : <button type="button" className="lbs-btn v shrink-0 px-3 py-2 text-xs" onClick={() => buyGun(id)}>{save.stage >= g.unlockAt ? "Claim" : <><Coin />{g.price.toLocaleString()}</>}</button>}
                      </div>
                    );
                  })}
                  <p className="mt-1 text-[12px] font-black uppercase tracking-wider opacity-80">Grenades (unlimited, each on its own recharge)</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.values(NADES).map((n) => { const opened = n.unlockAt <= save.stage; return <button type="button" key={n.id} className={`lbs-btn ${save.nade === n.id ? "" : "g"} px-3 py-2 text-xs`} disabled={!opened} onClick={() => { useStand.getState().pickNade(n.id); gameRef.current?.setNades(nadesOpen(save.stage), n.id); sfx("equip"); }}>{n.icon} {n.name}{opened ? "" : ` · stage ${n.unlockAt}`}</button>; })}
                  </div>
                </>
              )}
              {sheet === "workshop" && UPGRADES.map((u) => {
                const lv = save.levels[u.id], max = lv >= u.max, cost = upgradeCost(u.id, lv);
                return (
                  <div key={u.id} className="lbs-row">
                    <span className="text-2xl">{u.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{u.name} <span className="text-xs opacity-70">Lv {lv}/{u.max}</span></p>
                      <p className="text-[12px] opacity-80">{u.per} per level</p>
                      <div className="lbs-bar mt-1"><i style={{ width: `${(lv / u.max) * 100}%` }} /></div>
                    </div>
                    <button type="button" className="lbs-btn shrink-0 px-3 py-2 text-xs" disabled={max || save.coins < cost} onClick={() => upgrade(u)}>{max ? "MAX" : <><Coin />{cost.toLocaleString()}</>}</button>
                  </div>
                );
              })}
              {sheet === "map" && WORLDS.map((wd, i) => {
                const first = i * STAGES_PER_WORLD + 1, last = first + STAGES_PER_WORLD - 1, here = save.stage >= first && save.stage <= last, done = save.stage > last, lockd = save.stage < first;
                return (
                  <div key={wd.id} className="lbs-row" style={here ? { borderColor: wd.accent } : undefined}>
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg font-black lbs-px" style={{ background: `linear-gradient(160deg,${wd.sky.mid},${wd.sky.top})`, color: "#fff" }}>{i + 1}</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{wd.name} {here && <span className="lbs-chip ml-1" style={{ color: wd.accent }}>You are here</span>}</p>
                      <p className="text-[12px] opacity-80">{wd.blurb}</p>
                      <p className="text-[11px] font-bold opacity-70">Stages {first}–{last} · Boss: {wd.boss.name}</p>
                    </div>
                    <span className="shrink-0 text-lg">{done ? "✅" : lockd ? "🔒" : "⚔️"}</span>
                  </div>
                );
              })}
              {sheet === "map" && <p className="text-[12px] font-bold opacity-80">After stage 1,000 the remix stages never end: every one mixes a world’s arena with another world’s horde, its weather and a twist or two.</p>}
              {sheet === "settings" && (
                <>
                  <label className="lbs-row justify-between"><span className="font-black">Auto-fire <span className="block text-[12px] font-bold opacity-70">Shoots by itself when the sights are on a creature</span></span><input type="checkbox" className="size-5 accent-lime-400" checked={save.autoFire || touch} disabled={touch} onChange={(e) => { useStand.getState().setAutoFire(e.target.checked); gameRef.current?.setAutoFire(e.target.checked); }} /></label>
                  <label className="lbs-row justify-between"><span className="font-black">Cinematic cameras <span className="block text-[12px] font-bold opacity-70">Stage fly-ins, boss entrances, kill cams</span></span><input type="checkbox" className="size-5 accent-lime-400" checked={save.cine} onChange={(e) => { useStand.getState().setCine(e.target.checked); gameRef.current?.setCine(e.target.checked); }} /></label>
                  <label className="lbs-row flex-col !items-stretch"><span className="font-black">Look speed · {save.sens.toFixed(1)}×</span><input type="range" min={0.4} max={2.4} step={0.1} value={save.sens} onChange={(e) => { const v = Number(e.target.value); useStand.getState().setSens(v); gameRef.current?.setSens(v); }} /></label>
                  <div className="lbs-row flex-col !items-start text-[12.5px] font-bold leading-relaxed">
                    <p className="font-black">How to play</p>
                    <p>Every stage is one big operation in six or seven phases: hold the line against waves, take down a body count, burn the nests, power the generators, rescue survivors, grab supplies, keep the van alive, light the beacons, hunt elites — and on every tenth stage, beat the boss. Phases and stages roll on by themselves; if you go down you’re back at the start of that wave.</p>
                    <p><b>Phone:</b> left thumb moves (push it all the way to run), drag on the right to look, hold FIRE (drag on it to aim). JUMP, grenade, your hero’s POWER, SWAP guns, AIM to zoom.</p>
                    <p><b>Computer:</b> WASD move · mouse look (click to lock the mouse) · click fire · right-click aim · Space jump · Shift run · G grenade · X next grenade · E ability · 1 2 3 / Q / wheel guns · Esc pause.</p>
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
