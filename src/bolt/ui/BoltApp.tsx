"use client";
// Featherbolt Wars: the screens around the valley — the home over the live fort you're at (the camera drifts past the
// launcher and the fort behind the stage card: the stage's name, the land, its forts and missions, where you left off),
// the HUD (hearts, the stage and fort, the mission card with its progress and fort dots, the boss's bar, coins, score,
// armed power-ups; score pop-ups and the aim readout are drawn by the game), the flock waiting bottom-left with the
// loaded bird's trick, BOMB / POWER / VIEW buttons bottom-right and a power tray, the "TAP for …" hint while a bird
// flies, the banners that say "Stage … started!", every fort and "Fort cleared!" with no pages in between, the Shop
// (launchers, bombs, power-ups, upgrades, the flock), the lands map, help and the how-to.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Eye, EyeOff, Sparkles, Crosshair, Skull, ShoppingBag, Clover, Coins, Feather, Maximize2, Flame, Timer, Hand, MousePointer2, Keyboard, Egg, Crown, Swords, Target, Mountain, Users, Heart as HeartIcon } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, type StagePlan } from "../stages";
import { BIRDS, BOMBS, GUNS, LANDS, MAX_UP, MISSION, POWERS, UPGRADES, DESIGNED_STAGES, STAGES_PER_LAND, birdOf, bombOf, gunOf, heartsMax, upCost, type BirdId, type GunDef, type Mission, type PowerId, type UpgradeId } from "../data";
import { useBolt, useBoltHydrated } from "../save";
import { BOLT_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { BoltMusic } from "../music";
import { BOLT_CSS } from "./styles";

type Sheet = "" | "shop" | "lands" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#E8A81A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M9 15.5c3-1 5.5-3.8 6.4-7.6-2.6 1.4-5.4 3.8-6.4 7.6zM9 15.5l-1.2 1.6" stroke="#B87A0A" strokeWidth="1.2" fill="#FFF3B0" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF5A7A" : "rgba(42,24,64,.16)"} stroke={on ? "#fff" : "none"} strokeWidth="1.4" /></svg>;
}
/** the logo's crest: a feather with a lightning bolt through it */
function Crest() {
  return (
    <svg className="crest" viewBox="0 0 200 200" aria-hidden="true">
      <defs><linearGradient id="fbcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#9AE4F2" /><stop offset=".55" stopColor="#3AB8D8" /><stop offset="1" stopColor="#7A4AE8" /></linearGradient></defs>
      <path d="M150 18C92 30 52 78 44 150l14 6c10-58 42-98 92-138z" fill="url(#fbcg)" opacity=".85" />
      <path d="M150 18c-18 52-54 96-92 138l-8-4c30-44 62-92 100-134z" fill="#fff" opacity=".5" />
      <path d="M118 52 92 104h22l-28 54 52-66h-24l20-40z" fill="#FFE04A" stroke="#2A1048" strokeWidth="5" strokeLinejoin="round" />
    </svg>
  );
}
/** a round little bird in its colours (body, belly, accent, beak), with a crest or tuft per kind */
function BirdIcon({ id, size = 34, dim = false }: { id: BirdId; size?: number; dim?: boolean }) {
  const b = birdOf(id), [body, belly, acc, beak] = b.col;
  const tuft = id === "rang" ? <path d="M20 9c-3-6 0-8 3-8M24 8c0-5 3-7 6-6M27 9c2-4 5-4 7-3" stroke={acc} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    : id === "zing" || id === "volt" ? <path d="M30 10l8-6-3 8z" fill={acc} /> : id === "titan" ? <path d="M14 13c2-5 8-7 14-6-5 1-9 3-11 7z" fill={acc} /> : id === "frostie" ? <path d="M15 11l-2-5 5 3z M33 11l2-5-5 3z" fill={acc} /> : null;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={dim ? { filter: "grayscale(1) brightness(.7)", opacity: 0.55 } : undefined}>
      {tuft}
      <ellipse cx="24" cy="28" rx={id === "trio" ? 14 : 16} ry={id === "trio" ? 13 : 15.5} fill={body} stroke="rgba(0,0,0,.18)" strokeWidth="1" />
      <ellipse cx="24" cy={id === "pip" ? 31 : 34} rx={id === "pip" ? 12 : 10} ry={id === "pip" ? 11 : 8} fill={belly} />
      {id === "pip" && <ellipse cx="24" cy="39" rx="7" ry="4" fill="#FFF4E8" />}
      <ellipse cx="18.5" cy="25" rx="4.2" ry="4.6" fill="#fff" /><ellipse cx="29.5" cy="25" rx="4.2" ry="4.6" fill="#fff" />
      <circle cx="19.4" cy="25.8" r="2.2" fill="#1A1424" /><circle cx="28.6" cy="25.8" r="2.2" fill="#1A1424" />
      <path d="M15 20.5l6 1.6M33 20.5l-6 1.6" stroke={acc} strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
      <path d="M8.5 19c6-5.5 25-5.5 31 0" stroke="#4A3428" strokeWidth="2.2" fill="none" />
      <circle cx="19" cy="15.2" r="3.4" fill="#7AE0FF" stroke="#D8A040" strokeWidth="1.6" /><circle cx="29" cy="15.2" r="3.4" fill="#7AE0FF" stroke="#D8A040" strokeWidth="1.6" />
      <circle cx="18" cy="14.2" r="1" fill="#fff" /><circle cx="28" cy="14.2" r="1" fill="#fff" />
      {id === "drillo" || id === "zing" ? <path d="M22 29l14 2-14 3z" fill={beak} /> : id === "gulp" ? <path d="M20 29h12l-4 9h-4z" fill={beak} /> : <path d="M20.5 29h7l-3.5 5.5z" fill={beak} />}
      <path d="M9 30c-2 1-3 4-2 6 2-1 4-2 5-4z M39 30c2 1 3 4 2 6-2-1-4-2-5-4z" fill={acc} opacity=".9" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, (c: string) => React.ReactNode> = {
  aim: (c) => <Crosshair className="size-5" stroke={c} strokeWidth={2.6} />, triple: (c) => <Users className="size-5" stroke={c} strokeWidth={2.6} />, giant: (c) => <Maximize2 className="size-5" stroke={c} strokeWidth={2.6} />,
  fire: (c) => <Flame className="size-5" fill={c} stroke="none" />, slowmo: (c) => <Timer className="size-5" stroke={c} strokeWidth={2.6} />, shield: (c) => <Shield className="size-5" fill={c} stroke="#fff" strokeWidth={1.5} />,
  magnet: (c) => <Magnet className="size-5" stroke={c} strokeWidth={2.6} />, double: (c) => <Coins className="size-5" stroke={c} strokeWidth={2.6} />,
};
const MISSION_ICON: Record<Mission, React.ReactNode> = {
  siege: <Swords className="size-3.5" />, topple: <Crown className="size-3.5" />, rescue: <Egg className="size-3.5" />, duel: <Target className="size-3.5" />,
  airship: <Feather className="size-3.5" />, vault: <Coins className="size-3.5" />, bridge: <Mountain className="size-3.5" />, boss: <Skull className="size-3.5" />,
};

export default function BoltApp({ slug }: { slug: string; title: string }) {
  const ready = useBoltHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useBolt();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [coins, setCoinsView] = useState(0);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tray, setTray] = useState(false);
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

  /** banners queue behind each other so "Fort cleared!" and the next fort never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#2A1840") => { if (!text) return; const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1900); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Stretching the bands"); void audio.preload(UI_SOUNDS); void audio.preload(BOLT_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<BoltMusic | null>(null);
  useEffect(() => { const m = new BoltMusic(); music.current = m; const L = stagePlan(useBolt.getState().stage).land; m.menu(L.band, L.scale); return () => { m.dispose(); music.current = null; }; }, []);
  /** every fort gets its own tune: the land's band, a fresh seed per stage and fort, hotter for the boss */
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g || !g.plan) return;
    const p = g.plan, L = p.land, fp = p.forts[g.fortI], boss = fp?.mission === "boss";
    music.current?.play({ band: L.band, scale: L.scale, bpm: L.bpm + (boss ? 8 : 0), root: L.root, seed: p.seed * 31 + g.fortI * 7919 + 17, heat: boss ? 2 : 1, night: p.night });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.type) {
      case "stage": {
        const back = resumed.current; resumed.current = false;
        say(back ? `Back to ${e.label}` : `${e.label} started!`, `${e.name} · ${e.land}${e.night ? " · night" : ""}`, "#9AE4F2", 2800);
        break;
      }
      case "fort": {
        tune();
        const m = MISSION[e.mission];
        if (e.mission === "boss") say(`${e.boss} attacks!`, "Hit the glowing weak spot", m.col, 3000);
        else say(`Fort ${e.i + 1} of ${e.n}: ${m.title}`, e.feature ? `${m.hint} · ${e.feature}` : m.hint, m.col, 2700);
        break;
      }
      case "fortClear": say("Fort cleared!", `+${e.bonus} coins · on to the next fort`, "#FFE04A", 2300); break;
      case "fortFail": setHurt((h) => h + 1); say("Out of birds!", `${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left · try this fort again`, "#FF7A8A", 2400); break;
      case "outOfHearts": setHurt((h) => h + 1); say("Out of hearts!", "Back to the first fort of this stage, hearts refilled", "#FF7A8A", 2800); break;
      case "stageClear": {
        say(`${e.label} won!`, `+${e.coins} coins${e.heart ? " · +1 heart" : ""} · next stage coming up`, "#FFE04A", 3000);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("bolt_clear", { stage: e.n });
        reportRef.current(e.n, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "boss": break;
      case "bossDown": say(`${e.name} is wrecked!`, "The Snatchers run for it!", "#FFE04A", 2800); break;
      case "finalBlow": break;
      case "newBird": { const b = birdOf(e.id); say(`New bird: ${b.name}!`, `${b.kind} · ${b.trick.split(":")[0]}`, b.col[0], 3200); break; }
      case "power": { const p = POWERS.find((q) => q.id === e.id)!; toastIt(e.free ? `Power crate: +1 ${p.name}` : `${p.name} ready`, p.col); break; }
      case "toast": toastIt(e.text, e.tone === "bad" ? "#E8343A" : e.tone === "good" ? "#1A9A5A" : "#3A2A5A"); break;
    }
  }, [say, toastIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useBolt.getState();
    coinsRef.current = s.coins; setCoinsView(s.coins);
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, fort: s.fort, coins: s.coins, hearts: Math.max(1, s.hearts), gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades },
      onHud: (h) => { setHud(h); setCoinsView(coinsRef.current); },
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useBolt.getState().setCoins(coinsRef.current); }, 900); },
      onHearts: (n) => useBolt.getState().setHearts(n),
      onBombs: (b) => useBolt.getState().setBombs(b),
      onPowers: (p) => useBolt.getState().setPowers(p),
      onCheckpoint: (stage, fort) => useBolt.getState().checkpoint(stage, fort),
      onTotals: (t) => useBolt.getState().addTotals(t),
    });
    gameRef.current = g;
    g.attract(s.stage, s.fort);
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useBolt.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const refreshGear = useCallback(() => {
    const s = useBolt.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, bomb: s.bomb, bombs: { ...s.bombs }, powers: { ...s.powers }, upgrades: { ...s.upgrades } });
    g.setCoins(s.coins); coinsRef.current = s.coins; setCoinsView(s.coins); g.setHearts(Math.max(1, s.hearts));
  }, []);
  const go = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    setSheet(""); setScreen("play"); refreshGear();
    const s = useBolt.getState(); resumed.current = s.fort > 0;
    if (g.stage !== s.stage || g.fortI !== s.fort) g.attract(s.stage, s.fort);
    // the game held its stage / fort / new-bird news while the home screen was up: play() raises the banners now
    g.play(); tune();
    resumed.current = false;
  }, [refreshGear, tune]);
  const play = useCallback(() => { sfx("start"); if (!useBolt.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useBolt.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); setTray(false); if (g) { const s = useBolt.getState(); g.attract(s.stage, s.fort); const L = g.plan.land; music.current?.menu(L.band, L.scale); } }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this fort", onSelect: () => { gameRef.current?.restartFort(); } },
      { id: "home", label: "Shop", onSelect: () => { home(); setSheet("shop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const firePower = useCallback((id: PowerId) => {
    const g = gameRef.current; if (!g) return;
    if (g.usePower(id)) { setTray(false); } else { sfx("tap", { rate: 0.7 }); const have = useBolt.getState().powers[id] ?? 0; toastIt(have <= 0 ? "None left: get more in the Shop" : "Already on", "#E8343A"); }
  }, [toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const aiming = screen === "play" && hud?.mode === "aim";
  const flying = screen === "play" && hud?.mode === "fly";
  const cine = screen === "play" && hud && (hud.mode === "intro" || hud.mode === "travel" || hud.mode === "stageclear");
  const bm = bombOf(save.bomb), bombsLeft = save.bombs[save.bomb] ?? 0;
  const powerCount = POWERS.reduce((a, p) => a + (save.powers[p.id] ?? 0), 0);
  const hearts = hud?.hearts ?? save.hearts, heartCap = heartsMax(save.upgrades.hearts);
  const mcol = hud ? MISSION[hud.mission].col : "#FFE04A";

  return (
    <div className={`fb-root ${touchDevice ? "fb-touch" : ""}`} data-slug={slug}>
      <style>{BOLT_CSS}</style>
      <div ref={host} className="fb-stage" />
      <div className={`fb-bars ${cine ? "on" : ""}`} />

      {screen === "home" && (
        <div className="fb-ui">
          <div className="fb-home">
            <div className="flex flex-col items-center">
              <div className="fb-logo" aria-label="Featherbolt Wars"><Crest /><span className="a">FEATHERBOLT</span><span className="b">WARS</span></div>
              <p className="fb-tag">Launch the flock · Win back the Sky Eggs</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} fort={save.fort} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="fb-pill fb-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="fb-pill fb-glass max-w-[44%] truncate"><GunMark g={gunOf(save.gun)} /><span className="truncate">{gunOf(save.gun).name}</span></span>
                <span className="fb-pill fb-glass"><Heart size={16} />{save.hearts}/{heartCap}</span>
              </div>
              <button type="button" className="fb-btn fb-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="fb-display">{save.fort > 0 ? `Resume fort ${save.fort + 1}` : save.stage === 1 ? "Launch!" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="fb-btn fb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="fb-btn fb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("lands"); }}><MapIcon className="size-5" /> Lands</button>
                <button type="button" className="fb-btn fb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`fb-hud ${cine ? "fb-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="fb-flash" />}
          <div className="fb-tl">
            <div className="fb-hearts fb-glass">{Array.from({ length: heartCap }, (_, i) => <Heart key={i} size={16} on={i < hearts} />)}</div>
            <span className="fb-stg fb-glass">{hud.label} · {hud.land}</span>
          </div>
          <div className="fb-tc fb-keep">
            {hud.bossHp >= 0 ? (
              <div className="fb-boss fb-glass"><Skull className="size-3.5" stroke="#E8343A" /><span className="truncate">{hud.bossName.toUpperCase()}</span><div className="bar"><i style={{ width: `${Math.max(0, 1 - hud.goalDone / Math.max(1, hud.goalTotal)) * 100}%` }} /></div></div>
            ) : (
              <div className="fb-obj fb-glass">
                <p className="t" style={{ color: mcol === "#FFE27A" || mcol === "#FFE04A" || mcol === "#FFD23A" || mcol === "#FFC83A" ? "#E8543A" : "#3A2A8A" }}>Fort {hud.fortI + 1}/{hud.forts} · {MISSION[hud.mission].title}</p>
                <p className="l">{hud.goalText} {Math.min(hud.goalDone, hud.goalTotal)}/{hud.goalTotal}</p>
                <div className="bar"><i style={{ width: `${Math.min(1, hud.goalDone / Math.max(1, hud.goalTotal)) * 100}%` }} /></div>
              </div>
            )}
            <div className="fb-dots">{Array.from({ length: hud.forts }, (_, i) => <i key={i} className={`${i < hud.fortI ? "done" : i === hud.fortI ? "now" : ""} ${i === hud.forts - 1 && plan.forts[i]?.mission === "boss" && i !== hud.fortI ? "boss" : ""}`} />)}</div>
          </div>
          <div className="fb-tr">
            <span className="fb-pill fb-glass"><CoinIcon />{coins.toLocaleString()}</span>
            <span className="fb-score">{hud.score.toLocaleString()}</span>
            {(hud.armed.length > 0 || hud.shield || hud.magnet || hud.double || hud.aimShots > 0) && (
              <div className="fb-armed">
                {hud.armed.map((id) => { const p = POWERS.find((q) => q.id === id)!; return <span key={id} style={{ ["--c" as string]: p.col }} title={p.name}>{POWER_ICON[id](p.col)}</span>; })}
                {hud.aimShots > 0 && <span style={{ ["--c" as string]: "#3AE8C8" }} title="Eagle Eye">{POWER_ICON.aim("#3AE8C8")}</span>}
                {hud.shield && <span style={{ ["--c" as string]: "#3AA8FF" }} title="Nest Shield">{POWER_ICON.shield("#3AA8FF")}</span>}
                {hud.magnet && <span style={{ ["--c" as string]: "#E83A6A" }} title="Coin Magnet">{POWER_ICON.magnet("#E83A6A")}</span>}
                {hud.double && <span style={{ ["--c" as string]: "#FFD23A" }} title="Double Coins">{POWER_ICON.double("#E8A81A")}</span>}
              </div>
            )}
          </div>
          {(hud.loaded || hud.queue.length > 0) && (
            <div className="fb-flock fb-glass">
              {hud.loaded && (
                <div className="now">
                  {hud.bomb ? <Bomb className="size-8" stroke={bm.col === "#F4F0E0" ? "#C8A040" : bm.col} strokeWidth={2.4} /> : <BirdIcon id={hud.loaded} size={38} />}
                  <div><p>{hud.bomb ? bm.name : birdOf(hud.loaded).name}</p><small>{hud.bomb ? "Tap in flight to blow it up" : birdOf(hud.loaded).trick.split(":")[0].replace("Tap to ", "Tap: ")}</small></div>
                </div>
              )}
              <div className="q">{hud.queue.slice(0, 6).map((id, i) => <BirdIcon key={i} id={id} size={26} />)}{hud.queue.length > 6 && <span className="more">+{hud.queue.length - 6}</span>}</div>
            </div>
          )}
          <div className="fb-pad">
            {tray && (
              <div className="fb-tray fb-glass">
                {POWERS.map((p) => { const n = save.powers[p.id] ?? 0; return (
                  <button key={p.id} type="button" aria-label={p.name} title={`${p.name}: ${p.blurb}`} className={`fb-act ${n <= 0 ? "off" : ""}`} style={{ ["--b1" as string]: p.col }} onPointerDown={(e) => { e.stopPropagation(); firePower(p.id); }}>
                    {POWER_ICON[p.id]("#fff")}<b className="cnt">{n}</b><small>{p.name.split(" ").pop()!.toUpperCase()}</small>
                  </button>
                ); })}
              </div>
            )}
            <div className="fb-row">
              <button type="button" aria-label="View the whole fort" className={`fb-act sm ${hud.mode === "aim" ? "" : "off"}`} style={{ ["--b1" as string]: "#5A6AE8" }} onPointerDown={(e) => { e.stopPropagation(); const g = gameRef.current; if (g) { g.peek = !g.peek; sfx("tap"); } }}>{hud.peek ? <EyeOff className="size-5" /> : <Eye className="size-5" />}<small>VIEW</small></button>
              <button type="button" aria-label="Power-ups" className={`fb-act ${tray ? "on" : ""}`} style={{ ["--b1" as string]: "#8A5AE8" }} onPointerDown={(e) => { e.stopPropagation(); sfx("open"); setTray((t) => !t); }}><Sparkles className="size-7" strokeWidth={2.4} /><b className="cnt">{powerCount}</b><small>POWER</small></button>
              <button type="button" aria-label={bm.name} className={`fb-act ${bombsLeft <= 0 ? "off" : ""} ${hud.bomb ? "on" : ""}`} style={{ ["--b1" as string]: bm.col === "#F4F0E0" ? "#E8A83A" : bm.col }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.toggleBomb(); }}><Bomb className="size-7" strokeWidth={2.4} /><b className="cnt">{bombsLeft}</b><small>{hud.bomb ? "BIRD" : "BOMB"}</small></button>
            </div>
          </div>
          {flying && hud.canTrick && hud.trick && <div className="fb-tap fb-glass fb-keep" style={{ color: "#E8543A" }}><Hand className="size-5" />{touchDevice ? "Tap" : "Click or Space"}: {hud.trick.replace("Tap to ", "").replace("Tap for ", "")}</div>}
          {aiming && hud.shots === 0 && save.totals.birds < 3 && <div className="fb-aimhint"><span className="hand">{touchDevice ? <Hand className="size-10" /> : <MousePointer2 className="size-10" />}</span>Drag back, aim, let go!</div>}
          {!touchDevice && aiming && keysHint && <div className="fb-keys fb-glass">Drag with the mouse to pull and aim · let go to launch · click or Space for the trick · B bomb · V view the fort · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="fb-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <span className="fb-shine" />
            <p className="fb-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="fb-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="fb-toast fb-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="fb-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="fb-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="fb-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "lands" ? "The twelve lands" : "How to play"}</p>
                <button type="button" aria-label="Close" className="fb-btn fb-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="fb-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "lands" && <Lands stage={save.stage} />}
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

function GunMark({ g, big = false }: { g: GunDef; big?: boolean }) {
  const c = big ? "size-8" : "size-4 shrink-0";
  return g.extra === "shock" ? <Zap className={c} stroke={g.col} strokeWidth={2.4} /> : g.extra === "fire" ? <Flame className={c} stroke={g.col} strokeWidth={2.4} /> : g.extra === "blast" || g.extra === "volley" ? <Sparkles className={c} stroke={g.col} strokeWidth={2.4} /> : <Crosshair className={c} stroke={g.col} strokeWidth={2.4} />;
}

function StageCard({ plan, fort }: { plan: StagePlan; fort: number }) {
  const boss = plan.forts[plan.forts.length - 1]?.boss;
  return (
    <div className="fb-card fb-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="fb-kicker truncate"><Feather className="size-3.5" />{plan.land.name}{plan.remix ? " · Remix" : ""}{plan.night ? " · Night" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{plan.label} · {plan.forts.length} forts</span>
      </div>
      <p className="fb-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-75">{boss ? `Boss: ${boss.name}` : plan.land.blurb}</p>
      <div className="fb-forts">{plan.forts.map((f, i) => <span key={i} className={`fb-f ${i < fort ? "done" : i === fort ? "now" : ""} ${f.mission === "boss" ? "boss" : ""}`}>{i < fort ? <Check className="size-3" /> : MISSION_ICON[f.mission]}{MISSION[f.mission].title}</span>)}</div>
      {fort > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#E8543A" }}>Resume: fort {fort + 1} · {plan.forts[fort]?.name}</p>}
      <div className="fb-bar"><i style={{ width: `${(fort / plan.forts.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  might: <Swords className="size-8" stroke="#E8543A" />, pull: <ArrowUp className="size-8" stroke="#3AB8D8" />, flock: <Users className="size-8" stroke="#8A5AE8" />,
  coins: <Coins className="size-8" stroke="#E8A81A" />, hearts: <HeartIcon className="size-8" stroke="#FF5A7A" />, luck: <Clover className="size-8" stroke="#3AA85A" />,
};
function Shop({ onChange }: { onChange: () => void }) {
  const s = useBolt();
  const [tab, setTab] = useState<"launchers" | "bombs" | "powers" | "upgrades" | "flock">("launchers");
  const price = (n: number, can: boolean) => <>{!can ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{n.toLocaleString()}</>;
  return (
    <div>
      <div className="fb-tabs">{(["launchers", "bombs", "powers", "upgrades", "flock"] as const).map((t) => <button type="button" key={t} className={`fb-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "launchers" && GUNS.map((g) => { const own = s.guns.includes(g.id), on = s.gun === g.id; return (
        <div key={g.id} className={`fb-item ${on ? "sel" : ""}`}>
          <div className="grid size-12 shrink-0 place-items-center"><GunMark g={g} big /></div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{g.name}</p><p className="text-xs opacity-75">{g.blurb}</p><div className="fb-stat"><span>Power ×{g.power.toFixed(2)}</span><span>Damage ×{g.dmg.toFixed(2)}</span></div></div>
          {own ? <button type="button" disabled={on} className="fb-btn fb-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { s.useGun(g.id); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> On</> : "Use"}</button>
            : <button type="button" disabled={s.coins < g.price} className="fb-btn fb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyGun(g.id)) { sfx("buy"); onChange(); } }}>{price(g.price, s.coins >= g.price)}</button>}
        </div>
      ); })}
      {tab === "bombs" && <>
        <p className="mt-1 text-xs font-bold opacity-75">Load a bomb with the BOMB button instead of a bird: it doesn&apos;t use up a bird. Tap while it flies to set it off.</p>
        {BOMBS.map((b) => { const on = s.bomb === b.id, n = s.bombs[b.id] ?? 0; return (
          <div key={b.id} className={`fb-item ${on ? "sel" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><Bomb className="size-8" stroke={b.col === "#F4F0E0" ? "#C8A040" : b.col} strokeWidth={2.4} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{b.blurb}</p><div className="fb-stat"><span>Blast {b.radius} m</span><span>Power {b.dmg}</span><span>Pack of {b.pack}</span></div></div>
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" disabled={s.coins < b.price} className="fb-btn fb-cta px-3 py-2 text-sm" onClick={() => { if (s.buyBomb(b.id)) { sfx("buy"); onChange(); } }}>{price(b.price, s.coins >= b.price)}</button>
              {n > 0 && !on && <button type="button" className="fb-btn fb-ghost px-3 py-1 text-xs" onClick={() => { s.useBomb(b.id); sfx("equip"); onChange(); }}>Use</button>}
            </div>
          </div>
        ); })}
      </>}
      {tab === "powers" && POWERS.map((p) => { const n = s.powers[p.id] ?? 0; return (
        <div key={p.id} className="fb-item">
          <div className="grid size-12 shrink-0 place-items-center">{POWER_ICON[p.id](p.col)}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{p.name} <span className="text-xs opacity-70">×{n}</span></p><p className="text-xs opacity-75">{p.blurb}</p></div>
          <button type="button" disabled={s.coins < p.price} className="fb-btn fb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.buyPower(p.id)) { sfx("buy"); onChange(); } }}>{price(p.price, s.coins >= p.price)}</button>
        </div>
      ); })}
      {tab === "upgrades" && UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
        <div key={u.id} className="fb-item">
          <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
          <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="fb-lv">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
          <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="fb-btn fb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
        </div>
      ); })}
      {tab === "flock" && <>
        <p className="mt-1 text-xs font-bold opacity-75">New birds join the flock as you win stages. Each fort gives you a flock to launch, in that order.</p>
        {BIRDS.map((b) => { const lock = s.best < b.unlock; return (
          <div key={b.id} className={`fb-item ${lock ? "lock" : ""}`}>
            <div className="grid size-12 shrink-0 place-items-center"><BirdIcon id={b.id} size={44} dim={lock} /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">{b.name} <span className="text-xs opacity-70">· {b.kind}</span></p><p className="text-xs opacity-75">{lock ? `Joins at stage ${b.unlock}` : b.trick}</p></div>
            {lock ? <Lock className="size-5 shrink-0 opacity-60" /> : <Check className="size-5 shrink-0" stroke="#3AB8D8" />}
          </div>
        ); })}
      </>}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · {s.totals.foes.toLocaleString()} Snatchers knocked out · {s.totals.eggs} Sky Eggs freed · {s.totals.forts} forts won</p>
    </div>
  );
}

function LandThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const L = LANDS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.7);
    g.addColorStop(0, L.night ? "#1A1440" : L.skyTop); g.addColorStop(1, L.night ? L.skyTop : L.skyHor); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the sun (or moon) glow
    const sx = W * 0.72, sy = H * 0.26, sg = c.createRadialGradient(sx, sy, 1, sx, sy, 26); sg.addColorStop(0, L.night ? "rgba(240,240,255,.95)" : "rgba(255,250,220,.95)"); sg.addColorStop(1, "rgba(255,250,220,0)"); c.fillStyle = sg; c.fillRect(sx - 30, sy - 30, 60, 60);
    // three ridge layers, far to near, in the land's own shapes
    const ridge = (col: string, base: number, amp: number, seed: number, peaky: boolean) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) { const t = x / W * 6 + seed; let y = Math.sin(t) * 0.5 + Math.sin(t * 2.3 + seed) * 0.3; if (peaky) y = Math.abs(Math.sin(t * 1.4)) * 1.2 - 0.3; if (L.far === "mesas") y = Math.sin(t) > 0.2 ? 0.6 : -0.1; c.lineTo(x, base - y * amp); }
      c.lineTo(W, H); c.closePath(); c.fill();
    };
    const peaky = L.far === "peaks" || L.far === "spires" || L.far === "crystals" || L.far === "volcano";
    ridge(L.ridges[2], H * 0.5, 12, index, peaky); ridge(L.ridges[1], H * 0.6, 9, index * 2 + 1, peaky); ridge(L.ridges[0], H * 0.68, 6, index * 3 + 2, false);
    if (L.far === "clouds") { c.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(10 + i * 30, H * 0.62 + (i % 2) * 5, 22, 8, 0, 0, Math.PI * 2); c.fill(); } }
    // the ground, a little fort and the launcher
    c.fillStyle = L.soil; c.fillRect(0, H * 0.78, W, H * 0.22); c.fillStyle = L.grass; c.fillRect(0, H * 0.76, W, H * 0.05);
    const mat = L.mats[0] === "ice" ? "#CDEFFF" : L.mats[0] === "stone" ? "#9A9AA2" : L.mats[0] === "metal" ? "#8A92A0" : "#B87A42";
    c.fillStyle = mat; c.fillRect(104, H * 0.52, 6, H * 0.24); c.fillRect(126, H * 0.52, 6, H * 0.24); c.fillRect(100, H * 0.48, 36, 5); c.fillRect(112, H * 0.3, 6, H * 0.18);
    c.fillStyle = "#6ABA3A"; c.beginPath(); c.arc(118, H * 0.68, 5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#7A4A2A"; c.lineWidth = 3; c.beginPath(); c.moveTo(30, H * 0.78); c.lineTo(30, H * 0.62); c.moveTo(30, H * 0.66); c.lineTo(24, H * 0.56); c.moveTo(30, H * 0.66); c.lineTo(36, H * 0.56); c.stroke();
    c.fillStyle = "#E8402A"; c.beginPath(); c.arc(30, H * 0.57, 4, 0, Math.PI * 2); c.fill();
    if (L.water) { c.fillStyle = L.water; c.globalAlpha = 0.85; c.fillRect(56, H * 0.79, 30, 5); c.globalAlpha = 1; }
  }, [index]);
  return <canvas ref={ref} />;
}
function Lands({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_LAND);
  return (
    <div>
      <div className="fb-worlds">
        {LANDS.map((L, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_LAND, stage - 1 - i * STAGES_PER_LAND)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={L.id} className={`fb-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <LandThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{L.name}</p><p className="truncate text-[11px] font-bold opacity-85">{done}/{STAGES_PER_LAND} · {L.blurb}</p></div>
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
        [<Hand key="i" className="size-5" stroke="#3AB8D8" />, "Drag anywhere on the screen to pull the launcher back: drag left and down to aim right and up, and further for more power. Let go to launch. Tap (or click, or Space) while the bird flies for its trick."],
        [<Egg key="i" className="size-5" stroke="#E8543A" />, "The Snatchers stole the Sky Eggs and hid them in forts across twelve lands. Each stage is a march along one valley, fort after fort, with a boss machine at the end."],
        [<Swords key="i" className="size-5" stroke="#8A5AE8" />, "Every fort has a mission: Siege, Tower Topple (bring the crown down), Egg Rescue (break the cages), Cannon Duel (the gunners shoot at your nest and scare birds away), Airship Raid, Treasure Vault, Bridge Breaker and the Boss Fort (hit the glowing weak spot)."],
        [<Feather key="i" className="size-5" stroke="#E8A81A" />, "Ten birds join the flock as you go, each with its own trick: dash, split in three, explode, freeze, drill, boomerang, egg drop, chain lightning and the giant slam. Glass and ice break easily, wood is middling, stone and metal are tough: pick the right bird."],
        [<Coins key="i" className="size-5" stroke="#E8A81A" />, "Everything you break drops coins. Pop coin balloons, heart balloons and power crates. Coins buy launchers, bombs, power-ups and upgrades in the Shop. Birds left over when you win a fort give a bonus."],
        [<HeartIcon key="i" className="size-5" stroke="#FF5A7A" />, "Run out of birds and you lose a heart and try the fort again; out of hearts and the stage starts over from its first fort. You're saved at every fort, and the next fort and the next stage start by themselves."],
      ].map(([i, t], k) => <div key={k} className="fb-help"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="fb-btn fb-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> How-to</button>
        <button type="button" className="fb-btn fb-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`fb-key ${wide ? "wide" : ""}`}>{k}</span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Pull, aim, let go", phone: <><div className="fb-demo"><Hand className="size-10" stroke="#3AB8D8" /><BirdIcon id="pip" size={48} /></div><p>Put a finger anywhere and drag back: left and down aims right and up, and a longer drag pulls harder. The dotted line shows the start of the flight. Let go to launch!</p></>, web: <><div className="fb-demo"><MousePointer2 className="size-10" stroke="#3AB8D8" /><BirdIcon id="pip" size={48} /></div><p>Press the mouse anywhere and drag back: left and down aims right and up, and a longer drag pulls harder. Let go to launch. V shows the whole fort.</p></> },
  { title: "Tap for the trick", phone: <><div className="fb-demo"><BirdIcon id="zing" size={44} /><BirdIcon id="trio" size={44} /><BirdIcon id="boomba" size={44} /><BirdIcon id="frostie" size={44} /></div><p>While a bird flies, tap anywhere for its trick: Zing dashes, the Triplets split, Boomba explodes, Frostie freezes… BOMB loads a bomb instead of a bird, POWER opens your power-ups.</p></>, web: <><div className="fb-demo"><Key k="Click" wide /><Key k="Space" wide /><Key k="B" /></div><p>While a bird flies, click or press Space for its trick. B loads a bomb instead of a bird; the POWER button opens your power-ups.</p></> },
  { title: "Forts, missions and bosses", phone: <><p>Each stage is a row of forts, each with its own mission, and a boss machine at the end. Win a fort and the flock flies on to the next one by itself. You&apos;re saved at every fort.</p><p className="flex items-center gap-2"><ShoppingBag className="size-5" stroke="#E8543A" />Spend coins in the Shop on launchers, bombs, power-ups and upgrades.</p></>, web: <><p>Each stage is a row of forts, each with its own mission, and a boss machine at the end. Win a fort and the flock flies on to the next one by itself. You&apos;re saved at every fort. Esc pauses.</p><p className="flex items-center gap-2"><ShoppingBag className="size-5" stroke="#E8543A" />Spend coins in the Shop on launchers, bombs, power-ups and upgrades.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="fb-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="fb-tutcard fb-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="fb-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="fb-tabs m-0 p-1"><button type="button" className={`fb-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`fb-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="fb-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="fb-tutbody">{phone ? st.phone : st.web}</div>
        <div className="fb-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="fb-btn fb-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="fb-btn fb-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="fb-btn fb-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's go!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
