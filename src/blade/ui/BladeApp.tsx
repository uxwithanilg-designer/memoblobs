"use client";
// Stormblade Royale: the screens around the battle — the home over the battlefield (the stage card: its name, realm,
// rounds and boss, where you left off), the HUD (level, health and experience, lives, power-up rings, the round card and
// its progress, the boss bar, gold, the weapon, the kill feed; names, health bars, damage numbers and the minimap are
// drawn by the game), the thumb controls (a floating joystick on the left; ATTACK — hold to charge, let go to
// dash-strike — SPECIAL with its cooldown ring, BOMB, swap-weapon and an AUTO switch on the right), the banners that say
// "Stage … started!" and every round with no pages in between, the Armory (champions, weapons, bombs, upgrades,
// restock), the map of realms, help and the controls tutorial.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Swords, Bomb, Shield, Magnet, Zap, Wrench, Keyboard, Repeat2, Skull, Move, Flame, Heart as HeartIcon, Coins, Sparkles, Crown, Maximize2, Droplet, Target } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, POWER_COLOR, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_REALM, REALMS, realmOf } from "../realms";
import { BOMBS, CHAMPS, MAX_UP, UPGRADES, WEAPONS, upCost, champOf, weaponOf, bombOf, type Champ, type UpgradeId } from "../gear";
import { useBlade, useBladeHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { BLADE_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { BladeMusic } from "../music";
import { BLADE_CSS } from "./styles";

type Sheet = "" | "armory" | "realms" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

function GoldIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#C8902A" /><circle cx="12" cy="12" r="7.5" fill="#F2C870" /><path d="M12 7l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 15.2 8.8 16.9l.6-3.6-2.6-2.5 3.6-.5z" fill="#FFF0C8" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#E83A4A" : "rgba(255,255,255,.18)"} stroke={on ? "#FFC0C8" : "none"} strokeWidth="1.2" /></svg>;
}
/** a little champion crest in the champion's colours */
function ChampIcon({ c, size = 44 }: { c: Champ; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 3l17 6v13c0 11-7.5 19-17 23C14.5 41 7 33 7 22V9z" fill={c.a} stroke={c.b} strokeWidth="2.4" />
      <circle cx="24" cy="19" r="7" fill={c.b} opacity=".9" /><rect x="17" y="27" width="14" height="11" rx="3" fill={c.b} opacity=".75" />
      <path d="M34 8l6 30" stroke={c.glow} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rage: <Flame className="size-4" fill="#FF3A3A" stroke="none" />, haste: <Zap className="size-4" fill="#5AFF8A" stroke="none" />, shield: <Shield className="size-4" fill="#5AD8FF" stroke="#E8F8FF" strokeWidth={1.5} />,
  vamp: <Droplet className="size-4" fill="#C83A5A" stroke="none" />, magnet: <Magnet className="size-4" stroke="#B06AFF" strokeWidth={2.6} />, giant: <Maximize2 className="size-4" stroke="#FF9A2A" strokeWidth={2.6} />,
};

export default function BladeApp({ slug }: { slug: string; title: string }) {
  const ready = useBladeHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useBlade();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [feed, setFeed] = useState<{ id: number; text: string; me: boolean }[]>([]);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => { if (screen !== "play") return; const t = window.setTimeout(() => setKeysHint(false), 14000); return () => window.clearTimeout(t); }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, []);
  const toastIt = useCallback((text: string, color = "#F6EEE2") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1400); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Sharpening the blades"); void audio.preload(UI_SOUNDS); void audio.preload(BLADE_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<BladeMusic | null>(null);
  useEffect(() => { const m = new BladeMusic(); music.current = m; m.armory(realmOf(useBlade.getState().stage).band.style); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = g.realm.band, boss = g.plan.rounds[g.roundI].kind === "boss", royale = g.plan.rounds[g.roundI].kind === "royale";
    music.current?.play({ style: b.style, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 8 : royale ? 4 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 173 + g.roundI * 29, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        setTimeout(() => say(big, `${e.name} · ${e.where} · ${e.rounds} rounds`, "#F2C870", 3200), 150);
        break;
      }
      case "round": tune(); setTimeout(() => say(`Round ${e.no}: ${KIND_TITLE[e.kind]}`, e.hint, e.kind === "boss" ? "#FF5A4A" : e.kind === "royale" ? "#D08AFF" : "#9AE8FF", 2700), e.no === 1 ? 3600 : 250); break;
      case "roundDone": if (e.crown) say("Champion of the ring!", `+${e.coins} gold · follow the road to the next ring`, "#F2C870", 3000); else toastIt(`Round ${e.no} won! +${e.coins}`, "#FFE8B0"); break;
      case "stageDone": say("Stage won!", `${e.name} · +${e.coins} gold · the next stage starts by itself`, "#F2C870", 3400); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("blade_clear", { stage: e.n }); break;
      case "fail": say(e.why, "", "#FF5A4A", 2600); break;
      case "down": setHurt((h) => h + 1); say("Knocked out!", `${e.lives} ${e.lives === 1 ? "life" : "lives"} left — back in!`, "#FF5A4A", 2000); break;
      case "boss": toastIt(`${e.name} is here!`, "#FF9A8A"); break;
      case "bossDown": say(`${e.name} is down!`, "", "#F2C870", 2600); break;
      case "warn": warnIt(e.text); break;
      case "pickup": toastIt(e.what, "#FFE8B0"); break;
      case "level": toastIt(`Level ${e.n}! Stronger and healed`, "#7AFFB0"); break;
      case "kill": { const id = Math.random(); const me = e.text.startsWith("You "); setFeed((f) => [...f.slice(-3), { id, text: e.text, me }]); setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 4200); break; }
      case "radio": toastIt(e.text); break;
    }
  }, [say, toastIt, warnIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useBlade.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, round: s.round, level: s.level, lives: s.lives || START_LIVES, coins: s.coins, bombs: s.bombs, autoAttack: s.autoAttack || (touchDevice && !s.tutorial),
      champ: s.champ, weapon: s.weapon, weapons: [...s.weapons], bomb: s.bomb, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useBlade.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useBlade.getState().setLives(n),
      onBombs: (n) => useBlade.getState().setBombs(n),
      onCheckpoint: (stage, round, level) => useBlade.getState().checkpoint(stage, round, level),
      onKills: (n) => useBlade.getState().setKills(n),
      onWeapon: (w) => useBlade.getState().useWeapon(w),
      onCrown: () => useBlade.getState().addCrown(),
    });
    g.kills = s.kills;
    gameRef.current = g;
    g.load(s.stage, s.round, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useBlade.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready, touchDevice]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useBlade.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useBlade.getState().sawTutorial(); if (first && touchDevice) useBlade.getState().setAutoAttack(true); setTut(""); if (first) go(); }, [tut, go, touchDevice]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useBlade.getState(); g.load(s.stage, s.round, "attract"); music.current?.armory(g.realm.band.style); } }, []);
  const refreshGear = useCallback(() => {
    const s = useBlade.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ weapon: s.weapon, weapons: [...s.weapons], bomb: s.bomb, upgrades: { ...s.upgrades }, autoAttack: s.autoAttack });
    g.bombs = s.bombs;
    if (g.opts.champ !== s.champ) g.setChamp(s.champ);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this round", onSelect: () => gameRef.current?.restartRound() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Armory", onSelect: () => { home(); setSheet("armory"); } },
    ] : []);
  }, [screen, setMenu, home]);
  const toggleAuto = useCallback(() => { const s = useBlade.getState(); s.setAutoAttack(!s.autoAttack); refreshGear(); sfx("tap"); toastIt(!s.autoAttack ? "Auto-attack on" : "Auto-attack off", "#FFE8B0"); }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && (hud?.mode === "play" || hud?.mode === "travel");
  const cine = screen === "play" && hud && hud.mode !== "play" && hud.mode !== "travel";
  const hpK = hud ? hud.hp / hud.maxHp : 1;
  const champ = champOf(save.champ), bm = bombOf(save.bomb);

  return (
    <div className={`sb-root ${touchDevice ? "sb-touch" : ""}`} data-slug={slug}>
      <style>{BLADE_CSS}</style>
      <div ref={host} className="sb-stage" />

      {screen === "home" && (
        <div className="sb-ui">
          <div className="sb-home">
            <div className="flex flex-col items-center">
              <div className="sb-logo" aria-label="Stormblade Royale"><span className="a">STORMBLADE</span><span className="b">ROYALE</span><span className="blade" /></div>
              <p className="sb-tag">Fight · Loot · Be the last champion</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} round={save.round} />
              <div className="flex w-[min(460px,100%)] items-center justify-between gap-2 px-1">
                <span className="sb-pill sb-glass"><GoldIcon />{save.coins.toLocaleString()}</span>
                <span className="sb-pill sb-glass max-w-[38%] truncate"><Swords className="size-4 shrink-0" stroke="#F2C870" /><span className="truncate">{weaponOf(save.weapon).name}</span></span>
                <span className="sb-pill sb-glass max-w-[36%] truncate"><ChampIcon c={champ} size={20} /><span className="truncate">{champ.name}</span></span>
              </div>
              <button type="button" className="sb-btn sb-cta w-[min(460px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sb-display">{save.round > 0 ? "Resume the war" : save.stage === 1 ? "Enter the arena" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(460px,100%)] grid-cols-3 gap-2">
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("armory"); }}><Swords className="size-5" /> Armory</button>
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("realms"); }}><MapIcon className="size-5" /> Realms</button>
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sb-hud ${cine ? "sb-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="sb-flash" />}
          <div className="sb-tl">
            <div className="sb-gauge sb-glass">
              <div className="sb-lv"><b>{hud.level}</b><div className="bars">
                <div className="sb-hp" style={{ ["--hc" as string]: hpK > 0.5 ? "#4AD86A" : hpK > 0.25 ? "#F2C870" : "#E83A4A" }}><i style={{ width: `${hpK * 100}%` }} /><em>{Math.ceil(hud.hp)}</em></div>
                <div className="sb-xp"><i style={{ width: `${Math.min(1, hud.xp) * 100}%` }} /></div>
              </div></div>
              <div className="sb-row"><span className="flex gap-0.5">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={15} on={i < hud.lives} />)}</span></div>
            </div>
            {hud.powers.length > 0 && (
              <div className="sb-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="sb-power">
                    <svg className="pring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COLOR[p.id]} strokeWidth="3" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="sb-tc sb-keep">
            <div className="sb-obj sb-glass">
              <p className="t">{stageLabel(hud.stage)} · Round {hud.round}/{hud.rounds} · {hud.kind === "boss" ? hud.title : KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}{hud.storm ? " · the storm closes in" : ""}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.boss && <div className="sb-boss sb-glass"><Skull className="size-3.5" stroke="#FF5A4A" /><span style={{ color: "#FFB0A0" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%` }} /></div></div>}
          </div>
          <div className="sb-tr">
            <span className="sb-pill sb-glass"><GoldIcon />{hud.coins.toLocaleString()}</span>
            <span className={`sb-wpn sb-glass ${hud.powerWeapon > 0 ? "hot" : ""}`}><Swords className="size-3.5 shrink-0" stroke="#F2C870" />{hud.weaponName}{hud.powerWeapon > 0 ? ` · ${Math.ceil(hud.powerWeapon)}s` : ""}</span>
            <div className="sb-feed">{feed.map((f) => <p key={f.id} className={f.me ? "me" : ""}>{f.text}</p>)}</div>
          </div>
          {touchDevice && <Joystick game={gameRef} on={!!playing} />}
          <div className="sb-pad">
            <button type="button" className={`sb-auto ${save.autoAttack ? "" : "off"}`} onPointerDown={(e) => { e.stopPropagation(); toggleAuto(); }}>AUTO {save.autoAttack ? "ON" : "OFF"}</button>
            {save.weapons.length > 1 && <button type="button" aria-label="Swap weapon" className="sb-swap" onPointerDown={(e) => { e.stopPropagation(); gameRef.current?.swapWeapon(); }}><Repeat2 className="size-5" strokeWidth={2.6} /></button>}
            <ActBtn cls="sb-bomb" label={bm.name.split(" ").slice(-1)[0].toUpperCase()} c1={bm.color} off={hud.bombs <= 0} cnt={hud.bombs} onDown={() => gameRef.current?.throwBomb()}><Bomb className="size-7" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sb-spec" label={hud.specName.toUpperCase()} c1={champ.glow} off={hud.spec < 1} cd={hud.spec < 1 ? 1 - hud.spec : 0} onDown={() => { const g = gameRef.current; if (g) g.special(g.hero); }}><Sparkles className="size-8" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="sb-atk" label="ATTACK · HOLD" c1="#D82A3A" chg={hud.charge} onDown={() => gameRef.current?.attackPress(true)} onUp={() => gameRef.current?.attackPress(false)}><Swords className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
          {!touchDevice && playing && keysHint && <div className="sb-keys sb-glass">WASD move · mouse aims · click attack (hold to charge) · Space / right-click special · Q bomb · Tab swap · Esc pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sb-banner" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, y: -10 }} transition={{ type: "spring", stiffness: 420, damping: 24 }}>
            <p className="sb-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="sb-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="sb-toast sb-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="sb-warn" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="sb-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="sb-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="sb-display text-2xl">{sheet === "armory" ? "Armory" : sheet === "realms" ? "The twelve realms" : "How to fight"}</p>
                <button type="button" aria-label="Close" className="sb-btn sb-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sb-scroll">
                {sheet === "armory" && <Armory onChange={refreshGear} />}
                {sheet === "realms" && <Realms stage={save.stage} />}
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

/** a thumb button: down / up callbacks; ATTACK is held to charge */
function ActBtn({ cls, label, c1, off, cnt, cd, chg, onDown, onUp, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; cd?: number; chg?: number; onDown: () => void; onUp?: () => void; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  const up = () => { if (!on) return; setOn(false); onUp?.(); };
  return (
    <button type="button" aria-label={label} className={`sb-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); setOn(true); onDown(); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      {children}
      {cd !== undefined && cd > 0 && <span className="cd" style={{ ["--p" as string]: `${cd * 360}deg` }} />}
      {chg !== undefined && chg > 0 && <span className="chg" style={{ ["--p" as string]: `${chg * 360}deg` }} />}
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
    <div className="sb-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, d = Math.hypot(dx, dy), l = Math.min(52, d) / (d || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        const k = d < 8 ? 0 : Math.min(1, d / 44) / (d || 1);
        game.current?.setAxis(dx * k, dy * k);
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : on ? <span className="ghost"><Move className="size-5" /></span> : null}
    </div>
  );
}

