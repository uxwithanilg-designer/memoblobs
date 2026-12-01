"use client";
// Twinkle Tap — a 3D space clicker. Tap the smiling stars for stardust (each one zips away once tapped), catch the
// golden stars, smash meteors, burst the planets, and spend your stardust on tap power, more stars, an alien crew that
// zaps stars for you, and bouncing planets that pay every second. Every sector has a challenge; every 10th is a giant
// boss star with a timer. 1000 sectors across twenty galaxies (each galaxy a fresh climb with a cosmic-crystal bonus),
// then endless remixes. Powers: Star Rain, Star Chain, Overdrive, Meteor Storm.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bowlby_One, Grandstander } from "next/font/google";
import { ArrowLeft, Play, Rocket, Sparkles, Star, Trophy, X } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { costOf, crystalMult, fmt, MAX, passiveRate, planetBurst, ships, START, tapValue, type UpId, type Ups } from "../economy";
import { crystalsAt, DESIGNED, GALAXIES, galaxyIndex, galaxyOf, inGalaxy, parUps, passOf, SECTORS, sectorOf, type Sector } from "../stage";
import { useTwinkle, useTwinkleHydrated } from "../save";
import { TwinkleScene, type SceneEvent, type SceneSound } from "./Scene";
import { TWK_CSS } from "./styles";

const grand = Grandstander({ weight: ["800", "900"], subsets: ["latin"], variable: "--font-grand", display: "swap" });
const bowlby = Bowlby_One({ weight: "400", subsets: ["latin"], variable: "--font-bowlby", display: "swap" });

