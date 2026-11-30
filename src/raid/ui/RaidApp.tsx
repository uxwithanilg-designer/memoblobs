"use client";
// Blockfire Raiders: the screens around the 3D view — the home screen over a slow orbit of your next raid with the
// raider picker, the HUD (stage, zone and its target with progress, health, perk cards in play, coins, the gun and
// its magazine, grenades, the ability, boosts, a boss or champion bar, the beacon's health), the thumb stick and the
// FIRE / JUMP / GRENADE / ABILITY / RELOAD / SWAP pad, the perk-card pick between zones, the cinematic stage cards
// ("Stage 12 started!"), the raid-complete banner that moves on by itself (no menu between stages), and the Shop
// (upgrades and raiders), the world map and the help sheet with the play settings.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Pixelify_Sans } from "next/font/google";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, Heart, Bomb, Crosshair, ShoppingBag, Skull, RotateCcw, Repeat, Zap, Users, Target, Shield } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type Boost, type GameEvent, type Hud, type StageStats } from "../game";
import { stagePlan, MOD_LABEL, OBJ_LABEL, CONCEPT_LABEL, type Objective } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_WORLD, WORLDS } from "../worlds";
import { ABILITIES, GUNS, HEROES, RARITY, RARITY_COLOR, UPGRADES, heroOf, perkOf, upgradeCost, type Hero, type Levels } from "../gear";
import { useRaid, useRaidHydrated } from "../save";
import { FIRST_SOUNDS, RAID_SOUNDS, sfx } from "../sound";
import { RaidMusic } from "../music";
import { mix, shade } from "../util";
import { RAID_CSS } from "./styles";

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
const OBJ_ICON: Record<Objective, string> = { purge: "⚔️", nests: "🪺", defend: "🛡️", rescue: "🔓", relics: "🔋", elite: "👑", hold: "🎯", rift: "🌀", boss: "💀" };
const OBJ_COLOR: Record<Objective, string> = { purge: "#FF6B5A", nests: "#C86BFF", defend: "#7CF5FF", rescue: "#5AB8FF", relics: "#7CF5FF", elite: "#FF8A3D", hold: "#FFD23F", rift: "#FF5CE1", boss: "#FF5CE1" };
const BOOST: Record<Boost, { name: string; color: string }> = { rage: { name: "RAGE · damage ×1.5", color: "#FF6B5A" }, haste: { name: "HASTE · fire rate ×1.5", color: "#FFD23F" }, aegis: { name: "AEGIS · invincible", color: "#7CF5FF" } };

