"use client";
// Horde Breakers: the screens around the road war — the home over the marching squad (the stage card: its name,
// region, sectors and boss, where you left off), the HUD (health and hearts, the squad's head-count, power-up rings,
// the sector card and its progress, the boss bar, coins, gun and fire power; the gate signs and pop-ups are drawn by
// the game), the thumb controls (drag anywhere to move; the big SPECIAL button with its count, and a small button to
// swap the special), the banners that say "Stage … started!" and every sector with no pages in between, the Armory
// (leaders, guns, specials, upgrades, restock), the map of regions, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Crosshair, Bomb, Flame, Shield, Magnet, Zap, Users, Wrench, Keyboard, Repeat2, Swords, Skull, MoveHorizontal, Heart as HeartIcon, Coins as CoinsIcon } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_REGION, REGIONS, regionOf } from "../regions";
import { GUNS, HEROES, MAX_UP, SPECIALS, UPGRADES, gunOf, heroOf, specialOf, upCost, type Hero } from "../gear";
import { useHorde, useHordeHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { HORDE_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { HordeMusic } from "../music";
import { HORDE_CSS } from "./styles";

type Sheet = "" | "armory" | "regions" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#C8860A" /><circle cx="12" cy="12" r="9" fill="#FFCB30" /><path d="M12 6.5l1.7 3.6 3.9.4-2.9 2.6.8 3.9-3.5-2-3.5 2 .8-3.9-2.9-2.6 3.9-.4z" fill="#FFF2A8" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A5A" : "rgba(255,255,255,.18)"} stroke={on ? "#FFC0C8" : "none"} strokeWidth="1.2" /></svg>;
}
/** a soldier's head in the leader's helmet */
function HeroIcon({ h, size = 44 }: { h: Hero; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="10" y="30" width="28" height="16" rx="5" fill={h.uniform} /><rect x="10" y="32" width="28" height="6" fill={h.trim} />
      <rect x="15" y="14" width="18" height="18" rx="4" fill={h.skin} /><rect x="18" y="21" width="4" height="3" fill="#1A1A1A" /><rect x="26" y="21" width="4" height="3" fill="#1A1A1A" />
      <path d="M11 17c0-8 26-8 26 0l1 3H10z" fill={h.helmet} stroke="#12160E" strokeWidth="1.2" /><rect x="15" y="16" width="18" height="3" rx="1.5" fill="#2A2C32" /><rect x="17" y="16.5" width="5" height="2" rx="1" fill="#9AE0FF" /><rect x="26" y="16.5" width="5" height="2" rx="1" fill="#9AE0FF" />
    </svg>
  );
}
function SoldierMini({ size = 14 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="4" fill="#9AF4E8" /><path d="M5 22v-7a7 7 0 0 1 14 0v7z" fill="#9AF4E8" /></svg>; }
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rapid: <Zap className="size-4" fill="#FFE04A" stroke="none" />, double: <Flame className="size-4" fill="#FF6A2A" stroke="none" />, shield: <Shield className="size-4" fill="#5AB8FF" stroke="#E8F6FF" strokeWidth={1.5} />,
  magnet: <Magnet className="size-4" stroke="#FF5A8A" strokeWidth={2.6} />, weapon: <Crosshair className="size-4" stroke="#8AF04A" strokeWidth={2.6} />,
};
const POWER_COL: Record<PowerId, string> = { rapid: "#FFE04A", double: "#FF6A2A", shield: "#5AB8FF", magnet: "#FF5A8A", weapon: "#8AF04A" };
const PICK_NAME: Record<string, string> = { life: "Extra life!", medkit: "Patched up!", bomb: "Bombs +2", rapid: "Rapid fire!", double: "Double damage!", shield: "Shield up!", magnet: "Coin magnet!", recruit: "Survivors joined the squad!" };

export default function HordeApp({ slug }: { slug: string; title: string }) {
  const ready = useHordeHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useHorde();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [touchHint, setTouchHint] = useState(true);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => {
    if (screen !== "play") return;
    const t = window.setTimeout(() => { setKeysHint(false); setTouchHint(false); }, 12000);
    return () => window.clearTimeout(t);
  }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, []);
  const toastIt = useCallback((text: string, color = "#EEF2E4") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1200); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Loading the squad"); void audio.preload(UI_SOUNDS); void audio.preload(HORDE_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<HordeMusic | null>(null);
  useEffect(() => { const m = new HordeMusic(); music.current = m; m.armory(regionOf(stagePlan(useHorde.getState().stage).region).band.style); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = regionOf(g.plan.region).band, boss = g.plan.sectors[g.sectorI].kind === "boss";
    music.current?.play({ style: b.style, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 6 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 89 + g.sectorI * 17, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const p = stagePlan(e.n);
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        setTimeout(() => say(big, `${p.name} · ${whereOf(p)} · ${e.sectors} sectors`, "#F2C230", 3000), 150);
        break;
      }
      case "sector": tune(); setTimeout(() => say(`Sector ${e.no}: ${KIND_TITLE[e.kind]}`, e.hint, e.kind === "boss" ? "#FF7A6A" : "#9AF05A", 2700), e.no === 1 ? 3300 : 250); break;
      case "sectorDone": toastIt(`Sector ${e.no} cleared! +${e.coins}`, "#9AF05A"); break;
      case "stageDone": say("Stage cleared!", `${e.name} · +${e.coins} coins · the next stage starts by itself`, "#F2C230", 3400); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("horde_clear", { stage: e.n }); break;
      case "fail": say(e.why, "The sector starts over", "#FF6A6A", 2600); break;
      case "down": setHurt((h) => h + 1); say(e.lives > 0 ? "Overrun!" : "Overrun — no lives left", e.lives > 0 ? `${e.lives} ${e.lives === 1 ? "life" : "lives"} left` : "", "#FF6A6A", 2000); break;
      case "boss": toastIt(`${e.name} is coming!`, "#FF8A7A"); break;
      case "bossDown": say(`${e.name} is down!`, "", "#F2C230", 2600); break;
      case "warn": if (!e.text) setHurt((h) => h + 1); else warnIt(e.text); break;
      case "pickup": if (e.what === "coin") break; if (e.what.startsWith("gun:")) toastIt(`${e.what.slice(4)}!`, "#9AF05A"); else if (e.what.startsWith("special:")) toastIt(e.what.slice(8), "#F2C230"); else toastIt(PICK_NAME[e.what] ?? "", e.what === "life" ? "#FF8AA0" : POWER_COL[e.what as PowerId] ?? "#9AF4E8"); break;
      case "combo": toastIt(`${e.n} combo!`, "#9AF05A"); break;
      case "gate": toastIt(e.text, e.good ? "#9AFFC0" : "#FF8A8A"); break;
      case "radio": toastIt(e.text); break;
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useHorde.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, sector: s.sector, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, hero: s.hero, gun: s.gun, special: s.special, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useHorde.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useHorde.getState().setLives(n),
      onBombs: (n) => useHorde.getState().setBombs(n),
      onCheckpoint: (stage, sector) => useHorde.getState().checkpoint(stage, sector),
      onKills: (n) => useHorde.getState().setKills(n),
    });
    g.kills = s.kills;
    gameRef.current = g;
    g.load(s.stage, s.sector, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useHorde.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useHorde.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useHorde.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useHorde.getState(); g.load(s.stage, s.sector, "attract"); music.current?.armory(regionOf(g.plan.region).band.style); } }, []);
  const refreshGear = useCallback(() => {
    const s = useHorde.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, special: s.special, upgrades: { ...s.upgrades } });
    g.bombs = s.bombs;
    if (g.opts.hero !== s.hero) g.setHero(s.hero);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this sector", onSelect: () => gameRef.current?.restartSector() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Armory", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);
  const swapSpecial = useCallback(() => {
    const s = useHorde.getState(), l = s.specials, i = l.indexOf(s.special), next = l[(i + 1) % l.length];
    s.useSpecial(next); refreshGear(); sfx("equip"); toastIt(specialOf(next).name, specialOf(next).color);
  }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const hpK = hud ? hud.hp / hud.maxHp : 1;
  const sp = specialOf(save.special);

  return (
    <div className={`hb-root ${touchDevice ? "hb-touch" : ""}`} data-slug={slug}>
      <style>{HORDE_CSS}</style>
      <div ref={host} className="hb-stage" />

      {screen === "home" && (
        <div className="hb-ui">
          <div className="hb-home">
            <div className="flex flex-col items-center">
              <div className="hb-logo" aria-label="Horde Breakers"><span className="a">HORDE <em>BREAKERS</em></span><span className="b"><span>ZOMBIE ROAD WAR</span></span></div>
              <p className="hb-tag">Hold the road · Grow the squad · Break the horde</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} sector={save.sector} />
              <div className="flex w-[min(450px,100%)] items-center justify-between gap-2 px-1">
                <span className="hb-pill hb-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="hb-pill hb-glass"><Bomb className="size-4" stroke="#9AF05A" />{save.bombs}<Crosshair className="ml-1 size-4" stroke="#F2C230" />{gunOf(save.gun).name.split(" ").slice(-1)[0]}</span>
                <span className="hb-pill hb-glass max-w-[44%] truncate"><HeroIcon h={heroOf(save.hero)} size={20} /><span className="truncate">{heroOf(save.hero).name}</span></span>
              </div>
              <button type="button" className="hb-btn hb-cta w-[min(450px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="hb-display">{save.sector > 0 ? "Resume the fight" : save.stage === 1 ? "Hit the road" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(450px,100%)] grid-cols-3 gap-2">
                <button type="button" className="hb-btn hb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("armory"); }}><Swords className="size-5" /> Armory</button>
                <button type="button" className="hb-btn hb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("regions"); }}><MapIcon className="size-5" /> Regions</button>
                <button type="button" className="hb-btn hb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`hb-hud ${cine ? "hb-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="hb-flash" />}
          <div className="hb-tl">
            <div className="hb-gauge hb-glass">
              <div className="hb-hp" style={{ ["--hc" as string]: hpK > 0.5 ? "#7AE04A" : hpK > 0.25 ? "#F2C230" : "#FF4A3A" }}><i style={{ width: `${hpK * 100}%` }} /><b>{Math.ceil(hud.hp)}</b></div>
              <div className="hb-row"><span className="flex gap-0.5">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={15} on={i < hud.lives} />)}</span><span className="hb-squad"><SoldierMini />×{hud.squad}</span></div>
            </div>
            {hud.powers.length > 0 && (
              <div className="hb-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="hb-power">
                    <svg className="hb-ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="hb-tc hb-keep">
            <div className="hb-obj hb-glass">
              <p className="t">{stageLabel(hud.stage)} · Sector {hud.sector}/{hud.sectors} · {hud.kind === "boss" ? hud.title : KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="hb-side hb-glass"><Skull className="size-3.5" stroke="#FF7A6A" /><span style={{ color: "#FF8A7A" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
          </div>
          <div className="hb-tr">
            <span className="hb-pill hb-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="hb-gun hb-glass" style={{ color: hud.tempGun ? "#9AF05A" : "#EEF2E4" }}><Crosshair className="size-3.5" />{gunOf(hud.tempGun ?? hud.gun).name}</span>
          </div>
          {hud.combo >= 10 && <div className="hb-combo">×{hud.combo}</div>}
          <div className="hb-acts">
            {save.specials.length > 1 && <button type="button" aria-label="Swap special" className="hb-swap" onPointerDown={(e) => { e.stopPropagation(); swapSpecial(); }}><Repeat2 className="size-5" strokeWidth={2.6} /></button>}
            <button type="button" aria-label={sp.name} className={`hb-special ${hud.bombs > 0 ? "" : "off"}`} style={{ ["--b1" as string]: sp.color, ["--b2" as string]: "#2A3020" }} onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.useSpecial(); }}>
              <Bomb className="size-9" strokeWidth={2.4} /><b className="cnt">{hud.bombs}</b><small>{sp.name.toUpperCase()}</small>
            </button>
          </div>
          {touchDevice && playing && touchHint && <div className="hb-drag"><MoveHorizontal className="size-4" /> Drag anywhere to move</div>}
          {!touchDevice && playing && keysHint && <div className="hb-keys hb-glass">Mouse or A / D: move · Guns fire by themselves · Space / Q: special · Esc: pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="hb-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <p className="hb-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="hb-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="hb-toast hb-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="hb-warn" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="hb-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="hb-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="hb-display text-2xl">{sheet === "armory" ? "Armory" : sheet === "regions" ? "The twelve regions" : "How to play"}</p>
                <button type="button" aria-label="Close" className="hb-btn hb-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="hb-scroll">
                {sheet === "armory" && <Armory onChange={refreshGear} />}
                {sheet === "regions" && <Regions stage={save.stage} />}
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

function StageCard({ plan, sector }: { plan: StagePlan; sector: number }) {
  return (
    <div className="hb-card hb-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="hb-kicker truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.sectors.length} sectors</span>
      </div>
      <p className="hb-display mt-2 truncate text-[23px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Boss: {plan.boss.name}</p>
      <div className="hb-secs">{plan.sectors.map((r, i) => <span key={i} className={`hb-sc ${i < sector ? "done" : i === sector ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < sector ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {sector > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#F2C230" }}>Resume: sector {sector + 1} · {plan.sectors[sector]?.title}</p>}
      <div className="hb-bar"><i style={{ width: `${(sector / plan.sectors.length) * 100}%` }} /></div>
    </div>
  );
}

function Armory({ onChange }: { onChange: () => void }) {
  const s = useHorde();
  const [tab, setTab] = useState<"leaders" | "guns" | "specials" | "upgrades">("leaders");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`hb-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="hb-btn hb-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="hb-btn hb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="hb-tabs">{(["leaders", "guns", "specials", "upgrades"] as const).map((t) => <button type="button" key={t} className={`hb-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "leaders" && HEROES.map((h) => buyRow(h.id, h.name, h.tagline, h.price, s.heroes.includes(h.id), s.hero === h.id, <HeroIcon h={h} />, () => s.buyHero(h.id), () => s.useHero(h.id),
        <div className="hb-stat"><span>Health {Math.round(h.hp * 100)}</span><span>Damage {Math.round(h.dmg * 100)}</span><span>Fire rate {Math.round(h.rate * 100)}</span></div>))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.tagline, g.price, s.guns.includes(g.id), s.gun === g.id, <Crosshair className="size-8" stroke={`#${g.color.toString(16).padStart(6, "0")}`} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="hb-stat"><span>Damage {g.damage}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.kind === "beam" || g.kind === "flame" ? "Continuous" : `${g.rate}/s`}</span><span>Range {g.range} m</span></div>))}
      {tab === "specials" && SPECIALS.map((p) => buyRow(p.id, p.name, p.tagline, p.price, s.specials.includes(p.id), s.special === p.id, <Bomb className="size-8" stroke={p.color} />, () => s.buySpecial(p.id), () => s.useSpecial(p.id),
        <div className="hb-stat"><span>Damage {p.damage}</span><span>Blast {p.radius} m</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="hb-item">
              <div className="grid size-12 shrink-0 place-items-center">{u.id === "squad" ? <Users className="size-8" stroke="#5AE8D8" /> : u.id === "armor" ? <Shield className="size-8" stroke="#5AB8FF" /> : u.id === "firepower" ? <Flame className="size-8" stroke="#FF8A4A" /> : u.id === "rate" ? <Zap className="size-8" stroke="#FFE04A" /> : u.id === "bombs" ? <Bomb className="size-8" stroke="#9AF05A" /> : u.id === "magnet" ? <Magnet className="size-8" stroke="#FF5A8A" /> : <HeartIcon className="size-8" stroke="#FF6A7A" />}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.hint}</p><div className="hb-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="hb-btn hb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="hb-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#9AF05A" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill the bomb belt</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="hb-btn hb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES}</p>
    </div>
  );
}

function RegionThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = REGIONS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, r.noon.top); g.addColorStop(0.55, r.noon.mid); g.addColorStop(1, r.noon.low); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the road running into the distance, the ground either side, a few silhouettes
    c.fillStyle = r.colors[3]; c.fillRect(0, H * 0.55, W, H * 0.45);
    c.fillStyle = r.colors[5]; c.beginPath(); c.moveTo(0, H * 0.58); for (let x = 0; x <= W; x += 16) c.lineTo(x, H * 0.5 - ((x * 37 + index * 11) % 13)); c.lineTo(W, H * 0.6); c.fill();
    c.fillStyle = r.colors[0]; c.beginPath(); c.moveTo(W * 0.46, H * 0.55); c.lineTo(W * 0.54, H * 0.55); c.lineTo(W * 0.9, H); c.lineTo(W * 0.1, H); c.fill();
    c.strokeStyle = r.colors[1]; c.lineWidth = 2; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(W * 0.5, H * 0.56); c.lineTo(W * 0.5, H); c.stroke(); c.setLineDash([]);
    c.fillStyle = "#8AA878"; for (let i = 0; i < 5; i++) { const x = W * (0.42 + i * 0.04), y = H * (0.6 + (i % 2) * 0.03); c.fillRect(x, y, 3, 7); c.fillRect(x - 0.5, y - 3, 4, 3); }
  }, [index]);
  return <canvas ref={ref} />;
}
function Regions({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_REGION);
  return (
    <div>
      <div className="hb-regions">
        {REGIONS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_REGION, stage - 1 - i * STAGES_PER_REGION)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`hb-region ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <RegionThumb index={i} />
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
        [<MoveHorizontal key="i" className="size-5" stroke="#9AF4E8" />, "Phone: put a finger anywhere and slide left or right to move the squad. Computer: move the mouse (or A / D). Every soldier fires up the road by themselves."],
        [<Users key="i" className="size-5" stroke="#5AE8D8" />, "Gates across the road add soldiers or power — steer through the one you want. Shoot cages to free survivors who join your squad."],
        [<Bomb key="i" className="size-5" stroke="#9AF05A" />, "Tap SPECIAL (Space on a computer) for a grenade, airstrike, napalm, cryo bomb, mortar barrage or mini nuke. Swap between the ones you own."],
        [<Skull key="i" className="size-5" stroke="#FF8A7A" />, "Brutes are tough, bloaters explode, riot zombies have shields, spitters throw acid (step out of the red marks), crows dive from the sky."],
        [<CoinsIcon key="i" className="size-5" stroke="#FFC930" />, "Shoot crates and barrels for coins, guns, medkits, bombs, lives and power-ups. Spend coins in the Armory on leaders, guns, specials and upgrades."],
        [<Check key="i" className="size-5" stroke="#9AF05A" />, "Every stage is many sectors and a boss — shoot its glowing weak spots. You're saved at the start of every sector; the next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="hb-btn hb-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="hb-btn hb-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Hit the road</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`hb-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="hb-pad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Move", phone: <><div className="hb-demo"><Pad c="#3A8A7A" label="DRAG"><MoveHorizontal className="size-7" /></Pad></div><p>Put a finger anywhere on the screen and slide it left or right — the squad follows. Your soldiers shoot up the road on their own.</p></>, web: <><div className="hb-demo"><Key k="Mouse" wide /><Key k="A" /><Key k="D" /></div><p>Move the mouse left and right (or use A / D, the arrows). Your soldiers shoot on their own.</p></> },
  { title: "Grow the squad", phone: <><div className="hb-demo"><Pad c="#2AA88A" label="GATES"><Users className="size-7" /></Pad></div><p>Steer through the gate you want: more soldiers, faster fire, harder hits, a new gun. Shoot cages to free survivors.</p></>, web: <><div className="hb-demo"><Pad c="#2AA88A" label="GATES"><Users className="size-7" /></Pad></div><p>Steer through the gate you want: more soldiers, faster fire, harder hits, a new gun. Shoot cages to free survivors.</p></> },
  { title: "Special bombs", phone: <><div className="hb-demo"><Pad c="#6A8A2A" label="SPECIAL"><Bomb className="size-7" /></Pad></div><p>Tap SPECIAL to throw it at the thickest crowd. The little arrows button swaps between the specials you own.</p></>, web: <><div className="hb-demo"><Key k="Space" wide /><Key k="Q" /></div><p>Space or Q uses your special bomb on the thickest crowd.</p></> },
  { title: "Bosses", phone: <><p>Every stage ends with a giant. Shoot its glowing green weak spots, and move out of the red marks before it slams or throws.</p></>, web: <><p>Every stage ends with a giant. Shoot its glowing green weak spots, and move out of the red marks before it slams or throws. Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="hb-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="hb-tutcard hb-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="hb-kicker">Boot camp · {i + 1} / {STEPS.length}</span>
          <div className="hb-tabs m-0"><button type="button" className={`hb-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`hb-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="hb-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="hb-tutbody">{phone ? st.phone : st.web}</div>
        <div className="hb-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="hb-btn hb-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="hb-btn hb-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="hb-btn hb-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Hit the road!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
