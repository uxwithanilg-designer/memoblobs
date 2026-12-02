"use client";
// Throttle Isles: the screens around the 3D road — the home screen over a rider tearing across the islands (the stage
// card with its name and target, the rider picker, PLAY / CONTINUE, and an app-style tab bar for Riders, Bikes, the
// Garage, the world Map and Settings as bottom sheets), the HUD (speed, fuel and nitro, the section card with its job
// and progress, the course bar, the boss bar, the falling-bridge warning, trick call-outs), thumb pads on phones
// (steer left and right; JUMP, NITRO and BRAKE — which flip the bike once it's in the air) and keys on computers, and
// the cinematic cards: "Stage 12 started!", each section's job, "GATE CLEARED", "GOAL MISSED", "WIPEOUT", "BOSS" and
// "STAGE CLEAR" — none of them stop the ride: sections and stages roll on by themselves.
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Silkscreen } from "next/font/google";
import { Users, Bike as BikeIcon, Wrench, Map as MapIcon, Settings, Lock, Check, X, Play, ChevronRight } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, CONCEPT_LABEL, KIND_LABEL, type SectionKind } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldIndexOf, worldOf } from "../worlds";
import { BIKES, RIDERS, UPGRADES, bikeOf, riderOf, upgradeCost, type Bike, type Rider, type RiderLook } from "../gear";
import { useIsles, useIslesHydrated } from "../save";
import { FIRST_SOUNDS, ISLES_SOUNDS, sfx } from "../sound";
import { IslesMusic } from "../music";
import { shade } from "../util";
import { TI_CSS } from "./styles";

const pixel = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-pixel", display: "swap" });

type Sheet = "" | "riders" | "bikes" | "garage" | "map" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }
interface TrickPop { id: number; name: string; coins: number; perfect: boolean }
const KIND_COLOR: Record<SectionKind, string> = { ride: "#7CF5FF", stars: "#FFE14A", tricks: "#FF7AD8", coins: "#FFB627", collapse: "#FF5A3A", fuel: "#FF8A3D", boss: "#FF3AD8" };
const KIND_ICON: Record<SectionKind, string> = { ride: "🏁", stars: "⭐", tricks: "🤸", coins: "🪙", collapse: "💥", fuel: "⛽", boss: "👑" };

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C86A17" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFB627" />
      <path d="M3 2h2v1h-2zM2 3h1v2h-1zM3 5h2v1h-2z" fill="#FFF0B0" />
    </svg>
  );
}

/** a rider's helmet portrait in pixels (drawn once on a tiny canvas) */
function Face({ look, size = 52, bg }: { look: RiderLook; size?: number; bg?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 13; cv.height = 15;
    const c = cv.getContext("2d")!;
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    c.clearRect(0, 0, 13, 15);
    if (bg) px(0, 0, 13, 15, bg);
    px(1, 12, 11, 3, look.jacket); px(5, 12, 3, 3, look.jacket2); px(3, 11, 7, 1, shade(look.jacket, -0.2));
    const H = look.helmet;
    px(2, 3, 9, 8, H); px(3, 2, 7, 1, H); px(2, 10, 9, 1, shade(H, -0.25));
    px(6, 2, 1, 4, look.helmet2); px(2, 5, 1, 3, look.helmet2); px(10, 5, 1, 3, look.helmet2);
    if (look.style === "open") {
      px(3, 5, 7, 5, look.skin); px(3, 5, 7, 2, "#3A3A44"); px(4, 5, 2, 2, look.visor); px(7, 5, 2, 2, look.visor);
      px(5, 9, 3, 1, "#7A2A2A");
      if (look.big) px(3, 9, 7, 2, look.hair);
    } else {
      px(3, 5, 7, 3, look.visor); px(4, 5, 2, 1, "#FFFFFF"); px(3, 8, 7, 2, shade(H, -0.18)); px(4, 9, 1, 1, "#2A2A30"); px(6, 9, 1, 1, "#2A2A30"); px(8, 9, 1, 1, "#2A2A30");
    }
    switch (look.style) {
      case "cat": px(2, 0, 2, 3, H); px(9, 0, 2, 3, H); px(3, 1, 1, 1, "#FFB0D0"); px(9, 1, 1, 1, "#FFB0D0"); break;
      case "horns": px(0, 2, 2, 2, look.helmet2); px(0, 0, 1, 2, look.helmet2); px(11, 2, 2, 2, look.helmet2); px(12, 0, 1, 2, look.helmet2); break;
      case "crest": px(5, 0, 3, 2, look.helmet2); break;
      case "bubble": px(1, 2, 1, 9, "#E8ECF4"); px(11, 2, 1, 9, "#E8ECF4"); px(6, 0, 1, 2, "#8A8A96"); break;
      case "flame": px(2, 3, 1, 1, "#FFD23F"); px(3, 2, 1, 1, "#FF6A2A"); px(9, 2, 1, 1, "#FF6A2A"); px(10, 3, 1, 1, "#FFD23F"); break;
      case "cyber": px(3, 6, 7, 1, look.visor); px(6, 0, 1, 2, look.helmet2); break;
      default: break;
    }
  }, [look, bg]);
  return <canvas ref={ref} width={13} height={15} style={{ width: size, height: size * 15 / 13, imageRendering: "pixelated" }} aria-hidden="true" />;
}

