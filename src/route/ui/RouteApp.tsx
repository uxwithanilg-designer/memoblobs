"use client";
// Route Rumble: the screens around the city — the home over a live city (your bus cruises its route behind the run card:
// the stage's name, the city, its jobs and boss, where you left off), the HUD (your bus's health, nitro and hearts,
// power-up rings, the passengers aboard, the bus you drive, the job card and its progress, the timetable, the boss's or
// the target's bar, coins and the combo; the radar, markers, health bars and pop-ups are drawn by the game), the stop and
// parking guide over the controls, the thumb controls (a floating steering stick on the left; BRAKE, NITRO, HORN, BOMB
// with a swap chip, FIRE when auto-fire is off and LOOK BACK), dispatch radio lines, the banners that say "Stage …
// started!" and every job with no pages in between, the Garage (nine buses), the Arsenal (roof guns, bombs, upgrades),
// the twelve cities, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Move, Crosshair, Gauge, Skull, Clover, Target, Flame, Building2, Rocket, Repeat, Eye, Radio, Timer, Sparkles, Hand, Wind, TrainFront, Bus, BusFront, Megaphone, SquareParking, Users, Droplets } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { dropBomb } from "../combat";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan, type PhaseKind } from "../stages";
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, lightFor } from "../cities";
import { BOMBS, BUSES, GUNS, MAX_UP, RIDE_OF, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, busOf, type BusDef, type Gun, type PowerId, type UpgradeId, type BombId } from "../gear";
import { CAR_INFO } from "../models";
import { useRr, useRrHydrated, MAX_LIVES, START_LIVES } from "../save";
import { RR_SOUNDS, UI_SOUNDS, sfx } from "../sound";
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
/** a bus from the side, in its livery: double-deckers are tall, bendy buses long with a joint, coaches raked */
function BusArt({ b, w = 88 }: { b: BusDef; w?: number }) {
  const k = b.kind, dbl = k === "double", artic = k === "artic", coach = k === "coach" || k === "gold", battle = k === "battle", trolley = k === "trolley", ebus = k === "ebus", shuttle = k === "shuttle";
  const L = artic ? 82 : shuttle ? 54 : 70, H = dbl ? 30 : coach ? 21 : 19, x0 = (88 - L) / 2, y0 = 40 - H, win = "#2a4a6a";
  const rows = dbl ? [y0 + 3, y0 + 16] : [y0 + 3];
  return (
    <svg width={w} height={w * 0.55} viewBox="0 0 88 48" aria-hidden="true">
      <ellipse cx="44" cy="45" rx={L / 2 + 2} ry="2.2" fill="rgba(0,0,0,.45)" />
      {trolley && <><path d={`M${x0 + L * 0.35} ${y0} L${x0 + L * 0.8} ${y0 - 9}`} stroke="#2a2e34" strokeWidth="1.6" /><path d={`M${x0 + L * 0.42} ${y0} L${x0 + L * 0.87} ${y0 - 9}`} stroke="#2a2e34" strokeWidth="1.6" /></>}
      <path d={coach ? `M${x0} ${y0 + 2}q0-2 2-2h${L - 10}q5 0 7 5l1 ${H - 5}v2h-${L}z` : `M${x0} ${y0 + 2}q0-2 2-2h${L - 4}q2 0 2 2v${H}h-${L}z`} fill={b.body} stroke="#0a1226" strokeWidth="1.2" />
      {battle && <rect x={x0 - 2} y={y0 + H - 6} width={L + 4} height="5" rx="1.5" fill="#3a3a30" />}
      <rect x={x0} y={y0 + H - 7} width={L} height="3" fill={b.trim} />
      {!dbl && <rect x={x0} y={y0 + H * 0.62} width={L} height="1.6" fill={b.trim} opacity=".8" />}
      {rows.map((y, r) => Array.from({ length: Math.floor((L - 10) / 9) }, (_, i) => <rect key={`${r}-${i}`} x={x0 + 4 + i * 9} y={y} width="7.4" height={dbl ? 8 : 9} rx="1.4" fill={win} stroke="rgba(255,255,255,.25)" strokeWidth=".6" />))}
      <rect x={x0 + L - (coach ? 9 : 7)} y={y0 + 3} width={coach ? 7 : 5.5} height={H - 9} rx="1.4" fill={win} />
      <rect x={x0 + L * 0.24} y={y0 + (dbl ? 16 : 3)} width="5" height={H - (dbl ? 20 : 8)} rx=".8" fill="#1a2a3a" stroke={b.trim} strokeWidth=".6" />
      {artic && <rect x={x0 + L * 0.5 - 2} y={y0 + 1} width="4" height={H - 2} fill="#1a1c22" />}
      {ebus && <rect x={x0 + 2} y={y0 - 2.5} width={L * 0.5} height="2.5" rx="1" fill="#18c88a" />}
      {!ebus && !trolley && <rect x={x0 + L * 0.35} y={y0 - 2.4} width={L * 0.24} height="2.4" rx="1" fill="#c8ccd2" />}
      <rect x={x0 + L - 3} y={y0 + H - 6} width="3" height="2" rx=".6" fill="#fff4c0" />
      <rect x={x0 + L - (coach ? 14 : 11)} y={y0 + 0.6} width="8" height="2.4" rx=".6" fill="#0a1226" /><rect x={x0 + L - (coach ? 13.4 : 10.4)} y={y0 + 1.2} width="6.8" height="1.2" fill="#ffb21a" />
      {[x0 + 11, artic ? x0 + L * 0.58 : -99, x0 + L - 13].filter((x) => x > 0).map((x, i) => <g key={i}><circle cx={x} cy="41" r="4.6" fill="#16181e" /><circle cx={x} cy="41" r="2" fill="#c8ccd2" /></g>)}
      {k === "gold" && <path d={`M${x0 + 6} ${y0 + H - 4.5}h${L - 14}`} stroke="#fff4c0" strokeWidth=".8" />}
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  rage: <Flame className="size-4" fill={POWER_COLOR.rage} stroke="none" />, rapid: <Crosshair className="size-4" stroke={POWER_COLOR.rapid} strokeWidth={2.6} />,
  nitro: <Wind className="size-4" stroke={POWER_COLOR.nitro} strokeWidth={2.6} />, super: <Zap className="size-4" fill={POWER_COLOR.super} stroke="none" />,
};
const KIND_COLOR: Record<PhaseKind, string> = { boss: "#FF4A5A", route: "#2AD8FF", express: "#FFE04A", park: "#FFD23A", rush: "#FF9A3A", pirates: "#FF6A4A", chase: "#FF7AC8", convoy: "#FFB02A", terminal: "#FFB21A", luggage: "#7AFF9A", drones: "#7AD8FF", train: "#FF9A4A", rescue: "#FF8A3A" };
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

export default function RouteApp({ slug }: { slug: string; title: string }) {
  const ready = useRrHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useRr();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [radio, setRadio] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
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
  useEffect(() => { loadRef.current(0.3, "Lighting up the city"); void audio.preload(UI_SOUNDS); void audio.preload(RR_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<RrMusic | null>(null);
  useEffect(() => { const m = new RrMusic(); music.current = m; m.menu(stagePlan(useRr.getState().stage).city.band); return () => { m.dispose(); music.current = null; }; }, []);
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
        say(`${stageLabel(e.n)} cleared!`, `${e.name} · +${e.coins.toLocaleString()} coins · next route coming up`, "#FFD23A", 3200);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("rr_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "wrecked": setHurt((h) => h + 1); say("Bus wrecked!", e.out ? "Out of hearts · the job starts again" : `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · a fresh bus rolls out`, "#FF4A5A", 2200); break;
      case "boss": say(`${e.name}!`, "Watch the red rings · roof gun and bombs hit hardest", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} destroyed!`, "The pirate crew is finished!", "#FFD23A", 3000); break;
      case "ridelost": setHurt((h) => h + 1); break;
      case "warn": toastIt(e.text, "#FF8A9A"); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "takedown": if (e.combo > 0 && e.combo % 10 === 0) toastIt(`Combo ×${e.combo}!`, "#FFD23A"); break;
      case "radio": { const id = Math.random(); setRadio({ id, text: e.text }); setTimeout(() => setRadio((r) => (r?.id === id ? null : r)), 4200); break; }
      case "hurt": setHurt((h) => h + 1); break;
      case "toast": toastIt(e.text, e.color); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useRr.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire,
      bus: s.bus, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useRr.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useRr.getState().setLives(n),
      onCheckpoint: (stage, phase) => useRr.getState().checkpoint(stage, phase),
      onTotals: (t, b, sec, riders) => useRr.getState().addTotals(t, b, sec, riders),
    });
    g.touchMode = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useRr.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useRr.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ bus: s.bus, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useRr.getState(); resumed.current = s.phase > 0; g.stage = s.stage; g.phaseI = s.phase; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useRr.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useRr.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useRr.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.cityDef.band); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this job", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "arsenal", label: "Garage and arsenal", onSelect: () => { home(); setSheet("garage"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useRr.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#2AD8FF"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const myBus = busOf(save.bus);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;

  return (
    <div className={`rr-root ${touchDevice ? "rr-touch" : ""}`} data-slug={slug}>
      <style>{RR_CSS}</style>
      <div ref={host} className="rr-stage" />

      {screen === "home" && (
        <div className="rr-ui">
          <div className="rr-home">
            <div className="rr-col">
              <div className="rr-logo" aria-label="Route Rumble"><span className="a">Route</span><span className="b">Rumble</span><div className="rr-bar" /></div>
              <p className="rr-tag">Drive the bus · Pick up riders · Rule the road</p>
            </div>
            <div className="rr-col">
              <StageCard plan={plan} phase={save.phase} />
              <div className="rr-w flex items-center justify-between gap-2 px-1">
                <span className="rr-pill rr-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="rr-pill rr-glass max-w-[44%] truncate"><Bus className="size-4 shrink-0" stroke="#FFD23A" /><span className="truncate">{myBus.name}</span></span>
                <span className="rr-pill rr-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="rr-btn rr-cta rr-w py-4 text-xl" onClick={play} disabled={!gameReady}>
                <BusFront className="size-7" /> <span className="rr-display text-2xl">{save.phase > 0 ? "Resume the route" : save.stage === 1 ? "Start driving" : "Next route"}</span>
              </button>
              <div className="rr-w grid grid-cols-4 gap-2">
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("garage"); }}><Bus className="size-5" stroke="#FFD23A" />Garage</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("arsenal"); }}><Crosshair className="size-5" stroke="#FF7A3A" />Arsenal</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("cities"); }}><Building2 className="size-5" stroke="#FFD23A" />Cities</button>
                <button type="button" className="rr-btn rr-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#7AD8FF" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`rr-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="rr-flash" />}
          {hud.boss && <div className="rr-lightbar rr-keep"><i /><i /></div>}
          <div className="rr-tl">
            <div className="rr-stat rr-glass edge">
              <div className="rr-row"><Bus className="size-4 shrink-0" stroke="#FFD23A" strokeWidth={2.6} /><div className="rr-hb hp"><i className={lowHp ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="rr-row"><Wind className="size-4 shrink-0" stroke="#7AFFD8" strokeWidth={2.6} /><div className="rr-hb nos"><i style={{ width: `${hud.nitro * 100}%` }} /></div></div>
              <div className="rr-lives">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="rr-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="rr-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,196,140,.18)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rr-tc">
            <div className="rr-obj rr-glass edge">
              <p className="t"><b>{hud.remix ? "Remix" : "Stage"} {hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage}</b> · Job {hud.phase}/{hud.phases} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${Math.min(1, hud.prog) * 100}%` }} /></div>
            </div>
            {hud.timer > 0 && hud.kind === "express" && <span className={`rr-timer ${hud.timer < 10 ? "hot" : ""}`}><Timer className="size-4" />{Math.ceil(hud.timer)}s</span>}
            {hud.boss && <div className="rr-boss rr-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span>{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {!hud.boss && hud.target && <div className="rr-boss tgt rr-glass"><Target className="size-4 shrink-0" stroke="#FF7AC8" /><span>{hud.target.name}</span><div className="bar"><i style={{ width: `${hud.target.hp * 100}%` }} /></div></div>}

          </div>
          <div className="rr-tr">
            <span className="rr-pill rr-glass"><CoinIcon />{coins.toLocaleString()}</span>
            <span key={hud.pax} className={`rr-carry bump ${hud.pax >= hud.seats ? "full" : ""}`} aria-label={`${hud.pax} passengers aboard`}><Users className="size-3.5 shrink-0" />{hud.pax}/{hud.seats}</span>
            <span className="rr-ride"><Bus className="size-3.5 shrink-0" />{hud.rideName}</span>
            {hud.combo >= 5 && <span key={hud.combo} className="rr-combo">×{hud.combo}</span>}
          </div>
          <div className={`rr-speed rr-glass ${hud.nitroOn ? "nos" : ""}`}><b>{hud.speed}</b><small>KM/H</small></div>
          {hud.dock && playing && <div className={`rr-dock ${hud.dock.ok ? "ok" : ""}`}>{hud.kind === "park" ? <SquareParking className="size-4 shrink-0" /> : <Users className="size-4 shrink-0" />}<span>{hud.dock.text}</span><span className="m"><i style={{ width: `${hud.dock.k * 100}%` }} /></span></div>}
          <AnimatePresence mode="wait">{radio && playing && <motion.div key={radio.id} className="rr-radio rr-glass" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}><b><Radio className="mr-1 inline size-3" />DISPATCH</b>{radio.text}</motion.div>}</AnimatePresence>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          {(
            <div className="rr-pad">
              <button type="button" className={`rr-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
              <button type="button" aria-label="Swap bomb" className="rr-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
              <button type="button" aria-label="Look back" className={`rr-look ${look ? "on" : ""}`}
                onPointerDown={(e) => { e.stopPropagation(); setLook(true); if (gameRef.current) gameRef.current.lookBack = true; }}
                onPointerUp={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }} onPointerLeave={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }}><Eye className="size-5" /></button>
              <ActBtn cls="rr-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => { const g = gameRef.current; if (g) dropBomb(g); }}><BombIcon id={hud.bomb} size={30} /></ActBtn>
              {!save.autoFire && <ActBtn cls="rr-fire" label="FIRE" c1="#FF5A1F" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-9" strokeWidth={2.4} /></ActBtn>}
              <ActBtn cls="rr-horn" label="HORN" c1="#2A6AFF" onDown={() => gameRef.current?.honk()}><Megaphone className="size-7" strokeWidth={2.4} /></ActBtn>
              <ActBtn cls="rr-brake" label="BRAKE" c1="#6A5A4A" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.4} /></ActBtn>
              <ActBtn cls="rr-nitro" label="NITRO" c1="#00B8A0" off={hud.nitro < 0.03 && !hud.powers.some((p) => p.id === "nitro")} onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Wind className="size-10" strokeWidth={2.4} /></ActBtn>
            </div>
          )}
          {!touchDevice && playing && keysHint && <div className="rr-keys rr-glass">WASD drive · Space brake · Shift nitro · H horn · Q bomb · X swap · J or mouse fire · C look back · Esc pause</div>}
        </div>
      )}

      <AnimatePresence mode="wait">
        {banner && (
          <motion.div key={banner.id} className="rr-banner" initial={{ opacity: 0, x: -60, skewX: -12 }} animate={{ opacity: 1, x: 0, skewX: 0 }} exit={{ opacity: 0, x: 60, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
            <span className="rr-shine" />
            <div className="relative px-6 py-2"><span className="rr-strip" /><p className="rr-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p></div>
            {banner.sub && <p className="rr-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait">{toast && <motion.div key={toast.id} className="rr-toast rr-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="rr-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="rr-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="rr-display text-2xl">{sheet === "garage" ? "Bus garage" : sheet === "arsenal" ? "Arsenal" : sheet === "cities" ? "The twelve cities" : "How to play"}</p>
                <button type="button" aria-label="Close" className="rr-btn rr-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="rr-scroll">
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
    <button type="button" aria-label={label} className={`rr-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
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
    <div className="rr-joy"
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
    <div className="rr-card rr-glass edge rr-w">
      <div className="flex items-center justify-between gap-2">
        <span className="rr-kicker truncate"><Building2 className="size-3.5" />{plan.city.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold text-[#f2e4d4]">{stageLabel(plan.n)} · {plan.phases.length} jobs</span>
      </div>
      <p className="rr-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#ffb27a]">Crew: {plan.gangName} · Boss: {plan.boss.name}</p>
      <div className="rr-zs">{plan.phases.map((r, i) => <span key={i} className={`rr-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold text-[#ffb27a]">Resume: job {phase + 1} · {plan.phases[phase]?.title}</p>}
      <div className="rr-prog"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="rr-meter">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Garage({ onChange }: { onChange: () => void }) {
  const s = useRr();
  return (
    <div>
      <p className="mb-1 text-xs font-bold text-[#8ec8ff]">Every bus has a roof gun. Bigger buses carry more passengers and take more hits; coaches are fastest on long roads.</p>
      {BUSES.map((b) => {
        const owned = s.buses.includes(b.id), on = s.bus === b.id, r = RIDE_OF[b.kind], info = CAR_INFO[b.kind];
        return (
          <div key={b.id} className={`rr-item ${on ? "sel" : ""}`}>
            <div className="rr-ic wide"><BusArt b={b} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{b.name}</p><p className="text-xs text-[#8ec8ff]">{b.blurb}</p>
              <div className="rr-stats"><span>{b.seats} seats</span><span>{Math.round(info.L)} m</span>{r.mg ? <span>Heavy gun</span> : null}</div>
              <Meter label="Armor" v={r.hp / 4200} /><Meter label="Speed" v={(r.top - 18) / 22} />
            </div>
            {owned ? <button type="button" disabled={on} className="rr-btn rr-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useBus(b.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Drive"}</button>
              : <button type="button" disabled={s.coins < b.price} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyBus(b.id)) { sfx("buy"); onChange(); } }}>{s.coins < b.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{b.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#dde8f6]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)} · {s.stolen.toLocaleString()} passengers carried</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  armor: <Shield className="size-7" stroke="#2AD8FF" />, engine: <Gauge className="size-7" stroke="#FF6A7A" />, nitro: <Wind className="size-7" stroke="#7AFFD8" />, power: <Target className="size-7" stroke="#FF8A4A" />,
  rate: <Crosshair className="size-7" stroke="#FFD23A" />, belt: <Bomb className="size-7" stroke="#FF5A3A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Arsenal({ onChange }: { onChange: () => void }) {
  const s = useRr();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`rr-item ${on ? "sel" : ""}`}>
      <div className="rr-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p>{line && <p className="text-xs text-[#ffb27a]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="rr-btn rr-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="rr-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`rr-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon g={g} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="rr-stats"><span>Power {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Blast</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.chain ? <span>Chains</span> : null}{g.air > 1.5 ? <span>Anti-air</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#ffb27a]">You carry every bomb kind you own and swap between them on the run; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="rr-stats"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span><span>Recharge {b.cd}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="rr-item">
          <div className="rr-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs text-[#ffb27a]">{u.blurb}</p><div className="rr-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="rr-btn rr-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="rr-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6A7A" />Auto-fire (your gun shoots the nearest threat by itself)</span><input type="checkbox" className="size-5 accent-[#ff5a1f]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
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
    // the road and a bus rolling along it
    c.fillStyle = t.road; c.fillRect(0, 84, W, H - 84); c.fillStyle = "#f2f2ea"; for (let x = 0; x < W; x += 16) c.fillRect(x, 98, 8, 1.6);
    c.fillStyle = "#ffb21a"; c.beginPath(); c.roundRect(54, 80, 52, 15, 2.5); c.fill();
    c.fillStyle = "#16408a"; c.fillRect(54, 90, 52, 2);
    c.fillStyle = L.night > 0.4 ? "#ffe8a0" : "#2a4a6a"; for (let q = 0; q < 6; q++) c.fillRect(57 + q * 7.4, 82.5, 5.6, 5);
    c.fillStyle = "#16181e"; c.beginPath(); c.arc(63, 96, 3.2, 0, 7); c.arc(97, 96, 3.2, 0, 7); c.fill(); c.fillStyle = "#fff4c0"; c.fillRect(104, 91, 2.4, 2);
  }, [index]);
  return <canvas ref={ref} />;
}
function Cities({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_CITY);
  return (
    <div>
      <div className="rr-cities">
        {CITIES.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_CITY, stage - 1 - i * STAGES_PER_CITY)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`rr-city ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <CityThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold text-[#f2e4d4]">{done}/{STAGES_PER_CITY} · {t.gang}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#f2e4d4]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix routes never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix routes.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] text-[#f6ece2]">
      {[
        [<BusFront key="i" className="size-5" stroke="#FFD23A" />, "You drive a bus through a living city. The gas is on by itself: steer with the left thumb (W A S D or the arrows), pull down to reverse, BRAKE (Space) to stop and NITRO (Shift) for a burst. R puts you back on the road."],
        [<Users key="i" className="size-5" stroke="#2AD8FF" />, "City Route: drive to each glowing bus stop, stop inside the ring and wait with the doors open while the passengers climb aboard. Every rider pays a fare; leave too early and they stay behind."],
        [<SquareParking key="i" className="size-5" stroke="#FFD23A" />, "Precision Parking: back the bus into the yellow bay between the parked cars, straight and slow, and hold still. The camera lifts over the bay so you can see the lines. Neater parking pays more."],
        [<Megaphone key="i" className="size-5" stroke="#5A8AFF" />, "HORN (H) makes the traffic ahead pull over and slow down. Rush Hour pays for close passes at speed, but every bump costs you."],
        [<Crosshair key="i" className="size-5" stroke="#FF7A3A" />, "Your roof gun aims at the nearest pirate and fires by itself (turn AUTO off to fire yourself). BOMB throws, drops or calls in your chosen bomb; the swap chip (X) changes the kind. Bombs recharge."],
        [<TrainFront key="i" className="size-5" stroke="#FF9A4A" />, "Every stage is a run of long jobs: City Route, Express Line against the timetable, Precision Parking, Rush Hour, Road Pirates, Catch the Thief, the Pirate Convoy, Hold the Terminal, Lost Luggage, the Drone Swarm, the Runaway Train, Breakdown Rescue — and a boss."],
        [<Droplets key="i" className="size-5" stroke="#2AD8FF" />, "Grab coins, suitcases, hearts, repair kits, bomb crates and power-ups: shield, coin magnet, double damage, rapid fire, endless nitro and the Golden Barrage. Drive through the bus wash (the blue ring on the radar) to fix your bus. Coins buy buses, roof guns, bombs and upgrades."],
        [<Skull key="i" className="size-5" stroke="#FF4A5A" />, "Red rings on the road mean a heavy hit is about to land: get out! You're saved at the start of every job, and the next job and the next stage start by themselves. After 1200 stages, remix routes never end."],
      ].map(([i, t], k) => <div key={k} className="rr-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="rr-btn rr-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="rr-btn rr-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`rr-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="rr-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Drive the bus", phone: <><div className="rr-demo"><Pad c="#1A7AFF" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#6A5A4A" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#00B8A0" label="NITRO"><Wind className="size-7" /></Pad></div><p>The gas is on by itself. Steer with a thumb on the left and pull down to reverse. BRAKE stops the bus; NITRO gives a burst. A bus is long: swing wide on corners!</p></>, web: <><div className="rr-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /><Key k="Shift" wide /></div><p>W A S D drive. Space brakes, Shift fires the nitro, R puts you back on the road. A bus is long: swing wide on corners!</p></> },
  { title: "Bus stops", phone: <><div className="rr-demo"><Pad c="#2AD8FF" label="STOP"><Users className="size-7" /></Pad><Pad c="#6A5A4A" label="BRAKE"><Hand className="size-7" /></Pad></div><p>Follow the arrow to the glowing ring by the stop. Brake inside it and the doors open: wait while everyone climbs aboard, then drive on to the next stop.</p></>, web: <><div className="rr-demo"><Key k="Space" wide /></div><p>Follow the arrow to the glowing ring by the stop. Brake inside it with Space and the doors open: wait while everyone climbs aboard, then drive on.</p></> },
  { title: "Parking and the horn", phone: <><div className="rr-demo"><Pad c="#FFB21A" label="BAY"><SquareParking className="size-7" /></Pad><Pad c="#2A6AFF" label="HORN"><Megaphone className="size-7" /></Pad></div><p>Back into the yellow bay straight and slow, then hold still. HORN makes the traffic ahead pull over.</p></>, web: <><div className="rr-demo"><Key k="H" /><Key k="E" /></div><p>Back into the yellow bay straight and slow, then hold still. H (or E) sounds the horn: the traffic ahead pulls over.</p></> },
  { title: "Roof gun and bombs", phone: <><div className="rr-demo"><Pad c="#FF5A3A" label="BOMB"><Bomb className="size-7" /></Pad><Pad c="#1a2440" label="SWAP"><Repeat className="size-6" /></Pad><Pad c="#FF5A1F" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>Your roof gun aims and fires at the pirates by itself (AUTO). BOMB uses your bomb and SWAP changes the kind. Turn AUTO off to fire with FIRE.</p></>, web: <><div className="rr-demo"><Key k="Q" /><Key k="X" /><Key k="J" /><Key k="Mouse" wide /></div><p>Your roof gun aims and fires by itself. Q (or right-click) uses your bomb and X swaps the kind. With auto-fire off, hold J or the left mouse button to fire.</p></> },
  { title: "Jobs", phone: <><p>Follow the arrow and the radar for each job. The bus wash (blue ring) repairs your bus. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#2AD8FF" />LOOK BACK shows what&apos;s chasing you. You&apos;re saved at every job.</p></>, web: <><p>Follow the arrow and the radar for each job. The bus wash (blue ring) repairs your bus. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#2AD8FF" />Hold C to look back. Esc pauses. You&apos;re saved at every job.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="rr-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="rr-tutcard rr-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="rr-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="rr-tabs m-0 p-1"><button type="button" className={`rr-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`rr-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="rr-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="rr-tutbody">{phone ? st.phone : st.web}</div>
        <div className="rr-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="rr-btn rr-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="rr-btn rr-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="rr-btn rr-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "All aboard!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
