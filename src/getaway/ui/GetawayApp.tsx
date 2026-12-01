"use client";
// Getaway Gunner: the screens around the 3D chase — the home screen over a slow orbit of the crew's truck with the
// gang closing in (the run card, the crew picker, PLAY / CONTINUE, the Garage, the world map and help), the HUD (the
// run and its section, the truck's health, the convoy's, the section's job with its progress, coins, a boss's or a
// lieutenant's bar, the combo), aiming with the mouse anywhere on the screen or by dragging on a phone, the thumb pad
// (FIRE, GRENADE, the crew member's ability, RELOAD, SWAP), and the cinematic cards: "Stage 12 started!", each
// section's name and job, "CHECKPOINT!", "RUN COMPLETE!" and "WRECKED!" — none of them stop the game: the next
// section and the next run start by themselves.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Silkscreen } from "next/font/google";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, Crosshair, Wrench, Skull, Repeat, Target, Truck, Users, Shield, ChevronsRight } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, SECTION_LABEL, CONCEPT_LABEL, MOD_LABEL, type SectionKind } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS } from "../worlds";
import { ABILITIES, ARMORY, BOMBS, BOMB_IDS, CREW, GUNS, POWER_IDS, RIDES, UPGRADES, crewOf, rideOf, upgradeCost, type ArmoryGun, type Crew, type Levels, type Ride } from "../gear";
import { useGg, useGgHydrated } from "../save";
import { FIRST_SOUNDS, GG_SOUNDS, sfx } from "../sound";
import { GgMusic } from "../music";
import { mix, shade } from "../util";
import { GG_CSS } from "./styles";

const pixel = Silkscreen({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-pixel", display: "swap" });

type Sheet = "" | "garage" | "worlds" | "help";
interface Msg { id: number; big: string; sub?: string; color?: string; kicker?: string }
const SEC_ICON: Record<SectionKind, string> = { wreck: "💥", escort: "🛡️", hunt: "🎯", air: "🛩️", loot: "📦", rescue: "🔓", hold: "🛣️", boss: "💀" };
const SEC_COLOR: Record<SectionKind, string> = { wreck: "#FF6B5A", escort: "#3EE08F", hunt: "#FFD23F", air: "#B6A8FF", loot: "#FFB627", rescue: "#5AB8FF", hold: "#7CF5FF", boss: "#FF5CE1" };

function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C86A17" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFB627" />
      <path d="M3 2h2v1h-2zM2 3h1v2h-1zM3 5h2v1h-2z" fill="#FFF0B0" />
    </svg>
  );
}

