"use client";
// Stickman Neonstrike: the screens around the street war — the home over the neon skyline (the stage card: its name,
// world, zones and boss, where you left off), the HUD (health and hearts, the hit counter, power-up rings, the zone
// card and its progress, the boss bar, gems, blade and gun; hit counters, health bars and pop-ups are drawn by the
// game), the thumb controls (a floating joystick on the left — push up to jump — and SLASH, JUMP, DASH and SPECIAL on
// the right, with a small button to swap the special), the banners that say "Stage … started!" and every zone with no
// pages in between, the Armory (heroes, blades, guns, specials, upgrades, restock), the map of worlds, help and the
// controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, ArrowBigUp, Crosshair, Bomb, Flame, Shield, Magnet, Zap, Wrench, Keyboard, Repeat2, Sword, Swords, Skull, Move, ChevronsRight, Hourglass, Gem, Heart as HeartIcon } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_REGION, REGIONS, regionOf } from "../regions";
import { BLADES, GUNS, HEROES, MAX_UP, SPECIALS, UPGRADES, bladeOf, gunOf, heroOf, specialOf, upCost, type Hero } from "../gear";
import { useStick, useStickHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { STICK_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { StickMusic } from "../music";
import { STICK_CSS } from "./styles";

type Sheet = "" | "armory" | "worlds" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function GemIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 7-8 13-8-13z" fill="#1AB8E0" /><path d="M12 2l8 7H4z" fill="#9AFCFF" /><path d="M12 9l-4 0 4 13z" fill="#5AF0FF" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF3A6A" : "rgba(255,255,255,.18)"} stroke={on ? "#FFB8CC" : "none"} strokeWidth="1.2" /></svg>;
}
/** a little stickman in the hero's colours */
function HeroIcon({ h, size = 44 }: { h: Hero; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <g stroke={h.body} strokeWidth="4" strokeLinecap="round" fill="none"><path d="M24 17v13M24 20l-8 6M24 20l9-3M24 30l-6 11M24 30l7 10" /></g>
      <circle cx="24" cy="11" r="6" fill={h.body} /><rect x="24" y="9.5" width="6" height="2.4" rx="1.2" fill={h.glow} />
      <path d="M33 17l9-12" stroke={h.glow} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rage: <Flame className="size-4" fill="#FF4A3A" stroke="none" />, shield: <Shield className="size-4" fill="#5AB8FF" stroke="#E8F6FF" strokeWidth={1.5} />,
  rapid: <Zap className="size-4" fill="#FFE04A" stroke="none" />, magnet: <Magnet className="size-4" stroke="#FF5A9A" strokeWidth={2.6} />, slowmo: <Hourglass className="size-4" stroke="#B06AFF" strokeWidth={2.6} />,
};
const POWER_COL: Record<PowerId, string> = { rage: "#FF4A3A", shield: "#5AB8FF", rapid: "#FFE04A", magnet: "#FF5A9A", slowmo: "#B06AFF" };
const PICK_NAME: Record<string, string> = { life: "Extra life!", medkit: "Healed!", bomb: "Bombs +2", rage: "Rage — double damage!", shield: "Shield up!", rapid: "Rapid fire!", magnet: "Gem magnet!", slowmo: "Time warp!" };

export default function StickApp({ slug }: { slug: string; title: string }) {
  const ready = useStickHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useStick();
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
  const toastIt = useCallback((text: string, color = "#EAF6FF") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1300); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Charging the blade"); void audio.preload(UI_SOUNDS); void audio.preload(STICK_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<StickMusic | null>(null);
  useEffect(() => { const m = new StickMusic(); music.current = m; m.armory(regionOf(stagePlan(useStick.getState().stage).region).band.style); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = regionOf(g.plan.region).band, boss = g.plan.zones[g.zoneI].kind === "boss";
    music.current?.play({ style: b.style, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 6 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 97 + g.zoneI * 19, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const p = stagePlan(e.n);
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        setTimeout(() => say(big, `${p.name} · ${whereOf(p)} · ${e.zones} zones`, "#5AF0FF", 3000), 150);
        break;
      }
      case "zone": tune(); setTimeout(() => say(`Zone ${e.no}: ${KIND_TITLE[e.kind]}`, e.hint, e.kind === "boss" ? "#FF4AD8" : "#9AFCFF", 2700), e.no === 1 ? 3300 : 250); break;
      case "zoneDone": toastIt(`Zone ${e.no} cleared! +${e.coins}`, "#9AFCFF"); break;
      case "stageDone": say("Stage cleared!", `${e.name} · +${e.coins} gems · the next stage starts by itself`, "#FFE04A", 3400); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("stick_clear", { stage: e.n }); break;
      case "fail": say(e.why, "", "#FF4A6A", 2600); break;
      case "down": setHurt((h) => h + 1); say("Knocked down!", `${e.lives} ${e.lives === 1 ? "life" : "lives"} left — back up!`, "#FF4A6A", 2000); break;
      case "boss": toastIt(`${e.name} is here!`, "#FF8AE8"); break;
      case "bossDown": say(`${e.name} is down!`, "", "#FFE04A", 2600); break;
      case "warn": if (!e.text) setHurt((h) => h + 1); else warnIt(e.text); break;
      case "pickup": if (e.what.startsWith("special:")) break; toastIt(PICK_NAME[e.what] ?? "", e.what === "life" ? "#FF8AA8" : POWER_COL[e.what as PowerId] ?? "#9AFCFF"); break;
      case "combo": toastIt(`${e.n} hit combo!`, "#FFE04A"); break;
      case "radio": toastIt(e.text); break;
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useStick.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, zone: s.zone, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, hero: s.hero, blade: s.blade, gun: s.gun, special: s.special, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useStick.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useStick.getState().setLives(n),
      onBombs: (n) => useStick.getState().setBombs(n),
      onCheckpoint: (stage, zone) => useStick.getState().checkpoint(stage, zone),
      onKills: (n) => useStick.getState().setKills(n),
    });
    g.kills = s.kills;
    gameRef.current = g;
    g.load(s.stage, s.zone, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useStick.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useStick.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useStick.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useStick.getState(); g.load(s.stage, s.zone, "attract"); music.current?.armory(regionOf(g.plan.region).band.style); } }, []);
  const refreshGear = useCallback(() => {
    const s = useStick.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ blade: s.blade, gun: s.gun, special: s.special, upgrades: { ...s.upgrades } });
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
  const swapSpecial = useCallback(() => {
    const s = useStick.getState(), l = s.specials, i = l.indexOf(s.special), next = l[(i + 1) % l.length];
    s.useSpecial(next); refreshGear(); sfx("equip"); toastIt(specialOf(next).name, specialOf(next).color);
  }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play" && hud.mode !== "zoneEnd";
  const hpK = hud ? hud.hp / hud.maxHp : 1;
  const sp = specialOf(save.special);

  return (
    <div className={`sn-root ${touchDevice ? "sn-touch" : ""}`} data-slug={slug}>
      <style>{STICK_CSS}</style>
      <div ref={host} className="sn-stage" />

      {screen === "home" && (
        <div className="sn-ui">
          <div className="sn-home">
            <div className="flex flex-col items-center">
              <div className="sn-logo" aria-label="Stickman Neonstrike"><span className="a">STICKMAN</span><span className="b">NEON<i>STRIKE</i></span><span className="slash" /></div>
              <p className="sn-tag">Slash · Shoot · Rule the neon streets</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} zone={save.zone} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="sn-pill sn-glass"><GemIcon />{save.coins.toLocaleString()}</span>
                <span className="sn-pill sn-glass"><Sword className="size-4" stroke="#5AF0FF" />{bladeOf(save.blade).name.split(" ").slice(-1)[0]}<Crosshair className="ml-1 size-4" stroke="#FFD04A" />{gunOf(save.gun).name.split(" ").slice(-1)[0]}</span>
                <span className="sn-pill sn-glass max-w-[40%] truncate"><HeroIcon h={heroOf(save.hero)} size={20} /><span className="truncate">{heroOf(save.hero).name}</span></span>
              </div>
              <button type="button" className="sn-btn sn-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sn-display">{save.zone > 0 ? "Resume the fight" : save.stage === 1 ? "Start the fight" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="sn-btn sn-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("armory"); }}><Swords className="size-5" /> Armory</button>
                <button type="button" className="sn-btn sn-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("worlds"); }}><MapIcon className="size-5" /> Worlds</button>
                <button type="button" className="sn-btn sn-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sn-hud ${cine ? "sn-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="sn-flash" />}
          <div className="sn-tl">
            <div className="sn-gauge sn-glass">
              <div className="sn-hp" style={{ ["--hc" as string]: hpK > 0.5 ? "#5AF0FF" : hpK > 0.25 ? "#FFD04A" : "#FF3A5A" }}><i style={{ width: `${hpK * 100}%` }} /><b>{Math.ceil(hud.hp)}</b></div>
              <div className="sn-row"><span className="flex gap-0.5">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={15} on={i < hud.lives} />)}</span></div>
            </div>
            {hud.powers.length > 0 && (
              <div className="sn-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="sn-power">
                    <svg className="ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="sn-tc sn-keep">
            <div className="sn-obj sn-glass">
              <p className="t">{stageLabel(hud.stage)} · Zone {hud.zone}/{hud.zones} · {hud.kind === "boss" ? hud.title : KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="sn-boss sn-glass"><Skull className="size-3.5" stroke="#FF4AD8" /><span style={{ color: "#FF9AE8" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
          </div>
          <div className="sn-tr">
            <span className="sn-pill sn-glass"><GemIcon />{hud.coins.toLocaleString()}</span>
            <span className="sn-gun sn-glass"><Crosshair className="size-3.5" stroke="#FFD04A" />{gunOf(hud.gun).name}</span>
          </div>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          <div className="sn-pad">
            {save.specials.length > 1 && <button type="button" aria-label="Swap special" className="sn-swap" onPointerDown={(e) => { e.stopPropagation(); swapSpecial(); }}><Repeat2 className="size-4" strokeWidth={2.6} /></button>}
            <ActBtn cls="sn-spec" label={sp.name.split(" ").slice(-1)[0].toUpperCase()} c1={sp.color} off={hud.bombs <= 0} cnt={hud.bombs} onPress={() => gameRef.current?.useSpecial()}><Bomb className="size-7" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sn-dash" label="DASH" c1="#B06AFF" cd={hud.dash} onPress={() => gameRef.current?.dash()}><ChevronsRight className="size-7" strokeWidth={2.6} /></ActBtn>
            <ActBtn cls="sn-jump" label="JUMP" c1="#2AE88A" onPress={() => gameRef.current?.jump()}><ArrowBigUp className="size-8" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sn-slash" label="SLASH" c1={bladeOf(save.blade).color} hold onPress={() => gameRef.current?.slash()}><Sword className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="sn-keys sn-glass">A / D move · W or Space jump · J or click slash · K special · L or Shift dash · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sn-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <p className="sn-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="sn-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="sn-toast sn-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="sn-warn" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="sn-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="sn-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="sn-display text-2xl">{sheet === "armory" ? "Armory" : sheet === "worlds" ? "The twelve worlds" : "How to play"}</p>
                <button type="button" aria-label="Close" className="sn-btn sn-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sn-scroll">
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

/** an action button for the thumb: presses on touch-down; SLASH keeps slashing while held */
function ActBtn({ cls, label, c1, off, cnt, cd, hold, onPress, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; cd?: number; hold?: boolean; onPress: () => void; children: React.ReactNode }) {
  const timer = useRef<number | null>(null);
  const [on, setOn] = useState(false);
  const up = () => { setOn(false); if (timer.current) { window.clearInterval(timer.current); timer.current = null; } };
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);
  return (
    <button type="button" aria-label={label} className={`sn-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); setOn(true); onPress(); if (hold) timer.current = window.setInterval(onPress, 140); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {children}
      {cd !== undefined && cd > 0 && <span className="cd" style={{ ["--p" as string]: `${cd * 360}deg` }} />}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}

/** the floating joystick: put a thumb anywhere on the left, slide to run, push up to jump */
function Joystick({ game, on }: { game: React.RefObject<Game | null>; on: boolean }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null); const jumped = useRef(false);
  const end = () => { id.current = null; setSt(null); game.current?.setAxis(0); };
  return (
    <div className="sn-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); jumped.current = false; }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, l = Math.min(48, Math.hypot(dx, dy)) / (Math.hypot(dx, dy) || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        game.current?.setAxis(Math.abs(dx) < 8 ? 0 : Math.max(-1, Math.min(1, dx / 40)));
        if (dy < -34 && !jumped.current) { jumped.current = true; game.current?.jump(); } else if (dy > -16) jumped.current = false;
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : on ? <span className="ghost"><Move className="size-5" /></span> : null}
    </div>
  );
}

function StageCard({ plan, zone }: { plan: StagePlan; zone: number }) {
  return (
    <div className="sn-card sn-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="sn-kicker truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.zones.length} zones</span>
      </div>
      <p className="sn-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Boss: {plan.boss.name}</p>
      <div className="sn-zs">{plan.zones.map((r, i) => <span key={i} className={`sn-z ${i < zone ? "done" : i === zone ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < zone ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {zone > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#5AF0FF" }}>Resume: zone {zone + 1} · {plan.zones[zone]?.title}</p>}
      <div className="sn-bar"><i style={{ width: `${(zone / plan.zones.length) * 100}%` }} /></div>
    </div>
  );
}

function Armory({ onChange }: { onChange: () => void }) {
  const s = useStick();
  const [tab, setTab] = useState<"heroes" | "blades" | "guns" | "specials" | "upgrades">("heroes");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`sn-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="sn-btn sn-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="sn-btn sn-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<GemIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="sn-tabs">{(["heroes", "blades", "guns", "specials", "upgrades"] as const).map((t) => <button type="button" key={t} className={`sn-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "heroes" && HEROES.map((h) => buyRow(h.id, h.name, h.tagline, h.price, s.heroes.includes(h.id), s.hero === h.id, <HeroIcon h={h} />, () => s.buyHero(h.id), () => s.useHero(h.id),
        <div className="sn-stat"><span>Health {Math.round(h.hp * 100)}</span><span>Power {Math.round(h.dmg * 100)}</span><span>Speed {Math.round(h.speed * 100)}</span></div>))}
      {tab === "blades" && BLADES.map((b) => buyRow(b.id, b.name, b.tagline, b.price, s.blades.includes(b.id), s.blade === b.id, <Sword className="size-8" stroke={b.color} />, () => s.buyBlade(b.id), () => s.useBlade(b.id),
        <div className="sn-stat"><span>Damage {b.damage}</span><span>Reach {b.reach} m</span><span>Speed {Math.round(b.speed * 100)}</span>{b.wide ? <span>All around</span> : null}</div>))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.tagline, g.price, s.guns.includes(g.id), s.gun === g.id, <Crosshair className="size-8" stroke={`#${g.color.toString(16).padStart(6, "0")}`} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="sn-stat"><span>Damage {g.damage}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.kind === "beam" ? "Continuous" : `${g.rate}/s`}</span><span>Range {g.range} m</span></div>))}
      {tab === "specials" && SPECIALS.map((p) => buyRow(p.id, p.name, p.tagline, p.price, s.specials.includes(p.id), s.special === p.id, <Bomb className="size-8" stroke={p.color} />, () => s.buySpecial(p.id), () => s.useSpecial(p.id),
        p.damage ? <div className="sn-stat"><span>Damage {p.damage}</span><span>Blast {p.radius} m</span></div> : <div className="sn-stat"><span>15 seconds</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="sn-item">
              <div className="grid size-12 shrink-0 place-items-center">{u.id === "health" ? <HeartIcon className="size-8" stroke="#FF3A6A" /> : u.id === "blade" ? <Sword className="size-8" stroke="#5AF0FF" /> : u.id === "gun" ? <Crosshair className="size-8" stroke="#FFD04A" /> : u.id === "rate" ? <Zap className="size-8" stroke="#FFE04A" /> : u.id === "armor" ? <Shield className="size-8" stroke="#5AB8FF" /> : u.id === "magnet" ? <Magnet className="size-8" stroke="#FF5A9A" /> : <Bomb className="size-8" stroke="#9AFF5A" />}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.hint}</p><div className="sn-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="sn-btn sn-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><GemIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="sn-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#9AFF5A" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill the bomb belt</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="sn-btn sn-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><GemIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-85">You have <GemIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES}</p>
    </div>
  );
}

function WorldThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = REGIONS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, r.sky[0]); g.addColorStop(0.5, r.sky[1]); g.addColorStop(0.75, r.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // a skyline of blocks with lit windows, then the street with its neon edge, and a stickman
    for (let i = 0; i < 9; i++) { const bw = 12 + ((i * 37 + index * 11) % 14), bh = 20 + ((i * 53 + index * 7) % 46), x = i * 19 - 4; c.fillStyle = r.city[0]; c.fillRect(x, H * 0.72 - bh, bw, bh); c.fillStyle = r.city[2]; for (let y = H * 0.72 - bh + 4; y < H * 0.7; y += 7) for (let wx = x + 3; wx < x + bw - 3; wx += 5) if ((wx * 7 + y * 3 + i) % 5 < 2) c.fillRect(wx, y, 2, 3); }
    c.fillStyle = r.ground; c.fillRect(0, H * 0.72, W, H * 0.28);
    c.fillStyle = r.edge; c.fillRect(0, H * 0.72, W, 2);
    c.strokeStyle = "#F4FBFF"; c.lineWidth = 2.4; c.lineCap = "round"; const sx = W * 0.4, sy = H * 0.72;
    c.beginPath(); c.moveTo(sx, sy - 12); c.lineTo(sx - 4, sy); c.moveTo(sx, sy - 12); c.lineTo(sx + 4, sy); c.moveTo(sx, sy - 12); c.lineTo(sx, sy - 22); c.moveTo(sx, sy - 19); c.lineTo(sx + 7, sy - 23); c.stroke();
    c.beginPath(); c.arc(sx, sy - 25, 3.4, 0, Math.PI * 2); c.fillStyle = "#F4FBFF"; c.fill();
    c.strokeStyle = r.edge; c.lineWidth = 2; c.beginPath(); c.moveTo(sx + 7, sy - 23); c.lineTo(sx + 14, sy - 33); c.stroke();
  }, [index]);
  return <canvas ref={ref} />;
}
function Worlds({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_REGION);
  return (
    <div>
      <div className="sn-worlds">
        {REGIONS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_REGION, stage - 1 - i * STAGES_PER_REGION)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`sn-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <WorldThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_REGION} · {t.blurb}</p></div>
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
        [<Move key="i" className="size-5" stroke="#9AFCFF" />, "Phone: put a thumb on the left side and slide to run, push up to jump (or tap JUMP — twice for a double jump). Computer: A / D to run, W or Space to jump."],
        [<Sword key="i" className="size-5" stroke="#5AF0FF" />, "Tap or hold SLASH (J or a click) for three-hit combos — the third hit launches them. A slash also knocks bullets straight back."],
        [<Crosshair key="i" className="size-5" stroke="#FFD04A" />, "Your gun fires by itself at the nearest enemy. DASH (L or Shift) zips through attacks and cuts whoever is in the way."],
        [<Bomb key="i" className="size-5" stroke="#9AFF5A" />, "SPECIAL (K) throws your bomb: grenades, cluster bombs, an EMP, an orbital lance, a black hole or shadow clones. Swap between the ones you own."],
        [<Skull key="i" className="size-5" stroke="#FF8AE8" />, "Red marks on the ground mean an attack is coming — move or jump. Shields block from the front, snipers lock a red laser, bosses stagger every quarter."],
        [<Gem key="i" className="size-5" stroke="#5AF0FF" />, "Gems buy heroes, blades, guns, specials and upgrades in the Armory. Every stage is a run of zones and a boss; you're saved at the start of every zone and the next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 bg-white/[.05] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sn-btn sn-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sn-btn sn-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Fight</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`sn-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="sn-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Run and jump", phone: <><div className="sn-demo"><Pad c="#1AB8E0" label="LEFT THUMB"><Move className="size-7" /></Pad><Pad c="#2AE88A" label="JUMP"><ArrowBigUp className="size-7" /></Pad></div><p>Put a thumb anywhere on the left and slide it to run. Push it up — or tap JUMP — to jump. Jump again in the air for a double jump.</p></>, web: <><div className="sn-demo"><Key k="A" /><Key k="D" /><Key k="W" /><Key k="Space" wide /></div><p>A and D (or the arrows) run, W or Space jumps — press it again in the air for a double jump.</p></> },
  { title: "Slash combos", phone: <><div className="sn-demo"><Pad c="#5AF0FF" label="SLASH"><Sword className="size-7" /></Pad></div><p>Tap SLASH again and again (or hold it) for a three-hit combo; the third hit launches them into the air. Slashing a bullet sends it straight back.</p></>, web: <><div className="sn-demo"><Key k="J" /><Key k="Click" wide /></div><p>J or a mouse click slashes. Keep pressing for a three-hit combo; a slash also knocks bullets back.</p></> },
  { title: "Gun, dash, bombs", phone: <><div className="sn-demo"><Pad c="#B06AFF" label="DASH"><ChevronsRight className="size-7" /></Pad><Pad c="#FFB03A" label="SPECIAL"><Bomb className="size-7" /></Pad></div><p>Your gun fires on its own. DASH zips you through attacks; SPECIAL throws your bomb at the crowd.</p></>, web: <><div className="sn-demo"><Key k="L" /><Key k="Shift" wide /><Key k="K" /></div><p>Your gun fires on its own. L or Shift dashes through attacks; K throws your special bomb.</p></> },
  { title: "Bosses", phone: <><p>Every stage ends with a boss. Red marks on the ground show where it will strike — get out or jump. It staggers every quarter of its health: hit hard then!</p></>, web: <><p>Every stage ends with a boss. Red marks show where it will strike — get out or jump. It staggers every quarter of its health: hit hard then! Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sn-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sn-tutcard sn-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sn-kicker">Training · {i + 1} / {STEPS.length}</span>
          <div className="sn-tabs m-0"><button type="button" className={`sn-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sn-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sn-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sn-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sn-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sn-btn sn-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sn-btn sn-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sn-btn sn-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Fight!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
