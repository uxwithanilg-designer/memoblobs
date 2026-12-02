"use client";
// Sinkhole Havoc: the screens around the city — the home over a live city (a hole roams and swallows behind the
// stage card: the operation's name, the city, its phases and titan, where you left off), the HUD (your size with its
// growth ring, lives, power-up rings, the phase card and its progress, the titan's bar, coins, the size board of the
// biggest holes, the feed; names over the holes, target markers and pop-ups are drawn by the game), the thumb controls
// (a floating joystick on the left; FIRE with its ammo, BOMB with its count and an AUTO switch on the right), the
// banners that say "Stage … started!" and every phase with no pages in between, the Shop (skins, guns, bombs,
// upgrades, restock), the map of cities, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Bomb, Shield, Magnet, Zap, Wrench, Keyboard, Move, Coins, Sparkles, Crosshair, Gauge, Maximize2, Snowflake, Skull, ShoppingBag, Clover, Target, Orbit, Building2, Users } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, POWER_COLOR, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_REALM, REALMS } from "../realms";
import { BOMBS, GUNS, MAX_UP, SKINS, UPGRADES, upCost, skinOf, gunOf, bombOf, type Skin, type UpgradeId } from "../gear";
import { useSink, useSinkHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { SINK_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { SinkMusic } from "../music";
import { SINK_CSS } from "./styles";

type Sheet = "" | "shop" | "cities" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#E8A81A" /><circle cx="12" cy="12" r="7.4" fill="#FFD23A" /><path d="M12 7.2v9.6M9.6 9.4h3.6a1.6 1.6 0 0 1 0 3.2h-2.4a1.6 1.6 0 0 0 0 3.2h3.6" stroke="#8a5a0a" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A7A" : "rgba(255,255,255,.18)"} stroke={on ? "#FFC8D8" : "none"} strokeWidth="1.2" /></svg>;
}
/** a little sinkhole in a skin's colours */
function HoleIcon({ s, size = 44 }: { s: Skin; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs><radialGradient id={`hg-${s.id}`} cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#000" /><stop offset="62%" stopColor="#05060c" /><stop offset="100%" stopColor={s.b} stopOpacity=".7" /></radialGradient></defs>
      <ellipse cx="24" cy="26" rx="21" ry="15" fill={s.a} opacity=".3" />
      <ellipse cx="24" cy="25" rx="18" ry="12.5" fill={`url(#hg-${s.id})`} stroke={s.a} strokeWidth="3" />
      <path d="M12 25c4-5 20-5 24 0" stroke={s.b} strokeWidth="1.6" fill="none" opacity=".8" strokeLinecap="round" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  magnet: <Magnet className="size-4" stroke="#B06AFF" strokeWidth={2.6} />, turbo: <Zap className="size-4" fill="#5AFF8A" stroke="none" />, mega: <Maximize2 className="size-4" stroke="#FF9A2A" strokeWidth={2.6} />,
  shield: <Shield className="size-4" fill="#5AD8FF" stroke="#E8F8FF" strokeWidth={1.5} />, freeze: <Snowflake className="size-4" stroke="#BFEFFF" strokeWidth={2.6} />, frenzy: <Coins className="size-4" stroke="#FFCF3A" strokeWidth={2.6} />,
};

export default function SinkApp({ slug }: { slug: string; title: string }) {
  const ready = useSinkHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useSink();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [feed, setFeed] = useState<{ id: number; text: string; me: boolean }[]>([]);
  const [hurt, setHurt] = useState(0);
  const [sizePop, setSizePop] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const bannerUntil = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 14000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  /** banners queue behind each other so "Stage won!" and "Stage … started!" never sit on top of each other */
  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => {
    const now = performance.now(), wait = Math.max(0, bannerUntil.current - now);
    bannerUntil.current = now + wait + ms;
    window.setTimeout(() => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); window.setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, wait);
  }, []);
  const toastIt = useCallback((text: string, color = "#F2F6FF") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1700); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1300); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Digging the sinkholes"); void audio.preload(UI_SOUNDS); void audio.preload(SINK_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<SinkMusic | null>(null);
  useEffect(() => { const m = new SinkMusic(); music.current = m; m.menu(stagePlan(useSink.getState().stage).realm.band); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const r = g.realm, boss = g.phase.kind === "boss", brawl = g.phase.kind === "brawl";
    music.current?.play({ style: r.band, bpm: r.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : brawl ? 4 : 0), root: r.root + ((g.stage * 5 + g.phaseI * 2) % 7) - 3, seed: g.stage * 173 + g.phaseI * 29, heat: boss ? 2 : 1 });
  }, []);
  const reportRef = useRef(reportScore);
  useEffect(() => { reportRef.current = reportScore; }, [reportScore]);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        say(big, `${e.name} · ${e.phases} phases`, "#7AFFD8", 2800);
        break;
      }
      case "phase": tune(); say(`Phase ${e.no}: ${KIND_TITLE[e.kind]}`, `${e.district} · ${e.hint}`, e.kind === "boss" ? "#FF5A8A" : e.kind === "brawl" ? "#D08AFF" : "#FFE27A", 2900); break;
      case "phaseDone": say("Phase cleared!", `+${e.coins} coins · on to the next district`, "#7AFFD8", 2600); break;
      case "stageDone": {
        say("Stage won!", `${e.name} · +${e.coins} coins`, "#FFD23A", 2600);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("sink_clear", { stage: e.n });
        reportRef.current(e.score, { level: e.n, mode: "stages", won: true });
        break;
      }
      case "fail": say(e.why, "", "#FF5A7A", 2600); break;
      case "eaten": setHurt((h) => h + 1); say(`Swallowed by ${e.by}!`, e.lives > 0 ? `${e.lives} ${e.lives === 1 ? "life" : "lives"} left — back in!` : "No lives left", "#FF5A7A", 2000); break;
      case "boss": say(`${e.name} is here!`, "Shoot it, bomb it, grow — then swallow it!", "#FF5A8A", 3000); break;
      case "bossDown": say(`${e.name} is down!`, `Grow to size ${e.need} and swallow it!`, "#FFD23A", 3000); break;
      case "warn": warnIt(e.text); break;
      case "pickup": toastIt(e.what, e.color); break;
      case "size": setSizePop((n) => n + 1); if (e.n % 5 === 0) toastIt(`Size ${e.n}! Bigger things fit now`, "#7AFFD8"); break;
      case "combo": toastIt(`×${e.n} combo!`, "#FFE27A"); break;
      case "feed": { const id = Math.random(); setFeed((f) => [...f.slice(-3), { id, text: e.text, me: e.me }]); setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 4200); if (e.me) toastIt(e.text, "#7AFFD8"); break; }
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useSink.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, autoFire: s.autoFire,
      skin: s.skin, gun: s.gun, bomb: s.bomb, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useSink.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useSink.getState().setLives(n),
      onBombs: (n) => useSink.getState().setBombs(n),
      onCheckpoint: (stage, phase) => useSink.getState().checkpoint(stage, phase),
      onTotals: (a, b, c) => useSink.getState().addTotals(a, b, c),
    });
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useSink.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); const s = useSink.getState(); g.stage = s.stage; g.phaseI = s.phase; g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useSink.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useSink.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useSink.getState(); g.load(s.stage, s.phase, "attract"); music.current?.menu(g.realm.band); } }, []);
  const refreshGear = useCallback(() => {
    const s = useSink.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ skin: s.skin, gun: s.gun, bomb: s.bomb, upgrades: { ...s.upgrades }, autoFire: s.autoFire });
    g.bombs = s.bombs;
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this phase", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Shop", onSelect: () => { home(); setSheet("shop"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useSink.getState(); s.setAutoFire(!s.autoFire); refreshGear(); sfx("tap"); toastIt(!s.autoFire ? "Auto-fire on" : "Auto-fire off", "#7AFFD8"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const skin = skinOf(save.skin), gun = gunOf(save.gun), bm = bombOf(save.bomb);
  const ring = 2 * Math.PI * 18;

  return (
    <div className={`sh-root ${touchDevice ? "sh-touch" : ""}`} data-slug={slug}>
      <style>{SINK_CSS}</style>
      <div ref={host} className="sh-stage" />

      {screen === "home" && (
        <div className="sh-ui">
          <div className="sh-home">
            <div className="flex flex-col items-center">
              <div className="sh-logo" aria-label="Sinkhole Havoc"><span className="vx" /><span className="a">SINKHOLE</span><span className="b">HAVOC</span></div>
              <p className="sh-tag">Swallow the city · Rule the streets</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} phase={save.phase} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="sh-pill sh-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="sh-pill sh-glass max-w-[38%] truncate"><Crosshair className="size-4 shrink-0" stroke="#7AFFD8" /><span className="truncate">{gun.name}</span></span>
                <span className="sh-pill sh-glass max-w-[36%] truncate"><HoleIcon s={skin} size={22} /><span className="truncate">{skin.name}</span></span>
              </div>
              <button type="button" className="sh-btn sh-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sh-display">{save.phase > 0 ? "Resume the havoc" : save.stage === 1 ? "Start swallowing" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="sh-btn sh-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="sh-btn sh-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("cities"); }}><MapIcon className="size-5" /> Cities</button>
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
            <div className="sh-size sh-glass">
              <div key={sizePop} className={`sh-ring ${sizePop ? "pop" : ""}`}>
                <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="#05060c" stroke="rgba(255,255,255,.14)" strokeWidth="4" /><circle cx="22" cy="22" r="18" fill="none" stroke={skin.a} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${hud.levelProg * ring} ${ring}`} /></svg>
                <b>{hud.level}</b>
              </div>
              <div><p className="lbl">Size</p><div className="sh-lives">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={15} on={i < hud.lives} />)}</div></div>
            </div>
            {hud.powers.length > 0 && (
              <div className="sh-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="sh-power">
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="sh-tc sh-keep">
            <div className="sh-obj sh-glass">
              <p className="t">{stageLabel(hud.stage)} · Phase {hud.phase}/{hud.phases} · {KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="sh-boss sh-glass"><Skull className="size-3.5" stroke="#FF5A8A" /><span style={{ color: "#FFC8E0" }}>{hud.boss.name.toUpperCase()}{hud.boss.down ? ` · SWALLOW AT SIZE ${hud.boss.need}` : ""}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
          </div>
          <div className="sh-tr">
            <span className="sh-pill sh-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            {hud.leaders.length > 1 && (
              <div className="sh-board sh-glass">
                {hud.leaders.map((l, i) => <p key={i} className={l.me ? "me" : ""}><i style={{ background: l.color }} /><span>{i + 1}. {l.me ? "You" : l.name}</span><b>{l.level}</b></p>)}
                {hud.rank > hud.leaders.length && <p className="me"><i style={{ background: skin.a }} /><span>{hud.rank}. You</span><b>{hud.level}</b></p>}
              </div>
            )}
            <div className="sh-feed">{feed.map((f) => <p key={f.id} className={f.me ? "me" : ""}>{f.text}</p>)}</div>
          </div>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          <div className="sh-pad">
            <button type="button" className={`sh-auto ${save.autoFire ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoFire ? "ON" : "OFF"}</button>
            <ActBtn cls="sh-bomb" label={bm.name.split(" ")[0].toUpperCase()} c1={bm.color} off={hud.bombs <= 0} cnt={hud.bombs} onDown={() => { const g = gameRef.current; if (g) g.throwBomb(g.hero); }}><Bomb className="size-8" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sh-fire" label="FIRE" c1="#FF4A9A" off={hud.ammo <= 0} cnt={hud.ammo} onDown={() => gameRef.current?.firePress(true)} onUp={() => gameRef.current?.firePress(false)}><Crosshair className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="sh-keys sh-glass">WASD / arrows or hold the mouse to move · Space or right-click fire · Q bomb · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sh-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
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
                <p className="sh-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "cities" ? "The twelve cities" : "How to play"}</p>
                <button type="button" aria-label="Close" className="sh-btn sh-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sh-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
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

/** a thumb button: down / up callbacks; FIRE keeps firing while held */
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

/** the floating joystick: put a thumb anywhere on the left and slide to move */
function Joystick({ game, on }: { game: React.RefObject<Game | null>; on: boolean }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null);
  const end = () => { id.current = null; setSt(null); game.current?.setAxis(0, 0); };
  return (
    <div className="sh-joy"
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
    <div className="sh-card sh-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="sh-kicker truncate"><Building2 className="size-3.5" />{plan.realm.name}{plan.remix ? " · Remix" : ""}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-85">{stageLabel(plan.n)} · {plan.phases.length} phases</span>
      </div>
      <p className="sh-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Titan: {plan.boss.name}</p>
      <div className="sh-zs">{plan.phases.map((r, i) => <span key={i} className={`sh-z ${i < phase ? "done" : i === phase ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#7AFFD8" }}>Resume: phase {phase + 1} · {plan.phases[phase]?.district}</p>}
      <div className="sh-bar"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  start: <Maximize2 className="size-8" stroke="#7AFFD8" />, speed: <Gauge className="size-8" stroke="#5AFF8A" />, magnet: <Magnet className="size-8" stroke="#B06AFF" />, power: <Target className="size-8" stroke="#FF7A5A" />,
  ammo: <Crosshair className="size-8" stroke="#FF4A9A" />, bombs: <Bomb className="size-8" stroke="#FFB05A" />, coins: <Clover className="size-8" stroke="#FFD23A" />, armor: <Shield className="size-8" stroke="#5AD8FF" />,
};
function Shop({ onChange }: { onChange: () => void }) {
  const s = useSink();
  const [tab, setTab] = useState<"skins" | "guns" | "bombs" | "upgrades">("skins");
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
      <div className="sh-tabs">{(["skins", "guns", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`sh-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "skins" && SKINS.map((k) => buyRow(k.id, k.name, k.blurb, k.price, s.skins.includes(k.id), s.skin === k.id, <HoleIcon s={k} />, () => s.buySkin(k.id), () => s.useSkin(k.id)))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.blurb, g.price, s.guns.includes(g.id), s.gun === g.id, g.chain ? <Zap className="size-8" stroke={g.color} /> : g.lob ? <Orbit className="size-8" stroke={g.color} /> : <Crosshair className="size-8" stroke={g.color} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="sh-stat"><span>Damage {g.dmg}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.rate}/s</span><span>Range {g.range} m</span>{g.splash ? <span>Blast</span> : null}{g.home ? <span>Homing</span> : null}{g.pierce ? <span>Pierces</span> : null}</div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke={b.color} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
        <div className="sh-stat"><span>Power {b.dmg}</span><span>Blast {b.radius} m</span></div>))}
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
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#7AFFD8" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill your bomb belt</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="sh-btn sh-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <label className="sh-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#FF4A9A" />Auto-fire (shoots rival holes and the titan in range by itself)</span><input type="checkbox" className="size-5 accent-[#7AFFD8]" checked={s.autoFire} onChange={(e) => { s.setAutoFire(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex flex-wrap items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES} · <Users className="size-4" stroke="#7AFFD8" /> {s.rivals} rivals swallowed</p>
    </div>
  );
}

function CityThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = REALMS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.45);
    g.addColorStop(0, r.sky[0]); g.addColorStop(1, r.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.45);
    // skyline, then the grid of blocks and roads seen at an angle, a sinkhole in the middle
    for (let x = 0; x < W; x += 12) { const h = 10 + ((x * 13 + index * 7) % 26); c.fillStyle = r.walls[(x / 12) % r.walls.length]; c.globalAlpha = 0.75; c.fillRect(x, H * 0.45 - h, 10, h); }
    c.globalAlpha = 1; c.fillStyle = r.ground.road; c.fillRect(0, H * 0.45, W, H * 0.55);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 5; x++) { const k = (x + y * 3 + index) % 4; c.fillStyle = k === 0 ? r.ground.grass : k === 1 ? r.ground.plaza : r.ground.walk; const yy = H * 0.5 + y * 18, ww = 26 + y * 4; c.fillRect(6 + x * (ww + 6) - y * 8, yy, ww, 13); }
    c.fillStyle = "#000"; c.beginPath(); c.ellipse(W * 0.5, H * 0.76, 22, 9, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#7AFFD8"; c.lineWidth = 2.5; c.stroke();
  }, [index]);
  return <canvas ref={ref} />;
}
function Cities({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_REALM);
  return (
    <div>
      <div className="sh-worlds">
        {REALMS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_REALM, stage - 1 - i * STAGES_PER_REALM)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`sh-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <CityThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_REALM} · {t.blurb}</p></div>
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
        [<Move key="i" className="size-5" stroke="#CFE8FF" />, "Phone: put a thumb on the left and slide to move your sinkhole. Computer: W A S D or the arrows, or hold the mouse button and point."],
        [<Sparkles key="i" className="size-5" stroke="#7AFFD8" />, "Anything that fits through your rim falls in: people, bikes, cars, buses, trains, trees, houses, towers. The more you swallow, the bigger you grow — the number over your hole is your size."],
        [<Users key="i" className="size-5" stroke="#FF8A8A" />, "Rival holes roam the city too. A bigger hole swallows a smaller one — run from holes with red names, chase the green ones."],
        [<Crosshair key="i" className="size-5" stroke="#FF4A9A" />, "FIRE (Space or right-click) spits what you swallowed back out at rivals, titans and buildings; AUTO fires by itself. BOMB (Q) topples buildings into rubble you can swallow and shakes rivals down a size."],
        [<Coins key="i" className="size-5" stroke="#FFD23A" />, "Grab coins, hearts, bomb and ammo crates and power-ups: magnet, turbo, mega size, shield, freeze and coin frenzy. Coins buy skins, guns, bombs and upgrades in the Shop."],
        [<Skull key="i" className="size-5" stroke="#FF5A8A" />, "Each stage is a run of phases — Feast, Hit List, Hole Brawl, Coin Rush, Demolition, Train Heist, Sky Drop — and a titan. Red rings on the ground mean a titan's attack: move! You're saved at every phase, and the next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.05] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sh-btn sh-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sh-btn sh-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Play</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`sh-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="sh-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Move your sinkhole", phone: <><div className="sh-demo"><Pad c="#2AC8A0" label="LEFT THUMB"><Move className="size-7" /></Pad></div><p>Put a thumb anywhere on the left and slide it. Roll over people and small things — they fall in and you grow.</p></>, web: <><div className="sh-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Mouse" wide /></div><p>W A S D or the arrows move. Or hold the left mouse button and point where to go.</p></> },
  { title: "Grow and swallow", phone: <><p>The number over your hole is its size. Bigger size, bigger things: cars, then buses and trees, then houses and towers. Watch for bigger rival holes (red names) — they can swallow you!</p></>, web: <><p>The number over your hole is its size. Bigger size, bigger things: cars, then buses and trees, then houses and towers. Watch for bigger rival holes (red names) — they can swallow you!</p></> },
  { title: "Fire and bombs", phone: <><div className="sh-demo"><Pad c="#FF4A9A" label="FIRE"><Crosshair className="size-7" /></Pad><Pad c="#FF8A2A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>FIRE spits swallowed junk at rivals, titans and buildings (AUTO does it for you). BOMB topples buildings into rubble you can swallow.</p></>, web: <><div className="sh-demo"><Key k="Space" wide /><Key k="Right-click" wide /><Key k="Q" /></div><p>Space or right-click fires; Q throws a bomb. Buildings you blow up turn into rubble you can swallow.</p></> },
  { title: "Phases and titans", phone: <><p>Every stage is a run of phases in new districts, then a titan. Shoot and bomb it down, grow big — and swallow it! Red rings mean an attack is coming: move away.</p></>, web: <><p>Every stage is a run of phases in new districts, then a titan. Shoot and bomb it down, grow big — and swallow it! Red rings mean an attack is coming: move away. Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sh-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sh-tutcard sh-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sh-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="sh-tabs m-0 p-1"><button type="button" className={`sh-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sh-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sh-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sh-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sh-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sh-btn sh-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sh-btn sh-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sh-btn sh-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Let's go!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