export default function GetawayApp({ slug }: { slug: string; title: string }) {
  const ready = useGgHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useGg();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ n: number; next: boolean; resume: boolean } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; title: string; kills: number; coins: number; freed: number; boss: boolean } | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysOn, setKeysOn] = useState(true);
  const [gameReady, setGameReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const tipShown = useRef(true);
  const keysTimer = useRef(0);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1500, kicker?: string) => {
    const id = Math.random();
    setMsg({ id, big, sub, color, kicker });
    setTimeout(() => setMsg((m) => (m?.id === id ? null : m)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#3EE08F", ms = 1600) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Fuelling the getaway truck");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(GG_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  const music = useRef<GgMusic | null>(null);
  useEffect(() => { const m = new GgMusic(); music.current = m; m.title(); return () => { m.dispose(); music.current = null; }; }, []);

  const saveProgress = useCallback(() => { const g = gameRef.current; if (g && g.mode !== "attract") useGg.getState().setProgress(g.progress()); }, []);
  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": setCleared(null); setIntro({ n: e.n, next: e.next, resume: e.resume }); if (g) music.current?.section(g.plan, g.sec); break;
      case "go": {
        setIntro(null);
        if (!keysTimer.current) keysTimer.current = window.setTimeout(() => setKeysOn(false), 30000);
        if (!tipShown.current) { tipShown.current = true; setTimeout(() => toastIt(touch ? "Drag anywhere to aim — your gun fires by itself. SWAP changes guns, BOMB throws" : "Aim with the mouse · click to fire · 1–4 guns · G bomb · B next bomb · E ability", "#FFD23F", 4200), 2600); }
        break;
      }
      case "section": {
        say(e.name.toUpperCase(), e.goal, SEC_COLOR[e.kind], 2600, `Section ${e.i + 1} / ${e.of}`);
        if (g) music.current?.section(g.plan, e.i);
        saveProgress();
        break;
      }
      case "checkpoint": say("CHECKPOINT!", `${e.name} cleared · section ${e.i + 2} of ${e.of} next`, "#3EE08F", 2400); useGg.getState().setCoins(g?.coins ?? useGg.getState().coins); break;
      case "clear": {
        setCleared({ n: e.n, title: e.title, kills: e.kills, coins: e.coins, freed: e.freed, boss: e.boss });
        const s = useGg.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.kills, e.freed, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        if (e.n % STAGES_PER_WORLD === 0) sfx("worldClear", { delay: 0.6 });
        track("getaway_clear", { stage: e.n });
        break;
      }
      case "wrecked": say("WRECKED!", `${e.reason} Back to the checkpoint…`, "#FF5A3A", 3000); break;
      case "boss": say(e.name.toUpperCase(), "BOSS — shoot its weak points!", "#FF5CE1", 2600, "Showdown"); break;
      case "bossDown": say("BOSS DOWN!", e.name, "#FFD23F", 2400); break;
      case "elite": toastIt(`🎯 Lieutenant ${e.name} is on your tail!`, "#FFD23F", 2200); break;
      case "eliteDown": toastIt(`🎯 ${e.name} taken down!`, "#3EE08F", 1800); break;
      case "freed": toastIt(`🔓 Hostage freed! ${e.n}/${e.of}`, "#5AB8FF", 1500); break;
      case "loot": toastIt(`📦 Loot crate ${e.n}/${e.of}`, "#FFB627", 1300); break;
      case "power": say("POWER WEAPON!", e.name, "#B98AFF", 1500); break;
      case "repair": toastIt("🔧 Repaired!", "#3EE08F", 1300); break;
      case "ability": toastIt(`${crewOf(useGg.getState().crew).name}: ${e.name}!`, "#7CF5FF", 1200); break;
      case "warn": toastIt(`⚠ ${e.text}`, "#FF8A3D", 2000); break;
      case "convoyLow": toastIt("⚠ The convoy is badly hurt!", "#FF5A3A", 1800); break;
      case "hint": toastIt(e.text, "#FFD23F", 2000); break;
      case "bombs": toastIt(e.text, "#FF8A3D", 1500); break;
      case "drop": toastIt("🪂 Supply drop! Shoot it open for guns, bombs and hearts", "#FFD23F", 2000); break;
      case "newBomb": say("NEW BOMB!", `${e.icon} ${e.name} — unlimited`, "#FF8A3D", 1600); break;
      case "heart": if (e.hp > 0) toastIt(`❤ +${e.hp} health`, "#FF5A7A", 1100); break;
      default: break;
    }
  }, [say, toastIt, touch, saveProgress]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useGg.getState();
    const g = new Game(host.current, {
      crew: s.crew, ride: s.ride, levels: s.levels, autoFire: s.autoFire || touch, sens: s.sens, killCam: s.killCam, coins: s.coins, slots: s.slots,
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
    // coins are kept as you earn them
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useGg.getState().setCoins(gg.coins); }, 4000);
    return () => { clearInterval(flush); ro.disconnect(); useGg.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touch]);

  // a boss or a lieutenant turns the band up
  const fever = !!hud?.boss || !!hud?.elite || (hud?.combo ?? 0) >= 5;
  useEffect(() => { music.current?.fever(fever); }, [fever]);
  useEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); saveProgress(); } else { g.start(); music.current?.resume(); }
  }, [paused, saveProgress]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 5000); return () => clearTimeout(id); } }, [cleared]);
  // leaving the page keeps your place
  useEffect(() => { const h = () => saveProgress(); window.addEventListener("pagehide", h); return () => window.removeEventListener("pagehide", h); }, [saveProgress]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    sfx("tap");
    setSheet(""); setScreen("play");
    const s = useGg.getState();
    const p = s.prog && s.prog.stage === s.stage ? s.prog : null;
    g.setCoins(s.coins);
    g.setSlots(s.slots);
    g.load(s.stage, "intro", p ? { section: p.section, belt: p.belt, power: p.power } : {});
    tipShown.current = s.seenHelp;
    s.sawHelp();
  }, []);
  const home = useCallback(() => {
    const g = gameRef.current;
    saveProgress();
    setCleared(null); setIntro(null); setScreen("home");
    const s = useGg.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract"); }
    music.current?.title();
  }, [saveProgress]);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this run", icon: "🔄", onSelect: () => { setCleared(null); useGg.setState({ prog: null }); const g = gameRef.current; if (g) g.load(g.stage, "intro"); } },
      { id: "garage", label: "Garage", icon: "🔧", onSelect: () => { home(); setSheet("garage"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- aiming and keys
  const sheetRef = useRef<Sheet>("");
  useEffect(() => { sheetRef.current = sheet; }, [sheet]);
  useEffect(() => {
    if (screen !== "play" || touch) return;
    const el = root.current;
    if (!el) return;
    const ndc = (e: PointerEvent) => { const r = el.getBoundingClientRect(); gameRef.current?.setAimNdc(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)); };
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") ndc(e); };
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse" || sheetRef.current || (e.target as HTMLElement).closest(".gg-noaim")) return; ndc(e); if (e.button === 0) gameRef.current?.setFire(true); if (e.button === 2) gameRef.current?.throwGrenade(); };
    const up = (e: PointerEvent) => { if (e.button === 0) gameRef.current?.setFire(false); };
    const ctx = (e: Event) => e.preventDefault();
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const g = gameRef.current; if (!g) return;
      const k = e.key.toLowerCase();
      if (k === "q") g.swap(); else if (k >= "1" && k <= "4") g.selectSlot(Number(k) - 1);
      else if (k === "g") g.throwGrenade(); else if (k === "b" || k === "tab") { e.preventDefault(); g.nextBomb(); } else if (k === "e" || k === " ") { e.preventDefault(); g.ability(); }
    };
    let wheelT = 0;
    const wheel = (e: WheelEvent) => { const g = gameRef.current; if (!g || sheetRef.current || performance.now() - wheelT < 140) return; wheelT = performance.now(); const n = g.power ? 4 : 3; g.selectSlot((g.slot + (e.deltaY > 0 ? 1 : n - 1)) % n); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); window.addEventListener("pointerup", up); el.addEventListener("contextmenu", ctx); window.addEventListener("keydown", key); el.addEventListener("wheel", wheel, { passive: true });
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); window.removeEventListener("pointerup", up); el.removeEventListener("contextmenu", ctx); window.removeEventListener("keydown", key); el.removeEventListener("wheel", wheel); gameRef.current?.setFire(false); };
  }, [screen, touch]);
  const pickCrew = useCallback((c: Crew) => {
    const s = useGg.getState();
    if (s.crews.includes(c.id)) { s.pickCrew(c.id); gameRef.current?.setCrew(c.id); sfx("tap"); }
    else if (s.coins >= c.price && s.buyCrew(c.id)) { gameRef.current?.setCrew(c.id); gameRef.current?.setCoins(useGg.getState().coins); sfx("buy"); }
    else toastIt(`${c.name} joins at stage ${c.unlockAt} — or hire now for ${c.price.toLocaleString()} coins`, "#FFD23F", 2200);
  }, [toastIt]);
  const pickRide = useCallback((r: Ride) => {
    const s = useGg.getState();
    if (s.rides.includes(r.id)) { s.pickRide(r.id); gameRef.current?.setRide(r.id); sfx("tap"); }
    else if (s.coins >= r.price && s.buyRide(r.id)) { gameRef.current?.setRide(r.id); gameRef.current?.setCoins(useGg.getState().coins); sfx("buy"); }
    else toastIt(`${r.name} unlocks at stage ${r.unlockAt} — or buy now for ${r.price.toLocaleString()} coins`, "#FFD23F", 2200);
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const wi = Math.min(WORLDS.length - 1, Math.floor((Math.min(save.stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
  const acc = hud?.accent ?? WORLDS[wi].gang.a;
  const resumeSec = save.prog && save.prog.stage === save.stage ? save.prog.section : 0;
  const me = crewOf(save.crew);
  const introPlan = intro ? stagePlan(intro.n) : null;
  const hpK = hud ? hud.hp / hud.maxHp : 1;

  return (
    <div ref={root} className={`gg-root ${pixel.variable}`} style={{ ["--acc" as string]: acc }} data-slug={slug}>
      <style>{GG_CSS}</style>
      <div ref={host} className="gg-host" />

      {screen === "home" && (
        <div className="gg-ui">
          <div className="gg-home">
            <div className="flex flex-col items-center gap-3">
              <div className="gg-logo" aria-label="Getaway Gunner">
                <span style={{ ["--c" as string]: "#FFB627", ["--d" as string]: "#8A1E10", fontSize: "clamp(34px,min(12vw,9vh),90px)" }}>GETAWAY</span>
                <span style={{ ["--c" as string]: "#4AF0FF", ["--d" as string]: "#3A1E8A", animationDelay: ".12s", fontSize: "clamp(38px,min(13.5vw,10.5vh),100px)" }}>GUNNER</span>
              </div>
              <p className="gg-tag">Ride shotgun · Blast the gang · Hold the road</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <div className="gg-runcard gg-panel gg-stripe">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-extrabold tracking-[.16em] uppercase opacity-70">{plan.remix ? "Endless remix" : `World ${wi + 1} of ${WORLDS.length} · ${WORLDS[wi].name}`}</p>
                    <p className="gg-px truncate text-lg font-bold sm:text-xl">{plan.title}</p>
                    <p className="truncate text-sm font-bold opacity-90">{plan.target}</p>
                  </div>
                  <span className="gg-pill gg-panel shrink-0"><CoinIcon />{save.coins.toLocaleString()}</span>
                </div>
                <div className="mt-2.5">
                  <div className="mb-1 flex justify-between gap-2 text-xs font-bold opacity-80"><span className="truncate">{resumeSec ? `Run in progress · section ${resumeSec + 1} of ${plan.sections.length}` : plan.remix ? `Remix · ${CONCEPT_LABEL[plan.concept]}` : `Stage ${plan.local} of ${STAGES_PER_WORLD} · ${CONCEPT_LABEL[plan.concept]}`}</span><span className="shrink-0">{save.stage} / {DESIGNED_STAGES}{save.stage > DESIGNED_STAGES ? "+" : ""}</span></div>
                  <div className="gg-bar"><i style={{ width: `${(resumeSec ? resumeSec / plan.sections.length : plan.local / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <div className="gg-crew" role="listbox" aria-label="Pick your gunner">
                {CREW.map((c) => {
                  const owned = save.crews.includes(c.id), on = save.crew === c.id;
                  return (
                    <button type="button" key={c.id} className={`gg-mate ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickCrew(c)} aria-selected={on} role="option">
                      <CrewPreview crew={c} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{c.name}</p>
                      <small>{owned ? GUNS[c.gun].name : `Stage ${c.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="-mt-1 text-center text-xs font-bold opacity-85">{me.name} · {GUNS[me.gun].name} · {ABILITIES[me.ability].name} · {me.knack} · <Truck className="inline size-3.5" /> {rideOf(save.ride).name}</p>
              <button type="button" className="gg-btn gg-cta gg-shine w-[min(440px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="gg-px font-bold">{resumeSec ? "CONTINUE" : save.stage === 1 ? "PLAY" : `STAGE ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(440px,100%)] grid-cols-3 gap-2">
                <button type="button" className="gg-btn gg-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("garage"); }}><Wrench className="size-5" /> Garage</button>
                <button type="button" className="gg-btn gg-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" /> Worlds</button>
                <button type="button" className="gg-btn gg-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="gg-hud">
          {touch && hud.mode === "play" && <TouchAim game={gameRef} />}
          <div className="gg-top">
            <div className="flex min-w-0 flex-col">
              <div className="gg-chip gg-panel gg-stripe">
                <span className="gg-badge">{hud.stage}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm leading-tight font-extrabold">{hud.title}</span>
                  <span className="gg-sec"><span className="shrink-0">Section {hud.sec + 1}/{hud.secs}</span><span className="min-w-0 truncate opacity-85">· {hud.secName}</span></span>
                </span>
              </div>
              <div className="gg-meters">
                <div className={`gg-meter gg-panel ${hpK < 0.25 ? "gg-low" : ""}`}>
                  <Truck className="size-[16px]" stroke={hpK > 0.5 ? "#3EE08F" : hpK > 0.25 ? "#FFB627" : "#FF3B4E"} />
                  <span className="gg-mbar"><i style={{ width: `${Math.max(2, hpK * 100)}%`, background: hpK > 0.5 ? "#3EE08F" : hpK > 0.25 ? "#FFB627" : "#FF3B4E" }} /></span>
                  <span className="text-[11px] font-black opacity-90">{Math.ceil(hud.hp)}</span>
                </div>
                {hud.convoy !== null && (
                  <div className={`gg-meter gg-panel ${hud.convoy < 0.3 ? "gg-low" : ""}`}>
                    <Shield className="size-[16px]" stroke="#3EE08F" />
                    <span className="gg-mbar"><i style={{ width: `${Math.max(2, hud.convoy * 100)}%`, background: hud.convoy > 0.3 ? "#5AF0C0" : "#FF3B4E" }} /></span>
                    <span className="text-[10px] font-black opacity-90">CONVOY</span>
                  </div>
                )}
              </div>
              <div className="gg-obj gg-panel">
                <p><span className="min-w-0 truncate">{SEC_ICON[hud.kind]} {hud.goal}</span><b>{hud.count}</b></p>
                <span className="gg-mbar block"><i style={{ width: `${Math.min(100, hud.prog * 100)}%`, background: SEC_COLOR[hud.kind] }} /></span>
              </div>
            </div>
            <span className="gg-pill gg-panel"><CoinIcon />{hud.coins.toLocaleString()}</span>
          </div>
          {(hud.boss || hud.elite) && (
            <div className="gg-bossbar gg-panel gg-stripe">
              <p className="gg-px mb-1 flex items-center justify-center gap-1.5 text-sm font-bold tracking-wide" style={{ color: hud.boss ? "#FF9AF5" : "#FFD23F" }}>{hud.boss ? <Skull className="size-4" /> : <Target className="size-4" />}{(hud.boss ?? hud.elite)!.name}</p>
              <span className="gg-mbar block"><i style={{ width: `${(hud.boss ?? hud.elite)!.hp * 100}%`, background: hud.boss ? "linear-gradient(90deg,#FF3DF0,#FF7A3D)" : "linear-gradient(90deg,#FF8A3D,#FFD23F)" }} /></span>
              {hud.boss && hud.boss.weakMax > 0 && <div className="gg-pips">{Array.from({ length: hud.boss.weakMax }, (_, i) => <i key={i} className={i < hud.boss!.weak ? "" : "off"} />)}</div>}
            </div>
          )}
          {hud.combo >= 2 && hud.mode === "play" && <div className="gg-combo">×{hud.combo}<small>COMBO</small></div>}
          {hud.mode === "play" && touch && <TouchPad game={gameRef} hud={hud} />}
          {hud.mode === "play" && !touch && <Loadout hud={hud} />}
          {hud.mode === "play" && !touch && keysOn && <div className="gg-keys gg-panel">Mouse aim · click fire · 1–4, Q or wheel: guns · G or right-click: bomb · B: next bomb · E ability</div>}
          {hud.mode === "intro" && <div className="absolute inset-0 pointer-events-auto" onPointerDown={() => gameRef.current?.skipIntro()} />}
        </div>
      )}

      <AnimatePresence>
        {screen === "play" && intro && introPlan && hud?.mode === "intro" && (
          <motion.div key={`intro-${intro.n}`} className="gg-intro" initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.4 }}>
            <span className="gg-kicker">{intro.next ? `Stage ${intro.n} started!` : intro.resume ? `Stage ${intro.n} · back on the road` : introPlan.remix ? `Remix · Stage ${intro.n}` : `Stage ${intro.n}`}</span>
            <p className="gg-big mt-3" style={{ fontSize: "clamp(26px,8vw,60px)" }}>{introPlan.title}</p>
            <div className="gg-goal gg-panel"><Target className="size-4 shrink-0" style={{ color: "var(--acc)" }} /><span className="truncate">{introPlan.target}</span></div>
            <div className="gg-legs">{introPlan.sections.slice(0, 7).map((s, i) => <span key={s.name} style={{ borderColor: `${SEC_COLOR[s.kind]}88` }}>{i + 1}. {SEC_ICON[s.kind]} {SECTION_LABEL[s.kind]}</span>)}{introPlan.sections.length > 7 && <span>+{introPlan.sections.length - 7} more</span>}</div>
            {introPlan.mods.length > 0 && <div className="gg-mods">{introPlan.mods.map((m) => <span key={m}>{MOD_LABEL[m]}</span>)}</div>}
            {introPlan.boss && <p className="gg-sub" style={{ color: "#FF9AF5" }}>{introPlan.boss.name} waits at the end of the road!</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {screen === "play" && hud?.mode === "intro" && <p className="gg-skip">Tap to skip</p>}

      <div className="gg-wrap gg-clearwrap"><AnimatePresence>{cleared && screen === "play" && <ClearBanner key={cleared.n} r={cleared} />}</AnimatePresence></div>
      <div className="gg-wrap gg-popwrap"><AnimatePresence>
        {msg && (
          <motion.div key={msg.id} className="gg-pop" initial={{ opacity: 0, x: -60, skewX: -12 }} animate={{ opacity: 1, x: 0, skewX: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: "spring", stiffness: 380, damping: 22 }}>
            {msg.kicker && <span className="gg-kicker mb-2">{msg.kicker}</span>}
            <p className="gg-big mt-2" style={{ color: msg.color, fontSize: msg.big.length > 14 ? "clamp(26px,7vw,54px)" : undefined }}>{msg.big}</p>
            {msg.sub && <p className="gg-sub">{msg.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence></div>
      <div className="gg-wrap gg-toastwrap"><AnimatePresence>
        {toast && <motion.div key={toast.id} className="gg-toast gg-panel" style={{ color: toast.color }} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>{toast.text}</motion.div>}
      </AnimatePresence></div>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="gg-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="gg-sheet gg-noaim" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="gg-grab" />
              <div className="mb-3 flex items-center justify-between">
                <p className="gg-px text-2xl font-bold">{sheet === "garage" ? "Garage" : sheet === "worlds" ? "Worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="gg-btn gg-ghost size-10 !rounded-xl p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="gg-scroll">
                {sheet === "garage" && <Garage game={gameRef} onCrew={pickCrew} onRide={pickRide} onToast={toastIt} />}
                {sheet === "worlds" && <Worlds stage={save.stage} />}
                {sheet === "help" && <Help onPlay={play} game={gameRef} touch={touch} />}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ touch: drag anywhere to aim; the pad
function TouchAim({ game }: { game: React.RefObject<Game | null> }) {
  const last = useRef(new Map<number, { x: number; y: number }>());
  const ref = useRef<HTMLDivElement>(null);
  const down = (e: React.PointerEvent) => { e.preventDefault(); last.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const l = last.current.get(e.pointerId); if (!l) return;
    const r = ref.current!.getBoundingClientRect(), k = 2.3;
    game.current?.nudgeAim(((e.clientX - l.x) / r.width) * k, -((e.clientY - l.y) / r.height) * k);
    l.x = e.clientX; l.y = e.clientY;
  };
  const up = (e: React.PointerEvent) => { last.current.delete(e.pointerId); };
  return <div ref={ref} className="gg-aim" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />;
}
function TouchPad({ game, hud }: { game: React.RefObject<Game | null>; hud: Hud }) {
  const [on, setOn] = useState<"" | "fire" | "gren" | "next" | "abil" | "swap">("");
  const fire = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => () => { game.current?.setFire(false); }, [game]);
  const tap = (k: typeof on, f: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); setOn(k); f(); },
    onPointerUp: () => setOn(""), onPointerCancel: () => setOn(""),
  });
  const ready = hud.ability.ready >= 1;
  const cur = hud.slots[hud.slot] ?? hud.slots[0];
  const next = hud.slots[(hud.slot + 1) % hud.slots.length];
  return (
    <div className="gg-pad gg-noaim">
      <div className={`gg-b gg-fire ${on === "fire" ? "on" : ""} ${hud.slot === 3 ? "pw" : ""}`}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); fire.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; setOn("fire"); game.current?.setFire(true); }}
        onPointerMove={(e) => { const f = fire.current; if (!f || f.id !== e.pointerId) return; game.current?.nudgeAim(((e.clientX - f.x) / window.innerWidth) * 2.3, -((e.clientY - f.y) / window.innerHeight) * 2.3); f.x = e.clientX; f.y = e.clientY; }}
        onPointerUp={() => { fire.current = null; setOn(""); game.current?.setFire(false); }} onPointerCancel={() => { fire.current = null; setOn(""); game.current?.setFire(false); }}>
        <Crosshair className="size-9" strokeWidth={2.6} />
        <small>{(cur?.name ?? "FIRE").toUpperCase()}</small>
        <em style={{ color: hud.mag < 0 ? "#9FE08A" : hud.mag <= Math.ceil(hud.magMax * 0.2) ? "#FF6B5A" : "#fff" }}>{hud.mag < 0 ? "∞" : hud.mag}</em>
      </div>
      <div className={`gg-b gg-gren ${on === "gren" ? "on" : ""}`} {...tap("gren", () => game.current?.throwGrenade())}>
        <span className="text-2xl leading-none" style={{ opacity: hud.bomb.ready < 1 ? 0.45 : 1 }}>{hud.bomb.icon}</span><small>{hud.bomb.ready < 1 ? `${Math.round(hud.bomb.ready * 100)}%` : "BOMB"}</small><em style={{ color: "#9FE08A" }}>∞</em>
      </div>
      <div className={`gg-b gg-next ${on === "next" ? "on" : ""}`} {...tap("next", () => game.current?.nextBomb())}><Repeat className="size-4" strokeWidth={2.8} /></div>
      <div className={`gg-b gg-abil ${hud.ability.active ? "act" : ready ? "ready" : "wait"} ${on === "abil" ? "on" : ""}`} {...tap("abil", () => game.current?.ability())}>
        <svg className="gg-abring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="5" /><circle cx="40" cy="40" r="36" fill="none" stroke="#E8FCFF" strokeWidth="5" pathLength={100} strokeDasharray={`${Math.min(1, hud.ability.ready) * 100} 100`} /></svg>
        <span className="text-2xl leading-none">{hud.ability.icon}</span><small>{hud.ability.name.split(" ")[0].toUpperCase()}</small>
      </div>
      <div className={`gg-b gg-swap ${on === "swap" ? "on" : ""} ${next?.power ? "pw" : ""}`} {...tap("swap", () => game.current?.swap())}>
        <span className="flex items-center gap-0.5 text-[10px] font-black leading-none"><ChevronsRight className="size-3" />{(next?.name ?? "").toUpperCase()}</span><small>GUN {hud.slot + 1}/{hud.slots.length}</small>
      </div>
    </div>
  );
}
/** desktop: the guns (1–3 and the power weapon on 4), the bomb on the belt, the ability */
function Loadout({ hud }: { hud: Hud }) {
  return (
    <div className="gg-loadout">
      {hud.slots.map((sl, i) => (
        <div key={i} className={`gg-slot gg-panel ${hud.slot === i ? "on" : ""} ${sl.power ? "pw" : ""}`}><i>{i + 1}</i>{sl.power ? <span className="text-base leading-none">⚡</span> : <Crosshair className="size-4" />}<span>{sl.name}<br /><u>{sl.power ? sl.mag : "∞"}</u></span></div>
      ))}
      <div className="gg-slot gg-panel"><i>G</i><span className="text-lg leading-none" style={{ opacity: hud.bomb.ready < 1 ? 0.45 : 1 }}>{hud.bomb.icon}</span><span>{hud.bomb.name}<br /><u>{hud.bomb.ready < 1 ? `${Math.round(hud.bomb.ready * 100)}%` : "∞"}</u> <b className="text-[9px] opacity-70">B: next ({hud.bomb.count})</b></span></div>
      <div className="gg-slot gg-panel" style={{ color: hud.ability.ready >= 1 ? "#7CF5FF" : "#fff" }}><i>E</i><span className="text-lg leading-none">{hud.ability.icon}</span><span>{hud.ability.name}<br /><u>{hud.ability.active ? "ON!" : hud.ability.ready >= 1 ? "ready" : `${Math.round(hud.ability.ready * 100)}%`}</u></span></div>
    </div>
  );
}

// ------------------------------------------------------------------ the run-complete banner (no buttons: the next run starts by itself)
function ClearBanner({ r }: { r: { n: number; title: string; kills: number; coins: number; freed: number; boss: boolean } }) {
  const next = stagePlan(r.n + 1);
  const world = r.n % STAGES_PER_WORLD === 0 && r.n <= DESIGNED_STAGES;
  return (
    <motion.div className="gg-clear" initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
      <p className="text-xs font-extrabold tracking-[.2em] uppercase opacity-85">{world ? "World complete" : `Stage ${r.n} · ${r.title}`}</p>
      <p className="gg-big" style={{ color: world ? "#FFD23F" : "#fff", fontSize: "clamp(30px,9vw,62px)" }}>{world ? "WORLD CLEAR!" : "RUN COMPLETE!"}</p>
      <div className="gg-goal gg-panel !mt-3"><Skull className="size-4" />{r.kills} {r.freed > 0 && <><Users className="ml-1 size-4" />{r.freed}</>} <CoinIcon />+{r.coins}{r.boss && <span className="ml-1">· boss down</span>}</div>
      <p className="gg-sub mt-3">Next: {next.remix ? "Remix" : `Stage ${next.n}`} · {next.title}</p>
    </motion.div>
  );
}

// ------------------------------------------------------------------ the crew, drawn small (a front view in their gear)
function CrewPreview({ crew, big = false }: { crew: Crew; big?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 16; cv.height = 20;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 16, 20);
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const L: Record<string, { skin: string; hair: string; a: string; b: string; c: string }> = {
      ace: { skin: "#E8B48E", hair: "#2A1A14", a: "#D8342E", b: "#3A2A2A", c: "#2E3A5A" }, juno: { skin: "#F0C8A8", hair: "#FF6FB8", a: "#3AE0F0", b: "#2A2A3A", c: "#5A3A7A" },
      moose: { skin: "#C88A62", hair: "#5A3A22", a: "#4E8E48", b: "#C83A2A", c: "#3A4A6A" }, vee: { skin: "#8A5A3E", hair: "#1A1A1A", a: "#F0A83A", b: "#3A5A8A", c: "#3A3A44" },
      hawk: { skin: "#E0A882", hair: "#8A5A2E", a: "#A8542E", b: "#A8542E", c: "#4A3A2E" }, sparks: { skin: "#F0D0B0", hair: "#E8E8F0", a: "#B85AFF", b: "#F0F0F8", c: "#3A3A4A" },
    };
    const l = L[crew.id], id = crew.id, wide = id === "moose" ? 1 : 0;
    px(3, 2, 10, 7, l.skin); px(3, 2, 10, 2, l.hair); px(5, 5, 2, 2, "#1a1420"); px(9, 5, 2, 2, "#1a1420"); px(6, 8, 4, 1, shade(l.skin, -0.4));
    if (id === "ace") { px(4, 5, 8, 1, "#1a1a1e"); px(4, 5, 3, 2, "#3A3A44"); px(9, 5, 3, 2, "#3A3A44"); px(3, 1, 10, 2, l.hair); }
    if (id === "juno") { px(1, 1, 3, 3, l.hair); px(12, 1, 3, 3, l.hair); px(4, 3, 3, 2, "#7CC8E8"); px(9, 3, 3, 2, "#7CC8E8"); }
    if (id === "moose") { px(2, 0, 12, 3, l.a); px(2, 2, 14, 1, l.a); px(3, 7, 10, 3, l.hair); }
    if (id === "vee") { px(2, 0, 12, 3, "#5A5E68"); px(4, 1, 8, 1, "#3AE0A0"); }
    if (id === "hawk") { px(0, 1, 16, 2, "#8A5A2E"); px(4, 0, 8, 2, "#8A5A2E"); }
    if (id === "sparks") { px(1, 3, 2, 4, "#3A3A4A"); px(13, 3, 2, 4, "#3A3A4A"); px(3, 4, 10, 2, "#B6FF5C"); }
    px(4 - wide, 9, 8 + wide * 2, 6, l.b); px(4 - wide, 9, 8 + wide * 2, 1, l.a);
    if (id === "ace") { px(4, 9, 3, 6, l.a); px(9, 9, 3, 6, l.a); px(7, 9, 2, 6, "#F0E8E0"); }
    px(1 - wide, 9, 3, 5, id === "juno" ? l.skin : l.a); px(12 + wide, 9, 3, 5, id === "juno" ? l.skin : l.a);
    px(4, 15, 3, 4, l.c); px(9, 15, 3, 4, l.c); px(4, 18, 3, 2, "#2a2226"); px(9, 18, 3, 2, "#2a2226");
    const gun: Record<string, string> = { rifle: "#3A3E46", smg: "#2E3240", hmg: "#4A4E3A", launcher: "#5A6A3A", marksman: "#3A3A44", tesla: "#E8ECF5" };
    px(13 + wide, 6, 2, 9, gun[crew.gun]); if (crew.gun === "smg") px(0, 6, 2, 8, gun.smg);
    if (crew.gun === "tesla") px(13, 8, 2, 2, "#B6FF5C"); if (crew.gun === "launcher") px(12, 6, 4, 3, "#5A6A3A");
  }, [crew]);
  return <canvas ref={ref} style={big ? { width: 96, height: 120 } : undefined} />;
}
/** an Armory gun, drawn small (side view) */
function GunIcon({ id, color }: { id: string; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 24; cv.height = 12;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 24, 12);
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const body = "#3A3E46", dark = "#22242A";
    const long = id === "lance" || id === "cannon" ? 1 : 0, fat = id === "rotary" || id === "autoshot" ? 1 : 0;
    px(2, 4, 4, 3, dark); px(5, 3, 9, 4 + fat, body); px(14 - long, 4, 8 + long * 2, 2 + fat, id === "repeater" || id === "lance" ? color : dark);
    px(8, 7 + fat, 2, 4, dark); px(11, 7 + fat, 2, 2, dark); px(6, 3, 6, 1, color);
    if (id === "rotary") { px(14, 6, 9, 1, dark); px(14, 3, 9, 1, dark); }
    if (id === "scatter" || id === "autoshot") px(15, 6, 6, 1, "#6A4A2E");
    if (id === "carbine") px(7, 1, 4, 2, dark);
    if (id === "lance") { px(20, 3, 3, 4, color); }
  }, [id, color]);
  return <canvas ref={ref} style={{ width: 96, height: 48 }} />;
}
/** the rides, drawn small (side view) */
function RidePreview({ ride }: { ride: Ride }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 24; cv.height = 24;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 24, 24);
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const lift = ride.id === "monster" ? 3 : ride.id === "hover" ? 1 : 0, y = 12 - lift;
    px(1, y, 21, 5, ride.color); px(1, y + 1, 21, 1, ride.accent); px(14, y - 1, 8, 1, ride.color);
    if (ride.id === "van") { px(10, y - 6, 10, 6, ride.color); px(11, y - 5, 8, 2, "#203040"); px(22, y, 1, 4, "#3C3F48"); }
    else { px(12, y - 5, 7, 5, ride.color); px(13, y - 4, 4, 3, ride.id === "hover" ? "#2A4A6A" : "#5AA8D8"); px(17, y - 4, 2, 3, "#5AA8D8"); px(12, y - 6, 4, 1, "#25252B"); if (ride.id !== "hover" && ride.id !== "rally") { px(22, y - 1, 1, 5, "#25252B"); } }
    px(1, y - 3, 1, 3, ride.color); px(10, y - 6, 1, 6, "#25252B"); px(10, y - 6, 2, 1, "#25252B");
    const wr = ride.id === "monster" ? 4 : 3;
    if (ride.id === "hover") { px(3, y + 6, 18, 1, "#5AF0FF"); }
    else if (ride.id === "halftrack") { px(2, y + 4, 10, wr, "#26262A"); px(16, y + 4, wr + 1, wr, "#26262A"); }
    else { px(3, y + 4, wr + 1, wr, "#26262A"); px(16, y + 4, wr + 1, wr, "#26262A"); px(4, y + 5, 2, 1, "#B8BCC6"); px(17, y + 5, 2, 1, "#B8BCC6"); px(2, y + 3, 6, 1, "#25252B"); px(15, y + 3, 6, 1, "#25252B"); }
    px(21, y + 1, 1, 1, "#FFF4C0"); px(0, y + 1, 1, 2, "#FF3A2A");
  }, [ride]);
  return <canvas ref={ref} />;
}

