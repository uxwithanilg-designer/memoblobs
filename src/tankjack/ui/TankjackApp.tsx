"use client";
// Tankjack City: the screens around the city — the home over a live city (a stolen muscle car cruises behind the heist
// card: the stage's name, the city, its jobs and boss, where you left off), the HUD (your health on foot or the ride's,
// nitro and hearts, power-up rings, wanted stars, the ride you're in, the job card and its progress, the timer, the
// boss's or the target's bar, coins and the combo; the radar, markers, health bars and pop-ups are drawn by the game),
// the thumb controls (a floating stick on the left; on foot JUMP, SPRINT and HOP IN, in a ride BRAKE / DRIFT, NITRO
// and HOP OUT, plus BOMB with a swap chip, FIRE when auto-fire is off and LOOK BACK), crew radio lines, the banners
// that say "Stage … started!" and every job with no pages in between, the Wardrobe, the Arsenal (guns, bombs,
// upgrades), the twelve cities, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Keyboard, Move, Crosshair, Gauge, Skull, Clover, Target, Coins, Flame, Car, Building2, Rocket, Repeat, Eye, Radio, Timer, Sparkles, Hand, Wind, Shirt, DoorOpen, ChevronsUp, Footprints, KeyRound, TrainFront, User } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { dropBomb } from "../combat";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan, type PhaseKind } from "../stages";
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, lightFor } from "../cities";
import { BOMBS, GUNS, MAX_UP, OUTFITS, UPGRADES, POWER_COLOR, POWER_NAME, upCost, bombOf, outfitOf, type Gun, type PowerId, type UpgradeId, type Outfit, type BombId } from "../gear";
import { useTj, useTjHydrated, MAX_LIVES, START_LIVES } from "../save";
import { TJ_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { TjMusic } from "../music";
import { TJ_CSS } from "./styles";

type Sheet = "" | "wardrobe" | "arsenal" | "cities" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#D8961A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 6.8 13.6 10.2 17.2 10.6 14.5 13 15.2 16.6 12 14.8 8.8 16.6 9.5 13 6.8 10.6 10.4 10.2Z" fill="#FFF3B0" stroke="#A86A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A3A" : "rgba(255,196,140,.18)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** you in a crew outfit, front on */
function OutfitArt({ o, w = 52 }: { o: Outfit; w?: number }) {
  return (
    <svg width={w} height={w} viewBox="0 0 48 48" aria-hidden="true">
      <ellipse cx="24" cy="45.5" rx="11" ry="2" fill="rgba(0,0,0,.45)" />
      <rect x="16.5" y="29" width="6" height="15" rx="2.6" fill={o.pants} /><rect x="25.5" y="29" width="6" height="15" rx="2.6" fill={o.pants} />
      <rect x="15.6" y="42" width="7.6" height="3" rx="1.4" fill="#f4f4f4" /><rect x="24.8" y="42" width="7.6" height="3" rx="1.4" fill="#f4f4f4" />
      <rect x="9.5" y="17" width="5.6" height="14" rx="2.6" fill={o.jacket} /><rect x="32.9" y="17" width="5.6" height="14" rx="2.6" fill={o.jacket} />
      <circle cx="12.3" cy="31.6" r="2.3" fill={o.skin} /><circle cx="35.7" cy="31.6" r="2.3" fill={o.skin} />
      <rect x="14.5" y="15" width="19" height="16" rx="5" fill={o.jacket} /><rect x="14.5" y="15" width="19" height="3" rx="1.5" fill={o.trim} />
      <rect x="23.4" y="18" width="1.2" height="12" fill="rgba(255,255,255,.55)" />
      <circle cx="24" cy="9.6" r="6.4" fill={o.skin} /><path d="M17.6 9.4a6.4 6.4 0 0 1 12.8 0v-1a6.4 5 0 0 0-12.8 0z" fill={o.hair} />
      <path d="M17.2 8.2a6.8 5.2 0 0 1 13.6 0l.2 1.2H17z" fill={o.cap} /><rect x="22" y="7.6" width="10.6" height="2" rx="1" fill={o.cap} />
    </svg>
  );
}
function StarIcon({ on, size = 15 }: { on: boolean; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.6 9.4l6.5-.8z" fill={on ? "#FFD23A" : "rgba(255,196,140,.16)"} stroke={on ? "#7a4a00" : "none"} strokeWidth="1.2" strokeLinejoin="round" /></svg>;
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  rage: <Flame className="size-4" fill={POWER_COLOR.rage} stroke="none" />, rapid: <Crosshair className="size-4" stroke={POWER_COLOR.rapid} strokeWidth={2.6} />,
  nitro: <Wind className="size-4" stroke={POWER_COLOR.nitro} strokeWidth={2.6} />, super: <Zap className="size-4" fill={POWER_COLOR.super} stroke="none" />,
};
const KIND_COLOR: Record<PhaseKind, string> = { boss: "#FF4A5A", boost: "#9DFF3A", street: "#FF7A3A", chase: "#FF7AC8", convoy: "#FFB02A", rings: "#FFE04A", defend: "#FFB02A", tankraid: "#C6E05A", cash: "#3AFF8A", air: "#7AD8FF", heat: "#5A8AFF", rail: "#FF9A4A", smash: "#FF5A1F" };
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

export default function TankjackApp({ slug }: { slug: string; title: string }) {
  const ready = useTjHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useTj();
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
  useEffect(() => { loadRef.current(0.3, "Lighting up the city"); void audio.preload(UI_SOUNDS); void audio.preload(TJ_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<TjMusic | null>(null);
  useEffect(() => { const m = new TjMusic(); music.current = m; m.menu(stagePlan(useTj.getState().stage).city.band); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const c = g.cityDef, kind = g.phase.kind, boss = kind === "boss", st = Math.floor(g.heat), hot = kind === "chase" || kind === "defend" || kind === "rings" || kind === "heat" || st >= 3;
    music.current?.play({ band: c.band, bpm: c.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : hot ? 4 : 0), root: c.root + ((g.stage * 5 + g.phaseI * 2) % 7) - 3, seed: g.stage * 211 + g.phaseI * 37 + (st >= 4 ? 7 : 0), heat: boss || st >= 4 ? 2 : 1 });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${stageLabel(e.n)}` : `${stageLabel(e.n)} started!`, `${e.name} · ${e.city} · ${e.phases} jobs`, "#9DFF3A", 3000);
        break;
      }
      case "phase": tune(); say(`Job ${e.no}/${e.of}`, `${e.title} · ${e.district}`, KIND_COLOR[e.kind] ?? "#FFE04A", 2800); break;
      case "phaseDone": say("Job done!", `+${e.coins.toLocaleString()} coins · next job rolling`, "#9DFF3A", 2200); break;
      case "stageDone": {
        say(`${stageLabel(e.n)} cleared!`, `${e.name} · +${e.coins.toLocaleString()} coins · next heist coming up`, "#FFD23A", 3200);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("tankjack_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "wrecked": setHurt((h) => h + 1); say("Wasted!", e.out ? "Out of hearts · the job starts again" : `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · back on your feet`, "#FF4A5A", 2200); break;
      case "boss": say(`${e.name}!`, "Watch the red rings · tank shells and bombs hit hardest", "#FF4A5A", 3200); break;
      case "bossDown": say(`${e.name} destroyed!`, "The rival crew is finished!", "#FFD23A", 3000); break;
      case "stars": if (e.n >= 3) tune(); if (e.n >= 4) say(`${e.n} stars!`, e.n >= 5 ? "The army is coming · hide at the paint shop" : "Army jeeps are after you", "#FF5A1F", 1800); break;
      case "stole": toastIt(e.tank ? `You hijacked a ${e.name}!` : `You stole a ${e.name}`, e.tank ? "#FFD23A" : "#C6FF3A"); break;
      case "ridelost": setHurt((h) => h + 1); toastIt(`Your ${e.name} is wrecked!`, "#FF8A6A"); break;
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
    const s = useTj.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, autoFire: s.autoFire,
      outfit: s.outfit, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useTj.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useTj.getState().setLives(n),
      onCheckpoint: (stage, phase) => useTj.getState().checkpoint(stage, phase),
      onTotals: (t, b, sec, stolen) => useTj.getState().addTotals(t, b, sec, stolen),
    });
    g.touchMode = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useTj.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useTj.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ outfit: s.outfit, gun: s.gun, bomb: s.bomb, bombKinds: [...s.bombKinds], upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useTj.getState(); resumed.current = s.phase > 0; g.stage = s.stage; g.phaseI = s.phase; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useTj.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useTj.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useTj.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.cityDef.band); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this job", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "arsenal", label: "Wardrobe and arsenal", onSelect: () => { home(); setSheet("arsenal"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useTj.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#C6FF3A"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const fit = outfitOf(save.outfit);
  const lowHp = hud ? hud.hp < 0.3 : false;
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;

  return (
    <div className={`tj-root ${touchDevice ? "tj-touch" : ""}`} data-slug={slug}>
      <style>{TJ_CSS}</style>
      <div ref={host} className="tj-stage" />

      {screen === "home" && (
        <div className="tj-ui">
          <div className="tj-home">
            <div className="tj-col">
              <div className="tj-logo" aria-label="Tankjack City"><span className="a">Tankjack</span><span className="b">City</span><div className="tj-bar" /></div>
              <p className="tj-tag">Steal cars · Hijack tanks · Own the city</p>
            </div>
            <div className="tj-col">
              <StageCard plan={plan} phase={save.phase} />
              <div className="tj-w flex items-center justify-between gap-2 px-1">
                <span className="tj-pill tj-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="tj-pill tj-glass max-w-[44%] truncate"><Shirt className="size-4 shrink-0" stroke="#C6FF3A" /><span className="truncate">{fit.name}</span></span>
                <span className="tj-pill tj-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="tj-btn tj-cta tj-w py-4 text-xl" onClick={play} disabled={!gameReady}>
                <KeyRound className="size-7" /> <span className="tj-display text-2xl">{save.phase > 0 ? "Resume the heist" : save.stage === 1 ? "Start the heist" : "Next heist"}</span>
              </button>
              <div className="tj-w grid grid-cols-4 gap-2">
                <button type="button" className="tj-btn tj-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("wardrobe"); }}><Shirt className="size-5" stroke="#C6FF3A" />Wardrobe</button>
                <button type="button" className="tj-btn tj-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("arsenal"); }}><Crosshair className="size-5" stroke="#FF7A3A" />Arsenal</button>
                <button type="button" className="tj-btn tj-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("cities"); }}><Building2 className="size-5" stroke="#FFD23A" />Cities</button>
                <button type="button" className="tj-btn tj-ghost flex-col gap-1 py-2.5 text-[12px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#FFB27A" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`tj-hud ${cine ? "cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="tj-flash" />}
          {hud.boss && <div className="tj-lightbar tj-keep"><i /><i /></div>}
          <div className="tj-tl">
            <div className="tj-stat tj-glass edge">
              {hud.foot
                ? <div className="tj-row"><User className="size-4 shrink-0" stroke="#C6FF3A" strokeWidth={2.6} /><div className="tj-hb hp"><i className={lowHp ? "low" : ""} style={{ width: `${hud.manHp * 100}%` }} /></div></div>
                : <>
                  <div className="tj-row">{hud.tank ? <Shield className="size-4 shrink-0" stroke="#FFD23A" strokeWidth={2.6} /> : <Car className="size-4 shrink-0" stroke="#C6FF3A" strokeWidth={2.6} />}<div className="tj-hb hp"><i className={lowHp ? "low" : ""} style={{ width: `${hud.rideHp * 100}%` }} /></div></div>
                  <div className="tj-row"><User className="size-3.5 shrink-0" stroke="#F2E4D4" strokeWidth={2.6} /><div className="tj-hb nos"><i style={{ width: `${hud.manHp * 100}%`, background: "linear-gradient(90deg,#d8a06a,#ffe0b8)" }} /></div></div>
                  {!hud.tank && <div className="tj-row"><Wind className="size-4 shrink-0" stroke="#7AFFD8" strokeWidth={2.6} /><div className="tj-hb nos"><i style={{ width: `${hud.nitro * 100}%` }} /></div></div>}
                </>}
              <div className="tj-lives">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="tj-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="tj-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,196,140,.18)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="tj-tc">
            <div className="tj-obj tj-glass edge">
              <p className="t"><b>{hud.remix ? "Remix" : "Stage"} {hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage}</b> · Job {hud.phase}/{hud.phases} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${Math.min(1, hud.prog) * 100}%` }} /></div>
            </div>
            {hud.timer > 0 && hud.kind === "rings" && <span className={`tj-timer ${hud.timer < 10 ? "hot" : ""}`}><Timer className="size-4" />{Math.ceil(hud.timer)}s</span>}
            {hud.boss && <div className="tj-boss tj-glass"><Skull className="size-4 shrink-0" stroke="#FF4A5A" /><span>{hud.boss.name}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {!hud.boss && hud.target && <div className="tj-boss tgt tj-glass"><Target className="size-4 shrink-0" stroke="#FF7AC8" /><span>{hud.target.name}</span><div className="bar"><i style={{ width: `${hud.target.hp * 100}%` }} /></div></div>}

          </div>
          <div className="tj-tr">
            <span className="tj-pill tj-glass"><CoinIcon />{coins.toLocaleString()}</span>
            <span className={`tj-stars ${hud.stars >= 3 ? "hot" : ""}`} aria-label={`${hud.stars} wanted stars`}>{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} on={i < hud.stars} />)}</span>
            {!hud.foot && <span className={`tj-ride ${hud.tank ? "tank" : ""}`}><Car className="size-3.5 shrink-0" />{hud.rideName}</span>}
            {hud.combo >= 5 && <span key={hud.combo} className="tj-combo">×{hud.combo}</span>}
          </div>
          {!hud.foot && <div className={`tj-speed tj-glass ${hud.nitroOn ? "nos" : ""}`}><b>{hud.speed}</b><small>KM/H</small></div>}
          {hud.foot && hud.near && playing && <div className="tj-near"><KeyRound className="mr-1 inline size-3.5" />{touchDevice ? "Tap HOP IN" : "Press E"} · {hud.near}</div>}
          <AnimatePresence mode="wait">{radio && playing && <motion.div key={radio.id} className="tj-radio tj-glass" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}><b><Radio className="mr-1 inline size-3" />CREW RADIO</b>{radio.text}</motion.div>}</AnimatePresence>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          {(
            <div className="tj-pad">
              <button type="button" className={`tj-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
              <button type="button" aria-label="Swap bomb" className="tj-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.cycleBomb(); }}><Repeat className="size-4" /></button>
              <button type="button" aria-label="Look back" className={`tj-look ${look ? "on" : ""}`}
                onPointerDown={(e) => { e.stopPropagation(); setLook(true); if (gameRef.current) gameRef.current.lookBack = true; }}
                onPointerUp={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }} onPointerLeave={() => { setLook(false); if (gameRef.current) gameRef.current.lookBack = false; }}><Eye className="size-5" /></button>
              <ActBtn cls="tj-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} c1={bombOf(hud.bomb).color} off={hud.bombN <= 0} cnt={hud.bombN} charge={hud.bombN < hud.bombMax ? hud.bombCharge : -1} onDown={() => { const g = gameRef.current; if (g) dropBomb(g); }}><BombIcon id={hud.bomb} size={30} /></ActBtn>
              {!save.autoFire && <ActBtn cls="tj-fire" label="FIRE" c1="#FF5A1F" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Crosshair className="size-9" strokeWidth={2.4} /></ActBtn>}
              <ActBtn cls={`tj-door ${hud.foot && hud.near ? "ready" : ""}`} label={hud.foot ? "HOP IN" : "HOP OUT"} c1={hud.foot ? "#5AA81A" : "#8A6A4A"} off={hud.foot && !hud.near} onDown={() => gameRef.current?.toggleRide()}>{hud.foot ? <KeyRound className="size-7" strokeWidth={2.4} /> : <DoorOpen className="size-7" strokeWidth={2.4} />}</ActBtn>
              {hud.foot
                ? <ActBtn cls="tj-brake" label="JUMP" c1="#3A6AC8" onDown={() => { if (gameRef.current) gameRef.current.jumpQueued = true; }}><ChevronsUp className="size-8" strokeWidth={2.6} /></ActBtn>
                : <ActBtn cls="tj-brake" label="BRAKE" c1="#6A5A4A" onDown={() => { if (gameRef.current) gameRef.current.brakeHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.brakeHeld = false; }}><Hand className="size-7" strokeWidth={2.4} /></ActBtn>}
              {hud.foot
                ? <ActBtn cls="tj-nitro" label="SPRINT" c1="#C86A1A" onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Footprints className="size-10" strokeWidth={2.4} /></ActBtn>
                : <ActBtn cls="tj-nitro" label={hud.tank ? "CRUSH" : "NITRO"} c1={hud.tank ? "#8A7A2A" : "#00B8A0"} off={hud.tank || (hud.nitro < 0.03 && !hud.powers.some((p) => p.id === "nitro"))} onDown={() => { if (gameRef.current) gameRef.current.nitroHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.nitroHeld = false; }}><Wind className="size-10" strokeWidth={2.4} /></ActBtn>}
            </div>
          )}
          {!touchDevice && playing && keysHint && <div className="tj-keys tj-glass">WASD move &amp; drive · E hop in / out · Space jump / brake · Shift sprint / nitro · Q bomb · X swap · J or mouse fire · C look back · Esc pause</div>}
        </div>
      )}

      <AnimatePresence mode="wait">
        {banner && (
          <motion.div key={banner.id} className="tj-banner" initial={{ opacity: 0, x: -60, skewX: -12 }} animate={{ opacity: 1, x: 0, skewX: 0 }} exit={{ opacity: 0, x: 60, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
            <span className="tj-shine" />
            <div className="relative px-6 py-2"><span className="tj-strip" /><p className="tj-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p></div>
            {banner.sub && <p className="tj-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait">{toast && <motion.div key={toast.id} className="tj-toast tj-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="tj-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="tj-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="tj-display text-2xl">{sheet === "wardrobe" ? "Wardrobe" : sheet === "arsenal" ? "Arsenal" : sheet === "cities" ? "The twelve cities" : "How to play"}</p>
                <button type="button" aria-label="Close" className="tj-btn tj-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="tj-scroll">
                {sheet === "wardrobe" && <Wardrobe onChange={refreshGear} />}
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
    <button type="button" aria-label={label} className={`tj-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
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
    <div className="tj-joy"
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
    <div className="tj-card tj-glass edge tj-w">
      <div className="flex items-center justify-between gap-2">
        <span className="tj-kicker truncate"><Building2 className="size-3.5" />{plan.city.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold text-[#f2e4d4]">{stageLabel(plan.n)} · {plan.phases.length} jobs</span>
      </div>
      <p className="tj-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold text-[#ffb27a]">Crew: {plan.gangName} · Boss: {plan.boss.name}</p>
      <div className="tj-zs">{plan.phases.map((r, i) => <span key={i} className={`tj-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold text-[#ffb27a]">Resume: job {phase + 1} · {plan.phases[phase]?.title}</p>}
      <div className="tj-prog"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

function Meter({ label, v }: { label: string; v: number }) { return <span className="tj-meter">{label}<span className="m"><i style={{ width: `${Math.max(6, Math.min(100, v * 100))}%` }} /></span></span>; }
function Wardrobe({ onChange }: { onChange: () => void }) {
  const s = useTj();
  return (
    <div>
      <p className="mb-1 text-xs font-bold text-[#ffb27a]">Every ride on the street is yours to steal — the outfit is what you keep. Tougher outfits give you more health on foot and behind the wheel.</p>
      {OUTFITS.map((o) => {
        const owned = s.outfits.includes(o.id), on = s.outfit === o.id;
        return (
          <div key={o.id} className={`tj-item ${on ? "sel" : ""}`}>
            <div className="tj-ic"><OutfitArt o={o} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{o.name}</p><p className="text-xs text-[#ffb27a]">{o.blurb}</p>
              <Meter label="Health" v={0.25 + o.hp * 0.9} />
            </div>
            {owned ? <button type="button" disabled={on} className="tj-btn tj-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useOutfit(o.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Wear"}</button>
              : <button type="button" disabled={s.coins < o.price} className="tj-btn tj-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyOutfit(o.id)) { sfx("buy"); onChange(); } }}>{s.coins < o.price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{o.price.toLocaleString()}</button>}
          </div>
        );
      })}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold text-[#f2e4d4]">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Best {stageLabel(s.best)} · {s.stolen.toLocaleString()} rides stolen</p>
    </div>
  );
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  armor: <Shield className="size-7" stroke="#C6FF3A" />, engine: <Gauge className="size-7" stroke="#FF6A7A" />, nitro: <Wind className="size-7" stroke="#7AFFD8" />, power: <Target className="size-7" stroke="#FF8A4A" />,
  rate: <Crosshair className="size-7" stroke="#FFD23A" />, belt: <Bomb className="size-7" stroke="#FF5A3A" />, magnet: <Magnet className="size-7" stroke="#C07AFF" />, luck: <Clover className="size-7" stroke="#3AFF8A" />,
};
function Arsenal({ onChange }: { onChange: () => void }) {
  const s = useTj();
  const [tab, setTab] = useState<"guns" | "bombs" | "upgrades">("guns");
  const row = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`tj-item ${on ? "sel" : ""}`}>
      <div className="tj-ic">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p>{line && <p className="text-xs text-[#ffb27a]">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="tj-btn tj-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="tj-btn tj-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="tj-tabs">{(["guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`tj-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "guns" && GUNS.map((g) => row(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon g={g} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="tj-stats"><span>Power {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Blast</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.chain ? <span>Chains</span> : null}{g.air > 1.5 ? <span>Anti-air</span> : null}</div>))}
      {tab === "bombs" && (
        <>
          <p className="mb-1 text-xs font-bold text-[#ffb27a]">You carry every bomb kind you own and swap between them on the run; each kind recharges by itself.</p>
          {BOMBS.map((b) => row(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <BombIcon id={b.id} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
            <div className="tj-stats"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span><span>Recharge {b.cd}s</span></div>))}
        </>
      )}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="tj-item">
          <div className="tj-ic">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs text-[#ffb27a]">{u.blurb}</p><div className="tj-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="tj-btn tj-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      <label className="tj-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6A7A" />Auto-fire (your gun shoots the nearest threat by itself)</span><input type="checkbox" className="size-5 accent-[#ff5a1f]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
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
    // the road and a tank's silhouette rolling in
    c.fillStyle = t.road; c.fillRect(0, 84, W, H - 84); c.fillStyle = "#f2f2ea"; for (let x = 0; x < W; x += 16) c.fillRect(x, 96, 8, 1.6);
    c.fillStyle = "#3e4a2a"; c.fillRect(62, 88, 34, 9); c.fillRect(70, 82, 18, 7); c.fillRect(86, 84, 20, 2.4);
    c.fillStyle = "#1e2216"; c.fillRect(60, 96, 38, 4); c.fillStyle = "#ffd23a"; c.fillRect(105, 84, 3, 2.4);
  }, [index]);
  return <canvas ref={ref} />;
}
function Cities({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_CITY);
  return (
    <div>
      <div className="tj-cities">
        {CITIES.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_CITY, stage - 1 - i * STAGES_PER_CITY)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`tj-city ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <CityThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold text-[#f2e4d4]">{done}/{STAGES_PER_CITY} · {t.gang}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-[#f2e4d4]">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages cleared! Remix heists never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remix heists.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[14.5px] text-[#f6ece2]">
      {[
        [<Footprints key="i" className="size-5" stroke="#C6FF3A" />, "You start every job on foot. Phone: slide a thumb on the left to run, SPRINT to go faster, JUMP to hop over things. Computer: W A S D or the arrows, Shift to sprint, Space to jump."],
        [<KeyRound key="i" className="size-5" stroke="#9DFF3A" />, "Walk up to any car, truck, bus or tank and tap HOP IN (E) — the driver jumps out and runs. Tap HOP OUT to leave. Wreck a ride and you're thrown out on your feet: grab another one. The gas is on by itself in a car; BRAKE (Space) stops you and drifts at speed."],
        [<Shield key="i" className="size-5" stroke="#FFD23A" />, "Army tanks wait at the depot on the map. Hijack one and crush cars flat, fire the big cannon at everything and shrug off bullets. Tanks are slow and can't use nitro."],
        [<Sparkles key="i" className="size-5" stroke="#5A8AFF" />, "Steal, smash and blast and the police come after you: one to five wanted stars, then SWAT, army jeeps, choppers and tanks. Stay out of sight for a while, or drive through the paint shop ring, to lose the stars."],
        [<Crosshair key="i" className="size-5" stroke="#FF7A3A" />, "Your gun aims at the nearest threat and fires by itself (turn AUTO off to fire yourself). BOMB throws, drops or calls in your chosen bomb; the swap chip (X) changes the kind. Bombs recharge."],
        [<TrainFront key="i" className="size-5" stroke="#FF9A4A" />, "Every stage is a heist of long jobs: Boost jobs (steal the marked cars and bring them to the garage), Street War, Getaway, Armored Convoy, Checkpoints against the clock, Hold the Garage, Tank Raid, Cash Run, Air Raid, Lose the Heat, the Armored Train, Havoc — and a boss."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Grab coins, cash bags, hearts, repair kits, bomb crates and power-ups: shield, coin magnet, double damage, rapid fire, endless nitro and the Golden Barrage. Coins buy outfits, guns, bombs and upgrades."],
        [<Skull key="i" className="size-5" stroke="#FF4A5A" />, "Red rings on the ground mean a heavy hit is about to land: get out! You're saved at the start of every job, and the next job and the next stage start by themselves. After 1200 stages, remix heists never end."],
      ].map(([i, t], k) => <div key={k} className="tj-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="tj-btn tj-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="tj-btn tj-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`tj-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="tj-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "On foot", phone: <><div className="tj-demo"><Pad c="#5AA81A" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#C86A1A" label="SPRINT"><Footprints className="size-7" /></Pad><Pad c="#3A6AC8" label="JUMP"><ChevronsUp className="size-7" /></Pad></div><p>Slide a thumb on the left to run. Hold SPRINT to go faster and tap JUMP to hop over things.</p></>, web: <><div className="tj-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Shift" wide /><Key k="Space" wide /></div><p>W A S D or the arrows run. Shift sprints, Space jumps.</p></> },
  { title: "Steal a ride", phone: <><div className="tj-demo"><Pad c="#5AA81A" label="HOP IN"><KeyRound className="size-7" /></Pad><Pad c="#8A6A4A" label="HOP OUT"><DoorOpen className="size-7" /></Pad></div><p>Walk up to any car, truck or tank. When HOP IN glows, tap it — the driver bails and it&apos;s yours. Army tanks wait at the depot on the radar.</p></>, web: <><div className="tj-demo"><Key k="E" /><Key k="F" /><Key k="Enter" wide /></div><p>Walk up to any car, truck or tank and press E to hop in. Press E again to hop out. Army tanks wait at the depot on the radar.</p></> },
  { title: "Drive", phone: <><div className="tj-demo"><Pad c="#7AC81A" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#6A5A4A" label="BRAKE"><Hand className="size-7" /></Pad><Pad c="#00B8A0" label="NITRO"><Wind className="size-7" /></Pad></div><p>The gas is on by itself. Steer with the left thumb, pull down to reverse. BRAKE while you steer at speed to drift; NITRO for a burst. Tanks crush everything they roll over.</p></>, web: <><div className="tj-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /><Key k="Shift" wide /></div><p>W A S D drive. Space brakes and drifts, Shift fires the nitro. R puts you back on the road.</p></> },
  { title: "Guns and bombs", phone: <><div className="tj-demo"><Pad c="#FF5A3A" label="BOMB"><Bomb className="size-7" /></Pad><Pad c="#2a221c" label="SWAP"><Repeat className="size-6" /></Pad><Pad c="#FF5A1F" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>Your gun aims and fires by itself (AUTO). BOMB uses your bomb — grenades, sticky bombs, mines and more — and SWAP changes the kind. Turn AUTO off to fire with FIRE.</p></>, web: <><div className="tj-demo"><Key k="Q" /><Key k="X" /><Key k="J" /><Key k="Mouse" wide /></div><p>Your gun aims and fires by itself. Q (or right-click) uses your bomb and X swaps the kind. With auto-fire off, hold J or the left mouse button to fire.</p></> },
  { title: "Heat and jobs", phone: <><p>Chaos brings wanted stars and the police. Hide for a while or drive through the paint shop ring to lose them. Follow the green arrow and the radar for each job. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#C6FF3A" />LOOK BACK shows what&apos;s chasing you. You&apos;re saved at every job.</p></>, web: <><p>Chaos brings wanted stars and the police. Hide for a while or drive through the paint shop ring to lose them. Follow the green arrow and the radar for each job. Red rings mean a heavy hit is coming — get out!</p><p className="flex items-center gap-2"><Eye className="size-5" stroke="#C6FF3A" />Hold C to look back. Esc pauses. You&apos;re saved at every job.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="tj-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="tj-tutcard tj-glass edge" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="tj-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="tj-tabs m-0 p-1"><button type="button" className={`tj-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`tj-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="tj-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="tj-tutbody">{phone ? st.phone : st.web}</div>
        <div className="tj-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="tj-btn tj-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="tj-btn tj-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="tj-btn tj-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's roll!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
