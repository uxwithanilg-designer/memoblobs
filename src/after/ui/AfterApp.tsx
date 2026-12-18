"use client";
// Afterglow Drive: the screens around the city — the home over a live city (your bus cruises its route behind the run card:
// the stage's name, the city, its jobs and boss, where you left off), the HUD (your bus's health, nitro and hearts,
// power-up rings, the passengers aboard, the bus you drive, the job card and its progress, the timetable, the boss's or
// the target's bar, coins and the combo; the radar, markers, health bars and pop-ups are drawn by the game), the stop and
// parking guide over the controls, the thumb controls (a floating steering stick on the left; BRAKE, NITRO, HORN, BOMB
// with a swap chip, FIRE when auto-fire is off and LOOK BACK), dispatch radio lines, the banners that say "Stage …
// started!" and every job with no pages in between, the Garage (nine buses), the Arsenal (roof guns, bombs, upgrades),
// the twelve cities, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Move, Crosshair, Gauge, Skull, Clover, Target, Flame, Building2, Rocket, Repeat, Eye, Radio, Timer, Sparkles, Hand, Wind, TrainFront, Car, CarFront, Megaphone, Camera, Wrench } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { dropBomb } from "../combat";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan, type PhaseKind } from "../stages";
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, lightFor } from "../cities";
import { BOMBS, CARS, GUNS, MAX_UP, RIDE_OF, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, carOf, type CarDef, type Gun, type PowerId, type UpgradeId, type BombId } from "../gear";
import { CAR_INFO } from "../models";
import { useAg, useRrHydrated, MAX_LIVES, START_LIVES } from "../save";
import { AG_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { RrMusic } from "../music";
import { RR_CSS } from "./styles";

type Sheet = "" | "garage" | "arsenal" | "cities" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#D8961A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8 13.6 10.2 17.2 10.6 14.5 13 15.2 16.6 12 14.8 8.8 16.6 9.5 13 6.8 10.6 10.4 10.2Z" fill="#FFF3B0" stroke="#A86A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A3A" : "rgba(255,196,140,.18)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** a sports car from the side, in its paint: wedge-low hypercars, wings, rally lights, armor plates and underglow */
function CarArt({ b, w = 88 }: { b: CarDef; w?: number }) {
  const k = b.kind, hyper = k === "hyper" || k === "phantom" || k === "aurum", open = k === "roadster", rally = k === "rally", armor = k === "interceptor", retro = k === "retro";
  const wing = k === "drift" || k === "track" || k === "phantom" || k === "aurum" || k === "rally" || k === "wedge" || k === "racer" || k === "getaway";
  const tall = k === "muscle" || armor || rally ? 2 : 0, roof = hyper ? 6.5 : open ? 0 : 9 + tall * 0.5, y0 = 37, x0 = 6, L = 76, top = y0 - 11 - tall;
  const body = `M${x0} ${y0}L${x0} ${top + 4}Q${x0 + 1} ${top} ${x0 + 9} ${top}L${x0 + L - (hyper ? 26 : 20)} ${top}Q${x0 + L - 5} ${top + (hyper ? 3 : 1.5)} ${x0 + L} ${top + (hyper ? 7.5 : 6)}L${x0 + L} ${y0}Z`;
  const cab = `M${x0 + (hyper ? 26 : 18)} ${top}Q${x0 + (hyper ? 33 : 27)} ${top - roof} ${x0 + (hyper ? 40 : 36)} ${top - roof}L${x0 + (hyper ? 44 : 46)} ${top - roof}Q${x0 + (hyper ? 52 : 54)} ${top - roof + 1} ${x0 + (hyper ? 60 : 60)} ${top}Z`;
  return (
    <svg width={w} height={w * 0.55} viewBox="0 0 88 48" aria-hidden="true">
      <ellipse cx="44" cy="45.4" rx="40" ry="2.2" fill="rgba(0,0,0,.45)" />
      <ellipse cx="44" cy="42" rx="33" ry="1.8" fill={b.trim} opacity=".55" />
      {!open && <path d={cab} fill="#1e3a58" stroke="#0a1226" strokeWidth="1.2" />}
      {!open && <path d={`M${x0 + (hyper ? 37 : 34)} ${top - roof + 1.5}L${x0 + (hyper ? 38 : 36)} ${top}`} stroke={b.body} strokeWidth="1.6" />}
      <path d={body} fill={b.body} stroke="#0a1226" strokeWidth="1.2" />
      <path d={`M${x0 + 3} ${top + 6}H${x0 + L - 4}`} stroke={b.trim} strokeWidth="1.6" opacity=".9" />
      {open && <><path d={`M${x0 + 44} ${top}L${x0 + 40} ${top - 5}`} stroke="#9ad8ff" strokeWidth="1.6" /><rect x={x0 + 26} y={top - 3.5} width="9" height="3.5" rx="1.2" fill="#3a2a24" /></>}
      {wing && <><rect x={x0 + 1} y={top - (k === "track" || k === "phantom" ? 7 : 5)} width="13" height="2" rx=".8" fill="#16181e" /><rect x={x0 + 6} y={top - (k === "track" || k === "phantom" ? 6 : 4)} width="1.6" height={k === "track" || k === "phantom" ? 6 : 4} fill="#16181e" /></>}
      {rally && [0, 1, 2].map((i) => <circle key={i} cx={x0 + 38 + i * 4} cy={top - roof - 1.6} r="1.4" fill="#fff4c0" stroke="#0a1226" strokeWidth=".5" />)}
      {armor && <rect x={x0 + 14} y={top + 7.5} width={L - 30} height="4" rx="1" fill="#5a6068" stroke="#0a1226" strokeWidth=".6" />}
      {retro ? <circle cx={x0 + L - 3} cy={top + 6} r="2" fill="#fff4c0" /> : <rect x={x0 + L - 6} y={top + 4.2} width="5.5" height="1.6" rx=".8" fill="#fff4c0" />}
      <rect x={x0 - 0.5} y={top + 4.4} width="3.5" height="1.8" rx=".8" fill="#ff3040" />
      {k === "aurum" && <path d={`M${x0 + 10} ${y0 - 3}H${x0 + L - 12}`} stroke="#fff4c0" strokeWidth=".8" />}
      {[x0 + 15, x0 + L - 15].map((x, i) => <g key={i}><circle cx={x} cy="39.5" r="5.6" fill="#16181e" /><circle cx={x} cy="39.5" r="2.8" fill={k === "phantom" ? "#7a4aff" : k === "aurum" || k === "drift" ? "#ffd23a" : "#c8ccd2"} /><circle cx={x} cy="39.5" r=".9" fill="#16181e" /></g>)}
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  rage: <Flame className="size-4" fill={POWER_COLOR.rage} stroke="none" />, rapid: <Crosshair className="size-4" stroke={POWER_COLOR.rapid} strokeWidth={2.6} />,
  nitro: <Wind className="size-4" stroke={POWER_COLOR.nitro} strokeWidth={2.6} />, super: <Zap className="size-4" fill={POWER_COLOR.super} stroke="none" />,
};
const KIND_COLOR: Record<PhaseKind, string> = { boss: "#FF4A5A", drift: "#C07AFF", express: "#FF3AB0", trap: "#FF5AD8", rush: "#FF9A3A", pirates: "#FF6A4A", chase: "#FF7AC8", convoy: "#FFB02A", terminal: "#2AF0FF", luggage: "#7AF0FF", drones: "#7AD8FF", train: "#FF9A4A" };
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const b = bombOf(id), c = { className: "", width: size, height: size, stroke: b.color, strokeWidth: 2.4 };
  switch (id) {
    case "emp": return <Zap {...c} />;
    case "shock": return <Repeat {...c} />;
    case "molotov": return <Flame {...c} />;
    case "airstrike": return <Rocket {...c} />;
    case "mine": return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15" rx="8" ry="4" fill="none" stroke={b.color} strokeWidth="2.2" /><path d="M12 11V6M9 7.5l3-1.5 3 1.5" stroke={b.color} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    default: return <Bomb {...c} />;
  }
}
function GunIcon({ g, size = 30 }: { g: Gun; size?: number }) {
  const c = { width: size, height: size, stroke: g.color, strokeWidth: 2.4 };
  return g.chain ? <Zap {...c} /> : g.beam ? <Sparkles {...c} /> : g.home > 1 ? <Rocket {...c} /> : g.pellets > 1 ? <Wind {...c} /> : <Crosshair {...c} />;
}

export default function AfterApp({ slug }: { slug: string; title: string }) {
  const ready = useRrHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useAg();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [radio, setRadio] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [flash, setFlash] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [look, setLook] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 18000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners queue behind each other so "Stage cleared!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2200) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#fbf6f0") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Lighting up the city"); void audio.preload(UI_SOUNDS); void audio.preload(AG_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<RrMusic | null>(null);
  useEffect(() => { const m = new RrMusic(); music.current = m; m.menu(stagePlan(useAg.getState().stage).city.band); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const c = g.cityDef, kind = g.phase.kind, boss = kind === "boss", hot = kind === "chase" || kind === "terminal" || kind === "express" || kind === "rush" || kind === "convoy";
    music.current?.play({ band: c.band, bpm: c.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : hot ? 4 : 0), root: c.root + ((g.stage * 5 + g.phaseI * 2) % 7) - 3, seed: g.stage * 211 + g.phaseI * 37, heat: boss ? 2 : 1 });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${stageLabel(e.n)}` : `${stageLabel(e.n)} started!`, `${e.name} · ${e.city} · ${e.phases} jobs`, "#FFD23A", 3000);
        break;
      }
      case "phase": tune(); say(`Job ${e.no}/${e.of}`, `${e.title} · ${e.district}`, KIND_COLOR[e.kind] ?? "#FFE04A", 2800); break;
      case "phaseDone": say("Job done!", `+${e.coins.toLocaleString()} coins · next job rolling`, "#2AD8FF", 2200); break;
      case "stageDone": {
        say(`${stageLabel(e.n)} cleared!`, `${e.name} · +${e.coins.toLocaleString()} coins · next run coming up`, "#FFD23A", 3200);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("ag_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "wrecked": setHurt((h) => h + 1); say("Car wrecked!", e.out ? "Out of hearts · the job starts again" : `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · a fresh car rolls out`, "#FF4A5A", 2200); break;
      case "boss": say(`${e.name}!`, "Watch the red rings · roof gun and bombs hit hardest", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} destroyed!`, "Their street crew is finished!", "#FFD23A", 3000); break;
      case "ridelost": setHurt((h) => h + 1); break;
      case "warn": toastIt(e.text, "#FF8A9A"); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "takedown": if (e.combo > 0 && e.combo % 10 === 0) toastIt(`Combo ×${e.combo}!`, "#FFD23A"); break;
      case "radio": { const id = Math.random(); setRadio({ id, text: e.text }); setTimeout(() => setRadio((r) => (r?.id === id ? null : r)), 4200); break; }
      case "hurt": setHurt((h) => h + 1); break;
      case "toast": toastIt(e.text, e.color); break;
      case "flash": setFlash((f) => f + 1); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useAg.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire,
      bus: s.bus, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useAg.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useAg.getState().setLives(n),
      onCheckpoint: (stage, phase) => useAg.getState().checkpoint(stage, phase),
      onTotals: (t, b, sec, riders) => useAg.getState().addTotals(t, b, sec, riders),
    });
    g.touchMode = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useAg.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useAg.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ bus: s.bus, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useAg.getState(); resumed.current = s.phase > 0; g.stage = s.stage; g.phaseI = s.phase; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useAg.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useAg.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useAg.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.cityDef.band); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this job", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "arsenal", label: "Garage and arsenal", onSelect: () => { home(); setSheet("garage"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useAg.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#2AD8FF"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const myBus = carOf(save.bus);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;

  return (
    <div className={`ag-root ${touchDevice ? "ag-touch" : ""}`} data-slug={slug}>
      <style>{RR_CSS}</style>
      <div ref={host} className="ag-stage" />

      {screen === "home" && (
        <div className="ag-ui">
          <div className="ag-home">
            <div className="ag-col">
              <div className="ag-logo" aria-label="Afterglow Drive"><span className="a">Afterglow</span><span className="b">Drive</span><div className="ag-bar" /></div>
              <p className="ag-tag">Night drives · Big air · Neon diamonds</p>
            </div>
            <div className="ag-col">
              <StageCard plan={plan} phase={save.phase} />
              <div className="ag-w flex items-center justify-between gap-2 px-1">
                <span className="ag-pill ag-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="ag-pill ag-glass max-w-[44%] truncate"><Car className="size-4 shrink-0" stroke="#FFD23A" /><span className="truncate">{myBus.name}</span></span>
                <span className="ag-pill ag-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="ag-btn ag-cta ag-w py-4 text-xl" onClick={play} disabled={!gameReady}>
                <CarFront className="size-7" /> <span className="ag-display text-2xl">{save.phase > 0 ? "Resume the night" : save.stage === 1 ? "Start the night" : "Next night"}</span>
              </button>
              <div className="ag-w grid grid-cols-4 gap-2">
                <button type="button" className="ag-btn ag-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("garage"); }}><Car className="size-5" stroke="#FFD23A" />Garage</button>
                <button type="button" className="ag-btn ag-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("arsenal"); }}><Crosshair className="size-5" stroke="#FF7A3A" />Arsenal</button>
                <button type="button" className="ag-btn ag-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("cities"); }}><Building2 className="size-5" stroke="#FFD23A" />Cities</button>
                <button type="button" className="ag-btn ag-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#7AD8FF" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`ag-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="ag-flash" />}
          {flash > 0 && <div key={`cam${flash}`} className="ag-snap" />}
          {hud.boss && <div className="ag-lightbar ag-keep"><i /><i /></div>}
          <div className="ag-tl">
            <div className="ag-stat ag-glass edge">
              <div className="ag-row"><Car className="size-4 shrink-0" stroke="#FFD23A" strokeWidth={2.6} /><div className="ag-hb hp"><i className={lowHp ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="ag-row"><Wind className="size-4 shrink-0" stroke="#7AFFD8" strokeWidth={2.6} /><div className="ag-hb nos"><i style={{ width: `${hud.nitro * 100}%` }} /></div></div>
              <div className="ag-lives">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="ag-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="ag-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,196,140,.18)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ag-tc">
            <div className="ag-obj ag-glass edge">
              <p className="t"><b>{hud.remix ? "Remix" : "Stage"} {hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage}</b> · Job {hud.phase}/{hud.phases} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${Math.min(1, hud.prog) * 100}%` }} /></div>
            </div>
            {hud.timer > 0 && hud.kind === "express" && <span className={`ag-timer ${hud.timer < 10 ? "hot" : ""}`}><Timer className="size-4" />{Math.ceil(hud.timer)}s</span>}
            {hud.boss && <div className="ag-boss ag-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span>{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {!hud.boss && hud.target && <div className="ag-boss tgt ag-glass"><Target className="size-4 shrink-0" stroke="#FF7AC8" /><span>{hud.target.name}</span><div className="bar"><i style={{ width: `${hud.target.hp * 100}%` }} /></div></div>}

          </div>
          <div className="ag-tr">
            <span className="ag-pill ag-glass"><CoinIcon />{coins.toLocaleString()}</span>
            <span className="ag-ride"><Car className="size-3.5 shrink-0" />{hud.rideName}</span>
            {hud.combo >= 5 && <span key={hud.combo} className="ag-combo">×{hud.combo}</span>}
          </div>
          <div className={`ag-speed ag-glass ${hud.nitroOn ? "nos" : ""}`}><b>{hud.speed}</b><small>KM/H</small></div>
          {hud.dock && playing && <div className={`ag-dock ${hud.dock.ok ? "ok" : ""}`}>{hud.kind === "trap" ? <Gauge className="size-4 shrink-0" /> : <Wind className="size-4 shrink-0" />}<span>{hud.dock.text}</span><span className="m"><i style={{ width: `${hud.dock.k * 100}%` }} /></span></div>}
          <AnimatePresence mode="wait">{radio && playing && <motion.div key={radio.id} className="ag-radio ag-glass" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}><b><Radio className="mr-1 inline size-3" />DISPATCH</b>{radio.text}</motion.div>}</AnimatePresence>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          {(
            <div className="ag-pad">
              <button type="button" className={`ag-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
              <button type="button" aria-label="Swap bomb" className="ag-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
              <button type="button" aria-label="Look back" className={`ag-look ${look ? "on" : ""}`}
                onPointerDown={(e) => { e.stopPropagation(); setLook(true); if (gameRef.current) gameRef.current.lookBack = true; }}
                onPointerUp={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }} onPointerLeave={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }}><Eye className="size-5" /></button>
              <ActBtn cls="ag-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => { const g = gameRef.current; if (g) dropBomb(g); }}><BombIcon id={hud.bomb} size={30} /></ActBtn>
              {!save.autoFire && <ActBtn cls="ag-fire" label="FIRE" c1="#FF5A1F" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-9" strokeWidth={2.4} /></ActBtn>}
              <ActBtn cls="ag-horn" label="HORN" c1="#2A6AFF" onDown={() => gameRef.current?.honk()}><Megaphone className="size-7" strokeWidth={2.4} /></ActBtn>
              <ActBtn cls="ag-brake" label="BRAKE" c1="#6A5A4A" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.4} /></ActBtn>
              <ActBtn cls="ag-nitro" label="NITRO" c1="#00B8A0" off={hud.nitro < 0.03 && !hud.powers.some((p) => p.id === "nitro")} onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Wind className="size-10" strokeWidth={2.4} /></ActBtn>
            </div>
          )}
          {!touchDevice && playing && keysHint && <div className="ag-keys ag-glass">WASD drive · Space brake · Shift nitro · H horn · Q bomb · X swap · J or mouse fire · C look back · Esc pause</div>}
        </div>
      )}

      <AnimatePresence mode="wait">
        {banner && (
          <motion.div key={banner.id} className="ag-banner" initial={{ opacity: 0, x: -60, skewX: -12 }} animate={{ opacity: 1, x: 0, skewX: 0 }} exit={{ opacity: 0, x: 60, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
            <span className="ag-shine" />
            <div className="relative px-6 py-2"><span className="ag-strip" /><p className="ag-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p></div>
            {banner.sub && <p className="ag-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait">{toast && <motion.div key={toast.id} className="ag-toast ag-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="ag-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="ag-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="ag-display text-2xl">{sheet === "garage" ? "Your garage" : sheet === "arsenal" ? "Arsenal" : sheet === "cities" ? "The twelve cities" : "How to play"}</p>
                <button type="button" aria-label="Close" className="ag-btn ag-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="ag-scroll">
                {sheet === "garage" && <Garage onChange={refreshGear} />}
                {sheet === "arsenal" && <Arsenal onChange={refreshGear} />}
                {sheet === "cities" && <Cities stage={save.stage} />}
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

/** a thumb button: down / up callbacks; NITRO, BRAKE and FIRE keep going while held; BOMB shows its recharge */
function ActBtn({ cls, label, c1, off, cnt, charge = -1, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; charge?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`ag-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {charge >= 0 && <svg className="chg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${Math.min(1, charge) * 116} 200`} /></svg>}
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}

/** the floating steering stick: put a thumb anywhere on the left and slide; the gas is on by itself, pull down to reverse */
function Joystick({ game, on }: { game: React.RefObject<Game | null>; on: boolean }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null);
  const end = () => { id.current = null; setSt(null); game.current?.setAxis(0, 0); };
  return (
    <div className="ag-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); game.current?.setAxis(0.0001, 0); }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, d = Math.hypot(dx, dy), l = Math.min(56, d) / (d || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        game.current?.setAxis(Math.max(-1, Math.min(1, dx / 46)) || 0.0001, -Math.max(-1, Math.min(1, dy / 46)));
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : on ? <span className="ghost"><Move className="size-6" /><span>STEER</span></span> : null}
    </div>
  );
}

function StageCard({ plan, phase }: { plan: StagePlan; phase: number }) {
  return (
    <div className="ag-card ag-glass edge ag-w">
      <div className="flex items-center justify-between gap-2">
        <span className="ag-kicker truncate"><Building2 className="size-3.5" />{plan.city.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold text-[#f2e4d4]">{stageLabel(plan.n)} · {plan.phases.length} jobs</span>
      </div>
      <p className="ag-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#ffb27a]">Crew: {plan.gangName} · Boss: {plan.boss.name}</p>
      <div className="ag-zs">{plan.phases.map((r, i) => <span key={i} className={`ag-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold text-[#ffb27a]">Resume: job {phase + 1} · {plan.phases[phase]?.title}</p>}
      <div className="ag-prog"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="ag-meter">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Garage({ onChange }: { onChange: () => void }) {
  const s = useAg();
  return (
    <div>
      <p className="mb-1 text-xs font-bold text-[#8ec8ff]">Every car has a roof gun that aims by itself. Light cars steer sharper, heavy ones take more hits, hypercars are the fastest of all.</p>
      {CARS.map((b) => {
        const owned = s.buses.includes(b.id), on = s.bus === b.id, r = RIDE_OF[b.kind], info = CAR_INFO[b.kind];
        return (
          <div key={b.id} className={`ag-item ${on ? "sel" : ""}`}>
            <div className="ag-ic wide"><CarArt b={b} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{b.name}</p><p className="text-xs text-[#8ec8ff]">{b.blurb}</p>
              <div className="ag-stats"><span>{Math.round(r.top * 3.6 * 1.32)} km/h nitro</span><span>{info.L.toFixed(1)} m</span>{r.mg ? <span>Heavy gun</span> : null}</div>
              <Meter label="Armor" v={r.hp / 3800} /><Meter label="Speed" v={(r.top - 38) / 30} /><Meter label="Grip" v={(r.grip - 8.5) / 4} />
            </div>
            {owned ? <button type="button" disabled={on} className="ag-btn ag-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useCar(b.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Drive"}</button>
              : <button type="button" disabled={s.coins < b.price} className="ag-btn ag-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyCar(b.id)) { sfx("buy"); onChange(); } }}>{s.coins < b.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{b.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#dde8f6]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)}</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  armor: <Shield className="size-7" stroke="#2AD8FF" />, engine: <Gauge className="size-7" stroke="#FF6A7A" />, nitro: <Wind className="size-7" stroke="#7AFFD8" />, power: <Target className="size-7" stroke="#FF8A4A" />,
  rate: <Crosshair className="size-7" stroke="#FFD23A" />, belt: <Bomb className="size-7" stroke="#FF5A3A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Arsenal({ onChange }: { onChange: () => void }) {
  const s = useAg();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`ag-item ${on ? "sel" : ""}`}>
      <div className="ag-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p>{line && <p className="text-xs text-[#ffb27a]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="ag-btn ag-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="ag-btn ag-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="ag-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`ag-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon g={g} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="ag-stats"><span>Power {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Blast</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.chain ? <span>Chains</span> : null}{g.air > 1.5 ? <span>Anti-air</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#ffb27a]">You carry every bomb kind you own and swap between them on the run; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="ag-stats"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span><span>Recharge {b.cd}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="ag-item">
          <div className="ag-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs text-[#ffb27a]">{u.blurb}</p><div className="ag-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="ag-btn ag-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="ag-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6A7A" />Auto-fire (your gun shoots the nearest threat by itself)</span><input type="checkbox" className="size-5 accent-[#ff5a1f]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#f2e4d4]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.takedowns.toLocaleString()} takedowns · {s.bosses} bosses</p>
    </div>
  );
}

function CityThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const t = CITIES[index], L = lightFor(t, t.moods[Math.min(1, t.moods.length - 1)]), W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.75);
    g.addColorStop(0, L.sky[0]); g.addColorStop(0.6, L.sky[1]); g.addColorStop(1, L.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the land beyond
    c.fillStyle = t.edge === "mesa" ? "#c86a3a" : t.edge === "peaks" ? "#e8eef6" : t.edge === "hills" ? "#4a8a4a" : t.edge === "sea" ? t.water : "#3a4060";
    if (t.edge === "peaks") { c.beginPath(); c.moveTo(0, 72); for (let x = 0; x <= W; x += 20) { c.lineTo(x + 10, 40 + ((x * 7 + index * 13) % 22)); c.lineTo(x + 20, 72); } c.fill(); }
    else if (t.edge === "mesa") { for (let k = 0; k < 4; k++) c.fillRect(k * 46 - 6, 52 + (k % 2) * 6, 36, 30); }
    else if (t.edge === "hills") { c.beginPath(); c.moveTo(0, 74); for (let x = 0; x <= W; x += 10) c.lineTo(x, 60 + Math.sin(x * 0.05 + index) * 8); c.lineTo(W, 80); c.lineTo(0, 80); c.fill(); }
    else if (t.edge === "sea") c.fillRect(0, 70, W, 14);
    // the skyline
    const h0 = t.height[0], h1 = t.height[1];
    for (let k = 0; k < 13; k++) {
      const w = 9 + ((k * 7 + index * 3) % 8), x = k * 12.5 - 2, hh = 14 + ((k * 37 + index * 11) % 40) * ((h1 - h0) / 140 + 0.4) * (1 - Math.abs(k - 6) / 9);
      c.fillStyle = t.walls[k % t.walls.length]; c.fillRect(x, 84 - hh, w, hh);
      c.fillStyle = L.night > 0.4 ? t.win : t.glass; c.globalAlpha = L.night > 0.4 ? 0.9 : 0.5;
      for (let y = 84 - hh + 3; y < 82; y += 5) for (let q = x + 2; q < x + w - 2; q += 3.5) if ((q * 13 + y * 7) % 5 > 1.4) c.fillRect(q, y, 1.6, 2);
      c.globalAlpha = 1;
    }
    // the road and a sports car racing along it
    c.fillStyle = t.road; c.fillRect(0, 84, W, H - 84); c.fillStyle = "#f2f2ea"; for (let x = 0; x < W; x += 16) c.fillRect(x, 98, 8, 1.6);
    c.fillStyle = "#1e3a58"; c.beginPath(); c.roundRect(70, 82, 20, 7, 3); c.fill();
    c.fillStyle = "#ff3a4a"; c.beginPath(); c.roundRect(56, 87, 48, 8, 3); c.fill();
    c.fillStyle = "#16181e"; c.fillRect(57, 84.5, 10, 1.4);
    c.fillStyle = L.night > 0.4 ? "rgba(122,74,255,.55)" : "rgba(0,0,0,.25)"; c.fillRect(58, 96, 44, 1.6);
    c.fillStyle = "#16181e"; c.beginPath(); c.arc(66, 95, 3.4, 0, 7); c.arc(94, 95, 3.4, 0, 7); c.fill(); c.fillStyle = "#fff4c0"; c.fillRect(101, 88.5, 3, 1.6);
  }, [index]);
  return <canvas ref={ref} />;
}
function Cities({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_CITY);
  return (
    <div>
      <div className="ag-cities">
        {CITIES.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_CITY, stage - 1 - i * STAGES_PER_CITY)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`ag-city ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <CityThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold text-[#f2e4d4]">{done}/{STAGES_PER_CITY} · {t.gang}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#f2e4d4]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix runs never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix routes.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] text-[#f6ece2]">
      {[
        [<CarFront key="i" className="size-5" stroke="#FFD23A" />, "You drive sports cars through a living city. The gas is on by itself: steer with the left thumb (W A S D or the arrows), pull down to reverse, BRAKE (Space) to slow and NITRO (Shift) for a burst. R puts you back on the road."],
        [<Wind key="i" className="size-5" stroke="#C07AFF" />, "Stunt Show: hit the glowing ramps fast. Big air scores, and over about 80 km/h the car barrel-rolls in the air for a big bonus (twice over 120). Neon Drift: hold BRAKE and steer at speed to slide."],
        [<Camera key="i" className="size-5" stroke="#FF5AD8" />, "Neon Race: drive into the pink start ring and the clock starts; blast through every gate. Diamond Run: sweep up the glowing diamond trails, five in a row. Light Speed: each pink gate wants a top speed."],
        [<Megaphone key="i" className="size-5" stroke="#5A8AFF" />, "HORN (H) makes the traffic ahead pull over. Traffic Weave pays for close passes at speed and for every checkpoint, but each crash costs you."],
        [<Crosshair key="i" className="size-5" stroke="#FF7A3A" />, "Your roof gun aims at the nearest gang car and fires by itself (turn AUTO off to fire yourself). BOMB throws, drops or calls in your chosen bomb; the swap chip (X) changes the kind. Bombs recharge."],
        [<TrainFront key="i" className="size-5" stroke="#FF9A4A" />, "Every night is a run of long jobs: Diamond Run, the Stunt Show, Neon Race, Neon Drift, Light Speed, Night Traffic, Neon Gangs, Midnight Chase, the Gang Convoy, the Drone Swarm, the Runaway Train — and a boss."],
        [<Wrench key="i" className="size-5" stroke="#2AD8FF" />, "Grab coins, diamonds, hearts, repair kits, bomb crates and power-ups: shield, coin magnet, double damage, rapid fire, endless nitro and the Golden Barrage. Drive through the car wash (the blue ring on the radar) to fix your car. Coins buy cars, roof guns, bombs and upgrades."],
        [<Skull key="i" className="size-5" stroke="#FF4A5A" />, "Red rings on the road mean a heavy hit is about to land: get out! You're saved at the start of every job, and the next job and the next stage start by themselves. After 1200 stages, remix runs never end."],
      ].map(([i, t], k) => <div key={k} className="ag-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="ag-btn ag-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="ag-btn ag-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`ag-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="ag-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Drive", phone: <><div className="ag-demo"><Pad c="#1A7AFF" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#6A5A4A" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#00B8A0" label="NITRO"><Wind className="size-7" /></Pad></div><p>The gas is on by itself. Steer with a thumb on the left and pull down to reverse. BRAKE slows you down; NITRO gives a big burst of speed.</p></>, web: <><div className="ag-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /><Key k="Shift" wide /></div><p>W A S D drive. Space brakes, Shift fires the nitro, R puts you back on the road.</p></> },
  { title: "Drift", phone: <><div className="ag-demo"><Pad c="#6A5A4A" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#9A5AFF" label="STEER"><Move className="size-7" /></Pad></div><p>At speed, hold BRAKE and steer: the tail swings out and you slide. Keep sliding to stack the multiplier up to x8.</p></>, web: <><div className="ag-demo"><Key k="Space" wide /><Key k="A" /><Key k="D" /></div><p>At speed, hold Space and steer with A or D to slide. Keep sliding to stack the multiplier up to x8.</p></> },
  { title: "Ramps, rolls and races", phone: <><div className="ag-demo"><Pad c="#FF3AB0" label="NITRO"><Wind className="size-7" /></Pad><Pad c="#2A6AFF" label="HORN"><Megaphone className="size-7" /></Pad></div><p>Hit the glowing ramps fast and the car barrel-rolls through the air. A pink ring starts a neon race. HORN makes the traffic ahead pull over.</p></>, web: <><div className="ag-demo"><Key k="Shift" wide /><Key k="H" /></div><p>Hit the glowing ramps fast (hold Shift for nitro) and the car barrel-rolls through the air. A pink ring starts a neon race. H sounds the horn.</p></> },
  { title: "Roof gun and bombs", phone: <><div className="ag-demo"><Pad c="#FF5A3A" label="BOMB"><Bomb className="size-7" /></Pad><Pad c="#1a2440" label="SWAP"><Repeat className="size-6" /></Pad><Pad c="#FF5A1F" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>Your roof gun aims and fires at the crews by itself (AUTO). BOMB uses your bomb and SWAP changes the kind. Turn AUTO off to fire with FIRE.</p></>, web: <><div className="ag-demo"><Key k="Q" /><Key k="X" /><Key k="J" /><Key k="Mouse" wide /></div><p>Your roof gun aims and fires by itself. Q (or right-click) uses your bomb and X swaps the kind. With auto-fire off, hold J or the left mouse button to fire.</p></> },
  { title: "Jobs", phone: <><p>Follow the arrow and the radar for each job. The car wash (blue ring) repairs your car. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#2AD8FF" />LOOK BACK shows what&apos;s chasing you. You&apos;re saved at every job.</p></>, web: <><p>Follow the arrow and the radar for each job. The car wash (blue ring) repairs your car. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#2AD8FF" />Hold C to look back. Esc pauses. You&apos;re saved at every job.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="ag-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="ag-tutcard ag-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="ag-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="ag-tabs m-0 p-1"><button type="button" className={`ag-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`ag-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="ag-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="ag-tutbody">{phone ? st.phone : st.web}</div>
        <div className="ag-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="ag-btn ag-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="ag-btn ag-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="ag-btn ag-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's ride!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
