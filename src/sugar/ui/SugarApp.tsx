"use client";
// Sugarfall: the screens around the game — the home screen over the living land (the logo, the stage you're on with its
// land, concept and brief, PLAY / CONTINUE, Pip, and an app-style tab bar for Boosters, Journey, How to play and
// Settings as bottom sheets), the HUD (each target with its candy and what's left, the moves in a candy badge, the
// round dots, the boss's health and when it strikes next, the duel's tug-of-war), the booster tray, and banners that
// never stop play: "Stage 12 started!", the round card, TARGET DONE, ROUND CLEARED, STAGE CLEARED, the boss's name,
// and OUT OF MOVES (the round restarts by itself; five more moves are one tap away if you have them).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pixelify_Sans } from "next/font/google";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type Insets } from "../game";
import { stagePlan, DESIGNED, CONCEPT_LABEL, CONCEPT_ICON, MOD_LABEL, VARIANTS, COLOR_NAME, GOAL_LABEL } from "../stages";
import { WORLDS, BOSSES, FRIENDS } from "../worlds";
import { useSugar, useSugarHydrated, BOOSTERS, type Booster } from "../save";
import { FIRST_SOUNDS, SUGAR_SOUNDS, sfx } from "../sound";
import { candyUrl } from "../candies";
import { portrait } from "../chars";
import { SF_CSS } from "./styles";