export const TWINKLE_SFX = ["tap", "gold", "planet", "meteor", "laser", "boss", "bossbreak", "zip", "warp", "rain", "chain", "over", "storm", "buy", "clear", "fail", "galaxy", "combo", "open"] as const;
type Sfx = (typeof TWINKLE_SFX)[number];
const sfxName = (k: Sfx) => `a:twinkle_${k}` as Sound;
const music = (k: string) => `a:twinkle_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };

type Power = "rain" | "chain" | "over" | "storm";
const POWERS: { id: Power; icon: string; name: string; cd: number; unlock: number; c: string }[] = [
  { id: "rain", icon: "🌠", name: "Star Rain", cd: 50, unlock: 3, c: "#ffe45a" },
  { id: "chain", icon: "🔗", name: "Star Chain", cd: 40, unlock: 8, c: "#5ae8ff" },
  { id: "over", icon: "⚡", name: "Overdrive ×5", cd: 70, unlock: 15, c: "#ff5aa0" },
  { id: "storm", icon: "☄️", name: "Meteor Storm", cd: 90, unlock: 25, c: "#ff8a3a" },
];
const UPS: { id: UpId; icon: string; name: string }[] = [
  { id: "tap", icon: "👆", name: "Tap power" }, { id: "stars", icon: "⭐", name: "More stars" }, { id: "crew", icon: "👽", name: "Alien crew" }, { id: "planets", icon: "🪐", name: "Planets" },
];
const TIPS: Record<string, [string, string]> = {
  boss: ["Boss star!", "A giant star! Tap it as fast as you can — your alien crew and planets help too. Break it before the timer runs out."],
  gold: ["Golden stars", "Golden stars dash in and out fast. Each one is worth 15 taps — catch them before they leave!"],
  combo: ["Combos", "Keep tapping with less than 0.7 s between taps to build a combo. Bigger combos give bonus stardust."],
  meteor: ["Meteors!", "Meteors streak across this sector. Tap them before they fly off screen."],
  galaxy: ["Next galaxy", "A new galaxy is a fresh climb: your upgrades start over, but every cosmic crystal adds +15% to all stardust forever."],
};

interface Prog { dust: number; taps: number; gold: number; combo: number; meteors: number; boss: number }
interface Live { sector: number; dust: number; ups: Ups; prog: Prog; combo: number; lastTap: number; done: boolean; fail: boolean; bossLeft: number; overUntil: number; ready: Record<Power, number>; taps: number; golden: number; lifetime: number; bestCombo: number }
interface Pop { id: number; x: number; y: number; text: string; big: boolean }
const P0: Prog = { dust: 0, taps: 0, gold: 0, combo: 0, meteors: 0, boss: 0 };
const comboMult = (c: number) => 1 + Math.min(2, Math.floor(c / 10) * 0.25);
const progOf = (s: Sector, p: Prog) => s.kind === "dust" ? p.dust : s.kind === "taps" ? p.taps : s.kind === "gold" ? p.gold : s.kind === "combo" ? p.combo : s.kind === "meteor" ? p.meteors : p.boss;
const powerUnlocked = (sector: number, unlock: number) => crystalsAt(sector) > 0 || inGalaxy(sector) >= unlock;
function bulk(id: UpId, ups: Ups, dust: number, mode: number) {
  // how many levels (and what they cost) for ×1 / ×10 / max
  let n = 0, total = 0, lv = ups[id];
  const want = mode === 0 ? 1e9 : mode;
  while (n < want && lv < MAX[id]) { const c = costOf(id, lv); if (mode !== 1 && total + c > dust && n > 0) break; if (mode === 0 && total + c > dust) break; total += c; n++; lv++; if (mode === 1) break; }
  return { n, total };
}

export default function TwinkleApp({ slug }: { slug: string; title: string }) {
  const ready = useTwinkleHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [view, setView] = useState<Live | null>(null);
  const [sheet, setSheet] = useState<"" | "help" | "tip" | "galaxy" | "away">("");
  const [tipKey, setTipKey] = useState("");
  const [away, setAway] = useState(0);
  const [pops, setPops] = useState<Pop[]>([]);
  const [mode, setMode] = useState(1);
  const [now, setNow] = useState(0);
  const [flash, setFlash] = useState(0);
  const host = useRef<HTMLDivElement>(null), counter = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TwinkleScene | null>(null);
  const g = useRef<Live | null>(null);
  const popId = useRef(0), lastSave = useRef(0), botOn = useRef(false), warpQueued = useRef(false);
  const stateRef = useRef({ sheet: "", paused: false });
  useEffect(() => { stateRef.current = { sheet, paused }; }, [sheet, paused]);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Lighting up the stars");
    void audio.preload(TWINKLE_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(galaxyOf(useTwinkle.getState().sector).music)]);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  const sfx = useCallback((k: Sfx, o: { x?: number; rate?: number; gain?: number; delay?: number } = {}) => {
    audio.play(sfxName(k), { gain: o.gain ?? 0.55, pan: o.x ?? 0, rate: o.rate, delay: o.delay, reverb: 0.22, duck: k === "clear" || k === "galaxy" || k === "bossbreak" || k === "warp" });
  }, []);
  const pop = useCallback((x: number, y: number, text: string, big = false) => {
    const id = ++popId.current;
    setPops((ps) => [...ps.slice(-9), { id, x, y, text, big }]);
    setTimeout(() => setPops((ps) => ps.filter((q) => q.id !== id)), big ? 1200 : 700);
  }, []);
  const sync = useCallback(() => { const l = g.current; if (l) setView({ ...l, prog: { ...l.prog }, ups: { ...l.ups }, ready: { ...l.ready } }); }, []);
  const save = useCallback((force = false) => {
    const l = g.current; if (!l) return;
    const t = performance.now(); if (!force && t - lastSave.current < 2000) return; lastSave.current = t;
    useTwinkle.getState().set({ sector: l.sector, dust: l.dust, ups: l.ups, taps: l.taps, golden: l.golden, lifetime: l.lifetime, bestCombo: l.bestCombo, lastSeen: Date.now() });
  }, []);

  // ---------------------------------------------------------------- the sector loop
  const gain = useCallback((amt: number) => {
    const l = g.current!; l.dust += amt; l.lifetime += amt; l.prog.dust += amt;
    if (sectorOf(l.sector).kind === "boss" && !l.done && !l.fail) { l.prog.boss += amt; }
  }, []);
  const checkGoal = useCallback(() => {
    const l = g.current!, s = sectorOf(l.sector);
    if (l.done || l.fail) return;
    if (s.kind === "boss") sceneRef.current?.setBoss(1 - Math.min(1, l.prog.boss / s.n));
    if (progOf(s, l.prog) < s.n) return;
    l.done = true;
    if (s.kind === "boss") { sceneRef.current?.bossBreak(); sfx("bossbreak", { gain: 0.8 }); setFlash((f) => f + 1); buzz(80); }
    sfx("clear", { gain: 0.7, delay: s.kind === "boss" ? 0.4 : 0 });
    useProfile.getState().earnCoins(s.boss ? 6 : 2);
    track("twinkle_clear", { sector: l.sector, kind: s.kind });
    save(true);
    if (inGalaxy(l.sector) === SECTORS) { setTimeout(() => { setSheet("galaxy"); sfx("galaxy", { gain: 0.8 }); }, 1400); return; }
    warpQueued.current = true;
    setTimeout(() => { if (warpQueued.current && g.current?.done) { warpQueued.current = false; sceneRef.current?.warp(); } }, 2300);
  }, [save, sfx]);

  const enterSector = useCallback((sector: number, fresh: boolean) => {
    const l = g.current!; const prevG = galaxyIndex(l.sector);
    l.sector = sector; l.prog = { ...P0 }; l.combo = 0; l.done = false; l.fail = false;
    const s = sectorOf(sector); l.bossLeft = s.time;
    const sc = sceneRef.current;
    if (sc) {
      if (fresh || galaxyIndex(sector) !== prevG) sc.setGalaxy(galaxyOf(sector), Math.floor((sector - 1) / SECTORS));
      sc.setLoadout(l.ups.stars, ships(l.ups.crew), l.ups.planets);
      sc.setKind(s.kind);
    }
    if (fresh || galaxyIndex(sector) !== prevG) { void audio.playMusic(music(galaxyOf(sector).music)); audio.warmMusic([music(galaxyOf(sector + SECTORS).music)]); }
    const tips = useTwinkle.getState().tips;
    const key = s.kind === "boss" ? "boss" : s.kind === "gold" ? "gold" : s.kind === "combo" ? "combo" : s.kind === "meteor" ? "meteor" : "";
    if (key && !tips.includes(key) && !botOn.current) { setTipKey(key); setSheet("tip"); }
    save(true); sync();
  }, [save, sync]);

  const onEvent = (e: SceneEvent) => {
    const l = g.current; if (!l) return;
    if (e.e === "warped") { enterSector(l.sector + 1, false); return; }
    if (e.e === "laser") return;
    if (e.e !== "tap") return;
    const cr = crystalsAt(l.sector), t = performance.now();
    let v = tapValue(l.ups, cr) * (t < l.overUntil ? 5 : 1);
    if (e.what !== "planet") {
      l.combo = t - l.lastTap < 700 ? l.combo + 1 : 1; l.lastTap = t;
      l.prog.combo = Math.max(l.prog.combo, l.combo); l.bestCombo = Math.max(l.bestCombo, l.combo);
      v *= comboMult(l.combo);
      if (l.combo % 10 === 0) { pop(e.x, e.y - 50, `Combo ×${l.combo}!`, true); sfx("combo", { rate: 1 + Math.min(0.5, l.combo / 100) }); sceneRef.current?.pulse(); }
    }
    if (e.what === "gold") { v *= 15; l.prog.gold++; l.golden++; buzz(20); }
    else if (e.what === "planet") v = planetBurst(l.ups, cr);
    else if (e.what === "meteor") { v *= 8; l.prog.meteors++; buzz(25); }
    else if (e.what === "chain") v *= 3;
    if (e.what !== "planet" && e.what !== "boss") l.prog.taps++;
    l.taps++; gain(v); buzz(4);
    pop(e.x, e.y - 20, `+${fmt(v)}`, e.what === "gold" || e.what === "planet" || e.what === "meteor");
    checkGoal(); sync();
  };
  const evRef = useRef(onEvent);
  useEffect(() => { evRef.current = onEvent; });

  useLayoutEffect(() => {
    if (screen !== "game" || !host.current) return;
    const sc = new TwinkleScene(host.current, {
      canPlay: () => { const s = stateRef.current; return !s.sheet && !s.paused; },
      event: (e) => evRef.current(e),
      sound: (s: SceneSound, pan: number, n = 0) => {
        if (s === "tap") sfx("tap", { x: pan, gain: 0.45, rate: 0.9 + Math.random() * 0.3 });
        else if (s === "boss") sfx(n ? "bossbreak" : "boss", { x: pan, gain: n ? 0.8 : 0.4, rate: 0.9 + Math.random() * 0.2 });
        else if (s === "laser") sfx("laser", { x: pan, gain: 0.16, rate: 0.9 + Math.random() * 0.3 });
        else if (s === "zip") sfx("zip", { x: pan, gain: 0.18, rate: 0.9 + Math.random() * 0.3 });
        else if (s === "meteor") sfx("meteor", { x: pan, gain: n ? 0.25 : 0.6 });
        else sfx(s as Sfx, { x: pan, gain: 0.6 });
      },
    });
    sceneRef.current = sc;
    const l = g.current!;
    sc.setGalaxy(galaxyOf(l.sector), Math.floor((l.sector - 1) / SECTORS));
    sc.setLoadout(l.ups.stars, ships(l.ups.crew), l.ups.planets);
    sc.setKind(sectorOf(l.sector).kind);
    const place = () => { const c = counter.current, h = host.current; if (!c || !h) return; const r = c.getBoundingClientRect(), hr = h.getBoundingClientRect(); sc.setHud(r.left - hr.left + r.width / 2, r.top - hr.top + r.height / 2); };
    place(); const ro = new ResizeObserver(place); ro.observe(host.current);
    return () => { ro.disconnect(); sc.dispose(); sceneRef.current = null; };
  }, [screen, sfx]);

  // ---------------------------------------------------------------- actions
  const buy = useCallback((id: UpId) => {
    const l = g.current!; const { n, total } = bulk(id, l.ups, l.dust, mode);
    if (!n || total > l.dust) return;
    l.dust -= total; l.ups = { ...l.ups, [id]: l.ups[id] + n };
    sceneRef.current?.setLoadout(l.ups.stars, ships(l.ups.crew), l.ups.planets);
    sfx("buy", { gain: 0.5, rate: 1 + Math.min(0.4, n * 0.02) }); buzz(10);
    save(); sync();
  }, [mode, save, sfx, sync]);
  const firePower = useCallback((p: Power) => {
    const l = g.current!, def = POWERS.find((x) => x.id === p)!, t = performance.now();
    if (!powerUnlocked(l.sector, def.unlock) || t < l.ready[p]) return;
    l.ready = { ...l.ready, [p]: t + def.cd * 1000 };
    if (p === "over") l.overUntil = t + 10000;
    sceneRef.current?.power(p); sfx(p === "over" ? "over" : p === "storm" ? "storm" : p, { gain: 0.7 }); buzz(30);
    sync();
  }, [sfx, sync]);
  const retryBoss = useCallback(() => { const l = g.current!; l.fail = false; l.prog.boss = 0; l.bossLeft = sectorOf(l.sector).time; sceneRef.current?.setKind("boss"); sync(); }, [sync]);
  const warpNow = () => { const l = g.current; if (!l?.done || inGalaxy(l.sector) === SECTORS) return; warpQueued.current = false; sceneRef.current?.warp(); };
  const nextGalaxy = () => {
    const l = g.current!; setSheet("");
    l.ups = { ...START }; l.dust = 0;
    sceneRef.current?.warp();
    track("twinkle_galaxy", { galaxy: Math.floor(l.sector / SECTORS) });
  };
  const botThink = useCallback(() => {
    const l = g.current!;
    // buy the best value, use what's ready, move on
    let best: UpId | null = null, bv = 0;
    const cr = crystalsAt(l.sector);
    const inc = (u: Ups) => Math.min(5, 1.5 * Math.pow(u.stars, 0.7)) * tapValue(u, cr) + passiveRate(u, cr);
    for (const u of UPS) { if (l.ups[u.id] >= MAX[u.id]) continue; const c = costOf(u.id, l.ups[u.id]); if (c > l.dust) continue; const v = (inc({ ...l.ups, [u.id]: l.ups[u.id] + 1 }) - inc(l.ups)) / c; if (v > bv) { bv = v; best = u.id; } }
    if (best) { const c = costOf(best, l.ups[best]); l.dust -= c; l.ups = { ...l.ups, [best]: l.ups[best] + 1 }; sceneRef.current?.setLoadout(l.ups.stars, ships(l.ups.crew), l.ups.planets); }
    const t = performance.now();
    for (const p of POWERS) if (powerUnlocked(l.sector, p.unlock) && t >= l.ready[p.id] && Math.random() < 0.02) firePower(p.id);
    if (l.fail) retryBoss();
    if (l.done && inGalaxy(l.sector) === SECTORS && stateRef.current.sheet === "galaxy") { l.ups = { ...START }; l.dust = 0; setSheet(""); stateRef.current.sheet = ""; sceneRef.current?.warp(); }
  }, [firePower, retryBoss]);

  // passive income, the boss timer, cooldown rings, saving
  const tick = () => {
      const l = g.current; if (!l) return;
      setNow(performance.now());
      if (stateRef.current.sheet || stateRef.current.paused) return;
      const s = sectorOf(l.sector);
      gain(passiveRate(l.ups, crystalsAt(l.sector)) * 0.25);
      if (s.kind === "boss" && !l.done && !l.fail) {
        l.bossLeft = Math.max(0, l.bossLeft - 0.25);
        if (l.bossLeft <= 0 && l.prog.boss < s.n) { l.fail = true; sfx("fail", { gain: 0.6 }); }
      }
      checkGoal();
      if (botOn.current) botThink();
      save(); sync();
  };
  const tickRef = useRef(tick);
  useEffect(() => { tickRef.current = tick; });
  useEffect(() => {
    if (screen !== "game") return;
    const id = setInterval(() => tickRef.current(), 250);
    return () => clearInterval(id);
  }, [screen]);

  const start = useCallback((sector?: number, qa = false) => {
    const s = useTwinkle.getState();
    const sec = sector ?? s.sector;
    g.current = { sector: sec, dust: qa ? 0 : s.dust, ups: qa ? parUps(sec) : { ...s.ups }, prog: { ...P0 }, combo: 0, lastTap: 0, done: false, fail: false, bossLeft: sectorOf(sec).time, overUntil: 0, ready: { rain: 0, chain: 0, over: 0, storm: 0 }, taps: s.taps, golden: s.golden, lifetime: s.lifetime, bestCombo: s.bestCombo };
    setPops([]); setScreen("game"); sync();
    // a scene already open (a jump from the QA hook): show the new galaxy and sector
    const sc = sceneRef.current;
    if (sc) { sc.setGalaxy(galaxyOf(sec), Math.floor((sec - 1) / SECTORS)); sc.setLoadout(g.current.ups.stars, ships(g.current.ups.crew), g.current.ups.planets); sc.setKind(sectorOf(sec).kind); }
    void audio.playMusic(music(galaxyOf(sec).music));
    // the crew kept working while you were away (half rate, up to two hours)
    if (!qa && s.lastSeen) {
      const secs = Math.min(7200, (Date.now() - s.lastSeen) / 1000), got = passiveRate(s.ups, crystalsAt(sec)) * secs * 0.5;
      if (got >= 1 && secs > 60) { g.current.dust += got; setAway(got); setSheet("away"); }
    }
    if (!s.seenHelp && !qa) setSheet("help");
    track("twinkle_start", { sector: sec });
  }, [sync]);

  // QA / card clip hook (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __twinkle?: unknown }).__twinkle = {
      start: (sector: number) => { useTwinkle.getState().sawHelp(); setSheet(""); start(sector, true); },
      bot: (on: boolean) => { botOn.current = on; if (sceneRef.current) sceneRef.current.bot = on; if (on) setSheet(""); },
      live: () => g.current, sector: () => g.current?.sector, phase: () => (screen === "game" ? "play" : "home"),
    };
  });

  const leave = () => { save(true); setScreen("home"); setSheet(""); void audio.playMusic(music("title")); };

  const l = view;
  const sec = l ? sectorOf(l.sector) : null;
  const gal = galaxyOf(l?.sector ?? useTwinkle.getState().sector);
  const cr = l ? crystalsAt(l.sector) : 0;
  const prog = l && sec ? Math.min(1, progOf(sec, l.prog) / sec.n) : 0;
  return (
    <div className={`twk-root ${grand.variable} ${bowlby.variable}`} style={{ ["--s1" as string]: gal.sky[0], ["--s2" as string]: gal.sky[1] }}>
      <style>{TWK_CSS}</style>
      {screen === "home" && (<><div className="twk-sky" aria-hidden /><Home ready={ready} onPlay={() => start()} /></>)}

      {screen === "game" && l && sec && (
        <div className="absolute inset-0 z-[2]">
          <div ref={host} className="twk-stage" />
          {pops.map((p) => <motion.span key={p.id} className="twk-pop" style={{ left: p.x, top: p.y, fontSize: p.big ? 30 : 19 }} initial={{ scale: 0.4, opacity: 0, y: 0 }} animate={{ scale: 1, opacity: [0, 1, 1, 0], y: -42 }} transition={{ duration: p.big ? 1.2 : 0.7 }}>{p.text}</motion.span>)}
          {now < l.overUntil && <div className="twk-over" />}
          <AnimatePresence>{flash > 0 && <motion.div key={flash} className="twk-flash" initial={{ opacity: 0.8 }} animate={{ opacity: 0 }} transition={{ duration: 0.8 }} />}</AnimatePresence>
          {/* HUD */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px] pl-3">
            <button type="button" aria-label="Back" onClick={leave} className="twk-round pointer-events-auto size-10 shrink-0"><ArrowLeft className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <div ref={counter} className="twk-count inline-flex items-center gap-1.5">✦ {fmt(l.dust)}</div>
              <p className="text-[11px] font-extrabold opacity-85">+{fmt(passiveRate(l.ups, cr))}/s · {fmt(tapValue(l.ups, cr))}/tap{cr ? ` · 💎 +${Math.round((crystalMult(cr) - 1) * 100)}%` : ""}</p>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),10px)+64px)] flex justify-center px-4">
            <div className="twk-glass twk-goal w-full max-w-sm">
              <div className="flex items-center justify-between gap-2 text-[12px] font-extrabold">
                <span className="truncate">{sec.kind === "dust" ? `Collect ${fmt(sec.n)} stardust` : sec.label}</span>
                <span className="shrink-0 opacity-80">{sec.kind === "boss" ? `⏱ ${Math.ceil(l.bossLeft)}s` : `${fmt(Math.min(sec.n, progOf(sec, l.prog)))}/${fmt(sec.n)}`}</span>
              </div>
              <div className={`twk-bar mt-1 ${sec.kind === "boss" ? "boss" : ""}`}><b style={{ width: `${prog * 100}%` }} /></div>
              <p className="mt-0.5 text-[10px] font-bold opacity-70">{gal.name}{passOf(l.sector) ? " · Remix" : ""} · Sector {inGalaxy(l.sector)}/{SECTORS} · #{l.sector}{l.combo > 2 ? ` · combo ×${l.combo}` : ""}</p>
            </div>
          </div>
          {/* powers */}
          <div className="absolute right-3 top-[calc(max(env(safe-area-inset-top),10px)+150px)] flex flex-col gap-2.5">
            {POWERS.map((p) => {
              const unlocked = powerUnlocked(l.sector, p.unlock), left = Math.max(0, l.ready[p.id] - now), on = p.id === "over" && now < l.overUntil;
              return (
                <button key={p.id} type="button" aria-label={p.name} title={unlocked ? p.name : `${p.name} — unlocks at sector ${p.unlock}`} onClick={() => firePower(p.id)} className={`twk-orb ${unlocked ? (left > 0 ? "cd" : "") : "lock"} ${on ? "on" : ""}`} style={{ ["--c" as string]: p.c }}>
                  {p.icon}{unlocked && left > 0 && <i style={{ ["--p" as string]: `${(1 - left / (p.cd * 1000)) * 100}%` }} />}
                </button>
              );
            })}
          </div>
          {/* sector clear / boss fail */}
          <AnimatePresence>
            {l.done && inGalaxy(l.sector) !== SECTORS && (
              <motion.div key={`done-${l.sector}`} className="absolute inset-x-0 top-[34%] flex flex-col items-center gap-3" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                <p className="twk-banner text-[38px]">{sec.boss ? "Boss broken!" : "Sector clear!"}</p>
                <button type="button" onClick={warpNow} className="twk-btn twk-cta flex items-center gap-2 px-7 py-3 text-xl"><Rocket className="size-5" /> Warp</button>
              </motion.div>
            )}
            {l.fail && (
              <motion.div key="fail" className="absolute inset-x-0 top-[34%] flex flex-col items-center gap-3" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                <p className="twk-banner text-[30px]">The giant star held on!</p>
                <p className="text-sm font-bold opacity-85">Upgrade your crew and taps, then try again.</p>
                <button type="button" onClick={retryBoss} className="twk-btn twk-cta px-7 py-3 text-xl">Try again</button>
              </motion.div>
            )}
          </AnimatePresence>
          {/* the shop */}
          <div className="absolute inset-x-0 bottom-0 px-2 pb-[calc(env(safe-area-inset-bottom)+8px)]">
            <div className="twk-glass mx-auto max-w-2xl rounded-[22px] p-2">
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-extrabold tracking-wider uppercase opacity-80">Upgrades</span>
                <div className="twk-mode">{[[1, "×1"], [10, "×10"], [0, "MAX"]].map(([m, t]) => <button key={t as string} type="button" className={mode === m ? "on" : ""} onClick={() => setMode(m as number)}>{t}</button>)}</div>
              </div>
              <div className="twk-shop">
                {UPS.map((u) => {
                  const { n, total } = bulk(u.id, l.ups, l.dust, mode), maxed = l.ups[u.id] >= MAX[u.id];
                  const can = n > 0 && total <= l.dust && !maxed;
                  const effect = u.id === "tap" ? `${fmt(tapValue(l.ups, cr))}/tap` : u.id === "stars" ? `${l.ups.stars} stars` : u.id === "crew" ? `${ships(l.ups.crew)} ships` : `${l.ups.planets} planets`;
                  return (
                    <button key={u.id} type="button" disabled={!can} onClick={() => buy(u.id)} className={`twk-up twk-glass ${can ? "can" : ""}`}>
                      <span className="lv">Lv {l.ups[u.id]}</span>
                      <span className="ico">{u.icon}</span>
                      <span className="text-[11px] leading-tight font-extrabold">{u.name}</span>
                      <span className="text-[10px] font-bold opacity-75">{effect}</span>
                      <span className="mt-0.5 rounded-full bg-black/30 px-2 text-[11px] font-black text-[#fff3a0]">{maxed ? "MAX" : `✦ ${fmt(n ? total : costOf(u.id, l.ups[u.id]))}${n > 1 ? ` ×${n}` : ""}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {sheet === "help" && (
          <Sheet key="help" title="How to play" onClose={() => { useTwinkle.getState().sawHelp(); setSheet(""); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>👆 <b>Tap the stars</b> for stardust. A tapped star zips away — tap the next one!</li>
              <li>✨ Buy <b>tap power</b>, <b>more stars</b>, an <b>alien crew</b> that zaps stars for you and <b>planets</b> that pay every second.</li>
              <li>🎯 Every sector has a challenge. Clear it and warp to the next one.</li>
              <li>⭐ Every 10th sector is a giant boss star — break it before the timer runs out.</li>
            </ul>
            <button type="button" className="twk-btn twk-cta mt-5 w-full py-3 text-lg" onClick={() => { useTwinkle.getState().sawHelp(); setSheet(""); }}>Let&apos;s twinkle!</button>
          </Sheet>
        )}
        {sheet === "tip" && tipKey && (
          <Sheet key={`tip-${tipKey}`} title={TIPS[tipKey][0]} onClose={() => { useTwinkle.getState().sawTip(tipKey); setSheet(""); }}>
            <p>{TIPS[tipKey][1]}</p>
            <button type="button" className="twk-btn twk-cta mt-5 w-full py-3 text-lg" onClick={() => { useTwinkle.getState().sawTip(tipKey); setSheet(""); }}>Got it</button>
          </Sheet>
        )}
        {sheet === "away" && (
          <Sheet key="away" title="Welcome back!" onClose={() => setSheet("")}>
            <p className="text-[15px]">While you were away, your alien crew and planets collected</p>
            <p className="twk-count mt-2 text-center">✦ {fmt(away)}</p>
            <button type="button" className="twk-btn twk-cta mt-5 w-full py-3 text-lg" onClick={() => setSheet("")}>Collect</button>
          </Sheet>
        )}
        {sheet === "galaxy" && l && (
          <Sheet key="galaxy" title="Galaxy cleared!" onClose={() => undefined}>
            <p className="text-[15px]">You broke the Star King of <b>{galaxyOf(l.sector).name}</b>! You earn a <b>cosmic crystal</b>: +15% to all stardust, forever.</p>
            <p className="mt-2 text-[14px] opacity-80">Next: <b>{galaxyOf(l.sector + 1).name}</b> — a fresh climb (your upgrades start over), with 💎 ×{crystalMult(crystalsAt(l.sector + 1)).toFixed(2)} on everything.</p>
            <button type="button" className="twk-btn twk-cta mt-5 flex w-full items-center justify-center gap-2 py-3 text-lg" onClick={nextGalaxy}><Rocket className="size-5" /> Warp to {galaxyOf(l.sector + 1).name}</button>
          </Sheet>
        )}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-[#0a0420]/60 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="twk-glass max-h-[88%] w-full max-w-md overflow-y-auto rounded-t-[26px] bg-[#1a0a40]/80 p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:rounded-[26px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="twk-display text-2xl">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-white/10"><X className="size-5" /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function Title() {
  const [hop, setHop] = useState(0);
  const cols: [string, string][] = [["#9af8ff", "#3a9aff"], ["#ffb0f0", "#c84aff"], ["#b0ffc8", "#2ac87a"]];
  const sparks = [[4, 12, 18], [88, 6, 24], [12, 70, 14], [94, 64, 16], [50, -4, 12], [70, 88, 12]];
  return (
    <div className="twk-title" role="img" aria-label="Twinkle Tap" onPointerDown={() => setHop((h) => h + 1)}>
      {sparks.map(([x, y, s], i) => <span key={i} className="twk-spark" style={{ left: `${x}%`, top: `${y}%`, fontSize: s, animationDelay: `${i * 0.3}s` }}>✦</span>)}
      <div className="twk-tw">{[..."TWINKLE"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ animationDelay: `${i * 0.06}s, ${0.8 + i * 0.2}s` }}>{ch}</span>)}</div>
      <div className="twk-tap">{[..."TAP"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ ["--a" as string]: cols[i][0], ["--b" as string]: cols[i][1], animationDelay: `${0.5 + i * 0.1}s, ${1 + i * 0.25}s` }}>{ch}<b /></span>)}</div>
    </div>
  );
}

