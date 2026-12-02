"use client";
// Cubecake Merge: the screens around the 3D shop — the home screen over the living shop (the logo, the stage you're on
// with its shop, hour, concept and brief, PLAY / CONTINUE, and an app-style tab bar for Boosters, Shops & candies, How
// to play and Settings as bottom sheets), the HUD (the stage, the sugar jar, coins, each target with its picture and
// what's left, the gremlin's health and when it throws next), order bubbles over the customers' heads, the bottom bar
// (Magic Whisk, Big Spoon, the big DROP button, +10 Sugar), and banners that never stop play: "STAGE 12 STARTED!",
// the stage card, NEW CANDY!, combos, STAGE CLEARED, the gremlin's entrance and fall, and OUT OF SUGAR (the stage
// restarts by itself; ten more sugar or the spoon are one tap away if you have them).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Jersey_15, Pixelify_Sans } from "next/font/google";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, DESIGNED, PER_VISIT, CONCEPT_LABEL, CONCEPT_ICON, MOD_LABEL, HOURS, TIER_NAME } from "../stages";
import { SHOPS } from "../worlds";
import { useCube, useCubeHydrated, BOOSTERS, type Booster } from "../save";
import { FIRST_SOUNDS, CUBE_SOUNDS, sfx } from "../sound";
import { CC_CSS } from "./styles";

const display = Jersey_15({ subsets: ["latin"], weight: ["400"], variable: "--font-ccd", display: "swap" });
const body = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-ccb", display: "swap" });
type Sheet = "" | "boosters" | "shops" | "help" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string; img?: string }
type Icons = Record<string, string>;