const font = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sf", display: "swap" });
type Sheet = "" | "boosters" | "journey" | "help" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#c86a1a" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#ffd36f" />
      <path d="M3 2h2v1h-2zM3 5h2v1h-2z" fill="#fff4c8" />
    </svg>
  );
}
function goalIcon(k: string, c: number) {
  return k === "color" || k === "duel" ? candyUrl("n", c) : k === "make" ? candyUrl("make", 0) : k === "treat" ? candyUrl("treat") : k === "boss" ? candyUrl("prism") : candyUrl(k);
}
function Portrait({ who, size = 52 }: { who: Parameters<typeof portrait>[0]; size?: number }) {
  const src = useMemo(() => portrait(who, "happy"), [who]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="sf-face" src={src} alt="" style={{ width: size, height: size * 1.08 }} />;
}

export default function SugarApp({ slug }: { slug: string; title: string }) {
  const ready = useSugarHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useSugar();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ id: number; s: string; t: string; w: string; b: string } | null>(null);
  const [fail, setFail] = useState<{ id: number; duel: boolean } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [land, setLand] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const tipDone = useRef(true);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 2200, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#fff4fa", ms = 1800) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Baking the candies");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(SUGAR_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    switch (e.k) {
      case "stage": {
        setFail(null);
        if (e.next) say(`STAGE ${e.n} STARTED!`, `${e.world} — ${CONCEPT_LABEL[e.concept as keyof typeof CONCEPT_LABEL] ?? ""}`, "#ffd36f", 3000, "Next stage");
        else if (e.resume) say("WELCOME BACK", `Stage ${e.n} · right where you left off`, "#bff8ff", 2400);
        else say(`STAGE ${e.n}`, e.title, "#fff4fa", 2600, e.world);
        const id = Math.random();
        const mods = e.mods.map((m) => MOD_LABEL[m as keyof typeof MOD_LABEL] ?? m).join(" · ");
        setIntro({ id, s: `Stage ${e.n}${e.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless"} · ${e.rounds} rounds`, t: e.title, w: `${CONCEPT_ICON[e.concept as keyof typeof CONCEPT_ICON] ?? ""} ${CONCEPT_LABEL[e.concept as keyof typeof CONCEPT_LABEL] ?? ""}${mods ? ` · ${mods}` : ""}`, b: e.brief });
        setTimeout(() => setIntro((i) => (i?.id === id ? null : i)), 5200);
        break;
      }
      case "round":
        if (e.r > 0 || e.boss) {
          const id = Math.random();
          setIntro({ id, s: `Round ${e.r + 1} of ${e.of}${e.boss ? " · BOSS" : e.duel ? " · DUEL" : ""}`, t: e.label, w: `${e.moves} moves`, b: e.brief });
          setTimeout(() => setIntro((i) => (i?.id === id ? null : i)), 3600);
        }
        if (e.boss) say(e.boss.toUpperCase(), "Boss battle!", "#ff8fa8", 2600, "Here comes");
        else if (e.r > 0) say(`ROUND ${e.r + 1}`, e.label, "#ffd36f", 1800);
        break;
      case "go":
        setIntro(null);
        if (!tipDone.current) { tipDone.current = true; setTip(touch ? "Swipe a candy into its neighbour to line up 3 or more. 4 in a row = Rocket, L or T = Bomb, 2×2 = Pixie, 5 = Prism. Swap two specials for a combo!" : "Drag or click two neighbouring candies to swap them (or arrows + Space). 4 in a row = Rocket, L/T = Bomb, 2×2 = Pixie, 5 = Prism. Swap two specials for a combo!"); setTimeout(() => setTip(null), 9000); }
        break;
      case "goalDone": toastIt(`✔ ${e.text}`, "#7aff9a", 1600); break;
      case "roundClear": {
        const s = useSugar.getState();
        s.roundWon(e.duel, e.specials);
        s.setCoins(gameRef.current?.coins ?? s.coins);
        say(e.r + 1 >= e.of ? "STAGE CLEARED!" : "ROUND CLEARED!", `+${e.coins} coins`, "#7aff9a", 2400, e.duel ? "You beat Zest" : "Sweet!");
        if (e.r + 1 < e.of) s.setRound(e.n, e.r + 1);
        break;
      }
      case "stageClear": {
        const s = useSugar.getState();
        s.clearStage(e.n, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        reportScore(e.n, { level: e.n, won: true });
        track("sugar_clear", { stage: e.n });
        break;
      }
      case "fail": setFail({ id: Math.random(), duel: e.duel }); break;
      case "retry": setFail(null); say("TRY AGAIN!", "The round starts over", "#ffd36f", 1500); break;
      case "toast": toastIt(e.text, e.color); break;
      case "save": useSugar.getState().setRound(e.n, e.r); break;
      case "boss": break;
      case "bossDown": say(`${e.name.toUpperCase()} IS BEATEN!`, "The land is sweet again", "#ffd36f", 3200, "Victory"); break;
      case "shuffle": toastIt("🔀 No moves left — shuffling!", "#bff8ff", 1500); break;
      case "booster": if (e.id === "moves") setFail(null); break;
      default: break;
    }
  }, [say, toastIt, touch, reportScore]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  // ---------------------------------------------------------------- the game
  const insetsFor = useCallback((w: number, h: number): Insets => {
    const portraitView = h > w * 1.08;
    return portraitView ? { top: 112, bottom: 80, left: 0, right: 0 } : { top: 0, bottom: (w < 900 ? 58 : 66) + 10, left: Math.min(230, w * 0.32) + 8, right: 0 };
  }, []);
  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useSugar.getState();
    const g = new Game(host.current, {
      touch, cine: s.cine, shake: s.shake, hints: s.hints, coins: s.coins,
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      useBooster: (b) => useSugar.getState().useBooster(b),
    });
    gameRef.current = g;
    const size = () => { const r = host.current?.getBoundingClientRect(); if (r) { g.resize(r.width, r.height, insetsFor(r.width, r.height)); setLand(!(r.height > r.width * 1.08)); } };
    size();
    const ro = new ResizeObserver(size); ro.observe(host.current);
    g.attract(s.stage);
    g.start();
    loadRef.current(null);
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useSugar.getState().setCoins(gg.coins); }, 1500);
    return () => { clearInterval(flush); ro.disconnect(); useSugar.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; };
  }, [ready, touch, insetsFor]);

  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); useSugar.getState().setCoins(g.coins); } else g.start();
  }, [paused]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    setSheet(""); setScreen("play"); setFail(null);
    const s = useSugar.getState();
    g.setCoins(s.coins); g.setCine(s.cine); g.setShake(s.shake); g.setHints(s.hints);
    void g.play(s.stage, s.round, { resume: s.round > 0 });
    tipDone.current = s.seenHelp; s.sawHelp();
  }, []);
  const home = useCallback(() => {
    const g = gameRef.current;
    setIntro(null); setBanner(null); setFail(null); setScreen("home");
    const s = useSugar.getState();
    if (g) { s.setCoins(g.coins); g.attract(s.stage); }
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restartRound", label: "Restart this round", icon: "🔄", onSelect: () => gameRef.current?.retryRound() },
      { id: "restartStage", label: "Restart the stage", icon: "⏮️", onSelect: () => { useSugar.setState({ round: 0 }); gameRef.current?.restartStage(); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- keys
  useEffect(() => {
    if (screen !== "play") return;
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      const g = gameRef.current; if (!g) return;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "enter"].includes(k)) e.preventDefault();
      if (k === "1") { g.arm("hammer"); return; }
      if (k === "2") { g.shuffleBooster(); return; }
      if (k === "3") { g.arm("rocket"); return; }
      g.key(k);
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [screen]);

  if (!ready) return <div className={`sf ${font.variable}`}><style>{SF_CSS}</style></div>;
  const plan = stagePlan(save.stage);
  const world = plan.world;
  const L = land;
  const lowMoves = !!hud && hud.moves <= 5 && !hud.duel;

  const boosterBtn = (b: Booster) => {
    const n = save.boosters[b], armed = hud?.armed === b;
    return (
      <button key={b} className={`sf-btn sf-boost ${L ? "land" : ""} ${armed ? "on" : ""} ${n <= 0 ? "off" : ""}`} aria-label={BOOSTERS.find((x) => x.id === b)?.name}
        onClick={() => {
          const g = gameRef.current; if (!g) return;
          if (n <= 0) { if (useSugar.getState().buyBooster(b)) { sfx("buy"); toastIt(`Bought a ${BOOSTERS.find((x) => x.id === b)?.name}`, "#ffd36f"); } else { sfx("nope"); toastIt("Not enough coins", "#ff8fa8"); } return; }
          if (b === "shuffle") g.shuffleBooster(); else g.arm(b);
        }}>
        {BOOSTERS.find((x) => x.id === b)?.icon}<em>{n > 0 ? n : "+"}</em>
      </button>
    );
  };

  return (
    <div ref={root} className={`sf ${font.variable}`} data-slug={slug}>
      <style>{SF_CSS}</style>
      <div ref={host} className="sf-view" />

      {screen === "home" && (
        <div className="sf-home">
          <div className="sf-top" />
          <div className="sf-logo sf-pix" aria-label="Sugarfall">
            <span className="a">SUGARFALL</span>
            <span className="b">PIXEL CANDY MATCH 3</span>
          </div>
          <div>
            <div className="sf-panel sf-card sf-pix">
              <div className="sf-stage">
                <Portrait who={world.friend} />
                <div style={{ flex: 1 }}>
                  <div className="n">Stage {plan.n}{plan.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless"} · {world.name} · {VARIANTS[plan.variant]}</div>
                  <div className="t">{plan.title}</div>
                </div>
                <span className="sf-coins"><Coin /> {save.coins.toLocaleString()}</span>
              </div>
              <div className="sf-brief">{CONCEPT_ICON[plan.concept]} <b>{CONCEPT_LABEL[plan.concept]}</b> — {plan.brief}</div>
              <button className="sf-btn sf-cta" onClick={play}>▶ {save.round > 0 ? `CONTINUE · ROUND ${save.round + 1}` : "PLAY"}</button>
            </div>
            <div className="sf-tabs sf-pix">
              {([["boosters", "🧁", "Boosters"], ["journey", "🗺️", "Journey"], ["help", "❓", "How to"], ["settings", "⚙️", "Settings"]] as [Sheet, string, string][]).map(([k, i, l]) => (
                <button key={k} className="sf-btn sf-tab" onClick={() => { sfx("open"); setSheet(k); }}><b>{i}</b>{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sf-hud sf-pix ${L ? "land" : ""}`} style={L ? undefined : { paddingRight: 52 }}>
          <div className="sf-bar">
            <div className="sf-panel sf-goals">
              {hud.goals.filter((g) => g.k !== "duel").map((g, i) => (
                <span key={i} className={`sf-goal ${g.left === 0 ? "ok" : ""}`} title={g.k === "color" ? `${COLOR_NAME[g.c]}` : GOAL_LABEL[g.k]}>
                  {g.k === "boss" ? <span style={{ fontSize: 20, lineHeight: "24px", width: 24, textAlign: "center" }}>👑</span> : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={goalIcon(g.k, g.c)} alt="" />
                  )}
                  {g.left === 0 ? <i>✔</i> : g.k === "boss" ? "Boss" : g.left}
                </span>
              ))}
              {hud.duel && (
                <span className="sf-goal">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={goalIcon("color", hud.duel.c)} alt="" />Most wins
                </span>
              )}
            </div>
            <div className={`sf-moves ${lowMoves ? "low" : ""}`}><b>{hud.moves}</b><span>MOVES</span></div>
          </div>
          {hud.boss && (
            <div className="sf-panel sf-boss">
              <div className="nm"><span>👑 {hud.boss.name}</span><span>strikes in {hud.boss.next}</span></div>
              <div className="sf-hp"><i style={{ width: `${Math.round((hud.boss.hp / Math.max(1, hud.boss.max)) * 100)}%` }} /></div>
            </div>
          )}
          {hud.duel && (
            <div className="sf-panel sf-duel">
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Pip {hud.duel.me}</span><span>{COLOR_NAME[hud.duel.c]}</span><span>{hud.duel.rival} Zest</span></div>
              <div className="sf-tug"><i style={{ flexGrow: hud.duel.me + 1, background: "#ff6fa8" }} /><i style={{ flexGrow: hud.duel.rival + 1, background: "#c8e83a" }} /></div>
            </div>
          )}
          <div className="sf-info">
            <span>Stage {hud.stage} · {hud.label}</span>
            <span className="sf-dots">{Array.from({ length: hud.rounds }, (_, i) => <i key={i} className={i < hud.round - 1 ? "on" : i === hud.round - 1 ? "cur" : ""} />)}</span>
          </div>
          {L && <div className="sf-info"><span><Coin size={12} /> {hud.coins.toLocaleString()}</span><span>{hud.score.toLocaleString()} pts</span></div>}
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sf-boosts ${L ? "land" : ""}`}>
          {(["hammer", "shuffle", "rocket"] as Booster[]).map(boosterBtn)}
        </div>
      )}
      {screen === "play" && !touch && <div className="sf-keys sf-pix">Drag or click to swap · arrows + Space · 1 2 3 boosters · Esc pause</div>}

      {intro && screen === "play" && (
        <div className="sf-intro sf-pix" key={intro.id} style={L ? { left: "60%" } : undefined}>
          <div className="sf-panel box">
            <div className="s">{intro.s}</div>
            <div className="t">{intro.t}</div>
            <div className="w">{intro.w}</div>
            <div className="b">{intro.b}</div>
          </div>
        </div>
      )}
      {banner && screen === "play" && (
        <div className="sf-banner sf-pix" key={banner.id} style={{ color: banner.color ?? "#fff", left: L ? "60%" : undefined }}>
          {banner.kick && <div className="k">{banner.kick}</div>}
          <div className="big">{banner.big}</div>
          {banner.sub && <div className="sub">{banner.sub}</div>}
        </div>
      )}
      {fail && screen === "play" && (
        <div className="sf-panel sf-fail sf-pix" key={fail.id} style={L ? { left: "60%" } : undefined}>
          <div className="big">{fail.duel ? "ZEST WINS THIS ONE" : "OUT OF MOVES"}</div>
          <div className="sub">The round starts over in a moment…</div>
          <div className="row">
            {!fail.duel && <button className="sf-btn sf-ghost" onClick={() => { const g = gameRef.current; if (!g) return; if (save.boosters.moves <= 0 && !useSugar.getState().buyBooster("moves")) { sfx("nope"); toastIt("Not enough coins", "#ff8fa8"); return; } g.moreMoves(); }}>➕ 5 moves ({save.boosters.moves > 0 ? `${save.boosters.moves} left` : <><Coin size={12} /> 450</>})</button>}
            <button className="sf-btn sf-ghost" onClick={() => gameRef.current?.retryRound()}>🔄 Retry now</button>
          </div>
        </div>
      )}
      {toast && screen === "play" && <div className="sf-toast sf-pix" key={toast.id} style={{ color: toast.color }}>{toast.text}</div>}
      {tip && screen === "play" && <div className="sf-tip sf-panel sf-pix">{tip}</div>}

      {sheet && (
        <div className="sf-sheet sf-panel sf-pix" role="dialog" aria-label={sheet}>
          <h3>{sheet === "boosters" ? "Boosters" : sheet === "journey" ? "Journey" : sheet === "help" ? "How to play" : "Settings"} <button className="sf-btn sf-ghost" onClick={() => { sfx("close"); setSheet(""); }} aria-label="Close">✕</button></h3>
          {sheet === "boosters" && (
            <div className="sf-grid">
              {BOOSTERS.map((b) => (
                <button key={b.id} className="sf-btn sf-item" onClick={() => { if (save.buyBooster(b.id)) sfx("buy"); else { sfx("nope"); toastIt("Not enough coins", "#ff8fa8"); } }}>
                  <span className="nm">{b.icon} {b.name}</span>
                  <span className="tx">{b.text}</span>
                  <span className="tx">You have {save.boosters[b.id]}</span>
                  <span className="pr"><Coin size={12} /> {b.price}</span>
                </button>
              ))}
            </div>
          )}
          {sheet === "journey" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <div>Stage <b>{save.stage}</b>{save.stage <= DESIGNED ? ` of ${DESIGNED}` : " — the endless journey"} · best {save.best} · {save.rounds} rounds · {save.bosses} bosses · {save.duels} duels won · {save.specials.toLocaleString()} specials</div>
              <div className="sf-grid">
                {WORLDS.map((w, i) => {
                  const first = i * 5 + 1, seen = save.best + 1 >= first;
                  const b = BOSSES[w.boss];
                  return (
                    <div key={w.id} className="sf-item" style={{ opacity: seen ? 1 : 0.5, background: `linear-gradient(180deg,${w.sky[0]}88,${w.sky[2]}55)` }}>
                      <span className="nm">{w.name}</span>
                      <span className="tx">Friend: {FRIENDS[w.friend].name} · Boss: {seen ? b.name : "???"}</span>
                      <span className="tx">Stages {first}–{first + 4}, back every 60 stages at a new hour</span>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span>Replay a stage:</span>
                {[Math.max(1, save.stage - 5), Math.max(1, save.stage - 1), save.stage].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
                  <button key={n} className="sf-btn sf-ghost" onClick={() => { useSugar.getState().goStage(n); sfx("tap"); setSheet(""); gameRef.current?.attract(n); }}>{n}</button>
                ))}
              </div>
            </div>
          )}
          {sheet === "help" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14, lineHeight: 1.4 }}>
              <div className="sf-item"><span className="nm">Match</span><span className="tx">Swap two neighbouring candies to line up 3 or more of the same flavour. A 2×2 square counts too. Every round has a target — only meeting it clears the round.</span></div>
              <div className="sf-item"><span className="nm">Specials</span><span className="tx">4 in a row makes a Rocket (clears a line), an L or T makes a Bomb, a 2×2 square makes a Pixie that flies to what the round needs, and 5 in a row makes a Prism that clears a whole flavour. Swap two specials together for huge combos.</span></div>
              <div className="sf-item"><span className="nm">Obstacles</span><span className="tx">Jelly sits under candies (match on top of it). Frosting and toffee crates break when you match next to them. Chocolate grows if you leave it alone for two turns. Licorice locks pin a candy until it is matched. Cherries must reach the bottom.</span></div>
              <div className="sf-item"><span className="nm">Stages</span><span className="tx">Each stage is 3 to 8 rounds. Every fifth stage ends with a boss who strikes back every few moves, and in Sour Duels Zest plays the same board — collect more than Zest. Out of moves? The round starts over. The next round and stage start by themselves, and your place is saved.</span></div>
            </div>
          )}
          {sheet === "settings" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <button className="sf-btn sf-ghost" onClick={() => { save.setCine(!save.cine); gameRef.current?.setCine(!save.cine); sfx("tap"); }}>🎬 Cinematic camera: <b>{save.cine ? "On" : "Off"}</b></button>
              <button className="sf-btn sf-ghost" onClick={() => { save.setShake(!save.shake); gameRef.current?.setShake(!save.shake); sfx("tap"); }}>📳 Screen shake: <b>{save.shake ? "On" : "Off"}</b></button>
              <button className="sf-btn sf-ghost" onClick={() => { save.setHints(!save.hints); gameRef.current?.setHints(!save.hints); sfx("tap"); }}>💡 Hints after a pause: <b>{save.hints ? "On" : "Off"}</b></button>
              <div className="sf-item"><span className="nm">Controls</span><span className="tx">Phone: swipe a candy toward its neighbour, or tap one and then the other. Computer: drag or click two candies, or move with the arrow keys and pick with Space. 1 hammer, 2 shuffle, 3 rocket drop. Esc pauses.</span></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
