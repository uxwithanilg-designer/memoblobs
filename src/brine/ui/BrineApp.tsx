"use client";
// Brinefire Corsairs: Pirate Ship Battle 3D — the screens around the voyage. The home over a live sea battle of the
// current voyage (the voyage card: its sea, its missions, the sea's boss, where you left off), the HUD (hull, hearts,
// crew level and guns, the mission card with its progress bar, timer or the distance to sail, the boss bar, gold,
// power rings), the thumb controls (a floating steering stick under the left thumb; FIRE with a reload arc for each
// broadside, SPECIAL and BOOST under the right), keys on computers, cinematic bars during the big shots, banners that
// say "Voyage … started!" with no pages in between, the Shipyard (ships, shot, specials, upgrades), the twelve seas,
// help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Play, HelpCircle, X, Lock, Check, Shield, Magnet, Zap, Coins, Sparkles, Flame, Snowflake, Wind, Users, Crown, Swords, Castle, Gem, Ship, Sailboat, Anchor, Bomb,
  CloudLightning, Navigation, Map as MapIcon, ChevronsUp, Gauge, Crosshair, Wrench, Orbit, Target, Star, Link2, Timer, Heart as HeartIcon, Compass, Hammer, Waves,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, stageMinutes, DESIGNED_STAGES, type LegKind, type StagePlan } from "../stages";
import { SEAS } from "../seas";
import { HULLS, SHOTS, SPECIALS, UPGRADES, POWERS, upgradeCost, hullOf, shotOf, specialOf, type HullId, type PowerId, type ShotId, type SpecialId, type UpgradeId } from "../gear";
import { useBrine, useBrineHydrated, START_LIVES } from "../save";
import { BRINE_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { BRINE_CSS } from "./styles";

type Sheet = "" | "yard" | "seas" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#C8861A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M8.6 9.4a3.4 3.4 0 1 1 6.8 0c0 1.4-.9 2-1.6 2.4v1.2h-3.6v-1.2c-.7-.4-1.6-1-1.6-2.4zM10 14.2h4v1.6h-4z" fill="#C8861A" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4D6D" : "rgba(200,240,255,.16)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
function HullIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M3 14h18l-3 5H6z" fill="#8a5530" stroke="#ffd23a" strokeWidth="1.4" strokeLinejoin="round" /><path d="M12 3v11" stroke="#f4ecdc" strokeWidth="1.6" /><path d="M12.6 4c3 1.6 4.4 4.2 4.4 8H12.6z" fill="#f6efe2" /><path d="M11.4 6c-2.4 1.4-3.4 3.4-3.4 6h3.4z" fill="#2ac8d8" /></svg>;
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  wind: <Wind className="size-4" stroke="#a8f0ff" strokeWidth={2.6} />, iron: <Shield className="size-4" fill="#c8c8d8" stroke="#fff" strokeWidth={1.5} />, rapid: <Flame className="size-4" stroke="#ff7a3a" strokeWidth={2.6} />,
  magnet: <Magnet className="size-4" stroke="#ffd23a" strokeWidth={2.6} />, double: <Coins className="size-4" stroke="#ffb84a" strokeWidth={2.6} />, frenzy: <Crosshair className="size-4" stroke="#ff5a8a" strokeWidth={2.6} />,
  repair: <Wrench className="size-4" stroke="#7aff9a" strokeWidth={2.6} />,
};
const POWER_C: Record<PowerId, string> = Object.fromEntries(POWERS.map((p) => [p.id, p.color])) as Record<PowerId, string>;
function HullBadge({ id, size = 28 }: { id: HullId; size?: number }) {
  const h = hullOf(id), c = { width: size, height: size, stroke: h.glow ?? h.trim, strokeWidth: 2.2 };
  return id === "sloop" || id === "cutter" ? <Sailboat {...c} /> : <Ship {...c} />;
}
function ShotIcon({ id, size = 28 }: { id: ShotId; size?: number }) {
  const c = { width: size, height: size, stroke: shotOf(id).color === "#3a3a40" ? "#c8d0d8" : shotOf(id).color, strokeWidth: 2.3 };
  switch (id) {
    case "chain": return <Link2 {...c} />;
    case "grape": return <Sparkles {...c} />;
    case "fire": return <Flame {...c} />;
    case "frost": return <Snowflake {...c} />;
    case "bomb": return <Bomb {...c} />;
    case "thunder": return <Zap {...c} />;
    case "star": return <Star {...c} />;
    default: return <Target {...c} />;
  }
}
function SpecialIcon({ id, size = 28 }: { id: SpecialId; size?: number }) {
  const c = { width: size, height: size, stroke: specialOf(id).color, strokeWidth: 2.4 };
  switch (id) {
    case "barrels": return <Flame {...c} />;
    case "mortar": return <Crosshair {...c} />;
    case "chainstorm": return <Link2 {...c} />;
    case "thunder": return <CloudLightning {...c} />;
    case "whirl": return <Orbit {...c} />;
    default: return <Bomb {...c} />;
  }
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  cannons: <Target className="size-6" stroke="#ff7a5a" />, hullplate: <Shield className="size-6" stroke="#c8d0e8" />, sails: <Wind className="size-6" stroke="#a8f0ff" />,
  reload: <Hammer className="size-6" stroke="#ffb84a" />, range: <Crosshair className="size-6" stroke="#ff8aff" />, crew: <Users className="size-6" stroke="#7affe8" />,
  greed: <Coins className="size-6" stroke="#ffd23a" />, rudder: <Compass className="size-6" stroke="#9af4ff" />,
};
const LEG_ICON: Record<LegKind, React.ReactNode> = {
  raid: <Swords className="size-3.5" />, fort: <Castle className="size-3.5" />, convoy: <Ship className="size-3.5" />, treasure: <Gem className="size-3.5" />,
  storm: <CloudLightning className="size-3.5" />, chase: <Navigation className="size-3.5" />, boss: <Crown className="size-3.5" />,
};
const LEG_WORD: Record<LegKind, string> = { raid: "Raid", fort: "Fort", convoy: "Escort", treasure: "Treasure", storm: "Storm", chase: "Chase", boss: "Boss" };
const KIND_COLOR: Record<LegKind, string> = { raid: "#ff8a5a", fort: "#ff8a3a", convoy: "#7cff8a", treasure: "#ffd23a", storm: "#bfe8ff", chase: "#ffd23a", boss: "#ff4a5a" };
const LEG_DONE: Record<LegKind, string> = { raid: "Raiders sunk!", fort: "The fort has fallen!", convoy: "The merchant is safe!", treasure: "Treasure hauled!", storm: "You rode out the storm!", chase: "The galleon is yours!", boss: "Victory at sea!" };

