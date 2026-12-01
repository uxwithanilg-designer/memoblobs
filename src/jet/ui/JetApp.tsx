"use client";
// Jetstorm Squadron: the screens around the air war — the hangar home over the circling jet (the operation card: its
// codename, theater, phases and boss, where you left off), the HUD (health, boost, lives, the objective and its
// progress, the base / transport / boss bars, coins and gun power, power-up timers; the sights, markers, lock and radar
// are drawn by the game), the thumb controls (a floating stick; FIRE, MISSILE with its lock ring, BOMB with its kind
// arrow, BOOST, FLARE), the banners that say "… started!", each phase and each boss with no pages in between, the
// commander on the radio, the Hangar (jets, guns, missiles, bombs, upgrades, restock), the theater map, help and the
// controls tutorial for phones and computers.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Plane, Crosshair, Rocket, Bomb, Flame, Sparkles, Shield, Magnet, Zap, Users, Wrench, Coins as CoinsIcon, Repeat2, Keyboard, Gauge } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, KIND_TITLE, type StagePlan } from "../missions";
import { DESIGNED_STAGES, STAGES_PER_THEATER, THEATERS, theaterOf } from "../theaters";
import { JETS, jetOf } from "../art/craft";
import { BOMBS, GUNS, MAX_UP, MISSILES, UPGRADES, bombOf, missileOf, upCost, type BombId, type MissileId } from "../gear";
import { useJet, useJetHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { JET_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { JetMusic } from "../music";
import { JET_CSS } from "./styles";

type Sheet = "" | "hangar" | "map" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }

// ---------------------------------------------------------------- icons (SVG: emoji differ between devices)
function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#B8780A" /><circle cx="12" cy="12" r="9" fill="#FFC930" /><path d="M7 13.5l5-7 5 7h-3v4h-4v-4z" fill="#FFF0A0" /></svg>;
}
function JetIcon({ size = 22, color = "#BFEFFF" }: { size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2l2.4 9 9.6 6v3l-9.6-2.4-.8 6.4 3.4 2.6V28L16 26.6 11 28v-1.4l3.4-2.6-.8-6.4L4 20v-3l9.6-6z" fill={color} stroke="#0A1A24" strokeWidth="1" /></svg>;
}
function Commander({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" fill="#14243A" />
      <path d="M6 40c0-9 6-13 14-13s14 4 14 13z" fill="#2E4A3A" /><path d="M16 28l4 6 4-6z" fill="#E8E0C8" /><rect x="11" y="32" width="5" height="2" fill="#E8C040" />
      <ellipse cx="20" cy="19" rx="7.5" ry="8.5" fill="#D8A888" /><path d="M11 14c1-7 17-7 18 0l1 1H10z" fill="#2A3A2A" /><rect x="10" y="13" width="20" height="3" fill="#1E2A1E" /><circle cx="20" cy="11" r="1.6" fill="#E8C040" />
      <rect x="15" y="18" width="3.5" height="1.6" fill="#1A1A1A" /><rect x="21.5" y="18" width="3.5" height="1.6" fill="#1A1A1A" /><path d="M16.5 24.5h7" stroke="#8A4A3A" strokeWidth="1.3" /><path d="M14 22c2 1 10 1 12 0" stroke="#8A7A6A" strokeWidth="1" fill="none" />
    </svg>
  );
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rapid: <Zap className="size-4" fill="#FFE04A" stroke="none" />, damage: <Flame className="size-4" fill="#FF6A2A" stroke="none" />, shield: <Shield className="size-4" fill="#5AB8FF" stroke="#E8F6FF" strokeWidth={1.5} />,
  overdrive: <Gauge className="size-4" stroke="#FFC04A" strokeWidth={2.6} />, magnet: <Magnet className="size-4" stroke="#FF5A5A" strokeWidth={2.6} />, wingmen: <Users className="size-4" stroke="#9AE8FF" strokeWidth={2.6} />,
};
const POWER_COL: Record<PowerId, string> = { rapid: "#FFE04A", damage: "#FF6A2A", shield: "#5AB8FF", overdrive: "#FFC04A", magnet: "#FF5A5A", wingmen: "#9AE8FF" };
const PICK_NAME: Record<string, string> = { repair: "Repaired!", life: "Extra life!", missiles: "Missiles +4", bombs: "Bombs +3", rapid: "Rapid fire!", damage: "Double damage!", shield: "Shield up!", overdrive: "Overdrive — endless boost!", magnet: "Coin magnet!", wingmen: "Two more wingmen!" };
const STREAK: Record<number, string> = { 2: "Double kill!", 3: "Triple kill!", 4: "Quad kill!", 5: "Five in a row!", 7: "Seven! Ace!", 10: "Ten! Legend!" };

export default function JetApp({ slug }: { slug: string; title: string }) {
  const ready = useJetHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const save = useJet();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [radio, setRadio] = useState<{ id: number; text: string } | null>(null);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [btn, setBtn] = useState({ fire: false, boost: false });
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  // the keyboard strip shows for the first seconds of flying, then gets out of the way (Controls in the menu brings the keys back)
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => {
    if (screen !== "play") return;
    const t = window.setTimeout(() => setKeysHint(false), 15000);
    return () => window.clearTimeout(t);
  }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, []);
  const toastIt = useCallback((text: string, color = "#BFEFFF") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1700); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1300); }, []);
  const radioIt = useCallback((text: string) => { const id = Math.random(); setRadio({ id, text }); setTimeout(() => setRadio((r) => (r?.id === id ? null : r)), 3400); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Fuelling the squadron"); void audio.preload(UI_SOUNDS); void audio.preload(JET_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<JetMusic | null>(null);
  useEffect(() => { const m = new JetMusic(); music.current = m; m.hangar(); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = theaterOf(g.plan.theater).band, boss = g.plan.phases[g.phaseI].kind === "boss";
    music.current?.play({ mood: boss ? "dark" : b.mood, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 6 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 97 + g.phaseI * 13, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        const p = stagePlan(e.n);
        const big = e.restart ? `${e.codename} — again!` : e.fresh ? `${e.codename} started!` : `Back to ${e.codename}`;
        setTimeout(() => say(big, `${whereOf(p)} · ${e.phases} phases`, "#FFC04A", 2900), 150);
        break;
      }
      case "phase": tune(); setTimeout(() => say(`Phase ${e.no}: ${e.title}`, `${e.place} — ${e.hint}`, e.title.startsWith("Carrier") || e.title.startsWith("Battleship") || e.title.startsWith("Sky Fortress") || e.title.startsWith("Titan") ? "#FF7A6A" : "#6AF0FF", 2700), e.no === 1 ? 3200 : 300); setTimeout(() => radioIt(radioLine(e.title)), e.no === 1 ? 6400 : 3400); break;
      case "phaseDone": toastIt(`Phase ${e.no} complete! +${e.coins}`, "#7AF0A0"); break;
      case "stageDone": say("Operation complete!", `${e.codename} · +${e.coins} coins · the next one starts by itself`, "#FFC04A", 3200); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("jet_clear", { stage: e.n }); break;
      case "fail": say(e.why, "The phase starts over", "#FF6A6A", 2600); break;
      case "down": setHurt((h) => h + 1); say(e.lives > 0 ? "Shot down!" : "Shot down — no lives left", e.lives > 0 ? `${e.lives} ${e.lives === 1 ? "life" : "lives"} left` : "", "#FF6A6A", 2000); break;
      case "boss": radioIt(`That's ${e.name}! Knock out its guns and engines one by one.`); break;
      case "bossDown": say(`${e.name} is going down!`, "", "#FFC04A", 2600); break;
      case "warn": warnIt(e.text); if (e.text.startsWith("MISSILE")) setHurt((h) => h); break;
      case "pickup": if (e.what !== "coin") toastIt(PICK_NAME[e.what] ?? "", e.what === "life" ? "#FF8AA0" : POWER_COL[e.what as PowerId] ?? "#BFEFFF"); break;
      case "kill": if (STREAK[e.streak]) toastIt(STREAK[e.streak], "#FFC04A"); break;
      case "radio": radioIt(e.text); break;
    }
  }, [say, toastIt, warnIt, radioIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useJet.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, phase: s.phase, lives: s.lives || START_LIVES, coins: s.coins, jet: s.jet, gun: s.gun, missile: s.missile, bomb: s.bomb, missiles: s.missiles, bombs: s.bombs, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useJet.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useJet.getState().setLives(n),
      onAmmo: (m, b) => useJet.getState().setAmmo(m, b),
      onCheckpoint: (stage, phase) => useJet.getState().checkpoint(stage, phase),
    });
    gameRef.current = g;
    g.load(s.stage, s.phase, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useJet.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.setStick(0, 0); g.setFire(false); g.setBoost(false); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (!useJet.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go]);
  const tutDone = useCallback(() => { const first = tut === "first"; useJet.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useJet.getState(); g.load(s.stage, s.phase, "attract"); } music.current?.hangar(); }, []);
  const refreshGear = useCallback(() => {
    const s = useJet.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, missile: s.missile, bomb: s.bomb, upgrades: { ...s.upgrades } });
    g.missiles = s.missiles; g.bombs = s.bombs;
    if (g.opts.jet !== s.jet) g.setJet(s.jet);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this phase", onSelect: () => gameRef.current?.restartPhase() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Hangar", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);
  const nextKind = useCallback((what: "missile" | "bomb") => {
    const s = useJet.getState();
    if (what === "missile") { const l = s.missileKinds, i = l.indexOf(s.missile); s.useMissile(l[(i + 1) % l.length]); toastIt(missileOf(l[(i + 1) % l.length]).name, "#FFC04A"); }
    else { const l = s.bombKinds, i = l.indexOf(s.bomb); s.useBomb(l[(i + 1) % l.length]); toastIt(bombOf(l[(i + 1) % l.length]).name, "#9ADA6A"); }
    refreshGear(); sfx("equip");
  }, [refreshGear, toastIt]);

  // ---------------------------------------------------------------- the stick
  const stickRef = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const R = 58;
  const stickDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = (e.currentTarget.closest(".jt-root") as HTMLElement).getBoundingClientRect();
    stickRef.current = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top };
    setStick({ x: stickRef.current.ox, y: stickRef.current.oy, dx: 0, dy: 0 });
  }, []);
  const stickMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const s = stickRef.current; if (!s || s.id !== e.pointerId) return;
    const r = (e.currentTarget.closest(".jt-root") as HTMLElement).getBoundingClientRect();
    let dx = e.clientX - r.left - s.ox, dy = e.clientY - r.top - s.oy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    gameRef.current?.setStick(dx / R, -dy / R);
    setStick({ x: s.ox, y: s.oy, dx, dy });
  }, []);
  const stickUp = useCallback((e: React.PointerEvent<HTMLElement>) => { const s = stickRef.current; if (!s || s.id !== e.pointerId) return; stickRef.current = null; gameRef.current?.setStick(0, 0); setStick(null); }, []);
  // the thumb buttons: one handler on their panel reads which button was pressed (data-act). Fire and Boost are held:
  // the finger that pressed one keeps it (pointer capture), so two thumbs can hold both at once
  const holds = useRef(new Map<number, "fire" | "boost">());
  const setHold = (a: "fire" | "boost", v: boolean) => {
    const g = gameRef.current;
    if (a === "fire") g?.setFire(v); else g?.setBoost(v);
    setBtn((b) => ({ ...b, [a]: v }));
  };
  const actDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    const a = el.dataset.act, g = gameRef.current;
    if (a === "fire" || a === "boost") { try { el.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } holds.current.set(e.pointerId, a); setHold(a, true); }
    else if (a === "missile") g?.fireMissile();
    else if (a === "bomb") g?.dropBomb();
    else if (a === "flare") g?.flare();
    else if (a === "kind") nextKind("bomb");
  };
  const actUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = holds.current.get(e.pointerId);
    if (!a) return;
    holds.current.delete(e.pointerId); setHold(a, false);
  };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const hpK = hud ? hud.hp / hud.maxHp : 1;

  return (
    <div className="jt-root" data-slug={slug}>
      <style>{JET_CSS}</style>
      <div ref={host} className="jt-stage" />

      {screen === "home" && (
        <div className="jt-ui">
          <div className="jt-home">
            <div className="flex flex-col items-center">
              <div className="jt-logo" aria-label="Jetstorm Squadron"><span className="a">JETSTORM</span><span className="b">SQUADRON</span><span className="streak" /></div>
              <p className="jt-tag">Dogfight · Strike · Win the war</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <OpCard plan={plan} phase={save.phase} />
              <div className="flex w-[min(440px,100%)] items-center justify-between gap-2 px-1">
                <span className="jt-pill jt-glass jt-cut"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="jt-pill jt-glass jt-cut"><Rocket className="size-4" stroke="#FFC04A" />{save.missiles}<Bomb className="ml-1 size-4" stroke="#9ADA6A" />{save.bombs}</span>
                <span className="jt-pill jt-glass jt-cut"><JetIcon size={18} />{jetOf(save.jet).name}</span>
              </div>
              <button type="button" className="jt-btn jt-cta jt-cut w-[min(440px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="jt-display">{save.phase > 0 ? "Resume mission" : save.stage === 1 ? "Take off" : "Next operation"}</span>
              </button>
              <div className="grid w-[min(440px,100%)] grid-cols-3 gap-2">
                <button type="button" className="jt-btn jt-ghost jt-cut py-3 text-sm" onClick={() => { sfx("open"); setSheet("hangar"); }}><Plane className="size-5" /> Hangar</button>
                <button type="button" className="jt-btn jt-ghost jt-cut py-3 text-sm" onClick={() => { sfx("open"); setSheet("map"); }}><MapIcon className="size-5" /> Theaters</button>
                <button type="button" className="jt-btn jt-ghost jt-cut py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`jt-hud ${cine ? "jt-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="jt-flash" />}
          {playing && touchDevice && (
            <>
              <div className="jt-move" onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp} />
              <div className={`jt-stick ${stick ? "" : "idle"}`} style={{ left: stick ? stick.x : 96, top: stick ? stick.y : "calc(100% - 140px)" }}><i style={{ transform: stick ? `translate(${stick.dx}px,${stick.dy}px)` : undefined }} /></div>
            </>
          )}
          <div className="jt-tl">
            <div className="jt-hp jt-cut" style={{ ["--hc" as string]: hpK > 0.5 ? "#5AF0A0" : hpK > 0.25 ? "#FFD84A" : "#FF4A4A" }}><i style={{ width: `${hpK * 100}%` }} /><b>{Math.ceil(hud.hp)}</b></div>
            <div className="jt-boost jt-cut"><i style={{ width: `${hud.boost * 100}%` }} /></div>
            <div className="jt-lives">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <JetIcon key={i} size={18} color={i < hud.lives ? "#BFEFFF" : "rgba(255,255,255,.2)"} />)}</div>
            {hud.powers.length > 0 && (
              <div className="jt-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="jt-power jt-cut">
                    <svg className="jt-ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="jt-tc jt-keep">
            <div className="jt-obj jt-glass jt-cut">
              <p className="t">{hud.remix ? "Remix" : "Op"} {hud.remix ? hud.stage - DESIGNED_STAGES : hud.stage} · Phase {hud.phase}/{hud.phases} · {hud.title}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.ally && <div className="jt-side jt-glass jt-cut"><span style={{ color: "#5AC8FF" }}>{hud.ally.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.ally.hp * 100}%`, background: hud.ally.hp > 0.35 ? "#5AC8FF" : "#FF5A5A" }} /></div></div>}
            {hud.boss && <div className="jt-side jt-glass jt-cut"><span style={{ color: "#FF7A6A" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%`, background: "#FF5A4A" }} /></div></div>}
          </div>
          <div className="jt-tr">
            <span className="jt-pill jt-glass jt-cut"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="jt-pwr jt-glass jt-cut" title="Gun power grows every operation">PWR ×{hud.power.toFixed(1)}</span>
          </div>
          <div className="jt-acts" onPointerDown={actDown} onPointerUp={actUp} onPointerCancel={actUp} onLostPointerCapture={actUp}>
            <button type="button" aria-label="Fire" className={`jt-act jt-fire ${btn.fire ? "on" : ""}`} data-act="fire"><Crosshair className="size-9" strokeWidth={2.4} /><small>FIRE</small></button>
            <button type="button" aria-label="Missile" className={`jt-act jt-miss ${hud.missiles > 0 ? "" : "off"}`} data-act="missile">
              <svg className="jt-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="3" /><circle cx="22" cy="22" r="20" fill="none" stroke={hud.lock >= 1 ? "#FF3A3A" : "#FFF0A0"} strokeWidth="3" strokeDasharray={`${hud.lock * 125.6} 200`} /></svg>
              <Rocket className="size-7" strokeWidth={2.4} /><b className="cnt">{hud.missiles}</b><small>{hud.lock >= 1 ? "LOCKED" : "MISSILE"}</small>
            </button>
            <button type="button" aria-label="Bomb" className={`jt-act jt-bomb ${hud.bombs > 0 ? "" : "off"}`} data-act="bomb"><Bomb className="size-7" strokeWidth={2.4} /><b className="cnt">{hud.bombs}</b><small>BOMB</small></button>
            <button type="button" aria-label="Change bomb" className="jt-kind" data-act="kind"><Repeat2 className="size-4" strokeWidth={3} /></button>
            <button type="button" aria-label="Boost" className={`jt-act jt-boostb ${btn.boost ? "on" : ""}`} data-act="boost"><Gauge className="size-6" strokeWidth={2.6} /><small>BOOST</small></button>
            <button type="button" aria-label="Flares" className="jt-act jt-flare" data-act="flare"><Sparkles className="size-5" strokeWidth={2.6} /><small>FLARE</small></button>
          </div>
          {!touchDevice && playing && keysHint && <div className="jt-keys jt-glass jt-cut">WASD / arrows or drag: fly · Space: boost · J or auto: guns · K / right-click: missile · B: bomb · F: flares · Esc: pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="jt-banner" initial={{ opacity: 0, x: -80 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 80 }} transition={{ type: "spring", stiffness: 340, damping: 26 }}>
            <p className="jt-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="jt-sub jt-cut">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="jt-toast jt-glass jt-cut" style={{ color: toast.color }} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="jt-warn jt-cut" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{radio && screen === "play" && <motion.div key={radio.id} className="jt-radio jt-glass jt-cut" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}><Commander />{radio.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="jt-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="jt-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="jt-display text-2xl">{sheet === "hangar" ? "Hangar" : sheet === "map" ? "Theaters of war" : "How to play"}</p>
                <button type="button" aria-label="Close" className="jt-btn jt-ghost jt-cut size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="jt-scroll">
                {sheet === "hangar" && <Hangar onChange={refreshGear} />}
                {sheet === "map" && <Theaters stage={save.stage} />}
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
function radioLine(title: string) {
  if (title.startsWith("Clear")) return "Hale here. Bandits everywhere — clear the skies!";
  if (title.startsWith("Intercept")) return "Bombers inbound for the base. Stop them!";
  if (title.startsWith("Escort")) return "The transport's taking off. Keep the fighters off it.";
  if (title.startsWith("Strike")) return "Guns and launchers on the ground. Come in with bombs and rockets.";
  if (title.startsWith("Sink")) return "Enemy fleet on the radar. Missiles and bombs sink them fastest.";
  if (title.startsWith("Bring")) return "Airships! Hit the gun gondolas and engines.";
  if (title.startsWith("Defend")) return "They're coming for the airbase. Hold the line!";
  return "This is it — the big one. Take out its weak points!";
}

// ---------------------------------------------------------------- the operation card
function OpCard({ plan, phase }: { plan: StagePlan; phase: number }) {
  return (
    <div className="jt-card jt-glass jt-cut">
      <div className="flex items-center justify-between gap-2">
        <span className="jt-kicker jt-cut truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{plan.phases.length} phases</span>
      </div>
      <p className="jt-display mt-2 truncate text-[22px] leading-tight">{plan.codename}</p>
      <p className="truncate text-xs font-bold opacity-75">Boss: {plan.boss.name}</p>
      <div className="jt-phases">{plan.phases.map((p, i) => <span key={i} className={`jt-ph jt-cut ${i < phase ? "done" : i === phase ? "now" : ""}`}>{i < phase ? <Check className="size-3" /> : null}{p.kind === "boss" ? "Boss" : KIND_TITLE[p.kind].split(" ").slice(-1)[0]}</span>)}</div>
      {phase > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#FFC04A" }}>Resume: phase {phase + 1} · {plan.phases[phase]?.title} · {plan.phases[phase]?.place}</p>}
      <div className="jt-bar"><i style={{ width: `${(phase / plan.phases.length) * 100}%` }} /></div>
    </div>
  );
}

// ---------------------------------------------------------------- the hangar
function Hangar({ onChange }: { onChange: () => void }) {
  const s = useJet();
  const [tab, setTab] = useState<"jets" | "guns" | "missiles" | "bombs" | "upgrades">("jets");
  const buyRow = (key: string, name: string, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`jt-item jt-cut ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="jt-btn jt-ghost jt-cut shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="jt-btn jt-cta jt-cut shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="jt-tabs">{(["jets", "guns", "missiles", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`jt-tab jt-cut ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "jets" && JETS.map((j) => buyRow(j.id, j.name, j.tagline, j.price, s.jets.includes(j.id), s.jet === j.id, <JetIcon size={40} color={j.body} />, () => s.buyJet(j.id), () => s.flyJet(j.id),
        <div className="jt-stat"><span>Speed {Math.round(j.speed * 100)}</span><span>Armour {Math.round(j.armor * 100)}</span><span>Agility {Math.round(j.agility * 100)}</span></div>))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.tagline, g.price, s.guns.includes(g.id), s.gun === g.id, <Crosshair className="size-8" stroke={`#${g.color.toString(16).padStart(6, "0")}`} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="jt-stat"><span>Damage {g.damage}</span><span>{g.beam ? "Beam" : `${g.rate}/s`}</span></div>))}
      {tab === "missiles" && MISSILES.map((m) => buyRow(m.id, m.name, m.tagline, m.price, s.missileKinds.includes(m.id), s.missile === m.id, <Rocket className="size-8" stroke="#FFC04A" />, () => s.buyMissile(m.id), () => s.useMissile(m.id as MissileId),
        <div className="jt-stat"><span>Damage {m.damage}{m.count > 1 ? ` ×${m.count}` : ""}</span><span>Lock {m.lock}s</span></div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.tagline, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke="#9ADA6A" />, () => s.buyBomb(b.id), () => s.useBomb(b.id as BombId),
        <div className="jt-stat"><span>Damage {b.damage}</span><span>Blast {b.radius} m</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="jt-item jt-cut">
              <div className="grid size-12 shrink-0 place-items-center">{u.id === "armor" ? <Shield className="size-8" stroke="#5AB8FF" /> : u.id === "engine" ? <Gauge className="size-8" stroke="#FFC04A" /> : u.id === "missiles" ? <Rocket className="size-8" stroke="#FFC04A" /> : u.id === "bombs" ? <Bomb className="size-8" stroke="#9ADA6A" /> : u.id === "magnet" ? <Magnet className="size-8" stroke="#FF5A5A" /> : <Users className="size-8" stroke="#9AE8FF" />}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.hint}</p><div className="jt-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="jt-btn jt-cta jt-cut shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="jt-item jt-cut">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#7AF0A0" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill the missile racks and the bomb bay</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="jt-btn jt-cta jt-cut shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-80">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the theaters
function TheaterThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const t = THEATERS[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, sk = t.skies.golden, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sk.top); g.addColorStop(0.6, sk.mid); g.addColorStop(1, sk.low); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let seed = index * 97 + 13; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    c.fillStyle = t.colors[4];
    c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, H - 40 - rnd() * 34 * (t.height / 500)); c.lineTo(W, H); c.fill();
    c.fillStyle = t.colors[3]; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 10) c.lineTo(x, H - 22 - rnd() * 18); c.lineTo(W, H); c.fill();
    c.fillStyle = t.waterColor; c.fillRect(0, H - 14, W, 14);
    // a jet streaking across
    c.save(); c.translate(W * 0.6, H * 0.32); c.rotate(-0.2); c.fillStyle = "#EAF6FF"; c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -9); c.lineTo(-4, 0); c.lineTo(-8, 9); c.closePath(); c.fill(); c.restore();
    c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = 2; c.beginPath(); c.moveTo(W * 0.6 - 10, H * 0.34); c.lineTo(W * 0.1, H * 0.5); c.stroke();
  }, [index]);
  return <canvas ref={ref} />;
}
function Theaters({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_THEATER);
  return (
    <div>
      <div className="jt-worlds">
        {THEATERS.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_THEATER, stage - 1 - i * STAGES_PER_THEATER)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`jt-world jt-cut ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <TheaterThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_THEATER} · {t.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-80">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} operations won! Remix operations never end.` : `Win all ${DESIGNED_STAGES} operations to unlock endless remix operations.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Plane key="i" className="size-5" stroke="#6AF0FF" />, "Phone: steer with the stick under your left thumb. Your guns fire by themselves when an enemy is in the sights; hold FIRE to shoot anyway. Computer: WASD or the arrows (or drag with the mouse), Space to boost."],
        [<Rocket key="i" className="size-5" stroke="#FFC04A" />, "Keep an enemy near the nose and the missile ring fills — when it says LOCKED, fire a missile. Swarm pods fire four; the Hammer sinks ships and guts bosses."],
        [<Bomb key="i" className="size-5" stroke="#9ADA6A" />, "Bombs fall where the gold circle is: use them on guns, launchers, depots and ships. Cluster, napalm, EMP and the Mega bomb are in the Hangar."],
        [<Sparkles key="i" className="size-5" stroke="#FFB0E0" />, "A red frame and \"MISSILE!\" means one is coming: drop FLARES and turn hard."],
        [<CoinsIcon key="i" className="size-5" stroke="#FFC930" />, "Shoot things down for coins; fly through crates for repairs, lives, missiles, bombs and power-ups (rapid fire, double damage, shield, overdrive, coin magnet, extra wingmen)."],
        [<Check key="i" className="size-5" stroke="#7AF0A0" />, "Every operation is many phases and a boss. You're saved at the start of every phase; with no lives left only the phase starts over. The next operation starts by itself."],
      ].map(([i, t], k) => <div key={k} className="jt-cut flex items-start gap-3 bg-white/[.05] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="jt-btn jt-ghost jt-cut py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="jt-btn jt-cta jt-cut py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Take off</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`jt-key jt-cut ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="jt-pad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Fly", phone: <><div className="jt-demo"><Pad c="#5A8AA8" label="LEFT THUMB"><Plane className="size-7" /></Pad><Pad c="#1E7AB8" label="BOOST"><Gauge className="size-7" /></Pad></div><p>Put your left thumb anywhere on the left side and push: up climbs, down dives, left and right turn. Hold BOOST for speed (it refills).</p></>, web: <><div className="jt-demo"><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Drag" wide /><Key k="Space" wide /></div><p>WASD or the arrows fly the jet (or hold the mouse button and drag). Space boosts.</p></> },
  { title: "Shoot", phone: <><div className="jt-demo"><Pad c="#C8202A" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>The guns fire by themselves when an enemy is in the green sight. Hold FIRE to shoot anyway.</p></>, web: <><div className="jt-demo"><Key k="J" /><span className="font-black opacity-70">or auto</span></div><p>The guns fire by themselves at enemies in the sight; J fires anyway.</p></> },
  { title: "Missiles and bombs", phone: <><div className="jt-demo"><Pad c="#D88A10" label="MISSILE"><Rocket className="size-7" /></Pad><Pad c="#3A5A2A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>Hold an enemy near the nose until the ring says LOCKED, then MISSILE. BOMB drops a bomb on the gold circle; its little arrow changes the kind.</p></>, web: <><div className="jt-demo"><Key k="K" /><Key k="Right click" wide /><Key k="B" /></div><p>K or a right click fires a missile; B drops a bomb.</p></> },
  { title: "Flares", phone: <><div className="jt-demo"><Pad c="#B83A8A" label="FLARE"><Sparkles className="size-7" /></Pad></div><p>When the screen flashes red and says MISSILE!, tap FLARE and turn hard.</p></>, web: <><div className="jt-demo"><Key k="F" /></div><p>F drops flares when a missile is coming.</p></> },
  { title: "Win the war", phone: <><p>Each operation is a run of phases — sweeps, interceptions, escorts, strikes, fleets, airships, defences — and a boss. Grab crates for repairs, ammo and power-ups. Your wingmen fight beside you; your gun power (<b>PWR</b>) grows every operation.</p></>, web: <><p>Each operation is a run of phases — sweeps, interceptions, escorts, strikes, fleets, airships, defences — and a boss. Grab crates for repairs, ammo and power-ups. Your wingmen fight beside you; your gun power (<b>PWR</b>) grows every operation. Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="jt-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="jt-tutcard jt-glass jt-cut" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="jt-kicker jt-cut">Flight school · {i + 1} / {STEPS.length}</span>
          <div className="jt-tabs m-0"><button type="button" className={`jt-tab jt-cut px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`jt-tab jt-cut px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="jt-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="jt-tutbody">{phone ? st.phone : st.web}</div>
        <div className="jt-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="jt-btn jt-ghost jt-cut flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="jt-btn jt-ghost jt-cut flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="jt-btn jt-cta jt-cut flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Take off!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
