"use client";
// Umbra Legion: Shadow Army 3D — the screens around the war. The home over a live battle of the current stage (the
// stage card: its realm, its battles and their missions, the realm lord, where you left off), the HUD (health,
// hearts, the size of your legion, the mission card with its progress bar or the march distance, the boss bar, coins,
// power-up rings), the thumb controls (a floating stick under the left thumb; ARISE, BOMB with a swap chip, DASH and
// the Umbral Burst under the right), keys on computers, cinematic bars during the big shots, banners that say
// "Stage … started!" with no pages in between, the Armory (blades, sidearms, bombs, upgrades), the twelve realms,
// help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Play, HelpCircle, X, Lock, Check, Shield, Magnet, Zap, Coins, Sparkles, Flame, Snowflake, Skull, Wind, Users, Ghost, Crown, Swords, Sword, Axe, Hammer, Wand,
  Target, Orbit, Sun, Moon, Gem, Castle, Flag, Tent, Drum, Crosshair, Atom, Hourglass, BicepsFlexed, Heart as HeartIcon, Footprints, Repeat, Map as MapIcon, ChevronsUp, Gauge, Hand,
} from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, stageMinutes, DESIGNED_STAGES, type LegKind, type StagePlan } from "../stages";
import { REALMS } from "../realms";
import { BLADES, BOMBS, SIDES, UPGRADES, POWERS, upgradeCost, bladeOf, bombOf, armyCap, type BladeId, type BombId, type PowerId, type SideId, type UpgradeId } from "../gear";
import { useUmbra, useUmbraHydrated, START_LIVES } from "../save";
import { UMBRA_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { UMBRA_CSS } from "./styles";

type Sheet = "" | "armory" | "realms" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#C8861A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 7.5l1.4 2.9 3.1.4-2.3 2.2.6 3.1L12 14.6l-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z" fill="#C8861A" /></svg>;
}
function Heart({ size = 16, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4D6D" : "rgba(230,210,255,.16)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
function HelmIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13a7 7 0 0 1 14 0v5H5z" fill="#3a3550" stroke="#c8a8ff" strokeWidth="1.6" /><path d="M8.5 14h7" stroke="#c8a8ff" strokeWidth="2" strokeLinecap="round" /><path d="M12 6V3M5 9 3 6M19 9l2-3" stroke="#9a5aff" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rage: <Flame className="size-4" stroke="#ff4a5a" strokeWidth={2.6} />, haste: <Wind className="size-4" stroke="#4affd8" strokeWidth={2.6} />, shield: <Shield className="size-4" fill="#7ab8ff" stroke="#fff" strokeWidth={1.5} />,
  magnet: <Magnet className="size-4" stroke="#ffd23a" strokeWidth={2.6} />, double: <Coins className="size-4" stroke="#ffb84a" strokeWidth={2.6} />, frenzy: <Crosshair className="size-4" stroke="#ff7aff" strokeWidth={2.6} />,
  surge: <Users className="size-4" stroke="#b48aff" strokeWidth={2.6} />,
};
const POWER_C: Record<PowerId, string> = Object.fromEntries(POWERS.map((p) => [p.id, p.color])) as Record<PowerId, string>;
function BladeIcon({ id, size = 28 }: { id: BladeId; size?: number }) {
  const c = { width: size, height: size, stroke: bladeOf(id).glow, strokeWidth: 2.3 };
  switch (id) {
    case "raven": return <Axe {...c} />;
    case "moon": return <Moon {...c} />;
    case "grave": return <Skull {...c} />;
    case "titan": return <Hammer {...c} />;
    case "void": return <Zap {...c} />;
    case "sun": return <Sun {...c} />;
    case "abyss": return <Swords {...c} />;
    default: return <Sword {...c} />;
  }
}
function SideIcon({ id, color, size = 28 }: { id: SideId; color: string; size?: number }) {
  const c = { width: size, height: size, stroke: color, strokeWidth: 2.3 };
  switch (id) {
    case "staff": return <Wand {...c} />;
    case "rune": return <Gem {...c} />;
    case "cannon": return <Target {...c} />;
    case "storm": return <Zap {...c} />;
    case "repeater": return <Repeat {...c} />;
    case "dragon": return <Flame {...c} />;
    case "eclipse": return <Atom {...c} />;
    default: return <Crosshair {...c} />;
  }
}
function BombIcon({ id, size = 28 }: { id: BombId; size?: number }) {
  const c = { width: size, height: size, stroke: bombOf(id).color, strokeWidth: 2.4 };
  switch (id) {
    case "fire": return <Flame {...c} />;
    case "frost": return <Snowflake {...c} />;
    case "thunder": return <Zap {...c} />;
    case "hole": return <Orbit {...c} />;
    case "meteor": return <Sun {...c} />;
    default: return <Ghost {...c} />;
  }
}
const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  might: <BicepsFlexed className="size-6" stroke="#ff7a5a" />, vitality: <HeartIcon className="size-6" stroke="#ff5a7a" />, swift: <Footprints className="size-6" stroke="#4affd8" />,
  legion: <Users className="size-6" stroke="#b48aff" />, reach: <Hand className="size-6" stroke="#c8a8ff" />, command: <Crown className="size-6" stroke="#ffd23a" />,
  greed: <Coins className="size-6" stroke="#ffb84a" />, recharge: <Hourglass className="size-6" stroke="#7ab8ff" />,
};
const LEG_ICON: Record<LegKind, React.ReactNode> = {
  clear: <Tent className="size-3.5" />, hold: <Flag className="size-3.5" />, rescue: <Users className="size-3.5" />, siege: <Drum className="size-3.5" />,
  escort: <Gauge className="size-3.5" />, horde: <Swords className="size-3.5" />, boss: <Crown className="size-3.5" />,
};
const LEG_WORD: Record<LegKind, string> = { clear: "Camp", hold: "Hold", rescue: "Rescue", siege: "Siege", escort: "Escort", horde: "Horde", boss: "Boss" };
const KIND_COLOR: Record<LegKind, string> = { clear: "#ffd23a", hold: "#c8a8ff", rescue: "#ffd27a", siege: "#ff8a3a", escort: "#b48aff", horde: "#ff5a6a", boss: "#ff4a5a" };