function StageCard({ plan, round }: { plan: StagePlan; round: number }) {
  return (
    <div className="sb-card sb-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="sb-kicker truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.rounds.length} rounds</span>
      </div>
      <p className="sb-display mt-2 truncate text-[22px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Boss: {plan.boss.name}</p>
      <div className="sb-zs">{plan.rounds.map((r, i) => <span key={i} className={`sb-z ${i < round ? "done" : i === round ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < round ? <Check className="size-3" /> : null}{KIND_TITLE[r.kind]}</span>)}</div>
      {round > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#F2C870" }}>Resume: round {round + 1} · {plan.rounds[round]?.title}</p>}
      <div className="sb-bar"><i style={{ width: `${(round / plan.rounds.length) * 100}%` }} /></div>
    </div>
  );
}

const UP_ICON: Record<UpgradeId, React.ReactNode> = {
  health: <HeartIcon className="size-8" stroke="#E83A4A" />, damage: <Swords className="size-8" stroke="#FF7A5A" />, speed: <Zap className="size-8" stroke="#5AFF8A" />, armor: <Shield className="size-8" stroke="#5AD8FF" />,
  special: <Sparkles className="size-8" stroke="#D08AFF" />, lifesteal: <Droplet className="size-8" stroke="#C83A5A" />, magnet: <Magnet className="size-8" stroke="#B06AFF" />, bombs: <Bomb className="size-8" stroke="#F2C870" />,
};
function Armory({ onChange }: { onChange: () => void }) {
  const s = useBlade();
  const [tab, setTab] = useState<"champions" | "weapons" | "bombs" | "upgrades">("champions");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`sb-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="sb-btn sb-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<GoldIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="sb-tabs">{(["champions", "weapons", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`sb-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "champions" && CHAMPS.map((c) => buyRow(c.id, <>{c.name} <span className="text-xs opacity-70">· {c.title}</span></>, `${c.blurb} — special: ${c.specialName}`, c.price, s.champs.includes(c.id), s.champ === c.id, <ChampIcon c={c} />, () => s.buyChamp(c.id), () => s.useChamp(c.id),
        <div className="sb-stat"><span>Health {Math.round(c.hp * 100)}</span><span>Power {Math.round(c.dmg * 100)}</span><span>Speed {Math.round(c.speed * 100)}</span></div>))}
      {tab === "weapons" && WEAPONS.map((w) => buyRow(w.id, w.name, w.blurb, w.price, s.weapons.includes(w.id), s.weapon === w.id, w.kind === "melee" ? <Swords className="size-8" stroke={w.color} /> : <Target className="size-8" stroke={w.color} />, () => s.buyWeapon(w.id), () => s.useWeapon(w.id),
        <div className="sb-stat"><span>{w.kind === "melee" ? "Melee" : "Ranged"}</span><span>Damage {w.dmg}{w.pellets > 1 ? ` ×${w.pellets}` : ""}</span><span>{w.rate}/s</span><span>{w.kind === "melee" ? `Reach ${w.range} m` : `Range ${w.range} m`}</span></div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.blurb, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke={b.color} />, () => s.buyBomb(b.id), () => s.useBomb(b.id),
        <div className="sb-stat"><span>Damage {b.dmg}</span><span>Blast {b.radius} m</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="sb-item">
              <div className="grid size-12 shrink-0 place-items-center">{UP_ICON[u.id]}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.blurb}</p><div className="sb-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><GoldIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="sb-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#F2C870" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill your bomb belt</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><GoldIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <label className="sb-switch"><span className="flex items-center gap-2"><Target className="size-5" stroke="#F2C870" />Auto-attack (strikes by itself when an enemy is in reach)</span><input type="checkbox" className="size-5 accent-[#F2C870]" checked={s.autoAttack} onChange={(e) => { s.setAutoAttack(e.target.checked); onChange(); }} /></label>
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-85">You have <GoldIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES} · <Crown className="size-4" stroke="#F2C870" /> {s.crowns} crowns</p>
    </div>
  );
}

function RealmThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = REALMS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H * 0.5);
    g.addColorStop(0, r.sky[0]); g.addColorStop(1, r.sky[2]); c.fillStyle = g; c.fillRect(0, 0, W, H * 0.5);
    // the horizon landmark, then the paved field seen from above at an angle
    c.fillStyle = r.ground[1]; c.beginPath(); c.moveTo(0, H * 0.5); for (let x = 0; x <= W; x += 10) c.lineTo(x, H * 0.5 - 6 - ((x * 7 + index * 13) % 18)); c.lineTo(W, H * 0.5); c.fill();
    c.fillStyle = r.accent; c.fillRect(W * 0.7, H * 0.18, 6, H * 0.32);
    for (let y = H * 0.5; y < H; y += 8) for (let x = -10; x < W + 10; x += 12) { const k = (x * 3 + y * 5 + index) % 7; c.fillStyle = k < 2 ? r.patch : k < 5 ? r.ground[0] : r.ground[1]; c.fillRect(x + ((y / 8) % 2) * 6, y, 11, 7); }
    c.strokeStyle = r.accent; c.lineWidth = 2; c.beginPath(); c.ellipse(W * 0.5, H * 0.78, 42, 14, 0, 0, Math.PI * 2); c.stroke();
    c.fillStyle = "#D82A3A"; c.beginPath(); c.arc(W * 0.5, H * 0.74, 5, 0, Math.PI * 2); c.fill(); c.fillStyle = "#F2C870"; c.fillRect(W * 0.5 + 3, H * 0.66, 2, 10);
  }, [index]);
  return <canvas ref={ref} />;
}
function Realms({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_REALM);
  return (
    <div>
      <div className="sb-worlds">
        {REALMS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_REALM, stage - 1 - i * STAGES_PER_REALM)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`sb-world ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <RealmThumb index={i} />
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
        [<Move key="i" className="size-5" stroke="#F2DDB8" />, "Phone: put a thumb on the left and slide to move. Computer: W A S D to move, the mouse aims."],
        [<Swords key="i" className="size-5" stroke="#F2C870" />, "ATTACK (a click) strikes the nearest enemy: blades cut in wide arcs, guns, bows and staffs shoot. Hold it to charge and let go to dash-strike through them. AUTO strikes by itself when an enemy is in reach."],
        [<Sparkles key="i" className="size-5" stroke="#D08AFF" />, "SPECIAL (Space or right-click) is your champion's own power — fire nova, shadow blink, earth slam, thunderstorm, whirlwind, frost ring, void rift and more. BOMB (Q) throws your bomb where you aim."],
        [<Crown key="i" className="size-5" stroke="#F2C870" />, "Each stage is a run of battle rings: royales (be the last champion as the storm closes in), hordes, the crown circle, treasure hunts, sieges, duels — and a boss. Red marks on the ground mean a big attack is coming: move!"],
        [<Coins key="i" className="size-5" stroke="#F2C870" />, "Smash chests, collect gold, gems and potions, grab power-ups and power weapons. You level up during a stage; gold buys champions, weapons, bombs and upgrades in the Armory. You're saved at the start of every round, and the next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 bg-white/[.05] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sb-btn sb-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sb-btn sb-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Fight</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`sb-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="sb-dpad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Move", phone: <><div className="sb-demo"><Pad c="#C8902A" label="LEFT THUMB"><Move className="size-7" /></Pad></div><p>Put a thumb anywhere on the left side and slide it to move your champion around the battlefield.</p></>, web: <><div className="sb-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /></div><p>W A S D (or the arrows) move. The mouse aims your attacks.</p></> },
  { title: "Attack and charge", phone: <><div className="sb-demo"><Pad c="#D82A3A" label="ATTACK"><Swords className="size-7" /></Pad></div><p>Tap ATTACK to strike the nearest enemy. Hold it to charge, then let go to dash-strike through them. AUTO is on: you strike by yourself when an enemy is in reach.</p></>, web: <><div className="sb-demo"><Key k="Click" wide /><Key k="J" /></div><p>Click to attack where the mouse points. Hold to charge, let go to dash-strike.</p></> },
  { title: "Special and bombs", phone: <><div className="sb-demo"><Pad c="#9A6AFF" label="SPECIAL"><Sparkles className="size-7" /></Pad><Pad c="#FF7A1A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>SPECIAL is your champion&apos;s own power; it recharges. BOMB throws a bomb at the enemies.</p></>, web: <><div className="sb-demo"><Key k="Space" wide /><Key k="Q" /><Key k="Tab" wide /></div><p>Space or right-click uses your special, Q throws a bomb, Tab swaps weapons.</p></> },
  { title: "Rings, rivals, bosses", phone: <><p>Every stage is a run of battle rings. Rival champions fight everyone — be the last one standing before the storm closes in. Red marks mean a big attack: move! Win the ring and follow the road to the next.</p></>, web: <><p>Every stage is a run of battle rings. Rival champions fight everyone — be the last one standing before the storm closes in. Red marks mean a big attack: move! Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sb-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sb-tutcard sb-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sb-kicker">Training · {i + 1} / {STEPS.length}</span>
          <div className="sb-tabs m-0"><button type="button" className={`sb-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sb-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sb-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sb-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sb-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sb-btn sb-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sb-btn sb-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sb-btn sb-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Fight!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