/** a bike from the side in pixels */
function BikeArt({ bike, w = 64 }: { bike: Bike; w?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 18; cv.height = 11;
    const c = cv.getContext("2d")!;
    const px = (x: number, y: number, ww: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, ww, h); };
    c.clearRect(0, 0, 18, 11);
    const tyre = "#1E1E24", hub = "#9A9AA6";
    const wheel = (cx: number) => { px(cx - 1, 6, 3, 1, tyre); px(cx - 1, 10, 3, 1, tyre); px(cx - 2, 7, 1, 3, tyre); px(cx + 2, 7, 1, 3, tyre); px(cx, 8, 1, 1, hub); };
    if (bike.id === "hover") { px(2, 7, 4, 2, "#3A3A44"); px(12, 7, 4, 2, "#3A3A44"); px(2, 9, 4, 1, bike.color2); px(12, 9, 4, 1, bike.color2); }
    else { wheel(3); wheel(14); }
    px(4, 5, 9, 2, bike.color); px(9, 3, 4, 2, bike.color); px(5, 4, 4, 1, "#24242C"); px(7, 6, 3, 2, "#3A3A44");
    px(13, 2, 1, 4, "#8A8A96"); px(12, 1, 3, 1, "#24242C"); px(10, 3, 2, 1, bike.color2); px(15, 4, 1, 1, "#FFF4C0");
    px(2, 6, 3, 1, "#C8C8D0");
  }, [bike]);
  return <canvas ref={ref} width={18} height={11} style={{ width: w, height: w * 11 / 18, imageRendering: "pixelated" }} aria-hidden="true" />;
}

const stop = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); };

