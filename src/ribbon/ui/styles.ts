// Ribbon Rush's interface: a 2026 "holo racing" look — deep indigo glass panels with a coral-to-cyan edge, slanted
// racing chips and italic Lilita One display type with neon strokes, a speedometer arc with a nitro ring, and
// phone-first controls like a real mobile racer: big left / right steering pads under the left thumb; NITRO, BRAKE,
// BOMB (with a swap chip), FIRE when auto-fire is off and GAS when auto-gas is off under the right. The lights count
// down 3-2-1-GO in the middle, banners say "Heat … started!" and "Stage … started!" with no pages in between. Safe
// areas on every edge, no blur over the game, transform / opacity animations only; portrait and landscape phones each
// get their own layout.
export const RIBBON_CSS = `
.rr-root{position:absolute;inset:0;overflow:hidden;background:#0a0b24;color:#f4f6ff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--coral:#ff4d6d;--cyan:#2af0ff;--gold:#ffd23a;--lime:#7cff4f;--violet:#9a6aff;--ink:#0a0b24;--glass:rgba(16,18,52,.86)}
.rr-root *{box-sizing:border-box}
.rr-stage{position:absolute;inset:0}
.rr-canvas,.rr-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.rr-overlay{pointer-events:none;z-index:2}
.rr-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;font-weight:400;letter-spacing:.01em}
.rr-slant{display:inline-block;transform:skewX(-9deg)}
.rr-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.rr-ui > *{pointer-events:auto}
.rr-glass{position:relative;background:linear-gradient(160deg,rgba(26,28,76,.9),rgba(10,11,36,.88));border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(122,140,255,.2),0 16px 30px -18px rgba(0,0,0,.9)}
.rr-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--coral),var(--gold) 45%,var(--cyan))}
.rr-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .85rem .42rem .55rem;font-weight:700;font-size:15px;line-height:1;border-radius:999px}
.rr-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:700;cursor:pointer;border-radius:16px;transition:transform .1s ease,box-shadow .1s ease;color:#fff;overflow:hidden}
.rr-btn:active{transform:translateY(3px)}
.rr-btn:focus-visible{outline:3px solid var(--cyan);outline-offset:3px}
.rr-btn:disabled{opacity:.45;cursor:default}
.rr-cta{background:linear-gradient(100deg,#ff4d6d 0%,#ff7a3a 52%,#ffb02a 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -6px 0 rgba(120,10,40,.4),0 6px 0 #9a1a3a,0 16px 30px -10px rgba(255,77,109,.75);text-shadow:0 2px 0 rgba(110,10,30,.45)}
.rr-cta:active{box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -3px 0 rgba(120,10,40,.4),0 3px 0 #9a1a3a}
.rr-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:rr-sweep 2.6s ease-in-out infinite}
@keyframes rr-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.rr-ghost{background:linear-gradient(180deg,#2a2e78,#1a1c52);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -4px 0 rgba(0,0,0,.25),0 4px 0 #0e0f34,0 10px 18px -12px rgba(0,0,0,.9)}
.rr-ghost:active{box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 -2px 0 rgba(0,0,0,.25),0 1px 0 #0e0f34}
/* the logo: RIBBON over a huge slanted RUSH, a looping ribbon underline */
.rr-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.84;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.6))}
.rr-logo .a,.rr-logo .b{font-family:var(--font-lilita),sans-serif;text-transform:uppercase;paint-order:stroke fill;transform:skewX(-10deg);animation:rr-in .7s cubic-bezier(.2,1.4,.4,1) both}
.rr-logo .a{font-size:clamp(34px,10vw,70px);letter-spacing:.08em;color:#e8fbff;-webkit-text-stroke:7px #0a0b24;text-shadow:0 5px 0 #0a0b24,0 0 24px rgba(42,240,255,.5)}
.rr-logo .b{font-size:clamp(72px,23vw,160px);background:linear-gradient(180deg,#fff2a8 0%,#ffd23a 30%,#ff7a3a 62%,#ff4d6d 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:0;filter:drop-shadow(0 6px 0 #0a0b24) drop-shadow(0 0 2px #0a0b24);animation-delay:.08s;margin-top:-.02em}
.rr-logo .ribbon{width:min(80%,440px);height:26px;margin-top:4px}
.rr-logo .ribbon path{stroke-dasharray:14 10;animation:rr-dash 1s linear infinite}
@keyframes rr-dash{to{stroke-dashoffset:-24}}
@keyframes rr-in{from{transform:skewX(-10deg) scale(.5);opacity:0}to{transform:skewX(-10deg);opacity:1}}
.rr-tag{margin-top:10px;font-weight:700;font-size:15px;color:#d8e4ff;text-shadow:0 2px 6px rgba(0,0,0,.75);text-align:center}
.rr-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top,0px) + 4.2rem) calc(var(--safe-right,0px) + 1rem) calc(var(--safe-bottom,0px) + 1rem) calc(var(--safe-left,0px) + 1rem);background:linear-gradient(180deg,rgba(10,11,36,.4),transparent 30%,transparent 52%,rgba(10,11,36,.82))}
.rr-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.rr-w{width:min(470px,100%)}
.rr-card{padding:14px 16px 12px}
.rr-kicker{display:inline-flex;align-items:center;gap:.35rem;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--cyan)}
.rr-heats{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}
.rr-heatchip{display:inline-flex;align-items:center;gap:3px;padding:3px 9px;border-radius:7px;transform:skewX(-9deg);font-size:11.5px;font-weight:700;background:rgba(122,140,255,.12);color:#c8d4ff;box-shadow:inset 0 0 0 1px rgba(122,140,255,.2)}
.rr-heatchip > *{transform:skewX(9deg)}
.rr-heatchip.done{background:rgba(124,255,79,.16);color:var(--lime)}
.rr-heatchip.now{background:var(--gold);color:#2a1a00;box-shadow:0 0 0 2px rgba(255,210,58,.35)}
.rr-heatchip.boss{box-shadow:inset 0 0 0 1px rgba(255,77,109,.7)}
.rr-prog{height:6px;margin-top:10px;border-radius:6px;background:rgba(122,140,255,.14);overflow:hidden}
.rr-prog i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--coral),var(--gold),var(--cyan))}
/* ---------------------------------------------------------------- HUD */
.rr-hud{position:absolute;inset:0;pointer-events:none}
.rr-hud > *{transition:opacity .35s ease}
.rr-hud.cine > *:not(.rr-keep){opacity:0;pointer-events:none}
.rr-tl{position:absolute;left:calc(var(--safe-left,0px) + 10px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;gap:6px;width:min(34vw,190px)}
.rr-stat{padding:8px 10px 7px;display:flex;flex-direction:column;gap:6px}
.rr-row{display:flex;align-items:center;gap:6px}
.rr-hb{position:relative;flex:1;height:10px;border-radius:3px;transform:skewX(-14deg);background:rgba(0,0,0,.45);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.rr-hb i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#7cff4f,#2af0ff);transition:width .2s ease}
.rr-hb i.low{background:linear-gradient(90deg,#ff3a4a,#ff8a4a);animation:rr-blink .6s steps(2) infinite}
@keyframes rr-blink{50%{opacity:.45}}
.rr-hearts{display:flex;gap:2px;flex-wrap:wrap}
.rr-powers{display:flex;gap:5px;flex-wrap:wrap}
.rr-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(10,11,36,.86)}
.rr-power .pring{position:absolute;inset:0;transform:rotate(-90deg)}
.rr-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(46vw,400px)}
.rr-obj{width:100%;padding:7px 12px 8px}
.rr-obj .t{font-size:12px;font-weight:700;color:#c8d4ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rr-obj .t b{color:var(--gold)}
.rr-obj .l{margin-top:1px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.rr-time{font-family:var(--font-lilita),sans-serif;font-size:26px;line-height:1;letter-spacing:.02em;font-variant-numeric:tabular-nums;transform:skewX(-8deg)}
.rr-target{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:#e8ecff;white-space:nowrap}
.rr-pos{font-family:var(--font-lilita),sans-serif;font-size:28px;line-height:1;transform:skewX(-8deg);color:#fff}
.rr-pos small{font-size:14px;color:#a8b4ff;margin-left:2px}
.rr-cps{display:flex;align-items:center;gap:4px;margin-top:6px}
.rr-cps i{flex:1;height:6px;border-radius:2px;transform:skewX(-20deg);background:rgba(122,140,255,.18)}
.rr-cps i.on{background:var(--lime);box-shadow:0 0 8px rgba(124,255,79,.6)}
.rr-cps i.next{background:var(--gold);animation:rr-blink .9s steps(2) infinite}
.rr-track{position:relative;height:4px;margin-top:6px;border-radius:2px;background:rgba(122,140,255,.16)}
.rr-track i{position:absolute;inset:0 auto 0 0;border-radius:2px;background:linear-gradient(90deg,var(--coral),var(--cyan))}
.rr-track b{position:absolute;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#fff;box-shadow:0 0 8px var(--cyan)}
.rr-chipline{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.rr-hint{padding:5px 11px;border-radius:999px;font-size:12.5px;font-weight:700;background:rgba(10,11,36,.88);box-shadow:inset 0 0 0 1px rgba(42,240,255,.45);color:var(--cyan);display:inline-flex;align-items:center;gap:5px}
.rr-hint.hot{color:#ff8a9a;box-shadow:inset 0 0 0 1px rgba(255,77,109,.65);animation:rr-blink .7s steps(2) infinite}
.rr-boss{display:flex;align-items:center;gap:7px;width:100%;padding:6px 10px;font-size:12.5px;font-weight:700}
.rr-boss .bar{flex:1;height:10px;border-radius:3px;transform:skewX(-14deg);background:rgba(0,0,0,.5);overflow:hidden}
.rr-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff3a4a,#ff7a3a,#ffd23a);transition:width .2s}
.rr-tr{position:absolute;right:calc(var(--safe-right,0px) + 58px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.rr-combo{font-family:var(--font-lilita),sans-serif;font-size:26px;color:var(--gold);-webkit-text-stroke:5px #0a0b24;paint-order:stroke fill;transform:skewX(-10deg);animation:rr-pop .35s cubic-bezier(.2,1.6,.4,1)}
@keyframes rr-pop{from{transform:skewX(-10deg) scale(.4)}to{transform:skewX(-10deg) scale(1)}}
.rr-stunt{font-family:var(--font-lilita),sans-serif;font-size:15px;color:#ff7ad8;-webkit-text-stroke:4px #0a0b24;paint-order:stroke fill}
/* the speedometer: an arc, the number, the nitro ring */
.rr-speedo{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom,0px) + 8px);width:150px;height:96px;pointer-events:none}
.rr-speedo svg{position:absolute;inset:0}
.rr-speedo .n{position:absolute;left:0;right:0;top:34px;text-align:center;line-height:.9}
.rr-speedo .n b{font-family:var(--font-lilita),sans-serif;font-size:34px;font-weight:400;font-variant-numeric:tabular-nums;text-shadow:0 2px 8px rgba(0,0,0,.8)}
.rr-speedo .n small{display:block;font-size:9px;font-weight:700;letter-spacing:.18em;color:#a8b4ff}
.rr-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px 30px rgba(255,40,70,.55);animation:rr-fade .5s ease-out forwards}
.rr-warp{position:absolute;inset:0;pointer-events:none;z-index:8;background:radial-gradient(circle,rgba(255,255,255,.96),rgba(200,240,255,.9) 40%,rgba(42,240,255,.6));animation:rr-warp .7s ease-out forwards}
@keyframes rr-warp{0%{opacity:0}25%{opacity:1}100%{opacity:0}}
@keyframes rr-fade{from{opacity:1}to{opacity:0}}
.rr-nitrofx{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 20px rgba(74,176,255,.32);animation:rr-blink .25s steps(2) infinite}
/* countdown */
.rr-count{position:absolute;left:0;right:0;top:40%;display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;z-index:9}
.rr-count b{font-family:var(--font-lilita),sans-serif;font-size:clamp(90px,26vw,190px);line-height:1;color:#fff;-webkit-text-stroke:10px #0a0b24;paint-order:stroke fill;transform:skewX(-10deg);text-shadow:0 8px 0 #0a0b24,0 0 50px rgba(42,240,255,.6)}
.rr-count b.go{background:linear-gradient(180deg,#d8ffb0,#7cff4f 55%,#22c46a);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:0;filter:drop-shadow(0 6px 0 #0a0b24) drop-shadow(0 0 3px #0a0b24)}
.rr-lights{display:flex;gap:10px;padding:8px 12px;border-radius:14px;background:rgba(10,11,36,.9);box-shadow:inset 0 0 0 1px rgba(122,140,255,.25)}
.rr-lights i{width:22px;height:22px;border-radius:50%;background:#2a1a24;box-shadow:inset 0 0 0 2px rgba(255,255,255,.1)}
.rr-lights i.r{background:#ff2a3a;box-shadow:0 0 16px #ff2a3a}
.rr-lights i.g{background:#7cff4f;box-shadow:0 0 16px #7cff4f}
/* steering pads */
.rr-steer{position:absolute;left:calc(var(--safe-left,0px) + 12px);bottom:calc(var(--safe-bottom,0px) + 16px);display:flex;gap:12px;pointer-events:none}
.rr-sp{position:relative;width:88px;height:104px;display:grid;place-items:center;border:0;border-radius:22px;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:linear-gradient(180deg,rgba(60,66,160,.78),rgba(20,22,64,.82));box-shadow:inset 0 2px 0 rgba(255,255,255,.3),inset 0 0 0 2px rgba(122,140,255,.35),0 6px 0 rgba(6,7,26,.9),0 14px 22px -10px rgba(0,0,0,.8);transition:transform .07s ease,box-shadow .07s ease}
.rr-sp.on{transform:translateY(4px) scale(.96);background:linear-gradient(180deg,rgba(42,240,255,.7),rgba(30,90,200,.8));box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 0 0 2px rgba(42,240,255,.8),0 2px 0 rgba(6,7,26,.9),0 0 26px rgba(42,240,255,.5)}
.rr-sp small{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.14em;white-space:nowrap;color:#d8e4ff;text-shadow:0 1px 3px #000}
/* right-hand buttons */
.rr-pad{position:absolute;right:calc(var(--safe-right,0px) + 12px);bottom:calc(var(--safe-bottom,0px) + 16px);width:250px;height:250px;pointer-events:none}
.rr-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1) 60%,color-mix(in srgb,var(--b1) 60%,#000));box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -5px 0 rgba(0,0,0,.28),0 5px 0 color-mix(in srgb,var(--b1) 40%,#000),0 12px 20px -10px rgba(0,0,0,.8);transition:transform .08s ease}
.rr-act.on{transform:translateY(4px) scale(.95)}
.rr-act.off{filter:grayscale(.8);opacity:.55}
.rr-act small{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.12em;white-space:nowrap;color:#d8e4ff;text-shadow:0 1px 3px #000}
.rr-act .cnt{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:99px;background:#fff;color:#0a0b24;font-size:12px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.rr-act .chg{position:absolute;inset:-6px;transform:rotate(-90deg)}
.rr-nitro{right:0;bottom:0;width:96px;height:96px;--b1:#2a7bff}
.rr-nitro.burn{box-shadow:0 0 0 4px rgba(74,176,255,.5),0 0 36px rgba(74,176,255,.8),inset 0 2px 0 rgba(255,255,255,.45)}
.rr-brake{right:112px;bottom:0;width:70px;height:70px;--b1:#e8453a}
.rr-gas{right:112px;bottom:0;width:76px;height:76px;--b1:#22c46a}
.rr-gas + .rr-brake{right:198px}
.rr-bomb{right:18px;bottom:122px;width:66px;height:66px}
.rr-fire{right:104px;bottom:96px;width:62px;height:62px;--b1:#ff3a5a}
.rr-swap{position:absolute;right:92px;bottom:178px;width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;pointer-events:auto;color:#fff;background:#2a2e78;box-shadow:0 3px 0 #0e0f34,inset 0 1px 0 rgba(255,255,255,.25)}
.rr-chips{position:absolute;right:calc(var(--safe-right,0px) + 12px);top:calc(var(--safe-top,0px) + 54px);display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:auto}
.rr-chip{border:0;padding:5px 10px;border-radius:7px;transform:skewX(-9deg);font-size:11px;font-weight:700;letter-spacing:.06em;color:#0a0b24;background:var(--cyan);box-shadow:0 3px 0 #0a7a8a;cursor:pointer}
.rr-chip.off{background:#4a4e88;color:#d8e4ff;box-shadow:0 3px 0 #23264a}
.rr-keys{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom,0px) + 110px);padding:7px 14px;font-size:12px;font-weight:700;color:#c8d4ff;white-space:nowrap}
@media (hover:hover) and (pointer:fine){.rr-pad{transform:scale(.82);transform-origin:bottom right}.rr-steer{transform:scale(.85);transform-origin:bottom left}}
/* ---------------------------------------------------------------- banners, toasts, sheets */
.rr-banner{position:absolute;left:0;right:0;top:20%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.rr-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,8.6vw,64px);line-height:1;color:var(--c,#ffd23a);-webkit-text-stroke:8px #0a0b24;paint-order:stroke fill;transform:skewX(-8deg);text-shadow:0 6px 0 #0a0b24,0 0 34px rgba(0,0,0,.4)}
.rr-sub{margin-top:10px;max-width:min(560px,92vw);padding:6px 14px;border-radius:999px;background:rgba(10,11,36,.9);font-weight:700;font-size:14.5px;color:#e8ecff;box-shadow:inset 0 0 0 1px rgba(122,140,255,.24)}
.rr-flag{position:relative;display:inline-block;padding:6px 30px 8px;background:linear-gradient(100deg,#ff4d6d,#9a6aff 55%,#2af0ff);border-radius:10px;transform:skewX(-10deg);box-shadow:0 6px 0 #0a0b24,0 16px 26px -10px rgba(0,0,0,.6)}
.rr-flag .rr-big{color:#fff;transform:none;-webkit-text-stroke:6px #0a0b24;text-shadow:0 4px 0 #0a0b24}
.rr-medal{display:flex;align-items:center;gap:10px;margin-top:10px;padding:6px 16px 6px 8px;border-radius:999px;background:rgba(10,11,36,.92);box-shadow:inset 0 0 0 1px rgba(255,210,58,.4);font-weight:700}
.rr-medal b{font-family:var(--font-lilita),sans-serif;font-size:22px;font-weight:400}
.rr-toast{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 112px);transform:translateX(-50%);padding:8px 16px;font-weight:700;font-size:14.5px;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis;z-index:9;pointer-events:none}
.rr-veil{position:absolute;inset:0;background:rgba(6,6,22,.62);z-index:20}
.rr-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right,0px) + 16px) calc(var(--safe-bottom,0px) + 16px) calc(var(--safe-left,0px) + 16px);background:linear-gradient(180deg,#1c1e5a,#0a0b24);border-radius:26px 26px 0 0;z-index:21;box-shadow:0 -20px 40px -10px rgba(0,0,0,.6)}
.rr-sheet::before{content:"";position:absolute;left:26px;right:26px;top:0;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--coral),var(--gold),var(--cyan))}
@media (min-width:760px){.rr-sheet{width:min(880px,94vw);margin:0 auto}}
.rr-scroll{overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding-bottom:6px}
.rr-item{display:flex;align-items:center;gap:12px;padding:10px 12px;margin-bottom:8px;border-radius:18px;background:rgba(122,140,255,.08);box-shadow:inset 0 0 0 1px rgba(122,140,255,.14)}
.rr-item.sel{background:rgba(42,240,255,.1);box-shadow:inset 0 0 0 2px rgba(42,240,255,.6)}
.rr-ic{flex-shrink:0;width:54px;height:54px;display:grid;place-items:center;border-radius:16px;background:rgba(0,0,0,.3)}
.rr-ic.wide{width:104px}
.rr-stats{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.rr-stats span{padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(122,140,255,.12);color:#c8d4ff}
.rr-tabs{display:flex;gap:5px;padding:5px;margin-bottom:10px;border-radius:16px;background:rgba(0,0,0,.3)}
.rr-tab{flex:1;border:0;padding:9px 8px;border-radius:12px;font-weight:700;font-size:14px;color:#c8d4ff;background:transparent;cursor:pointer}
.rr-tab.on{background:var(--cyan);color:#06222a;box-shadow:0 3px 0 #0a7a8a}
.rr-lv{display:flex;gap:3px;margin-top:5px}
.rr-lv i{width:14px;height:6px;border-radius:2px;transform:skewX(-18deg);background:rgba(122,140,255,.18)}
.rr-lv i.on{background:var(--lime)}
.rr-mtr{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;color:#c8d4ff}
.rr-mtr .m{width:44px;height:5px;border-radius:3px;background:rgba(122,140,255,.18);overflow:hidden}
.rr-mtr .m i{display:block;height:100%;background:linear-gradient(90deg,var(--coral),var(--gold))}
.rr-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:12px;border-radius:16px;background:rgba(122,140,255,.08);font-weight:700;font-size:14px;cursor:pointer}
.rr-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px}
.rr-world{position:relative;border-radius:18px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(122,140,255,.2)}
.rr-world canvas{display:block;width:100%;aspect-ratio:16/11}
.rr-world .lbl{position:absolute;left:0;right:0;bottom:0;padding:16px 10px 7px;background:linear-gradient(0deg,rgba(10,11,36,.95),transparent);font-weight:700;font-size:14px}
.rr-world.lock canvas{filter:grayscale(.85) brightness(.6)}
.rr-world.now{box-shadow:0 0 0 3px var(--cyan)}
.rr-help{display:flex;gap:10px;padding:10px 12px;border-radius:16px;background:rgba(122,140,255,.08)}
.rr-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top,0px) + 12px) calc(var(--safe-right,0px) + 12px) calc(var(--safe-bottom,0px) + 12px) calc(var(--safe-left,0px) + 12px);background:rgba(6,6,22,.74)}
.rr-tutcard{width:min(480px,100%);padding:18px}
.rr-tutbody{margin-top:8px;display:flex;flex-direction:column;gap:10px;font-size:15px;font-weight:600;color:#e8ecff}
.rr-demo{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;padding:12px 0 18px}
.rr-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 10px;border-radius:10px;background:#f4f6ff;color:#0a0b24;font-weight:700;box-shadow:0 4px 0 #8a94c8}
.rr-key.wide{min-width:80px}
.rr-dpad{position:relative;display:grid;place-items:center;width:60px;height:60px;border-radius:18px;color:#fff;background:var(--b1);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 4px 0 rgba(0,0,0,.4)}
.rr-dpad small{position:absolute;bottom:-17px;font-size:9.5px;font-weight:700;letter-spacing:.1em;white-space:nowrap}
.rr-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:12px}
.rr-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(122,140,255,.3)}
.rr-dotsrow i.on{background:var(--cyan);width:22px;border-radius:4px}
/* ---------------------------------------------------------------- phones */
@media (max-width:560px){
  .rr-tl{width:min(40vw,166px)}
  .rr-tc{top:calc(var(--safe-top,0px) + 92px);width:calc(100vw - 24px - var(--safe-left,0px) - var(--safe-right,0px))}
  .rr-tr{flex-direction:row;align-items:center;right:calc(var(--safe-right,0px) + 56px)}
  .rr-tr .rr-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .rr-chips{top:calc(var(--safe-top,0px) + 50px)}
  .rr-pad{transform:scale(.84);transform-origin:bottom right}
  .rr-steer{gap:8px}
  .rr-sp{width:74px;height:92px}
  .rr-speedo{bottom:calc(var(--safe-bottom,0px) + 186px);left:calc(var(--safe-left,0px) + 6px);transform:scale(.86);transform-origin:bottom left}
  .rr-banner{top:31%}
  .rr-count{top:44%}
  .rr-toast{top:calc(var(--safe-top,0px) + 206px)}
  .rr-home{padding-top:calc(var(--safe-top,0px) + 3.8rem)}
}
@media (orientation:landscape) and (max-height:500px){
  .rr-home{flex-direction:row;align-items:flex-end;justify-content:space-around;gap:16px;padding:calc(var(--safe-top,0px) + 3.9rem) calc(var(--safe-right,0px) + 1.2rem) calc(var(--safe-bottom,0px) + .7rem) calc(var(--safe-left,0px) + 1.2rem)}
  .rr-home > .rr-col:first-child{width:auto;flex:1;align-self:center}
  .rr-home > .rr-col:last-child{width:min(440px,52vw);gap:7px}
  .rr-home .rr-card{padding:8px 12px}
  .rr-home .rr-card h2,.rr-home .rr-card .rr-display{font-size:22px}
  .rr-home .rr-heats{flex-wrap:nowrap;overflow:hidden;margin-top:6px;gap:4px}
  .rr-home .rr-heatchip{padding:2px 7px;font-size:10.5px;white-space:nowrap}
  .rr-home .rr-cta{padding-top:9px;padding-bottom:9px}
  .rr-home .rr-cta .rr-display{font-size:22px}
  .rr-home .rr-ghost{flex-direction:row;padding-top:7px;padding-bottom:7px}
  .rr-tut{padding-top:calc(var(--safe-top,0px) + 58px);padding-bottom:calc(var(--safe-bottom,0px) + 8px)}
  .rr-tutcard{width:min(700px,100%);max-height:100%;overflow:auto;padding:10px 16px 12px}
  .rr-tutcard > .rr-display{margin-top:4px;font-size:22px}
  .rr-tutbody{display:flex;flex-direction:row;align-items:center;gap:16px;margin-top:4px}
  .rr-tutbody > .rr-demo{flex:0 0 auto;margin:0}
  .rr-tutbody > p{margin:0;font-size:13px;line-height:1.4}
  .rr-tutcard .rr-dotsrow{margin-top:6px}
  .rr-tutcard .rr-btn{padding-top:8px;padding-bottom:8px}
  .rr-logo .a{font-size:clamp(26px,5.6vw,50px)}
  .rr-logo .b{font-size:clamp(56px,13vw,112px)}
  .rr-card{padding:10px 14px}
  .rr-tc{width:min(40vw,360px)}
  .rr-tl{width:min(24vw,180px)}
  .rr-pad{transform:scale(.74);transform-origin:bottom right}
  .rr-steer{transform:scale(.8);transform-origin:bottom left}
  .rr-speedo{transform:translateX(-50%) scale(.8);transform-origin:bottom center;bottom:calc(var(--safe-bottom,0px) + 2px)}
  .rr-banner{top:14%}
  .rr-count{top:30%}
  .rr-count b{font-size:clamp(70px,16vw,130px)}
  .rr-toast{top:calc(var(--safe-top,0px) + 84px)}
  .rr-sheet{max-height:94%}
}
`;
