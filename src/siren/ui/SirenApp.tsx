"use client";
// Siren Strike: the screens around the city — the home over a live city (your car cruises with its lights on behind
// the operation card: the stage's name, the city, its missions and boss, where you left off), the HUD (armor, nitro and
// hearts, power-up rings, the mission card and its progress, the timer, the boss's or the target's bar, coins and the
// combo; the radar, markers, health bars and pop-ups are drawn by the game), the thumb controls (a floating steering
// stick on the left with the gas on by itself; NITRO, BOMB with a swap chip, BRAKE / DRIFT, FIRE when auto-fire is off
// and LOOK BACK on the right), dispatch radio lines, the banners that say "Stage … started!" and every mission with no
// pages in between, the Garage, the Arsenal (guns, bombs, upgrades), the twelve cities, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Move, Crosshair, Gauge, Skull, Clover, Target, Coins, Flame, Car, Building2, Rocket, Repeat, Eye, Siren, Radio, Users, Timer, Sparkles, Hand, Wind } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { dropBomb } from "../combat";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan, type PhaseKind } from "../stages";
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, lightFor } from "../cities";
import { BOMBS, GUNS, MAX_UP, RIDES, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, rideOf, type Gun, type PowerId, type UpgradeId, type Ride, type BombId } from "../gear";
import { useSiren, useSirenHydrated, MAX_LIVES, START_LIVES } from "../save";
import { SIREN_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { SirenMusic } from "../music";
import { SIREN_CSS } from "./styles";

type Sheet = "" | "garage" | "arsenal" | "cities" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#D8961A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8 13.6 10.2 17.2 10.6 14.5 13 15.2 16.6 12 14.8 8.8 16.6 9.5 13 6.8 10.6 10.4 10.2Z" fill="#FFF3B0" stroke="#A86A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF2D4A" : "rgba(122,170,255,.18)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** a side view of a pursuit car in its paint */
function RideArt({ r, w = 84 }: { r: Ride; w?: number }) {
  const low = r.shape === "super" || r.shape === "hyper" || r.shape === "gt", tall = r.shape === "suv" || r.shape === "armored";
  const roof = low ? 17 : tall ? 9 : 13, base = tall ? 33 : 34;
  return (
    <svg width={w} height={w * 0.5} viewBox="0 0 100 50" aria-hidden="true">
      <ellipse cx="50" cy="45" rx="44" ry="3.5" fill="rgba(0,0,0,.45)" />
      <path d={`M6 ${base} Q6 ${base - 9} 16 ${base - 11} L30 ${roof + 10} Q36 ${roof} 48 ${roof} L64 ${roof} Q72 ${roof} 78 ${roof + 10} L90 ${base - 10} Q96 ${base - 8} 95 ${base} L95 ${base + 4} L6 ${base + 4}Z`} fill={r.body} stroke="rgba(0,0,0,.35)" strokeWidth="1" />
      <path d={`M33 ${roof + 10} Q38 ${roof + 2} 48 ${roof + 2} L62 ${roof + 2} Q69 ${roof + 2} 74 ${roof + 10}Z`} fill={r.glass} />
      <rect x="8" y={base - 2} width="86" height="3.4" rx="1.6" fill={r.trim} />
      {r.shape === "muscle" && <rect x="10" y={base - 8} width="80" height="2.4" fill={r.trim} />}
      <rect x="45" y={roof - 3.5} width="7" height="3.5" rx="1.2" fill="#FF2D4A" /><rect x="52" y={roof - 3.5} width="7" height="3.5" rx="1.2" fill="#2A7BFF" />
      <circle cx="25" cy={base + 4} r="7" fill="#15171c" /><circle cx="25" cy={base + 4} r="3.3" fill="#c8ccd4" />
      <circle cx="77" cy={base + 4} r="7" fill="#15171c" /><circle cx="77" cy={base + 4} r="3.3" fill="#c8ccd4" />
      <rect x="90" y={base - 7} width="5" height="2.6" rx="1" fill="#fff6dc" /><rect x="6" y={base - 7} width="4" height="2.6" rx="1" fill="#ff2a3a" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  rage: <Flame className="size-4" fill={POWER_COLOR.rage} stroke="none" />, rapid: <Crosshair className="size-4" stroke={POWER_COLOR.rapid} strokeWidth={2.6} />,
  nitro: <Wind className="size-4" stroke={POWER_COLOR.nitro} strokeWidth={2.6} />, super: <Zap className="size-4" fill={POWER_COLOR.super} stroke="none" />,
};
const KIND_COLOR: Partial<Record<PhaseKind, string>> = { boss: "#FF4A5A", pursuit: "#FF7AC8", convoy: "#FFB02A", rescue: "#3AFF8A", response: "#FFE04A", defend: "#FFB02A", raid: "#FF8A4A", evidence: "#FFD23A", defuse: "#FF5A5A", air: "#7AD8FF", sweep: "#38E8FF" };
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const b = bombOf(id), c = { className: "", width: size, height: size, stroke: b.color, strokeWidth: 2.4 };
  switch (id) {
    case "emp": return <Zap {...c} />;
    case "shock": return <Repeat {...c} />;
    case "flame": return <Flame {...c} />;
    case "airstrike": return <Rocket {...c} />;
    case "spikes": return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M2 17h20M4 17l2-6 2 6M9 17l2-6 2 6M14 17l2-6 2 6M19 17l1-3" stroke={b.color} strokeWidth="2.2" fill="none" strokeLinejoin="round" strokeLinecap="round" /></svg>;
    default: return <Bomb {...c} />;
  }
}
function GunIcon({ g, size = 30 }: { g: Gun; size?: number }) {
  const c = { width: size, height: size, stroke: g.color, strokeWidth: 2.4 };
  return g.chain ? <Zap {...c} /> : g.beam ? <Sparkles {...c} /> : g.home > 1 ? <Rocket {...c} /> : g.pellets > 1 ? <Wind {...c} /> : <Crosshair {...c} />;
}

export default function SirenApp({ slug }: { slug: string; title: string }) {
  const ready = useSirenHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useSiren();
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
  const toastIt = useCallback((text: string, color = "#eef3ff") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Lighting up the city"); void audio.preload(UI_SOUNDS); void audio.preload(SIREN_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<SirenMusic | null>(null);
  useEffect(() => { const m = new SirenMusic(); music.current = m; m.menu(stagePlan(useSiren.getState().stage).city.band); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const c = g.cityDef, kind = g.phase.kind, boss = kind === "boss", hot = kind === "pursuit" || kind === "defend" || kind === "response";
    music.current?.play({ band: c.band, bpm: c.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : hot ? 4 : 0), root: c.root + ((g.stage * 5 + g.phaseI * 2) % 7) - 3, seed: g.stage * 211 + g.phaseI * 37, heat: boss ? 2 : 1 });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${stageLabel(e.n)}` : `${stageLabel(e.n)} started!`, `${e.name} · ${e.city} · ${e.phases} missions`, "#38E8FF", 3000);
        break;
      }
      case "phase": tune(); say(`Mission ${e.no}/${e.of}`, `${e.title} · ${e.district}`, KIND_COLOR[e.kind] ?? "#FFE04A", 2800); break;
      case "phaseDone": say("Mission complete!", `+${e.coins.toLocaleString()} coins · next mission rolling`, "#3AFF8A", 2200); break;
      case "stageDone": {
        say(`${stageLabel(e.n)} cleared!`, `${e.name} · +${e.coins.toLocaleString()} coins · next operation coming up`, "#FFD23A", 3200);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("siren_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "wrecked": setHurt((h) => h + 1); say("Wrecked!", e.out ? "Out of hearts · the mission starts again" : `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · back on the road`, "#FF4A5A", 2200); break;
      case "boss": say(`${e.name}!`, "Watch the red rings · bombs and nitro rams hit hardest", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} destroyed!`, "The gang is on the run!", "#FFD23A", 3000); break;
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
    const s = useSiren.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire,
      ride: s.ride, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useSiren.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useSiren.getState().setLives(n),
      onCheckpoint: (stage, phase) => useSiren.getState().checkpoint(stage, phase),
      onTotals: (t, b, sec) => useSiren.getState().addTotals(t, b, sec),
    });
    g.touchMode = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useSiren.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useSiren.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ ride: s.ride, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useSiren.getState(); resumed.current = s.phase > 0; g.stage = s.stage; g.phaseI = s.phase; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useSiren.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useSiren.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useSiren.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.cityDef.band); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this mission", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "garage", label: "Garage and arsenal", onSelect: () => { home(); setSheet("arsenal"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useSiren.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#38E8FF"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const ride = rideOf(save.ride);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;

  return (
    <div className={`ss-root ${touchDevice ? "ss-touch" : ""}`} data-slug={slug}>
      <style>{SIREN_CSS}</style>
      <div ref={host} className="ss-stage" />

      {screen === "home" && (
        <div className="ss-ui">
          <div className="ss-home">
            <div className="ss-col">
              <div className="ss-logo" aria-label="Siren Strike"><span className="a">Siren</span><span className="b">Strike</span><div className="ss-bar"><i /><i /></div></div>
              <p className="ss-tag">Police chase 3D · Take back the streets</p>
            </div>
            <div className="ss-col">
              <StageCard plan={plan} phase={save.phase} />
              <div className="ss-w flex items-center justify-between gap-2 px-1">
                <span className="ss-pill ss-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="ss-pill ss-glass max-w-[44%] truncate"><Car className="size-4 shrink-0" stroke="#38E8FF" /><span className="truncate">{ride.name}</span></span>
                <span className="ss-pill ss-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="ss-btn ss-cta ss-w py-4 text-xl" onClick={play} disabled={!gameReady}>
                <Siren className="size-7" /> <span className="ss-display text-2xl">{save.phase > 0 ? "Resume the chase" : save.stage === 1 ? "Start patrol" : "Next operation"}</span>
              </button>
              <div className="ss-w grid grid-cols-4 gap-2">
                <button type="button" className="ss-btn ss-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("garage"); }}><Car className="size-5" stroke="#38E8FF" />Garage</button>
                <button type="button" className="ss-btn ss-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("arsenal"); }}><Crosshair className="size-5" stroke="#FF6A7A" />Arsenal</button>
                <button type="button" className="ss-btn ss-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("cities"); }}><Building2 className="size-5" stroke="#FFD23A" />Cities</button>
                <button type="button" className="ss-btn ss-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#8AB8FF" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`ss-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="ss-flash" />}
          {hud.boss && <div className="ss-lightbar ss-keep"><i /><i /></div>}
          <div className="ss-tl">
            <div className="ss-stat ss-glass edge">
              <div className="ss-row"><Shield className="size-4 shrink-0" stroke="#38E8FF" strokeWidth={2.6} /><div className="ss-hb hp"><i className={lowHp ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="ss-row"><Wind className="size-4 shrink-0" stroke="#7AFFD8" strokeWidth={2.6} /><div className="ss-hb nos"><i style={{ width: `${hud.nitro * 100}%` }} /></div></div>
              <div className="ss-lives">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="ss-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="ss-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(122,170,255,.18)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ss-tc">
            <div className="ss-obj ss-glass edge">
              <p className="t"><b>{hud.remix ? "Remix" : "Stage"} {hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage}</b> · Mission {hud.phase}/{hud.phases} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${Math.min(1, hud.prog) * 100}%` }} /></div>
            </div>
            {hud.timer > 0 && (hud.kind === "response" || hud.kind === "defuse") && <span className={`ss-timer ${hud.timer < 10 ? "hot" : ""}`}><Timer className="size-4" />{Math.ceil(hud.timer)}s</span>}
            {hud.boss && <div className="ss-boss ss-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span>{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {!hud.boss && hud.target && <div className="ss-boss tgt ss-glass"><Target className="size-4 shrink-0" stroke="#FF7AC8" /><span>{hud.target.name}</span><div className="bar"><i style={{ width: `${hud.target.hp * 100}%` }} /></div></div>}
            {hud.carry > 0 && <span className="ss-carry"><Users className="size-4" />{hud.carry} aboard · to the safe zone</span>}
          </div>
          <div className="ss-tr">
            <span className="ss-pill ss-glass"><CoinIcon />{coins.toLocaleString()}</span>
            {hud.combo >= 5 && <span key={hud.combo} className="ss-combo">×{hud.combo}</span>}
          </div>
          <div className={`ss-speed ss-glass ${hud.nitroOn ? "nos" : ""}`}><b>{hud.speed}</b><small>KM/H</small></div>
          <AnimatePresence>{radio && playing && <motion.div key={radio.id} className="ss-radio ss-glass" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}><b><Radio className="mr-1 inline size-3" />DISPATCH</b>{radio.text}</motion.div>}</AnimatePresence>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          {(
            <div className="ss-pad">
              <button type="button" className={`ss-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
              <button type="button" aria-label="Swap bomb" className="ss-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
              <button type="button" aria-label="Look back" className={`ss-look ${look ? "on" : ""}`}
                onPointerDown={(e) => { e.stopPropagation(); setLook(true); if (gameRef.current) gameRef.current.lookBack = true; }}
                onPointerUp={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }} onPointerLeave={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }}><Eye className="size-5" /></button>
              <ActBtn cls="ss-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => { const g = gameRef.current; if (g) dropBomb(g); }}><BombIcon id={hud.bomb} size={30} /></ActBtn>
              {!save.autoFire && <ActBtn cls="ss-fire" label="FIRE" c1="#FF2D4A" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-9" strokeWidth={2.4} /></ActBtn>}
              <ActBtn cls="ss-brake" label="BRAKE" c1="#5A6A8A" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.4} /></ActBtn>
              <ActBtn cls="ss-nitro" label="NITRO" c1="#00B8A0" off={hud.nitro < 0.03 && !hud.powers.some((p) => p.id === "nitro")} onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Wind className="size-10" strokeWidth={2.4} /></ActBtn>
            </div>
          )}
          {!touchDevice && playing && keysHint && <div className="ss-keys ss-glass">WASD / arrows drive · Space brake &amp; drift · Shift nitro · Q bomb · X swap · J or mouse fire · C look back · R reset · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="ss-banner" initial={{ opacity: 0, x: -60, skewX: -12 }} animate={{ opacity: 1, x: 0, skewX: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
            <span className="ss-shine" />
            <div className="relative px-6 py-2"><span className="ss-strip" /><p className="ss-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p></div>
            {banner.sub && <p className="ss-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="ss-toast ss-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="ss-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="ss-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="ss-display text-2xl">{sheet === "garage" ? "Garage" : sheet === "arsenal" ? "Arsenal" : sheet === "cities" ? "The twelve cities" : "How to play"}</p>
                <button type="button" aria-label="Close" className="ss-btn ss-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="ss-scroll">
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
    <button type="button" aria-label={label} className={`ss-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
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
    <div className="ss-joy"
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
    <div className="ss-card ss-glass edge ss-w">
      <div className="flex items-center justify-between gap-2">
        <span className="ss-kicker truncate"><Building2 className="size-3.5" />{plan.city.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold text-[#cfe2ff]">{stageLabel(plan.n)} · {plan.phases.length} missions</span>
      </div>
      <p className="ss-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#8ab8ff]">Gang: {plan.gangName} · Boss: {plan.boss.name}</p>
      <div className="ss-zs">{plan.phases.map((r, i) => <span key={i} className={`ss-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold text-[#ff8a9a]">Resume: mission {phase + 1} · {plan.phases[phase]?.title}</p>}
      <div className="ss-prog"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="ss-meter">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Garage({ onChange }: { onChange: () => void }) {
  const s = useSiren();
  return (
    <div>
      {RIDES.map((r) => {
        const owned = s.rides.includes(r.id), on = s.ride === r.id;
        return (
          <div key={r.id} className={`ss-item ${on ? "sel" : ""}`}>
            <div className="ss-ic wide"><RideArt r={r} w={80} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{r.name}</p><p className="text-xs text-[#8ab8ff]">{r.blurb}</p>
              <div className="flex flex-wrap gap-x-3"><Meter label="Speed" v={(r.top - 30) / 28} /><Meter label="Armor" v={r.hp / 1600} /><Meter label="Grip" v={(r.grip * r.turn - 16) / 15} /></div>
            </div>
            {owned ? <button type="button" disabled={on} className="ss-btn ss-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useRide(r.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Drive"}</button>
              : <button type="button" disabled={s.coins < r.price} className="ss-btn ss-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyRide(r.id)) { sfx("buy"); onChange(); } }}>{s.coins < r.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{r.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#cfe2ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)}</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  armor: <Shield className="size-7" stroke="#38E8FF" />, engine: <Gauge className="size-7" stroke="#FF6A7A" />, nitro: <Wind className="size-7" stroke="#7AFFD8" />, power: <Target className="size-7" stroke="#FF8A4A" />,
  rate: <Crosshair className="size-7" stroke="#FFD23A" />, belt: <Bomb className="size-7" stroke="#FF5A3A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Arsenal({ onChange }: { onChange: () => void }) {
  const s = useSiren();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`ss-item ${on ? "sel" : ""}`}>
      <div className="ss-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p>{line && <p className="text-xs text-[#8ab8ff]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="ss-btn ss-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="ss-btn ss-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="ss-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`ss-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t === "guns" ? "Roof guns" : t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon g={g} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="ss-stats"><span>Power {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Blast</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.chain ? <span>Chains</span> : null}{g.air > 1.5 ? <span>Anti-air</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#8ab8ff]">You carry every bomb kind you own and swap between them in the chase; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="ss-stats"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span><span>Recharge {b.cd}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="ss-item">
          <div className="ss-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs text-[#8ab8ff]">{u.blurb}</p><div className="ss-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="ss-btn ss-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="ss-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6A7A" />Auto-fire (the roof gun shoots the nearest threat by itself)</span><input type="checkbox" className="size-5 accent-[#2a7bff]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#cfe2ff]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.takedowns.toLocaleString()} takedowns · {s.bosses} bosses</p>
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
    // the road and a pursuit car's lights
    c.fillStyle = t.road; c.fillRect(0, 84, W, H - 84); c.fillStyle = "#f2f2ea"; for (let x = 0; x < W; x += 16) c.fillRect(x, 96, 8, 1.6);
    c.fillStyle = "#ff2d4a"; c.fillRect(72, 90, 6, 3); c.fillStyle = "#2a7bff"; c.fillRect(80, 90, 6, 3);
  }, [index]);
  return <canvas ref={ref} />;
}
function Cities({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_CITY);
  return (
    <div>
      <div className="ss-cities">
        {CITIES.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_CITY, stage - 1 - i * STAGES_PER_CITY)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`ss-city ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <CityThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold text-[#cfe2ff]">{done}/{STAGES_PER_CITY} · {t.gang}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#cfe2ff]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix operations never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix operations.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] text-[#dfe8ff]">
      {[
        [<Move key="i" className="size-5" stroke="#38E8FF" />, "Phone: the gas is on by itself. Put a thumb on the left and slide to steer; pull down to reverse. BRAKE stops you, and braking while you steer at speed throws the car into a drift. Computer: W A S D or the arrows, Space to brake and drift."],
        [<Crosshair key="i" className="size-5" stroke="#FF6A7A" />, "Your roof gun aims at the nearest gang car, chopper, drone, hideout or boss and fires by itself (turn AUTO off to fire yourself). BOMB throws, drops or calls in your chosen bomb; the swap chip (X) changes the kind. Bombs recharge."],
        [<Wind key="i" className="size-5" stroke="#7AFFD8" />, "NITRO (Shift) blasts you forward — and a nitro ram wrecks gang cars. Hit the ramps for big jumps. Smash through lamps, benches and hydrants; walls hurt."],
        [<Siren key="i" className="size-5" stroke="#FF2D4A" />, "Every stage is an operation of long missions in a city's districts: Gang Sweep, Hot Pursuit, Armored Convoy, Hostage Run (stop in the green ring, then drive to the blue safe zone), Code Three rings against the clock, Hold the Line at the vault, Hideout Raid, Evidence Sweep, Bomb Squad (park on each bomb), Air Raid — and a boss."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Grab coins, cash bags, hearts, repair kits, bomb crates and power-ups: shield, coin magnet, double damage, rapid fire, endless nitro and the Thunder Barrage. Coins buy cars, guns, bombs and upgrades."],
        [<Skull key="i" className="size-5" stroke="#FF4A5A" />, "Red rings on the road mean a heavy hit is about to land: get out! You're saved at the start of every mission, and the next mission and the next stage start by themselves. After 1200 stages, remix operations never end."],
      ].map(([i, t], k) => <div key={k} className="ss-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="ss-btn ss-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="ss-btn ss-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`ss-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="ss-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Drive", phone: <><div className="ss-demo"><Pad c="#2a7bff" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#5A6A8A" label="BRAKE"><Hand className="size-7" /></Pad></div><p>The gas is on by itself. Slide a thumb on the left to steer; pull it down to reverse. Hold BRAKE to stop — brake while you steer at speed to drift.</p></>, web: <><div className="ss-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /></div><p>W A S D or the arrows drive. Space brakes — brake while you steer at speed to drift. R puts you back on the road.</p></> },
  { title: "Nitro and ramps", phone: <><div className="ss-demo"><Pad c="#00B8A0" label="NITRO"><Wind className="size-7" /></Pad></div><p>Hold NITRO for a burst of speed. A nitro ram wrecks gang cars, and ramps launch you into slow-motion jumps.</p></>, web: <><div className="ss-demo"><Key k="Shift" wide /></div><p>Hold Shift for nitro. A nitro ram wrecks gang cars, and ramps launch you into slow-motion jumps.</p></> },
  { title: "Guns and bombs", phone: <><div className="ss-demo"><Pad c="#FF5A3A" label="BOMB"><Bomb className="size-7" /></Pad><Pad c="#1a2a5a" label="SWAP"><Repeat className="size-6" /></Pad><Pad c="#FF2D4A" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>The roof gun aims and fires by itself (AUTO). BOMB uses your bomb — spikes, sticky bombs, EMP and more — and SWAP changes the kind. Turn AUTO off to fire with FIRE.</p></>, web: <><div className="ss-demo"><Key k="Q" /><Key k="X" /><Key k="J" /><Key k="Mouse" wide /></div><p>The roof gun aims and fires by itself. Q (or right-click) uses your bomb and X swaps the kind. With auto-fire off, hold J or the left mouse button to fire.</p></> },
  { title: "Missions", phone: <><p>Follow the green arrow and the radar. Stop inside green rings to pick up hostages or defuse bombs. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#38E8FF" />LOOK BACK shows what&apos;s chasing you. You&apos;re saved at every mission.</p></>, web: <><p>Follow the green arrow and the radar. Stop inside green rings to pick up hostages or defuse bombs. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#38E8FF" />Hold C to look back. Esc pauses. You&apos;re saved at every mission.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="ss-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="ss-tutcard ss-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="ss-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="ss-tabs m-0 p-1"><button type="button" className={`ss-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`ss-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="ss-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="ss-tutbody">{phone ? st.phone : st.web}</div>
        <div className="ss-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="ss-btn ss-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="ss-btn ss-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="ss-btn ss-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Hit the gas!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
