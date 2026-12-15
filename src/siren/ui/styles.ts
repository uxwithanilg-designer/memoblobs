// Siren Strike's interface: a 2026 "tactical glass" look — deep midnight glass panels with a thin red-to-blue light
// bar edge, Chakra Petch display type set italic for speed, a call-to-action button with a police light bar sweeping
// across it, and phone-first thumb controls (a floating steering stick on the left; NITRO, BOMB with a swap chip,
// BRAKE / DRIFT, FIRE when auto-fire is off and LOOK BACK on the right). Banners slam in for "Stage … started!" and
// every mission with no pages in between. Safe areas on every edge, no blur over the game, transform / opacity
// animations only. Portrait and landscape phones each get their own layout.
export const SIREN_CSS = `
.ss-root{position:absolute;inset:0;overflow:hidden;background:#070b1c;color:#eef3ff;font-family:var(--font-manrope),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--red:#ff2d4a;--blue:#2a7bff;--cyan:#38e8ff;--gold:#ffd23a;--ink:#070b1c}
.ss-root *{box-sizing:border-box}
.ss-stage{position:absolute;inset:0}
.ss-canvas,.ss-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.ss-overlay{pointer-events:none;z-index:2}
.ss-display{font-family:var(--font-chakra),var(--font-manrope),sans-serif;font-weight:700;font-style:italic;letter-spacing:.02em;text-transform:uppercase}
.ss-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.ss-ui > *{pointer-events:auto}
.ss-glass{position:relative;background:linear-gradient(160deg,rgba(18,26,56,.9),rgba(8,12,30,.84));border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(122,170,255,.16),0 16px 30px -18px rgba(0,0,0,.9)}
.ss-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--red),#ff8aa0 45%,#8ab8ff 55%,var(--blue))}
.ss-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.4rem .85rem .4rem .55rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.ss-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:16px;transition:transform .1s ease;color:#eef3ff;overflow:hidden}
.ss-btn:active{transform:translateY(2px) scale(.985)}
.ss-btn:focus-visible{outline:3px solid var(--cyan);outline-offset:3px}
.ss-btn:disabled{opacity:.45;cursor:default}
.ss-cta{color:#fff;background:linear-gradient(100deg,#c8102e 0%,#ff2d4a 30%,#3a2aff 70%,#1a5aff 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.28),0 14px 30px -12px rgba(255,45,74,.6),0 14px 34px -14px rgba(42,123,255,.7);text-shadow:0 2px 0 rgba(0,0,0,.35)}
.ss-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:ss-sweep 2.6s ease-in-out infinite}
@keyframes ss-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.ss-ghost{background:linear-gradient(170deg,rgba(28,38,78,.92),rgba(12,18,42,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(122,170,255,.22),0 10px 20px -14px rgba(0,0,0,.9)}
/* logo: SIREN over STRIKE with a flashing light bar */
.ss-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.84;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.65))}
.ss-logo .a,.ss-logo .b{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;paint-order:stroke fill;animation:ss-in .7s cubic-bezier(.2,1.4,.4,1) both}
.ss-logo .a{font-size:clamp(54px,16vw,118px);letter-spacing:.02em;color:#fff;-webkit-text-stroke:2px #0a1030;text-shadow:0 0 26px rgba(255,45,74,.75),0 5px 0 #ff2d4a,0 9px 0 #0a1030}
.ss-logo .b{margin-top:2px;font-size:clamp(40px,12vw,90px);letter-spacing:.14em;color:#cfe2ff;-webkit-text-stroke:2px #0a1030;text-shadow:0 0 26px rgba(42,123,255,.8),0 5px 0 #2a7bff,0 9px 0 #0a1030;animation-delay:.08s}
.ss-bar{display:flex;gap:6px;margin-top:12px;width:clamp(160px,46vw,300px);height:9px}
.ss-bar i{flex:1;border-radius:6px;background:var(--red);box-shadow:0 0 18px 2px rgba(255,45,74,.8);animation:ss-flash .5s steps(2) infinite}
.ss-bar i:nth-child(2){background:var(--blue);box-shadow:0 0 18px 2px rgba(42,123,255,.85);animation-delay:.25s}
@keyframes ss-flash{50%{opacity:.25;box-shadow:none}}
@keyframes ss-in{0%{transform:translateX(-30px) skewX(-12deg);opacity:0}100%{transform:none;opacity:1}}
.ss-tag{margin-top:14px;padding:5px 14px;border-radius:999px;background:rgba(8,12,30,.78);box-shadow:inset 0 0 0 1px rgba(122,170,255,.25);font-weight:800;font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:#cfe2ff}
.ss-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1rem) calc(var(--safe-left) + 1rem);background:radial-gradient(120% 60% at 50% 0%,rgba(7,11,28,.55),rgba(7,11,28,0) 60%),linear-gradient(0deg,rgba(7,11,28,.9) 0%,rgba(7,11,28,.25) 45%,rgba(7,11,28,0) 70%)}
.ss-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.ss-w{width:min(460px,100%)}
.ss-card{padding:14px 16px 13px}
.ss-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:linear-gradient(90deg,var(--red),var(--blue));color:#fff;font-weight:900;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase}
.ss-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.ss-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(122,170,255,.13);font-size:10.5px;font-weight:800;color:#cfe2ff}
.ss-z.now{background:var(--red);color:#fff;box-shadow:0 0 12px rgba(255,45,74,.6)}
.ss-z.done{opacity:.45;text-decoration:line-through}
.ss-z.boss{background:rgba(255,210,58,.16);color:var(--gold)}
.ss-prog{height:7px;border-radius:99px;background:rgba(122,170,255,.14);margin-top:10px;overflow:hidden}
.ss-prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--red),#ff8aa0,var(--cyan),var(--blue))}
/* HUD */
.ss-hud{position:absolute;inset:0;pointer-events:none}
.ss-hud > *{transition:opacity .35s ease}
.ss-hud.cine > *:not(.ss-keep){opacity:0}
.ss-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(38vw,210px)}
.ss-stat{display:flex;flex-direction:column;gap:5px;padding:8px 11px 9px}
.ss-row{display:flex;align-items:center;gap:7px}
.ss-hb{flex:1;height:9px;border-radius:99px;background:rgba(122,170,255,.14);overflow:hidden;transform:skewX(-14deg)}
.ss-hb i{display:block;height:100%;border-radius:2px;transition:width .2s}
.ss-hb.hp i{background:linear-gradient(90deg,#1a5aff,#38e8ff)}
.ss-hb.hp i.low{background:linear-gradient(90deg,#c8102e,#ff6a7a);animation:ss-blink .5s steps(2) infinite}
.ss-hb.nos i{background:linear-gradient(90deg,#00c896,#7affd8)}
.ss-hb.nos{height:6px}
@keyframes ss-blink{50%{opacity:.4}}
.ss-lives{display:flex;gap:2px}
.ss-powers{display:flex;gap:5px;flex-wrap:wrap}
.ss-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(8,12,30,.85);box-shadow:inset 0 0 0 1px rgba(122,170,255,.25)}
.ss-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.ss-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(50vw,430px)}
.ss-obj{width:100%;padding:7px 14px 9px;text-align:center}
.ss-obj .t{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:14px;letter-spacing:.03em;text-transform:uppercase;color:#fff;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ss-obj .t b{color:var(--cyan);font-weight:700}
.ss-obj .l{font-weight:800;font-size:12px;color:#cfe2ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ss-obj .bar{height:6px;border-radius:99px;background:rgba(122,170,255,.14);margin-top:5px;overflow:hidden}
.ss-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--red),var(--blue));transition:width .25s}
.ss-timer{display:inline-flex;align-items:center;gap:5px;padding:3px 11px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-weight:700;font-size:15px;background:rgba(8,12,30,.85);box-shadow:inset 0 0 0 1px rgba(255,210,58,.4);color:var(--gold)}
.ss-timer.hot{color:#fff;background:var(--red);animation:ss-blink .5s steps(2) infinite}
.ss-boss{display:flex;align-items:center;gap:7px;width:100%;padding:6px 12px}
.ss-boss span{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
.ss-boss .bar{flex:1;height:10px;border-radius:3px;background:rgba(255,45,74,.18);overflow:hidden;transform:skewX(-14deg)}
.ss-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff2d4a,#ffb02a);transition:width .2s}
.ss-boss.tgt .bar i{background:linear-gradient(90deg,#ff3ab0,#ffd23a)}
.ss-tr{position:absolute;right:calc(var(--safe-right) + 58px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.ss-combo{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:22px;color:var(--gold);text-shadow:0 0 14px rgba(255,210,58,.7),0 2px 0 #000;animation:ss-pop .3s ease-out}
@keyframes ss-pop{0%{transform:scale(1.6)}100%{transform:scale(1)}}
.ss-speed{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 10px);display:flex;align-items:baseline;gap:4px;padding:4px 14px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-style:italic;font-weight:700}
.ss-speed b{font-size:24px;line-height:1;color:#fff}
.ss-speed small{font-size:10px;letter-spacing:.14em;color:#8ab8ff}
.ss-speed.nos b{color:#7affd8;text-shadow:0 0 12px rgba(122,255,216,.8)}
.ss-carry{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:99px;font-weight:900;font-size:12.5px;background:rgba(58,255,138,.18);box-shadow:inset 0 0 0 1px rgba(58,255,138,.5);color:#bfffd8}
.ss-radio{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 190px);max-width:min(64vw,330px);padding:7px 12px 8px;font-size:12.5px;font-weight:700;line-height:1.3;color:#dfe8ff;border-radius:14px}
.ss-radio b{display:block;font-family:var(--font-chakra),sans-serif;font-style:italic;font-size:10px;letter-spacing:.16em;color:var(--cyan)}
/* thumb controls */
.ss-joy{position:absolute;left:0;bottom:0;width:48%;height:62%;pointer-events:auto;touch-action:none}
.ss-joy .base{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;background:radial-gradient(circle,rgba(122,170,255,.08),rgba(122,170,255,.22));box-shadow:inset 0 0 0 2px rgba(122,170,255,.45)}
.ss-joy .knob{position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#9ac0ff 55%,#2a5ad8);box-shadow:0 6px 16px rgba(0,0,0,.6),0 0 18px rgba(56,232,255,.5)}
.ss-joy .ghost{position:absolute;left:calc(var(--safe-left) + 40px);bottom:calc(var(--safe-bottom) + 40px);width:110px;height:110px;display:grid;place-items:center;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(122,170,255,.3);color:rgba(207,226,255,.65);font-size:10px;font-weight:900;letter-spacing:.14em}
.ss-joy .ghost span{position:absolute;bottom:-18px;white-space:nowrap}
.ss-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:250px;height:250px;pointer-events:none}
.ss-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff) 0%,var(--b1) 46%,color-mix(in srgb,var(--b1) 55%,#000) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.3),0 10px 22px -8px rgba(0,0,0,.8),0 0 22px -6px var(--b1);transition:transform .08s}
.ss-act.on{transform:scale(.92);filter:brightness(1.25)}
.ss-act.off{filter:grayscale(.8);opacity:.5}
.ss-act small{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:900;letter-spacing:.12em;white-space:nowrap;color:#dfe8ff;text-shadow:0 1px 3px #000}
.ss-act .cnt{position:absolute;top:-3px;right:-3px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:99px;background:#fff;color:#0a1030;font-size:12px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.ss-act .chg{position:absolute;inset:-4px;border-radius:50%;transform:rotate(-90deg)}
.ss-nitro{right:0;bottom:0;width:94px;height:94px}
.ss-brake{right:108px;bottom:0;width:70px;height:70px}
.ss-bomb{right:10px;bottom:118px;width:66px;height:66px}
.ss-fire{right:96px;bottom:92px;width:76px;height:76px}
.ss-swap{position:absolute;right:82px;bottom:176px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#fff;background:rgba(18,26,56,.92);box-shadow:inset 0 0 0 1.5px rgba(122,170,255,.45)}
.ss-look{position:absolute;right:180px;bottom:84px;width:46px;height:46px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#dfe8ff;background:rgba(18,26,56,.9);box-shadow:inset 0 0 0 1.5px rgba(122,170,255,.35)}
.ss-look.on{background:var(--blue)}
.ss-auto{position:absolute;right:136px;bottom:186px;padding:4px 9px;border-radius:99px;font-size:9.5px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#fff;background:linear-gradient(90deg,var(--red),var(--blue));box-shadow:0 4px 10px -4px rgba(0,0,0,.7)}
.ss-auto.off{background:rgba(18,26,56,.9);color:#cfe2ff;box-shadow:inset 0 0 0 1px rgba(122,170,255,.4)}
@media (hover:hover) and (pointer:fine){.ss-pad{transform:scale(.82);transform-origin:bottom right}}
.ss-keys{position:absolute;bottom:calc(var(--safe-bottom) + 54px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px;color:#dfe8ff}
/* banners, toasts */
.ss-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.ss-big{position:relative;font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;font-size:clamp(28px,8.6vw,64px);line-height:1;letter-spacing:.01em;color:var(--c,#fff);-webkit-text-stroke:2px #050816;paint-order:stroke fill;text-shadow:0 4px 0 #050816,0 0 32px color-mix(in srgb,var(--c,#fff) 60%,transparent)}
.ss-strip{position:absolute;left:50%;top:50%;width:min(100vw,760px);height:calc(100% + 26px);transform:translate(-50%,-50%) skewX(-14deg);background:linear-gradient(90deg,transparent,rgba(8,12,30,.82) 12%,rgba(8,12,30,.82) 88%,transparent);z-index:-1}
.ss-strip::before,.ss-strip::after{content:"";position:absolute;left:8%;right:8%;height:3px}
.ss-strip::before{top:0;background:linear-gradient(90deg,transparent,var(--red),transparent)}
.ss-strip::after{bottom:0;background:linear-gradient(90deg,transparent,var(--blue),transparent)}
.ss-sub{margin-top:16px;font-weight:800;font-size:13.5px;color:#eef3ff;padding:6px 16px;border-radius:99px;background:rgba(8,12,30,.88);box-shadow:inset 0 0 0 1px rgba(122,170,255,.3)}
.ss-shine{position:absolute;left:50%;top:50%;width:min(96vw,640px);height:3px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,#fff,transparent);animation:ss-shine .8s ease-out both;z-index:-1}
@keyframes ss-shine{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.ss-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.ss-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 30px rgba(255,45,74,.55);animation:ss-fl .5s ease-out forwards}
@keyframes ss-fl{0%{opacity:.95}100%{opacity:0}}
.ss-lightbar{position:absolute;left:0;right:0;top:0;height:3px;display:flex;pointer-events:none;z-index:8}
.ss-lightbar i{flex:1;background:var(--red);animation:ss-flash .5s steps(2) infinite}
.ss-lightbar i:nth-child(2){background:var(--blue);animation-delay:.25s}
/* sheets */
.ss-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#121a3a,#080c1e);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 -20px 40px rgba(0,0,0,.6);z-index:20;border-radius:24px 24px 0 0}
.ss-sheet::before{content:"";position:absolute;left:24px;right:24px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--red),var(--blue))}
@media (min-width:760px){.ss-sheet{width:min(880px,94vw);margin:0 auto}}
.ss-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.ss-scroll::-webkit-scrollbar{display:none}
.ss-veil{position:absolute;inset:0;background:rgba(3,6,18,.6);z-index:19}
.ss-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:14px;background:rgba(122,170,255,.1)}
.ss-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#cfe2ff;background:transparent;border:0;cursor:pointer;border-radius:10px}
.ss-tab.on{background:linear-gradient(90deg,var(--red),var(--blue));color:#fff;box-shadow:0 6px 14px -8px rgba(255,45,74,.8)}
.ss-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(122,170,255,.07);margin-top:8px;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(122,170,255,.14)}
.ss-item.sel{background:rgba(42,123,255,.16);box-shadow:inset 0 0 0 2px var(--blue)}
.ss-ic{display:grid;place-items:center;flex-shrink:0;width:52px;height:52px;border-radius:14px;background:rgba(8,12,30,.7);box-shadow:inset 0 0 0 1px rgba(122,170,255,.2)}
.ss-ic.wide{width:88px}
.ss-dots{display:flex;gap:3px;margin-top:5px}
.ss-dots i{width:14px;height:6px;border-radius:2px;background:rgba(122,170,255,.18);transform:skewX(-14deg)}
.ss-dots i.on{background:linear-gradient(90deg,var(--red),var(--blue))}
.ss-stats{display:flex;gap:5px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.ss-stats span{padding:1px 7px;border-radius:99px;background:rgba(122,170,255,.13);color:#cfe2ff}
.ss-meter{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:800;color:#8ab8ff;margin-top:3px}
.ss-meter .m{width:70px;height:5px;border-radius:3px;background:rgba(122,170,255,.15);overflow:hidden}
.ss-meter .m i{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--blue))}
.ss-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(255,45,74,.1);border-radius:16px;font-weight:800}
.ss-sub2{margin:14px 2px 2px;font-size:11px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--cyan)}
.ss-cities{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.ss-city{position:relative;aspect-ratio:16/11;overflow:hidden;border-radius:16px;background:#0a1030;box-shadow:0 8px 16px -10px rgba(0,0,0,.8),inset 0 0 0 1px rgba(122,170,255,.18)}
.ss-city canvas{position:absolute;inset:0;width:100%;height:100%}
.ss-city .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(5,8,22,.92),rgba(5,8,22,0));font-weight:800;font-size:13px}
.ss-city.lock{filter:grayscale(.85) brightness(.6)}
.ss-city.now{box-shadow:0 0 0 2px var(--red),0 0 22px -4px var(--red)}
.ss-help{display:flex;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(122,170,255,.07);line-height:1.4}
/* tutorial */
.ss-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(3,6,18,.72)}
.ss-tutcard{width:min(460px,100%);padding:18px}
.ss-tutbody{margin-top:10px;display:grid;gap:10px;font-size:14.5px;line-height:1.45;color:#dfe8ff}
.ss-demo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:14px;border-radius:16px;background:rgba(8,12,30,.7)}
.ss-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 10px;border-radius:10px;font-weight:900;font-size:14px;background:linear-gradient(180deg,#26325e,#141c3e);box-shadow:inset 0 -3px 0 rgba(0,0,0,.4),inset 0 0 0 1px rgba(122,170,255,.3)}
.ss-key.wide{min-width:70px}
.ss-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:5px}
.ss-dpad .dot{width:58px;height:58px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1) 50%,color-mix(in srgb,var(--b1) 55%,#000));box-shadow:0 0 18px -4px var(--b1)}
.ss-dpad small{font-size:9.5px;font-weight:900;letter-spacing:.12em;color:#cfe2ff}
.ss-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:12px}
.ss-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(122,170,255,.25)}
.ss-dotsrow i.on{width:22px;border-radius:5px;background:linear-gradient(90deg,var(--red),var(--blue))}
/* portrait phones */
@media (max-width:560px){
  .ss-tl{width:min(44vw,190px)}
  .ss-tc{top:calc(var(--safe-top) + 80px);width:calc(100vw - 24px - var(--safe-left) - var(--safe-right))}
  .ss-tr{flex-direction:row;align-items:center;right:calc(var(--safe-right) + 56px)}
  .ss-tr .ss-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .ss-combo{position:absolute;right:0;top:40px}
  .ss-obj .t{font-size:13px}
  .ss-pad{transform:scale(.9);transform-origin:bottom right}
  .ss-radio{bottom:calc(var(--safe-bottom) + 250px)}
  .ss-banner{top:30%}
  .ss-toast{top:calc(var(--safe-top) + 190px)}
  .ss-speed{bottom:calc(var(--safe-bottom) + 8px)}
  .ss-home{padding-top:calc(var(--safe-top) + 3.8rem)}
}
/* landscape phones: everything slimmer, the mission card narrower, controls lower */
@media (orientation:landscape) and (max-height:500px){
  .ss-home{flex-direction:row;align-items:center;justify-content:space-around;gap:16px;padding:calc(var(--safe-top) + 3.4rem) calc(var(--safe-right) + 1.2rem) calc(var(--safe-bottom) + .8rem) calc(var(--safe-left) + 1.2rem)}
  .ss-home > .ss-col:first-child{width:auto;flex:1}
  .ss-home > .ss-col:last-child{width:min(440px,52vw)}
  .ss-logo .a{font-size:clamp(44px,9vw,84px)}
  .ss-logo .b{font-size:clamp(32px,6.6vw,62px)}
  .ss-card{padding:10px 14px}
  .ss-zs{display:none}
  .ss-tc{width:min(40vw,380px)}
  .ss-tl{width:min(26vw,200px)}
  .ss-pad{transform:scale(.78);transform-origin:bottom right}
  .ss-joy{height:80%;width:42%}
  .ss-radio{bottom:calc(var(--safe-bottom) + 12px);left:calc(var(--safe-left) + 180px);max-width:32vw}
  .ss-banner{top:16%}
  .ss-big{font-size:clamp(26px,5.6vw,52px)}
  .ss-toast{top:calc(var(--safe-top) + 96px)}
  .ss-sheet{max-height:94%}
  .ss-keys{display:none}
  .ss-tag{white-space:nowrap;font-size:10px;letter-spacing:.16em}
  .ss-speed{bottom:calc(var(--safe-bottom) + 6px)}
}
`;