function Home({ ready, onPlay }: { ready: boolean; onPlay: () => void }) {
  const save = useTwinkle();
  const sector = save.sector, gal = galaxyOf(sector), gi = galaxyIndex(sector), inG = inGalaxy(sector), remix = passOf(sector) > 0;
  return (
    <div className="twk-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {[[Play, `#${sector}`, "Sector"], [Sparkles, fmt(save.lifetime), "Stardust"], [Trophy, `×${save.bestCombo}`, "Best combo"]].map(([I, v, k]) => {
            const Icon = I as typeof Star;
            return (
              <div key={k as string} className="twk-glass flex items-center gap-2 rounded-[18px] px-3 py-2.5">
                <Icon className="size-6 shrink-0 text-[#ffe45a]" />
                <span className="min-w-0"><span className="twk-display block truncate text-xl leading-none">{ready ? (v as string) : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-60">{k as string}</span></span>
              </div>
            );
          })}
        </div>
        <h1 className="sr-only">Twinkle Tap — 3D space clicker game</h1>
        <Title />
        <p className="mx-auto max-w-lg text-center text-[14px] leading-snug font-bold opacity-90">Tap the smiling stars for stardust, recruit an alien crew, collect planets and break the giant boss stars — sector after sector, galaxy after galaxy.</p>
        <div className="twk-glass twk-card relative mt-3 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-70">🌌 {gal.name}{remix ? " · Remix" : ""}</p>
          <p className="twk-display mt-1 text-5xl leading-none">Sector {inG}</p>
          <div className="twk-bar mt-3"><b style={{ width: `${((inG - 1) / SECTORS) * 100}%` }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-70">{inG - 1} of {SECTORS} sectors in this galaxy · ✦ {fmt(save.dust)} stardust{crystalsAt(sector) ? ` · 💎 ${crystalsAt(sector)} crystals` : ""}</p>
          <button type="button" onClick={onPlay} className="twk-btn twk-cta mt-4 inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Play</button>
        </div>
        <div className="mt-6 flex items-end justify-between">
          <h2 className="twk-display text-[24px] leading-none">The galaxies</h2>
          <span className="text-xs font-bold opacity-70">{SECTORS} sectors each · never ending</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {GALAXIES.map((s, i) => {
            const done = remix || Math.floor((sector - 1) / SECTORS) > i, now = i === gi;
            return (
              <div key={s.id} className={`rounded-2xl border-2 p-3 ${done || now ? "" : "opacity-55"}`} style={{ borderColor: now ? "#ffe45a" : "rgba(255,255,255,.25)", background: `radial-gradient(ellipse at 30% 20%, ${s.sky[2]}55, ${s.sky[1]} 55%, ${s.sky[0]})` }}>
                <p className="text-[13px] font-extrabold">{s.name}</p>
                <p className="text-[11px] font-bold opacity-80">{now ? `sector ${inG} of ${SECTORS}` : done ? "★ cleared" : `from sector ${i * SECTORS + 1}`}</p>
              </div>
            );
          })}
        </div>
        <div className="twk-glass mt-6 grid gap-1.5 rounded-[22px] p-4 text-[14px]">
          <p className="twk-display text-lg">How it works</p>
          <p>👆 Tap stars for stardust; golden stars are worth 15 taps. Keep tapping for combos.</p>
          <p>👽 Your alien crew and planets collect stardust on their own — even while you&apos;re away.</p>
          <p>🌠 Powers: Star Rain, Star Chain, Overdrive and Meteor Storm.</p>
          <p>🌌 1000 sectors across twenty galaxies, a boss every ten, then endless remixes. Each new galaxy adds a cosmic crystal: +15% forever.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold opacity-60">Progress is saved on this device and joins the global ranking when MOMOBLOBS sign-in arrives. {DESIGNED} designed sectors.</p>
      </div>
    </div>
  );
}
