// Cliffhanger Coach's interface: a 2026 "sunny toy" look — soft deep-teal glass panels with a warm sunset edge, chunky
// candy buttons with a thick pressed-in base, Lilita One display type, and phone-first controls like a real coach cab:
// a big steering wheel on the left you turn with your thumb, GAS and BRAKE pedals on the right, a horn, the bomb with
// a swap chip, FIRE when auto-fire is off. Banners say "Stage … started!" and every leg with no pages in between. Safe
// areas on every edge, no blur over the game, transform / opacity animations only; portrait and landscape phones each
// get their own layout.
export const COACH_CSS = `
.cc-root{position:absolute;inset:0;overflow:hidden;background:#0b2230;color:#f4fbff;font-family:var(--font-fredoka),var(--font-manrope),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--coral:#ff6b4a;--sun:#ffd23a;--mint:#3affb0;--sky:#38c8ff;--ink:#0b2230;--teal:#0f3a4c}
.cc-root *{box-sizing:border-box}
.cc-stage{position:absolute;inset:0}
.cc-canvas,.cc-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.cc-overlay{pointer-events:none;z-index:2}
.cc-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;font-weight:400;letter-spacing:.01em}
.cc-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.cc-ui > *{pointer-events:auto}
.cc-glass{position:relative;background:linear-gradient(165deg,rgba(16,58,76,.92),rgba(8,30,42,.88));border-radius:20px;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 1px rgba(140,230,255,.16),0 16px 30px -18px rgba(0,0,0,.85)}
.cc-glass.edge::before{content:"";position:absolute;left:16px;right:16px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--coral),var(--sun) 50%,var(--mint))}
.cc-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .85rem .42rem .55rem;font-weight:700;font-size:15px;line-height:1;border-radius:999px}
.cc-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:700;cursor:pointer;border-radius:18px;transition:transform .1s ease,box-shadow .1s ease;color:#fff;overflow:hidden}
.cc-btn:active{transform:translateY(3px)}
.cc-btn:focus-visible{outline:3px solid var(--sun);outline-offset:3px}
.cc-btn:disabled{opacity:.45;cursor:default}
.cc-cta{background:linear-gradient(180deg,#ffb04a 0%,#ff6b4a 55%,#f0453a 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.55),inset 0 -6px 0 rgba(150,30,20,.45),0 6px 0 #a8321e,0 16px 28px -10px rgba(255,107,74,.7);text-shadow:0 2px 0 rgba(120,30,10,.45)}
.cc-cta:active{box-shadow:inset 0 2px 0 rgba(255,255,255,.55),inset 0 -3px 0 rgba(150,30,20,.45),0 3px 0 #a8321e,0 10px 20px -10px rgba(255,107,74,.7)}
.cc-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.5) 50%,transparent 70%);transform:translateX(-120%);animation:cc-sweep 2.8s ease-in-out infinite}
@keyframes cc-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.cc-ghost{background:linear-gradient(180deg,#1d5a72,#123e52);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -4px 0 rgba(0,0,0,.25),0 4px 0 #0a2836,0 10px 18px -12px rgba(0,0,0,.9)}
.cc-ghost:active{box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -2px 0 rgba(0,0,0,.25),0 1px 0 #0a2836}
/* the logo: CLIFFHANGER over a chunky COACH with a ticket stripe */
.cc-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.86;text-align:center;filter:drop-shadow(0 14px 20px rgba(0,0,0,.55))}
.cc-logo .a,.cc-logo .b{font-family:var(--font-lilita),sans-serif;text-transform:uppercase;paint-order:stroke fill;animation:cc-in .7s cubic-bezier(.2,1.4,.4,1) both}
.cc-logo .a{font-size:clamp(34px,10vw,72px);letter-spacing:.03em;color:#fff7e0;-webkit-text-stroke:7px #0b2230;text-shadow:0 5px 0 #0b2230}
.cc-logo .b{font-size:clamp(66px,21vw,150px);color:var(--sun);-webkit-text-stroke:9px #0b2230;text-shadow:0 7px 0 #ff6b4a,0 12px 0 #0b2230;animation-delay:.08s;margin-top:-.04em}
.cc-logo .road{position:relative;width:min(78%,420px);height:12px;margin-top:10px;border-radius:6px;background:#2a3540;box-shadow:inset 0 0 0 3px #0b2230,0 4px 0 #0b2230;overflow:hidden}
.cc-logo .road::before{content:"";position:absolute;left:0;right:0;top:4px;height:4px;background:repeating-linear-gradient(90deg,var(--sun) 0 18px,transparent 18px 34px);animation:cc-dash 1s linear infinite}
@keyframes cc-dash{to{transform:translateX(-34px)}}
@keyframes cc-in{from{transform:scale(.5) rotate(-6deg);opacity:0}to{transform:none;opacity:1}}
.cc-tag{margin-top:12px;font-weight:700;font-size:15px;color:#d8f4ff;text-shadow:0 2px 6px rgba(0,0,0,.7);text-align:center}
.cc-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top,0px) + 4.2rem) calc(var(--safe-right,0px) + 1rem) calc(var(--safe-bottom,0px) + 1rem) calc(var(--safe-left,0px) + 1rem);background:linear-gradient(180deg,rgba(8,30,42,.35),transparent 30%,transparent 55%,rgba(8,30,42,.75))}
.cc-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.cc-w{width:min(460px,100%)}
.cc-card{padding:14px 16px 12px}
.cc-kicker{display:inline-flex;align-items:center;gap:.35rem;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--mint)}
.cc-legs{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}
.cc-leg{display:inline-flex;align-items:center;gap:3px;padding:3px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:rgba(140,230,255,.1);color:#bfe6f5;box-shadow:inset 0 0 0 1px rgba(140,230,255,.16)}
.cc-leg.done{background:rgba(58,255,176,.16);color:var(--mint)}
.cc-leg.now{background:var(--sun);color:#3a2400;box-shadow:0 0 0 2px rgba(255,210,58,.35)}
.cc-leg.boss{box-shadow:inset 0 0 0 1px rgba(255,90,106,.6)}
.cc-prog{height:6px;margin-top:10px;border-radius:6px;background:rgba(140,230,255,.12);overflow:hidden}
.cc-prog i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--coral),var(--sun))}
/* ---------------------------------------------------------------- HUD */
.cc-hud{position:absolute;inset:0;pointer-events:none}
.cc-hud > *{transition:opacity .35s ease}
.cc-hud.cine > *:not(.cc-keep){opacity:0;pointer-events:none}
.cc-tl{position:absolute;left:calc(var(--safe-left,0px) + 10px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;gap:6px;width:min(36vw,200px)}
.cc-stat{padding:8px 10px 7px;display:flex;flex-direction:column;gap:6px}
.cc-row{display:flex;align-items:center;gap:6px}
.cc-hb{position:relative;flex:1;height:10px;border-radius:6px;background:rgba(0,0,0,.4);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.cc-hb i{position:absolute;inset:0 auto 0 0;border-radius:6px;background:linear-gradient(90deg,#3affb0,#38c8ff);transition:width .2s ease}
.cc-hb i.low{background:linear-gradient(90deg,#ff3a4a,#ff8a4a);animation:cc-blink .6s steps(2) infinite}
@keyframes cc-blink{50%{opacity:.45}}
.cc-hearts{display:flex;gap:2px;flex-wrap:wrap}
.cc-drops{display:flex;gap:3px;align-items:center;font-size:10.5px;font-weight:700;color:#bfe6f5}
.cc-drops i{width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,.14);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3)}
.cc-drops i.on{background:#ff4a5a;box-shadow:0 0 8px rgba(255,74,90,.8)}
.cc-powers{display:flex;gap:5px;flex-wrap:wrap}
.cc-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(8,30,42,.85)}
.cc-power .pring{position:absolute;inset:0;transform:rotate(-90deg)}
.cc-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(48vw,420px)}
.cc-obj{width:100%;padding:8px 12px 9px}
.cc-obj .t{font-size:12.5px;font-weight:700;color:#d8f4ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-obj .t b{color:var(--sun)}
.cc-obj .l{margin-top:2px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:15px;font-weight:700}
.cc-dots{display:flex;align-items:center;gap:4px;margin-top:6px}
.cc-dots i{flex:1;height:7px;border-radius:4px;background:rgba(140,230,255,.16)}
.cc-dots i.on{background:var(--mint)}
.cc-dots i.next{background:var(--sun);animation:cc-blink .9s steps(2) infinite}
.cc-chipline{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.cc-hint{padding:5px 11px;border-radius:999px;font-size:12.5px;font-weight:700;background:rgba(8,30,42,.86);box-shadow:inset 0 0 0 1px rgba(58,255,176,.4);color:var(--mint);display:inline-flex;align-items:center;gap:5px}
.cc-hint.warm{color:var(--sun);box-shadow:inset 0 0 0 1px rgba(255,210,58,.45)}
.cc-hint.hot{color:#ff8a9a;box-shadow:inset 0 0 0 1px rgba(255,90,106,.6)}
.cc-boss{display:flex;align-items:center;gap:7px;width:100%;padding:6px 10px;font-size:12.5px;font-weight:700}
.cc-boss .bar{flex:1;height:9px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden}
.cc-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff3a4a,#ffb04a);transition:width .2s}
.cc-tr{position:absolute;right:calc(var(--safe-right,0px) + 58px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.cc-combo{font-family:var(--font-lilita),sans-serif;font-size:26px;color:var(--sun);-webkit-text-stroke:5px #0b2230;paint-order:stroke fill;animation:cc-in .35s cubic-bezier(.2,1.6,.4,1)}
.cc-meter{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom,0px) + 14px);display:flex;align-items:center;gap:8px;padding:6px 12px 6px 8px}
.cc-meter .spd{display:flex;flex-direction:column;align-items:center;line-height:.9;min-width:46px}
.cc-meter .spd b{font-family:var(--font-lilita),sans-serif;font-size:26px;font-weight:400}
.cc-meter .spd small{font-size:9px;font-weight:700;letter-spacing:.14em;color:#9fd8ee}
.cc-calm{display:flex;flex-direction:column;gap:3px;min-width:96px}
.cc-calm small{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.cc-calm .m{height:8px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden}
.cc-calm .m i{display:block;height:100%;border-radius:5px;transition:width .12s linear,background .2s}
.cc-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px 30px rgba(255,40,60,.55);animation:cc-fade .5s ease-out forwards}
@keyframes cc-fade{from{opacity:1}to{opacity:0}}
.cc-timer{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:999px;background:rgba(8,30,42,.86);font-weight:700;font-size:15px;color:#fff}
.cc-timer.hot{color:#ff8a9a;animation:cc-blink .6s steps(2) infinite}
/* the steering wheel */
.cc-wheel{position:absolute;left:calc(var(--safe-left,0px) + 12px);bottom:calc(var(--safe-bottom,0px) + 14px);width:156px;height:156px;pointer-events:auto;touch-action:none;border-radius:50%}
.cc-wheel .w{position:absolute;inset:0;transition:none}
.cc-wheel .w.free{transition:transform .35s cubic-bezier(.3,1.5,.5,1)}
.cc-wheel small{position:absolute;left:50%;bottom:-16px;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.14em;color:#d8f4ff;text-shadow:0 1px 3px #000;white-space:nowrap}
/* pedals and buttons */
.cc-pad{position:absolute;right:calc(var(--safe-right,0px) + 12px);bottom:calc(var(--safe-bottom,0px) + 14px);width:236px;height:236px;pointer-events:none}
.cc-pedal{position:absolute;bottom:0;display:grid;place-items:center;border:0;border-radius:18px 18px 22px 22px;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:linear-gradient(180deg,color-mix(in srgb,var(--b1) 60%,#fff) 0%,var(--b1) 45%,color-mix(in srgb,var(--b1) 70%,#000) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -6px 0 rgba(0,0,0,.28),0 6px 0 color-mix(in srgb,var(--b1) 45%,#000),0 14px 22px -10px rgba(0,0,0,.8);transition:transform .08s ease,box-shadow .08s ease}
.cc-pedal::before{content:"";position:absolute;left:14%;right:14%;top:18%;bottom:22%;border-radius:10px;background:repeating-linear-gradient(180deg,rgba(0,0,0,.18) 0 4px,transparent 4px 10px)}
.cc-pedal svg{position:relative}
.cc-pedal.on{transform:translateY(5px) perspective(300px) rotateX(14deg);box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -3px 0 rgba(0,0,0,.28),0 1px 0 color-mix(in srgb,var(--b1) 45%,#000)}
.cc-pedal small{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.14em;white-space:nowrap;color:#d8f4ff;text-shadow:0 1px 3px #000}
.cc-gas{right:0;width:80px;height:126px;--b1:#22c46a}
.cc-brake{right:92px;width:80px;height:92px;--b1:#e8453a}
.cc-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1) 60%,color-mix(in srgb,var(--b1) 65%,#000));box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -5px 0 rgba(0,0,0,.28),0 5px 0 color-mix(in srgb,var(--b1) 45%,#000),0 12px 20px -10px rgba(0,0,0,.8);transition:transform .08s ease}
.cc-act.on{transform:translateY(4px) scale(.95)}
.cc-act.off{filter:grayscale(.8);opacity:.55}
.cc-act small{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:700;letter-spacing:.12em;white-space:nowrap;color:#d8f4ff;text-shadow:0 1px 3px #000}
.cc-act .cnt{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:99px;background:#fff;color:#0b2230;font-size:12px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.cc-act .chg{position:absolute;inset:-5px;transform:rotate(-90deg)}
.cc-bomb{right:100px;bottom:122px;width:66px;height:66px}
.cc-horn{right:12px;bottom:150px;width:54px;height:54px;--b1:#ffb02a}
.cc-fire{right:178px;bottom:112px;width:62px;height:62px;--b1:#ff3a5a}
.cc-swap{position:absolute;right:170px;bottom:188px;width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:50%;pointer-events:auto;color:#fff;background:#1d5a72;box-shadow:0 3px 0 #0a2836,inset 0 1px 0 rgba(255,255,255,.25)}
.cc-chips{position:absolute;right:calc(var(--safe-right,0px) + 12px);top:calc(var(--safe-top,0px) + 54px);display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:auto}
.cc-chip{border:0;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.06em;color:#0b2230;background:var(--mint);box-shadow:0 3px 0 #0f7a52;cursor:pointer}
.cc-chip.off{background:#4a6a78;color:#d8f4ff;box-shadow:0 3px 0 #233a44}
.cc-keys{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom,0px) + 70px);padding:7px 14px;font-size:12px;font-weight:700;color:#bfe6f5;white-space:nowrap}
@media (hover:hover) and (pointer:fine){.cc-pad{transform:scale(.82);transform-origin:bottom right}.cc-wheel{transform:scale(.85);transform-origin:bottom left}}
/* ---------------------------------------------------------------- banners, toasts, sheets */
.cc-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.cc-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,8.4vw,64px);line-height:1;color:var(--c,#ffd23a);-webkit-text-stroke:8px #0b2230;paint-order:stroke fill;text-shadow:0 6px 0 #0b2230,0 0 30px rgba(0,0,0,.4)}
.cc-sub{margin-top:10px;max-width:min(560px,92vw);padding:6px 14px;border-radius:999px;background:rgba(8,30,42,.86);font-weight:700;font-size:14.5px;color:#e6f8ff;box-shadow:inset 0 0 0 1px rgba(140,230,255,.2)}
.cc-ticket{position:relative;display:inline-block;padding:6px 26px 8px;background:linear-gradient(180deg,#fff7e0,#ffe4b0);border-radius:12px;box-shadow:0 6px 0 #0b2230,0 16px 26px -10px rgba(0,0,0,.6)}
.cc-ticket::before,.cc-ticket::after{content:"";position:absolute;top:50%;width:18px;height:18px;margin-top:-9px;border-radius:50%;background:#0b2230}
.cc-ticket::before{left:-9px}.cc-ticket::after{right:-9px}
.cc-ticket .cc-big{-webkit-text-stroke:6px #0b2230;text-shadow:0 4px 0 #0b2230}
.cc-toast{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 108px);transform:translateX(-50%);padding:8px 16px;font-weight:700;font-size:14.5px;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis;z-index:9;pointer-events:none}
.cc-veil{position:absolute;inset:0;background:rgba(4,16,24,.6);z-index:20}
.cc-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right,0px) + 16px) calc(var(--safe-bottom,0px) + 16px) calc(var(--safe-left,0px) + 16px);background:linear-gradient(180deg,#123e52,#0b2230);border-radius:26px 26px 0 0;z-index:21;box-shadow:0 -20px 40px -10px rgba(0,0,0,.6)}
.cc-sheet::before{content:"";position:absolute;left:26px;right:26px;top:0;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--coral),var(--sun),var(--mint))}
@media (min-width:760px){.cc-sheet{width:min(880px,94vw);margin:0 auto}}
.cc-scroll{overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding-bottom:6px}
.cc-item{display:flex;align-items:center;gap:12px;padding:10px 12px;margin-bottom:8px;border-radius:18px;background:rgba(140,230,255,.07);box-shadow:inset 0 0 0 1px rgba(140,230,255,.12)}
.cc-item.sel{background:rgba(255,210,58,.12);box-shadow:inset 0 0 0 2px rgba(255,210,58,.6)}
.cc-ic{flex-shrink:0;width:54px;height:54px;display:grid;place-items:center;border-radius:16px;background:rgba(0,0,0,.25)}
.cc-ic.wide{width:96px}
.cc-stats{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.cc-stats span{padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(140,230,255,.1);color:#bfe6f5}
.cc-tabs{display:flex;gap:5px;padding:5px;margin-bottom:10px;border-radius:16px;background:rgba(0,0,0,.25)}
.cc-tab{flex:1;border:0;padding:9px 8px;border-radius:12px;font-weight:700;font-size:14px;color:#bfe6f5;background:transparent;cursor:pointer}
.cc-tab.on{background:var(--sun);color:#3a2400;box-shadow:0 3px 0 #b8901a}
.cc-lv{display:flex;gap:3px;margin-top:5px}
.cc-lv i{width:14px;height:6px;border-radius:3px;background:rgba(140,230,255,.15)}
.cc-lv i.on{background:var(--mint)}
.cc-mtr{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;color:#bfe6f5}
.cc-mtr .m{width:44px;height:5px;border-radius:3px;background:rgba(140,230,255,.15);overflow:hidden}
.cc-mtr .m i{display:block;height:100%;background:var(--sun)}
.cc-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:12px;border-radius:16px;background:rgba(140,230,255,.07);font-weight:700;font-size:14px;cursor:pointer}
.cc-regions{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px}
.cc-region{position:relative;border-radius:18px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(140,230,255,.16)}
.cc-region canvas{display:block;width:100%;aspect-ratio:16/11}
.cc-region .lbl{position:absolute;left:0;right:0;bottom:0;padding:16px 10px 7px;background:linear-gradient(0deg,rgba(8,30,42,.95),transparent);font-weight:700;font-size:14px}
.cc-region.lock canvas{filter:grayscale(.85) brightness(.6)}
.cc-region.now{box-shadow:0 0 0 3px var(--sun)}
.cc-help{display:flex;gap:10px;padding:10px 12px;border-radius:16px;background:rgba(140,230,255,.07)}
.cc-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top,0px) + 12px) calc(var(--safe-right,0px) + 12px) calc(var(--safe-bottom,0px) + 12px) calc(var(--safe-left,0px) + 12px);background:rgba(4,16,24,.72)}
.cc-tutcard{width:min(480px,100%);padding:18px}
.cc-tutbody{margin-top:8px;display:flex;flex-direction:column;gap:10px;font-size:15px;font-weight:600;color:#e6f8ff}
.cc-demo{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;padding:12px 0 18px}
.cc-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 10px;border-radius:10px;background:#f4fbff;color:#0b2230;font-weight:700;box-shadow:0 4px 0 #8ab0c0}
.cc-key.wide{min-width:80px}
.cc-dpad{position:relative;display:grid;place-items:center;width:60px;height:60px;border-radius:18px;color:#fff;background:var(--b1);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 4px 0 rgba(0,0,0,.4)}
.cc-dpad small{position:absolute;bottom:-17px;font-size:9.5px;font-weight:700;letter-spacing:.1em;white-space:nowrap}
.cc-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:12px}
.cc-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(140,230,255,.25)}
.cc-dotsrow i.on{background:var(--sun);width:22px;border-radius:4px}
/* ---------------------------------------------------------------- phones */
@media (max-width:560px){
  .cc-tl{width:min(40vw,170px)}
  .cc-tc{top:calc(var(--safe-top,0px) + 92px);width:calc(100vw - 24px - var(--safe-left,0px) - var(--safe-right,0px))}
  .cc-tr{flex-direction:row;align-items:center;right:calc(var(--safe-right,0px) + 56px)}
  .cc-tr .cc-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .cc-chips{top:calc(var(--safe-top,0px) + 50px)}
  .cc-pad{transform:scale(.86);transform-origin:bottom right}
  .cc-wheel{width:138px;height:138px}
  .cc-meter{bottom:calc(var(--safe-bottom,0px) + 182px);left:calc(var(--safe-left,0px) + 12px);transform:none}
  .cc-banner{top:30%}
  .cc-toast{top:calc(var(--safe-top,0px) + 196px)}
  .cc-home{padding-top:calc(var(--safe-top,0px) + 3.8rem)}
}
@media (orientation:landscape) and (max-height:500px){
  .cc-home{flex-direction:row;align-items:center;justify-content:space-around;gap:16px;padding:calc(var(--safe-top,0px) + 3.2rem) calc(var(--safe-right,0px) + 1.2rem) calc(var(--safe-bottom,0px) + .8rem) calc(var(--safe-left,0px) + 1.2rem)}
  .cc-home > .cc-col:first-child{width:auto;flex:1}
  .cc-home > .cc-col:last-child{width:min(430px,52vw)}
  .cc-logo .a{font-size:clamp(28px,6vw,52px)}
  .cc-logo .b{font-size:clamp(52px,12vw,104px)}
  .cc-card{padding:10px 14px}
  .cc-tc{width:min(40vw,380px)}
  .cc-tl{width:min(24vw,190px)}
  .cc-pad{transform:scale(.74);transform-origin:bottom right}
  .cc-wheel{transform:scale(.8);transform-origin:bottom left}
  .cc-banner{top:16%}
  .cc-toast{top:calc(var(--safe-top,0px) + 84px)}
  .cc-sheet{max-height:94%}
  .cc-meter{bottom:calc(var(--safe-bottom,0px) + 8px)}
}
`;