export default function RaidApp({ slug }: { slug: string; title: string }) {
  const ready = useRaidHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useRaid();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [streak, setStreak] = useState<{ id: number; n: number } | null>(null);
  const [cleared, setCleared] = useState<StageStats | null>(null);
  const [intro, setIntro] = useState<{ n: number; next: boolean; resume: boolean } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const tipShown = useRef(true);
  // the desktop key line sits under the slot bar for the first half-minute of play, then gets out of the way
  const [keysOn, setKeysOn] = useState(true);
  const keysTimer = useRef(0);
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
    loadRef.current(0.3, "Opening the rift");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(RAID_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  const music = useRef<RaidMusic | null>(null);
  useEffect(() => {
    const m = new RaidMusic();
    music.current = m;
    m.title();
    return () => { m.dispose(); music.current = null; };
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "intro": setCleared(null); setIntro({ n: e.plan.n, next: e.next, resume: e.resume }); music.current?.stage(e.plan); break;
      case "go": {
        setIntro(null); say("RAID START!", undefined, "#FFD23F", 1000);
        if (!keysTimer.current) keysTimer.current = window.setTimeout(() => setKeysOn(false), 30000);
        if (!tipShown.current) { tipShown.current = true; const touch = window.matchMedia("(pointer: coarse)").matches; setTimeout(() => toastIt(touch ? "Left thumb: move · Right thumb: aim (it fires by itself on target)" : "WASD move · Mouse aim · Click fire · E ability · G grenade · Q swap · R reload", "#FFD23F", 4200), 1400); }
        break;
      }
      case "zone": say(`ZONE ${e.i + 1}`, `${e.name} · ${e.text}`, OBJ_COLOR[e.obj], 2200); break;
      case "zoneDone": say(e.last ? "TARGET DOWN!" : "ZONE CLEAR!", e.last ? undefined : "The gate is open — pick a perk", "#3EE08F", 1800); break;
      case "wave": say(`WAVE ${e.n}`, `of ${e.of}`, "#FF6B5A", 1300); break;
      case "perk": { const p = perkOf(e.id); toastIt(`${p.icon} ${p.name}: ${p.line}`, RARITY_COLOR[p.rarity], 2000); break; }
      case "champion": say("CHAMPION!", e.name, "#FF8A3D", 2000); break;
      case "boss": say(e.name.toUpperCase(), "BOSS FIGHT", "#FF5CE1", 2600); break;
      case "bossDown": say("BOSS DEFEATED!", e.name, "#FFD23F", 2200); break;
      case "rescued": toastIt(`Captive freed! ${e.n}/${e.of} — an ambush is coming`, "#5AB8FF", 2000); break;
      case "cell": toastIt(`Power cell ${e.n}/${e.of}`, "#7CF5FF", 1400); break;
      case "nest": toastIt(e.left ? `Nest destroyed — ${e.left} left` : "All nests destroyed!", "#C86BFF", 1600); break;
      case "coreLow": toastIt("The beacon is under attack!", "#FF5D6C", 1800); break;
      case "coreLost": say("BEACON DOWN!", "It's powering up again — hold them off", "#FF5D6C", 2400); break;
      case "riftSeal": say("RIFT SEALED!", undefined, "#FF5CE1", 2400); break;
      case "clear": {
        setCleared(e.stats);
        const s = useRaid.getState();
        s.setCoins(gameRef.current?.coins ?? s.coins);
        s.clear(e.stats.stage, e.stats.kills, e.stats.rescued, !!e.stats.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.stats.stage / 20));
        if (e.stats.worldDone) sfx("worldClear", { delay: 0.5 });
        track("raid_clear", { stage: e.stats.stage });
        break;
      }
      case "down": if (e.second) say("SECOND WIND!", "Back on your feet", "#FF8AD8", 1600); else say("DOWN!", "Back at the zone's gate", "#FF5D6C", 2200); break;
      case "pickup":
        if (e.what === "crate") say("NEW WEAPON!", e.name, "#FFD23F", 1600);
        else if (e.what === "health") toastIt("+35 health", "#3EE08F");
        else if (e.what === "grenade") toastIt("+1 grenade", "#6EC85A");
        else if (e.what === "ammo") toastIt("Ammo for your power weapon", "#FFE45C");
        else if (e.what === "gem") toastIt("+10 coins", "#FF6FD8");
        else if (e.what === "power") toastIt("Power-up!", "#B98AFF");
        break;
      case "streak": { const id = Math.random(); setStreak({ id, n: e.n }); setTimeout(() => setStreak((s) => (s?.id === id ? null : s)), 1100); break; }
      case "hint": toastIt(e.text, "#FFD23F", 2400); break;
      case "collapse": toastIt(e.n > 40 ? "TIMBER!!" : "Crash!", "#FFD23F", 1000); break;
      default: break;
    }
  }, [say, toastIt]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useRaid.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      levels: s.levels, hero: s.hero, coins: s.coins, autoFire: s.autoFire, sens: s.sens,
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useRaid.getState().setCoins(coinsRef.current); }, 900); },
      onProgress: (p) => useRaid.getState().setProgress(p),
    });
    gameRef.current = g;
    g.load(s.stage, "attract", s.prog && s.prog.stage === s.stage ? s.prog : null);
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => {
      if (flush) { clearTimeout(flush); useRaid.getState().setCoins(coinsRef.current); }
      g.dispose(); gameRef.current = null; setGameReady(false);
    };
  }, [ready]);

  // a boss, a champion or a beacon in trouble turn the band up
  const fever = !!hud?.boss || (hud?.core !== null && hud?.core !== undefined && hud.core < 0.4);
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
    tipShown.current = useRaid.getState().seenHelp;
    useRaid.getState().sawHelp();
  }, []);

  const home = useCallback(() => {
    const g = gameRef.current;
    setCleared(null); setIntro(null);
    setScreen("home");
    const s = useRaid.getState();
    if (g) g.load(s.stage, "attract", s.prog && s.prog.stage === s.stage ? s.prog : null);
    music.current?.title();
  }, []);

  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this raid", icon: "🔄", onSelect: () => { setCleared(null); useRaid.setState({ prog: null }); gameRef.current?.restartStage(); } },
      { id: "shop", label: "Shop", icon: "🛒", onSelect: () => { home(); setSheet("shop"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  useEffect(() => { if (cleared) { const id = setTimeout(() => setCleared(null), 4600); return () => clearTimeout(id); } }, [cleared]);

  const pickHero = useCallback((h: Hero) => {
    const s = useRaid.getState();
    if (s.heroes.includes(h.id)) { s.pickHero(h.id); gameRef.current?.setHero(h.id); sfx("tap"); }
    else if (s.coins >= h.price && s.buyHero(h.id)) { gameRef.current?.setHero(h.id); gameRef.current?.setCoins(useRaid.getState().coins); sfx("buy"); }
    else { sfx("dry"); toastIt(`${h.name} joins at stage ${h.unlockAt} — or unlock now for ${h.price.toLocaleString()} coins`, "#FFD23F", 2200); }
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const wi = Math.min(WORLDS.length - 1, Math.floor((Math.min(save.stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
  const acc = hud?.accent ?? WORLDS.find((w) => w.id === plan.world)!.accent;
  const travel = hud?.mode === "travel";
  const introPlan = intro ? stagePlan(intro.n) : null;
  const resumeZone = save.prog && save.prog.stage === save.stage ? save.prog.zone : 0;
  const me = heroOf(save.hero);

  return (
    <div className={`rd-root ${pixel.variable}`} style={{ ["--acc" as string]: acc, ["--fade" as string]: "#E8F4FF" }} data-slug={slug}>
      <style>{RAID_CSS}</style>
      <div ref={host} className="rd-stage" />

      {screen === "home" && (
        <div className="rd-ui">
          <div className="rd-home">
            <div className="flex flex-col items-center gap-3">
              <div className="rd-logo" aria-label="Blockfire Raiders">
                <span className="l1" style={{ ["--c" as string]: "#FF8A3D", ["--d" as string]: "#8A1E10", fontSize: "clamp(34px,min(12.5vw,9.5vh),92px)" }}>BLOCKFIRE</span>
                <span className="l2" style={{ ["--c" as string]: "#7CF5FF", ["--d" as string]: "#3A1EA8", animationDelay: ".12s", fontSize: "clamp(40px,min(14.5vw,11vh),104px)" }}>RAIDERS</span>
              </div>
              <p className="rd-tag">Shoot · Raid · Seal the rift</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <div className="rd-raidcard rd-panel">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold tracking-[.16em] uppercase opacity-70">{plan.remix ? "Endless remix" : `World ${wi + 1} of ${WORLDS.length} · ${WORLDS[wi].name}`}</p>
                    <p className="rd-px truncate text-xl font-bold sm:text-2xl">{plan.title}</p>
                    <p className="truncate text-sm font-bold opacity-90">{plan.target}</p>
                  </div>
                  <span className="rd-pill rd-panel shrink-0"><CoinIcon />{save.coins.toLocaleString()}</span>
                </div>
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-xs font-bold opacity-80"><span>{resumeZone ? `Raid in progress · zone ${resumeZone + 1} of ${plan.zones.length}` : plan.remix ? "Remix" : `Stage ${plan.local} of ${STAGES_PER_WORLD} · ${CONCEPT_LABEL[plan.concept]}`}</span><span>{save.stage} / {DESIGNED_STAGES}{save.stage > DESIGNED_STAGES ? "+" : ""}</span></div>
                  <div className="rd-bar"><i style={{ width: `${(resumeZone ? resumeZone / plan.zones.length : plan.local / STAGES_PER_WORLD) * 100}%` }} /></div>
                </div>
              </div>
              <div className="rd-heroes" role="listbox" aria-label="Pick your raider">
                {HEROES.map((h) => {
                  const owned = save.heroes.includes(h.id), on = save.hero === h.id;
                  return (
                    <button type="button" key={h.id} className={`rd-hero ${on ? "sel" : ""} ${owned ? "" : "lock"}`} onClick={() => pickHero(h)} aria-selected={on} role="option">
                      <HeroPreview hero={h} />
                      <p>{owned ? null : <Lock className="mr-0.5 inline size-3" />}{h.name}</p>
                      <small>{owned ? h.role : `Stage ${h.unlockAt}`}</small>
                    </button>
                  );
                })}
              </div>
              <p className="-mt-1 text-center text-xs font-bold opacity-85">{me.name} · {GUNS[me.gun].name} · {ABILITIES[me.ability].name} · {me.passive}</p>
              <button type="button" className="rd-btn rd-cta rd-shine w-[min(430px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="rd-px font-bold">{resumeZone ? "CONTINUE" : save.stage === 1 ? "PLAY" : `STAGE ${save.stage}`}</span>
              </button>
              <div className="grid w-[min(430px,100%)] grid-cols-3 gap-2">
                <button type="button" className="rd-btn rd-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="rd-btn rd-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" /> Worlds</button>
                <button type="button" className="rd-btn rd-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="rd-hud">
          <div className="rd-top">
            <div className="flex min-w-0 flex-col">
              <div className="rd-chip rd-panel">
                <span className="rd-badge">{hud.stage}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm leading-tight font-extrabold">{hud.title}</span>
                  <span className="rd-zone"><span className="shrink-0">Zone {hud.zone + 1}/{hud.zones}</span><span className="min-w-0 truncate opacity-85">· {hud.zoneName}</span></span>
                </span>
              </div>
              <div className="rd-meters">
                <div className="rd-meter rd-panel">
                  <Heart className="size-[16px]" fill="#FF4F7A" stroke="none" />
                  <span className="rd-mbar"><i style={{ width: `${Math.max(2, (hud.hp / hud.maxHp) * 100)}%`, background: hud.hp / hud.maxHp > 0.5 ? "#3EE08F" : hud.hp / hud.maxHp > 0.25 ? "#FFB627" : "#FF3B4E" }} /></span>
                  <span className="text-[11px] font-black opacity-90">{Math.ceil(hud.hp)}</span>
                </div>
              </div>
              <div className={`rd-obj rd-panel ${hud.zoneDone ? "done" : ""}`}>
                <p><span className="min-w-0 truncate">{OBJ_ICON[hud.obj]} {hud.objText}</span><b>{hud.objCount}</b></p>
                <span className="rd-mbar block"><i style={{ width: `${Math.min(100, hud.objProgress * 100)}%`, background: OBJ_COLOR[hud.obj] }} /></span>
              </div>
              {hud.perks.length > 0 && <div className="rd-perks">{hud.perks.map((p) => <span key={p.id} title={perkOf(p.id).name}>{perkOf(p.id).icon}{p.n > 1 && <i>×{p.n}</i>}</span>)}</div>}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="rd-pill rd-panel"><CoinIcon />{hud.coins.toLocaleString()}</span>
            </div>
          </div>
          {hud.boss && (
            <div className="rd-bossbar rd-panel">
              <p className="rd-px mb-1 flex items-center justify-center gap-1.5 text-sm font-bold tracking-wide" style={{ color: hud.boss.elite ? "#FFB27A" : "#FF9AF5" }}><Skull className="size-4" />{hud.boss.name}</p>
              <span className="rd-mbar block"><i style={{ width: `${hud.boss.hp * 100}%`, background: hud.boss.elite ? "linear-gradient(90deg,#FF8A3D,#FFD23F)" : "linear-gradient(90deg,#FF3DF0,#FF7A3D)" }} /></span>
            </div>
          )}
          {hud.core !== null && (
            <div className="rd-core rd-panel">
              <p className="mb-1 flex items-center justify-center gap-1.5 text-xs font-black tracking-wide" style={{ color: "#7CF5FF" }}><Shield className="size-3.5" />BEACON</p>
              <span className="rd-mbar block"><i style={{ width: `${hud.core * 100}%`, background: hud.core > 0.4 ? "#7CF5FF" : "#FF3B4E" }} /></span>
            </div>
          )}
          {hud.boost && <div className="rd-boost rd-panel" style={{ color: BOOST[hud.boost.kind].color }}>{BOOST[hud.boost.kind].name} · {Math.ceil(hud.boost.left)}s</div>}
          {hud.mode === "play" && touchDevice && <TouchControls game={gameRef} hud={hud} />}
          {hud.mode === "play" && !touchDevice && <SlotBar hud={hud} />}
          {hud.mode === "play" && !touchDevice && keysOn && <div className="rd-keys rd-panel">WASD move · mouse aim · click fire · E ability · G / right-click grenade · Q swap · R reload · Space jump</div>}
          {(hud.mode === "intro" || hud.mode === "cine") && <div className="absolute inset-0 pointer-events-auto" onPointerDown={() => gameRef.current?.skipIntro()} />}
        </div>
      )}

      <motion.div className="rd-fade" initial={false} animate={{ opacity: travel ? 1 : 0 }} transition={{ duration: travel ? 0.9 : 0.6 }} />

      <AnimatePresence>
        {screen === "play" && intro && introPlan && hud?.mode === "intro" && (
          <motion.div key={`intro-${intro.n}`} className="rd-intro" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 1.08 }} transition={{ duration: 0.4 }}>
            <span className="rd-kicker">{intro.next ? `Stage ${intro.n} started!` : intro.resume ? `Stage ${intro.n} · back to the raid` : introPlan.remix ? `Remix · Stage ${intro.n}` : `Stage ${intro.n}`}</span>
            <p className="rd-big mt-3" style={{ fontSize: "clamp(28px,8.5vw,64px)" }}>{introPlan.title}</p>
            <div className="rd-goal rd-panel"><Target className="size-4" style={{ color: "var(--acc)" }} />{introPlan.target}</div>
            <div className="rd-mods">{introPlan.zones.map((z, i) => <span key={z.name} style={{ background: "rgba(20,18,40,.85)", border: `1px solid ${OBJ_COLOR[z.obj]}66` }}>{i + 1}. {OBJ_ICON[z.obj]} {OBJ_LABEL[z.obj]}</span>)}</div>
            {introPlan.mods.length > 0 && <div className="rd-mods">{introPlan.mods.map((m) => <span key={m}>{MOD_LABEL[m]}</span>)}</div>}
            {introPlan.boss && <p className="rd-sub" style={{ color: "#FF9AF5" }}>{introPlan.boss.name} waits at the rift!</p>}
            {introPlan.finale && <p className="rd-sub" style={{ color: "#FFD23F" }}>World finale!</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {screen === "play" && hud?.mode === "intro" && <p className="rd-skip">Tap to skip</p>}

      <AnimatePresence>
        {screen === "play" && hud?.cards && (
          <motion.div key="cards" className="rd-cards" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p className="rd-big" style={{ fontSize: "clamp(26px,7vw,46px)", color: "#FFD23F" }}>PICK A PERK</p>
            <div className="row">
              {hud.cards.map((id, i) => {
                const p = perkOf(id), have = hud.perks.find((q) => q.id === id)?.n ?? 0;
                return (
                  <motion.button type="button" key={id} className="rd-card" style={{ ["--rc" as string]: RARITY_COLOR[p.rarity] }} initial={{ opacity: 0, y: 40, rotate: (i - 1) * 4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: i * 0.08, type: "spring", stiffness: 320, damping: 22 }}
                    onClick={() => gameRef.current?.pickCard(i)}>
                    <span className="ic">{p.icon}</span>
                    <span className="flex flex-col gap-1">
                      <span className="rar">{RARITY[p.rarity]}</span>
                      <span className="nm">{p.name}</span>
                      <span className="ln">{p.line}</span>
                    </span>
                    <span className="lv">{have ? `Lv ${have} → ${have + 1}` : "New"}{!touchDevice && <> · [{i + 1}]</>}</span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="rd-wrap rd-clearwrap"><AnimatePresence>{cleared && screen === "play" && <ClearBanner key={cleared.stage} r={cleared} />}</AnimatePresence></div>
      <div className="rd-wrap rd-popwrap"><AnimatePresence>
        {msg && (
          <motion.div key={msg.id} className="rd-pop" initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.25 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}>
            <p className="rd-big" style={{ color: msg.color }}>{msg.big}</p>
            {msg.sub && <p className="rd-sub">{msg.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence></div>
      <div className="rd-wrap rd-streakwrap"><AnimatePresence>
        {streak && <motion.p key={streak.id} className="rd-streak" initial={{ opacity: 0, scale: 0.4, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ type: "spring", stiffness: 500, damping: 16 }}>×{streak.n} STREAK!</motion.p>}
      </AnimatePresence></div>
      <div className="rd-wrap rd-toastwrap"><AnimatePresence>
        {toast && <motion.div key={toast.id} className="rd-toast rd-panel" style={{ color: toast.color }} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>{toast.text}</motion.div>}
      </AnimatePresence></div>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="rd-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="rd-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="rd-grab" />
              <div className="mb-3 flex items-center justify-between">
                <p className="rd-px text-2xl font-bold">{sheet === "shop" ? "Shop" : sheet === "worlds" ? "Worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="rd-btn rd-ghost size-10 !rounded-xl p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="rd-scroll">
                {sheet === "shop" && <Shop game={gameRef} onHero={pickHero} />}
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
  const [on, setOn] = useState<"" | "fire" | "jump" | "gren" | "abil" | "reload" | "swap">("");
  const roles = useRef(new Map<number, { role: "stick" | "look" | "fire"; x: number; y: number; ox: number; oy: number }>());
  const R = 52;
  const down = (e: React.PointerEvent<HTMLElement>) => {
    const role = (e.currentTarget.dataset.role ?? "look") as "stick" | "look" | "fire";
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    roles.current.set(e.pointerId, { role, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
    if (role === "stick") setStick({ x: e.clientX, y: e.clientY, kx: 0, ky: 0 });
    if (role === "fire") { setOn("fire"); game.current?.setFire(true); }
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
      // dragging off the FIRE button aims too, like the look area
      g?.look(e.clientX - r.x, e.clientY - r.y);
      r.x = e.clientX; r.y = e.clientY;
    }
  };
  const up = (e: React.PointerEvent) => {
    const r = roles.current.get(e.pointerId);
    if (!r) return;
    roles.current.delete(e.pointerId);
    if (r.role === "stick") { setStick(null); game.current?.setMove(0, 0); }
    if (r.role === "fire") { setOn(""); game.current?.setFire(false); }
  };
  useEffect(() => () => { game.current?.setMove(0, 0); game.current?.setFire(false); }, [game]);
  const tap = (k: typeof on, f: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); setOn(k); f(); },
    onPointerUp: () => setOn(""), onPointerCancel: () => setOn(""),
  });
  const abilReady = hud.ability.ready >= 1;
  return (
    <>
      <div className="rd-left" data-role="stick" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="rd-right" data-role="look" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {stick ? (
        <div className="rd-stick" style={{ left: stick.x, top: stick.y }}><div className="rd-knob" style={{ transform: `translate(${stick.kx}px,${stick.ky}px)` }} /></div>
      ) : <div className="rd-stickhint">MOVE</div>}
      <div className="rd-pad">
        <div className={`rd-b rd-fireb ${on === "fire" ? "on" : ""}`} data-role="fire" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <Crosshair className="size-8" strokeWidth={2.6} />
          <small>{hud.gunName.toUpperCase()}</small>
          <em style={{ color: hud.reload > 0 ? "#FFD23F" : hud.mag <= Math.ceil(hud.magMax * 0.2) ? "#FF6B5A" : "#fff" }}>{hud.reload > 0 ? "…" : hud.mag}</em>
        </div>
        <div className={`rd-b rd-jumpb ${on === "jump" ? "on" : ""}`} {...tap("jump", () => game.current?.jump())}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V6M6 11l6-6 6 6" /></svg>
          <small>JUMP</small>
        </div>
        <div className={`rd-b rd-gren ${on === "gren" ? "on" : ""}`} {...tap("gren", () => game.current?.throwGrenade())}>
          <Bomb className="size-6" strokeWidth={2.6} />
          <small>NADE</small>
          <em style={{ color: hud.grenades ? "#9FE08A" : "#FF6B5A" }}>{hud.grenades}</em>
        </div>
        <div className={`rd-b rd-abil ${abilReady ? "ready" : "wait"} ${on === "abil" ? "on" : ""}`} {...tap("abil", () => game.current?.ability())}>
          <svg className="rd-abilring" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="5" /><circle cx="40" cy="40" r="36" fill="none" stroke="#E8D8FF" strokeWidth="5" pathLength={100} strokeDasharray={`${Math.min(1, hud.ability.ready) * 100} 100`} /></svg>
          <Zap className="size-7" strokeWidth={2.6} />
          <small>{hud.ability.name.split(" ")[0].toUpperCase()}</small>
        </div>
        {hud.slot === 0 && <div className={`rd-b rd-reload ${on === "reload" ? "on" : ""}`} {...tap("reload", () => game.current?.reload())}><RotateCcw className="size-5" strokeWidth={2.8} /><small>RELOAD</small></div>}
        {hud.power && (
          <div className={`rd-b rd-swapb ${on === "swap" ? "on" : ""}`} {...tap("swap", () => game.current?.swap())}>
            <span className="text-[10.5px] font-black leading-none">{hud.slot === 0 ? GUNS[hud.power.gun].short : GUNS[hud.sig].short}</span>
            <small>SWAP <Repeat className="inline size-2.5" /></small>
          </div>
        )}
      </div>
    </>
  );
}

/** desktop: the two weapon slots, grenades, the ability and reload */
function SlotBar({ hud }: { hud: Hud }) {
  const sig = GUNS[hud.sig];
  return (
    <div className="rd-slots">
      <div className={`rd-slot rd-panel ${hud.slot === 0 ? "on" : ""}`}><i>1</i><Crosshair className="size-5" /><span>{sig.short}<br /><u>{hud.slot === 0 ? (hud.reload > 0 ? "reload…" : `${hud.mag}/${hud.magMax}`) : "∞"}</u></span></div>
      <div className={`rd-slot rd-panel ${hud.slot === 1 ? "on" : ""}`} style={{ opacity: hud.power ? 1 : 0.45 }}><i>2</i><Target className="size-5" /><span>{hud.power ? GUNS[hud.power.gun].short : "Empty"}<br /><u>{hud.power ? hud.power.ammo : "crates"}</u></span></div>
      <div className="rd-slot rd-panel"><i>G</i><Bomb className="size-5" /><span>Nade<br /><u>{hud.grenades}/{hud.grenadesMax}</u></span></div>
      <div className="rd-slot rd-panel" style={{ color: hud.ability.ready >= 1 ? "#E8D8FF" : "#fff" }}><i>E</i><Zap className="size-5" /><span>{hud.ability.name.split(" ")[0]}<br /><u>{hud.ability.ready >= 1 ? "ready" : `${Math.round(hud.ability.ready * 100)}%`}</u></span></div>
    </div>
  );
}

// ------------------------------------------------------------------ the raid-complete banner (no buttons: the game moves on by itself)
function ClearBanner({ r }: { r: StageStats }) {
  const next = stagePlan(r.stage + 1);
  const m = Math.floor(r.time / 60), s = Math.floor(r.time % 60);
  return (
    <motion.div className="rd-clear" initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
      <p className="text-xs font-extrabold tracking-[.2em] uppercase opacity-85">{r.worldDone ? "World complete" : `Stage ${r.stage}`}</p>
      <p className="rd-big" style={{ color: r.worldDone ? "#FFD23F" : "#fff", fontSize: "clamp(32px,9.5vw,64px)" }}>{r.worldDone ? "WORLD CLEAR!" : "RAID COMPLETE!"}</p>
      <div className="rd-goal rd-panel !mt-3"><Skull className="size-4" />{r.kills} <Users className="ml-1 size-4" />{r.rescued} <CoinIcon />+{r.coins} <span className="ml-1">⏱ {m}:{String(s).padStart(2, "0")}</span></div>
      <p className="rd-sub mt-3">Next raid: {next.remix ? "Remix" : `Stage ${next.n}`} · {next.title}</p>
    </motion.div>
  );
}

// ------------------------------------------------------------------ the raiders, drawn small (a front view in their colours and gear)
function HeroPreview({ hero, big = false }: { hero: Hero; big?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    cv.width = 16; cv.height = 20;
    const c = cv.getContext("2d")!;
    c.clearRect(0, 0, 16, 20);
    const L = hero.look, id = hero.id;
    const px = (x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    const wide = id === "brick" ? 1 : 0;
    // head and face
    px(3, 1, 10, 7, L.skin); px(3, 1, 10, 2, L.hair); px(5, 4, 1, 2, "#1a1420"); px(10, 4, 1, 2, "#1a1420"); px(6, 7, 4, 1, shade(L.skin, -0.4));
    if (id === "rook" || id === "brick" || id === "blaze") { px(2, 0, 12, 3, id === "blaze" ? "#FFB627" : L.a); px(2, 0, 12, 1, shade(id === "blaze" ? "#FFB627" : L.a, 0.2)); }
    if (id === "pip") { px(2, 0, 12, 2, L.a); px(4, 3, 3, 2, "#7CC8E8"); px(9, 3, 3, 2, "#7CC8E8"); }
    if (id === "nova") { px(3, 3, 10, 2, L.glow); }
    if (id === "fang") { px(2, 0, 12, 4, L.a); px(2, 0, 2, 8, L.a); px(12, 0, 2, 8, L.a); }
    // body, arms, legs
    px(4 - wide, 8, 8 + wide * 2, 6, L.b); px(4 - wide, 8, 8 + wide * 2, 1, L.a);
    px(1 - wide, 8, 3, 5, L.b); px(12 + wide, 8, 3, 5, L.b); px(1 - wide, 12, 3, 1, L.skin); px(12 + wide, 12, 3, 1, L.skin);
    px(4, 14, 3, 5, L.c); px(9, 14, 3, 5, L.c); px(4, 18, 3, 2, "#2a2226"); px(9, 18, 3, 2, "#2a2226");
    // the gun
    const gun: Record<string, string> = { rifle: "#3E4A3A", smg: "#3A3F4E", minigun: "#5A5E6A", plasma: "#E8ECF5", sniper: "#3A3A44", flamer: "#8A2A1E" };
    px(13 + wide, 6, 2, 8, gun[hero.gun]); if (hero.gun === "smg") px(0, 6, 2, 7, gun.smg);
    if (hero.gun === "plasma") px(13, 7, 2, 2, "#B98AFF"); if (hero.gun === "flamer") px(13, 5, 2, 1, "#FF6A2B");
  }, [hero]);
  return <canvas ref={ref} style={big ? { width: 96, height: 120 } : undefined} />;
}

// ------------------------------------------------------------------ shop: upgrades and raiders
function Shop({ game, onHero }: { game: React.RefObject<Game | null>; onHero: (h: Hero) => void }) {
  const s = useRaid();
  const [tab, setTab] = useState<"gear" | "heroes">("gear");
  return (
    <div>
      <div className="rd-tabs">
        <button type="button" className={tab === "gear" ? "on" : ""} onClick={() => { sfx("tap"); setTab("gear"); }}>Upgrades</button>
        <button type="button" className={tab === "heroes" ? "on" : ""} onClick={() => { sfx("tap"); setTab("heroes"); }}>Raiders</button>
      </div>
      {tab === "gear" && UPGRADES.map((u) => {
        const level = s.levels[u.id], cost = upgradeCost(u.id, level), max = level >= u.max;
        return (
          <div key={u.id} className="rd-up">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{u.name}</p>
              <p className="text-xs opacity-70">{u.line}</p>
              <div className="rd-dots">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < level ? "on" : ""} />)}</div>
            </div>
            <button type="button" disabled={max || s.coins < cost} className={`rd-btn ${max ? "rd-ghost" : "rd-cta"} px-3 py-2 text-sm disabled:opacity-50`}
              onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); game.current?.setLevels(useRaid.getState().levels as Levels); game.current?.setCoins(useRaid.getState().coins); } }}>
              {max ? <><Check className="size-4" /> Max</> : <><CoinIcon size={16} />{cost.toLocaleString()}</>}
            </button>
          </div>
        );
      })}
      {tab === "heroes" && (
        <div className="rd-skins">
          {HEROES.map((h) => {
            const owned = s.heroes.includes(h.id), on = s.hero === h.id;
            return (
              <button type="button" key={h.id} className={`rd-skin ${on ? "sel" : ""}`} onClick={() => onHero(h)}>
                <HeroPreview hero={h} big />
                <p className="rd-px mt-1 text-lg font-bold">{h.name}</p>
                <p className="text-[11px] font-bold opacity-85">{h.role} · {GUNS[h.gun].short} · {ABILITIES[h.ability].name}</p>
                <p className="text-[11px] opacity-70">{h.passive}</p>
                <p className="mt-1 text-xs font-bold opacity-90">{on ? "✔ Raiding" : owned ? "Owned" : <span className="inline-flex items-center gap-1"><Lock className="size-3" />Stage {h.unlockAt} or <CoinIcon size={14} />{h.price.toLocaleString()}</span>}</p>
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
    // the compound's ramparts and the rift glowing behind them
    c.fillStyle = w.pal.top; c.fillRect(0, H - 16, W, 3);
    c.fillStyle = w.pal.soil; c.fillRect(0, H - 13, W, 13);
    c.fillStyle = shade(w.pal.stone, -0.15); for (let x = 2; x < W; x += 9) c.fillRect(x, H - 24, 6, 8);
    c.fillStyle = "#231C2E"; c.fillRect(30, H - 36, 18, 20); c.fillStyle = w.boss.color; c.fillRect(33, H - 33, 12, 15); c.fillStyle = "#FFFFFF"; c.fillRect(38, H - 27, 2, 2);
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD);
  return (
    <div>
      <div className="rd-worlds">
        {WORLDS.map((w, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_WORLD, stage - 1 - i * STAGES_PER_WORLD));
          const lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={w.id} className={`rd-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="rd-wl">
                <p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{w.name}</p>
                <p className="text-[11px] font-bold opacity-80">{done}/{STAGES_PER_WORLD} raids · boss: {w.boss.name}</p>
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
  const s = useRaid();
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Crosshair key="i" className="size-5" stroke="#FF6B5A" />, "Phone: drag the left side to move and the right side to aim — your gun fires by itself when a monster is in your sights (or hold FIRE). Computer: WASD to move, click to lock the mouse and aim, click to fire, Space to jump."],
        [<Target key="i" className="size-5" stroke="#FFD23F" />, "Each raid is a chain of walled zones. Every zone has a target — purge the waves, destroy the nests, defend the beacon, free the captives, find the power cells, beat a champion or hold the ring — and its gate opens when it's done."],
        [<span key="i" className="text-lg leading-none">🌀</span>, "The last zone holds the rift: break its anchors while it spills monsters, or beat the world's boss on boss raids. When the rift seals, the next raid starts by itself."],
        [<Zap key="i" className="size-5" stroke="#B98AFF" />, "Every raider has a signature gun (endless ammo — reload with R), an ability (E) and a passive. Weapon crates hold power weapons with limited ammo (swap with Q). Grenades: G or right-click."],
        [<span key="i" className="text-lg leading-none">🃏</span>, "After each zone, pick one of three perk cards. They stack and last for the whole raid — build your raider your way."],
        [<Shield key="i" className="size-5" stroke="#3EE08F" />, "Go down and you're back at the zone's gate. The supply crate at camp refills health and grenades. Coins buy upgrades and unlock raiders early. Your raid is saved: leave and come back to the same zone."],
      ].map(([i, t], k) => (
        <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>
      ))}
      <div className="mt-1 flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Auto-fire</b><br /><span className="text-xs opacity-75">On phones, your gun fires by itself when a monster is in your sights</span></span>
        <button type="button" aria-label="Auto-fire" className={`rd-toggle ${s.autoFire ? "on" : ""}`} onClick={() => { s.setAutoFire(!s.autoFire); game.current?.setAutoFire(!s.autoFire); sfx("tap"); }}><i /></button>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/[.06] p-3">
        <span><b>Look speed</b></span>
        <input type="range" min={0.4} max={2.2} step={0.1} value={s.sens} onChange={(e) => { const v = Number(e.target.value); s.setSens(v); game.current?.setSens(v); }} className="w-40" />
      </div>
      <button type="button" className="rd-btn rd-cta mt-2 py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Let&apos;s raid</button>
    </div>
  );
}

