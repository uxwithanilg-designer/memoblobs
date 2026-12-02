"use client";
// Stickman Cube Hunter: the screens around the hunt — the home over the blocky world (the stage card: its name, world,
// zones and boss, where you left off), the HUD (health with hearts and the jetpack tank, power-up rings, the zone card
// and its progress, the boss bar, coins, the gun and its bullets; damage numbers, gate counters and bars are drawn by
// the game), the thumb controls (a floating joystick on the left — push up to jump, hold up to fly — and FIRE, JUMP,
// BOMB and swap-gun on the right, with an AUTO switch for hands-free shooting), the banners that say "Stage …
// started!" and every zone with no pages in between, the Armory (heroes, guns, bombs, upgrades, restock), the map of
// worlds, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, ArrowBigUp, Crosshair, Bomb, Shield, Magnet, Zap, Wrench, Keyboard, Repeat2, Skull, Move, Rocket, Flame, Heart as HeartIcon, Swords, Coins, Target, Maximize2 } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import type { PowerId } from "../props";
import { stagePlan, whereOf, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS, worldOf } from "../worlds";
import { BOMBS, GUNS, HEROES, MAX_UP, UPGRADES, upCost, type Hero, type UpgradeId } from "../gear";
import { useHunt, useHuntHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { HUNT_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { HuntMusic } from "../music";
import { HUNT_CSS } from "./styles";

type Sheet = "" | "armory" | "worlds" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h2v2h2v10h-2v2h-2v2H7v-2H5v-2H3V7h2V5h2z" fill="#F2A81E" /><path d="M8 5h8v2h2v10h-2v2H8v-2H6V7h2z" fill="#FFCF3A" /><path d="M11 8h2v8h-2z" fill="#FFF09A" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v2h4V4h5v2h2v7h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V6h2z" fill={on ? "#FF3A4A" : "rgba(255,255,255,.18)"} /><path d="M6 6h3v2H6z" fill={on ? "#FFC0C8" : "transparent"} /></svg>;
}
/** a little red stickman with a jetpack, in the hero's colours */
function HeroIcon({ h, size = 44 }: { h: Hero; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="13" y="17" width="6" height="12" rx="1.5" fill="#9AA6B8" />
      <g stroke={h.color} strokeWidth="4" strokeLinecap="round" fill="none"><path d="M24 18v12M24 21l10 2M24 21l6 6M24 30l-6 11M24 30l7 10" /></g>
      <circle cx="24" cy="11" r="6" fill={h.color} /><rect x="25" y="9.5" width="5" height="2.4" rx="1.2" fill={h.glow} />
      <rect x="31" y="20" width="11" height="4" rx="1" fill="#2A2E36" /><path d="M15 31l-1 6M18 31l1 6" stroke="#FFB040" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  shield: <Shield className="size-4" fill="#5AD8FF" stroke="#E8F8FF" strokeWidth={1.5} />, rapid: <Zap className="size-4" fill="#FFD23A" stroke="none" />,
  double: <Swords className="size-4" stroke="#FF4A6A" strokeWidth={2.6} />, magnet: <Magnet className="size-4" stroke="#B06AFF" strokeWidth={2.6} />,
  jet: <Rocket className="size-4" stroke="#5AFF8A" strokeWidth={2.4} />, giant: <Maximize2 className="size-4" stroke="#FF9A2A" strokeWidth={2.6} />,
};
const POWER_COL: Record<PowerId, string> = { shield: "#5AD8FF", rapid: "#FFD23A", double: "#FF4A6A", magnet: "#B06AFF", jet: "#5AFF8A", giant: "#FF9A2A" };
const gunOf = (id: string) => GUNS.find((g) => g.id === id) ?? GUNS[0];
const heroOf = (id: string) => HEROES.find((h) => h.id === id) ?? HEROES[0];
const bombOf = (id: string) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];
const BOMB_COL: Record<string, string> = { grenade: "#9AD84A", cluster: "#FFB03A", freeze: "#7AE8FF", tnt: "#FF4A3A", airstrike: "#FF7A1A", turret: "#5AD8FF" };

export default function HuntApp({ slug }: { slug: string; title: string }) {
  const ready = useHuntHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useHunt();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => {
    if (screen !== "play") return;
    const t = window.setTimeout(() => setKeysHint(false), 14000);
    return () => window.clearTimeout(t);
  }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, []);
  const toastIt = useCallback((text: string, color = "#FFF6E8") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1400); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Charging the jetpack"); void audio.preload(UI_SOUNDS); void audio.preload(HUNT_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<HuntMusic | null>(null);
  useEffect(() => { const m = new HuntMusic(); music.current = m; m.armory(worldOf(useHunt.getState().stage).band.style); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = g.world.band, boss = g.plan.zones[g.zoneI].kind === "boss";
    music.current?.play({ style: b.style, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 131 + g.zoneI * 23, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        setTimeout(() => say(big, `${e.name} · ${e.where} · ${e.zones} zones`, "#FFC83A", 3200), 150);
        break;
      }
      case "zone": tune(); setTimeout(() => say(`Zone ${e.no}: ${KIND_TITLE[e.kind]}`, e.hint, e.kind === "boss" ? "#FF5A4A" : "#8AE0FF", 2700), e.no === 1 ? 3400 : 250); break;
      case "zoneDone": toastIt(`Gate open! Zone ${e.no} cleared · +${e.coins}`, "#FFE27A"); break;
      case "stageDone": say("Stage cleared!", `${e.name} · +${e.coins} coins · the next stage starts by itself`, "#FFC83A", 3400); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("hunt_clear", { stage: e.n }); break;
      case "fail": say(e.why, "", "#FF5A4A", 2600); break;
      case "down": setHurt((h) => h + 1); say("Knocked out!", `${e.lives} ${e.lives === 1 ? "life" : "lives"} left — back in!`, "#FF5A4A", 2000); break;
      case "boss": toastIt(`${e.name} is here!`, "#FF9A8A"); break;
      case "bossDown": say(`${e.name} is down!`, "", "#FFC83A", 2600); break;
      case "warn": warnIt(e.text); break;
      case "pickup": toastIt(e.what, "#FFE27A"); break;
      case "combo": toastIt(`${e.n} monster streak!`, "#FFC83A"); break;
      case "radio": toastIt(e.text); break;
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useHunt.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, zone: s.zone, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, autoFire: s.autoFire || touchDevice && !s.tutorial,
      hero: s.hero, gun: s.gun, guns: [...s.guns], bomb: s.bomb, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useHunt.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useHunt.getState().setLives(n),
      onBombs: (n) => useHunt.getState().setBombs(n),
      onCheckpoint: (stage, zone) => useHunt.getState().checkpoint(stage, zone),
      onKills: (n) => useHunt.getState().setKills(n),
      onGun: (id) => useHunt.getState().useGun(id),
    });
    g.kills = s.kills;
    gameRef.current = g;
    g.load(s.stage, s.zone, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useHunt.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useHunt.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useHunt.getState().sawTutorial(); if (first && touchDevice) useHunt.getState().setAutoFire(true); setTut(""); if (first) go(); }, [tut, go, touchDevice]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useHunt.getState(); g.load(s.stage, s.zone, "attract"); music.current?.armory(g.world.band.style); } }, []);
  const refreshGear = useCallback(() => {
    const s = useHunt.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, guns: [...s.guns], bomb: s.bomb, upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.bombs = s.bombs;
    if (g.opts.hero !== s.hero) g.setHero(s.hero);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this zone", onSelect: () => gameRef.current?.restartZone() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Armory", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useHunt.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#FFE27A"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const hpK = hud ? hud.hp / hud.maxHp : 1;
  const bm = bombOf(save.bomb);

  return (
    <div className={`sh-root ${touchDevice ? "sh-touch" : ""}`} data-slug={slug}>
      <style>{HUNT_CSS}</style>
      <div ref={host} className="sh-stage" />

      {screen === "home" && (
        <div className="sh-ui">
          <div className="sh-home">
            <div className="flex flex-col items-center">
              <div className="sh-logo" aria-label="Stickman Cube Hunter"><span className="a">STICKMAN</span><span className="b">CUBE HUNTER</span><span className="cubes"><i /><i /></span></div>
              <p className="sh-tag">Run · Fly · Blast the cube monsters</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} zone={save.zone} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="sh-pill sh-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="sh-pill sh-glass max-w-[40%] truncate"><Crosshair className="size-4 shrink-0" stroke="#FFC83A" /><span className="truncate">{gunOf(save.gun).name}</span></span>
                <span className="sh-pill sh-glass max-w-[34%] truncate"><HeroIcon h={heroOf(save.hero)} size={20} /><span className="truncate">{heroOf(save.hero).name}</span></span>
              </div>
              <button type="button" className="sh-btn sh-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sh-display">{save.zone > 0 ? "Resume the hunt" : save.stage === 1 ? "Start the hunt" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="sh-btn sh-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("armory"); }}><Swords className="size-5" /> Armory</button>
                <button type="button" className="sh-btn sh-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" /> Worlds</button>
                <button type="button" className="sh-btn sh-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sh-hud ${cine ? "sh-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="sh-flash" />}
          <div className="sh-tl">
            <div className="sh-gauge sh-glass">
              <div className="sh-hp" style={{ ["--hc" as string]: hpK > 0.5 ? "#5AE06A" : hpK > 0.25 ? "#FFC83A" : "#FF3A3A" }}><i style={{ width: `${hpK * 100}%` }} /><b>{Math.ceil(hud.hp)}</b></div>
              <div className="sh-fuel" aria-label="Jetpack"><i style={{ width: `${hud.fuel * 100}%` }} /></div>
              <div className="sh-row"><span className="flex gap-0.5">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={15} on={i < hud.lives} />)}</span></div>
            </div>
            {hud.powers.length > 0 && (
              <div className="sh-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="sh-power">
                    <svg className="ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="sh-tc sh-keep">
            <div className="sh-obj sh-glass">
              <p className="t">{stageLabel(hud.stage)} · Zone {hud.zone}/{hud.zones} · {hud.kind === "boss" ? hud.title : KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="sh-boss sh-glass"><Skull className="size-3.5" stroke="#FF5A4A" /><span style={{ color: "#FFB0A0" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
          </div>
          <div className="sh-tr">
            <span className="sh-pill sh-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className={`sh-gun sh-glass ${hud.powerGun > 0 ? "hot" : ""}`}><Crosshair className="size-3.5" stroke="#FFC83A" />{hud.gunName}<span className="am">{hud.reload >= 0 ? "reload" : `${hud.ammo}/${hud.clip}`}</span></span>
          </div>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          <div className="sh-pad">
            <button type="button" className={`sh-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
            {save.guns.length > 1 && <button type="button" aria-label="Swap gun" className="sh-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.swapGun(); }}><Repeat2 className="size-5" strokeWidth={2.6} /></button>}
            <ActBtn cls="sh-bomb" label={bm.name.split(" ").slice(-1)[0].toUpperCase()} c1={BOMB_COL[bm.id]} off={hud.bombs <= 0} cnt={hud.bombs} onDown={() => gameRef.current?.throwBomb()}><Bomb className="size-7" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sh-jump" label="JUMP · FLY" c1="#3AC86A" onDown={() => { const g = gameRef.current; if (g) { g.jumpPress(); g.jumpHeld = true; } }} onUp={() => { if (gameRef.current) gameRef.current.jumpHeld = false; }}><ArrowBigUp className="size-8" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sh-fire" label="FIRE" c1="#FF3A3A" onDown={() => { if (gameRef.current) gameRef.current.fireHeld = true; }} onUp={() => { if (gameRef.current) gameRef.current.fireHeld = false; }}><Target className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="sh-keys sh-glass">A / D move · W or Space jump (hold to fly) · J or click fire · G bomb · Q swap gun · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sh-banner" initial={{ opacity: 0, y: -24, scale: 1.3 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 22 }}>
            <p className="sh-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="sh-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="sh-toast sh-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="sh-warn" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="sh-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="sh-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="sh-display text-2xl">{sheet === "armory" ? "Armory" : sheet === "worlds" ? "The twelve worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="sh-btn sh-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sh-scroll">
                {sheet === "armory" && <Armory onChange={refreshGear} />}
                {sheet === "worlds" && <Worlds stage={save.stage} />}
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

/** a thumb button: down / up callbacks (FIRE and JUMP are held) */
function ActBtn({ cls, label, c1, off, cnt, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`sh-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}

/** the floating joystick: put a thumb anywhere on the left, slide to run, push up to jump, hold up to fly */
function Joystick({ game, on }: { game: React.RefObject<Game | null>; on: boolean }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null); const jumped = useRef(false);
  const end = () => { id.current = null; setSt(null); game.current?.setAxis(0, 0); };
  return (
    <div className="sh-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); jumped.current = false; }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, l = Math.min(50, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        game.current?.setAxis(Math.abs(dx) < 8 ? 0 : Math.max(-1, Math.min(1, dx / 40)), Math.max(0, Math.min(1, -dy / 44)));
        if (dy < -32 && !jumped.current) { jumped.current = true; game.current?.jumpPress(); } else if (dy > -14) jumped.current = false;
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="up" style={{ left: st.x, top: st.y - 80 }}>UP = JUMP · HOLD = FLY</span><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : on ? <span className="ghost"><Move className="size-5" /></span> : null}
    </div>
  );
}

function StageCard({ plan, zone }: { plan: StagePlan; zone: number }) {
  return (
    <div className="sh-card sh-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="sh-kicker truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.zones.length} zones</span>
      </div>
      <p className="sh-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Boss: {plan.boss.name}</p>
      <div className="sh-zs">{plan.zones.map((r, i) => <span key={i} className={`sh-z ${i < zone ? "done" : i === zone ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < zone ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {zone > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#FFC83A" }}>Resume: zone {zone + 1} · {plan.zones[zone]?.title}</p>}
      <div className="sh-bar"><i style={{ width: `${(zone / plan.zones.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  health: <HeartIcon className="size-8" stroke="#FF3A4A" />, damage: <Swords className="size-8" stroke="#FF7A5A" />, rate: <Zap className="size-8" stroke="#FFD23A" />, clip: <Crosshair className="size-8" stroke="#FFC83A" />,
  fuel: <Rocket className="size-8" stroke="#5AFF8A" />, armor: <Shield className="size-8" stroke="#5AD8FF" />, magnet: <Magnet className="size-8" stroke="#B06AFF" />, bombs: <Bomb className="size-8" stroke="#9AD84A" />,
};
function Armory({ onChange }: { onChange: () => void }) {
  const s = useHunt();
  const [tab, setTab] = useState<"heroes" | "guns" | "bombs" | "upgrades">("guns");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`sh-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="sh-btn sh-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="sh-btn sh-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="sh-tabs">{(["guns", "heroes", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`sh-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "heroes" && HEROES.map((h) => buyRow(h.id, h.name, h.perk, h.price, s.heroes.includes(h.id), s.hero === h.id, <HeroIcon h={h} />, () => s.buyHero(h.id), () => s.useHero(h.id),
        <div className="sh-stat"><span>Health {Math.round(h.hp * 100)}</span><span>Power {Math.round(h.dmg * 100)}</span><span>Jetpack {Math.round(h.fuel * 100)}</span></div>))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon id={g.id} color={g.color} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="sh-stat"><span>Damage {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}{g.kind === "beam" || g.kind === "flame" ? "/s" : ""}</span><span>{g.rate}/s</span><span>Clip {g.clip}</span><span>Range {g.range} m</span></div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke={BOMB_COL[b.id]} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
        b.id === "turret" ? <div className="sh-stat"><span>22 seconds</span></div> : <div className="sh-stat"><span>Damage {b.dmg}</span><span>Blast {b.radius} m</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="sh-item">
              <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="sh-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="sh-btn sh-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="sh-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#9AD84A" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill your bomb bag</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="sh-btn sh-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <label className="sh-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FFC83A" />Auto-fire (shoots by itself when a monster is near)</span><input type="checkbox" className="size-5 accent-[#FFC83A]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES}</p>
    </div>
  );
}
/** a pixel gun in the gun's colour */
function GunIcon({ id, color }: { id: string; color: string }) {
  const long = id === "sniper" || id === "rifle" || id === "minigun" || id === "rocket" ? 1 : 0;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <rect x="6" y="18" width={long ? 30 : 22} height="7" fill="#4A505C" /><rect x={long ? 36 : 28} y="19.5" width={long ? 6 : 6} height="4" fill="#2A2E36" />
      <rect x="10" y="25" width="5" height="9" fill="#2A2E36" /><rect x="12" y="15" width="12" height="3" fill={color} />
      {id === "rocket" && <rect x="4" y="16" width="34" height="11" fill="#4A5A3A" />}
      {id === "flamer" && <rect x="2" y="15" width="7" height="13" fill="#E8402A" />}
      {(id === "laser" || id === "tesla" || id === "plasma") && <rect x="20" y="20" width="10" height="3" fill={color} />}
    </svg>
  );
}

function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const w = WORLDS[index], W = 80, H = 55; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, w.sky[0]); g.addColorStop(0.55, w.sky[1]); g.addColorStop(0.8, w.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // far blocky hills, the near path of blocks with grass, a tree and the red stickman
    for (let x = 0; x < W; x += 4) { const h = 8 + Math.round((Math.sin(x * 0.09 + index) * 0.5 + 0.5) * 12 + (Math.sin(x * 0.23 + index * 3) * 0.5 + 0.5) * 6); c.fillStyle = w.landColors[1]; c.fillRect(x, H * 0.66 - h, 4, h); }
    let y = 38;
    for (let x = 0; x < W; x += 4) { if (x % 20 === 0) y += ((x + index * 7) % 3) - 1; c.fillStyle = w.dirt; c.fillRect(x, y, 4, H - y); c.fillStyle = w.top; c.fillRect(x, y, 4, 2); c.fillStyle = w.stone; if ((x + index) % 12 === 0) c.fillRect(x, y + 8, 4, 4); }
    c.fillStyle = "#6a4630"; c.fillRect(58, 26, 2, 12); c.fillStyle = w.trees[0] === "sakura" ? "#ffb0d0" : w.trees[0] === "mushroom" ? "#e0507a" : w.trees[0] === "cactus" ? "#3f9a4a" : "#3f9a3a"; c.fillRect(54, 20, 10, 7);
    c.fillStyle = "#FF2A2A"; c.fillRect(24, y - 9, 2, 5); c.fillRect(23, y - 4, 1, 4); c.fillRect(26, y - 4, 1, 4); c.fillRect(23, y - 12, 4, 3); c.fillRect(26, y - 8, 3, 1);
    c.fillStyle = "#9AA6B8"; c.fillRect(22, y - 9, 1, 3);
    c.fillStyle = w.accent; c.fillRect(36, y - 6, 4, 4);
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD);
  return (
    <div>
      <div className="sh-worlds">
        {WORLDS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_WORLD, stage - 1 - i * STAGES_PER_WORLD)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`sh-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_WORLD} · {t.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages won! Remix stages never end.` : `Win all ${DESIGNED_STAGES} stages to unlock endless remix stages.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Move key="i" className="size-5" stroke="#FFE27A" />, "Phone: put a thumb on the left and slide to run, push up to jump and keep it up to fly the jetpack (or hold JUMP). Computer: A / D to run, W or Space to jump — hold it to fly."],
        [<Crosshair key="i" className="size-5" stroke="#FFC83A" />, "Hold FIRE (J or a click): your gun aims itself at the nearest monster ahead. Turn AUTO on to fire by itself. Reloads happen on their own; Q swaps between the guns you own."],
        [<Bomb key="i" className="size-5" stroke="#9AD84A" />, "BOMB (G) throws your bomb: grenades, cluster bombs, frost bombs, mega TNT, a meteor strike or a little sentry bot. Bomb packs refill them."],
        [<Flame key="i" className="size-5" stroke="#FF7A1A" />, "Shoot the red-and-black hazard blocks to blow up crowds. Crates hold coins. Power-ups give a shield, rapid fire, double damage, a coin magnet, an endless jetpack or giant mode; a gun crate hands you a power gun for 25 seconds."],
        [<Skull key="i" className="size-5" stroke="#FF5A4A" />, "Each zone ends at a rune gate: do the zone's job (clear the trail, smash spawners, free villagers, hold the beacon, grab relics, topple towers) and it opens. Red marks on the ground mean a boss attack is coming — move or jump. Bosses get stunned at every quarter of their health."],
        [<Coins key="i" className="size-5" stroke="#FFC83A" />, "Coins buy heroes, guns, bombs and upgrades in the Armory. You're saved at the start of every zone, and the next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 bg-white/[.05] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sh-btn sh-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sh-btn sh-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Hunt</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`sh-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="sh-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Run, jump and fly", phone: <><div className="sh-demo"><Pad c="#C8862A" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#3AC86A" label="JUMP · FLY"><ArrowBigUp className="size-7" /></Pad></div><p>Put a thumb anywhere on the left and slide it to run. Push it up to jump — keep it up (or hold JUMP) and the jetpack carries you up to the high blocks.</p></>, web: <><div className="sh-demo"><Key k="A" /><Key k="D" /><Key k="W" /><Key k="Space" wide /></div><p>A and D (or the arrows) run. W or Space jumps — hold it in the air to fly the jetpack.</p></> },
  { title: "Fire!", phone: <><div className="sh-demo"><Pad c="#FF3A3A" label="FIRE"><Target className="size-7" /></Pad></div><p>Hold FIRE — your gun aims itself at the nearest monster ahead. AUTO is on: it shoots by itself whenever a monster is close. Tap AUTO to switch it off.</p></>, web: <><div className="sh-demo"><Key k="J" /><Key k="Click" wide /><Key k="Q" /></div><p>Hold J or the mouse button to fire; the gun aims itself. Q swaps between your guns. Reloading happens on its own.</p></> },
  { title: "Bombs and power-ups", phone: <><div className="sh-demo"><Pad c="#9AD84A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>BOMB throws a bomb at the crowd. Shoot the hazard blocks for a free blast. Grab hearts, medkits, power cubes and gun crates.</p></>, web: <><div className="sh-demo"><Key k="G" /></div><p>G throws a bomb. Shoot the hazard blocks for a free blast. Grab hearts, medkits, power cubes and gun crates.</p></> },
  { title: "Gates and bosses", phone: <><p>Every zone ends at a rune gate that opens when its job is done. Every stage ends with a boss — red marks show where it will strike: move or jump! Then the portal takes you to the next stage.</p></>, web: <><p>Every zone ends at a rune gate that opens when its job is done. Every stage ends with a boss — red marks show where it will strike: move or jump! Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sh-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sh-tutcard sh-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sh-kicker">Training · {i + 1} / {STEPS.length}</span>
          <div className="sh-tabs m-0"><button type="button" className={`sh-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sh-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sh-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sh-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sh-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sh-btn sh-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sh-btn sh-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sh-btn sh-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Hunt!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