function Coin({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#3a1a2a" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#ffc83a" />
      <path d="M3 2h2v1h-2zM3 5h2v1h-2z" fill="#fff4c8" />
    </svg>
  );
}
function Pic({ icons, k, fallback, size }: { icons: Icons; k: string; fallback: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return icons[k] ? <img src={icons[k]} alt="" style={size ? { width: size, height: size } : undefined} /> : <span className="ic">{fallback}</span>;
}
const GOAL_ICON: Record<string, [string, string]> = { orders: ["t3", "🧾"], rush: ["t4", "⏱️"], unwrap: ["box", "🎁"], stars: ["star", "⭐"], thaw: ["ice", "🧊"], boss: ["sour", "👹"] };

export default function CubecakeApp({ slug }: { slug: string; title: string }) {
  const ready = useCubeHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, reportScore } = usePlayer();
  const save = useCube();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [intro, setIntro] = useState<{ id: number; s: string; t: string; w: string; b: string } | null>(null);
  const [fail, setFail] = useState<{ id: number; why: string } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [icons, setIcons] = useState<Icons>({});
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [land, setLand] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const bubbles = useRef<HTMLDivElement>(null);
  const hudEl = useRef<HTMLDivElement>(null);
  const barEl = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const tipDone = useRef(true);
  const lastClear = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(setTimeout(f, ms)); }, []);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 2200, kick?: string, img?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick, img });
    later(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, [later]);
  const toastIt = useCallback((text: string, ms = 1700) => {
    const id = Math.random();
    setToast({ id, text });
    later(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, [later]);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Baking the candies");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(CUBE_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "stage": {
        setFail(null);
        const label = CONCEPT_LABEL[e.concept as keyof typeof CONCEPT_LABEL] ?? "";
        if (e.next) say(`STAGE ${e.n} STARTED!`, `${label} · ${e.shop}`, "#ff5d9e", 2800, "Next stage");
        else if (e.resume) say("WELCOME BACK", `Stage ${e.n} · right where you left off`, "#4ad0a8", 2400, "Shop's open");
        else say(`STAGE ${e.n}`, `${label} · ${e.shop}`, "#ff5d9e", 2600, "Shop's open");
        const id = Math.random();
        const mods = e.mods.map((m) => MOD_LABEL[m as keyof typeof MOD_LABEL] ?? m).join(" · ");
        setIntro({ id, s: `Stage ${e.n}${e.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless remix"}`, t: e.title, w: `${CONCEPT_ICON[e.concept as keyof typeof CONCEPT_ICON] ?? ""} ${label}${mods ? ` · ${mods}` : ""}`, b: e.brief });
        later(() => setIntro((i) => (i?.id === id ? null : i)), 4300);
        break;
      }
      case "boss": later(() => say(e.name.toUpperCase(), e.title, "#7ac81a", 2600, "Here comes"), 1900); break;
      case "go":
        if (!tipDone.current) {
          tipDone.current = true;
          setTip(touch ? "Tap DROP (or the gumball machine) for a candy. Drag a candy onto an equal one to merge it, and up onto a customer to serve their order." : "Click DROP or the machine (or press Space) for a candy. Drag a candy onto an equal one to merge it, and up onto a customer to serve their order.");
          later(() => setTip(null), 9000);
        }
        break;
      case "newTier": useCube.getState().setTop(e.t); say("NEW CANDY!", e.name, "#ffb02f", 2100, `Tier ${e.t}`, icons[`t${e.t}`]); break;
      case "served": useCube.getState().addServed(); break;
      case "angry": toastIt("😤 A customer walked out!"); break;
      case "goal": toastIt(e.text); break;
      case "combo": toastIt(`🔥 Combo ×${e.n}!`, 1200); break;
      case "toast": toastIt(e.text); break;
      case "clear": {
        const s = useCube.getState();
        s.clearStage(e.n, e.boss, e.coins);
        g?.setCoins(useCube.getState().coins);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        reportScore(e.n, { level: e.n, won: true });
        track("cubecake_clear", { stage: e.n });
        lastClear.current = e.coins;
        setIntro(null);
        if (!e.boss) say("STAGE CLEARED!", `+${e.coins} coins · next stage coming up`, "#4ad0a8", 3000, "Sweet!");
        break;
      }
      case "bossDown": say("SHOP SAVED!", `${e.name} is beaten · +${lastClear.current} coins`, "#7ac81a", 3200, "Victory"); break;
      case "fail": setFail({ id: Math.random(), why: e.why }); break;
      case "retry": setFail(null); say("TRY AGAIN!", "The stage starts over", "#ff5d9e", 1500); break;
      case "save": useCube.getState().saveTray(e.n, e.snap, e.sugarMax); break;
      case "icons": setIcons(e.icons); break;
      default: break;
    }
  }, [say, toastIt, touch, reportScore, later, icons]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  // ---------------------------------------------------------------- the game
  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useCube.getState();
    const g = new Game(host.current, {
      touch, cine: s.cine, coins: s.coins, bubbles: bubbles.current,
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      useBooster: (b) => useCube.getState().useBooster(b as Booster),
      refund: (b) => useCube.setState((st) => ({ boosters: { ...st.boosters, [b]: st.boosters[b as Booster] + 1 } })),
    });
    gameRef.current = g;
    const size = () => { const r = host.current?.getBoundingClientRect(); if (r) { g.resize(r.width, r.height); setLand(r.width > r.height * 1.05); } };
    size();
    const ro = new ResizeObserver(size); ro.observe(host.current);
    g.attract(s.stage);
    g.start();
    loadRef.current(null);
    (window as unknown as { __cubecake: unknown }).__cubecake = g;
    return () => { ro.disconnect(); g.dispose(); gameRef.current = null; };
  }, [ready, touch]);

  // the camera keeps the shop between the HUD and the button bar
  useLayoutEffect(() => {
    const g = gameRef.current, r = host.current?.getBoundingClientRect();
    if (!g || !r) return;
    const fit = () => {
      const R = host.current?.getBoundingClientRect(); if (!R) return;
      if (screen === "home") { g.setInsets(R.height * (land ? 0.12 : 0.24), R.height * (land ? 0.3 : 0.36), 0, 0); return; }
      const hb = hudEl.current?.getBoundingClientRect(), bb = barEl.current?.getBoundingClientRect();
      const top = hb ? hb.bottom - R.top + (land ? 40 : 52) : 140;
      if (land) g.setInsets(top, 6, 0, bb ? R.right - bb.left + 4 : 100);
      else g.setInsets(top, bb ? R.bottom - bb.top + 4 : 100, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (hudEl.current) ro.observe(hudEl.current);
    if (host.current) ro.observe(host.current);
    return () => ro.disconnect();
  }, [screen, land, hud?.boss ? 1 : 0, hud?.goals.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) g.stop(); else g.start();
  }, [paused]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    setSheet(""); setScreen("play"); setFail(null);
    const s = useCube.getState();
    g.setCoins(s.coins); g.setCine(s.cine);
    void g.play(s.stage, { resume: s.snapStage === s.stage && s.snap ? s.snap : undefined, sugarMax: s.sugarMax });
    tipDone.current = s.seenHelp; s.sawHelp();
  }, []);
  const home = useCallback(() => {
    const g = gameRef.current;
    setIntro(null); setBanner(null); setFail(null); setTip(null); setScreen("home");
    if (g) g.attract(useCube.getState().stage);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this stage", icon: "🔄", onSelect: () => { useCube.setState({ snap: null, snapStage: 0 }); gameRef.current?.restart(); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  const boost = useCallback((b: Booster) => {
    const g = gameRef.current; if (!g) return;
    const s = useCube.getState(), it = BOOSTERS.find((x) => x.id === b)!;
    if (s.boosters[b] <= 0) {
      if (s.buyBooster(b)) { sfx("buy"); toastIt(`Bought ${it.name}`); } else { sfx("nope"); toastIt(`${it.name} costs ${it.price} coins`); }
      return;
    }
    if (b === "sugar") { if (g.moreSugar()) { setFail(null); toastIt("🍯 +10 sugar!"); } return; }
    g.arm(b);
  }, [toastIt]);
  const drop = useCallback(() => { gameRef.current?.drop(); }, []);

  // ---------------------------------------------------------------- keys
  useEffect(() => {
    if (screen !== "play") return;
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === " " || k === "enter") { e.preventDefault(); drop(); return; }
      if (k === "1") boost("whisk"); else if (k === "2") boost("spoon"); else if (k === "3") boost("sugar");
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [screen, drop, boost]);

  const plan = stagePlan(ready ? save.stage : 1);
  const L = land;
  const low = !!hud && hud.sugar <= Math.max(5, hud.maxSugar * 0.12);
  const bubbleList = screen === "play" && hud ? hud.orders : [];

  const boostBtn = (b: Booster) => {
    const n = save.boosters[b], it = BOOSTERS.find((x) => x.id === b)!;
    return (
      <button key={b} className={`cc-btn cc-boost ${hud?.armed === b ? "on" : ""} ${n <= 0 ? "off" : ""}`} aria-label={`${it.name} (${n} left)`} title={it.text} onClick={() => boost(b)}>
        {it.icon}<em>{n > 0 ? n : "+"}</em>
      </button>
    );
  };

  return (
    <div className={`cc ${display.variable} ${body.variable}`} data-slug={slug}>
      <style>{CC_CSS}</style>
      <div ref={host} className="cc-view" />
      <div ref={bubbles} className="cc-bubbles">
        {bubbleList.map((o) => {
          const hot = o.patience > 0 && o.left <= Math.max(2, o.patience * 0.3);
          return (
            <div key={o.id} className="cc-bub" data-oid={o.id}>
              <div className="in">
                <div className="it">
                  {o.items.map((t, q) => <span key={q} className={o.got[q] ? "got" : ""} title={TIER_NAME[t]}><Pic icons={icons} k={`t${t}`} fallback={String(t)} /></span>)}
                </div>
                {o.patience > 0 && <div className={`pt ${hot ? "hot" : ""}`}><i style={{ width: `${Math.round((o.left / o.patience) * 100)}%` }} /></div>}
              </div>
            </div>
          );
        })}
      </div>

      {ready && screen === "home" && (
        <div className="cc-home">
          <div />
          <div className="cc-logo cc-d" aria-label="Cubecake Merge">
            <span className="a">CUBECAKE</span>
            <span className="b">MERGE</span>
            <span className="c">3D PIXEL CANDY SHOP</span>
          </div>
          <div>
            <div className="cc-card cc-panel">
              <div className="cc-stage">
                <div className="ico"><Pic icons={icons} k={plan.concept === "boss" ? "sour" : plan.concept === "unwrap" ? "box" : plan.concept === "thaw" ? "ice" : plan.concept === "stars" ? "star" : `t${Math.min(12, 3 + Math.floor(plan.d * 8))}`} fallback={CONCEPT_ICON[plan.concept]} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="n">Stage {plan.n}{plan.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless remix"} · {HOURS[plan.hour]}</div>
                  <div className="t cc-d">{plan.title}</div>
                </div>
                <span className="cc-pill" style={{ alignSelf: "flex-start", flex: "none" }}><span className="ic"><Coin /></span>{save.coins.toLocaleString()}</span>
              </div>
              <div className="cc-brief">{CONCEPT_ICON[plan.concept]} <b>{CONCEPT_LABEL[plan.concept]}</b> — {plan.brief}</div>
              <button className="cc-btn cc-cta cc-d" onClick={play}>▶ {save.snapStage === save.stage && save.snap ? `CONTINUE STAGE ${save.stage}` : "PLAY"}</button>
            </div>
            <div className="cc-tabs">
              {([["boosters", "✨", "Boosters"], ["shops", "🏪", "Shops"], ["help", "❓", "How to"], ["settings", "⚙️", "Settings"]] as [Sheet, string, string][]).map(([k, i, l]) => (
                <button key={k} className="cc-btn cc-tab" onClick={() => { sfx("open"); setSheet(k); }}><b>{i}</b>{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div ref={hudEl} className={`cc-hud ${L ? "land" : ""}`} style={L ? { paddingRight: 56 } : undefined}>
          <div className="cc-row" style={L ? undefined : { paddingRight: 48 }}>
            <span className="cc-pill cc-stagepill cc-d">STAGE {hud.stage}</span>
            <div className={`cc-sugar ${low ? "low" : ""}`} title="Sugar: every drop from the machine uses one">
              <i style={{ width: `${Math.min(100, Math.round((hud.sugar / Math.max(1, hud.maxSugar)) * 100))}%` }} />
              <span>🍬 {hud.sugar}<em>SUGAR</em></span>
            </div>
            <span className="cc-pill"><span className="ic"><Coin /></span>{hud.coins.toLocaleString()}</span>
          </div>
          <div className="cc-goals">
            {hud.goals.filter((g) => g.kind !== "boss").map((g, i) => {
              const [k, f] = g.kind === "make" ? [`t${g.tier}`, "🎂"] : GOAL_ICON[g.kind] ?? ["", "🍬"];
              const done = g.left === 0;
              return (
                <span key={i} className={`cc-goal ${done ? "ok" : ""}`} title={g.kind === "make" ? `Bake a ${TIER_NAME[g.tier]}` : g.kind}>
                  <Pic icons={icons} k={k} fallback={f} />
                  {done ? "✔" : g.kind === "make" ? <small>{TIER_NAME[g.tier]}</small> : g.kind === "orders" || g.kind === "rush" || g.kind === "stars" ? `${g.need - g.left}/${g.need}` : g.left}
                </span>
              );
            })}
            {hud.lostAllowed < 20 && hud.goals.some((g) => g.kind === "rush") && <span className="cc-goal" title="Customers who may walk out">😤 {hud.lost}/{hud.lostAllowed}</span>}
          </div>
          {hud.boss && (
            <div className="cc-card cc-boss">
              <div className="nm"><span>👹 {hud.boss.name}</span><em>{hud.boss.hp > 0 ? `throws in ${hud.boss.next}` : "beaten!"}</em></div>
              <div className="cc-hp"><i style={{ width: `${Math.round((hud.boss.hp / Math.max(1, hud.boss.max)) * 100)}%` }} /></div>
            </div>
          )}
        </div>
      )}

      {screen === "play" && hud && (
        <div ref={barEl} className={`cc-bar ${L ? "land" : ""}`}>
          {boostBtn("whisk")}
          {boostBtn("spoon")}
          <button className={`cc-btn cc-drop cc-d ${hud.sugar <= 0 ? "off" : ""}`} onClick={drop} aria-label="Drop a candy">
            <span className="g">🍬</span>
            <span className="l"><b>DROP</b><small>{hud.sugar} left</small></span>
          </button>
          {boostBtn("sugar")}
        </div>
      )}
      {screen === "play" && !touch && <div className="cc-keys">Space drop · drag to merge · drag up to serve · 1 2 3 boosters · Esc pause</div>}

      {intro && screen === "play" && (
        <div className={`cc-intro ${L ? "land" : ""}`} key={intro.id}>
          <div className="cc-card box">
            <div className="s">{intro.s}</div>
            <div className="t cc-d">{intro.t}</div>
            <div className="w">{intro.w}</div>
            <div className="b">{intro.b}</div>
          </div>
        </div>
      )}
      {banner && screen === "play" && (
        <div className="cc-banner" key={banner.id} style={{ ["--bc" as string]: banner.color ?? "#ff5d9e" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {banner.img && <img src={banner.img} alt="" />}
          {banner.kick && <div className="k">{banner.kick}</div>}
          <div className="big cc-d">{banner.big}</div>
          {banner.sub && <div><div className="sub">{banner.sub}</div></div>}
        </div>
      )}
      {fail && screen === "play" && (
        <div className="cc-card cc-fail" key={fail.id}>
          <div className="big cc-d">{fail.why === "sugar" ? "OUT OF SUGAR" : fail.why === "jam" ? "TRAY JAMMED" : "TOO MANY LEFT"}</div>
          <div className="sub">{fail.why === "lost" ? "Too many rush-hour customers walked out. " : ""}The stage starts over in a moment…</div>
          <div className="row">
            {fail.why === "sugar" && <button className="cc-btn cc-ghost cc-mint" onClick={() => boost("sugar")}>🍯 +10 sugar ({save.boosters.sugar > 0 ? `${save.boosters.sugar} left` : <><Coin size={13} /> 400</>})</button>}
            {fail.why === "jam" && <button className="cc-btn cc-ghost cc-mint" onClick={() => { if (save.boosters.spoon <= 0 && !useCube.getState().buyBooster("spoon")) { sfx("nope"); toastIt("Not enough coins"); return; } setFail(null); gameRef.current?.rescueSpoon(); toastIt("🥄 Tap something to scoop it"); }}>🥄 Use the spoon</button>}
            <button className="cc-btn cc-ghost" onClick={() => { setFail(null); gameRef.current?.retry(); }}>🔄 Retry now</button>
          </div>
        </div>
      )}
      {toast && screen === "play" && <div className="cc-toast" key={toast.id}>{toast.text}</div>}
      {tip && screen === "play" && <div className="cc-tip cc-card">{tip}</div>}

      {sheet && <div className="cc-dim" onClick={() => { sfx("close"); setSheet(""); }} />}
      {sheet && (
        <div className="cc-sheet cc-card" role="dialog" aria-label={sheet}>
          <h3 className="cc-d">{sheet === "boosters" ? "Boosters" : sheet === "shops" ? "Shops & candies" : sheet === "help" ? "How to play" : "Settings"} <button className="cc-btn cc-ghost" onClick={() => { sfx("close"); setSheet(""); }} aria-label="Close">✕</button></h3>
          {sheet === "boosters" && (
            <div className="cc-grid">
              {BOOSTERS.map((b) => (
                <button key={b.id} className="cc-btn cc-item" onClick={() => { if (save.buyBooster(b.id)) sfx("buy"); else { sfx("nope"); } }}>
                  <span className="nm">{b.icon} {b.name}</span>
                  <span className="tx">{b.text}</span>
                  <span className="tx">You have {save.boosters[b.id]}</span>
                  <span className="pr"><Coin size={13} /> {b.price}</span>
                </button>
              ))}
              <div className="cc-item"><span className="nm"><Coin size={14} /> {save.coins.toLocaleString()}</span><span className="tx">Earn coins with every merge, every order and every stage. Each gremlin you beat also gives you a whisk and a spoon.</span></div>
            </div>
          )}
          {sheet === "shops" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <div>Stage <b>{save.stage}</b>{save.stage <= DESIGNED ? ` of ${DESIGNED}` : " — endless remixes"} · best {save.best} · {save.served.toLocaleString()} customers served · {save.bosses} gremlins beaten</div>
              <div className="cc-item">
                <span className="nm">Candy book · {save.topTier}/12</span>
                <div className="cc-tiers">
                  {TIER_NAME.slice(1).map((n, i) => <span key={n} className={i + 1 <= save.topTier ? "" : "no"}><Pic icons={icons} k={`t${i + 1}`} fallback="?" />{i + 1 <= save.topTier ? n : "???"}</span>)}
                </div>
              </div>
              <div className="cc-grid">
                {SHOPS.map((s, i) => {
                  const first = i * PER_VISIT + 1, seen = save.best + 1 >= first;
                  return (
                    <div key={s.id} className="cc-item" style={{ opacity: seen ? 1 : 0.55, background: `linear-gradient(180deg,${s.wall}66,#fffaf4 70%)` }}>
                      <span className="nm">{s.name}</span>
                      <span className="tx">{s.blurb}</span>
                      <span className="tx">Gremlin: {seen ? `${s.boss.name}, ${s.boss.title}` : "???"}</span>
                      <span className="tx">Stages {first}–{first + PER_VISIT - 1}, back every {SHOPS.length * PER_VISIT} stages at a new hour</span>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span>Replay a stage:</span>
                {[Math.max(1, save.stage - 5), Math.max(1, save.stage - 1), save.stage].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
                  <button key={n} className="cc-btn cc-ghost" onClick={() => { useCube.getState().goStage(n); sfx("tap"); setSheet(""); gameRef.current?.attract(n); }}>{n}</button>
                ))}
              </div>
            </div>
          )}
          {sheet === "help" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14, lineHeight: 1.4 }}>
              <div className="cc-item"><span className="nm">🍬 Drop</span><span className="tx">Tap DROP or the gumball machine and a candy lands on the tray. Every drop uses one sugar from the jar; moving and merging are free.</span></div>
              <div className="cc-item"><span className="nm">✨ Merge</span><span className="tx">Drag a candy onto an equal one and they bake into the next candy: Peppermint → Jelly Bean → Gummy Bear → Lollipop → Cupcake → Donut → Ice Cream → Candy Apple → Macaron Tower → Cake Slice → Rainbow Cake → Crown Cake. Drag onto an empty cell to move it.</span></div>
              <div className="cc-item"><span className="nm">🧾 Serve</span><span className="tx">Customers show what they want above their heads. Drag a candy up past the tray onto them. A full order pays coins and gives two sugar back. Rush-hour customers only wait a few drops.</span></div>
              <div className="cc-item"><span className="nm">🎁 Obstacles</span><span className="tx">Merging next to a gift box cuts a ribbon; the last one opens it (some hide candies or gold stars). Merging next to ice thaws the frozen candy inside. Sour blobs from the gremlin melt after two merges next to them.</span></div>
              <div className="cc-item"><span className="nm">🎯 Stages</span><span className="tx">Every stage has its own target, and only meeting it clears the stage. Every fifth stage a sour gremlin attacks the shop: every merge hits it, bigger candies hit harder. Run out of sugar and the stage starts over. The next stage starts by itself and your tray is saved, so you can leave and come back.</span></div>
            </div>
          )}
          {sheet === "settings" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <button className="cc-btn cc-ghost" onClick={() => { save.setCine(!save.cine); gameRef.current?.setCine(!save.cine); sfx("tap"); }}>🎬 Cinematic camera: <b>{save.cine ? "On" : "Off"}</b></button>
              <div className="cc-item"><span className="nm">Controls</span><span className="tx">Phone: tap DROP, drag candies to merge, drag up onto a customer to serve. Computer: the same with the mouse; Space drops, 1 whisk, 2 spoon, 3 sugar, Esc pauses.</span></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
