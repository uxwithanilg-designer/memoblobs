"use client";
// Runaway Toy Express: the screens around the 3D run — the home screen over the idling train (the stage ticket: its
// codename, region, legs, the outlaw at the end, where you left off), the HUD (hearts, coins, golden tickets, stage and
// leg, a track-shaped progress bar with a locomotive at the end, power-up timers, the outlaw's lasso count, the
// "slide!" warnings), the banners that say "… started!", each leg, the brake and the outlaw with no pages in between,
// the Shop (power-up upgrades, outfits), the region map, help, and the swipe tutorial for phones and computers.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ShoppingBag, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Magnet, Shield, Rocket, Zap, Coins as CoinsIcon, Hand, Flag, Mountain, Keyboard, Sparkles } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, POWER_IDS, powerSecs, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, SET_NAME, type SetKind, type StagePlan } from "../stages";
import { DESIGNED_STAGES, REGIONS, STAGES_PER_REGION, regionOf } from "../regions";
import { OUTFITS, outfitOf, type Outfit } from "../art/hero";
import { useExpress, useExpressHydrated, MAX_LIVES, MAX_UP, START_LIVES, upCost } from "../save";
import { EXPRESS_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { ExpressMusic } from "../music";
import { EXPRESS_CSS } from "./styles";

type Sheet = "" | "shop" | "map" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

// ---------------------------------------------------------------- little icons (SVG: emoji differ between devices)
function CoinIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#C8861A" /><circle cx="12" cy="12" r="9" fill="#FFC93D" /><path d="M12 5.5l1.9 4 4.3.5-3.2 2.9.9 4.3-3.9-2.2-3.9 2.2.9-4.3-3.2-2.9 4.3-.5z" fill="#FFF0A0" /></svg>;
}
function HeartIcon({ size = 22, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8.5-5.4-8.5-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 3.2C20.5 15.6 12 21 12 21z" fill={on ? "#FF3D6E" : "rgba(255,255,255,.22)"} stroke={on ? "#B8183E" : "none"} strokeWidth="1.4" />{on && <ellipse cx="8.6" cy="9.4" rx="2" ry="1.3" fill="#FFB8C8" />}</svg>;
}
function TicketIcon({ size = 20 }: { size?: number }) {
  return <svg width={size * 1.4} height={size} viewBox="0 0 34 24" aria-hidden="true"><path d="M2 5h30v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6z" fill="#FFD84A" stroke="#C88A1A" strokeWidth="1.5" /><circle cx="17" cy="12" r="3.5" fill="#D8302A" /><path d="M8 8v8M26 8v8" stroke="#C88A1A" strokeWidth="1.5" strokeDasharray="2 2" /></svg>;
}
function LocoIcon({ size = 22, color = "#3A2A2A" }: { size?: number; color?: string }) {
  return <svg width={size * 1.3} height={size} viewBox="0 0 30 24" aria-hidden="true"><rect x="2" y="7" width="8" height="10" rx="1.5" fill="#D8441E" /><rect x="9" y="10" width="15" height="7" rx="3" fill={color} /><rect x="19" y="4" width="3.5" height="7" rx="1" fill={color} /><circle cx="6" cy="19.5" r="3" fill="#2A1A14" /><circle cx="14" cy="19.5" r="3" fill="#2A1A14" /><circle cx="21" cy="19.5" r="3" fill="#2A1A14" /><path d="M24 14l4 4h-4z" fill="#D8441E" /><circle cx="25.5" cy="2.5" r="2" fill="#E8E8E8" opacity=".8" /></svg>;
}
function RivetHead({ o, size = 34 }: { o: Outfit; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="23" r="11" fill="#F2C8A0" />
      <ellipse cx="20" cy="14.5" rx="17" ry="3.4" fill={o.hat} /><path d="M11 14c0-7 18-7 18 0z" fill={o.hat} /><rect x="11" y="11.3" width="18" height="2.6" fill={o.band} />
      <ellipse cx="16" cy="22.5" rx="2.2" ry="2.6" fill="#fff" /><ellipse cx="24" cy="22.5" rx="2.2" ry="2.6" fill="#fff" /><circle cx="16.4" cy="23" r="1.2" fill="#2A2024" /><circle cx="24.4" cy="23" r="1.2" fill="#2A2024" />
      <circle cx="20" cy="26" r="1.6" fill="#E8A888" /><path d="M16.5 29.5q3.5 2.6 7 0" stroke="#8A3A2A" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M11 33q9 6 18 0l-2 4H13z" fill={o.scarf} />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  magnet: <Magnet className="size-5" stroke="#FF5A5A" strokeWidth={2.6} />, shield: <Shield className="size-5" fill="#5AB8FF" stroke="#E8F6FF" strokeWidth={1.6} />,
  boots: <Rocket className="size-5" stroke="#FFA030" strokeWidth={2.6} />, double: <CoinsIcon className="size-5" stroke="#FFD84A" strokeWidth={2.6} />, turbo: <Zap className="size-5" fill="#FFE040" stroke="none" />,
};
const POWER_COL: Record<PowerId, string> = { magnet: "#FF5A5A", shield: "#5AB8FF", boots: "#FFA030", double: "#FFD84A", turbo: "#FFE040" };
const POWER_NAME: Record<string, string> = { magnet: "Coin magnet!", shield: "Shield up!", boots: "Rocket boots!", double: "Double coins!", turbo: "Turbo dash!", heart: "Extra heart!", lasso: "Lasso!", ticket: "Golden ticket!" };
const POWER_INFO: Record<PowerId, { name: string; hint: string }> = {
  magnet: { name: "Coin Magnet", hint: "Pulls in every coin near you" }, shield: { name: "Bubble Shield", hint: "Takes one bump for you" },
  boots: { name: "Rocket Boots", hint: "Fly over the train and grab sky coins" }, double: { name: "Double Coins", hint: "Every coin counts twice" },
  turbo: { name: "Turbo Dash", hint: "Run faster and smash through anything" },
};
const SET_ICON: Partial<Record<SetKind, React.ReactNode>> = { tunnel: <Mountain className="size-3" />, showdown: <Flag className="size-3" /> };

export default function ExpressApp({ slug }: { slug: string; title: string }) {
  const ready = useExpressHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useExpress();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [white, setWhite] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [hint, setHint] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1800) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, ms });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#FFE7B8") => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1700);
  }, []);
  const warnIt = useCallback((text: string) => {
    const id = Math.random();
    setWarn({ id, text });
    setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1200);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Winding up the train");
    void audio.preload(UI_SOUNDS);
    void audio.preload(EXPRESS_SOUNDS);
    void audio.stopMusic(0.2);
  }, []);
  const music = useRef<ExpressMusic | null>(null);
  useEffect(() => { const m = new ExpressMusic(); music.current = m; m.title(); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const lp = g.plan.legs[g.legI], band = regionOf(lp.region).band;
    music.current?.play({ feel: band.feel, bpm: band.bpm + ((g.stage * 3) % 7) - 3, root: band.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 97 + g.legI * 13, heat: lp.set === "showdown" ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const p = stagePlan(e.n);
        const big = e.restart ? `${e.codename} — again!` : e.fresh ? `Stage ${e.n}: ${e.codename} started!` : `Back on ${e.codename}`;
        setTimeout(() => say(big, `${whereOf(p)} · ${e.legs} legs`, e.restart ? "#FFFFFF" : "#FFB84A", 2900), 200);
        break;
      }
      case "leg": {
        tune();
        setTimeout(() => say(`Leg ${e.no} · ${e.name}`, `${SET_NAME[e.set]} — ${e.hint}`, e.set === "showdown" ? "#FF8A7A" : "#5BE8D8", 2600), e.no === 1 ? 3300 : 300);
        break;
      }
      case "legDone": toastIt(`Brake pulled! Leg ${e.no} done · +${e.coins}`, "#5BE8D8"); setTimeout(() => setWhite((w) => w + 1), 3000); break;
      case "stageDone": {
        say("Stage complete!", `${e.codename} · +${e.coins} coins · the next one starts by itself`, "#FFD84A", 3000);
        useProfile.getState().earnCoins(10 + Math.floor(e.n / 20));
        track("express_clear", { stage: e.n });
        break;
      }
      case "hit": setHurt((h) => h + 1); break;
      case "fall": say("Whoa!", "Fell between the cars", "#FF8A7A", 1300); break;
      case "out": say("Out of hearts!", "The leg starts over", "#FF6A7A", 2300); break;
      case "pickup": toastIt(POWER_NAME[e.what] ?? "", e.what === "heart" ? "#FF7A9A" : POWER_COL[e.what as PowerId] ?? "#FFE7B8"); break;
      case "ticket": toastIt(`Golden ticket! +100 · ${e.got} this stage`, "#FFD84A"); break;
      case "boss": say(e.name, `${e.title} — grab the lassos!`, "#FF8A7A", 2600); break;
      case "bossHit": toastIt(e.left > 0 ? `Lassoed! ${e.left} more` : "Lassoed!", "#FFD84A"); break;
      case "bossDown": say(`${e.name} is off the train!`, "Now pull the brake", "#FFD84A", 2400); break;
      case "warn": warnIt(e.text); break;
      case "zone": toastIt(e.text, "#FFE7B8"); break;
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useExpress.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, leg: s.leg, lives: s.lives || START_LIVES, coins: s.coins, outfit: s.outfit, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h),
      onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useExpress.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useExpress.getState().setLives(n),
      onCheckpoint: (stage, leg, t) => useExpress.getState().checkpoint(stage, leg, t.tickets),
    });
    gameRef.current = g;
    g.load(s.stage, s.leg, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useExpress.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); }
  }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    setSheet(""); setScreen("play");
    g.play();
    if (!useExpress.getState().tutorial || touchDevice) { setHint(true); setTimeout(() => setHint(false), 7000); }
  }, [touchDevice]);
  const play = useCallback(() => {
    sfx("tap");
    if (!useExpress.getState().tutorial) { setSheet(""); setTut("first"); return; }
    go();
  }, [go]);
  const tutDone = useCallback(() => {
    const first = tut === "first";
    useExpress.getState().sawTutorial();
    setTut("");
    if (first) go();
  }, [tut, go]);
  const home = useCallback(() => {
    const g = gameRef.current;
    setScreen("home");
    if (g) { const s = useExpress.getState(); g.load(s.stage, s.leg, "attract"); }
    music.current?.title();
  }, []);
  const refreshGear = useCallback(() => {
    const s = useExpress.getState(), g = gameRef.current;
    if (!g) return;
    g.opts.upgrades = { ...s.upgrades };
    if (g.opts.outfit !== s.outfit) g.setOutfit(s.outfit);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this leg", onSelect: () => gameRef.current?.restartLeg() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Main menu", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const outfit = outfitOf(save.outfit);

  return (
    <div className="ex-root" data-slug={slug}>
      <style>{EXPRESS_CSS}</style>
      <div ref={host} className="ex-stage" />

      {screen === "home" && (
        <div className="ex-ui">
          <div className="ex-home">
            <div className="flex flex-col items-center">
              <div className="ex-logo" aria-label="Runaway Toy Express">
                <span className="a">RUNAWAY</span>
                <span className="b">TOY</span>
                <span className="c"><LocoIcon size={34} color="#1A7A72" />EXPRESS</span>
              </div>
              <p className="ex-tag">Jump · Slide · Catch the train</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageTicket plan={plan} leg={save.leg} />
              <div className="flex w-[min(430px,100%)] items-center justify-between px-1">
                <span className="ex-pill"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="ex-pill"><RivetHead o={outfit} size={22} />{save.stages.toLocaleString()} runs</span>
                <span className="flex gap-0.5">{Array.from({ length: MAX_LIVES }, (_, i) => <HeartIcon key={i} size={20} on={i < save.lives} />)}</span>
              </div>
              <button type="button" className="ex-btn ex-cta w-[min(430px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="ex-display">{save.leg > 0 ? "Resume the run" : save.stage === 1 ? "Start the run" : "Next run"}</span>
              </button>
              <div className="grid w-[min(430px,100%)] grid-cols-3 gap-2">
                <button type="button" className="ex-btn ex-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("shop"); }}><ShoppingBag className="size-5" /> Shop</button>
                <button type="button" className="ex-btn ex-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("map"); }}><MapIcon className="size-5" /> Regions</button>
                <button type="button" className="ex-btn ex-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`ex-hud ${cine ? "ex-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="ex-flash" />}
          {white > 0 && <div key={`w${white}`} className="ex-white" />}
          <div className="ex-tl">
            <div key={`h${hurt}`} className={`ex-hearts ${hurt ? "shake" : ""}`}>{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <HeartIcon key={i} size={touchDevice ? 22 : 26} on={i < hud.lives} />)}</div>
            {hud.powers.length > 0 && (
              <div className="ex-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="ex-power">
                    <svg className="ring" viewBox="0 0 38 38"><circle cx="19" cy="19" r="16" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="19" cy="19" r="16" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 100.5} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="ex-tc ex-keep">
            <div className="ex-where"><span>{hud.remix ? "Remix" : "Stage"} <em>{hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage}</em></span>·<span>Leg <em>{hud.leg}/{hud.legs}</em></span><span className="hidden truncate opacity-80 sm:inline">· {hud.legName}</span></div>
            <div className="ex-run" aria-label="How far to the locomotive">
              <span className="rails" />
              <span className="fill" style={{ width: `calc(${hud.prog * 100}% - 4px)` }} />
              <span className="me" style={{ left: `${hud.prog * 100}%` }}><RivetHead o={outfit} size={20} /></span>
              <span className="loco"><LocoIcon size={22} /></span>
            </div>
            {hud.boss && (
              <div className="ex-boss">
                <p>{hud.boss.name}</p>
                <div className="hp">{Array.from({ length: hud.boss.max }, (_, i) => <i key={i} className={i < hud.boss!.hp ? "" : "off"} />)}</div>
              </div>
            )}
          </div>
          <div className="ex-tr">
            <span className="ex-pill"><CoinIcon />{hud.coins.toLocaleString()}</span>
            {hud.tickets > 0 && <span className="ex-pill"><TicketIcon size={16} />{hud.tickets}</span>}
          </div>
          {hint && playing && touchDevice && (
            <div className="ex-hint">
              <span className="ex-hand l"><ArrowLeft className="size-6" /></span>
              <span className="ex-hand u"><ArrowUp className="size-6" /></span>
              <span className="ex-hand d"><ArrowDown className="size-6" /></span>
              <span className="ex-hand r"><ArrowRight className="size-6" /></span>
            </div>
          )}
          {!touchDevice && playing && <div className="ex-keys ex-pill">← → switch lanes · ↑ / Space jump · ↓ slide · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="ex-banner" initial={{ opacity: 0, scale: 0.7, y: -20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 1.08, y: 10 }} transition={{ type: "spring", stiffness: 360, damping: 22 }}>
            <p className="ex-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="ex-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && <motion.div key={toast.id} className="ex-toast" style={{ color: toast.color }} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}
      </AnimatePresence>
      <AnimatePresence>
        {warn && screen === "play" && <motion.div key={warn.id} className="ex-warn" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}
      </AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="ex-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="ex-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="ex-display text-2xl">{sheet === "shop" ? "Shop" : sheet === "map" ? "Regions" : "How to play"}</p>
                <button type="button" aria-label="Close" className="ex-btn ex-ghost size-11 rounded-full p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="ex-scroll">
                {sheet === "shop" && <Shop onChange={refreshGear} />}
                {sheet === "map" && <Regions stage={save.stage} />}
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

// ---------------------------------------------------------------- the stage ticket
function StageTicket({ plan, leg }: { plan: StagePlan; leg: number }) {
  const r = regionOf(plan.region);
  return (
    <div className="ex-ticket" style={{ ["--acc" as string]: r.paint[0] }}>
      <span className="strip" />
      <div className="flex items-center justify-between gap-2">
        <span className="ex-kicker truncate">{whereOf(plan)}</span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-extrabold text-[#8A5A30]"><Flag className="size-3.5" />{plan.legs.length} legs</span>
      </div>
      <p className="ex-display mt-2 truncate text-[23px] leading-tight text-[#3A2014]">{plan.codename}</p>
      <p className="truncate text-xs font-bold text-[#8A5A30]">The outlaw at the end: {plan.boss.name}, {plan.boss.title}</p>
      <div className="ex-legs">
        {plan.legs.map((l, i) => <span key={i} className={`ex-leg ${i < leg ? "done" : i === leg ? "now" : ""}`}>{i < leg ? <Check className="size-3" /> : SET_ICON[l.set] ?? null}{l.name}</span>)}
      </div>
      {leg > 0 && <p className="mt-2 text-xs font-extrabold text-[#D8441E]">Resume: leg {leg + 1} · {plan.legs[leg]?.name} ({SET_NAME[plan.legs[leg]?.set ?? "plains"]})</p>}
      <div className="ex-track" aria-hidden="true"><i style={{ width: `${(leg / plan.legs.length) * 100}%` }} /><b style={{ left: `${(leg / plan.legs.length) * 100}%` }}><LocoIcon size={16} /></b></div>
    </div>
  );
}

// ---------------------------------------------------------------- the shop
function Shop({ onChange }: { onChange: () => void }) {
  const s = useExpress();
  const [tab, setTab] = useState<"powers" | "outfits">("powers");
  return (
    <div>
      <div className="ex-tabs">
        {(["powers", "outfits"] as const).map((t) => <button type="button" key={t} className={`ex-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t === "powers" ? "Power-ups" : "Outfits"}</button>)}
      </div>
      {tab === "powers" && POWER_IDS.map((id) => {
        const lv = s.upgrades[id] ?? 0, cost = upCost(lv);
        return (
          <div key={id} className="ex-item">
            <div className="ex-swatch shrink-0" style={{ background: `${POWER_COL[id]}33` }}>{POWER_ICON[id]}</div>
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{POWER_INFO[id].name}</p>
              <p className="text-xs opacity-75">{POWER_INFO[id].hint} · {Math.round(powerSecs(id, lv))} s{lv < MAX_UP ? ` → ${Math.round(powerSecs(id, lv + 1))} s` : ""}</p>
              <div className="ex-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div>
            </div>
            <button type="button" disabled={lv >= MAX_UP || s.coins < cost} className="ex-btn ex-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={16} />{cost.toLocaleString()}</>}</button>
          </div>
        );
      })}
      {tab === "outfits" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {OUTFITS.map((o) => {
            const owned = s.outfits.includes(o.id), on = s.outfit === o.id;
            return (
              <button type="button" key={o.id} className={`ex-item m-0 flex-col !items-center text-white ${on ? "sel" : ""}`} onClick={() => { if (owned) { s.wear(o.id); sfx("equip"); onChange(); } else if (s.buyOutfit(o.id)) { sfx("buy"); onChange(); } }}>
                <RivetHead o={o} size={56} />
                <p className="font-extrabold">{o.name}</p>
                <p className="flex items-center gap-1 text-xs opacity-80">{owned ? (on ? "Wearing" : "Owned") : s.coins < o.price ? <><Lock className="size-3.5" /><CoinIcon size={14} />{o.price.toLocaleString()}</> : <><CoinIcon size={14} />{o.price.toLocaleString()}</>}</p>
              </button>
            );
          })}
        </div>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-80">You have <CoinIcon size={16} />{s.coins.toLocaleString()}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the regions
function RegionThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const r = REGIONS[index], W = 160, H = 110;
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!;
    const sk = r.skies.golden, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sk.top); g.addColorStop(0.55, sk.mid); g.addColorStop(1, sk.low);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    let seed = index * 97 + 13;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // far landforms
    c.fillStyle = r.far;
    for (let x = -10; x < W; x += 28 + rnd() * 20) { const h = 20 + rnd() * 30, w = 30 + rnd() * 30; c.beginPath(); c.moveTo(x, H - 36); c.lineTo(x + w * 0.2, H - 36 - h); c.lineTo(x + w * 0.8, H - 36 - h); c.lineTo(x + w, H - 36); c.fill(); }
    c.fillStyle = r.rock;
    for (let x = -20; x < W; x += 40 + rnd() * 30) { const h = 14 + rnd() * 18; c.beginPath(); c.ellipse(x, H - 34, 24 + rnd() * 16, h, 0, Math.PI, 0); c.fill(); }
    c.fillStyle = r.ground; c.fillRect(0, H - 36, W, 36);
    c.fillStyle = r.bed; c.fillRect(0, H - 22, W, 6);
    // the train
    let x = 8;
    for (let k = 0; k < 6; k++) { c.fillStyle = k === 5 ? "#2A2A30" : r.paint[k % r.paint.length]; c.fillRect(x, H - 34, 22, 12); c.fillStyle = "#2A2A30"; c.fillRect(x + 3, H - 23, 4, 4); c.fillRect(x + 15, H - 23, 4, 4); x += 25; }
    c.fillStyle = "#2A2A30"; c.fillRect(x - 8, H - 42, 5, 8);
  }, [index]);
  return <canvas ref={ref} />;
}
function Regions({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_REGION);
  return (
    <div>
      <div className="ex-worlds">
        {REGIONS.map((r, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_REGION, stage - 1 - i * STAGES_PER_REGION));
          const lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={r.id} className={`ex-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <RegionThumb index={i} />
              <div className="lbl">
                <p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{r.name}</p>
                <p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_REGION} · {r.blurb}</p>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-80">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages done! Remix runs never end.` : `Ride all ${DESIGNED_STAGES} stages to unlock endless remix runs.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Hand key="i" className="size-5" stroke="#FFB84A" />, "Phone: swipe left or right to switch lanes, swipe up (or tap) to jump, swipe down to slide. Computer: the arrow keys or WASD, Space to jump."],
        [<Flag key="i" className="size-5" stroke="#5BE8D8" />, "Every stage is a long run across several runaway trains. Run to the locomotive, pull the brake, and ride the zip line to the next train. The last leg is a showdown with an outlaw of the Clockwork Gang."],
        [<Mountain key="i" className="size-5" stroke="#FF8A5A" />, "Jump crates, hay and the gaps between the cars; slide under striped barriers, signals, water spouts and tunnel beams; dodge stacked crates, bouncing toy cows, swinging crane crates, falling rocks and lightning."],
        [<CoinsIcon key="i" className="size-5" stroke="#FFD84A" />, "Coins buy outfits and longer power-ups in the Shop. Hearts give back a life. Golden tickets are worth 100 coins. Grab lassos in the showdown to knock the outlaw off the train."],
        [<Sparkles key="i" className="size-5" stroke="#5AB8FF" />, "Power-ups: a coin magnet, a bubble shield, rocket boots that fly over the train, double coins and a turbo dash that smashes through anything."],
        [<Check key="i" className="size-5" stroke="#5CE07A" />, "Your run is saved at the start of every leg. Lose all your hearts and only that leg starts over. When a stage is done, the next one starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="ex-btn ex-teal py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="ex-btn ex-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Ride!</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the controls tutorial (phone and computer)
function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`ex-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) {
  return <span className="ex-pad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>;
}
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  {
    title: "Switch lanes",
    phone: <><div className="ex-demo"><Pad c="#F2602E" label="SWIPE LEFT"><ArrowLeft className="size-7" /></Pad><Pad c="#F2602E" label="SWIPE RIGHT"><ArrowRight className="size-7" /></Pad></div><p>Swipe anywhere on the screen to hop to the next lane. Dodge what you can&apos;t jump or slide under: stacked crates, toy cows, swinging crates.</p></>,
    web: <><div className="ex-demo"><Key k="←" /><Key k="→" /><span className="font-black opacity-70">or</span><Key k="A" /><Key k="D" /></div><p>The arrow keys (or A and D) switch lanes.</p></>,
  },
  {
    title: "Jump",
    phone: <><div className="ex-demo"><Pad c="#22A8A0" label="SWIPE UP"><ArrowUp className="size-7" /></Pad><Pad c="#22A8A0" label="OR TAP"><Hand className="size-7" /></Pad></div><p>Jump crates, hay, low barriers, open hatches and the wide gaps between the cars.</p></>,
    web: <><div className="ex-demo"><Key k="↑" /><Key k="W" /><Key k="Space" wide /></div><p>Up, W or Space jumps.</p></>,
  },
  {
    title: "Slide",
    phone: <><div className="ex-demo"><Pad c="#7A5AE8" label="SWIPE DOWN"><ArrowDown className="size-7" /></Pad></div><p>Slide under high striped barriers, signal gantries, water-tower spouts and tunnel beams. In the air, it drops you down fast.</p></>,
    web: <><div className="ex-demo"><Key k="↓" /><Key k="S" /></div><p>Down or S slides.</p></>,
  },
  {
    title: "Grab everything",
    phone: <><div className="ex-demo"><CoinIcon size={34} /><HeartIcon size={34} /><TicketIcon size={28} />{POWER_IDS.map((id) => <span key={id} className="ex-power">{POWER_ICON[id]}</span>)}</div><p>Coins, hearts, golden tickets and power-ups — a coin magnet, a bubble shield, rocket boots, double coins and a turbo dash.</p></>,
    web: <><div className="ex-demo"><CoinIcon size={34} /><HeartIcon size={34} /><TicketIcon size={28} />{POWER_IDS.map((id) => <span key={id} className="ex-power">{POWER_ICON[id]}</span>)}</div><p>Coins, hearts, golden tickets and power-ups — a coin magnet, a bubble shield, rocket boots, double coins and a turbo dash.</p></>,
  },
  {
    title: "Stop the runaway trains",
    phone: <><div className="ex-demo"><LocoIcon size={44} /></div><p>Run to the locomotive at the front and Rivet pulls the brake, then rides a zip line to the next train. The last train of every stage has an outlaw on it: grab lassos to knock him off.</p></>,
    web: <><div className="ex-demo"><LocoIcon size={44} /></div><p>Run to the locomotive at the front and Rivet pulls the brake, then rides a zip line to the next train. The last train of every stage has an outlaw on it: grab lassos to knock him off. Esc pauses.</p></>,
  },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0);
  const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="ex-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="ex-tutcard" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="ex-kicker">How to play · {i + 1} / {STEPS.length}</span>
          <div className="ex-tabs m-0">
            <button type="button" className={`ex-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button>
            <button type="button" className={`ex-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button>
          </div>
        </div>
        <p className="ex-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="ex-tutbody">{phone ? st.phone : st.web}</div>
        <div className="ex-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="ex-btn ex-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="ex-btn ex-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="ex-btn ex-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Ride!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