export default function BrineApp({ slug }: { slug: string; title: string }) {
  const ready = useBrineHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useBrine();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const bannerT = useRef<number[]>([]);
  const resumed = useRef(false);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 20000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners wait for each other so "Raiders sunk!" and "Voyage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2300) => {
    const now = performance.now();
    let wait = Math.max(0, bannerUntil.current - now);
    // a pile-up (many events at once, or the tab was asleep): the older banners are stale, show this one now
    if (wait > 5000) { for (const t of bannerT.current) window.clearTimeout(t); bannerT.current = []; wait = 0; }
    bannerUntil.current = now + wait + ms;
    const t = window.setTimeout(() => { bannerT.current = bannerT.current.filter((x) => x !== t); const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
    bannerT.current.push(t);
  }, []);
  const toastIt = useCallback((text: string, color = "#eef8ff") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Raising the sails"); void audio.preload(UI_SOUNDS); void audio.preload(BRINE_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current || e.back; resumed.current = false;
        say(back ? `Back to Voyage ${e.n}` : `Voyage ${e.n} started!`, `${e.name} · ${e.sea} · ${e.legs} missions · ~${e.minutes} min${e.remix ? " · Remix" : ""}`, "#ffd23a", 3200);
        break;
      }
      case "leg": say(`Mission ${e.no}/${e.of} · ${e.name}`, e.boss ? "The terror of the sea waits ahead" : `Sail on · ${e.goal}`, e.boss ? "#ff4a5a" : "#9af4ff", 2600); break;
      case "battle": toastIt(`${e.name}!`, KIND_COLOR[e.kind]); break;
      case "legDone": say(LEG_DONE[e.kind], `+${e.coins.toLocaleString()} gold${e.no < e.of ? " · on to the next mission" : ""}`, "#7cff8a", 1800); break;
      case "stageDone": {
        say(`Voyage ${e.n} complete!`, `+${e.coins.toLocaleString()} gold · the next voyage starts by itself`, "#ffd23a", 3000);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("brine_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "toast": toastIt(e.text, e.color); break;
      case "hurt": setHurt((h) => h + 1); break;
      case "heart": say("Your ship went down!", `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · back afloat`, "#ff5a6a", 2000); break;
      case "outOfHearts": say("Out of hearts!", "This mission starts again with 3 hearts", "#ff5a6a", 2600); break;
      case "crew": say(`Crew level ${e.lv}!`, `${e.guns} guns a side · a stronger hull`, "#7affe8", 1800); break;
      case "boss": say(`${e.name}!`, "Keep moving · dodge the red rings · broadsides hurt it", "#ff4a5a", 3200); break;
      case "bossPhase": say(`Phase ${e.n + 1}!`, "It's getting angry", "#ff4a5a", 1800); break;
      case "bossDown": say(`${e.name} is beaten!`, "The sea is yours", "#ffd23a", 2600); break;
      case "checkpoint": toastIt("Voyage saved", "#7cff8a"); break;
      case "lost": say(e.why === "merchant" ? "The merchant sank!" : "The galleon escaped!", "Try that mission again", "#ff5a6a", 2400); break;
      case "storm": toastIt("A storm is coming!", "#bfe8ff"); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useBrine.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, leg: s.leg, lives: s.lives || START_LIVES, coins: s.coins,
      hull: s.hull, shot: s.shot, special: s.special, upgrades: { ...s.upgrades }, autoFire: s.autoFire,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useBrine.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useBrine.getState().setLives(n),
      onCheckpoint: (stage, leg) => useBrine.getState().checkpoint(stage, leg),
      onTotals: (l, b, k, p, sec) => useBrine.getState().addTotals(l, b, k, p, sec),
    });
    g.touch = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.leg, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useBrine.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.music.pause(); } else { g.start(); g.music.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useBrine.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ hull: s.hull, shot: s.shot, special: s.special, upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useBrine.getState(); resumed.current = s.leg > 0; g.stage = s.stage; g.legI = s.leg; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("start"); if (!useBrine.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useBrine.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useBrine.getState(); g.lives = Math.max(1, s.lives); g.coins = s.coins; g.load(s.stage, s.leg, "attract"); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this mission", onSelect: () => gameRef.current?.restartLeg() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "yard", label: "Shipyard", onSelect: () => { home(); setSheet("yard"); } },
      { id: "home", label: "Back to the harbour", onSelect: () => home() },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- touch: a floating steering stick wherever the left thumb lands
  const R = 58;
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current; if (!g || screen !== "play") return;
    if (e.pointerType === "mouse" && !touchDevice) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
    if (!moveP.current && e.clientX < window.innerWidth * 0.62) { moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current, m = moveP.current; if (!g || !m || m.id !== e.pointerId) return;
    let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
    const l = Math.hypot(dx, dy);
    if (l > R * 1.3) { const k = (l - R * 1.3) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
    const k = Math.min(1, Math.hypot(dx, dy) / R), ang = Math.atan2(dy, dx);
    g.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
    setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (moveP.current?.id !== e.pointerId) return;
    moveP.current = null; gameRef.current?.stick(0, 0); setStick(null);
  };
  // the mouse on computers: hold the left button to steer toward the pointer
  const mouseSteer = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current; if (!g || touchDevice || e.pointerType !== "mouse") return;
    if (!e.buttons) { g.stick(0, 0); return; }
    const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.62), l = Math.hypot(dx, dy);
    if (l < 24) { g.stick(0, 0); return; }
    g.stick(dx / l, -dy / l);
  };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;
  const ship = hullOf(save.hull);

  return (
    <div className="bc-root" data-slug={slug}>
      <style>{BRINE_CSS}</style>
      <div ref={host} className="bc-stage" />
      {screen === "play" && <div className="bc-touch" onPointerDown={(e) => { onDown(e); mouseSteer(e); }} onPointerMove={(e) => { onMove(e); mouseSteer(e); }} onPointerUp={(e) => { onUp(e); mouseSteer(e); }} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />}

      {screen === "home" && (
        <div className="bc-ui">
          <div className="bc-home">
            <div className="bc-col">
              <div className="bc-logo" aria-label="Brinefire Corsairs">
                <svg className="crest" viewBox="0 0 120 46" aria-hidden="true">
                  <path d="M14 42 L106 6" stroke="#e8c87a" strokeWidth="5" strokeLinecap="round" /><path d="M106 42 L14 6" stroke="#e8c87a" strokeWidth="5" strokeLinecap="round" />
                  <path d="M14 42 L106 6M106 42 L14 6" stroke="#061420" strokeWidth="1.6" strokeLinecap="round" />
                  <circle cx="60" cy="22" r="14" fill="#f4ecdc" stroke="#061420" strokeWidth="2.4" /><rect x="52" y="30" width="16" height="9" rx="3" fill="#f4ecdc" stroke="#061420" strokeWidth="2.2" />
                  <circle cx="55" cy="21" r="3.6" fill="#061420" /><circle cx="65" cy="21" r="3.6" fill="#061420" /><path d="M60 25 l-2 4 h4z" fill="#061420" />
                  <path d="M46 14 C52 4 68 4 74 14 Z" fill="#d83a2a" stroke="#061420" strokeWidth="2" />
                </svg>
                <span className="a">Brinefire</span>
                <span className="b">Corsairs</span>
              </div>
              <p className="bc-tag">Sink whole fleets, plunder their gold, grow your crew</p>
            </div>
            <div className="bc-col">
              <StageCard plan={plan} leg={save.leg} />
              <div className="bc-w flex items-center justify-between gap-2 px-1">
                <span className="bc-pill bc-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="bc-pill bc-glass max-w-[44%] truncate"><HullBadge id={ship.id} size={16} /><span className="truncate">{ship.name}</span></span>
                <span className="bc-pill bc-glass"><Target className="size-4" stroke="#ffb88a" />{ship.guns + (save.upgrades.crew ?? 0)}</span>
                <span className="bc-pill bc-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="bc-btn bc-cta bc-w py-4" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="bc-display text-[26px]">{save.leg > 0 ? "Resume the voyage" : save.stage === 1 ? "Set sail" : `Start voyage ${save.stage}`}</span>
              </button>
              <div className="bc-w grid grid-cols-3 gap-2">
                <button type="button" className="bc-btn bc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("yard"); }}><Anchor className="size-5" stroke="#ffd23a" />Shipyard</button>
                <button type="button" className="bc-btn bc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("seas"); }}><MapIcon className="size-5" stroke="#9af4ff" />Seas</button>
                <button type="button" className="bc-btn bc-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#bfe8ff" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`bc-hud ${cine ? "cine" : ""}`}>
          <div className="bc-bars t" /><div className="bc-bars b" />
          {hurt > 0 && <div key={`hurt${hurt}`} className="bc-flash" />}
          {hud.hp < 0.28 && hud.mode === "play" && <div className="bc-vig" />}
          <div className="bc-tl">
            <div className="bc-stat bc-glass edge">
              <div className="bc-row"><HullIcon size={18} /><div className="bc-bar hp"><i className={hud.hp < 0.3 ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="bc-hearts">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            <div className="bc-crew"><Users className="size-4" stroke="#9af4ff" strokeWidth={2.6} />Crew {hud.crew} · {hud.guns} guns
            </div>
            <div className="bc-bar crew" style={{ maxWidth: 150 }}><i style={{ width: `${hud.crewP * 100}%` }} /></div>
          </div>
          <div className="bc-tc">
            {hud.boss ? (
              <div className="bc-boss bc-glass edge">
                <div className="n">{hud.boss.name}</div>
                <div className="bc-bar boss"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div>
              </div>
            ) : (
              <div className="bc-mission bc-glass edge">
                <div className="k">Voyage {hud.stage} · Mission {hud.leg}/{hud.legs}{hud.remix ? " · Remix" : ""}</div>
                <div className="n">{hud.phase === "sail" ? `Sail to: ${hud.legName}` : hud.legName}{hud.phase === "battle" && (hud.kind === "storm" || hud.kind === "chase") && <span className="tm"><Timer className="size-3.5" />{hud.timer}s</span>}</div>
                {hud.phase === "sail" ? <div className="g">{hud.dist} m · follow the gold sparkles</div> : (
                  <>
                    <div className="g">{hud.goal}{hud.kind === "storm" ? ` · ${hud.got}/${hud.need} s` : hud.kind === "convoy" ? ` · ${hud.got}/${hud.need} m` : hud.kind === "chase" ? "" : ` · ${hud.got}/${hud.need}`}</div>
                    <div className="bc-bar goal mt-1.5"><i style={{ width: `${Math.min(1, hud.need ? hud.got / hud.need : 0) * 100}%` }} /></div>
                    {hud.ally >= 0 && <div className="bc-row mt-1.5"><Ship className="size-3.5" stroke="#7cff8a" /><div className="bc-bar ally"><i style={{ width: `${hud.ally * 100}%` }} /></div></div>}
                    {hud.prize >= 0 && <div className="bc-row mt-1.5"><Gem className="size-3.5" stroke="#ffd23a" /><div className="bc-bar prize"><i style={{ width: `${hud.prize * 100}%` }} /></div></div>}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="bc-tr">
            <span className="bc-pill bc-glass"><CoinIcon />{coins.toLocaleString()}</span>
            {hud.powers.length > 0 && (
              <div className="bc-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="bc-power">
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(200,240,255,.2)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_C[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 100`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="bc-ctl">
            {!stick && touchDevice && hud.mode === "play" && <div className="bc-ghoststick">STEER</div>}
            {stick && <div className="bc-stick" style={{ left: stick.x - 62, top: stick.y - 62, width: 124, height: 124 }}><div className="ring" /><div className="knob" style={{ left: 36 + stick.dx, top: 36 + stick.dy }} /></div>}
            <div className="bc-pad">
              <FireBtn l={hud.reloadL} r={hud.reloadR} onDown={() => { const g = gameRef.current; if (!g) return; g.fireHeld = true; g.fireAll(true); }} onUp={() => { const g = gameRef.current; if (g) g.fireHeld = false; }} />
              <RoundBtn cls={`bc-special ${hud.specialCharge >= 1 ? "on" : "off"}`} label={specialOf(hud.special).name.split(" ").pop()!.toUpperCase()} ring={hud.specialCharge < 1 ? hud.specialCharge : undefined} onDown={() => gameRef.current?.specialNow()}><SpecialIcon id={hud.special} size={32} /></RoundBtn>
              <RoundBtn cls={`bc-boost ${hud.boost < 0 ? "live" : hud.boost >= 1 ? "" : "off"}`} label="BOOST" ring={hud.boost >= 0 && hud.boost < 1 ? hud.boost : undefined} onDown={() => gameRef.current?.boostNow()}><ChevronsUp className="size-8" stroke="#fff" strokeWidth={2.6} /></RoundBtn>
            </div>
            {!touchDevice && keysHint && hud.mode === "play" && <div className="bc-keys bc-glass">A / D steer · W / S sails · Space fire · E special · Shift boost · guns fire by themselves</div>}
          </div>
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="bc-banner" initial={{ opacity: 0, scale: 0.7, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 1.08 }} transition={{ type: "spring", stiffness: 380, damping: 24 }} style={{ ["--c" as string]: banner.color }}>
            <div className="big" style={{ color: banner.color }}>{banner.big}</div>
            <div className="rule" />
            {banner.sub && <div className="sub">{banner.sub}</div>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="bc-toast bc-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="scrim" className="bc-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="bc-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="flex items-center justify-between">
                <h2>{sheet === "yard" ? "The Shipyard" : sheet === "seas" ? "The twelve seas" : "How to play"}</h2>
                <button type="button" aria-label="Close" className="bc-btn bc-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              {sheet === "yard" && <Shipyard onChange={refreshGear} />}
              {sheet === "seas" && <Seas best={save.best} stage={save.stage} />}
              {sheet === "help" && <Help onControls={() => { setSheet(""); setTut("help"); }} />}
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

function RoundBtn({ cls, label, ring, onDown, children }: { cls: string; label: string; ring?: number; onDown: () => void; children: React.ReactNode }) {
  const [down, setDown] = useState(false);
  return (
    <button type="button" aria-label={label} className={`bc-rb ${cls} ${down ? "down" : ""}`}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setDown(true); onDown(); }}
      onPointerUp={() => setDown(false)} onPointerCancel={() => setDown(false)} onPointerLeave={() => setDown(false)}>
      {ring !== undefined && <svg className="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2.4" /><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={`${Math.min(1, ring) * 116} 200`} /></svg>}
      {children}
      <span className="lbl">{label}</span>
    </button>
  );
}
/** FIRE: hold to keep both broadsides firing; the left and right arcs show each side's reload */
function FireBtn({ l, r, onDown, onUp }: { l: number; r: number; onDown: () => void; onUp: () => void }) {
  const [down, setDown] = useState(false);
  const end = () => { setDown(false); onUp(); };
  return (
    <button type="button" aria-label="Fire" className={`bc-rb bc-fire ${down ? "down" : ""}`}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setDown(true); onDown(); }} onPointerUp={end} onPointerCancel={end} onPointerLeave={end}>
      <svg className="ring" viewBox="0 0 40 40" style={{ transform: "none" }}>
        <path d="M20 1.5 A18.5 18.5 0 0 0 20 38.5" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2.6" />
        <path d="M20 1.5 A18.5 18.5 0 0 1 20 38.5" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2.6" />
        <path d="M20 38.5 A18.5 18.5 0 0 1 20 1.5" fill="none" stroke={l >= 1 ? "#ffe8a0" : "#fff"} strokeWidth="2.6" strokeLinecap="round" pathLength={100} strokeDasharray={`${l * 100} 200`} />
        <path d="M20 38.5 A18.5 18.5 0 0 0 20 1.5" fill="none" stroke={r >= 1 ? "#ffe8a0" : "#fff"} strokeWidth="2.6" strokeLinecap="round" pathLength={100} strokeDasharray={`${r * 100} 200`} />
      </svg>
      <Waves className="absolute size-5 opacity-60" stroke="#fff" style={{ bottom: 18 }} />
      <Target className="size-10" stroke="#fff" strokeWidth={2.4} />
      <span className="lbl">FIRE</span>
    </button>
  );
}

function StageCard({ plan, leg }: { plan: StagePlan; leg: number }) {
  return (
    <div className="bc-card bc-glass edge bc-w">
      <div className="flex items-center justify-between gap-2">
        <span className="sea truncate"><Compass className="mr-1 inline size-3.5 align-[-2px]" />{plan.sea.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="meta shrink-0">Voyage {plan.n.toLocaleString()} · ~{stageMinutes(plan)} min</span>
      </div>
      <h3 className="mt-1.5 truncate">{plan.name}</h3>
      <p className="meta truncate">{plan.legs.length} missions · {plan.foe.fleet.name} · Boss: {plan.sea.bossName}</p>
      <div className="bc-legs">
        {plan.legs.map((l, i) => <span key={i} className={`bc-leg ${i < leg ? "done" : i === leg ? "now" : ""} ${l.kind === "boss" ? "boss" : ""}`}>{i < leg ? <Check className="size-3" /> : LEG_ICON[l.kind]}{LEG_WORD[l.kind]}</span>)}
      </div>
      {leg > 0 && <p className="mt-2 text-xs font-bold text-[#ffd23a]">Resume: mission {leg + 1} · {plan.legs[leg]?.name}</p>}
    </div>
  );
}

function Shipyard({ onChange }: { onChange: () => void }) {
  const s = useBrine();
  const [tab, setTab] = useState<"ships" | "shot" | "special" | "up">("ships");
  const buy = (ok: boolean) => { sfx(ok ? "buy" : "fail"); onChange(); };
  return (
    <>
      <div className="flex items-center gap-2 pt-1"><span className="bc-pill bc-glass"><CoinIcon />{s.coins.toLocaleString()}</span></div>
      <div className="bc-tabs">
        {([["ships", "Ships"], ["shot", "Cannon shot"], ["special", "Specials"], ["up", "Upgrades"]] as const).map(([k, n]) => <button key={k} type="button" className={`bc-tab ${tab === k ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(k); }}>{n}</button>)}
      </div>
      <div className="bc-list">
        {tab === "ships" && HULLS.map((h) => {
          const own = s.hulls.includes(h.id), on = s.hull === h.id;
          return (
            <div key={h.id} className={`bc-item ${on ? "on" : ""}`}>
              <div className="ico"><HullBadge id={h.id} /></div>
              <div className="min-w-0"><div className="t">{h.name}</div><div className="d">{h.desc} · {h.guns} guns · hull {h.hp}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="bc-btn bc-ghost px-3 py-2 text-sm" onClick={() => { s.useHull(h.id); sfx("equip"); onChange(); }}>Sail</button> : <button type="button" className="bc-btn bc-gold px-3 py-2 text-sm" disabled={s.coins < h.price} onClick={() => buy(s.buyHull(h.id))}><CoinIcon size={14} />{h.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "shot" && SHOTS.map((w) => {
          const own = s.shots.includes(w.id), on = s.shot === w.id;
          return (
            <div key={w.id} className={`bc-item ${on ? "on" : ""}`}>
              <div className="ico"><ShotIcon id={w.id} /></div>
              <div className="min-w-0"><div className="t">{w.name}</div><div className="d">{w.desc}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="bc-btn bc-ghost px-3 py-2 text-sm" onClick={() => { s.useShot(w.id); sfx("equip"); onChange(); }}>Load</button> : <button type="button" className="bc-btn bc-gold px-3 py-2 text-sm" disabled={s.coins < w.price} onClick={() => buy(s.buyShot(w.id))}><CoinIcon size={14} />{w.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "special" && SPECIALS.map((b) => {
          const own = s.specials.includes(b.id), on = s.special === b.id;
          return (
            <div key={b.id} className={`bc-item ${on ? "on" : ""}`}>
              <div className="ico"><SpecialIcon id={b.id} /></div>
              <div className="min-w-0"><div className="t">{b.name}</div><div className="d">{b.desc}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="bc-btn bc-ghost px-3 py-2 text-sm" onClick={() => { s.useSpecial(b.id); sfx("equip"); onChange(); }}>Use</button> : <button type="button" className="bc-btn bc-gold px-3 py-2 text-sm" disabled={s.coins < b.price} onClick={() => buy(s.buySpecial(b.id))}><CoinIcon size={14} />{b.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "up" && UPGRADES.map((u) => {
          const lv = s.upgrades[u.id] ?? 0, max = lv >= u.max, cost = upgradeCost(u, lv);
          return (
            <div key={u.id} className="bc-item">
              <div className="ico">{UP_ICON[u.id]}</div>
              <div className="min-w-0"><div className="t">{u.name}</div><div className="d">{u.desc}</div><div className="bc-lv">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <div className="act">{max ? <span className="text-xs font-black text-[#ffd23a]">MAX</span> : <button type="button" className="bc-btn bc-gold px-3 py-2 text-sm" disabled={s.coins < cost} onClick={() => { const ok = s.upgrade(u.id); sfx(ok ? "upgrade" : "fail"); onChange(); }}><CoinIcon size={14} />{cost.toLocaleString()}</button>}</div>
            </div>
          );
        })}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-bold text-[#d0f0ff]">
        <input type="checkbox" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); sfx("tap"); }} className="size-5 accent-[#2ac8d8]" />
        Broadsides fire by themselves at ships alongside
      </label>
    </>
  );
}

function Seas({ best, stage }: { best: number; stage: number }) {
  return (
    <div className="bc-list mt-3">
      {SEAS.map((r, i) => {
        const first = i + 1, open = best >= first || first === 1;
        return (
          <div key={r.id} className={`bc-seaitem ${open ? "" : "lock"}`} style={{ background: `linear-gradient(160deg, ${r.skyTop}, ${r.skyLow} 55%, ${r.deep})` }}>
            <div className="flex items-center justify-between"><span className="t">{r.name}</span>{open ? (stage % 12 === (i + 1) % 12 ? <Anchor className="size-5" stroke="#fff" /> : null) : <Lock className="size-5" stroke="#fff" />}</div>
            <div className="d">{r.blurb}</div>
            <div className="d">Voyages {first}, {first + 12}, {first + 24}… · Boss: {r.bossName} · {r.fleet.name}</div>
          </div>
        );
      })}
      <p className="text-sm font-bold text-[#c8e8f4]">{DESIGNED_STAGES.toLocaleString()} voyages sail through all twelve seas again and again, harder each time. After that, remix voyages mix seas and fleets forever.</p>
    </div>
  );
}

function Help({ onControls }: { onControls: () => void }) {
  return (
    <div className="bc-help mt-3 overflow-y-auto" style={{ touchAction: "pan-y" }}>
      <p><b>Sail and fight.</b> Each voyage is a long sea lane with several missions and a sea boss at the end. Follow the gold sparkles, and the next mission and the next voyage start by themselves.</p>
      <p><b>Broadsides.</b> Your cannons are on both sides of the ship. They fire by themselves at any ship that sails alongside, so turn to bring your side to the enemy. FIRE shoots both sides at once; hold it to keep firing.</p>
      <p><b>SPECIAL and BOOST.</b> SPECIAL fires your special weapon when its ring is full (powder kegs, fire barrels, mortars, chain shot, lightning or a whirlpool). BOOST fills the sails for a burst of speed. Ram small ships at speed!</p>
      <p><b>Plunder and crew.</b> Sunk ships leave gold, barrels, chests, hearts and message bottles with powers. Gold you collect raises your crew level: every level adds a gun a side.</p>
      <p><b>Missions:</b> sink the raiders, blast the gun towers of a fort, escort a merchant (stay close so it sails), haul up treasure (sit on the gold rings), ride out a storm, run down a treasure galleon, beat the sea boss. Red rings on the water show where shells and monsters will strike.</p>
      <p><b>Hearts:</b> when your ship goes down it comes back and you lose a heart. Out of hearts, the mission starts again with 3. Your voyage is saved at every mission.</p>
      <button type="button" className="bc-btn bc-ghost mt-1 px-4 py-2.5" onClick={onControls}><Gauge className="size-4" />Show the controls</button>
    </div>
  );
}

function Tutorial({ touch, first, onDone }: { touch: boolean; first: boolean; onDone: () => void }) {
  const [i, setI] = useState(0);
  const pages = [
    { t: "Steer your ship", d: touch ? "Put your left thumb down anywhere on the left and slide it the way you want to sail. Let go and the ship holds its course." : "Steer with A / D or the arrow keys, W / S for more or less sail (or hold the mouse button where you want to go).", art: <Sailboat className="size-20" stroke="#9af4ff" /> },
    { t: "Broadsides!", d: "Your guns are on the sides. Turn to put an enemy beside you and they fire by themselves. FIRE (Space) shoots both sides at once.", art: <Target className="size-20" stroke="#ff8a5a" /> },
    { t: "Special and boost", d: "When the gold ring fills, SPECIAL (E) unleashes your special weapon. BOOST (Shift) fills the sails for a burst of speed.", art: <Sparkles className="size-20" stroke="#ffd23a" /> },
    { t: "Plunder and crew", d: "Sail over gold, barrels, chests, hearts and bottles. Gold raises your crew level and every level adds a gun a side.", art: <HeartIcon className="size-20" stroke="#ff5a7a" /> },
    { t: "Rule the seas", d: "Finish each mission, then sail on. Beat the sea's boss and the next voyage starts by itself.", art: <Crown className="size-20" stroke="#ffd23a" /> },
  ];
  const p = pages[i], last = i === pages.length - 1;
  return (
    <motion.div className="bc-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="box bc-glass edge">
        <p className="text-xs font-black tracking-[.16em] text-[#ffd23a]">HOW TO PLAY · {i + 1} / {pages.length}</p>
        <div className="art">{p.art}</div>
        <p className="bc-display text-[26px]">{p.t}</p>
        <p className="mt-1 text-[14.5px] font-semibold leading-snug text-[#d8f0fa]">{p.d}</p>
        <div className="bc-dots">{pages.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-2 flex gap-2">
          <button type="button" className="bc-btn bc-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>{first ? "Skip" : "Close"}</button>
          <button type="button" className="bc-btn bc-cta flex-1 py-3" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Set sail!" : "Got it") : "Next"}</button>
        </div>
      </div>
    </motion.div>
  );
}
