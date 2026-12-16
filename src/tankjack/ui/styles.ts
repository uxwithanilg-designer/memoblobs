// Tankjack City's interface: a 2026 "heist glass" look — warm graphite glass panels with a hazard-stripe edge in heist
// orange and acid lime, a chunky italic display type, a call-to-action button with a light sweep, and phone-first thumb
// controls (a floating stick on the left; on foot JUMP, SPRINT and HOP IN, in a ride BRAKE / DRIFT, NITRO and HOP OUT,
// plus BOMB with a swap chip, FIRE when auto-fire is off and LOOK BACK on the right). Wanted stars glow under the coins.
// Banners slam in for "Stage … started!" and every job with no pages in between. Safe areas on every edge, no blur over
// the game, transform / opacity animations only. Portrait and landscape phones each get their own layout.
export const TJ_CSS = `
.tj-root{position:absolute;inset:0;overflow:hidden;background:#0d0c0b;color:#fbf6f0;font-family:var(--font-manrope),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--red:#ff5a1f;--blue:#9dff3a;--cyan:#ffe14a;--gold:#ffd23a;--ink:#0d0c0b}
.tj-root *{box-sizing:border-box}
.tj-stage{position:absolute;inset:0}
.tj-canvas,.tj-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.tj-overlay{pointer-events:none;z-index:2}
.tj-display{font-family:var(--font-chakra),var(--font-manrope),sans-serif;font-weight:700;font-style:italic;letter-spacing:.02em;text-transform:uppercase}
.tj-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.tj-ui > *{pointer-events:auto}
.tj-glass{position:relative;background:linear-gradient(160deg,rgba(34,30,27,.9),rgba(13,12,11,.84));border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,196,140,.16),0 16px 30px -18px rgba(0,0,0,.9)}
.tj-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--red),#ff8aa0 45%,#ffb27a 55%,var(--blue))}
.tj-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.4rem .85rem .4rem .55rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.tj-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:16px;transition:transform .1s ease;color:#fbf6f0;overflow:hidden}
.tj-btn:active{transform:translateY(2px) scale(.985)}
.tj-btn:focus-visible{outline:3px solid var(--cyan);outline-offset:3px}
.tj-btn:disabled{opacity:.45;cursor:default}
.tj-cta{color:#fff;background:linear-gradient(100deg,#e8400f 0%,#ff6a1f 38%,#ffb02a 70%,#ffd23a 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.28),0 14px 30px -12px rgba(255,90,31,.6),0 14px 34px -14px rgba(157,255,58,.7);text-shadow:0 2px 0 rgba(0,0,0,.35)}
.tj-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:tj-sweep 2.6s ease-in-out infinite}
@keyframes tj-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.tj-ghost{background:linear-gradient(170deg,rgba(46,40,35,.92),rgba(20,18,16,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,196,140,.22),0 10px 20px -14px rgba(0,0,0,.9)}
/* logo: TANKJACK over CITY with a sliding hazard stripe */
.tj-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.84;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.65))}
.tj-logo .a,.tj-logo .b{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;paint-order:stroke fill;animation:tj-in .7s cubic-bezier(.2,1.4,.4,1) both}
.tj-logo .a{font-size:clamp(46px,13.5vw,108px);letter-spacing:.01em;color:#fff;-webkit-text-stroke:2px #140f0b;text-shadow:0 0 26px rgba(255,90,31,.75),0 5px 0 #ff5a1f,0 9px 0 #140f0b}
.tj-logo .b{margin-top:4px;font-size:clamp(34px,10vw,78px);letter-spacing:.42em;padding-left:.42em;color:#c6ff3a;-webkit-text-stroke:2px #140f0b;text-shadow:0 0 26px rgba(157,255,58,.7),0 5px 0 #4a7a12,0 9px 0 #140f0b;animation-delay:.08s}
.tj-bar{margin-top:12px;width:clamp(170px,48vw,320px);height:10px;border-radius:5px;background:repeating-linear-gradient(-45deg,#ffd23a 0 12px,#140f0b 12px 24px);background-size:34px 34px;box-shadow:0 0 18px rgba(255,210,58,.45),inset 0 0 0 1.5px #140f0b;animation:tj-hz 1.2s linear infinite}
@keyframes tj-hz{to{background-position:34px 0}}
@keyframes tj-flash{50%{opacity:.25;box-shadow:none}}
@keyframes tj-in{0%{transform:translateX(-30px) skewX(-12deg);opacity:0}100%{transform:none;opacity:1}}
.tj-tag{margin-top:14px;padding:5px 14px;border-radius:999px;background:rgba(13,12,11,.78);box-shadow:inset 0 0 0 1px rgba(255,196,140,.25);font-weight:800;font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:#f2e4d4}
.tj-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1rem) calc(var(--safe-left) + 1rem);background:radial-gradient(120% 60% at 50% 0%,rgba(7,11,28,.55),rgba(7,11,28,0) 60%),linear-gradient(0deg,rgba(7,11,28,.9) 0%,rgba(7,11,28,.25) 45%,rgba(7,11,28,0) 70%)}
.tj-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.tj-w{width:min(460px,100%)}
.tj-card{padding:14px 16px 13px}
.tj-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:linear-gradient(90deg,var(--red),#ffb02a);color:#140f0b;font-weight:900;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase}
.tj-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.tj-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(255,196,140,.13);font-size:10.5px;font-weight:800;color:#f2e4d4}
.tj-z.now{background:var(--red);color:#fff;box-shadow:0 0 12px rgba(255,90,31,.6)}
.tj-z.done{opacity:.45;text-decoration:line-through}
.tj-z.boss{background:rgba(255,210,58,.16);color:var(--gold)}
.tj-prog{height:7px;border-radius:99px;background:rgba(255,196,140,.14);margin-top:10px;overflow:hidden}
.tj-prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--red),#ff8aa0,var(--cyan),var(--blue))}
/* HUD */
.tj-hud{position:absolute;inset:0;pointer-events:none}
.tj-hud > *{transition:opacity .35s ease}
.tj-hud.cine > *:not(.tj-keep){opacity:0}
.tj-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(38vw,210px)}
.tj-stat{display:flex;flex-direction:column;gap:5px;padding:8px 11px 9px}
.tj-row{display:flex;align-items:center;gap:7px}
.tj-hb{flex:1;height:9px;border-radius:99px;background:rgba(255,196,140,.14);overflow:hidden;transform:skewX(-14deg)}
.tj-hb i{display:block;height:100%;border-radius:2px;transition:width .2s}
.tj-hb.hp i{background:linear-gradient(90deg,#4ad81a,#c6ff3a)}
.tj-hb.hp i.low{background:linear-gradient(90deg,#d8301a,#ff7a5a);animation:tj-blink .5s steps(2) infinite}
.tj-hb.nos i{background:linear-gradient(90deg,#00c896,#7affd8)}
.tj-hb.nos{height:6px}
@keyframes tj-blink{50%{opacity:.4}}
.tj-lives{display:flex;gap:2px}
.tj-powers{display:flex;gap:5px;flex-wrap:wrap}
.tj-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(13,12,11,.85);box-shadow:inset 0 0 0 1px rgba(255,196,140,.25)}
.tj-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.tj-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(50vw,430px)}
.tj-obj{width:100%;padding:7px 14px 9px;text-align:center}
.tj-obj .t{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:14px;letter-spacing:.03em;text-transform:uppercase;color:#fff;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tj-obj .t b{color:var(--cyan);font-weight:700}
.tj-obj .l{font-weight:800;font-size:12px;color:#f2e4d4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tj-obj .bar{height:6px;border-radius:99px;background:rgba(255,196,140,.14);margin-top:5px;overflow:hidden}
.tj-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--red),var(--blue));transition:width .25s}
.tj-timer{display:inline-flex;align-items:center;gap:5px;padding:3px 11px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-weight:700;font-size:15px;background:rgba(13,12,11,.85);box-shadow:inset 0 0 0 1px rgba(255,210,58,.4);color:var(--gold)}
.tj-timer.hot{color:#fff;background:var(--red);animation:tj-blink .5s steps(2) infinite}
.tj-boss{display:flex;align-items:center;gap:7px;width:100%;padding:6px 12px}
.tj-boss span{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
.tj-boss .bar{flex:1;height:10px;border-radius:3px;background:rgba(255,90,31,.18);overflow:hidden;transform:skewX(-14deg)}
.tj-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff5a1f,#ffb02a);transition:width .2s}
.tj-boss.tgt .bar i{background:linear-gradient(90deg,#ff3ab0,#ffd23a)}
.tj-tr{position:absolute;right:calc(var(--safe-right) + 58px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.tj-combo{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:22px;color:var(--gold);text-shadow:0 0 14px rgba(255,210,58,.7),0 2px 0 #000;animation:tj-pop .3s ease-out}
@keyframes tj-pop{0%{transform:scale(1.6)}100%{transform:scale(1)}}
.tj-speed{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 10px);display:flex;align-items:baseline;gap:4px;padding:4px 14px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-style:italic;font-weight:700}
.tj-speed b{font-size:24px;line-height:1;color:#fff}
.tj-speed small{font-size:10px;letter-spacing:.14em;color:#ffb27a}
.tj-speed.nos b{color:#7affd8;text-shadow:0 0 12px rgba(122,255,216,.8)}
.tj-carry{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:99px;font-weight:900;font-size:12.5px;background:rgba(58,255,138,.18);box-shadow:inset 0 0 0 1px rgba(58,255,138,.5);color:#bfffd8}
.tj-radio{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 190px);max-width:min(64vw,330px);padding:7px 12px 8px;font-size:12.5px;font-weight:700;line-height:1.3;color:#f6ece2;border-radius:14px}
.tj-radio b{display:block;font-family:var(--font-chakra),sans-serif;font-style:italic;font-size:10px;letter-spacing:.16em;color:var(--cyan)}
/* wanted stars and the ride chip */
.tj-stars{display:flex;gap:2px;padding:4px 8px;border-radius:99px;background:rgba(13,12,11,.82);box-shadow:inset 0 0 0 1px rgba(255,196,140,.2)}
.tj-stars svg{display:block}
.tj-stars.hot{box-shadow:inset 0 0 0 1.5px rgba(255,90,31,.8),0 0 16px -2px rgba(255,90,31,.7);animation:tj-wanted .9s ease-in-out infinite}
@keyframes tj-wanted{50%{box-shadow:inset 0 0 0 1.5px rgba(80,140,255,.9),0 0 16px -2px rgba(80,140,255,.8)}}
.tj-ride{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:3px 9px;border-radius:99px;font-size:11px;font-weight:900;letter-spacing:.04em;background:rgba(13,12,11,.82);box-shadow:inset 0 0 0 1px rgba(157,255,58,.35);color:#e6ffc8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tj-ride.tank{box-shadow:inset 0 0 0 1.5px rgba(255,210,58,.7);color:#ffe9a8}
.tj-door{position:absolute;right:92px;bottom:178px;width:64px;height:64px}
.tj-door.ready{animation:tj-ready 1s ease-in-out infinite}
@keyframes tj-ready{50%{transform:scale(1.1);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 0 26px 2px rgba(157,255,58,.85)}}
.tj-near{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 52px);padding:5px 14px;border-radius:99px;font-weight:900;font-size:12.5px;background:rgba(13,12,11,.86);box-shadow:inset 0 0 0 1.5px rgba(157,255,58,.6);color:#e6ffc8;white-space:nowrap}
/* thumb controls */
.tj-joy{position:absolute;left:0;bottom:0;width:48%;height:62%;pointer-events:auto;touch-action:none}
.tj-joy .base{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;background:radial-gradient(circle,rgba(255,196,140,.08),rgba(255,196,140,.22));box-shadow:inset 0 0 0 2px rgba(255,196,140,.45)}
.tj-joy .knob{position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#ffd2a8 55%,#d8501a);box-shadow:0 6px 16px rgba(0,0,0,.6),0 0 18px rgba(255,225,74,.5)}
.tj-joy .ghost{position:absolute;left:calc(var(--safe-left) + 40px);bottom:calc(var(--safe-bottom) + 40px);width:110px;height:110px;display:grid;place-items:center;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(255,196,140,.3);color:rgba(207,226,255,.65);font-size:10px;font-weight:900;letter-spacing:.14em}
.tj-joy .ghost span{position:absolute;bottom:-18px;white-space:nowrap}
.tj-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:250px;height:250px;pointer-events:none}
.tj-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff) 0%,var(--b1) 46%,color-mix(in srgb,var(--b1) 55%,#000) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.3),0 10px 22px -8px rgba(0,0,0,.8),0 0 22px -6px var(--b1);transition:transform .08s}
.tj-act.on{transform:scale(.92);filter:brightness(1.25)}
.tj-act.off{filter:grayscale(.8);opacity:.5}
.tj-act small{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:900;letter-spacing:.12em;white-space:nowrap;color:#f6ece2;text-shadow:0 1px 3px #000}
.tj-act .cnt{position:absolute;top:-3px;right:-3px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:99px;background:#fff;color:#140f0b;font-size:12px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.tj-act .chg{position:absolute;inset:-4px;border-radius:50%;transform:rotate(-90deg)}
.tj-nitro{right:0;bottom:0;width:94px;height:94px}
.tj-brake{right:108px;bottom:0;width:70px;height:70px}
.tj-bomb{right:10px;bottom:118px;width:66px;height:66px}
.tj-fire{right:96px;bottom:92px;width:76px;height:76px}
.tj-swap{position:absolute;right:24px;bottom:194px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#fff;background:rgba(34,30,27,.92);box-shadow:inset 0 0 0 1.5px rgba(255,196,140,.45)}
.tj-look{position:absolute;right:180px;bottom:84px;width:46px;height:46px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#f6ece2;background:rgba(34,30,27,.9);box-shadow:inset 0 0 0 1.5px rgba(255,196,140,.35)}
.tj-look.on{background:var(--blue)}
.tj-auto{position:absolute;right:166px;bottom:196px;padding:4px 9px;border-radius:99px;font-size:9.5px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#fff;background:linear-gradient(90deg,var(--red),var(--blue));box-shadow:0 4px 10px -4px rgba(0,0,0,.7)}
.tj-auto.off{background:rgba(34,30,27,.9);color:#f2e4d4;box-shadow:inset 0 0 0 1px rgba(255,196,140,.4)}
@media (hover:hover) and (pointer:fine){.tj-pad{transform:scale(.82);transform-origin:bottom right}}
.tj-keys{position:absolute;bottom:calc(var(--safe-bottom) + 54px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px;color:#f6ece2}
/* banners, toasts */
.tj-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.tj-big{position:relative;font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;font-size:clamp(28px,8.6vw,64px);line-height:1;letter-spacing:.01em;color:var(--c,#fff);-webkit-text-stroke:2px #0a0806;paint-order:stroke fill;text-shadow:0 4px 0 #0a0806,0 0 32px color-mix(in srgb,var(--c,#fff) 60%,transparent)}
.tj-strip{position:absolute;left:50%;top:50%;width:min(100vw,760px);height:calc(100% + 26px);transform:translate(-50%,-50%) skewX(-14deg);background:linear-gradient(90deg,transparent,rgba(13,12,11,.82) 12%,rgba(13,12,11,.82) 88%,transparent);z-index:-1}
.tj-strip::before,.tj-strip::after{content:"";position:absolute;left:8%;right:8%;height:3px}
.tj-strip::before{top:0;background:linear-gradient(90deg,transparent,var(--red),transparent)}
.tj-strip::after{bottom:0;background:linear-gradient(90deg,transparent,var(--blue),transparent)}
.tj-sub{margin-top:16px;font-weight:800;font-size:13.5px;color:#fbf6f0;padding:6px 16px;border-radius:99px;background:rgba(13,12,11,.88);box-shadow:inset 0 0 0 1px rgba(255,196,140,.3)}
.tj-shine{position:absolute;left:50%;top:50%;width:min(96vw,640px);height:3px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,#fff,transparent);animation:tj-shine .8s ease-out both;z-index:-1}
@keyframes tj-shine{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.tj-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.tj-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 30px rgba(255,90,31,.55);animation:tj-fl .5s ease-out forwards}
@keyframes tj-fl{0%{opacity:.95}100%{opacity:0}}
.tj-lightbar{position:absolute;left:0;right:0;top:0;height:3px;display:flex;pointer-events:none;z-index:8}
.tj-lightbar i{flex:1;background:var(--red);animation:tj-flash .5s steps(2) infinite}
.tj-lightbar i:nth-child(2){background:var(--blue);animation-delay:.25s}
/* sheets */
.tj-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#1e1a17,#0c0b0a);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 -20px 40px rgba(0,0,0,.6);z-index:20;border-radius:24px 24px 0 0}
.tj-sheet::before{content:"";position:absolute;left:24px;right:24px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--red),var(--blue))}
@media (min-width:760px){.tj-sheet{width:min(880px,94vw);margin:0 auto}}
.tj-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.tj-scroll::-webkit-scrollbar{display:none}
.tj-veil{position:absolute;inset:0;background:rgba(6,5,4,.6);z-index:19}
.tj-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:14px;background:rgba(255,196,140,.1)}
.tj-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#f2e4d4;background:transparent;border:0;cursor:pointer;border-radius:10px}
.tj-tab.on{background:linear-gradient(90deg,var(--red),#ffb02a);color:#140f0b;box-shadow:0 6px 14px -8px rgba(255,90,31,.8)}
.tj-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,196,140,.07);margin-top:8px;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(255,196,140,.14)}
.tj-item.sel{background:rgba(157,255,58,.16);box-shadow:inset 0 0 0 2px var(--blue)}
.tj-ic{display:grid;place-items:center;flex-shrink:0;width:52px;height:52px;border-radius:14px;background:rgba(13,12,11,.7);box-shadow:inset 0 0 0 1px rgba(255,196,140,.2)}
.tj-ic.wide{width:88px}
.tj-dots{display:flex;gap:3px;margin-top:5px}
.tj-dots i{width:14px;height:6px;border-radius:2px;background:rgba(255,196,140,.18);transform:skewX(-14deg)}
.tj-dots i.on{background:linear-gradient(90deg,var(--red),var(--blue))}
.tj-stats{display:flex;gap:5px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.tj-stats span{padding:1px 7px;border-radius:99px;background:rgba(255,196,140,.13);color:#f2e4d4}
.tj-meter{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:800;color:#ffb27a;margin-top:3px}
.tj-meter .m{width:70px;height:5px;border-radius:3px;background:rgba(255,196,140,.15);overflow:hidden}
.tj-meter .m i{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--blue))}
.tj-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(255,90,31,.1);border-radius:16px;font-weight:800}
.tj-sub2{margin:14px 2px 2px;font-size:11px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--cyan)}
.tj-cities{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tj-city{position:relative;aspect-ratio:16/11;overflow:hidden;border-radius:16px;background:#140f0b;box-shadow:0 8px 16px -10px rgba(0,0,0,.8),inset 0 0 0 1px rgba(255,196,140,.18)}
.tj-city canvas{position:absolute;inset:0;width:100%;height:100%}
.tj-city .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(10,8,6,.92),rgba(10,8,6,0));font-weight:800;font-size:13px}
.tj-city.lock{filter:grayscale(.85) brightness(.6)}
.tj-city.now{box-shadow:0 0 0 2px var(--red),0 0 22px -4px var(--red)}
.tj-help{display:flex;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,196,140,.07);line-height:1.4}
/* tutorial */
.tj-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(6,5,4,.72)}
.tj-tutcard{width:min(460px,100%);padding:18px}
.tj-tutbody{margin-top:10px;display:grid;gap:10px;font-size:14.5px;line-height:1.45;color:#f6ece2}
.tj-demo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:14px;border-radius:16px;background:rgba(13,12,11,.7)}
.tj-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 10px;border-radius:10px;font-weight:900;font-size:14px;background:linear-gradient(180deg,#3e352e,#201b17);box-shadow:inset 0 -3px 0 rgba(0,0,0,.4),inset 0 0 0 1px rgba(255,196,140,.3)}
.tj-key.wide{min-width:70px}
.tj-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:5px}
.tj-dpad .dot{width:58px;height:58px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1) 50%,color-mix(in srgb,var(--b1) 55%,#000));box-shadow:0 0 18px -4px var(--b1)}
.tj-dpad small{font-size:9.5px;font-weight:900;letter-spacing:.12em;color:#f2e4d4}
.tj-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:12px}
.tj-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(255,196,140,.25)}
.tj-dotsrow i.on{width:22px;border-radius:5px;background:linear-gradient(90deg,var(--red),var(--blue))}
/* portrait phones */
@media (max-width:560px){
  .tj-tc{top:calc(var(--safe-top) + 100px);width:calc(100vw - 24px - var(--safe-left) - var(--safe-right))}
  .tj-tl{width:min(40vw,170px)}
  .tj-tr{gap:5px;right:calc(var(--safe-right) + 58px)}
  .tj-tr .tj-pill{padding:.3rem .6rem .3rem .4rem;font-size:13px}
  .tj-stars{padding:3px 6px}
  .tj-stars svg{width:13px;height:13px}
  .tj-ride{display:none}
  .tj-combo{position:absolute;right:calc(100% + 8px);top:26px}
  .tj-obj .t{font-size:13px}
  .tj-pad{transform:scale(.9);transform-origin:bottom right}
  .tj-radio{bottom:calc(var(--safe-bottom) + 250px)}
  .tj-toast{top:calc(var(--safe-top) + 222px);left:calc(var(--safe-left) + 12px);right:auto;margin:0;max-width:calc(100vw - 150px);font-size:13px;border-radius:16px;padding:7px 14px}
  .tj-powers{position:absolute;left:calc(100% + 6px);top:0;width:76px}
  .tj-banner{top:42%}
  .tj-speed{bottom:calc(var(--safe-bottom) + 8px);left:calc(50% - 10px);transform:translateX(-100%);padding:3px 11px}
  .tj-speed b{font-size:20px}
  .tj-home{padding-top:calc(var(--safe-top) + 3.8rem)}
  .tj-tag{font-size:10px;letter-spacing:.12em;white-space:nowrap}
}
/* landscape phones: everything slimmer, the mission card narrower, controls lower */
@media (orientation:landscape) and (max-height:500px){
  .tj-home{flex-direction:row;align-items:center;justify-content:space-around;gap:16px;padding:calc(var(--safe-top) + 3.4rem) calc(var(--safe-right) + 1.2rem) calc(var(--safe-bottom) + .8rem) calc(var(--safe-left) + 1.2rem)}
  .tj-home > .tj-col:first-child{width:auto;flex:1}
  .tj-home > .tj-col:last-child{width:min(440px,52vw)}
  .tj-logo .a{font-size:clamp(44px,9vw,84px)}
  .tj-logo .b{font-size:clamp(32px,6.6vw,62px)}
  .tj-card{padding:10px 14px}
  .tj-zs{display:none}
  .tj-tc{width:min(40vw,380px)}
  .tj-tl{width:min(26vw,200px)}
  .tj-pad{transform:scale(.78);transform-origin:bottom right}
  .tj-joy{height:80%;width:42%}
  .tj-radio{bottom:calc(var(--safe-bottom) + 48px);left:calc(var(--safe-left) + 180px);max-width:32vw}
  .tj-ride{display:none}
  .tj-banner{top:16%}
  .tj-big{font-size:clamp(26px,5.6vw,52px)}
  .tj-toast{top:calc(var(--safe-top) + 96px)}
  .tj-sheet{max-height:94%}
  .tj-keys{display:none}
  .tj-tag{white-space:nowrap;font-size:10px;letter-spacing:.16em}
  .tj-speed{bottom:calc(var(--safe-bottom) + 6px)}
}
`;
