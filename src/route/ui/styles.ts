// Route Rumble's interface: a 2026 "transit glass" look — deep navy glass panels with a route-line edge in bus yellow
// and sky cyan, a chunky italic display type like a destination sign, a call-to-action button with a light sweep, and
// phone-first thumb controls (a floating steering stick on the left; BRAKE, NITRO, HORN, BOMB with a swap chip, FIRE
// when auto-fire is off and LOOK BACK on the right). A passenger counter sits under the coins. Banners slam in for
// "Stage … started!" and every job with no pages in between. Safe areas on every edge, no blur over the game,
// transform / opacity animations only. Portrait and landscape phones each get their own layout.
export const RR_CSS = `
.rr-root{position:absolute;inset:0;overflow:hidden;background:#080d1a;color:#f4f8fc;font-family:var(--font-manrope),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--red:#ffb21a;--blue:#2ad8ff;--cyan:#7af0ff;--gold:#ffd23a;--ink:#080d1a}
.rr-root *{box-sizing:border-box}
.rr-stage{position:absolute;inset:0}
.rr-canvas,.rr-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.rr-overlay{pointer-events:none;z-index:2}
.rr-display{font-family:var(--font-chakra),var(--font-manrope),sans-serif;font-weight:700;font-style:italic;letter-spacing:.02em;text-transform:uppercase}
.rr-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.rr-ui > *{pointer-events:auto}
.rr-glass{position:relative;background:linear-gradient(160deg,rgba(20,30,52,.9),rgba(8,13,26,.86));border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(150,200,255,.16),0 16px 30px -18px rgba(0,0,0,.9)}
.rr-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--red),#ffe07a 45%,#8ec8ff 55%,var(--blue))}
.rr-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.4rem .85rem .4rem .55rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.rr-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:16px;transition:transform .1s ease;color:#f4f8fc;overflow:hidden}
.rr-btn:active{transform:translateY(2px) scale(.985)}
.rr-btn:focus-visible{outline:3px solid var(--cyan);outline-offset:3px}
.rr-btn:disabled{opacity:.45;cursor:default}
.rr-cta{color:#fff;background:linear-gradient(100deg,#0a56d8 0%,#1a7aff 38%,#22a8ff 70%,#2ad8ff 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.28),0 14px 30px -12px rgba(26,122,255,.7),0 14px 34px -14px rgba(255,178,26,.6);text-shadow:0 2px 0 rgba(0,0,0,.35)}
.rr-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:rr-sweep 2.6s ease-in-out infinite}
@keyframes rr-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.rr-ghost{background:linear-gradient(170deg,rgba(28,42,70,.92),rgba(10,16,32,.9));box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(150,200,255,.22),0 10px 20px -14px rgba(0,0,0,.9)}
/* logo: ROUTE over RUMBLE with a rolling lane line */
.rr-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.84;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.65))}
.rr-logo .a,.rr-logo .b{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;paint-order:stroke fill;animation:rr-in .7s cubic-bezier(.2,1.4,.4,1) both}
.rr-logo .a{font-size:clamp(46px,13.5vw,108px);letter-spacing:.01em;color:#fff;-webkit-text-stroke:2px #0a1226;text-shadow:0 0 26px rgba(255,170,20,.75),0 5px 0 #ffb21a,0 9px 0 #0a1226}
.rr-logo .b{margin-top:4px;font-size:clamp(34px,10vw,78px);letter-spacing:.42em;padding-left:.42em;color:#ffd23a;-webkit-text-stroke:2px #0a1226;text-shadow:0 0 26px rgba(42,216,255,.7),0 5px 0 #a8620a,0 9px 0 #0a1226;animation-delay:.08s}
.rr-bar{margin-top:12px;width:clamp(170px,48vw,320px);height:10px;border-radius:5px;background:linear-gradient(#2a3448,#2a3448) padding-box,repeating-linear-gradient(90deg,#fff 0 18px,transparent 18px 34px);background-color:#2a3448;background-image:repeating-linear-gradient(90deg,#ffd23a 0 18px,#2a3448 18px 34px);background-size:34px 4px;background-repeat:repeat-x;background-position:0 center;box-shadow:0 0 18px rgba(42,216,255,.45),inset 0 0 0 2px #0a1226;animation:rr-hz .8s linear infinite}
@keyframes rr-hz{to{background-position:34px 0}}
@keyframes rr-flash{50%{opacity:.25;box-shadow:none}}
@keyframes rr-in{0%{transform:translateX(-30px) skewX(-12deg);opacity:0}100%{transform:none;opacity:1}}
.rr-tag{margin-top:14px;padding:5px 14px;border-radius:999px;background:rgba(8,13,26,.78);box-shadow:inset 0 0 0 1px rgba(150,200,255,.25);font-weight:800;font-size:11.5px;letter-spacing:.22em;text-transform:uppercase;color:#dde8f6}
.rr-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1rem) calc(var(--safe-left) + 1rem);background:radial-gradient(120% 60% at 50% 0%,rgba(7,11,28,.55),rgba(7,11,28,0) 60%),linear-gradient(0deg,rgba(7,11,28,.9) 0%,rgba(7,11,28,.25) 45%,rgba(7,11,28,0) 70%)}
.rr-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.rr-w{width:min(460px,100%)}
.rr-card{padding:14px 16px 13px}
.rr-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:linear-gradient(90deg,var(--red),#ffb02a);color:#0a1226;font-weight:900;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase}
.rr-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.rr-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(150,200,255,.13);font-size:10.5px;font-weight:800;color:#dde8f6}
.rr-z.now{background:var(--red);color:#fff;box-shadow:0 0 12px rgba(255,170,20,.6)}
.rr-z.done{opacity:.45;text-decoration:line-through}
.rr-z.boss{background:rgba(255,210,58,.16);color:var(--gold)}
.rr-prog{height:7px;border-radius:99px;background:rgba(150,200,255,.14);margin-top:10px;overflow:hidden}
.rr-prog i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--red),#ffe07a,var(--cyan),var(--blue))}
/* HUD */
.rr-hud{position:absolute;inset:0;pointer-events:none}
.rr-hud > *{transition:opacity .35s ease}
.rr-hud.cine > *:not(.rr-keep){opacity:0}
.rr-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(38vw,210px)}
.rr-stat{display:flex;flex-direction:column;gap:5px;padding:8px 11px 9px}
.rr-row{display:flex;align-items:center;gap:7px}
.rr-hb{flex:1;height:9px;border-radius:99px;background:rgba(150,200,255,.14);overflow:hidden;transform:skewX(-14deg)}
.rr-hb i{display:block;height:100%;border-radius:2px;transition:width .2s}
.rr-hb.hp i{background:linear-gradient(90deg,#18c86a,#8aff9a)}
.rr-hb.hp i.low{background:linear-gradient(90deg,#d8301a,#ff7a5a);animation:rr-blink .5s steps(2) infinite}
.rr-hb.nos i{background:linear-gradient(90deg,#00c896,#7affd8)}
.rr-hb.nos{height:6px}
@keyframes rr-blink{50%{opacity:.4}}
.rr-lives{display:flex;gap:2px}
.rr-powers{display:flex;gap:5px;flex-wrap:wrap}
.rr-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(8,13,26,.85);box-shadow:inset 0 0 0 1px rgba(150,200,255,.25)}
.rr-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.rr-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(50vw,430px)}
.rr-obj{width:100%;padding:7px 14px 9px;text-align:center}
.rr-obj .t{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:14px;letter-spacing:.03em;text-transform:uppercase;color:#fff;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rr-obj .t b{color:var(--cyan);font-weight:700}
.rr-obj .l{font-weight:800;font-size:12px;color:#dde8f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rr-obj .bar{height:6px;border-radius:99px;background:rgba(150,200,255,.14);margin-top:5px;overflow:hidden}
.rr-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--red),var(--blue));transition:width .25s}
.rr-timer{display:inline-flex;align-items:center;gap:5px;padding:3px 11px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-weight:700;font-size:15px;background:rgba(8,13,26,.85);box-shadow:inset 0 0 0 1px rgba(255,210,58,.4);color:var(--gold)}
.rr-timer.hot{color:#fff;background:var(--red);animation:rr-blink .5s steps(2) infinite}
.rr-boss{display:flex;align-items:center;gap:7px;width:100%;padding:6px 12px}
.rr-boss span{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
.rr-boss .bar{flex:1;height:10px;border-radius:3px;background:rgba(255,170,20,.18);overflow:hidden;transform:skewX(-14deg)}
.rr-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ffb21a,#ffb02a);transition:width .2s}
.rr-boss.tgt .bar i{background:linear-gradient(90deg,#ff3ab0,#ffd23a)}
.rr-tr{position:absolute;right:calc(var(--safe-right) + 58px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.rr-combo{font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;font-size:22px;color:var(--gold);text-shadow:0 0 14px rgba(255,210,58,.7),0 2px 0 #000;animation:rr-pop .3s ease-out}
@keyframes rr-pop{0%{transform:scale(1.6)}100%{transform:scale(1)}}
.rr-speed{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 10px);display:flex;align-items:baseline;gap:4px;padding:4px 14px;border-radius:99px;font-family:var(--font-chakra),sans-serif;font-style:italic;font-weight:700}
.rr-speed b{font-size:24px;line-height:1;color:#fff}
.rr-speed small{font-size:10px;letter-spacing:.14em;color:#8ec8ff}
.rr-speed.nos b{color:#7affd8;text-shadow:0 0 12px rgba(122,255,216,.8)}
.rr-carry{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:99px;font-weight:900;font-size:12.5px;background:rgba(8,13,26,.84);box-shadow:inset 0 0 0 1.5px rgba(42,216,255,.55);color:#d8f4ff}
.rr-carry.full{box-shadow:inset 0 0 0 1.5px rgba(255,210,58,.85),0 0 14px -3px rgba(255,210,58,.7);color:#fff0c0}
.rr-carry.bump{animation:rr-pop .3s ease-out}
.rr-radio{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 190px);max-width:min(64vw,330px);padding:7px 12px 8px;font-size:12.5px;font-weight:700;line-height:1.3;color:#eaf2fb;border-radius:14px}
.rr-radio b{display:block;font-family:var(--font-chakra),sans-serif;font-style:italic;font-size:10px;letter-spacing:.16em;color:var(--cyan)}
/* the bus chip */
.rr-ride{display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:3px 9px;border-radius:99px;font-size:11px;font-weight:900;letter-spacing:.04em;background:rgba(8,13,26,.82);box-shadow:inset 0 0 0 1px rgba(42,216,255,.35);color:#d8f4ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rr-horn{position:absolute;right:92px;bottom:178px;width:64px;height:64px}
.rr-horn.ready{animation:rr-ready 1s ease-in-out infinite}
@keyframes rr-ready{50%{transform:scale(1.1);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 0 26px 2px rgba(42,216,255,.85)}}
.rr-dock{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 52px);display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:99px;font-weight:900;font-size:12.5px;background:rgba(8,13,26,.88);box-shadow:inset 0 0 0 1.5px rgba(42,216,255,.6);color:#d8f4ff;white-space:nowrap}
.rr-dock .m{width:70px;height:6px;border-radius:3px;background:rgba(150,200,255,.18);overflow:hidden}
.rr-dock .m i{display:block;height:100%;background:linear-gradient(90deg,#2ad8ff,#ffd23a);transition:width .15s}
.rr-dock.ok{box-shadow:inset 0 0 0 1.5px rgba(122,255,154,.85),0 0 16px -3px rgba(122,255,154,.7);color:#d8ffe0}
/* thumb controls */
.rr-joy{position:absolute;left:0;bottom:0;width:48%;height:62%;pointer-events:auto;touch-action:none}
.rr-joy .base{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;background:radial-gradient(circle,rgba(150,200,255,.08),rgba(150,200,255,.22));box-shadow:inset 0 0 0 2px rgba(150,200,255,.45)}
.rr-joy .knob{position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,#cfeaff 55%,#1a7aff);box-shadow:0 6px 16px rgba(0,0,0,.6),0 0 18px rgba(255,225,74,.5)}
.rr-joy .ghost{position:absolute;left:calc(var(--safe-left) + 40px);bottom:calc(var(--safe-bottom) + 40px);width:110px;height:110px;display:grid;place-items:center;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(150,200,255,.3);color:rgba(207,226,255,.65);font-size:10px;font-weight:900;letter-spacing:.14em}
.rr-joy .ghost span{position:absolute;bottom:-18px;white-space:nowrap}
.rr-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:250px;height:250px;pointer-events:none}
.rr-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff) 0%,var(--b1) 46%,color-mix(in srgb,var(--b1) 55%,#000) 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),inset 0 -5px 0 rgba(0,0,0,.3),0 10px 22px -8px rgba(0,0,0,.8),0 0 22px -6px var(--b1);transition:transform .08s}
.rr-act.on{transform:scale(.92);filter:brightness(1.25)}
.rr-act.off{filter:grayscale(.8);opacity:.5}
.rr-act small{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:9.5px;font-weight:900;letter-spacing:.12em;white-space:nowrap;color:#eaf2fb;text-shadow:0 1px 3px #000}
.rr-act .cnt{position:absolute;top:-3px;right:-3px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:99px;background:#fff;color:#0a1226;font-size:12px;font-weight:900;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.rr-act .chg{position:absolute;inset:-4px;border-radius:50%;transform:rotate(-90deg)}
.rr-nitro{right:0;bottom:0;width:94px;height:94px}
.rr-brake{right:108px;bottom:0;width:70px;height:70px}
.rr-bomb{right:10px;bottom:118px;width:66px;height:66px}
.rr-fire{right:96px;bottom:92px;width:76px;height:76px}
.rr-swap{position:absolute;right:24px;bottom:194px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#fff;background:rgba(20,30,52,.92);box-shadow:inset 0 0 0 1.5px rgba(150,200,255,.45)}
.rr-look{position:absolute;right:180px;bottom:84px;width:46px;height:46px;border-radius:50%;border:0;display:grid;place-items:center;pointer-events:auto;cursor:pointer;color:#eaf2fb;background:rgba(20,30,52,.9);box-shadow:inset 0 0 0 1.5px rgba(150,200,255,.35)}
.rr-look.on{background:var(--blue)}
.rr-auto{position:absolute;right:166px;bottom:196px;padding:4px 9px;border-radius:99px;font-size:9.5px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#fff;background:linear-gradient(90deg,var(--red),var(--blue));box-shadow:0 4px 10px -4px rgba(0,0,0,.7)}
.rr-auto.off{background:rgba(20,30,52,.9);color:#dde8f6;box-shadow:inset 0 0 0 1px rgba(150,200,255,.4)}
@media (hover:hover) and (pointer:fine){.rr-pad{transform:scale(.82);transform-origin:bottom right}}
.rr-keys{position:absolute;bottom:calc(var(--safe-bottom) + 54px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px;color:#eaf2fb}
/* banners, toasts */
.rr-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.rr-big{position:relative;font-family:var(--font-chakra),sans-serif;font-weight:700;font-style:italic;text-transform:uppercase;font-size:clamp(28px,8.6vw,64px);line-height:1;letter-spacing:.01em;color:var(--c,#fff);-webkit-text-stroke:2px #060a18;paint-order:stroke fill;text-shadow:0 4px 0 #060a18,0 0 32px color-mix(in srgb,var(--c,#fff) 60%,transparent)}
.rr-strip{position:absolute;left:50%;top:50%;width:min(100vw,760px);height:calc(100% + 26px);transform:translate(-50%,-50%) skewX(-14deg);background:linear-gradient(90deg,transparent,rgba(8,13,26,.82) 12%,rgba(8,13,26,.82) 88%,transparent);z-index:-1}
.rr-strip::before,.rr-strip::after{content:"";position:absolute;left:8%;right:8%;height:3px}
.rr-strip::before{top:0;background:linear-gradient(90deg,transparent,var(--red),transparent)}
.rr-strip::after{bottom:0;background:linear-gradient(90deg,transparent,var(--blue),transparent)}
.rr-sub{margin-top:16px;font-weight:800;font-size:13.5px;color:#f4f8fc;padding:6px 16px;border-radius:99px;background:rgba(8,13,26,.88);box-shadow:inset 0 0 0 1px rgba(150,200,255,.3)}
.rr-shine{position:absolute;left:50%;top:50%;width:min(96vw,640px);height:3px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,#fff,transparent);animation:rr-shine .8s ease-out both;z-index:-1}
@keyframes rr-shine{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.rr-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.rr-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 30px rgba(255,170,20,.55);animation:rr-fl .5s ease-out forwards}
@keyframes rr-fl{0%{opacity:.95}100%{opacity:0}}
.rr-lightbar{position:absolute;left:0;right:0;top:0;height:3px;display:flex;pointer-events:none;z-index:8}
.rr-lightbar i{flex:1;background:var(--red);animation:rr-flash .5s steps(2) infinite}
.rr-lightbar i:nth-child(2){background:var(--blue);animation-delay:.25s}
/* sheets */
.rr-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#121c34,#070c1a);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 -20px 40px rgba(0,0,0,.6);z-index:20;border-radius:24px 24px 0 0}
.rr-sheet::before{content:"";position:absolute;left:24px;right:24px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--red),var(--blue))}
@media (min-width:760px){.rr-sheet{width:min(880px,94vw);margin:0 auto}}
.rr-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.rr-scroll::-webkit-scrollbar{display:none}
.rr-veil{position:absolute;inset:0;background:rgba(4,7,16,.6);z-index:19}
.rr-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:14px;background:rgba(150,200,255,.1)}
.rr-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#dde8f6;background:transparent;border:0;cursor:pointer;border-radius:10px}
.rr-tab.on{background:linear-gradient(90deg,var(--red),#ffb02a);color:#0a1226;box-shadow:0 6px 14px -8px rgba(255,170,20,.8)}
.rr-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(150,200,255,.07);margin-top:8px;border-radius:16px;box-shadow:inset 0 0 0 1px rgba(150,200,255,.14)}
.rr-item.sel{background:rgba(42,216,255,.16);box-shadow:inset 0 0 0 2px var(--blue)}
.rr-ic{display:grid;place-items:center;flex-shrink:0;width:52px;height:52px;border-radius:14px;background:rgba(8,13,26,.7);box-shadow:inset 0 0 0 1px rgba(150,200,255,.2)}
.rr-ic.wide{width:88px}
.rr-dots{display:flex;gap:3px;margin-top:5px}
.rr-dots i{width:14px;height:6px;border-radius:2px;background:rgba(150,200,255,.18);transform:skewX(-14deg)}
.rr-dots i.on{background:linear-gradient(90deg,var(--red),var(--blue))}
.rr-stats{display:flex;gap:5px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.rr-stats span{padding:1px 7px;border-radius:99px;background:rgba(150,200,255,.13);color:#dde8f6}
.rr-meter{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:800;color:#8ec8ff;margin-top:3px}
.rr-meter .m{width:70px;height:5px;border-radius:3px;background:rgba(150,200,255,.15);overflow:hidden}
.rr-meter .m i{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--blue))}
.rr-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(255,170,20,.1);border-radius:16px;font-weight:800}
.rr-sub2{margin:14px 2px 2px;font-size:11px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--cyan)}
.rr-cities{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.rr-city{position:relative;aspect-ratio:16/11;overflow:hidden;border-radius:16px;background:#0a1226;box-shadow:0 8px 16px -10px rgba(0,0,0,.8),inset 0 0 0 1px rgba(150,200,255,.18)}
.rr-city canvas{position:absolute;inset:0;width:100%;height:100%}
.rr-city .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(6,10,22,.92),rgba(6,10,22,0));font-weight:800;font-size:13px}
.rr-city.lock{filter:grayscale(.85) brightness(.6)}
.rr-city.now{box-shadow:0 0 0 2px var(--red),0 0 22px -4px var(--red)}
.rr-help{display:flex;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(150,200,255,.07);line-height:1.4}
/* tutorial */
.rr-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(4,7,16,.72)}
.rr-tutcard{width:min(460px,100%);padding:18px}
.rr-tutbody{margin-top:10px;display:grid;gap:10px;font-size:14.5px;line-height:1.45;color:#eaf2fb}
.rr-demo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;padding:14px;border-radius:16px;background:rgba(8,13,26,.7)}
.rr-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 10px;border-radius:10px;font-weight:900;font-size:14px;background:linear-gradient(180deg,#2a3a5e,#141e38);box-shadow:inset 0 -3px 0 rgba(0,0,0,.4),inset 0 0 0 1px rgba(150,200,255,.3)}
.rr-key.wide{min-width:70px}
.rr-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:5px}
.rr-dpad .dot{width:58px;height:58px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 35% 28%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1) 50%,color-mix(in srgb,var(--b1) 55%,#000));box-shadow:0 0 18px -4px var(--b1)}
.rr-dpad small{font-size:9.5px;font-weight:900;letter-spacing:.12em;color:#dde8f6}
.rr-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:12px}
.rr-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(150,200,255,.25)}
.rr-dotsrow i.on{width:22px;border-radius:5px;background:linear-gradient(90deg,var(--red),var(--blue))}
/* portrait phones */
@media (max-width:560px){
  .rr-tc{top:calc(var(--safe-top) + 100px);width:calc(100vw - 24px - var(--safe-left) - var(--safe-right))}
  .rr-tl{width:min(40vw,170px)}
  .rr-tr{gap:5px;right:calc(var(--safe-right) + 58px)}
  .rr-tr .rr-pill{padding:.3rem .6rem .3rem .4rem;font-size:13px}
  .rr-carry{padding:3px 9px;font-size:11.5px}
  .rr-ride{display:none}
  .rr-dock{bottom:calc(var(--safe-bottom) + 300px)}
  .rr-combo{position:absolute;right:calc(100% + 8px);top:26px}
  .rr-obj .t{font-size:13px}
  .rr-pad{transform:scale(.9);transform-origin:bottom right}
  .rr-radio{bottom:calc(var(--safe-bottom) + 250px)}
  .rr-toast{top:calc(var(--safe-top) + 222px);left:calc(var(--safe-left) + 12px);right:auto;margin:0;max-width:calc(100vw - 150px);font-size:13px;border-radius:16px;padding:7px 14px}
  .rr-powers{position:absolute;left:calc(100% + 6px);top:0;width:76px}
  .rr-banner{top:42%}
  .rr-speed{bottom:calc(var(--safe-bottom) + 8px);left:calc(50% - 10px);transform:translateX(-100%);padding:3px 11px}
  .rr-speed b{font-size:20px}
  .rr-home{padding-top:calc(var(--safe-top) + 3.8rem)}
  .rr-tag{font-size:10px;letter-spacing:.12em;white-space:nowrap}
}
/* landscape phones: everything slimmer, the mission card narrower, controls lower */
@media (orientation:landscape) and (max-height:500px){
  .rr-home{flex-direction:row;align-items:center;justify-content:space-around;gap:16px;padding:calc(var(--safe-top) + 3.4rem) calc(var(--safe-right) + 1.2rem) calc(var(--safe-bottom) + .8rem) calc(var(--safe-left) + 1.2rem)}
  .rr-home > .rr-col:first-child{width:auto;flex:1}
  .rr-home > .rr-col:last-child{width:min(440px,52vw)}
  .rr-logo .a{font-size:clamp(44px,9vw,84px)}
  .rr-logo .b{font-size:clamp(32px,6.6vw,62px)}
  .rr-card{padding:10px 14px}
  .rr-zs{display:none}
  .rr-tc{width:min(40vw,380px)}
  .rr-tl{width:min(26vw,200px)}
  .rr-pad{transform:scale(.78);transform-origin:bottom right}
  .rr-joy{height:80%;width:42%}
  .rr-radio{bottom:calc(var(--safe-bottom) + 48px);left:calc(var(--safe-left) + 180px);max-width:32vw}
  .rr-ride{display:none}
  .rr-banner{top:16%}
  .rr-big{font-size:clamp(26px,5.6vw,52px)}
  .rr-toast{top:calc(var(--safe-top) + 96px)}
  .rr-sheet{max-height:94%}
  .rr-keys{display:none}
  .rr-tag{white-space:nowrap;font-size:10px;letter-spacing:.16em}
  .rr-speed{bottom:calc(var(--safe-bottom) + 6px)}
  .rr-dock{bottom:calc(var(--safe-bottom) + 44px)}
  .rr-tr{flex-direction:row;align-items:center}
  .rr-tr .rr-combo{position:absolute;top:44px;right:0}
}
`;