export default function IslesApp({ slug }: { slug: string; title: string }) {
  const ready = useIslesHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape } = usePlayer();
  const save = useIsles();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [trick, setTrick] = useState<TrickPop | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; secs: number } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; title: string; coins: number; stars: number; tricks: number; boss: boolean } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);
  const [down, setDown] = useState(false);
  const [pads, setPads] = useState({ l: false, r: false, j: false, n: false, b: false, g: false });
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<IslesMusic | null>(null);
  const tipShown = useRef(true);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1800, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#FFB627", ms = 1700) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Bolting planks between the islands");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(ISLES_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new IslesMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useIsles.getState(); music.current?.title(WORLDS[worldIndexOf(s.stage)], s.stage); } }, [ready, screen]);

  const saveProgress = useCallback(() => { const g = gameRef.current; if (g && g.mode !== "attract") { const s = useIsles.getState(); s.setProgress(g.progress()); s.setCoins(g.coins); } }, []);
  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": setCleared(null); setDown(false); setIntro({ n: e.n, title: e.title, target: e.target, brief: e.brief, world: e.world, concept: e.concept, resume: e.resume, secs: e.secs }); if (e.next) say(`STAGE ${e.n} STARTED!`, e.title, "#FFB627", 2800, e.world); break;
      case "go": setIntro(null); if (!tipShown.current) { tipShown.current = true; setTip(touch ? "◀ ▶ steer · JUMP over gaps · hold JUMP or BRAKE in the air to flip · land straight!" : "A D steer · Space jump · W S flip in the air · Shift nitro · land straight!"); setTimeout(() => setTip(null), 6500); } break;
      case "section": {
        say(e.name.toUpperCase(), e.goal, KIND_COLOR[e.kind], 3000, `Section ${e.i + 1} of ${e.of} · ${KIND_LABEL[e.kind]}`);
        if (g) music.current?.section(g.plan, e.i);
        break;
      }
      case "sectionClear": if (e.i + 1 < e.of) toastIt(`✔ Gate cleared · +${e.bonus} coins`, "#9DFF3A", 1600); useIsles.getState().setCoins(g?.coins ?? useIsles.getState().coins); break;
      case "sectionFail": say("GOAL MISSED", `${e.why} Ride it again!`, "#FF4A4A", 2800, e.name); break;
      case "checkpoint": toastIt("🚩 Checkpoint", "#7CF5FF", 1100); break;
      case "clear": {
        setCleared({ n: e.n, title: e.title, coins: e.coins, stars: e.stars, tricks: e.tricks, boss: e.boss }); setBanner(null); setToast(null);
        const s = useIsles.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.stars, e.tricks, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        if (e.n % STAGES_PER_WORLD === 0) toastIt(`🌍 ${worldOf(stagePlan(e.n).world).name} conquered!`, "#FFD23F", 3000);
        track("isles_clear", { stage: e.n });
        break;
      }
      case "crash": setDown(true); say("WIPEOUT!", e.reason, "#FF4A4A", 1700); useIsles.getState().crashed(); break;
      case "respawn": setDown(false); break;
      case "trick": setTrick({ id: Math.random(), name: e.name, coins: e.coins, perfect: e.perfect }); break;
      case "bigair": toastIt(`🦅 Big air · ${e.secs}s`, "#7CF5FF", 1300); break;
      case "boss": say(e.name.toUpperCase(), e.title, "#FF3AD8", 3200, "BOSS"); break;
      case "bossHit": toastIt(e.left > 0 ? `💥 Direct hit! ${e.left} to go` : "💥 Direct hit!", "#FF8A3D", 1500); break;
      case "bossFlee": say("IT'S GETTING AWAY!", "Catch it after the gate", "#FF3AD8", 2400); break;
      case "bossDown": say("BOSS DOWN!", e.name, "#FFD23F", 2600); break;
      case "pickup": toastIt(e.what === "fuel" ? "⛽ Fuel +40%" : e.what === "nitro" ? "🔥 Nitro +50%" : e.what === "shield" ? "🛡 Shield — saves one crash" : "🧲 Magnet — 12 s", e.what === "fuel" ? "#FF8A3D" : e.what === "nitro" ? "#3AF0FF" : e.what === "shield" ? "#3AF0FF" : "#FFD23F", 1300); break;
      case "shieldSave": toastIt("🛡 The shield saved you!", "#3AF0FF", 1500); break;
      case "toast": toastIt(e.text, e.color, 1800); break;
      case "progress": useIsles.getState().setProgress({ stage: e.stage, section: e.section }); if (g) useIsles.getState().setCoins(g.coins); break;
      default: break;
    }
  }, [say, toastIt, touch]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);
  useEffect(() => { if (trick) { const id = setTimeout(() => setTrick(null), 1500); return () => clearTimeout(id); } }, [trick]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useIsles.getState();
    const g = new Game(host.current, {
      rider: s.rider, bike: s.bike, levels: s.levels, cine: s.cine, coins: s.coins, touch,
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
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useIsles.getState().setCoins(gg.coins); }, 4000);
    return () => { clearInterval(flush); ro.disconnect(); useIsles.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  // the band steps up a gear for nitro and the boss
  const fever = !!hud?.boss || !!hud?.nitroOn;
  useEffect(() => { music.current?.fever(fever); }, [fever]);
  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); saveProgress(); } else { g.start(); music.current?.resume(); }
  }, [paused, saveProgress]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 4400); return () => clearTimeout(id); } }, [cleared]);
  useEffect(() => { const h = () => saveProgress(); window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [saveProgress]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    if (touch) void goLandscape().catch(() => undefined);
    setSheet(""); setScreen("play");
    const s = useIsles.getState();
    const p = s.prog && s.prog.stage === s.stage ? s.prog : null;
    g.setCoins(s.coins); g.setLevels(s.levels);
    if (g.riderId !== s.rider) g.setRider(s.rider);
    if (g.bikeId !== s.bike) g.setBike(s.bike);
    g.setGas(s.autoGas); g.setBrake(false); g.setSteer(0); g.setPitch(0); g.setNitro(false);
    g.load(s.stage, "intro", p ? { section: p.section } : {});
    tipShown.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    saveProgress();
    setCleared(null); setIntro(null); setBanner(null); setDown(false); setTrick(null); setScreen("home");
    const s = useIsles.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract"); }
  }, [saveProgress]);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this stage", icon: "🔄", onSelect: () => { setCleared(null); useIsles.setState({ prog: null }); const g = gameRef.current; if (g) g.load(g.stage, "intro"); } },
      { id: "garage", label: "Garage & bikes", icon: "🔧", onSelect: () => { home(); setSheet("garage"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- keys (computers)
  useEffect(() => {
    if (screen !== "play") return;
    const keys = new Set<string>();
    const apply = () => {
      const g = gameRef.current; if (!g) return;
      const l = keys.has("a") || keys.has("arrowleft"), r = keys.has("d") || keys.has("arrowright");
      const up = keys.has("w") || keys.has("arrowup"), dn = keys.has("s") || keys.has("arrowdown");
      g.setSteer((r ? 1 : 0) - (l ? 1 : 0));
      g.setGas(useIsles.getState().autoGas || up);
      g.setBrake(dn);
      g.setPitch((dn ? 1 : 0) - (up ? 1 : 0));
      g.setNitro(keys.has("shift") || keys.has("n"));
    };
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), g = gameRef.current; if (!g) return;
      if (["w", "a", "s", "d", "n", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) { keys.add(k); apply(); if (k.startsWith("arrow")) e.preventDefault(); return; }
      if (e.repeat) return;
      if (k === " ") { e.preventDefault(); g.jump(); }
    };
    const ku = (e: KeyboardEvent) => { if (keys.delete(e.key.toLowerCase())) apply(); };
    const blur = () => { keys.clear(); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", blur); };
  }, [screen]);

  // ---------------------------------------------------------------- thumb pads (phones and tablets)
  const padsRef = useRef(pads);
  const setPad = (k: keyof typeof pads, on: boolean) => {
    const p = { ...padsRef.current, [k]: on }; padsRef.current = p; setPads(p);
    const g = gameRef.current; if (!g) return;
    g.setSteer((p.r ? 1 : 0) - (p.l ? 1 : 0));
    g.setBrake(p.b);
    g.setPitch((p.j ? 1 : 0) - (p.b ? 1 : 0));
    g.setNitro(p.n);
    g.setGas(useIsles.getState().autoGas || p.g);
  };
  // one handler for all the pads: each pointer remembers which pad it pressed (several thumbs at once)
  const padOf = useRef(new Map<number, keyof typeof pads>());
  const padDown = (e: React.PointerEvent) => {
    const el = (e.target as HTMLElement).closest("[data-pad]") as HTMLElement | null; if (!el) return;
    stop(e); el.setPointerCapture?.(e.pointerId);
    const k = el.dataset.pad as keyof typeof pads;
    padOf.current.set(e.pointerId, k); setPad(k, true);
    if (k === "j") gameRef.current?.jump();
  };
  const padUp = (e: React.PointerEvent) => {
    const k = padOf.current.get(e.pointerId); if (!k) return;
    padOf.current.delete(e.pointerId); setPad(k, false);
  };

  // ---------------------------------------------------------------- riders, bikes, upgrades
  const pickRider = useCallback((r: Rider) => {
    const s = useIsles.getState();
    if (s.riders.includes(r.id)) { s.pickRider(r.id); gameRef.current?.setRider(r.id); sfx("equip"); }
    else if (s.coins >= r.price && s.buyRider(r.id)) { gameRef.current?.setRider(r.id); gameRef.current?.setCoins(useIsles.getState().coins); sfx("buy"); toastIt(`${r.name} joins the crew!`, "#9DFF3A"); }
    else toastIt(`${r.name} joins at stage ${r.unlockAt} — or sign now for ${r.price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const pickBike = useCallback((b: Bike) => {
    const s = useIsles.getState();
    if (s.bikes.includes(b.id)) { s.pickBike(b.id); gameRef.current?.setBike(b.id); sfx("equip"); }
    else if (s.coins >= b.price && s.buyBike(b.id)) { gameRef.current?.setBike(b.id); gameRef.current?.setCoins(useIsles.getState().coins); sfx("buy"); toastIt(`${b.name} is in the garage!`, "#9DFF3A"); }
    else toastIt(`${b.name} unlocks at stage ${b.unlockAt} — or buy it for ${b.price.toLocaleString()} coins`, "#FFD23F", 2400);
  }, [toastIt]);
  const upgrade = useCallback((u: (typeof UPGRADES)[number]) => {
    const s = useIsles.getState();
    if (s.upgrade(u.id)) { sfx("upgrade"); gameRef.current?.setCoins(useIsles.getState().coins); gameRef.current?.setLevels(useIsles.getState().levels); }
    else toastIt(s.levels[u.id] >= u.max ? "Maxed out!" : "Not enough coins yet", "#FFD23F");
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const w = worldOf(plan.world);
  const acc = hud?.accent ?? w.accent;
  const resume = save.prog && save.prog.stage === save.stage ? save.prog : null;
  const me = riderOf(save.rider), myBike = bikeOf(save.bike);
  const open = (s: Sheet) => { sfx("open"); setSheet(s); };
  const air = !!hud?.air;
  const statBars = (b: Bike) => [["SPEED", (b.speed - 22) / 10], ["ACCEL", (b.accel - 8) / 5], ["GRIP", (b.grip - 0.8) / 0.6], ["JUMP", (b.jump - 0.8) / 0.55], ["FUEL", (b.fuel - 0.8) / 0.9]] as [string, number][];

  return (
    <div ref={root} className={`ti-root ${pixel.variable}`} style={{ ["--acc" as string]: acc }} data-slug={slug}>
      <style>{TI_CSS}</style>
      <div ref={host} className="ti-host" />
      <div className="ti-vig" />

      {screen === "home" && (
        <div className="ti-ui">
          <div className="ti-shade" />
          <div className="ti-home">
            <div className="ti-logo mt-[clamp(34px,7vh,56px)]" aria-label="Throttle Isles">
              <span style={{ ["--c" as string]: "#FFE07A", ["--d" as string]: "#A8520A", ["--g" as string]: "rgba(255,182,39,.45)", fontSize: "clamp(26px,min(9vw,7.4vh),64px)" }}>THROTTLE</span>
              <span style={{ ["--c" as string]: "#BFF4FF", ["--d" as string]: "#1E5A8A", ["--g" as string]: "rgba(58,200,255,.45)", animationDelay: ".12s", fontSize: "clamp(22px,min(7.6vw,6.2vh),54px)" }}>ISLES</span>
            </div>
            <p className="ti-tag mt-4">Stunt bikes over the sky islands · 1,000 stages · then forever</p>
            <div className="flex-1" />
            <div className="ti-bottom flex w-full flex-col items-center gap-2.5">
              <div className="a-p flex w-[min(560px,100%)] items-center justify-between gap-2">
                <span className="ti-pill"><Coin />{save.coins.toLocaleString()}</span>
                <span className="ti-pill">🏁 Stage {save.stage > DESIGNED_STAGES ? `${save.stage}` : `${save.stage} / ${DESIGNED_STAGES}`}</span>
              </div>
              <div className="a-c ti-card ti-panel ti-edge">
                <p className="truncate text-[10.5px] font-black tracking-[.16em] uppercase opacity-75">{plan.remix ? `Endless remix · ${w.name}` : `World ${worldIndexOf(save.stage) + 1} · ${w.name}`} · {CONCEPT_LABEL[plan.concept]}</p>
                <p className="ti-px truncate text-lg font-bold sm:text-xl">{plan.title}</p>
                <p className="truncate text-[13px] font-bold opacity-90">🎯 {plan.target}</p>
                <div className="mt-2">
                  <div className="mb-1 flex justify-between gap-2 text-[11px] font-bold opacity-80"><span className="truncate">{resume ? `In progress · section ${resume.section + 1} of ${plan.sections.length}` : `Stage ${plan.local} of ${STAGES_PER_WORLD} in this world · ${plan.sections.length} sections`}</span><span className="shrink-0 truncate">{plan.sections.slice(0, 10).map((p) => KIND_ICON[p.kind]).join("")}{plan.sections.length > 10 ? "…" : ""}</span></div>
                  <div className="ti-bar"><i style={{ width: `${(resume ? resume.section / plan.sections.length : (plan.local - 1) / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <div className="a-h ti-riders" role="listbox" aria-label="Pick your rider">
                {RIDERS.map((r) => {
                  const owned = save.riders.includes(r.id), on = save.rider === r.id;
                  return (
                    <button type="button" key={r.id} className={`ti-hero ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickRider(r)} aria-selected={on} role="option">
                      <Face look={r.look} size={44} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{r.name}</p>
                      <small>{owned ? r.title : `Stage ${r.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="a-i -mt-1 text-center text-[11.5px] font-bold opacity-85">{me.name} · {me.perk.text} · riding the {myBike.name}</p>
              <button type="button" className="a-b ti-btn ti-play" onClick={play} disabled={!gameReady}><Play className="size-7" fill="currentColor" />{resume ? "CONTINUE" : "RIDE"}</button>
              <nav className="a-n ti-nav" aria-label="Game menu">
                <button type="button" className="ti-tab" onClick={() => open("riders")}><Users />Riders</button>
                <button type="button" className="ti-tab" onClick={() => open("bikes")}><BikeIcon />Bikes</button>
                <button type="button" className="ti-tab" onClick={() => open("garage")}><Wrench />Garage</button>
                <button type="button" className="ti-tab" onClick={() => open("map")}><MapIcon />Map</button>
                <button type="button" className="ti-tab" onClick={() => open("settings")}><Settings />Settings</button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="ti-hud">
          {(intro || cleared) && <><div className="ti-letter" style={{ top: 0 }} /><div className="ti-letter" style={{ bottom: 0 }} /></>}
          {!intro && !cleared && (
            <>
              <div className="tl">
                <div className="ti-panel ti-gauge">
                  <div className="ti-speed"><b>{hud.speed}</b><small>KM/H</small>{hud.shield && <span className="ti-chip" style={{ color: "#3AF0FF" }}>🛡</span>}{hud.magnet > 0 && <span className="ti-chip" style={{ color: "#FFD23F" }}>🧲 {Math.ceil(hud.magnet)}</span>}</div>
                  <div className="ti-mlabel"><span>⛽ Fuel</span><span>{Math.round(hud.fuel * 100)}%</span></div>
                  <div className={`ti-meter fuel ${hud.lowFuel ? "low" : ""}`}><i style={{ width: `${hud.fuel * 100}%` }} /><s /></div>
                  <div className="ti-mlabel"><span>🔥 Nitro {touch ? "" : "· Shift"}</span><span>{Math.round(hud.nitro * 100)}%</span></div>
                  <div className={`ti-meter nitro ${hud.nitroOn ? "on" : ""}`}><i style={{ width: `${hud.nitro * 100}%` }} /><s /></div>
                  {touch && <div className="mt-0.5 flex items-center gap-1 text-[11px] font-black"><Coin size={12} />{hud.coins.toLocaleString()}</div>}
                </div>
              </div>
              <div className="tc">
                <div className="ti-panel ti-phasecard ti-edge" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}>
                  <div className="flex items-center justify-between gap-2"><span className="k">{KIND_ICON[hud.kind]} Section {hud.sec + 1}/{hud.secs} · {KIND_LABEL[hud.kind]}</span><span className="k" style={{ color: KIND_COLOR[hud.kind], opacity: 1 }}>{hud.count}</span></div>
                  <div className="n">{hud.secName}</div>
                  <div className="g">{hud.goal}</div>
                  <div className="ti-bar mt-1.5" style={{ ["--acc" as string]: KIND_COLOR[hud.kind] }}><i style={{ width: `${hud.prog * 100}%` }} /></div>
                  <div className="ti-course" aria-label="Stage progress">
                    <i style={{ width: `${hud.along * 100}%` }} />
                    {hud.marks.slice(1).map((m, i) => <u key={i} style={{ left: `${m * 100}%` }} />)}
                    <b style={{ left: `${hud.along * 100}%` }} />
                  </div>
                </div>
                {hud.boss && <div className="ti-panel ti-bossbar"><div className="mb-1 flex justify-between text-[11px] font-black uppercase tracking-wider"><span>👑 {hud.boss.name}</span><span>Round {hud.boss.round}/{hud.boss.rounds}</span></div><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
                {hud.behind >= 0 && <div className={`ti-warn ${hud.behind < 30 ? "hot" : ""}`}>💥 The bridge is falling — {hud.behind} m behind you!</div>}
              </div>
              <div className="tr" style={touch ? { display: "none" } : undefined}>
                <span className="ti-pill"><Coin />{hud.coins.toLocaleString()}</span>
                <span className="ti-chip ti-px" style={{ fontSize: 10 }}>Stage {hud.stage}</span>
              </div>
            </>
          )}

          {!touch && !intro && !cleared && hud.mode === "play" && (
            <div className="ti-keys"><b>A</b><b>D</b> steer <b>Space</b> jump <b>W</b><b>S</b> flip in the air · brake <b>⇧</b> nitro · <b>Esc</b> pause</div>
          )}

          {touch && !intro && !cleared && hud.mode === "play" && !down && (
            <div className="ti-touch" onPointerDown={padDown} onPointerUp={padUp} onPointerCancel={padUp} onLostPointerCapture={padUp}>
              <div className={`ti-pad ${pads.l ? "on" : ""}`} style={{ left: "max(16px,env(safe-area-inset-left))", bottom: "max(22px,env(safe-area-inset-bottom))", width: 84, height: 96 }} data-pad="l"><span className="ic">◀</span>{air ? "SPIN" : "LEFT"}</div>
              <div className={`ti-pad ${pads.r ? "on" : ""}`} style={{ left: "calc(max(16px,env(safe-area-inset-left)) + 94px)", bottom: "max(22px,env(safe-area-inset-bottom))", width: 84, height: 96 }} data-pad="r"><span className="ic">▶</span>{air ? "SPIN" : "RIGHT"}</div>
              <div className={`ti-pad round jump ${pads.j ? "on" : ""}`} style={{ right: "max(20px,env(safe-area-inset-right))", bottom: "max(24px,env(safe-area-inset-bottom))", width: 96, height: 96 }} data-pad="j"><span className="ic">{air ? "↺" : "⤒"}</span>{air ? "BACKFLIP" : "JUMP"}</div>
              <div className={`ti-pad round nitro ${pads.n ? "on" : ""}`} style={{ right: "max(128px,calc(env(safe-area-inset-right) + 108px))", bottom: "max(30px,env(safe-area-inset-bottom))", width: 70, height: 70, ["--p" as string]: hud.nitro }} data-pad="n"><i className="ring" /><span className="ic" style={{ fontSize: 20 }}>🔥</span>NITRO</div>
              <div className={`ti-pad round ${pads.b ? "on" : ""}`} style={{ right: "max(34px,env(safe-area-inset-right))", bottom: 134, width: 66, height: 66 }} data-pad="b"><span className="ic" style={{ fontSize: 20 }}>{air ? "↻" : "⏸"}</span>{air ? "FRONTFLIP" : "BRAKE"}</div>
              {!save.autoGas && <div className={`ti-pad round ${pads.g ? "on" : ""}`} style={{ right: "max(118px,calc(env(safe-area-inset-right) + 100px))", bottom: 118, width: 62, height: 62 }} data-pad="g"><span className="ic" style={{ fontSize: 18 }}>⏵</span>GAS</div>}
            </div>
          )}

          {trick && (
            <div key={trick.id} className="ti-trick" style={{ ["--tc" as string]: trick.perfect ? "#FFD23F" : "#3AF0FF" }}>
              {trick.perfect && <span className="p">PERFECT!</span>}
              <span className="n">{trick.name.toUpperCase()}</span>
              <span className="c">+{trick.coins} coins</span>
            </div>
          )}
          {intro && (
            <>
              <div className="ti-intro ti-panel ti-edge">
                <p className="text-[10.5px] font-black tracking-[.2em] uppercase opacity-75">{intro.resume ? "Resuming · " : ""}Stage {intro.n} · {intro.world} · {CONCEPT_LABEL[intro.concept as keyof typeof CONCEPT_LABEL]} · {intro.secs} sections</p>
                <p className="op">{intro.title}</p>
                <p className="mt-1 text-[13px] font-bold opacity-90">{intro.brief}</p>
                <p className="mt-1.5 text-[13px] font-black" style={{ color: "#FFD86A" }}>🎯 {intro.target}</p>
              </div>
              <button type="button" className="ti-btn g absolute right-4 px-3 py-2 text-xs" style={{ bottom: "max(10vh,64px)", pointerEvents: "auto" }} onClick={() => gameRef.current?.skipIntro()}>Skip <ChevronRight className="size-4" /></button>
            </>
          )}
          {cleared && (
            <div className="ti-clear ti-panel ti-edge">
              <p className="text-[11px] font-black tracking-[.24em] uppercase opacity-75">Stage {cleared.n} cleared</p>
              <p className="ti-px text-3xl font-bold" style={{ color: "#FFB627" }}>STAGE CLEAR!</p>
              <p className="mt-1 truncate font-bold opacity-90">{cleared.title}</p>
              <div className="mt-3 flex justify-center gap-5 text-sm font-black">
                <span><Coin /> {cleared.coins.toLocaleString()}</span><span>⭐ {cleared.stars}</span><span>🤸 {cleared.tricks}</span>{cleared.boss && <span>👑 Boss</span>}
              </div>
              <p className="mt-3 text-[12px] font-bold opacity-80">Stage {cleared.n + 1} is rolling in…</p>
            </div>
          )}
          {banner && (
            <div key={banner.id} className="ti-banner" style={{ ["--bc" as string]: banner.color ?? "#FFB627" }}>
              {banner.kick && <span className="kick">{banner.kick}</span>}
              <span className="big">{banner.big}</span>
              {banner.sub && <span className="sub">{banner.sub}</span>}
            </div>
          )}
          {toast && <div key={toast.id} className="ti-toast" style={{ ["--tc" as string]: toast.color }}>{toast.text}</div>}
          {tip && <div className="ti-tip">{tip}</div>}
        </div>
      )}

      {sheet && (
        <div className="ti-sheetwrap" onClick={() => setSheet("")}>
          <div className="ti-sheet ti-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="ti-grab" />
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2>{sheet === "riders" ? "Riders" : sheet === "bikes" ? "Bikes" : sheet === "garage" ? "Garage" : sheet === "map" ? "World Map" : "Settings"}</h2>
              <div className="flex items-center gap-2"><span className="ti-pill"><Coin />{save.coins.toLocaleString()}</span><button type="button" className="ti-btn g p-2" onClick={() => setSheet("")} aria-label="Close"><X className="size-5" /></button></div>
            </div>
            <div className="ti-scroll flex flex-col gap-2 pb-2">
              {sheet === "riders" && RIDERS.map((r) => {
                const owned = save.riders.includes(r.id), on = save.rider === r.id;
                return (
                  <div key={r.id} className="ti-row" style={on ? { borderColor: "#FFB627" } : undefined}>
                    <div className="ti-panel shrink-0 p-1" style={{ borderRadius: 12 }}><Face look={r.look} size={46} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{r.name} <span className="text-xs opacity-70">· {r.title}</span></p>
                      <p className="text-[12px] opacity-80">{r.blurb}</p>
                      <p className="text-[12px] font-bold" style={{ color: "#FFE3A0" }}>{r.perk.text} · rides the {bikeOf(r.bike).name}</p>
                    </div>
                    {owned ? <button type="button" className={`ti-btn ${on ? "" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => pickRider(r)}>{on ? <><Check className="size-4" />Riding</> : "Ride"}</button>
                      : <button type="button" className="ti-btn v shrink-0 px-3 py-2 text-xs" onClick={() => pickRider(r)}><Coin />{r.price.toLocaleString()}</button>}
                  </div>
                );
              })}
              {sheet === "bikes" && BIKES.map((b) => {
                const owned = save.bikes.includes(b.id), on = save.bike === b.id;
                return (
                  <div key={b.id} className="ti-row" style={on ? { borderColor: "#FFB627" } : undefined}>
                    <div className="ti-panel shrink-0 p-1.5" style={{ borderRadius: 12 }}><BikeArt bike={b} w={60} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{b.name}</p>
                      <p className="text-[12px] opacity-80">{b.desc}</p>
                      <div className="ti-statbar mt-1">{statBars(b).map(([k, v]) => <Fragment key={k}><b>{k}</b><span><i style={{ width: `${Math.max(8, Math.min(100, v * 100))}%` }} /></span></Fragment>)}</div>
                    </div>
                    {owned ? <button type="button" className={`ti-btn ${on ? "" : "g"} shrink-0 px-3 py-2 text-xs`} onClick={() => pickBike(b)}>{on ? <><Check className="size-4" />Riding</> : "Ride"}</button>
                      : <button type="button" className="ti-btn v shrink-0 px-3 py-2 text-xs" onClick={() => pickBike(b)}>{save.stage >= b.unlockAt ? "Claim" : <><Coin />{b.price.toLocaleString()}</>}</button>}
                  </div>
                );
              })}
              {sheet === "garage" && UPGRADES.map((u) => {
                const lv = save.levels[u.id], max = lv >= u.max, cost = upgradeCost(u.id, lv);
                return (
                  <div key={u.id} className="ti-row">
                    <span className="text-2xl">{u.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{u.name} <span className="text-xs opacity-70">Lv {lv}/{u.max}</span></p>
                      <p className="text-[12px] opacity-80">{u.per} per level · every bike</p>
                      <div className="ti-bar mt-1"><i style={{ width: `${(lv / u.max) * 100}%` }} /></div>
                    </div>
                    <button type="button" className="ti-btn shrink-0 px-3 py-2 text-xs" disabled={max || save.coins < cost} onClick={() => upgrade(u)}>{max ? "MAX" : <><Coin />{cost.toLocaleString()}</>}</button>
                  </div>
                );
              })}
              {sheet === "map" && WORLDS.map((wd, i) => {
                const first = i * STAGES_PER_WORLD + 1, last = first + STAGES_PER_WORLD - 1, here = save.stage >= first && save.stage <= last, done = save.stage > last, lockd = save.stage < first;
                return (
                  <div key={wd.id} className="ti-row" style={here ? { borderColor: wd.accent } : undefined}>
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg font-black ti-px" style={{ background: `linear-gradient(160deg,${wd.sky.mid},${wd.sky.top})`, color: "#fff" }}>{i + 1}</div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black">{wd.name} {here && <span className="ti-chip ml-1" style={{ color: wd.accent }}>You are here</span>}</p>
                      <p className="text-[12px] opacity-80">{wd.blurb}</p>
                      <p className="text-[11px] font-bold opacity-70">Stages {first}–{last} · Boss: {wd.boss.name}</p>
                    </div>
                    <span className="shrink-0 text-lg">{done ? "✅" : lockd ? "🔒" : "🏍️"}</span>
                  </div>
                );
              })}
              {sheet === "map" && <p className="text-[12px] font-bold opacity-80">After stage 1,000 the remix stages never end: every one mixes a world’s road with another world’s islands and sky, a time of day and a twist or two.</p>}
              {sheet === "settings" && (
                <>
                  <label className="ti-row justify-between"><span className="font-black">Auto-throttle <span className="block text-[12px] font-bold opacity-70">The bike keeps the gas on by itself (brake to slow down)</span></span><input type="checkbox" className="size-5 accent-amber-400" checked={save.autoGas} onChange={(e) => { useIsles.getState().setAutoGas(e.target.checked); gameRef.current?.setGas(e.target.checked); }} /></label>
                  <label className="ti-row justify-between"><span className="font-black">Cinematic cameras <span className="block text-[12px] font-bold opacity-70">Stage fly-ins, slow-motion big air, the boss’s entrance</span></span><input type="checkbox" className="size-5 accent-amber-400" checked={save.cine} onChange={(e) => { useIsles.getState().setCine(e.target.checked); gameRef.current?.setCine(e.target.checked); }} /></label>
                  <div className="ti-row flex-col !items-start text-[12.5px] font-bold leading-relaxed">
                    <p className="font-black">How to play</p>
                    <p>Every stage is one long ride across the sky islands in fourteen to eighteen sections, each ending at a gate with a job: just make it, grab the stars, land tricks, collect coins, outrun the bridge falling apart behind you, stretch your fuel — and on every tenth stage, blast the boss by riding over the cannon pads. Miss the job and you ride that section again. Fall or crash and you’re back at the last flag.</p>
                    <p><b>In the air:</b> flip with W / S (or hold JUMP / BRAKE on a phone) and spin with A / D. Land with the wheels down — straight — or you wipe out. Tricks pay coins and fill your nitro.</p>
                    <p><b>Phone:</b> ◀ ▶ steer, JUMP, NITRO, BRAKE. <b>Computer:</b> A D steer · Space jump · W S flip / brake · Shift nitro · Esc pause.</p>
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
