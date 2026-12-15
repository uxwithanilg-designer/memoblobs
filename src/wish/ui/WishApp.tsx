"use client";
// Wishwater Isles: the screens around the islands — the home over a live island (the camera drifts around the Wish
// Tree behind the stage card: the stage's name, the island, its phases and boss, where you left off), the HUD (health
// and hearts, power-up rings, the phase card and its progress, the boss's bar or the Wish Tree's health, snack orders,
// what you carry, coins, bombs and combo; health bars, markers and pop-ups are drawn by the game), the thumb controls (a
// floating joystick on the left; FIRE, JUMP, BOMB, an AUTO switch and a CAST / HOOK / REEL button when fishing), the
// fishing meter, the banners that say "Stage … started!" and every phase with no pages in between, the Shop (blasters,
// bombs, wardrobe, upgrades, restock), the island map, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Wrench, Keyboard, Move, Sparkles, Crosshair, Gauge, Maximize2, Skull, ShoppingBag, Clover, Target, Coins, Footprints, Bird, ChevronsUp, Fish, Heart as HeartIcon, TreePalm, Shirt, Flame } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan, type PhaseKind } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_ISLAND, ISLANDS } from "../islands";
import { BOMBS, GUNS, HATS, MAX_UP, OUTFITS, SKINS, UPGRADES, POWER_COLOR, POWER_NAME, bombCap, upCost, gunOf, bombOf, skinOf, outfitOf, hatOf, type Gun, type PowerId, type UpgradeId, type SkinId, type OutfitId, type HatId } from "../gear";
import { useWish, useWishHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { WISH_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { WishMusic } from "../music";
import { WISH_CSS } from "./styles";

type Sheet = "" | "shop" | "islands" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#E8A81A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 7.6 13.4 10.6 16.6 11 14.2 13.2 14.8 16.4 12 14.8 9.2 16.4 9.8 13.2 7.4 11 10.6 10.6Z" fill="#FFF3B0" stroke="#B87A0A" strokeWidth=".9" strokeLinejoin="round" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF5A7A" : "rgba(31,45,74,.16)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** little drawings of what the snack shack and builders ask for */
function ItemIcon({ id, size = 18 }: { id: string; size?: number }) {
  const s = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true } as const;
  switch (id) {
    case "mango": return <svg {...s}><ellipse cx="12" cy="13.5" rx="7" ry="6.2" fill="#FFB03A" /><ellipse cx="10" cy="11.5" rx="3" ry="2" fill="#FFD27A" /><path d="M12 7.5c1-2.4 3.4-3.4 5.6-2.6-1 2.2-3 3-5.6 2.6z" fill="#4AB84A" /></svg>;
    case "coconut": return <svg {...s}><circle cx="12" cy="13" r="7.2" fill="#8A5A3A" /><circle cx="12" cy="13" r="4.4" fill="#FFF8EC" /><circle cx="10.5" cy="9" r=".9" fill="#3A2416" /><circle cx="13.5" cy="9" r=".9" fill="#3A2416" /></svg>;
    case "berry": return <svg {...s}><circle cx="9" cy="14" r="3.6" fill="#8A4AD8" /><circle cx="15" cy="14" r="3.6" fill="#A85AF2" /><circle cx="12" cy="9.6" r="3.6" fill="#B86AFF" /><path d="M12 6l1.5-2.5" stroke="#4AB84A" strokeWidth="1.6" strokeLinecap="round" /></svg>;
    case "pineapple": return <svg {...s}><ellipse cx="12" cy="15" rx="5.2" ry="6" fill="#FFC23A" /><path d="M8 12.5l8 5M16 12.5l-8 5" stroke="#D88A1A" strokeWidth="1" /><path d="M12 9 9 3.5M12 9l3-5.5M12 9V3" stroke="#3AA83A" strokeWidth="2" strokeLinecap="round" /></svg>;
    case "fish": return <svg {...s}><ellipse cx="11" cy="12" rx="6.6" ry="4.2" fill="#5AB8FF" /><path d="M16.5 12 21 8.5v7z" fill="#3A8AE8" /><circle cx="7.6" cy="11.2" r="1" fill="#10324a" /></svg>;
    case "icepop": return <svg {...s}><rect x="7.5" y="3" width="9" height="13" rx="4.5" fill="#FF8AB8" /><rect x="7.5" y="9" width="9" height="3" fill="#FFE27A" /><rect x="11" y="15" width="2" height="6" rx="1" fill="#E8C08A" /></svg>;
    case "log": return <svg {...s}><rect x="3" y="8.5" width="15" height="7" rx="3.5" fill="#A86A3A" /><ellipse cx="18" cy="12" rx="3" ry="3.5" fill="#E8C08A" stroke="#A86A3A" strokeWidth="1.2" /></svg>;
    case "stone": return <svg {...s}><path d="M5 16l2-6 5-3 6 2 2 6-4 3H8z" fill="#A8A8B8" /><path d="M8 11l4-2 4 1" stroke="#fff" strokeWidth="1" fill="none" opacity=".6" /></svg>;
    default: return <svg {...s}><circle cx="12" cy="12" r="6" fill="#FFD23A" /></svg>;
  }
}
/** a little islander head in a skin, outfit and hat */
function HeroIcon({ skin, outfit, hat, size = 44 }: { skin: SkinId; outfit: OutfitId; hat: HatId; size?: number }) {
  const sk = skinOf(skin).color, o = outfitOf(outfit), h = hatOf(hat);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M10 46c0-9 6-14 14-14s14 5 14 14z" fill={o.top} /><path d="M18 34h12l-6 7z" fill={o.trim} />
      <circle cx="24" cy="21" r="11" fill={sk} /><circle cx="20" cy="21" r="1.6" fill="#1F2D4A" /><circle cx="28" cy="21" r="1.6" fill="#1F2D4A" /><path d="M21 26c2 1.6 4 1.6 6 0" stroke="#1F2D4A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <circle cx="17.5" cy="24.5" r="1.8" fill="#FF8AA0" opacity=".5" /><circle cx="30.5" cy="24.5" r="1.8" fill="#FF8AA0" opacity=".5" />
      {hat === "sprout" ? <path d="M24 10c0-3 2-5 5-5-0.4 3-2.4 5-5 5zM24 10c0-2.4-1.6-4-4-4 .3 2.4 1.9 4 4 4z" fill={h.color} /> : <path d="M12 15c2-6 7-9 12-9s10 3 12 9z" fill={h.color} stroke="rgba(0,0,0,.12)" />}
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  speed: <Footprints className="size-4" stroke={POWER_COLOR.speed} strokeWidth={2.6} />, shield: <Shield className="size-4" fill={POWER_COLOR.shield} stroke="#fff" strokeWidth={1.5} />, magnet: <Magnet className="size-4" stroke={POWER_COLOR.magnet} strokeWidth={2.6} />,
  rapid: <Flame className="size-4" fill={POWER_COLOR.rapid} stroke="none" />, giant: <Maximize2 className="size-4" stroke={POWER_COLOR.giant} strokeWidth={2.6} />, spring: <ChevronsUp className="size-4" stroke={POWER_COLOR.spring} strokeWidth={2.8} />,
  double: <Coins className="size-4" stroke={POWER_COLOR.double} strokeWidth={2.6} />, buddy: <Bird className="size-4" stroke={POWER_COLOR.buddy} strokeWidth={2.6} />,
};
const KIND_COLOR: Partial<Record<PhaseKind, string>> = { boss: "#FF5A6A", defend: "#7AFF9A", obby: "#8DF0E4", fish: "#7AD8FF", cafe: "#FFB0D0", dig: "#FFE27A", chase: "#FFB05A", spy: "#C8A8FF" };

export default function WishApp({ slug }: { slug: string; title: string }) {
  const ready = useWishHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useWish();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [stat, setStat] = useState({ coins: 0, lives: START_LIVES, bombs: 3 });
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
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 16000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners queue behind each other so "Stage won!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#1F2D4A") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Filling the lagoons"); void audio.preload(UI_SOUNDS); void audio.preload(WISH_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<WishMusic | null>(null);
  useEffect(() => { const m = new WishMusic(); music.current = m; m.menu(stagePlan(useWish.getState().stage).island.band); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const isl = g.isl, kind = g.phase.kind, boss = kind === "boss", hot = kind === "defend" || kind === "chase";
    music.current?.play({ band: isl.band, bpm: isl.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : hot ? 4 : 0), root: isl.root + ((g.stage * 5 + g.phaseI * 2) % 7) - 3, seed: g.stage * 173 + g.phaseI * 29, heat: boss ? 2 : 1, night: g.phase.mood === "night" });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.name} · ${e.island}`, "#8DF0E4", 2900);
        break;
      }
      case "phase": tune(); say(`Phase ${e.i + 1}: ${e.title}`, e.hint, KIND_COLOR[e.kind] ?? "#FFE27A", 3000); break;
      case "phaseClear": say("Phase cleared!", `+${e.coins} coins · the colour is back`, "#8DF0E4", 2500); break;
      case "stageClear": {
        say(`${e.label} won!`, `+${e.coins} coins${e.life ? " · +1 heart" : ""} · next stage coming up`, "#FFE27A", 3000);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("wish_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "ko": setHurt((h) => h + 1); say("Knocked out!", e.lives > 0 ? `${e.lives} ${e.lives === 1 ? "heart" : "hearts"} left · back in the fight` : "Last chance!", "#FF7A8A", 2200); break;
      case "fail": say(e.text, "", "#FF7A8A", 2600); break;
      case "boss": say(`${e.name} appears!`, "Dodge the red rings and blast it!", "#FF5A6A", 3000); break;
      case "bossDown": say(`${e.name} is down!`, "The Rummage Gang runs for it!", "#FFE27A", 3000); break;
      case "power": toastIt(POWER_NAME[e.id], POWER_COLOR[e.id]); break;
      case "toast": toastIt(e.text, e.tone === "bad" ? "#E8383A" : e.tone === "good" ? "#1A9A5A" : "#1F4A6A"); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useWish.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, autoFire: s.autoFire,
      look: { skin: s.skin, outfit: s.outfit, hat: s.hat, gun: s.gun }, bomb: s.bomb, upgrades: { ...s.upgrades },
      onHud: (h) => { setHud(h); const gg = gameRef.current; if (gg) setStat((o) => (o.coins === gg.coins && o.lives === gg.lives && o.bombs === gg.bombs ? o : { coins: gg.coins, lives: gg.lives, bombs: gg.bombs })); },
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useWish.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useWish.getState().setLives(n),
      onBombs: (n) => useWish.getState().setBombs(n),
      onCheckpoint: (stage, phase) => useWish.getState().checkpoint(stage, phase),
      onTotals: (t) => useWish.getState().addTotals(t),
    });
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useWish.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useWish.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ look: { skin: s.skin, outfit: s.outfit, hat: s.hat, gun: s.gun }, bomb: s.bomb, upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.setBombs(s.bombs); g.setCoins(s.coins); coinsRef.current = s.coins;
    setStat({ coins: g.coins, lives: g.lives, bombs: g.bombs });
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useWish.getState(); resumed.current = s.phase > 0; g.stage = s.stage; g.phaseI = s.phase; g.lives = Math.max(1, s.lives); g.play();
  }, [refreshGear]);
  const play = useCallback(() => { sfx("tap"); if (!useWish.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useWish.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useWish.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.isl.band); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this phase", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Shop", onSelect: () => { home(); setSheet("shop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useWish.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#1A9A9A"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const gun = gunOf(save.gun), bm = bombOf(save.bomb);
  const lowHp = hud ? hud.hp / hud.hpMax < 0.3 : false;

  return (
    <div className={`wi-root ${touchDevice ? "wi-touch" : ""}`} data-slug={slug}>
      <style>{WISH_CSS}</style>
      <div ref={host} className="wi-stage" />

      {screen === "home" && (
        <div className="wi-ui">
          <div className="wi-home">
            <div className="flex flex-col items-center">
              <div className="wi-logo" aria-label="Wishwater Isles"><span className="bub" /><span className="a">WISHWATER</span><span className="b">ISLES</span></div>
              <p className="wi-tag">Blast the gang · Bring back the colour</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} phase={save.phase} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="wi-pill wi-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="wi-pill wi-glass max-w-[40%] truncate"><Crosshair className="size-4 shrink-0" stroke="#FF6A3A" /><span className="truncate">{gun.name}</span></span>
                <span className="wi-pill wi-glass"><Heart size={16} />{save.lives}</span>
              </div>
              <button type="button" className="wi-btn wi-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="wi-display">{save.phase > 0 ? "Resume the stage" : save.stage === 1 ? "Set sail" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="wi-btn wi-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="wi-btn wi-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("islands"); }}><MapIcon className="size-5" /> Islands</button>
                <button type="button" className="wi-btn wi-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`wi-hud ${cine ? "wi-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="wi-flash" />}
          <div className="wi-tl">
            <div className="wi-hp wi-glass">
              <HeartIcon className="size-6 shrink-0" fill="#FF5A7A" stroke="#fff" strokeWidth={1.6} />
              <div className="col">
                <div className="hb"><i className={lowHp ? "low" : ""} style={{ width: `${Math.max(0, hud.hp / hud.hpMax) * 100}%` }} /></div>
                <div className="wi-lives">{Array.from({ length: Math.max(3, stat.lives) }, (_, i) => <Heart key={i} size={14} on={i < stat.lives} />)}</div>
              </div>
            </div>
            {hud.powers.length > 0 && (
              <div className="wi-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="wi-power" title={POWER_NAME[p.id]}>
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(31,45,74,.12)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.t / p.max) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="wi-tc wi-keep">
            <div className="wi-obj wi-glass">
              <p className="t">{hud.label} · Phase {hud.phaseI + 1}/{hud.phaseN} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${Math.min(1, hud.prog) * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="wi-boss wi-glass"><Skull className="size-3.5" stroke="#F2463A" /><span>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
            {hud.tree !== null && <div className="wi-boss tree wi-glass"><TreePalm className="size-3.5" stroke="#1A9A5A" /><span>WISH TREE</span><div className="bar"><i style={{ width: `${hud.tree * 100}%` }} /></div></div>}
            {hud.orders.length > 0 && (
              <div className="wi-orders">
                {hud.orders.map((o, i) => <span key={i} className="wi-order wi-glass">{o.map((id, k) => <i key={k}><ItemIcon id={id} size={18} /></i>)}</span>)}
              </div>
            )}
            {hud.carry.length > 0 && <span className="wi-carry wi-glass">{hud.carry.map((id, k) => <ItemIcon key={k} id={id} size={18} />)}<span>{hud.carry.length}/3</span></span>}
          </div>
          <div className="wi-tr">
            <span className="wi-pill wi-glass"><CoinIcon />{stat.coins.toLocaleString()}</span>
            <span className="wi-pill wi-glass"><Bomb className="size-4" stroke={bm.color} strokeWidth={2.6} />{stat.bombs}</span>
            {hud.combo >= 5 && <span key={hud.combo} className="wi-combo">×{hud.combo}</span>}
          </div>
          {hud.fish && (
            <div className="wi-fish wi-glass wi-keep">
              <p className="t">{hud.fish.state === "bite" ? "A bite! Tap HOOK!" : hud.fish.state === "reel" ? "Reel it in!" : hud.fish.state === "cast" ? "Casting…" : "Waiting for a bite…"}</p>
              {hud.fish.state === "reel" && <>
                <div className="row"><span>Line</span><div className="bar ten"><i style={{ width: `${hud.fish.tension * 100}%`, background: hud.fish.tension > 0.86 ? "#F2463A" : hud.fish.tension > 0.66 ? "#FFA83A" : "#2EC7C0" }} /></div></div>
                <div className="row"><span>Catch</span><div className="bar"><i style={{ width: `${hud.fish.prog * 100}%`, background: "linear-gradient(90deg,#5AB8FF,#8DF0E4)" }} /></div></div>
              </>}
            </div>
          )}
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          <div className="wi-pad">
            <button type="button" className={`wi-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
            {hud.action ? (
              <ActBtn cls="wi-do" label={hud.action.toUpperCase()} c1="#3AA8FF" onDown={() => gameRef.current?.setAction(true)} onUp={() => gameRef.current?.setAction(false)}><Fish className="size-9" strokeWidth={2.4} /></ActBtn>
            ) : (
              <ActBtn cls="wi-bomb" label={bm.name.split(" ")[0].toUpperCase()} c1={bm.color} off={stat.bombs <= 0} cnt={stat.bombs} onDown={() => gameRef.current?.throwBomb()}><Bomb className="size-7" strokeWidth={2.4} /></ActBtn>
            )}
            <ActBtn cls="wi-jump" label="JUMP" c1="#2EC7C0" onDown={() => gameRef.current?.jump()}><ChevronsUp className="size-9" strokeWidth={2.6} /></ActBtn>
            <ActBtn cls="wi-fire" label="FIRE" c1="#FF6A4A" onDown={() => gameRef.current?.setFire(true)} onUp={() => gameRef.current?.setFire(false)}><Crosshair className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="wi-keys wi-glass">WASD / arrows move · Space jump · hold mouse or J to fire · Q or right-click bomb · E cast and reel · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="wi-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="wi-shine" />
            <p className="wi-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="wi-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="wi-toast wi-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="wi-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="wi-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="wi-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "islands" ? "The twelve isles" : "How to play"}</p>
                <button type="button" aria-label="Close" className="wi-btn wi-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="wi-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "islands" && <Islands stage={save.stage} />}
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

/** a thumb button: down / up callbacks; FIRE and REEL keep going while held */
function ActBtn({ cls, label, c1, off, cnt, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`wi-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {children}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}

/** the floating joystick: put a thumb anywhere on the left and slide to move */
function Joystick({ game, on }: { game: React.RefObject<Game | null>; on: boolean }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null);
  const end = () => { id.current = null; setSt(null); game.current?.setAxis(0, 0); };
  return (
    <div className="wi-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, d = Math.hypot(dx, dy), l = Math.min(54, d) / (d || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        const k = d < 6 ? 0 : Math.min(1, d / 42) / (d || 1);
        game.current?.setAxis(dx * k, dy * k);
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : on ? <span className="ghost"><Move className="size-5" /></span> : null}
    </div>
  );
}

function StageCard({ plan, phase }: { plan: StagePlan; phase: number }) {
  return (
    <div className="wi-card wi-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="wi-kicker truncate"><TreePalm className="size-3.5" />{plan.island.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.phases.length} phases</span>
      </div>
      <p className="wi-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-75">Boss: {plan.boss.name}</p>
      <div className="wi-zs">{plan.phases.map((r, i) => <span key={i} className={`wi-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#FF6A3A" }}>Resume: phase {phase + 1} · {plan.phases[phase]?.title}</p>}
      <div className="wi-bar"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  hearts: <HeartIcon className="size-8" stroke="#FF5A7A" />, power: <Target className="size-8" stroke="#FF6A3A" />, speed: <Gauge className="size-8" stroke="#1AA8A0" />, magnet: <Magnet className="size-8" stroke="#9A5AE8" />,
  bombs: <Bomb className="size-8" stroke="#FF8A3A" />, coins: <Clover className="size-8" stroke="#3AA85A" />, armor: <Shield className="size-8" stroke="#3A8AE8" />, jump: <ChevronsUp className="size-8" stroke="#E8A81A" />,
};
function GunIcon({ g }: { g: Gun }) {
  return g.chain ? <Zap className="size-8" stroke={g.color} strokeWidth={2.4} /> : g.lob || g.splash ? <Sparkles className="size-8" stroke={g.color} strokeWidth={2.4} /> : <Crosshair className="size-8" stroke={g.color} strokeWidth={2.4} />;
}
function Shop({ onChange }: { onChange: () => void }) {
  const s = useWish();
  const [tab, setTab] = useState<"blasters" | "bombs" | "wardrobe" | "upgrades">("blasters");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`wi-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p>{line && <p className="text-xs opacity-75">{line}</p>}{stats}</div>
      {owned ? <button type="button" disabled={on} className="wi-btn wi-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="wi-btn wi-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="wi-tabs">{(["blasters", "bombs", "wardrobe", "upgrades"] as const).map((t) => <button type="button" key={t} className={`wi-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "blasters" && GUNS.map((g) => buyRow(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, <GunIcon g={g} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="wi-stat"><span>Power {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Splash</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}{g.chain ? <span>Chains</span> : null}{g.lob ? <span>Lobs</span> : null}</div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke={b.color} strokeWidth={2.4} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
        <div className="wi-stat"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span></div>))}
      {tab === "wardrobe" && (
        <>
          <p className="wi-sub2">Skin</p>
          {SKINS.map((k) => buyRow(k.id, k.name, "", k.price, s.skins.includes(k.id), s.skin === k.id, <HeroIcon skin={k.id} outfit={s.outfit} hat={s.hat} />, () => s.buySkin(k.id), () => s.useSkin(k.id)))}
          <p className="wi-sub2">Outfit</p>
          {OUTFITS.map((o) => buyRow(o.id, o.name, o.pack !== "none" ? `With a ${o.pack === "jet" ? "jetpack" : o.pack}` : "", o.price, s.outfits.includes(o.id), s.outfit === o.id, <HeroIcon skin={s.skin} outfit={o.id} hat={s.hat} />, () => s.buyOutfit(o.id), () => s.useOutfit(o.id)))}
          <p className="wi-sub2">Hat</p>
          {HATS.map((h) => buyRow(h.id, h.name, "", h.price, s.hats.includes(h.id), s.hat === h.id, <HeroIcon skin={s.skin} outfit={s.outfit} hat={h.id} />, () => s.buyHat(h.id), () => s.useHat(h.id)))}
        </>
      )}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="wi-item">
              <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="wi-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="wi-btn wi-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="wi-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#1AA8A0" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill your bomb belt ({s.bombs}/{bombCap(s.upgrades.bombs)})</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE || s.bombs >= bombCap(s.upgrades.bombs)} className="wi-btn wi-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <label className="wi-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF6A3A" />Auto-fire (blasts the nearest raider in range by itself)</span><input type="checkbox" className="size-5 accent-[#2EC7C0]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Hearts {s.lives}/{MAX_LIVES} · {s.totals.raccoons.toLocaleString()} raiders splatted · {s.totals.fish} fish</p>
    </div>
  );
}

function IslandThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const t = ISLANDS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, sky = t.sky.day, g = c.createLinearGradient(0, 0, 0, H * 0.42);
    g.addColorStop(0, sky[0]); g.addColorStop(1, sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.42);
    const sea = c.createLinearGradient(0, H * 0.42, 0, H); sea.addColorStop(0, t.deep); sea.addColorStop(1, t.shallow); c.fillStyle = sea; c.fillRect(0, H * 0.42, W, H * 0.58);
    // the island seen low across the water: a sand rim, grass, a peak, a few houses and trees
    const cx = W / 2, cy = H * 0.66;
    c.fillStyle = t.foam; c.globalAlpha = 0.5; c.beginPath(); c.ellipse(cx, cy + 3, 64, 20, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.fillStyle = t.sand; c.beginPath(); c.ellipse(cx, cy, 60, 18, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = t.grass; c.beginPath(); c.ellipse(cx, cy - 3, 48, 13, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = t.cliff; c.beginPath(); c.moveTo(cx - 34, cy - 4); c.quadraticCurveTo(cx - 10, cy - 42, cx + 6, cy - 34); c.quadraticCurveTo(cx + 22, cy - 26, cx + 30, cy - 4); c.closePath(); c.fill();
    c.fillStyle = t.peak; c.beginPath(); c.moveTo(cx - 16, cy - 24); c.quadraticCurveTo(cx - 6, cy - 40, cx + 6, cy - 34); c.quadraticCurveTo(cx + 14, cy - 30, cx + 18, cy - 22); c.closePath(); c.fill();
    for (let i = 0; i < 4; i++) { const x = cx - 40 + i * 24 + ((index * 7 + i * 5) % 8), y = cy + 2 - (i % 2) * 4; c.fillStyle = t.houseA[i % t.houseA.length]; c.fillRect(x, y - 7, 10, 7); c.fillStyle = t.houseB[i % t.houseB.length]; c.beginPath(); c.moveTo(x - 2, y - 7); c.lineTo(x + 5, y - 13); c.lineTo(x + 12, y - 7); c.closePath(); c.fill(); }
    for (let i = 0; i < 3; i++) { const x = cx - 50 + i * 46, y = cy - 4; c.strokeStyle = "#8A5A3A"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2, y - 14); c.stroke(); c.fillStyle = t.grass2; c.beginPath(); c.arc(x + 2, y - 15, 6, 0, Math.PI * 2); c.fill(); }
    // the Wish Tree's glow on top
    const gl = c.createRadialGradient(cx, cy - 40, 1, cx, cy - 40, 18); gl.addColorStop(0, "rgba(255,250,200,.95)"); gl.addColorStop(1, "rgba(255,250,200,0)"); c.fillStyle = gl; c.fillRect(cx - 20, cy - 60, 40, 40);
  }, [index]);
  return <canvas ref={ref} />;
}
function Islands({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_ISLAND);
  return (
    <div>
      <div className="wi-worlds">
        {ISLANDS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_ISLAND, stage - 1 - i * STAGES_PER_ISLAND)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`wi-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <IslandThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{STAGES_PER_ISLAND} · {t.blurb}</p></div>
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
        [<Move key="i" className="size-5" stroke="#1AA8A0" />, "Phone: put a thumb on the left and slide to move. Computer: W A S D or the arrows. The camera follows you; JUMP (Space) jumps, and tap it again in the air for a double jump."],
        [<Sparkles key="i" className="size-5" stroke="#FF6A3A" />, "The Rummage Gang raccoons have drained the colour from the twelve isles. Every phase you win brings the colour back to one part of the island with a wave of light — win them all and the Wish Tree blooms."],
        [<Crosshair key="i" className="size-5" stroke="#FF6A3A" />, "FIRE (hold the mouse or J) blasts the nearest raider, tower or cage; AUTO fires by itself. BOMB (Q or right-click) clears a crowd. Red rings on the ground mean an attack is coming: move!"],
        [<Fish key="i" className="size-5" stroke="#3AA8FF" />, "Phases change all the time: Raider Rumble, Junk Camp, Cage Rescue, Sky Obby, Fishing Frenzy (walk to the end of the pier, CAST, HOOK on a bite, hold REEL but keep the line out of the red), Snack Shack (carry what the islanders order to the counter), Treasure Dig, Spy Hunt, Rebuild, Wish Tree Defence, Thief Chase and a boss."],
        [<Coins key="i" className="size-5" stroke="#E8A81A" />, "Grab coins, gems, hearts, bomb crates and power-ups: sprint sneakers, bubble shield, coin magnet, rapid fire, giant mode, spring boots, double coins and a seagull buddy. Coins buy blasters, bombs, outfits, hats and upgrades in the Shop."],
        [<Skull key="i" className="size-5" stroke="#F2463A" />, "Every stage ends with a boss. You're saved at the start of every phase — come back any time to the same spot — and the next stage starts by itself with a fly-over of the island."],
      ].map(([i, t], k) => <div key={k} className="wi-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="wi-btn wi-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="wi-btn wi-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`wi-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="wi-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Run and jump", phone: <><div className="wi-demo"><Pad c="#2EC7C0" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#2EC7C0" label="JUMP"><ChevronsUp className="size-7" /></Pad></div><p>Put a thumb anywhere on the left and slide it to run. JUMP jumps — tap it again in the air for a double jump. Spring pads in the Sky Obby launch you high!</p></>, web: <><div className="wi-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Space" wide /></div><p>W A S D or the arrows run. Space jumps — press it again in the air for a double jump.</p></> },
  { title: "Blast the Rummage Gang", phone: <><div className="wi-demo"><Pad c="#FF6A4A" label="FIRE"><Crosshair className="size-7" /></Pad><Pad c="#FF8A3A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>Hold FIRE to blast the nearest raccoon, tower or cage (AUTO does it for you). BOMB clears a crowd. Red rings on the ground mean an attack: move away!</p></>, web: <><div className="wi-demo"><Key k="Mouse" wide /><Key k="J" /><Key k="Q" /><Key k="Right-click" wide /></div><p>Hold the left mouse button (aim with it) or J to fire. Q or right-click throws a bomb. Red rings mean an attack is coming.</p></> },
  { title: "Fish, serve, dig and build", phone: <><div className="wi-demo"><Pad c="#3AA8FF" label="CAST / REEL"><Fish className="size-7" /></Pad></div><p>Fishing: walk to the end of the pier and tap CAST, tap HOOK on a bite, then hold REEL — let go when the line turns red. Snacks, building materials and treasure you just walk over and carry where the rings show.</p></>, web: <><div className="wi-demo"><Key k="E" /></div><p>Fishing: walk to the end of the pier and press E to cast, E again on a bite, then hold E to reel — let go when the line turns red. Snacks, materials and treasure you just walk over and carry where the rings show.</p></> },
  { title: "Phases and bosses", phone: <><p>Every stage is a long run of phases around one island, then a boss. Win a phase and the colour floods back. You&apos;re saved at every phase, and the next stage starts by itself.</p><p className="flex items-center gap-2"><Shirt className="size-5" stroke="#FF6A3A" />Spend coins in the Shop on blasters, bombs, outfits and upgrades.</p></>, web: <><p>Every stage is a long run of phases around one island, then a boss. Win a phase and the colour floods back. You&apos;re saved at every phase, and the next stage starts by itself. Esc pauses.</p><p className="flex items-center gap-2"><Shirt className="size-5" stroke="#FF6A3A" />Spend coins in the Shop on blasters, bombs, outfits and upgrades.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="wi-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="wi-tutcard wi-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="wi-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="wi-tabs m-0 p-1"><button type="button" className={`wi-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`wi-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="wi-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="wi-tutbody">{phone ? st.phone : st.web}</div>
        <div className="wi-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="wi-btn wi-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="wi-btn wi-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="wi-btn wi-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's go!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
