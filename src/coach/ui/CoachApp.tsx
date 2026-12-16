"use client";
// Cliffhanger Coach: the screens around the road — the home over a live coastal road (your coach cruises with riders
// aboard behind the route card: the stage, the region, its legs and boss, where you left off), the HUD (coach health,
// hearts and the three drop pips, power-up rings, the leg card with its stops, the next stop and how far, riders
// aboard and who gets off next, the rush-hour clock, the boss bar, coins and the combo, the speed and the riders'
// comfort meter; stop signs, rider badges, health bars and pop-ups are drawn by the game), the cab controls (a steering
// wheel on the left; GAS, BRAKE, HORN, BOMB with a swap chip and FIRE when auto-fire is off on the right), the banners
// that say "Stage … started!" and every leg with no pages in between, the Garage, the Workshop (turrets, bombs,
// upgrades), the twelve regions, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Crosshair, Gauge, Skull, Clover, Target, Coins, Rocket, Repeat, Sparkles, Hand, Users, Timer,
  Banana, Droplets, CloudLightning, Plane, Activity, Disc3, Link2, Hourglass, CircleDot, CakeSlice, Paintbrush, Snowflake, Star, BusFront, Map as MapIcon, MapPin, Megaphone, Mountain, Route, Flag, Ticket,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, stageLabel, stageMinutes, LEG_INFO, BOSS_NAME, DESIGNED_STAGES, type StagePlan } from "../stages";
import { REGIONS, lightFor, MOOD_NAME } from "../regions";
import { BOMBS, COACHES, GUNS, MAX_UP, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, coachOf, type Coach, type GunId, type PowerId, type UpgradeId, type BombId } from "../gear";
import { useCoach, useCoachHydrated, MAX_LIVES, START_LIVES } from "../save";
import { COACH_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { COACH_CSS } from "./styles";

type Sheet = "" | "garage" | "workshop" | "regions" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number; ticket?: boolean }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#D8961A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8 13.6 10.2 17.2 10.6 14.5 13 15.2 16.6 12 14.8 8.8 16.6 9.5 13 6.8 10.6 10.4 10.2Z" fill="#FFF3B0" stroke="#A86A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF3A5A" : "rgba(140,230,255,.18)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** a side view of a coach in its paint, with a few riders up top */
function CoachArt({ c, w = 96 }: { c: Coach; w?: number }) {
  const hover = c.style === "hover", heads = ["#f8d4b8", "#c88a5a", "#e8b890", "#7a4a32"];
  return (
    <svg width={w} height={w * 0.55} viewBox="0 0 120 66" aria-hidden="true">
      <ellipse cx="60" cy="61" rx="54" ry="3.5" fill={hover ? "rgba(90,216,255,.45)" : "rgba(0,0,0,.4)"} />
      {c.style === "trolley" && <><rect x="10" y="6" width="100" height="4" rx="2" fill={c.trim} /><path d="M60 6 L76 -2" stroke="#3a3e48" strokeWidth="1.6" /></>}
      {c.style === "safari" && <path d="M14 22 Q14 8 30 8 L90 8 Q106 8 106 22" stroke="#3a4a2a" strokeWidth="3" fill="none" />}
      {c.style === "alpine" && <path d="M10 22 L10 12 Q60 2 110 12 L110 22" stroke={c.trim} strokeWidth="2.4" fill="none" />}
      {[22, 38, 54, 70, 86].map((x, i) => <g key={x}><rect x={x - 5} y="15" width="10" height="7" rx="2" fill={c.seat} /><circle cx={x} cy="12" r="3.6" fill={heads[i % 4]} /><rect x={x - 3.5} y="13.5" width="7" height="5" rx="2" fill={["#ff6b4a", "#38c8ff", "#ffd23a", "#3affb0", "#c07aff"][i]} /></g>)}
      <rect x="8" y="20" width="104" height="5" rx="2.5" fill={c.trim} />
      <rect x="6" y="24" width="108" height="26" rx="7" fill={c.body} stroke="rgba(0,0,0,.3)" strokeWidth="1" />
      <rect x="12" y="28" width="78" height="10" rx="2.5" fill="#bfe8ff" opacity=".92" />
      {[28, 44, 60, 76].map((x) => <rect key={x} x={x} y="28" width="1.6" height="10" fill={c.body} />)}
      <rect x="95" y="28" width="13" height="18" rx="2.5" fill="#bfe8ff" opacity=".92" />
      <rect x="6" y="41" width="108" height="3.4" fill={c.stripe} />
      {c.style === "party" && [16, 34, 52, 70, 88].map((x, i) => <circle key={x} cx={x} cy="46.5" r="1.8" fill={["#ff3ab0", "#3affb0", "#ffd23a", "#38c8ff", "#ff6b4a"][i]} />)}
      {c.style === "armor" && <><rect x="10" y="44" width="40" height="5" rx="1.5" fill="#5a6070" /><rect x="56" y="44" width="34" height="5" rx="1.5" fill="#5a6070" /></>}
      <rect x="108" y="30" width="5" height="4" rx="1.4" fill="#fff6dc" /><rect x="6" y="30" width="4" height="4" rx="1.4" fill="#ff2a3a" />
      {hover ? <rect x="18" y="52" width="84" height="4" rx="2" fill="#5ad8ff" opacity=".9" /> : <>
        <circle cx="28" cy="51" r="7.5" fill="#15171c" /><circle cx="28" cy="51" r="3.4" fill="#c8ccd4" />
        <circle cx="92" cy="51" r="7.5" fill="#15171c" /><circle cx="92" cy="51" r="3.4" fill="#c8ccd4" /></>}
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  belt: <Link2 className="size-4" stroke={POWER_COLOR.belt} strokeWidth={2.6} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, slowmo: <Hourglass className="size-4" stroke={POWER_COLOR.slowmo} strokeWidth={2.6} />,
  double: <Coins className="size-4" stroke={POWER_COLOR.double} strokeWidth={2.6} />, rapid: <Crosshair className="size-4" stroke={POWER_COLOR.rapid} strokeWidth={2.6} />,
};
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const c = { width: size, height: size, stroke: bombOf(id).color, strokeWidth: 2.4 };
  switch (id) {
    case "banana": return <Banana {...c} />;
    case "glue": return <Droplets {...c} />;
    case "firework": return <Sparkles {...c} />;
    case "thunder": return <CloudLightning {...c} />;
    case "airdrop": return <Plane {...c} />;
    default: return <Bomb {...c} />;
  }
}
function GunIcon({ id, color, size = 30 }: { id: GunId; color: string; size?: number }) {
  const c = { width: size, height: size, stroke: color, strokeWidth: 2.4 };
  switch (id) {
    case "bubble": return <CircleDot {...c} />;
    case "pie": return <CakeSlice {...c} />;
    case "paint": return <Paintbrush {...c} />;
    case "rocket": return <Rocket {...c} />;
    case "zap": return <Zap {...c} />;
    case "snow": return <Snowflake {...c} />;
    case "star": return <Star {...c} />;
    default: return <Crosshair {...c} />;
  }
}

