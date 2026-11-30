"use client";
// Treasure Smash: the screens around the 3D view — the home screen over a slow orbit of your current dig site, the HUD
// (stage and zone, health, the hoard counters, the map pieces, the detector's signal, the chest's status, coins, power
// timers, the Warden's bar), the thumb stick and the USE / JUMP / BOMB / SCAN pad, the cinematic stage cards
// ("Stage 12 started!"), the stage-clear banner that moves on by itself (no menu between stages), and the Shop
// (upgrades, supplies, hero suits), the world map and the help sheet with the play settings.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Pixelify_Sans } from "next/font/google";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, Heart, Zap, Magnet, Eye, Shield, Gem, Hammer, Bomb, Radar, Crosshair, ShoppingBag, Sparkles, Skull, Package } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type StageStats } from "../game";
import { stagePlan, MOD_LABEL, TOOL_UNLOCK } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS } from "../worlds";
import { AMMO, BOMBS, MAX_LEVEL, POWERS, TOOLS, UPGRADES, upgradeCost, type AmmoKind, type BombKind, type Levels, type PowerId } from "../gear";
import { HERO_SKINS, type SkinLook } from "../rigs";
import { useTrove, useTroveHydrated, type Ammo, type Bombs } from "../save";
import { FIRST_SOUNDS, TROVE_SOUNDS, sfx } from "../sound";
import { TroveMusic } from "../music";
import { mix, shade } from "../util";
import type { ToolKind } from "../blocks";
import { TROVE_CSS } from "./styles";

const pixel = Pixelify_Sans({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-pixel", display: "swap" });

type Sheet = "" | "shop" | "worlds" | "help";
interface Msg { id: number; big: string; sub?: string; color?: string }
function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#E8A317" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFD23F" />
      <path d="M2 2h1v3h-1zM3 1h2v1h-2z" fill="#FFF6C8" /><path d="M5 3h1v3h-1z" fill="#E8A317" />
    </svg>
  );
}
/** a pixel gold nugget */
function GoldIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M3 1h4v1h1v1h1v3h-1v1h-6v-1h-1v-3h1v-1h1z" fill="#E8A317" />
      <path d="M3 2h4v1h1v3h-6v-3h1z" fill="#FFD23F" /><path d="M3 2h2v1h-2zM2 3h1v1h-1z" fill="#FFF6C8" />
    </svg>
  );
}
function DiamondIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M1 1h6v1h1v2h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-2h1z" fill="#2E9BFF" />
      <path d="M1 2h6v2h-1v1h-1v1h-2v-1h-1v-1h-1z" fill="#7CF5FF" /><path d="M2 2h2v1h-2z" fill="#FFFFFF" />
    </svg>
  );
}
function MapPieceIcon({ on, size = 16 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges" style={{ opacity: on ? 1 : 0.32 }}>
      <path d="M0 1h3v1h2v-1h3v6h-3v-1h-2v1h-3z" fill={on ? "#F2DFA8" : "#8890a8"} />
      {on && <path d="M1 3h1v1h1v1h1v-1h1M5 3h1" stroke="#C8573A" strokeWidth="1" fill="none" />}
      {on && <path d="M5 5h1v1h-1z" fill="#E23B3B" />}
    </svg>
  );
}
const TOOL_ICON: Record<ToolKind, React.ReactNode> = {
  hammer: <Hammer className="size-7" strokeWidth={2.6} />, pistol: <Crosshair className="size-7" strokeWidth={2.6} />, smg: <Zap className="size-7" strokeWidth={2.6} />,
  shotgun: <Sparkles className="size-7" strokeWidth={2.4} />, rocket: <Bomb className="size-7" strokeWidth={2.4} />, laser: <Gem className="size-7" strokeWidth={2.4} />,
};
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  xray: <Eye className="size-5" stroke="#7CF5FF" strokeWidth={2.6} />, mega: <Hammer className="size-5" stroke="#FFD23F" strokeWidth={2.6} />,
  magnet: <Magnet className="size-5" stroke="#3EE08F" strokeWidth={2.6} />, rapid: <Zap className="size-5" fill="#FFD23F" stroke="#FF8F1F" />,
  shield: <Shield className="size-5" fill="#7CF5FF" stroke="#2E9BFF" />, sense: <Radar className="size-5" stroke="#B98AFF" strokeWidth={2.6} />,
};
const AMMO_OF = (t: ToolKind) => TOOLS.find((x) => x.id === t)!.ammo;