export default function UmbraApp({ slug }: { slug: string; title: string }) {
  const ready = useUmbraHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useUmbra();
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

  /** banners wait for each other so "Camp cleared!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2300) => {
    const now = performance.now();
    let wait = Math.max(0, bannerUntil.current - now);
    // a pile-up (many events at once, or the tab was asleep): the older banners are stale, show this one now
    if (wait > 5000) { for (const t of bannerT.current) window.clearTimeout(t); bannerT.current = []; wait = 0; }
    bannerUntil.current = now + wait + ms;
    const t = window.setTimeout(() => { bannerT.current = bannerT.current.filter((x) => x !== t); const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
    bannerT.current.push(t);
  }, []);
  const toastIt = useCallback((text: string, color = "#f4ecff") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Gathering the shadow legion"); void audio.preload(UI_SOUNDS); void audio.preload(UMBRA_SOUNDS); void audio.stopMusic(0.2); }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const back = resumed.current || e.back; resumed.current = false;
        say(back ? `Back to Stage ${e.n}` : `Stage ${e.n} started!`, `${e.name} · ${e.realm} · ${e.legs} battles · ~${e.minutes} min${e.remix ? " · Remix" : ""}`, "#ffd23a", 3200);
        break;
      }
      case "leg": say(`Battle ${e.no}/${e.of} · ${e.name}`, e.boss ? "The realm lord waits at the end of the road" : `March up the road · ${e.goal}`, e.boss ? "#ff4a5a" : "#c8a8ff", 2600); break;
      case "battle": toastIt(`${e.name}!`, KIND_COLOR[e.kind]); break;
      case "legDone": say(e.kind === "boss" ? "Victory!" : e.kind === "rescue" ? "Captives freed!" : e.kind === "siege" ? "The totems fell!" : e.kind === "hold" ? "The banner held!" : e.kind === "escort" ? "The cart is safe!" : "Camp cleared!", `+${e.coins.toLocaleString()} coins${e.no < e.of ? " · on to the next battle" : ""}`, "#7cff8a", 1800); break;
      case "stageDone": {
        say(`Stage ${e.n} cleared!`, `+${e.coins.toLocaleString()} coins · the next stage starts by itself`, "#ffd23a", 3000);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("umbra_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "toast": toastIt(e.text, e.color); break;
      case "hurt": setHurt((h) => h + 1); break;
      case "heart": say("You fell!", `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · rising again`, "#ff5a6a", 2000); break;
      case "outOfHearts": say("Out of hearts!", "This battle starts again with 3 hearts", "#ff5a6a", 2600); break;
      case "risen": toastIt(`ARISE! +${e.n} shadow${e.n === 1 ? "" : "s"} · legion ${e.army}`, "#c8a8ff"); break;
      case "armyFull": toastIt("Your legion is full · raise its size in the Armory", "#ffd23a"); break;
      case "boss": say(`${e.name}!`, "Dodge the red rings · raise your legion · bombs hurt him", "#ff4a5a", 3200); break;
      case "bossPhase": say(`Phase ${e.n + 1}!`, "The realm lord calls his guard", "#ff4a5a", 1800); break;
      case "bossDown": say(`${e.name} has fallen!`, "The realm is yours", "#ffd23a", 2600); break;
      case "checkpoint": toastIt("Checkpoint saved", "#7cff8a"); break;
      case "cartLost": say("The cart was lost!", "Try that battle again", "#ff5a6a", 2400); break;
      case "burst": toastIt("UMBRAL BURST!", "#ffd23a"); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useUmbra.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, leg: s.leg, lives: s.lives || START_LIVES, coins: s.coins, autoArise: s.autoArise,
      blade: s.blade, side: s.side, bomb: s.bomb, bombKinds: [...s.bombs], upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useUmbra.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useUmbra.getState().setLives(n),
      onCheckpoint: (stage, leg) => useUmbra.getState().checkpoint(stage, leg),
      onTotals: (l, b, k, r, sec) => useUmbra.getState().addTotals(l, b, k, r, sec),
    });
    g.touch = touchDevice;
    gameRef.current = g;
    g.load(s.stage, s.leg, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useUmbra.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.music.pause(); } else { g.start(); g.music.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useUmbra.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ blade: s.blade, side: s.side, bomb: s.bomb, bombKinds: [...s.bombs], upgrades: { ...s.upgrades }, autoArise: s.autoArise });
    g.coins = s.coins; coinsRef.current = s.coins;
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useUmbra.getState(); resumed.current = s.leg > 0; g.stage = s.stage; g.legI = s.leg; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("start"); if (!useUmbra.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useUmbra.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useUmbra.getState(); g.lives = Math.max(1, s.lives); g.coins = s.coins; g.load(s.stage, s.leg, "attract"); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this battle", onSelect: () => gameRef.current?.restartLeg() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "armory", label: "Armory", onSelect: () => { home(); setSheet("armory"); } },
      { id: "home", label: "Back to the war camp", onSelect: () => home() },
    ] : []);
  }, [screen, setMenu, home]);
  const swapBomb = useCallback(() => {
    const s = useUmbra.getState(); if (s.bombs.length < 2) return;
    const i = s.bombs.indexOf(s.bomb), next = s.bombs[(i + 1) % s.bombs.length];
    s.useBomb(next); gameRef.current?.setBomb(next); sfx("equip"); toastIt(bombOf(next).name, bombOf(next).color);
  }, [toastIt]);

  // ---------------------------------------------------------------- touch: a floating stick wherever the left thumb lands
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
  // the mouse on computers: hold the left button to walk toward the pointer
  const mouseWalk = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gameRef.current; if (!g || touchDevice || e.pointerType !== "mouse") return;
    if (!e.buttons) { g.stick(0, 0); return; }
    const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.58), l = Math.hypot(dx, dy);
    if (l < 24) { g.stick(0, 0); return; }
    g.stick(dx / l, -dy / l);
  };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const cine = screen === "play" && !!hud && (hud.mode !== "play" || hud.cine);
  const lives = hud ? hud.lives : save.lives;
  const coins = hud ? hud.coins : save.coins;
  const blade = bladeOf(save.blade);
  const cap = armyCap(save.upgrades.legion ?? 0);

  return (
    <div className="ul-root" data-slug={slug}>
      <style>{UMBRA_CSS}</style>
      <div ref={host} className="ul-stage" />
      {screen === "play" && <div className="ul-touch" onPointerDown={(e) => { onDown(e); mouseWalk(e); }} onPointerMove={(e) => { onMove(e); mouseWalk(e); }} onPointerUp={(e) => { onUp(e); mouseWalk(e); }} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />}

      {screen === "home" && (
        <div className="ul-ui">
          <div className="ul-home">
            <div className="ul-col">
              <div className="ul-logo" aria-label="Umbra Legion">
                <svg className="crown" viewBox="0 0 200 30" aria-hidden="true">
                  {[-3, -2, -1, 0, 1, 2, 3].map((i) => <path key={i} d={`M${100 + i * 22} 28 L${100 + i * 22 - 5} ${12 + Math.abs(i) * 2} L${100 + i * 22} ${2 + Math.abs(i) * 3} L${100 + i * 22 + 5} ${12 + Math.abs(i) * 2} Z`} fill={i === 0 ? "#ffd23a" : "#9a5aff"} stroke="#140a22" strokeWidth="2" />)}
                </svg>
                <span className="a">Umbra</span>
                <span className="b">Legion · Shadow Army</span>
              </div>
              <p className="ul-tag">Every enemy you defeat rises to fight for you</p>
            </div>
            <div className="ul-col">
              <StageCard plan={plan} leg={save.leg} />
              <div className="ul-w flex items-center justify-between gap-2 px-1">
                <span className="ul-pill ul-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="ul-pill ul-glass max-w-[44%] truncate"><BladeIcon id={blade.id} size={16} /><span className="truncate">{blade.name}</span></span>
                <span className="ul-pill ul-glass"><Users className="size-4" stroke="#c8a8ff" />{cap}</span>
                <span className="ul-pill ul-glass"><Heart />{save.lives}</span>
              </div>
              <button type="button" className="ul-btn ul-cta ul-w py-4" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="ul-display text-[26px]">{save.leg > 0 ? "Resume the march" : save.stage === 1 ? "Raise your legion" : `Start stage ${save.stage}`}</span>
              </button>
              <div className="ul-w grid grid-cols-3 gap-2">
                <button type="button" className="ul-btn ul-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("armory"); }}><Swords className="size-5" stroke="#ffd23a" />Armory</button>
                <button type="button" className="ul-btn ul-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("realms"); }}><MapIcon className="size-5" stroke="#7ad8ff" />Realms</button>
                <button type="button" className="ul-btn ul-ghost flex-col gap-1 py-2.5 text-[12.5px]" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" stroke="#c8a8ff" />Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`ul-hud ${cine ? "cine" : ""}`}>
          <div className="ul-bars t" /><div className="ul-bars b" />
          {hurt > 0 && <div key={`hurt${hurt}`} className="ul-flash" />}
          {hud.hp < 0.28 && hud.mode === "play" && <div className="ul-vig" />}
          <div className="ul-tl">
            <div className="ul-stat ul-glass edge">
              <div className="ul-row"><HelmIcon size={18} /><div className="ul-bar hp"><i className={hud.hp < 0.3 ? "low" : ""} style={{ width: `${hud.hp * 100}%` }} /></div></div>
              <div className="ul-hearts">{Array.from({ length: Math.max(3, lives) }, (_, i) => <Heart key={i} size={14} on={i < lives} />)}</div>
            </div>
            <div className={`ul-army ${hud.army >= hud.cap ? "full" : ""}`}><Ghost className="size-4" stroke="#c8a8ff" strokeWidth={2.6} />{hud.army}/{hud.cap}</div>
          </div>
          <div className="ul-tc">
            {hud.boss ? (
              <div className="ul-boss ul-glass edge">
                <div className="n">{hud.boss.name}</div>
                <div className="ul-bar boss"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div>
              </div>
            ) : (
              <div className="ul-mission ul-glass edge">
                <div className="k">Stage {hud.stage} · Battle {hud.leg}/{hud.legs}{hud.remix ? " · Remix" : ""}</div>
                <div className="n">{hud.phase === "march" ? `March to: ${hud.legName}` : hud.legName}</div>
                {hud.phase === "march" ? <div className="g">{hud.dist} m up the road · follow the violet wisps</div> : (
                  <>
                    <div className="g">{hud.goal}{hud.kind === "hold" ? ` · ${hud.got}/${hud.need} s` : hud.kind === "escort" ? ` · ${hud.got}/${hud.need} m` : ` · ${hud.got}/${hud.need}`}</div>
                    <div className="ul-bar goal mt-1.5"><i style={{ width: `${Math.min(1, hud.need ? hud.got / hud.need : 0) * 100}%` }} /></div>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="ul-tr">
            <span className="ul-pill ul-glass"><CoinIcon />{coins.toLocaleString()}</span>
            {hud.powers.length > 0 && (
              <div className="ul-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="ul-power">
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(230,210,255,.2)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_C[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 100`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ul-ctl">
            {!stick && touchDevice && hud.mode === "play" && <div className="ul-ghoststick">MOVE</div>}
            {stick && <div className="ul-stick" style={{ left: stick.x - 62, top: stick.y - 62, width: 124, height: 124 }}><div className="ring" /><div className="knob" style={{ left: 36 + stick.dx, top: 36 + stick.dy }} /></div>}
            <div className="ul-pad">
              <RoundBtn cls={`ul-arise ${hud.souls > 0 && hud.army < hud.cap ? "ready" : ""}`} label="ARISE" badge={hud.souls > 0 ? hud.souls : undefined} onDown={() => gameRef.current?.arise()}><Ghost className="size-11" stroke="#fff" strokeWidth={2.3} /></RoundBtn>
              <RoundBtn cls="ul-bomb" label={bombOf(hud.bomb).name.split(" ")[0].toUpperCase()} badge={hud.bombN} ring={hud.bombN < hud.bombMax ? hud.bombCharge : undefined} onDown={() => gameRef.current?.throwBomb()}><BombIcon id={hud.bomb} size={32} /></RoundBtn>
              <RoundBtn cls="ul-dash" label="DASH" cool={hud.dashCd} onDown={() => gameRef.current?.dash()}><ChevronsUp className="size-8" stroke="#fff" strokeWidth={2.6} /></RoundBtn>
              <RoundBtn cls={`ul-burst ${hud.burst >= 1 ? "on" : "off"}`} label="BURST" ring={hud.burst < 1 ? hud.burst : undefined} onDown={() => gameRef.current?.umbralBurst()}><Sparkles className="size-8" stroke="#2a1400" strokeWidth={2.4} /></RoundBtn>
              {hud.bombKinds.length > 1 && <button type="button" aria-label="Swap bomb" className="ul-swap" onPointerDown={(e) => { e.stopPropagation(); swapBomb(); }}><Repeat className="size-4" stroke="#ffb88a" /></button>}
            </div>
            {!touchDevice && keysHint && hud.mode === "play" && <div className="ul-keys ul-glass">WASD move · Space dash · E arise · F bomb · R burst · the sword swings by itself</div>}
          </div>
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="ul-banner" initial={{ opacity: 0, scale: 0.7, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 1.08 }} transition={{ type: "spring", stiffness: 380, damping: 24 }} style={{ ["--c" as string]: banner.color }}>
            <div className="big" style={{ color: banner.color }}>{banner.big}</div>
            <div className="rule" />
            {banner.sub && <div className="sub">{banner.sub}</div>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="ul-toast ul-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="scrim" className="ul-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="ul-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="flex items-center justify-between">
                <h2>{sheet === "armory" ? "The Armory" : sheet === "realms" ? "The twelve realms" : "How to play"}</h2>
                <button type="button" aria-label="Close" className="ul-btn ul-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              {sheet === "armory" && <Armory onChange={refreshGear} />}
              {sheet === "realms" && <Realms best={save.best} stage={save.stage} />}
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

function RoundBtn({ cls, label, badge, ring, cool, onDown, children }: { cls: string; label: string; badge?: number; ring?: number; cool?: number; onDown: () => void; children: React.ReactNode }) {
  const [down, setDown] = useState(false);
  return (
    <button type="button" aria-label={label} className={`ul-rb ${cls} ${down ? "down" : ""}`}
      onPointerDown={(e) => { e.stopPropagation(); capture(e); setDown(true); onDown(); }}
      onPointerUp={() => setDown(false)} onPointerCancel={() => setDown(false)} onPointerLeave={() => setDown(false)}>
      {ring !== undefined && <svg className="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="2.4" /><circle cx="20" cy="20" r="18.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeDasharray={`${Math.min(1, ring) * 116} 200`} /></svg>}
      {cool !== undefined && cool > 0 && <span className="cool" style={{ clipPath: `inset(${(1 - cool) * 100}% 0 0 0)` }} />}
      {children}
      {badge !== undefined && <b className="badge">{badge}</b>}
      <span className="lbl">{label}</span>
    </button>
  );
}

function StageCard({ plan, leg }: { plan: StagePlan; leg: number }) {
  return (
    <div className="ul-card ul-glass edge ul-w">
      <div className="flex items-center justify-between gap-2">
        <span className="realm truncate"><Castle className="mr-1 inline size-3.5 align-[-2px]" />{plan.realm.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="meta shrink-0">Stage {plan.n.toLocaleString()} · ~{stageMinutes(plan)} min</span>
      </div>
      <h3 className="mt-1.5 truncate">{plan.name}</h3>
      <p className="meta truncate">{plan.legs.length} battles · {plan.foe.faction.name} · Lord: {plan.realm.bossName}</p>
      <div className="ul-legs">
        {plan.legs.map((l, i) => <span key={i} className={`ul-leg ${i < leg ? "done" : i === leg ? "now" : ""} ${l.kind === "boss" ? "boss" : ""}`}>{i < leg ? <Check className="size-3" /> : LEG_ICON[l.kind]}{LEG_WORD[l.kind]}</span>)}
      </div>
      {leg > 0 && <p className="mt-2 text-xs font-bold text-[#ffd23a]">Resume: battle {leg + 1} · {plan.legs[leg]?.name}</p>}
    </div>
  );
}

function Armory({ onChange }: { onChange: () => void }) {
  const s = useUmbra();
  const [tab, setTab] = useState<"blades" | "sides" | "bombs" | "up">("blades");
  const buy = (ok: boolean) => { sfx(ok ? "buy" : "fail"); onChange(); };
  return (
    <>
      <div className="flex items-center gap-2 pt-1"><span className="ul-pill ul-glass"><CoinIcon />{s.coins.toLocaleString()}</span></div>
      <div className="ul-tabs">
        {([["blades", "Blades"], ["sides", "Sidearms"], ["bombs", "Bombs"], ["up", "Upgrades"]] as const).map(([k, n]) => <button key={k} type="button" className={`ul-tab ${tab === k ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(k); }}>{n}</button>)}
      </div>
      <div className="ul-list">
        {tab === "blades" && BLADES.map((b) => {
          const own = s.blades.includes(b.id), on = s.blade === b.id;
          return (
            <div key={b.id} className={`ul-item ${on ? "on" : ""}`}>
              <div className="ico"><BladeIcon id={b.id} /></div>
              <div className="min-w-0"><div className="t">{b.name}</div><div className="d">{b.desc}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="ul-btn ul-ghost px-3 py-2 text-sm" onClick={() => { s.useBlade(b.id); sfx("equip"); onChange(); }}>Use</button> : <button type="button" className="ul-btn ul-gold px-3 py-2 text-sm" disabled={s.coins < b.price} onClick={() => buy(s.buyBlade(b.id))}><CoinIcon size={14} />{b.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "sides" && SIDES.map((w) => {
          const own = s.sides.includes(w.id), on = s.side === w.id;
          return (
            <div key={w.id} className={`ul-item ${on ? "on" : ""}`}>
              <div className="ico"><SideIcon id={w.id} color={w.color} /></div>
              <div className="min-w-0"><div className="t">{w.name}</div><div className="d">{w.desc}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="ul-btn ul-ghost px-3 py-2 text-sm" onClick={() => { s.useSide(w.id); sfx("equip"); onChange(); }}>Use</button> : <button type="button" className="ul-btn ul-gold px-3 py-2 text-sm" disabled={s.coins < w.price} onClick={() => buy(s.buySide(w.id))}><CoinIcon size={14} />{w.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "bombs" && BOMBS.map((b) => {
          const own = s.bombs.includes(b.id), on = s.bomb === b.id;
          return (
            <div key={b.id} className={`ul-item ${on ? "on" : ""}`}>
              <div className="ico"><BombIcon id={b.id} /></div>
              <div className="min-w-0"><div className="t">{b.name}</div><div className="d">{b.desc}</div></div>
              <div className="act">{on ? <Check className="size-6" stroke="#ffd23a" /> : own ? <button type="button" className="ul-btn ul-ghost px-3 py-2 text-sm" onClick={() => { s.useBomb(b.id); sfx("equip"); onChange(); }}>Use</button> : <button type="button" className="ul-btn ul-gold px-3 py-2 text-sm" disabled={s.coins < b.price} onClick={() => buy(s.buyBomb(b.id))}><CoinIcon size={14} />{b.price.toLocaleString()}</button>}</div>
            </div>
          );
        })}
        {tab === "up" && UPGRADES.map((u) => {
          const lv = s.upgrades[u.id] ?? 0, max = lv >= u.max, cost = upgradeCost(u, lv);
          return (
            <div key={u.id} className="ul-item">
              <div className="ico">{UP_ICON[u.id]}</div>
              <div className="min-w-0"><div className="t">{u.name}</div><div className="d">{u.desc}</div><div className="ul-lv">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <div className="act">{max ? <span className="text-xs font-black text-[#ffd23a]">MAX</span> : <button type="button" className="ul-btn ul-gold px-3 py-2 text-sm" disabled={s.coins < cost} onClick={() => { const ok = s.upgrade(u.id); sfx(ok ? "upgrade" : "fail"); onChange(); }}><CoinIcon size={14} />{cost.toLocaleString()}</button>}</div>
            </div>
          );
        })}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-bold text-[#e0d0ff]">
        <input type="checkbox" checked={s.autoArise} onChange={(e) => { s.setAutoArise(e.target.checked); onChange(); sfx("tap"); }} className="size-5 accent-[#9a5aff]" />
        Raise souls you walk over by themselves
      </label>
    </>
  );
}

function Realms({ best, stage }: { best: number; stage: number }) {
  return (
    <div className="ul-list mt-3">
      {REALMS.map((r, i) => {
        const first = i + 1, open = best >= first || first === 1;
        return (
          <div key={r.id} className={`ul-realm ${open ? "" : "lock"}`} style={{ background: `linear-gradient(160deg, ${r.skyTop}, ${r.skyLow} 60%, ${r.ground})` }}>
            <div className="flex items-center justify-between"><span className="t">{r.name}</span>{open ? (stage % 12 === (i + 1) % 12 ? <Flag className="size-5" stroke="#fff" /> : null) : <Lock className="size-5" stroke="#fff" />}</div>
            <div className="d">{r.blurb}</div>
            <div className="d">Stages {first}, {first + 12}, {first + 24}… · Lord: {r.bossName} · {r.faction.name}</div>
          </div>
        );
      })}
      <p className="text-sm font-bold text-[#d8c8f8]">{DESIGNED_STAGES.toLocaleString()} stages march through all twelve realms again and again, harder each time. After that, remix stages mix realms and armies forever.</p>
    </div>
  );
}

function Help({ onControls }: { onControls: () => void }) {
  return (
    <div className="ul-help mt-3 overflow-y-auto" style={{ touchAction: "pan-y" }}>
      <p><b>March and fight.</b> Each stage is a war road with several battles and a realm lord at the end. Walk up the road, and the next battle and the next stage start by themselves.</p>
      <p><b>Your sword swings by itself</b> at whatever is close; your sidearm shoots whatever is far. You only steer.</p>
      <p><b>ARISE.</b> Every enemy that falls leaves a violet soul for a while. Tap ARISE to raise every soul around you as a shadow soldier of the same kind. They follow you and fight. Raise the size of your legion in the Armory.</p>
      <p><b>Missions:</b> clear the camp, hold the banner circle, break the cages, topple the war totems (they keep calling soldiers), guard the relic cart, survive the horde, defeat the realm lord. Red rings on the ground show where a boss will strike.</p>
      <p><b>Loot:</b> coins, hearts and power orbs drop from the fallen and from chests by the road. Gold-trimmed elites always drop a power orb.</p>
      <p><b>Hearts:</b> when you fall you rise again and lose a heart. Out of hearts, the battle starts again with 3. Your progress is saved at every battle.</p>
      <button type="button" className="ul-btn ul-ghost mt-1 px-4 py-2.5" onClick={onControls}><Gauge className="size-4" />Show the controls</button>
    </div>
  );
}

function Tutorial({ touch, first, onDone }: { touch: boolean; first: boolean; onDone: () => void }) {
  const [i, setI] = useState(0);
  const pages = [
    { t: "Steer the knight", d: touch ? "Put your left thumb down anywhere on the left and slide it to walk. Your sword swings by itself when enemies come close." : "Walk with WASD or the arrow keys (or hold the mouse button). Your sword swings by itself when enemies come close.", art: <Footprints className="size-20" stroke="#c8a8ff" /> },
    { t: "ARISE!", d: "Fallen enemies leave violet souls. Tap ARISE (E) to raise them as your shadow soldiers. The more you raise, the bigger your legion.", art: <Ghost className="size-20" stroke="#9a5aff" /> },
    { t: "Bombs, dash and burst", d: "BOMB (F) throws at the thickest crowd. DASH (Space) slips out of danger. When the gold ring fills, BURST (R) blasts everything around you.", art: <Sparkles className="size-20" stroke="#ffd23a" /> },
    { t: "Win the war", d: "Finish each battle's mission, then march on. Beat the realm lord and the next stage starts by itself.", art: <Crown className="size-20" stroke="#ffd23a" /> },
  ];
  const p = pages[i], last = i === pages.length - 1;
  return (
    <motion.div className="ul-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="box ul-glass edge">
        <p className="text-xs font-black tracking-[.16em] text-[#ffd23a]">HOW TO PLAY · {i + 1} / {pages.length}</p>
        <div className="art">{p.art}</div>
        <p className="ul-display text-[26px]">{p.t}</p>
        <p className="mt-1 text-[14.5px] font-semibold leading-snug text-[#e0d4ff]">{p.d}</p>
        <div className="ul-dots">{pages.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-2 flex gap-2">
          <button type="button" className="ul-btn ul-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>{first ? "Skip" : "Close"}</button>
          <button type="button" className="ul-btn ul-cta flex-1 py-3" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "To war!" : "Got it") : "Next"}</button>
        </div>
      </div>
    </motion.div>
  );
}