export default function CoachApp({ slug }: { slug: string; title: string }) {
  const ready = useCoachHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useCoach();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const resumed = useRef(false);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 18000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners wait for each other so "Stage cleared!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2300, ticket = false) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms, ticket }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#e6f8ff") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2000); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Paving the cliff road"); void audio.preload(UI_SOUNDS); void audio.preload(COACH_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${stageLabel(e.n)}` : `${stageLabel(e.n)} started!`, `${e.route} · ${e.region} · ${e.mood} · ${e.legs} legs`, "#FFD23A", 3000, true);
        break;
      }
      case "leg": say(`Leg ${e.no}/${e.of}: ${e.title}`, e.hint, e.color, 3000); break;
      case "legDone": say("Leg complete!", `${"★".repeat(e.stars)}${"☆".repeat(3 - e.stars)} · +${e.coins.toLocaleString()} coins · next leg rolling`, "#3AFFB0", 2300); break;
      case "stageDone": {
        say(`${stageLabel(e.n)} cleared!`, `${e.route} · +${e.coins.toLocaleString()} coins · next route coming up`, "#FFD23A", 3200, true);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("coach_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "stop": toastIt(`Stop ${e.label}: ${e.off} off · ${e.on} on${e.coins ? ` · +${e.coins.toLocaleString()}` : ""}`, "#3AFFB0"); break;
      case "dropped": toastIt(`${e.who} flew overboard!`, "#FF8A9A"); break;
      case "stolen": setHurt((h) => h + 1); toastIt(`A Rascal snatched a ${e.who}!`, "#FF8A9A"); break;
      case "back": toastIt(`${e.who} climbed back aboard!`, "#3AFFB0"); break;
      case "missed": toastIt(`Missed stop ${e.label}! Riders moved to the next one`, "#FFB02A"); break;
      case "heart": setHurt((h) => h + 1); if (e.lives > 0) say("Ouch!", `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · drive gently`, "#FF5A6A", 1800); break;
      case "fail": say("Out of hearts!", "This leg starts again from its first stop", "#FF5A6A", 2400); break;
      case "boss": say(`${e.name}!`, "The turret fires by itself · bombs drop behind · dodge the red rings", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} defeated!`, "The Grand Terminal is open ahead", "#FFD23A", 3000); break;
      case "warn": toastIt(e.text, "#FF9AA8"); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "takedown": if (e.combo > 0 && e.combo % 8 === 0) toastIt(`Combo ×${e.combo}!`, "#FFD23A"); break;
      case "toast": toastIt(e.text, e.color); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useCoach.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, leg: s.leg, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire, autoGas: s.autoGas,
      coach: s.coach, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useCoach.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useCoach.getState().setLives(n),
      onCheckpoint: (stage, leg) => useCoach.getState().checkpoint(stage, leg),
      onTotals: (d, dr, km, b, sec) => useCoach.getState().addTotals(d, dr, km, b, sec),
    });
    gameRef.current = g;
    g.load(s.stage, s.leg, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useCoach.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.music.pause(); } else { g.start(); g.music.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useCoach.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ coach: s.coach, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire, autoGas: s.autoGas });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useCoach.getState(); resumed.current = s.leg > 0; g.stage = s.stage; g.legI = s.leg; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useCoach.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useCoach.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useCoach.getState(); g.lives = Math.max(1, s.lives); g.load(s.stage, s.leg, "attract"); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this leg", onSelect: () => gameRef.current?.restartLeg() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "garage", label: "Garage and workshop", onSelect: () => { home(); setSheet("workshop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useCoach.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#38C8FF"); }, [refreshGear, toastIt]);
  const toggleGas = useCallback(() => { const s = useCoach.getState(); s.setAutoGas(!s.autoGas); refreshGear(); sfx("tap"); toastIt(!s.autoGas ? "Auto-gas on: the coach cruises by itself" : "Auto-gas off", "#38C8FF"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode === "intro" || hud.mode === "stageEnd" || hud.cine);
  const coach = coachOf(save.coach);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;
  const stress = hud ? hud.stress : 0;
  const calm = stress < 0.45 ? { t: "Riders calm", c: "#3AFFB0" } : stress < 0.75 ? { t: "Wobbly!", c: "#FFD23A" } : { t: "Hold on!", c: "#FF4A5A" };
  const nextDot = hud ? hud.stopDots.findIndex((d) => !d.done) : -1;

  return (
    <div className="cc-root" data-slug={slug}>
      <style>{COACH_CSS}</style>
      <div ref={host} className="cc-stage" />

      {screen === "home" && (
        <div className="cc-ui">
          <div className="cc-home">
            <div className="cc-col">
              <div className="cc-logo" aria-label="Cliffhanger Coach"><span className="a">Cliffhanger</span><span className="b">Coach</span><div className="road" /></div>
              <p className="cc-tag">Open-top bus driving 3D · Don&apos;t spill your riders!</p>
            </div>
            <div className="cc-col">
              <StageCard plan={plan} leg={save.leg} />
              <div className="cc-w flex items-center justify-between gap-2 px-1">
                <span className="cc-pill cc-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="cc-pill cc-glass max-w-[46%] truncate"><BusFront className="size-4 shrink-0" stroke="#FFD23A" /><span className="truncate">{coach.name}</span></span>
                <span className="cc-pill cc-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="cc-btn cc-cta cc-w py-4" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="cc-display text-[26px]">{save.leg > 0 ? "Resume the route" : save.stage === 1 ? "Start driving" : "Next route"}</span>
              </button>
              <div className="cc-w grid grid-cols-4 gap-2">
                <button type="button" className="cc-btn cc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("garage"); }}><BusFront className="size-5" stroke="#FFD23A" />Garage</button>
                <button type="button" className="cc-btn cc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("workshop"); }}><Crosshair className="size-5" stroke="#FF6B4A" />Workshop</button>
                <button type="button" className="cc-btn cc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("regions"); }}><MapIcon className="size-5" stroke="#3AFFB0" />Regions</button>
                <button type="button" className="cc-btn cc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#38C8FF" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`cc-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="cc-flash cc-keep" />}
          <div className="cc-tl">
            <div className="cc-stat cc-glass edge">
              <div className="cc-row"><Shield className="size-4 shrink-0" stroke="#3AFFB0" strokeWidth={2.6} /><div className="cc-hb"><i className={lowHp ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="cc-hearts">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
              <div className="cc-drops" title="Three riders overboard cost a heart"><Users className="size-3.5" stroke="#bfe6f5" />{[0, 1, 2].map((i) => <i key={i} className={i < hud.drops ? "on" : ""} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="cc-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="cc-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(140,230,255,.18)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="cc-tc">
            <div className="cc-obj cc-glass edge">
              <p className="t"><b>{hud.label}</b> · Leg {hud.leg}/{hud.legs} · {hud.legTitle}</p>
              <div className="l">
                <span className="flex min-w-0 items-center gap-1.5 truncate"><MapPin className="size-4 shrink-0" stroke={hud.nextStop === 0 ? "#FFD23A" : "#3AFFB0"} />{hud.boss ? "Beat the boss!" : hud.nextStop < 0 ? "Drive on" : hud.nextStop === 0 ? `Grand Terminal · ${hud.stopDist} m` : `Stop ${hud.nextStop} · ${hud.stopDist} m`}</span>
                <span className="flex shrink-0 items-center gap-1"><Users className="size-4" stroke="#FFD23A" />{hud.aboard}/{hud.seats}{hud.getOff > 0 && <small className="ml-1 text-[11px] font-bold text-[#3AFFB0]">{hud.getOff} off</small>}</span>
              </div>
              {hud.stopDots.length > 0 && <div className="cc-dots">{hud.stopDots.map((d, i) => <i key={i} className={d.done ? "on" : i === nextDot ? "next" : ""} />)}</div>}
            </div>
            {hud.boss && <div className="cc-boss cc-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span className="truncate">{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            <div className="cc-chipline">
              {hud.timer > 0 && <span className={`cc-timer ${hud.timer < 15 ? "hot" : ""}`}><Timer className="size-4" />{Math.floor(hud.timer / 60)}:{String(Math.floor(hud.timer % 60)).padStart(2, "0")}</span>}
              {hud.docking ? <span className="cc-hint"><Users className="size-3.5" />Riders hopping on and off…</span>
                : hud.stopDist >= 0 && hud.stopDist < 90 && !hud.boss ? <span className="cc-hint warm"><MapPin className="size-3.5" />Slow down · stop in the green bay</span>
                  : hud.reverse ? <span className="cc-hint warm">Reversing</span> : null}
            </div>
          </div>
          <div className="cc-tr">
            <span className="cc-pill cc-glass"><CoinIcon />{coins.toLocaleString()}</span>
            {hud.combo >= 3 && <span key={hud.combo} className="cc-combo">×{hud.combo}</span>}
          </div>
          <div className="cc-chips">
            <button type="button" className={`cc-chip ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO FIRE {save.autoFire ? "ON" : "OFF"}</button>
            <button type="button" className={`cc-chip ${save.autoGas ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleGas(); }}>AUTO GAS {save.autoGas ? "ON" : "OFF"}</button>
          </div>
          <div className="cc-meter cc-glass">
            <div className="spd"><b>{hud.speed}</b><small>KM/H</small></div>
            <div className="cc-calm"><small style={{ color: calm.c }}>{calm.t}</small><div className="m"><i style={{ width: `${clamp(stress, 0.04, 1) * 100}%`, background: calm.c }} /></div></div>
          </div>
          {touchDevice && <Wheel game={gameRef} />}
          <div className="cc-pad">
            <button type="button" aria-label="Swap bomb" className="cc-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
            <ActBtn cls="cc-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => gameRef.current?.act.dropBomb()}><BombIcon id={hud.bomb} size={30} /></ActBtn>
            <ActBtn cls="cc-horn" label="HORN" c1="#ffb02a" onDown={() => gameRef.current?.horn()}><Megaphone className="size-6" strokeWidth={2.4} /></ActBtn>
            {!save.autoFire && <ActBtn cls="cc-fire" label="FIRE" c1="#ff3a5a" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-8" strokeWidth={2.4} /></ActBtn>}
            <Pedal cls="cc-brake" label="BRAKE" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.6} /></Pedal>
            <Pedal cls="cc-gas" label="GAS" onDown={() => { if (gameRef.current) gameRef.current.gasHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.gasHeld = false; }}><Gauge className="size-8" strokeWidth={2.6} /></Pedal>
          </div>
          {!touchDevice && playing && keysHint && <div className="cc-keys cc-glass">Arrows / WASD drive · Space brake (hold to reverse) · Q bomb · X swap · H horn · F fire · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="cc-banner" initial={{ opacity: 0, y: -30, scale: 0.7, rotate: -4 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }} exit={{ opacity: 0, y: 20, scale: 0.9 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
            {banner.ticket ? <div className="cc-ticket"><p className="cc-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p></div> : <p className="cc-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>}
            {banner.sub && <p className="cc-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="cc-toast cc-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="cc-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="cc-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="cc-display text-[28px]">{sheet === "garage" ? "Garage" : sheet === "workshop" ? "Workshop" : sheet === "regions" ? "The twelve regions" : "How to play"}</p>
                <button type="button" aria-label="Close" className="cc-btn cc-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="cc-scroll">
                {sheet === "garage" && <Garage onChange={refreshGear} />}
                {sheet === "workshop" && <Workshop onChange={refreshGear} />}
                {sheet === "regions" && <Regions stage={save.stage} />}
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

/** keep the thumb's moves on this control; some browsers refuse a pointer that has already lifted, which must never block the control */
function capture(e: React.PointerEvent<HTMLElement>) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is gone: nothing to keep */ } }

/** a round thumb button; BOMB shows its recharge ring and count */
function ActBtn({ cls, label, c1, off, cnt, charge = -1, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; charge?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`cc-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {charge >= 0 && <svg className="chg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" strokeDasharray={`${Math.min(1, charge) * 116} 200`} /></svg>}
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}
/** a pedal: held down while the thumb stays on it */
function Pedal({ cls, label, onDown, onUp, children }: { cls: string; label: string; onDown: () => void; onUp: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp(); };
  return (
    <button type="button" aria-label={label} className={`cc-pedal ${cls} ${on ? "on" : ""}`}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {children}<small>{label}</small>
    </button>
  );
}
/** the steering wheel: put a thumb on it and turn it like a real wheel (or slide sideways); it springs back when let go */
function Wheel({ game }: { game: React.RefObject<Game | null> }) {
  const [rot, setRot] = useState(0);
  const [held, setHeld] = useState(false);
  const st = useRef<{ id: number; cx: number; cy: number; last: number; x0: number; r: number } | null>(null);
  const apply = (deg: number) => { const d = clamp(deg, -140, 140); setRot(d); game.current?.setSteer(d / 110); return d; };
  const end = () => { st.current = null; setHeld(false); setRot(0); game.current?.setSteer(0); };
  return (
    <div className="cc-wheel" role="slider" aria-label="Steering wheel" aria-valuenow={Math.round(rot)} aria-valuemin={-140} aria-valuemax={140}
      onPointerDown={(e) => {
        if (st.current) return; capture(e);
        const r = e.currentTarget.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        st.current = { id: e.pointerId, cx, cy, last: Math.atan2(e.clientY - cy, e.clientX - cx), x0: e.clientX, r: rot }; setHeld(true);
      }}
      onPointerMove={(e) => {
        const s = st.current; if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.cx, dy = e.clientY - s.cy;
        if (Math.hypot(dx, dy) < 22) { s.r = apply(s.r + (e.clientX - s.x0) * 1.4); s.x0 = e.clientX; return; }
        const a = Math.atan2(dy, dx); let d = a - s.last; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; s.last = a; s.x0 = e.clientX;
        s.r = apply(s.r + (d * 180) / Math.PI);
      }}
      onPointerUp={end} onPointerCancel={end}>
      <svg className={`w ${held ? "" : "free"}`} viewBox="0 0 160 160" style={{ transform: `rotate(${rot}deg)` }} aria-hidden="true">
        <defs>
          <radialGradient id="ccw-r" cx="40%" cy="30%" r="80%"><stop offset="0" stopColor="#4a5664" /><stop offset=".6" stopColor="#1e2630" /><stop offset="1" stopColor="#0c1218" /></radialGradient>
          <radialGradient id="ccw-h" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#ffd88a" /><stop offset="1" stopColor="#ff6b4a" /></radialGradient>
        </defs>
        <circle cx="80" cy="80" r="74" fill="rgba(8,30,42,.35)" />
        <circle cx="80" cy="80" r="66" fill="none" stroke="url(#ccw-r)" strokeWidth="16" />
        <circle cx="80" cy="80" r="66" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2" strokeDasharray="5 9" />
        <path d="M80 80 L22 92 M80 80 L138 92 M80 80 L80 142" stroke="#26303a" strokeWidth="13" strokeLinecap="round" />
        <circle cx="80" cy="80" r="24" fill="url(#ccw-h)" stroke="#0b2230" strokeWidth="3" />
        <path d="M70 76h20v10H70z" fill="#0b2230" opacity=".5" rx="2" />
        <rect x="74" y="12" width="12" height="10" rx="3" fill="#ffd23a" />
      </svg>
      <small>STEER</small>
    </div>
  );
}

function StageCard({ plan, leg }: { plan: StagePlan; leg: number }) {
  return (
    <div className="cc-card cc-glass edge cc-w">
      <div className="flex items-center justify-between gap-2">
        <span className="cc-kicker truncate"><Mountain className="size-3.5" />{plan.region.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-bold text-[#d8f4ff]">{stageLabel(plan.n)} · ~{stageMinutes(plan)} min</span>
      </div>
      <p className="cc-display mt-1.5 truncate text-[25px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#9fd8ee]">{MOOD_NAME[plan.mood]} · {plan.legs.length} legs · Boss: {BOSS_NAME[plan.region.boss]}</p>
      <div className="cc-legs">{plan.legs.map((l, i) => <span key={i} className={`cc-leg ${i < leg ? "done" : i === leg ? "now" : ""} ${l.kind === "boss" ? "boss" : ""}`}>{i < leg ? <Check className="size-3" /> : null}{LEG_INFO[l.kind].title}</span>)}</div>
      {leg > 0 && <p className="mt-2 text-xs font-bold text-[#ffb04a]">Resume: leg {leg + 1} · {plan.legs[leg]?.title}</p>}
      <div className="cc-prog"><i style={{ width: `${(leg / plan.legs.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="cc-mtr">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Garage({ onChange }: { onChange: () => void }) {
  const s = useCoach();
  return (
    <div>
      {COACHES.map((c) => {
        const owned = s.coaches.includes(c.id), on = s.coach === c.id;
        return (
          <div key={c.id} className={`cc-item ${on ? "sel" : ""}`}>
            <div className="cc-ic wide"><CoachArt c={c} w={92} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{c.name}</p><p className="text-xs text-[#9fd8ee]">{c.blurb}</p>
              <div className="flex flex-wrap gap-x-3"><Meter label="Seats" v={c.rows / 7} /><Meter label="Speed" v={(c.top - 17) / 10} /><Meter label="Grip" v={(c.grip - 0.85) / 0.45} /><Meter label="Armor" v={c.armor / 2.4} /></div>
            </div>
            {owned ? <button type="button" disabled={on} className="cc-btn cc-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useCoach(c.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Drive"}</button>
              : <button type="button" disabled={s.coins < c.price} className="cc-btn cc-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyCoach(c.id)) { sfx("buy"); onChange(); } }}>{s.coins < c.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{c.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#d8f4ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)}</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  grip: <Hand className="size-7" stroke="#3AFFB0" />, springs: <Activity className="size-7" stroke="#38C8FF" />, engine: <Gauge className="size-7" stroke="#FF6B4A" />, brakes: <Disc3 className="size-7" stroke="#FF8A9A" />,
  armor: <Shield className="size-7" stroke="#7AD8FF" />, power: <Target className="size-7" stroke="#FFB02A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Workshop({ onChange }: { onChange: () => void }) {
  const s = useCoach();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`cc-item ${on ? "sel" : ""}`}>
      <div className="cc-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-bold">{name}</p>{line && <p className="text-xs text-[#9fd8ee]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="cc-btn cc-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="cc-btn cc-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="cc-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`cc-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t === "guns" ? "Roof turrets" : t === "bombs" ? "Bombs" : "Upgrades"}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon id={g.id} color={g.color} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="cc-stats"><span>Power {g.dmg}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Splash</span> : null}{g.home ? <span>Homing</span> : null}{g.chain ? <span>Chains</span> : null}{g.stun ? <span>Stuns</span> : null}{g.slow ? <span>Slows</span> : null}{g.beam ? <span>Beam</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#9fd8ee]">You carry every bomb kind you own and swap between them on the road; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="cc-stats"><span>Power {b.dmg}</span><span>Area {b.radius} m</span><span>Recharge {b.recharge}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="cc-item">
          <div className="cc-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-bold">{u.name}</p><p className="text-xs text-[#9fd8ee]">{u.blurb}</p><div className="cc-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="cc-btn cc-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="cc-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6B4A" />Auto-fire (the roof turret shoots the nearest Rascal by itself)</span><input type="checkbox" className="size-5 accent-[#ff6b4a]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <label className="cc-switch"><span className="flex items-center gap-2"><Gauge className="size-5" stroke="#3AFFB0" />Auto-gas (the coach cruises by itself; you steer and brake)</span><input type="checkbox" className="size-5 accent-[#3affb0]" checked={s.autoGas} onChange={(e) => { s.setAutoGas(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#d8f4ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.delivered.toLocaleString()} riders delivered · {s.bosses} bosses</p>
    </div>
  );
}

function RegionThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = REGIONS[index], L = lightFor(r, r.moods[Math.min(2, r.moods.length - 1)]), W = 176, H = 121; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.7);
    g.addColorStop(0, L.sky[0]); g.addColorStop(0.6, L.sky[1]); g.addColorStop(1, L.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the far shapes on the horizon
    const hz = 62;
    c.fillStyle = r.farColor2; c.beginPath(); c.moveTo(0, hz);
    for (let x = 0; x <= W; x += 8) {
      const k = x / W, n = Math.sin(k * 9 + index) * 0.5 + Math.sin(k * 23 + index * 2) * 0.25;
      const h = r.far === "mesas" || r.far === "terraces" ? (Math.sin(k * 6 + index) > 0 ? 22 : 8) : r.far === "skyline" ? 10 + ((x * 13 + index * 7) % 26) : r.far === "dunes" ? 8 + n * 6 : r.far === "floating" ? 0 : 16 + n * 16;
      c.lineTo(x, hz - Math.max(0, h));
    }
    c.lineTo(W, hz); c.fill();
    if (r.far === "floating") for (let k = 0; k < 4; k++) { c.fillStyle = r.farColor; c.beginPath(); c.ellipse(20 + k * 44, 30 + (k % 2) * 12, 16, 6, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = r.grass; c.fillRect(6 + k * 44, 24 + (k % 2) * 12, 28, 4); }
    if (r.snow && (r.far === "snowpeaks" || r.far === "glaciers")) { c.fillStyle = "#f4f8ff"; for (let x = 10; x < W; x += 34) { c.beginPath(); c.moveTo(x, hz - 26); c.lineTo(x + 7, hz - 16); c.lineTo(x - 7, hz - 16); c.fill(); } }
    // the floor: sea, lava, cloud sea or valley
    c.fillStyle = r.floor === "dry" ? r.grass2 : r.water[1]; c.fillRect(0, hz, W, H - hz);
    if (r.floor !== "dry") { c.fillStyle = r.water[0]; c.globalAlpha = 0.5; c.fillRect(0, hz + 14, W, H); c.globalAlpha = 1; }
    // the cliff and the winding road
    c.fillStyle = r.rock; c.beginPath(); c.moveTo(W, hz - 4); c.bezierCurveTo(W * 0.7, hz + 2, W * 0.55, H * 0.75, W * 0.38, H); c.lineTo(W, H); c.fill();
    c.fillStyle = r.grass; c.beginPath(); c.moveTo(W, hz - 2); c.bezierCurveTo(W * 0.78, hz + 4, W * 0.66, H * 0.7, W * 0.56, H); c.lineTo(W, H); c.fill();
    c.strokeStyle = r.asphalt; c.lineWidth = 12; c.beginPath(); c.moveTo(W * 0.98, hz + 4); c.bezierCurveTo(W * 0.62, hz + 18, W * 0.95, H * 0.7, W * 0.62, H + 4); c.stroke();
    c.strokeStyle = r.line; c.lineWidth = 1.4; c.setLineDash([5, 5]); c.stroke(); c.setLineDash([]);
    // a tiny red coach
    c.fillStyle = "#ff5a3a"; c.fillRect(W * 0.72, H * 0.6, 16, 7); c.fillStyle = "#fff4e0"; c.fillRect(W * 0.72, H * 0.6 - 2, 16, 2);
  }, [index]);
  return <canvas ref={ref} />;
}
function Regions({ stage }: { stage: number }) {
  const cur = (Math.min(stage, DESIGNED_STAGES) - 1) % REGIONS.length;
  return (
    <div>
      <div className="cc-regions">
        {REGIONS.map((r, i) => {
          const lock = stage <= i && stage <= DESIGNED_STAGES;
          return (
            <div key={r.id} className={`cc-region ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <RegionThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{r.name}</p><p className="truncate text-[11px] font-bold text-[#bfe6f5]">{lock ? `Opens at stage ${i + 1}` : r.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#d8f4ff]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix routes never end.` : `The route visits every region in turn. Clear all ${DESIGNED_STAGES} stages for endless remix routes.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] font-semibold text-[#e6f8ff]">
      {[
        [<Route key="i" className="size-5" stroke="#3AFFB0" />, "Drive the open-top coach along cliff roads, stop in the glowing green bay at each numbered stop, and riders hop on and off. A green badge over a rider means they get off at the next stop."],
        [<Users key="i" className="size-5" stroke="#FFD23A" />, "Your riders sit on the open deck: hard bends, hard braking, crashes, bumps and jumps throw them about. Watch the comfort meter and the red ! over their heads. Three riders overboard cost a heart; stop next to a rider lying on the road and they climb back on."],
        [<Gauge key="i" className="size-5" stroke="#FF6B4A" />, "Phone: turn the steering wheel on the left, hold GAS and BRAKE on the right. Hold BRAKE when stopped to reverse into a stop you overshot. HORN moves slow cars aside and scares animals off the road. Computer: arrows or W A S D, Space to brake."],
        [<Crosshair key="i" className="size-5" stroke="#FF5A6A" />, "Road Rascals try to snatch your riders: hook buggies pull alongside, claw drones hover above, ram bikes shove you and goo vans spill slippery goo. Your roof turret fires by itself; BOMB drops banana peels, boom bombs, glue and more, and the swap chip changes the kind."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Smooth rides tip more (three stars). Sweep up coin lines, crates, hearts and power-ups: seatbelts, coin magnet, bumper bubble, slow-mo, double fares and turret overdrive. Coins buy coaches, turrets, bombs and upgrades."],
        [<Flag key="i" className="size-5" stroke="#38C8FF" />, "Every stage is a route of legs through one of twelve regions and ends with a boss chase into the Grand Terminal. The next leg and the next stage start by themselves, you're saved at the start of every leg, and after 1200 stages the remix routes never end."],
      ].map(([i, t], k) => <div key={k} className="cc-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="cc-btn cc-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="cc-btn cc-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`cc-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="cc-dpad" style={{ ["--b1" as string]: c }}>{children}<small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Drive the coach", phone: <><div className="cc-demo"><Pad c="#26303a" label="WHEEL"><Disc3 className="size-7" /></Pad><Pad c="#e8453a" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#22c46a" label="GAS"><Gauge className="size-7" /></Pad></div><p>Turn the steering wheel with your left thumb. Hold GAS to go and BRAKE to slow down. The coach follows the road by itself; steer to change lanes and pass slow cars.</p></>, web: <><div className="cc-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /></div><p>W / up for gas, S / down or Space to brake, A D or the arrows to steer. The coach follows the road by itself; steer to change lanes and pass slow cars.</p></> },
  { title: "Don't spill anyone", phone: <><div className="cc-demo"><Pad c="#ffb02a" label="SLOW IN"><Users className="size-7" /></Pad><Pad c="#3affb0" label="STOP"><MapPin className="size-7" /></Pad></div><p>Riders stand up and wobble in sharp bends, hard stops and bumps. Brake before a bend, not in it. Stop in the green bay at each stop: riders hop on and off by themselves.</p></>, web: <><div className="cc-demo"><Key k="S" /><Key k="Space" wide /></div><p>Riders stand up and wobble in sharp bends, hard stops and bumps. Brake before a bend, not in it. Stop in the green bay at each stop; hold brake while stopped to back up.</p></> },
  { title: "Turret and bombs", phone: <><div className="cc-demo"><Pad c="#ff5a3a" label="BOMB"><Bomb className="size-7" /></Pad><Pad c="#1d5a72" label="SWAP"><Repeat className="size-6" /></Pad><Pad c="#ffb02a" label="HORN"><Megaphone className="size-7" /></Pad></div><p>The roof turret shoots Road Rascals by itself. BOMB drops your bomb behind the coach and SWAP changes the kind. HORN pushes slow cars aside and scares animals away.</p></>, web: <><div className="cc-demo"><Key k="Q" /><Key k="X" /><Key k="H" /><Key k="F" /></div><p>The roof turret shoots Road Rascals by itself (F fires when auto-fire is off). Q drops a bomb behind you, X swaps the kind, H honks the horn.</p></> },
  { title: "Routes and stages", phone: <><p>Each stage is a long route of legs ending in a boss chase and the Grand Terminal. The next leg starts by itself and you&apos;re saved at every leg.</p><p className="flex items-center gap-2"><Ticket className="size-5" stroke="#FFD23A" />Red rings on the road mean something heavy is about to land: change lanes!</p></>, web: <><p>Each stage is a long route of legs ending in a boss chase and the Grand Terminal. The next leg starts by itself and you&apos;re saved at every leg.</p><p className="flex items-center gap-2"><Ticket className="size-5" stroke="#FFD23A" />Red rings on the road mean something heavy is about to land: change lanes! Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="cc-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="cc-tutcard cc-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="cc-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="cc-tabs m-0 p-1"><button type="button" className={`cc-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`cc-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="cc-display mt-3 text-[28px] leading-tight">{st.title}</p>
        <div className="cc-tutbody">{phone ? st.phone : st.web}</div>
        <div className="cc-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="cc-btn cc-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="cc-btn cc-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="cc-btn cc-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "All aboard!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