export default function TroveApp({ slug }: { slug: string; title: string }) {
  const ready = useTroveHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useTrove();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [cleared, setCleared] = useState<StageStats | null>(null);
  const [intro, setIntro] = useState<{ n: number; next: boolean; resume: boolean } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1400) => {
    const id = Math.random();
    setMsg({ id, big, sub, color });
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
    loadRef.current(0.3, "Burying the treasure");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(TROVE_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  const music = useRef<TroveMusic | null>(null);
  useEffect(() => {
    const m = new TroveMusic();
    music.current = m;
    m.title();
    return () => { m.dispose(); music.current = null; };
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "intro": setCleared(null); setIntro({ n: e.plan.n, next: e.next, resume: e.resume }); music.current?.stage(e.plan); break;
      case "go": setIntro(null); say("DIG IN!", undefined, "#FFD23F", 900); break;
      case "treasure":
        if (e.kind === "diamond") say("DIAMOND!", e.left ? `${e.left} still hidden` : undefined, "#7CF5FF", 1300);
        else toastIt(e.left ? `Gold! ${e.left} still hidden` : "That's the last of it!", "#FFD23F", 1300);
        break;
      case "zoneDone": toastIt(`${e.zone}: all found!`, "#3EE08F", 2200); break;
      case "allFound": say("ALL TREASURE FOUND!", "Now open the Grand Chest", "#FFD23F", 2800); break;
      case "chestLocked": toastIt(e.warden ? "The Vault Warden guards the chest — beat it first!" : `Locked: ${e.gold} gold and ${e.diamonds} diamonds still hidden`, "#FF8A5A", 2600); break;
      case "map": say("MAP PIECE!", e.n === 1 ? `The Grand Chest is somewhere in ${e.zone}` : e.n === 2 ? "It's close now — check the radar" : "The Grand Chest is marked!", "#F2DFA8", 2400); break;
      case "clear": {
        setCleared(e.stats);
        const s = useTrove.getState();
        s.setCoins(gameRef.current?.coins ?? s.coins);
        s.clear(e.stats.stage, e.stats.gold, e.stats.diamonds);
        useProfile.getState().earnCoins(5 + Math.floor(e.stats.stage / 20));
        if (e.stats.worldDone) sfx("worldClear", { delay: 0.5 });
        track("trove_clear", { stage: e.stats.stage });
        break;
      }
      case "down": say("Knocked out!", "Back to camp — your finds are safe", "#FF5D6C", 2000); break;
      case "pickup":
        if (e.what === "health") toastIt("+35 health", "#3EE08F");
        else if (e.what === "dynamite") toastIt("+1 dynamite", "#FF6B5A");
        else if (e.what === "bullets" || e.what === "shells" || e.what === "rockets" || e.what === "cells") toastIt(`+${e.n} ${AMMO[e.what].name.toLowerCase()}`, AMMO[e.what].color);
        break;
      case "power": toastIt(`${POWERS[e.id].name}!`, POWERS[e.id].color, 1800); break;
      case "warden": say("VAULT WARDEN!", e.name, "#FF5CE1", 2200); break;
      case "tool": say("NEW TOOL!", e.name, "#FFB627", 2200); break;
      case "supply": toastIt("Restocked: ammo, dynamite and health", "#3EE08F", 2000); break;
      case "noAmmo": toastIt(`Out of ${e.name.toLowerCase()} — grab more from crates or the camp`, "#FF8A5A", 2000); break;
      case "zone": toastIt(e.gold + e.diamonds ? `${e.name} · ${e.gold} gold · ${e.diamonds} diamonds hidden` : `${e.name} · nothing left here`, "#FFFFFF", 2000); break;
      case "scan": toastIt(e.found ? `Gold Sense: ${e.found} hidden near you!` : "Nothing in range — try another spot", e.found ? "#FFD23F" : "#B8C0E8", 1600); break;
      case "hint": toastIt(e.text, "#FFD23F", 2400); break;
      case "collapse": toastIt(e.n > 40 ? "TIMBER!!" : "Crash!", "#FFD23F", 1000); break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useTrove.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null, kitT: ReturnType<typeof setTimeout> | null = null;
    let kit: { ammo: Ammo; bombs: Bombs } | null = null;
    const g = new Game(host.current, {
      levels: s.levels, skin: s.skin, coins: s.coins, ammo: s.ammo, bombs: s.bombs, autoFire: s.autoFire, sens: s.sens,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useTrove.getState().setCoins(coinsRef.current); }, 900); },
      onFound: (stage, found) => useTrove.getState().setFound(stage, found),
      onKit: (ammo, bombs) => { kit = { ammo, bombs }; if (!kitT) kitT = setTimeout(() => { kitT = null; if (kit) useTrove.getState().setKit(kit.ammo, kit.bombs); }, 700); },
    });
    gameRef.current = g;
    g.load(s.stage, "attract", s.foundStage === s.stage ? s.found : []);
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => {
      if (flush) { clearTimeout(flush); useTrove.getState().setCoins(coinsRef.current); }
      if (kitT) { clearTimeout(kitT); if (kit) useTrove.getState().setKit(kit.ammo, kit.bombs); }
      g.dispose(); gameRef.current = null; setGameReady(false);
    };
  }, [ready]);

  // the Warden and the last few treasures turn the band up
  const fever = !!hud?.warden || (!!hud && hud.goldTotal + hud.diamondsTotal - hud.gold - hud.diamonds <= 3 && hud.mode === "play");
  useEffect(() => { music.current?.fever(fever); }, [fever]);

  useEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); } else { g.start(); music.current?.resume(); }
  }, [paused]);

  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    sfx("tap");
    setSheet("");
    setScreen("play");
    g.play();
    if (!useTrove.getState().seenHelp) setTimeout(() => toastIt(touchDevice ? "Left thumb: move · Right thumb: look · USE to smash" : "WASD move · Mouse aim · Click smash/shoot · R scan · G bomb", "#FFD23F", 3600), 5000);
    useTrove.getState().sawHelp();
  }, [toastIt, touchDevice]);

  const home = useCallback(() => {
    const g = gameRef.current;
    setCleared(null); setIntro(null);
    setScreen("home");
    const s = useTrove.getState();
    if (g) g.load(s.stage, "attract", s.foundStage === s.stage ? s.found : []);
    music.current?.title();
  }, []);

  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this dig", icon: "🔄", onSelect: () => { setCleared(null); useTrove.getState().setFound(gameRef.current?.stage ?? 1, []); gameRef.current?.restartStage(); } },
      { id: "shop", label: "Shop", icon: "🛒", onSelect: () => { home(); setSheet("shop"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 4600); return () => clearTimeout(id); } }, [cleared]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const wi = Math.min(WORLDS.length - 1, Math.floor((Math.min(save.stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
  const acc = hud?.accent ?? WORLDS.find((w) => w.id === plan.world)!.accent;
  const travel = hud?.mode === "travel";
  const introPlan = intro ? stagePlan(intro.n) : null;
  const resumeFound = save.foundStage === save.stage ? save.found.length : 0;

  return (
    <div className={`tr-root ${pixel.variable}`} style={{ ["--acc" as string]: acc, ["--fade" as string]: "#FFF4D6" }} data-slug={slug}>
      <style>{TROVE_CSS}</style>
      <div ref={host} className="tr-stage" />

      {screen === "home" && (
        <div className="tr-ui">
          <div className="tr-home">
            <div className="flex flex-col items-center gap-3">
              <div className="tr-logo" aria-label="Treasure Smash">
                <span className="l1" style={{ ["--c" as string]: "#FFD23F", ["--d" as string]: "#A8540C", fontSize: "clamp(44px,13.5vw,96px)" }}>TREASURE</span>
                <span className="l2" style={{ ["--c" as string]: "#7CF5FF", ["--d" as string]: "#1D4ED8", animationDelay: ".12s", fontSize: "clamp(52px,16vw,112px)" }}>SMASH</span>
              </div>
              <p className="tr-tag">Smash · Dig · Blast · Find it all</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <div className="tr-card tr-panel">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold tracking-[.16em] uppercase opacity-70">{plan.remix ? "Endless remix" : `World ${wi + 1} of ${WORLDS.length} · ${WORLDS[wi].name}`}</p>
                    <p className="tr-px truncate text-2xl font-bold">{plan.title}</p>
                    <p className="flex items-center gap-1.5 truncate text-sm font-bold opacity-90"><GoldIcon size={15} />{plan.gold}<DiamondIcon size={15} />{plan.diamonds}<span className="opacity-70">· {plan.zones.length} zones</span></p>
                  </div>
                  <span className="tr-pill tr-panel shrink-0"><CoinIcon />{save.coins.toLocaleString()}</span>
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-xs font-bold opacity-80"><span>{resumeFound ? `Dig in progress · ${resumeFound} found` : plan.remix ? "Remix" : `Stage ${plan.local} of ${STAGES_PER_WORLD}`}</span><span>{save.stage} / {DESIGNED_STAGES}{save.stage > DESIGNED_STAGES ? "+" : ""}</span></div>
                  <div className="tr-bar"><i style={{ width: `${(resumeFound ? resumeFound / (plan.gold + plan.diamonds + plan.maps) : plan.local / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <button type="button" className="tr-btn tr-cta tr-shine w-[min(430px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="tr-px font-bold">{resumeFound ? "CONTINUE" : save.stage === 1 ? "PLAY" : `STAGE ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(430px,100%)] grid-cols-3 gap-2">
                <button type="button" className="tr-btn tr-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="tr-btn tr-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" /> Worlds</button>
                <button type="button" className="tr-btn tr-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="tr-hud">
          <div className="tr-top">
            <div className="flex min-w-0 flex-col">
              <div className="tr-chip tr-panel">
                <span className="tr-badge">{hud.stage}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm leading-tight font-extrabold">{hud.title}</span>
                  <span className="tr-zone"><span className="min-w-0 truncate">{hud.zone}</span>{(hud.zoneGold > 0 || hud.zoneDiamonds > 0) && <span className="inline-flex shrink-0 items-center gap-1 opacity-90">·<GoldIcon size={12} />{hud.zoneGold}<DiamondIcon size={12} />{hud.zoneDiamonds}</span>}</span>
                </span>
              </div>
              <div className="tr-meters">
                <div className="tr-meter tr-panel">
                  <Heart className="size-[16px]" fill="#FF4F7A" stroke="none" />
                  <span className="tr-mbar"><i style={{ width: `${Math.max(2, (hud.hp / hud.maxHp) * 100)}%`, background: hud.hp / hud.maxHp > 0.5 ? "#3EE08F" : hud.hp / hud.maxHp > 0.25 ? "#FFB627" : "#FF3B4E" }} /></span>
                </div>
              </div>
              <div className="tr-loot tr-panel">
                <b className={hud.gold >= hud.goldTotal ? "done" : ""}><GoldIcon />{hud.gold}/{hud.goldTotal}</b>
                <b className={hud.diamonds >= hud.diamondsTotal ? "done" : ""}><DiamondIcon />{hud.diamonds}/{hud.diamondsTotal}</b>
                <b>{Array.from({ length: hud.mapsTotal }, (_, i) => <MapPieceIcon key={i} on={i < hud.maps} />)}</b>
                <span className="tr-sig" title="Detector">{[0.08, 0.3, 0.55, 0.8].map((th, i) => <i key={i} className={hud.signal > th ? "on" : ""} style={{ height: 5 + i * 3.5 }} />)}</span>
              </div>
              <div className="tr-chest tr-panel" style={{ color: hud.chest === "exact" || hud.chestDist !== null ? "#FFD23F" : "#F2DFA8" }}>
                <Package className="size-4" />
                {hud.chestDist !== null ? `Grand Chest · ${hud.chestDist} m` : hud.chest === "near" ? "Chest: close — see radar" : hud.chest === "zone" ? `Chest: in ${hud.chestZone}` : "Chest: find the map pieces"}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="tr-pill tr-panel"><CoinIcon />{hud.coins.toLocaleString()}</span>
            </div>
          </div>
          {hud.warden && (
            <div className="tr-warden tr-panel">
              <p className="tr-px mb-1 flex items-center justify-center gap-1.5 text-sm font-bold tracking-wide" style={{ color: "#FF9AF5" }}><Skull className="size-4" />{hud.warden.name}</p>
              <span className="tr-mbar block"><i style={{ width: `${hud.warden.hp * 100}%`, background: "linear-gradient(90deg,#FF3DF0,#FF7A3D)" }} /></span>
            </div>
          )}
          {hud.powers.length > 0 && (
            <div className="tr-powers" style={{ top: touchDevice ? "calc(var(--safe-top) + 258px)" : "calc(var(--safe-top) + 240px)" }}>
              {hud.powers.map((p) => (
                <div key={p.id} className="tr-power" title={POWERS[p.id].name}>
                  <svg className="tr-ring" viewBox="0 0 48 48"><rect x="3" y="3" width="42" height="42" rx="12" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="4" /><rect x="3" y="3" width="42" height="42" rx="12" fill="none" stroke={POWERS[p.id].color} strokeWidth="4" pathLength={100} strokeDasharray={`${(p.left / p.secs) * 100} 100`} /></svg>
                  {POWER_ICON[p.id]}
                </div>
              ))}
            </div>
          )}
          {hud.mode === "play" && hud.interact && (
            <button type="button" className={`tr-act ${hud.interact === "locked" ? "locked" : ""}`} onPointerDown={(e) => { e.preventDefault(); gameRef.current?.interact(); }}>
              {hud.interact === "supply" ? "TAKE SUPPLIES" : hud.interact === "open" ? "OPEN THE CHEST!" : "CHEST LOCKED"}{!touchDevice && <span className="ml-2 text-sm opacity-70">[F]</span>}
            </button>
          )}
          {hud.mode === "play" && touchDevice && <TouchControls game={gameRef} hud={hud} />}
          {hud.mode === "play" && !touchDevice && <ToolBar hud={hud} />}
          {hud.mode === "play" && !touchDevice && <div className="tr-keys tr-panel">WASD move · mouse aim · click use · right-click / G bomb · R scan · Q/E or 1–6 tools · F open · Space jump</div>}
          {hud.mode === "intro" && <div className="absolute inset-0 pointer-events-auto" onPointerDown={() => gameRef.current?.skipIntro()} />}
        </div>
      )}

      <motion.div className="tr-fade" initial={false} animate={{ opacity: travel ? 1 : 0 }} transition={{ duration: travel ? 0.9 : 0.6 }} />

      <AnimatePresence>
        {screen === "play" && intro && introPlan && hud?.mode === "intro" && (
          <motion.div key={`intro-${intro.n}`} className="tr-intro" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.4 }}>
            <span className="tr-kicker">{intro.next ? `Stage ${intro.n} started!` : intro.resume ? `Stage ${intro.n} · back to the dig` : introPlan.remix ? `Remix · Stage ${intro.n}` : `Stage ${intro.n}`}</span>
            <p className="tr-big mt-3" style={{ fontSize: "clamp(32px,9.5vw,70px)" }}>{introPlan.title}</p>
            <div className="tr-goal tr-panel"><GoldIcon />{introPlan.gold} gold <DiamondIcon />{introPlan.diamonds} diamonds <Package className="size-4" />1 Grand Chest</div>
            <div className="tr-mods">{introPlan.zones.map((z) => <span key={z.name} style={{ background: "rgba(20,18,40,.85)", border: "1px solid rgba(255,214,90,.35)" }}>{z.name}</span>)}</div>
            {introPlan.mods.length > 0 && <div className="tr-mods">{introPlan.mods.map((m) => <span key={m}>{MOD_LABEL[m]}</span>)}</div>}
            {introPlan.warden && <p className="tr-sub" style={{ color: "#FF9AF5" }}>{introPlan.wardenName} guards the chest!</p>}
            {introPlan.finale && <p className="tr-sub" style={{ color: "#FFD23F" }}>World finale!</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {screen === "play" && hud?.mode === "intro" && <p className="tr-skip">Tap to skip</p>}

      <div className="tr-wrap tr-clearwrap"><AnimatePresence>{cleared && screen === "play" && <ClearBanner key={cleared.stage} r={cleared} />}</AnimatePresence></div>
      <div className="tr-wrap tr-popwrap"><AnimatePresence>
        {msg && (
          <motion.div key={msg.id} className="tr-pop" initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.25 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}>
            <p className="tr-big" style={{ color: msg.color }}>{msg.big}</p>
            {msg.sub && <p className="tr-sub">{msg.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence></div>
      <div className="tr-wrap tr-toastwrap"><AnimatePresence>
        {toast && <motion.div key={toast.id} className="tr-toast tr-panel" style={{ color: toast.color }} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>{toast.text}</motion.div>}
      </AnimatePresence></div>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="tr-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="tr-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="tr-grab" />
              <div className="mb-3 flex items-center justify-between">
                <p className="tr-px text-2xl font-bold">{sheet === "shop" ? "Shop" : sheet === "worlds" ? "Worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="tr-btn tr-ghost size-10 !rounded-xl p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="tr-scroll">
                {sheet === "shop" && <Shop game={gameRef} />}
                {sheet === "worlds" && <Worlds stage={save.stage} />}
                {sheet === "help" && <Help onPlay={play} game={gameRef} />}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------------ touch controls: a floating stick, look by dragging, the action pad
function TouchControls({ game, hud }: { game: React.RefObject<Game | null>; hud: Hud }) {
  const [stick, setStick] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [on, setOn] = useState<"" | "use" | "jump" | "bomb" | "scan" | "tool">("");
  const roles = useRef(new Map<number, { role: "stick" | "look" | "use"; x: number; y: number; ox: number; oy: number }>());
  const R = 52;
  const down = (e: React.PointerEvent<HTMLElement>) => {
    const role = (e.currentTarget.dataset.role ?? "look") as "stick" | "look" | "use";
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    roles.current.set(e.pointerId, { role, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
    if (role === "stick") setStick({ x: e.clientX, y: e.clientY, kx: 0, ky: 0 });
    if (role === "use") { setOn("use"); game.current?.setUse(true); }
  };
  const move = (e: React.PointerEvent) => {
    const r = roles.current.get(e.pointerId);
    if (!r) return;
    const g = game.current;
    if (r.role === "stick") {
      let dx = e.clientX - r.ox, dy = e.clientY - r.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
      g?.setMove(dx / R, -dy / R);
      setStick({ x: r.ox, y: r.oy, kx: dx, ky: dy });
    } else {
      // dragging off the USE button aims too, like the look area
      g?.look(e.clientX - r.x, e.clientY - r.y);
      r.x = e.clientX; r.y = e.clientY;
    }
  };
  const up = (e: React.PointerEvent) => {
    const r = roles.current.get(e.pointerId);
    if (!r) return;
    roles.current.delete(e.pointerId);
    if (r.role === "stick") { setStick(null); game.current?.setMove(0, 0); }
    if (r.role === "use") { setOn(""); game.current?.setUse(false); }
  };
  useEffect(() => () => { game.current?.setMove(0, 0); game.current?.setUse(false); }, [game]);
  const tap = (k: typeof on, f: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); setOn(k); f(); },
    onPointerUp: () => setOn(""), onPointerCancel: () => setOn(""),
  });
  const ammoKind = AMMO_OF(hud.tool);
  const toolName = TOOLS.find((t) => t.id === hud.tool)!.short;
  return (
    <>
      <div className="tr-left" data-role="stick" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="tr-right" data-role="look" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {stick ? (
        <div className="tr-stick" style={{ left: stick.x, top: stick.y }}><div className="tr-knob" style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div>
      ) : <div className="tr-stickhint">MOVE</div>}
      <div className="tr-pad">
        <div className={`tr-b tr-use ${hud.tool !== "hammer" ? "gun" : ""} ${on === "use" ? "on" : ""}`} data-role="use" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {TOOL_ICON[hud.tool]}
          <small>{hud.tool === "hammer" ? "SMASH" : "FIRE"}</small>
          {ammoKind && <em style={{ color: AMMO[ammoKind].color }}>{hud.ammo[ammoKind]}</em>}
        </div>
        <div className={`tr-b tr-jumpb ${on === "jump" ? "on" : ""}`} {...tap("jump", () => game.current?.jump())}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V6M6 11l6-6 6 6" /></svg>
          <small>JUMP</small>
        </div>
        <div className={`tr-b tr-bombb ${on === "bomb" ? "on" : ""}`} {...tap("bomb", () => game.current?.throwBomb())}>
          <Bomb className="size-6" strokeWidth={2.6} />
          <small>{hud.bomb === "dynamite" ? "TNT" : hud.bomb === "cluster" ? "CLUSTER" : "MEGA"}</small>
          <em style={{ color: BOMBS[hud.bomb].color }}>{hud.bombs[hud.bomb]}</em>
        </div>
        <div className={`tr-b tr-scanb ${hud.scan >= 1 ? "ready" : ""} ${on === "scan" ? "on" : ""}`} {...tap("scan", () => game.current?.scan())}>
          <svg className="tr-ring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="5" /><circle cx="40" cy="40" r="36" fill="none" stroke="#FFD23F" strokeWidth="5" pathLength={100} strokeDasharray={`${hud.scan * 100} 100`} /></svg>
          <Radar className="size-7" strokeWidth={2.6} />
          <small>SCAN</small>
        </div>
        <div className={`tr-b tr-toolb ${on === "tool" ? "on" : ""}`} {...tap("tool", () => game.current?.cycleTool(1))}>
          <span className="text-[11px] font-black leading-none">{toolName}</span>
          <small>SWAP ⟳</small>
        </div>
      </div>
    </>
  );
}

/** desktop: the tools by number key, with their ammo */
function ToolBar({ hud }: { hud: Hud }) {
  return (
    <div className="tr-tools">
      {hud.tools.map((t, i) => {
        const a = AMMO_OF(t);
        return (
          <div key={t} className={`tr-slot tr-panel ${t === hud.tool ? "on" : ""}`}>
            <i>{i + 1}</i>
            <span className="scale-75">{TOOL_ICON[t]}</span>
            <span>{TOOLS.find((x) => x.id === t)!.short}{a ? <><br /><u>{hud.ammo[a]}</u></> : null}</span>
          </div>
        );
      })}
      <div className="tr-slot tr-panel"><i>G</i><Bomb className="size-5" /><span>{BOMBS[hud.bomb].name.split(" ")[0]}<br /><u>{hud.bombs[hud.bomb]}</u></span></div>
      <div className="tr-slot tr-panel" style={{ color: hud.scan >= 1 ? "#FFD23F" : "#fff" }}><i>R</i><Radar className="size-5" /><span>Scan<br /><u>{hud.scan >= 1 ? "ready" : `${Math.round(hud.scan * 100)}%`}</u></span></div>
    </div>
  );
}

// ------------------------------------------------------------------ the stage-clear banner (no buttons: the game moves on by itself)
function ClearBanner({ r }: { r: StageStats }) {
  const next = stagePlan(r.stage + 1);
  const m = Math.floor(r.time / 60), s = Math.floor(r.time % 60);
  return (
    <motion.div className="tr-clear" initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
      <p className="text-xs font-extrabold tracking-[.2em] uppercase opacity-85">{r.worldDone ? "World complete" : `Stage ${r.stage}`}</p>
      <p className="tr-big" style={{ color: r.worldDone ? "#FFD23F" : "#fff", fontSize: "clamp(34px,10vw,68px)" }}>{r.worldDone ? "WORLD CLEAR!" : "HOARD FOUND!"}</p>
      <div className="tr-loot !mx-auto mt-3 tr-panel">
        <b><GoldIcon />{r.gold}</b><b><DiamondIcon />{r.diamonds}</b><b><CoinIcon />+{r.coins}</b><b>⏱ {m}:{String(s).padStart(2, "0")}</b>
      </div>
      <p className="tr-sub mt-3">Next dig: {next.remix ? "Remix" : `Stage ${next.n}`} · {next.title}</p>
    </motion.div>
  );
}

// ------------------------------------------------------------------ shop: upgrades, supplies and hero suits
function SkinPreview({ look }: { look: SkinLook }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 16; cv.height = 20;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 16, 20);
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    // a front view: miner's helmet with the lamp, goggles, face, scarf and jacket, the hammer, trousers and boots
    px(3, 0, 10, 3, look.a); px(3, 0, 10, 1, shade(look.a, 0.15)); px(7, 0, 2, 2, look.glow);
    px(3, 3, 10, 5, look.skin); px(4, 3, 3, 2, "#7CC8E8"); px(9, 3, 3, 2, "#7CC8E8"); px(5, 5, 1, 1, "#2a1e1a"); px(10, 5, 1, 1, "#2a1e1a"); px(6, 7, 4, 1, shade(look.skin, -0.4));
    px(4, 8, 8, 2, "#E23B3B"); px(4, 10, 8, 4, look.b); px(4, 13, 8, 1, look.dark);
    px(1, 8, 3, 5, look.b); px(12, 8, 3, 5, look.b);
    px(14, 4, 1, 9, "#8A5A35"); px(13, 2, 3, 3, "#C8CCD8");
    px(4, 14, 3, 5, look.c); px(9, 14, 3, 5, look.c); px(4, 18, 3, 2, "#4A3226"); px(9, 18, 3, 2, "#4A3226");
  }, [look]);
  return <canvas ref={ref} />;
}
const SUPPLIES: { id: string; label: string; price: number; give: (a: Ammo, b: Bombs) => void; unlock: number }[] = [
  { id: "bullets", label: `${AMMO.bullets.per * 2} bullets`, price: 60, give: (a) => { a.bullets = Math.min(AMMO.bullets.max * 2, a.bullets + AMMO.bullets.per * 2); }, unlock: 1 },
  { id: "dynamite", label: "3 dynamite", price: 90, give: (_a, b) => { b.dynamite = Math.min(14, b.dynamite + 3); }, unlock: 1 },
  { id: "shells", label: `${AMMO.shells.per * 2} shells`, price: 90, give: (a) => { a.shells = Math.min(AMMO.shells.max * 2, a.shells + AMMO.shells.per * 2); }, unlock: TOOL_UNLOCK.shotgun },
  { id: "cluster", label: "2 cluster bombs", price: 120, give: (_a, b) => { b.cluster = Math.min(10, b.cluster + 2); }, unlock: TOOL_UNLOCK.cluster },
  { id: "rockets", label: `${AMMO.rockets.per * 2} rockets`, price: 160, give: (a) => { a.rockets = Math.min(AMMO.rockets.max * 2, a.rockets + AMMO.rockets.per * 2); }, unlock: TOOL_UNLOCK.rocket },
  { id: "mega", label: "1 Mega TNT", price: 260, give: (_a, b) => { b.mega = Math.min(5, b.mega + 1); }, unlock: TOOL_UNLOCK.mega },
  { id: "cells", label: `${AMMO.cells.per * 2} laser cells`, price: 140, give: (a) => { a.cells = Math.min(AMMO.cells.max * 2, a.cells + AMMO.cells.per * 2); }, unlock: TOOL_UNLOCK.laser },
];
function Shop({ game }: { game: React.RefObject<Game | null> }) {
  const s = useTrove();
  const [tab, setTab] = useState<"gear" | "supplies" | "skins">("gear");
  const buySupply = (it: (typeof SUPPLIES)[number]) => {
    const st = useTrove.getState();
    if (st.coins < it.price) return;
    const g = game.current;
    const a = { ...(g?.ammo ?? st.ammo) }, b = { ...(g?.bombs ?? st.bombs) };
    it.give(a, b);
    st.setCoins(st.coins - it.price);
    st.setKit(a, b);
    g?.setKit(a, b, st.coins - it.price);
    sfx("buy");
  };
  return (
    <div>
      <div className="tr-tabs">
        <button type="button" className={tab === "gear" ? "on" : ""} onClick={() => { sfx("tap"); setTab("gear"); }}>Upgrades</button>
        <button type="button" className={tab === "supplies" ? "on" : ""} onClick={() => { sfx("tap"); setTab("supplies"); }}>Supplies</button>
        <button type="button" className={tab === "skins" ? "on" : ""} onClick={() => { sfx("tap"); setTab("skins"); }}>Hunters</button>
      </div>
      {tab === "gear" && UPGRADES.map((u) => {
        const level = s.levels[u.id], cost = upgradeCost(level), max = level >= MAX_LEVEL;
        return (
          <div key={u.id} className="tr-up">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{u.label}</p>
              <p className="text-xs opacity-70">{u.hint}</p>
              <div className="tr-dots">{Array.from({ length: MAX_LEVEL }, (_, i) => <i key={i} className={i < level ? "on" : ""} />)}</div>
            </div>
            <button type="button" disabled={max || s.coins < cost} className={`tr-btn ${max ? "tr-ghost" : "tr-cta"} px-3 py-2 text-sm disabled:opacity-50`}
              onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); game.current?.setLevels(useTrove.getState().levels as Levels); if (game.current) game.current.coins = useTrove.getState().coins; } }}>
              {max ? <><Check className="size-4" /> Max</> : <><CoinIcon size={16} />{cost.toLocaleString()}</>}
            </button>
          </div>
        );
      })}
      {tab === "supplies" && (
        <div>
          <div className="tr-up">
            <div className="min-w-0 flex-1 text-sm font-bold">
              <p>You carry: {(["bullets", "shells", "rockets", "cells"] as AmmoKind[]).filter((k) => s.ammo[k] > 0 || k === "bullets").map((k) => `${s.ammo[k]} ${AMMO[k].name.toLowerCase()}`).join(" · ")}</p>
              <p className="mt-1">Bombs: {(["dynamite", "cluster", "mega"] as BombKind[]).map((k) => `${s.bombs[k]} ${BOMBS[k].name.toLowerCase()}`).join(" · ")}</p>
            </div>
          </div>
          {SUPPLIES.filter((it) => it.unlock <= s.stage).map((it) => (
            <div key={it.id} className="tr-up">
              <div className="min-w-0 flex-1"><p className="font-extrabold">{it.label}</p></div>
              <button type="button" disabled={s.coins < it.price} className="tr-btn tr-cta px-3 py-2 text-sm disabled:opacity-50" onClick={() => buySupply(it)}><CoinIcon size={16} />{it.price}</button>
            </div>
          ))}
          <p className="mt-2 text-center text-xs opacity-70">More tools unlock as you go: the Rattler at stage {TOOL_UNLOCK.smg}, the Boomstick at {TOOL_UNLOCK.shotgun}, the Rock Breaker at {TOOL_UNLOCK.rocket}, the Gem Laser at {TOOL_UNLOCK.laser}.</p>
        </div>
      )}
      {tab === "skins" && (
        <div className="tr-skins">
          {HERO_SKINS.map((k) => {
            const owned = s.skins.includes(k.id), on = s.skin === k.id;
            return (
              <button type="button" key={k.id} className={`tr-skin ${on ? "sel" : ""}`} onClick={() => {
                if (owned) { s.wear(k.id); game.current?.setSkin(k.id); sfx("tap"); }
                else if (s.buySkin(k.id)) { game.current?.setSkin(k.id); if (game.current) game.current.coins = useTrove.getState().coins; sfx("buy"); }
              }}>
                <SkinPreview look={k.look} />
                <p className="tr-px mt-1 text-lg font-bold">{k.name}</p>
                <p className="text-xs font-bold opacity-80">{on ? "✔ Digging" : owned ? "Owned" : s.coins >= k.price ? <span className="inline-flex items-center gap-1"><CoinIcon size={14} />{k.price.toLocaleString()}</span> : <span className="inline-flex items-center gap-1"><Lock className="size-3" /><CoinIcon size={14} />{k.price.toLocaleString()}</span>}</p>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-80">You have <CoinIcon size={16} />{s.coins.toLocaleString()}</p>
    </div>
  );
}

// ------------------------------------------------------------------ world map
function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const W = 80, H = 55;
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!;
    const w = WORLDS[index], s = w.sky;
    for (let y = 0; y < H; y++) { c.fillStyle = mix(s.top, s.bot, Math.floor((y / H) * 8) / 7); c.fillRect(0, y, W, 1); }
    c.fillStyle = s.sun; c.fillRect(56, 8, 6, 6);
    for (let x = 0; x < W; x += 4) { const h = 6 + Math.abs(Math.sin(x * 0.21 + index) * 14) + Math.abs(Math.sin(x * 0.07 + index * 3)) * 8; c.fillStyle = mix(w.skyCol[0], s.fog, 0.3); c.fillRect(x, H - 16 - h, 4, h); }
    c.fillStyle = w.pal.top; c.fillRect(0, H - 16, W, 3);
    // the ground in layers, with buried treasure
    c.fillStyle = w.pal.soil; c.fillRect(0, H - 13, W, 5);
    c.fillStyle = w.pal.stone; c.fillRect(0, H - 8, W, 8);
    c.fillStyle = "#FFD23F"; c.fillRect(18, H - 10, 3, 2); c.fillRect(52, H - 5, 3, 2);
    c.fillStyle = "#7CF5FF"; c.fillRect(36, H - 4, 3, 3);
    c.fillStyle = w.pal.marble; c.fillRect(62, H - 30, 6, 14); c.fillStyle = "#FFD23F"; c.fillRect(63, H - 33, 4, 3);
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD);
  return (
    <div>
      <div className="tr-worlds">
        {WORLDS.map((w, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_WORLD, stage - 1 - i * STAGES_PER_WORLD));
          const lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={w.id} className={`tr-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="tr-wl">
                <p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{w.name}</p>
                <p className="text-[11px] font-bold opacity-80">{done}/{STAGES_PER_WORLD} digs{w.gravity < 22 ? " · low gravity" : ""}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-80">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages done! You're on remix ${stage - DESIGNED_STAGES} — they never end.` : `Clear all ${DESIGNED_STAGES} stages to unlock endless remixes.`}</p>
    </div>
  );
}

function Help({ onPlay, game }: { onPlay: () => void; game: React.RefObject<Game | null> }) {
  const s = useTrove();
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Hammer key="i" className="size-5" stroke="#FFD23F" />, "Phone: drag the left side to move and the right side to look; USE smashes or shoots. Computer: WASD to move, click to aim with the mouse, click to use, Space to jump, Q/E or 1–6 to switch tools."],
        [<GoldIcon key="i" size={20} />, "Every stage hides gold and diamonds inside blocks: walls, crates, barrels, pots, hay, tree trunks, rocks, statues, iron safes, under the ground and deep in the rock. Break the block and it pops out."],
        [<Radar key="i" className="size-5" stroke="#FFD23F" />, "The detector beeps faster near hidden treasure (watch the bars). SCAN (R) shows everything within range through the walls for a few seconds, then recharges. Glints give some away."],
        [<Package key="i" className="size-5" stroke="#F2DFA8" />, "Find the three torn map pieces to locate the Grand Diamond Chest in its buried vault. It opens only when every piece of gold and every diamond has been found."],
        [<Bomb key="i" className="size-5" stroke="#FF6B5A" />, "The hammer is great on soil, sand, wood and pots but can't touch granite or iron. Use guns on stone and granite; rockets, the laser and bombs (G / right-click) for iron safes and the vault."],
        [<Skull key="i" className="size-5" stroke="#FF6B5A" />, "Guardians roam every zone — scarabs, bats, skeletons, mimics that look like crates, rock crabs and clay golems. Smash cursed urns to stop more coming. Every tenth stage the Vault Warden guards the chest."],
        [<Shield key="i" className="size-5" stroke="#3EE08F" />, "Out of ammo? The supply crate at camp refills you every minute. Coins buy upgrades, supplies and new hunters in the Shop. Your dig is saved: leave and come back to the same site."],
      ].map(([i, t], k) => (
        <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>
      ))}
      <div className="mt-1 flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Auto-fire</b><br /><span className="text-xs opacity-75">On phones, guns fire by themselves when a guardian is in your sights</span></span>
        <button type="button" aria-label="Auto-fire" className={`tr-toggle ${s.autoFire ? "on" : ""}`} onClick={() => { s.setAutoFire(!s.autoFire); game.current?.setAutoFire(!s.autoFire); sfx("tap"); }}><i /></button>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Look speed</b></span>
        <input type="range" min={0.4} max={2.2} step={0.1} value={s.sens} onChange={(e) => { const v = Number(e.target.value); s.setSens(v); game.current?.setSens(v); }} className="w-40" />
      </div>
      <button type="button" className="tr-btn tr-cta mt-2 py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Let&apos;s dig</button>
    </div>
  );
}