// ------------------------------------------------------------------ the Garage: upgrades, the crew, the rides
function Garage({ game, onCrew, onRide, onToast }: { game: React.RefObject<Game | null>; onCrew: (c: Crew) => void; onRide: (r: Ride) => void; onToast: (t: string, c: string, ms: number) => void }) {
  const s = useGg();
  const [tab, setTab] = useState<"up" | "guns" | "crew" | "rides">("guns");
  const equip = (a: ArmoryGun, slot: 0 | 1) => { s.equipGun(a.id, slot); game.current?.setSlots(useGg.getState().slots); sfx("tap"); };
  const buy = (a: ArmoryGun) => {
    if (s.buyGun(a.id)) { sfx("buy"); game.current?.setCoins(useGg.getState().coins); onToast(`🔫 ${GUNS[a.id].name} is yours — put it in slot 2 or 3`, "#3EE08F", 2000); }
    else onToast(`${GUNS[a.id].name} unlocks at stage ${a.unlockAt} — or buy now for ${a.price.toLocaleString()} coins`, "#FFD23F", 2200);
  };
  return (
    <div>
      <div className="gg-tabs">
        <button type="button" className={tab === "guns" ? "on" : ""} onClick={() => { sfx("tap"); setTab("guns"); }}>Armory</button>
        <button type="button" className={tab === "up" ? "on" : ""} onClick={() => { sfx("tap"); setTab("up"); }}>Upgrades</button>
        <button type="button" className={tab === "crew" ? "on" : ""} onClick={() => { sfx("tap"); setTab("crew"); }}>Crew</button>
        <button type="button" className={tab === "rides" ? "on" : ""} onClick={() => { sfx("tap"); setTab("rides"); }}>Rides</button>
      </div>
      {tab === "up" && UPGRADES.map((u) => {
        const level = s.levels[u.id], cost = upgradeCost(u.id, level), max = level >= u.max;
        return (
          <div key={u.id} className="gg-up">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{u.name}</p>
              <p className="text-xs opacity-70">{u.line}</p>
              <div className="gg-dots">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < level ? "on" : ""} />)}</div>
            </div>
            <button type="button" disabled={max || s.coins < cost} className={`gg-btn ${max ? "gg-ghost" : "gg-cta"} px-3 py-2 text-sm disabled:opacity-50`}
              onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); game.current?.setLevels(useGg.getState().levels as Levels); game.current?.setCoins(useGg.getState().coins); } }}>
              {max ? <><Check className="size-4" /> Max</> : <><CoinIcon size={16} />{cost.toLocaleString()}</>}
            </button>
          </div>
        );
      })}
      {tab === "guns" && (
        <div>
          <p className="mb-2 text-xs font-bold opacity-75">You carry three guns: {crewOf(s.crew).name}&apos;s own {GUNS[crewOf(s.crew).gun].name} (1) and two from the Armory (2 and 3). They never run out of rounds. Power weapons from crates and supply drops go on 4 — and never run out either.</p>
          <div className="gg-cards">
            {ARMORY.map((a) => {
              const g = GUNS[a.id], owned = s.guns.includes(a.id), slot = s.slots.indexOf(a.id);
              const dps = g.dmg * g.pellets * (g.rpm / 60);
              return (
                <div key={a.id} className={`gg-card gg-gun ${slot >= 0 ? "sel" : ""}`}>
                  <GunIcon id={a.id} color={g.color} />
                  <p className="gg-px mt-1 text-sm font-bold leading-tight">{g.name}</p>
                  <p className="text-[11px] opacity-80">{a.line}</p>
                  <div className="gg-stats"><span>DMG <b>{g.dmg}{g.pellets > 1 ? `×${g.pellets}` : ""}</b></span><span>RATE <b>{g.rpm}</b></span><span>AMMO <b>∞</b></span><span>DPS <b>{Math.round(dps * 1.7)}</b></span></div>
                  {owned ? (
                    <div className="mt-2 flex gap-1.5">
                      {([0, 1] as const).map((k) => <button type="button" key={k} className={`gg-btn ${slot === k ? "gg-cta" : "gg-ghost"} flex-1 !gap-0.5 whitespace-nowrap px-1 py-1.5 text-[11px]`} onClick={() => equip(a, k)}>{slot === k ? <Check className="size-3" /> : null}Slot {k + 2}</button>)}
                    </div>
                  ) : (
                    <button type="button" className="gg-btn gg-cta mt-2 w-full px-2 py-1.5 text-xs disabled:opacity-50" disabled={s.coins < a.price && s.stage < a.unlockAt} onClick={() => buy(a)}>
                      {s.stage >= a.unlockAt ? "Take it" : <><CoinIcon size={14} />{a.price.toLocaleString()}</>}
                    </button>
                  )}
                  {!owned && s.stage < a.unlockAt && <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold opacity-75"><Lock className="size-3" />free at stage {a.unlockAt}</p>}
                </div>
              );
            })}
          </div>
          <p className="gg-px mb-2 mt-4 text-lg font-bold">Power weapons</p>
          <p className="mb-2 text-xs font-bold opacity-75">Shoot crates, big rigs, lieutenants and supply drops to grab them. Unlimited shots; later runs drop the biggest ones, and they hit harder the further you get.</p>
          <div className="gg-plist">{POWER_IDS.map((id) => <span key={id} style={{ borderColor: `${GUNS[id].color}88` }}><b style={{ color: GUNS[id].color }}>⚡ {GUNS[id].name}</b></span>)}</div>
          <p className="gg-px mb-2 mt-4 text-lg font-bold">Bombs</p>
          <p className="mb-2 text-xs font-bold opacity-75">Unlimited: every kind on your belt recharges in a moment after a throw. You start with frag, sticky and cluster bombs — collect the rest from bomb crates and supply drops.</p>
          <div className="grid gap-1.5">{BOMB_IDS.map((id) => <div key={id} className="gg-bombrow"><span className="text-xl leading-none">{BOMBS[id].icon}</span><span className="min-w-0 flex-1"><b>{BOMBS[id].name}</b><br /><span className="text-[11px] opacity-75">{BOMBS[id].line} · ∞, recharges in {BOMBS[id].cd}s</span></span></div>)}</div>
        </div>
      )}
      {tab === "crew" && (
        <div className="gg-cards">
          {CREW.map((c) => {
            const owned = s.crews.includes(c.id), on = s.crew === c.id;
            return (
              <button type="button" key={c.id} className={`gg-card ${on ? "sel" : ""}`} onClick={() => onCrew(c)}>
                <CrewPreview crew={c} big />
                <p className="gg-px mt-1 text-lg font-bold">{c.name}</p>
                <p className="text-[11px] font-bold opacity-85">{c.title} · {GUNS[c.gun].name}</p>
                <p className="text-[11px] opacity-75">{ABILITIES[c.ability].icon} {ABILITIES[c.ability].name} · {c.knack}</p>
                <p className="mt-1 text-xs font-bold opacity-90">{on ? "✔ Riding" : owned ? "In the crew" : <span className="inline-flex items-center gap-1"><Lock className="size-3" />Stage {c.unlockAt} or <CoinIcon size={14} />{c.price.toLocaleString()}</span>}</p>
              </button>
            );
          })}
        </div>
      )}
      {tab === "rides" && (
        <div className="gg-cards">
          {RIDES.map((r) => {
            const owned = s.rides.includes(r.id), on = s.ride === r.id;
            return (
              <button type="button" key={r.id} className={`gg-card ${on ? "sel" : ""}`} onClick={() => onRide(r)}>
                <RidePreview ride={r} />
                <p className="gg-px mt-1 text-base font-bold">{r.name}</p>
                <p className="text-[11px] opacity-80">{r.line}</p>
                <p className="mt-1 text-xs font-bold opacity-90">{on ? "✔ Driving" : owned ? "In the garage" : <span className="inline-flex items-center gap-1"><Lock className="size-3" />Stage {r.unlockAt} or <CoinIcon size={14} />{r.price.toLocaleString()}</span>}</p>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-80">You have <CoinIcon size={16} />{s.coins.toLocaleString()}</p>
    </div>
  );
}

// ------------------------------------------------------------------ the world map
function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = 80, H = 55;
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!;
    const w = WORLDS[index], s = w.sky;
    for (let y = 0; y < 34; y++) { c.fillStyle = mix(s.top, s.bot, Math.floor((y / 34) * 8) / 7); c.fillRect(0, y, W, 1); }
    c.fillStyle = s.sun; c.fillRect(58, 7, 6, 6);
    for (let x = 0; x < W; x += 4) { const h = 4 + Math.abs(Math.sin(x * 0.21 + index) * 12) + Math.abs(Math.sin(x * 0.07 + index * 3)) * 7; c.fillStyle = mix(w.farColor[0], s.fog, 0.35); c.fillRect(x, 34 - h, 4, h); }
    c.fillStyle = w.ground[0]; c.fillRect(0, 34, W, H - 34);
    // the road running away to the horizon
    c.fillStyle = w.road.asphalt;
    for (let y = 34; y < H; y++) { const k = (y - 34) / (H - 34), hw = 3 + k * 26; c.fillRect(40 - hw, y, hw * 2, 1); }
    c.fillStyle = w.road.line; for (let y = 36; y < H; y += 5) { const k = (y - 34) / (H - 34); c.fillRect(39.5, y, 1 + k, 2 + k * 2); }
    c.fillStyle = w.gang.a; c.fillRect(30, 44, 6, 3); c.fillStyle = "#26262A"; c.fillRect(30, 47, 2, 1); c.fillRect(34, 47, 2, 1);
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD);
  return (
    <div>
      <div className="gg-worlds">
        {WORLDS.map((w, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_WORLD, stage - 1 - i * STAGES_PER_WORLD));
          const lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={w.id} className={`gg-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="gg-wl">
                <p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{w.name}</p>
                <p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_WORLD} runs · {w.gang.name} · boss: {w.boss.name}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-80">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages done! You're on remix ${stage - DESIGNED_STAGES} — they never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix runs.`}</p>
    </div>
  );
}
function Help({ onPlay, game, touch }: { onPlay: () => void; game: React.RefObject<Game | null>; touch: boolean }) {
  const s = useGg();
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Crosshair key="i" className="size-5" stroke="#FF6B5A" />, touch ? "Drag anywhere on the screen to aim — your gun fires by itself when the crosshair is on a target (or hold FIRE)." : "Move the mouse to aim (the view turns with it) and click to fire. 1–4, Q or the wheel pick a gun (none of them ever run out), G or right-click throws a bomb (unlimited; B picks the next kind), E (or Space) uses your ability."],
        [<span key="i" className="text-lg leading-none">💥</span>, "Shoot the driver and the vehicle swerves off the road. Blow a tyre and it flips. Hit the glowing fuel tank and it goes up. Armoured rides carry steel plates: shoot them off first. Wrecks crash into whatever is behind them."],
        [<Target key="i" className="size-5" stroke="#FFD23F" />, "Every run is one long road in sections. Each section has a job — wreck the gang, keep the convoy alive, take down the lieutenants, clear the sky, grab the loot off their trucks, free the hostages (shoot the locks), or hold the road — and a checkpoint saves your place."],
        [<Skull key="i" className="size-5" stroke="#FF9AF5" />, "Every fifth run ends with a boss: the War Rig, the Tank, the Gunship, the Mega Truck or the Dozer. Shoot its glowing weak points first — and shoot down the rockets and shells it fires at you."],
        [<Wrench key="i" className="size-5" stroke="#3EE08F" />, "You carry three guns with unlimited rounds — your crew member's own and two Armory guns (buy more in the Garage). Supply drops float down on parachutes: shoot them open. They, the big rigs and the lieutenants drop power weapons with unlimited shots (rockets, a minigun, a railgun, an Inferno flamethrower, the Doom Launcher…), new kinds of bomb for your unlimited belt (napalm, EMP, mines, frost, shock, rocket barrage, mega TNT) and coins. Wrecked chasers drop hearts ❤ that heal the truck. If your truck is wrecked you go back to the section's checkpoint."],
      ].map(([i, t], k) => (
        <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>
      ))}
      <div className="mt-1 flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Auto-fire</b><br /><span className="text-xs opacity-75">Your gun fires by itself when the crosshair is on a target</span></span>
        <button type="button" aria-label="Auto-fire" className={`gg-toggle ${s.autoFire ? "on" : ""}`} onClick={() => { s.setAutoFire(!s.autoFire); game.current?.setAutoFire(!s.autoFire || touch); sfx("tap"); }}><i /></button>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Kill cams</b><br /><span className="text-xs opacity-75">Slow-motion replays of the biggest blasts</span></span>
        <button type="button" aria-label="Kill cams" className={`gg-toggle ${s.killCam ? "on" : ""}`} onClick={() => { s.setKillCam(!s.killCam); game.current?.setKillCam(!s.killCam); sfx("tap"); }}><i /></button>
      </div>
      {touch && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
          <span><b>Aim speed</b></span>
          <input type="range" min={0.4} max={2.2} step={0.1} value={s.sens} onChange={(e) => { const v = Number(e.target.value); s.setSens(v); game.current?.setSens(v); }} className="w-40" />
        </div>
      )}
      <button type="button" className="gg-btn gg-cta mt-2 py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Hit the road</button>
    </div>
  );
}
