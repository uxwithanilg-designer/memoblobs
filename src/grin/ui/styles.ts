// Grinjack's interface: a 2026 "found footage" look — warm smoked-glass panels with a mustard edge, a REC dot and
// timecode, chunky clay buttons, Lilita One display type in cream with a dark stroke, Grinjack purple for his moments
// and a red pulse when he's hunting you. Phone-first like a real mobile shooter: a floating stick wherever the left
// thumb lands, drag anywhere on the right to look, a big FIRE button (drag it to aim while firing), BOMB with a swap
// chip, SPRINT and the flashlight switch. Elevator doors close between floors with a floor counter; banners say
// "Stage … started!" with no pages in between. Safe areas on every edge, no blur over the game, transform / opacity
// animations only; portrait and landscape phones each get their own layout.
export const GRIN_CSS = `
.gj-root{position:absolute;inset:0;overflow:hidden;background:#14110a;color:#fff6dc;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--mus:#e8c84a;--cream:#fff3c8;--grin:#8a4ae8;--red:#ff3a4a;--lime:#7cff8a;--cyan:#7ad8ff}
.gj-root *{box-sizing:border-box}
.gj-stage{position:absolute;inset:0}
.gj-canvas,.gj-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.gj-overlay{pointer-events:none;z-index:2}
.gj-touch{position:absolute;inset:0;z-index:3}
.gj-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;font-weight:400;letter-spacing:.01em}
.gj-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.gj-ui > *{pointer-events:auto}
.gj-glass{position:relative;background:linear-gradient(165deg,rgba(46,38,22,.9),rgba(20,17,10,.88));border-radius:18px;box-shadow:inset 0 1px 0 rgba(255,240,200,.16),inset 0 0 0 1px rgba(232,200,74,.2),0 16px 30px -18px rgba(0,0,0,.9)}
.gj-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--mus),#fff3c8 50%,var(--grin))}
.gj-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .85rem .42rem .55rem;font-weight:700;font-size:15px;line-height:1;border-radius:999px}
.gj-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:700;cursor:pointer;border-radius:16px;transition:transform .1s ease,box-shadow .1s ease;color:#fff;overflow:hidden}
.gj-btn:active{transform:translateY(3px)}
.gj-btn:focus-visible{outline:3px solid var(--mus);outline-offset:3px}
.gj-btn:disabled{opacity:.45;cursor:default}
.gj-cta{background:linear-gradient(180deg,#ffe36a 0%,#f2c23a 48%,#d89a1a 100%);color:#2a1a00;box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -6px 0 rgba(140,80,0,.35),0 6px 0 #8a5a0a,0 16px 30px -10px rgba(242,194,58,.6)}
.gj-cta:active{box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -3px 0 rgba(140,80,0,.35),0 3px 0 #8a5a0a}
.gj-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:gj-sweep 2.8s ease-in-out infinite}
@keyframes gj-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.gj-ghost{background:linear-gradient(180deg,#4a3e24,#2e2614);box-shadow:inset 0 1px 0 rgba(255,240,200,.2),inset 0 -4px 0 rgba(0,0,0,.25),0 4px 0 #17130a,0 10px 18px -12px rgba(0,0,0,.9)}
.gj-ghost:active{box-shadow:inset 0 1px 0 rgba(255,240,200,.2),inset 0 -2px 0 rgba(0,0,0,.25),0 1px 0 #17130a}
/* the logo: GRINJACK with a stitched grin under it, a REC dot and a timecode like an old tape */
.gj-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.86;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.7))}
.gj-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(64px,19vw,138px);text-transform:uppercase;background:linear-gradient(180deg,#fffbe6 0%,#ffe36a 40%,#f2a81a 78%,#c86a0a 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 0 #1a1206) drop-shadow(0 0 2px #1a1206);animation:gj-in .7s cubic-bezier(.2,1.4,.4,1) both}
.gj-logo .b{font-family:var(--font-lilita),sans-serif;font-size:clamp(18px,5vw,30px);letter-spacing:.32em;text-transform:uppercase;color:#d8b8ff;-webkit-text-stroke:5px #1a1206;paint-order:stroke fill;margin-top:4px;animation:gj-in .7s .12s cubic-bezier(.2,1.4,.4,1) both}
.gj-logo .grin{width:min(70%,360px);height:34px;margin-top:2px}
.gj-logo .grin path{animation:gj-wob 2.2s ease-in-out infinite;transform-origin:center}
@keyframes gj-wob{0%,100%{transform:scaleX(1)}50%{transform:scaleX(1.05) translateY(1px)}}
@keyframes gj-in{from{transform:scale(.5);opacity:0}to{transform:none;opacity:1}}
.gj-rec{position:absolute;left:calc(var(--safe-left,0px) + 76px);top:calc(var(--safe-top,0px) + 22px);display:flex;align-items:center;gap:6px;font:700 13px/1 ui-monospace,monospace;color:#ffeaa0;text-shadow:0 1px 3px #000;letter-spacing:.08em;pointer-events:none}
.gj-rec i{width:10px;height:10px;border-radius:50%;background:#ff3a4a;box-shadow:0 0 10px #ff3a4a;animation:gj-blink 1.2s steps(2) infinite}
@keyframes gj-blink{50%{opacity:.15}}
.gj-tag{margin-top:10px;font-weight:700;font-size:15px;color:#fff0c8;text-shadow:0 2px 6px rgba(0,0,0,.85);text-align:center}
.gj-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top,0px) + 4.4rem) calc(var(--safe-right,0px) + 1rem) calc(var(--safe-bottom,0px) + 1rem) calc(var(--safe-left,0px) + 1rem);background:radial-gradient(120% 70% at 50% 40%,transparent 40%,rgba(10,8,4,.75) 100%),linear-gradient(180deg,rgba(20,17,10,.25),transparent 30%,transparent 50%,rgba(20,17,10,.85))}
.gj-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.gj-w{width:min(470px,100%)}
.gj-card{padding:14px 16px 12px}
.gj-kicker{display:inline-flex;align-items:center;gap:.35rem;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--mus)}
.gj-floors{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}
.gj-fchip{display:inline-flex;align-items:center;gap:3px;padding:3px 9px;border-radius:8px;font-size:11.5px;font-weight:700;background:rgba(232,200,74,.1);color:#f0e2b0;box-shadow:inset 0 0 0 1px rgba(232,200,74,.2)}
.gj-fchip.done{background:rgba(124,255,138,.14);color:var(--lime)}
.gj-fchip.now{background:var(--mus);color:#2a1a00;box-shadow:0 0 0 2px rgba(232,200,74,.35)}
.gj-fchip.boss{box-shadow:inset 0 0 0 1px rgba(176,106,255,.8)}
.gj-prog{height:6px;margin-top:10px;border-radius:6px;background:rgba(232,200,74,.14);overflow:hidden}
.gj-prog i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--mus),#fff3c8,var(--grin))}
/* ---------------------------------------------------------------- HUD */
.gj-hud{position:absolute;inset:0;pointer-events:none;z-index:4}
.gj-hud > *{transition:opacity .35s ease}
.gj-hud.cine > *:not(.gj-keep){opacity:0;pointer-events:none}
.gj-tl{position:absolute;left:calc(var(--safe-left,0px) + 10px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;gap:6px;width:min(40vw,186px)}
.gj-stat{padding:8px 10px 7px;display:flex;flex-direction:column;gap:5px}
.gj-row{display:flex;align-items:center;gap:6px}
.gj-bar{position:relative;flex:1;height:9px;border-radius:6px;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,240,200,.12)}
.gj-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;transition:width .15s linear}
.gj-bar.hp i{background:linear-gradient(90deg,#3ad86a,#9aff6a)}
.gj-bar.hp i.low{background:linear-gradient(90deg,#ff3a4a,#ff8a5a);animation:gj-blink .8s steps(2) infinite}
.gj-bar.bat i{background:linear-gradient(90deg,#f2a81a,#ffe36a)}
.gj-bar.bat i.low{background:#ff5a3a}
.gj-bar.sta{height:5px}
.gj-bar.sta i{background:linear-gradient(90deg,#7ad8ff,#e8f8ff)}
.gj-hearts{display:flex;gap:2px}
.gj-powers{display:flex;gap:5px;flex-wrap:wrap}
.gj-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(20,17,10,.82)}
.gj-power .pring{position:absolute;inset:0;transform:rotate(-90deg)}
.gj-tc{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 8px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:min(46vw,380px)}
.gj-obj{width:100%;padding:8px 12px 8px}
.gj-obj .t{font-size:12.5px;font-weight:700;color:#f0e2b0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
.gj-obj .l{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:3px;font-weight:800;font-size:17px}
.gj-dots{display:flex;gap:4px;justify-content:center;margin-top:5px;flex-wrap:wrap}
.gj-dots i{width:9px;height:9px;border-radius:50%;background:rgba(255,240,200,.18);box-shadow:inset 0 0 0 1px rgba(255,240,200,.25)}
.gj-dots i.on{background:var(--c,#ffe14a);box-shadow:0 0 8px var(--c,#ffe14a)}
.gj-exit{display:inline-flex;align-items:center;gap:6px;color:#3aff8a;animation:gj-pulse 1s ease-in-out infinite}
@keyframes gj-pulse{50%{opacity:.6}}
.gj-boss{display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;font-weight:800;font-size:13px;color:#e8d0ff}
.gj-boss .bar{flex:1;height:10px;border-radius:6px;background:rgba(0,0,0,.5);overflow:hidden}
.gj-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#8a4ae8,#ff4a8a);transition:width .2s}
.gj-tr{position:absolute;right:calc(var(--safe-right,0px) + 66px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.gj-hint{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:999px;background:rgba(20,17,10,.8);font-size:12.5px;font-weight:800;color:#fff0c8}
.gj-hint.hot{background:rgba(160,20,40,.88);color:#fff;animation:gj-pulse .6s ease-in-out infinite}
.gj-cross{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none}
.gj-cross i{position:absolute;background:#fff6dc;box-shadow:0 0 3px #000;border-radius:2px}
.gj-cross i:nth-child(1){left:12px;top:0;width:2px;height:8px}.gj-cross i:nth-child(2){left:12px;bottom:0;width:2px;height:8px}
.gj-cross i:nth-child(3){top:12px;left:0;height:2px;width:8px}.gj-cross i:nth-child(4){top:12px;right:0;height:2px;width:8px}
.gj-cross b{position:absolute;left:11px;top:11px;width:4px;height:4px;border-radius:50%;background:var(--c,#ffe14a)}
.gj-danger{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 50%,transparent 55%,rgba(200,10,40,.75) 100%);opacity:0;transition:opacity .3s}
.gj-danger.on{animation:gj-throb .9s ease-in-out infinite}
@keyframes gj-throb{0%,100%{opacity:var(--o,.5)}50%{opacity:calc(var(--o,.5) * .45)}}
.gj-dark{position:absolute;inset:0;pointer-events:none;background:radial-gradient(90% 70% at 50% 55%,transparent 30%,rgba(0,0,0,.55) 100%)}
.gj-flash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(130% 100% at 50% 50%,transparent 30%,rgba(255,30,50,.6));animation:gj-fade .5s ease-out forwards}
.gj-white{position:absolute;inset:0;pointer-events:none;background:#fffbe8;animation:gj-fade 1.1s ease-out forwards;z-index:9}
@keyframes gj-fade{from{opacity:1}to{opacity:0}}
.gj-spot{position:absolute;left:50%;top:34%;transform:translateX(-50%);font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,8vw,54px);color:#ff4a5a;-webkit-text-stroke:6px #1a0206;paint-order:stroke fill;letter-spacing:.06em;pointer-events:none;animation:gj-stinger 1.3s ease-out forwards;white-space:nowrap}
@keyframes gj-stinger{0%{transform:translateX(-50%) scale(2.2);opacity:0}12%{transform:translateX(-50%) scale(1);opacity:1}75%{opacity:1}100%{transform:translateX(-50%) scale(.96);opacity:0}}
.gj-caught{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle at 50% 50%,rgba(120,20,200,.25),rgba(20,0,30,.7));animation:gj-fade 2.1s ease-in forwards;z-index:8}
.gj-caught b{font-family:var(--font-lilita),sans-serif;font-size:clamp(54px,16vw,120px);color:#ffe14a;-webkit-text-stroke:9px #2a0a40;paint-order:stroke fill;transform:rotate(-6deg);animation:gj-in .35s cubic-bezier(.2,1.6,.4,1) both}
/* the thumb controls */
.gj-pad{position:absolute;right:calc(var(--safe-right,0px) + 14px);bottom:calc(var(--safe-bottom,0px) + 18px);width:226px;height:206px;pointer-events:none}
.gj-pad > *{pointer-events:auto}
.gj-act{position:absolute;display:grid;place-items:center;border-radius:50%;border:0;color:#fff;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--b1) 70%,#fff),var(--b1) 55%,color-mix(in srgb,var(--b1) 60%,#000));box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -5px 0 rgba(0,0,0,.25),0 5px 0 rgba(0,0,0,.45),0 12px 22px -10px rgba(0,0,0,.9);touch-action:none;transition:transform .08s}
.gj-act.on{transform:scale(.92) translateY(3px);box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -3px 0 rgba(0,0,0,.25),0 2px 0 rgba(0,0,0,.45)}
.gj-act.off{filter:saturate(.25) brightness(.7)}
.gj-act small{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:10.5px;font-weight:800;letter-spacing:.08em;color:#fff6dc;text-shadow:0 1px 3px #000;white-space:nowrap}
.gj-act .cnt{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;padding:0 5px;border-radius:11px;background:#1a1206;color:#ffe36a;font-size:12.5px;display:grid;place-items:center;box-shadow:0 0 0 2px #ffe36a}
.gj-act .chg{position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);transform:rotate(-90deg)}
.gj-fire{right:0;bottom:16px;width:96px;height:96px}
.gj-bomb{right:110px;bottom:0;width:66px;height:66px}
.gj-sprint{right:16px;bottom:132px;width:62px;height:62px}
.gj-sprint.lock{box-shadow:0 0 0 3px #7ad8ff,0 5px 0 rgba(0,0,0,.45)}
.gj-swap{position:absolute;right:178px;bottom:58px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;color:#fff;background:#3a3020;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 3px 0 rgba(0,0,0,.5)}
.gj-light{right:100px;bottom:96px;width:48px;height:48px}
.gj-stick{position:absolute;pointer-events:none;z-index:6}
.gj-stick .ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,240,200,.5);background:rgba(255,240,200,.07)}
.gj-stick .ring.max{border-color:#7ad8ff}
.gj-stick .knob{position:absolute;width:50px;height:50px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fffbe8,#e8c84a);box-shadow:0 3px 8px rgba(0,0,0,.45)}
.gj-ghoststick{position:absolute;left:calc(var(--safe-left,0px) + 46px);bottom:calc(var(--safe-bottom,0px) + 64px);width:112px;height:112px;border-radius:50%;border:2px dashed rgba(255,240,200,.35);display:grid;place-items:center;pointer-events:none;font-size:11px;font-weight:800;color:rgba(255,240,200,.6);letter-spacing:.08em}
.gj-chips{position:absolute;left:calc(var(--safe-left,0px) + 10px);bottom:calc(var(--safe-bottom,0px) + 10px);display:flex;gap:6px}
.gj-chip{pointer-events:auto;border:0;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:.06em;color:#2a1a00;background:#e8c84a;box-shadow:0 2px 0 #8a5a0a}
.gj-chip.off{background:#4a3e24;color:#f0e2b0;box-shadow:0 2px 0 #17130a}
.gj-keys{position:absolute;left:50%;bottom:calc(var(--safe-bottom,0px) + 12px);transform:translateX(-50%);padding:7px 14px;font-size:12.5px;font-weight:700;color:#f0e2b0;white-space:nowrap}
.gj-lockmsg{position:absolute;left:50%;top:60%;transform:translateX(-50%);padding:10px 18px;font-weight:800;font-size:15px;color:#fff6dc;pointer-events:none;animation:gj-pulse 1.6s ease-in-out infinite}
/* the elevator between floors */
.gj-elev{position:absolute;inset:0;z-index:7;pointer-events:none;animation:gj-elevout 2.5s linear forwards}
.gj-elev .door{position:absolute;top:0;bottom:0;width:50.5%;background:linear-gradient(90deg,#8a8e98,#c8ccd4 30%,#9aa0aa 60%,#6a6e78);box-shadow:inset 0 0 0 3px rgba(0,0,0,.25)}
.gj-elev .door::after{content:"";position:absolute;top:0;bottom:0;width:3px;background:rgba(0,0,0,.35)}
.gj-elev .door.l{left:0;transform:translateX(-100%);animation:gj-doorl 2.5s cubic-bezier(.5,0,.3,1) forwards}
.gj-elev .door.l::after{right:0}
.gj-elev .door.r{right:0;transform:translateX(100%);animation:gj-doorr 2.5s cubic-bezier(.5,0,.3,1) forwards}
.gj-elev .door.r::after{left:0}
@keyframes gj-doorl{0%{transform:translateX(-100%)}18%,66%{transform:translateX(0)}100%{transform:translateX(-100%)}}
@keyframes gj-doorr{0%{transform:translateX(100%)}18%,66%{transform:translateX(0)}100%{transform:translateX(100%)}}
@keyframes gj-elevout{0%,99%{opacity:1}100%{opacity:0}}
.gj-elev .panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 26px;border-radius:16px;background:#1a1610;box-shadow:inset 0 0 0 3px #3a3020,0 10px 30px rgba(0,0,0,.6);animation:gj-panel 2.5s ease forwards;opacity:0}
@keyframes gj-panel{0%,14%{opacity:0;transform:translate(-50%,-50%) scale(.8)}22%,60%{opacity:1;transform:translate(-50%,-50%) scale(1)}70%,100%{opacity:0;transform:translate(-50%,-50%) scale(.95)}}
.gj-elev .panel .n{font:800 46px/1 ui-monospace,monospace;color:#ff8a3a;text-shadow:0 0 14px rgba(255,138,58,.8);letter-spacing:.08em}
.gj-elev .panel .s{font-size:13px;font-weight:800;color:#f0e2b0;letter-spacing:.1em;text-transform:uppercase}
.gj-elev .panel .arrow{animation:gj-down .5s ease-in-out infinite}
@keyframes gj-down{50%{transform:translateY(4px)}}
/* banners and toasts */
.gj-banner{position:absolute;left:50%;top:26%;z-index:8;display:flex;flex-direction:column;align-items:center;gap:6px;width:min(94vw,620px);margin-left:max(-47vw,-310px);pointer-events:none;text-align:center}
.gj-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,8.4vw,56px);line-height:1.02;color:var(--c,#fff6dc);-webkit-text-stroke:6px #1a1206;paint-order:stroke fill;filter:drop-shadow(0 5px 0 rgba(0,0,0,.45))}
.gj-tape{padding:6px 22px 8px;background:#e8c84a;transform:rotate(-2deg);box-shadow:0 8px 0 rgba(0,0,0,.35);clip-path:polygon(2% 0,98% 4%,100% 50%,97% 100%,1% 96%,0 50%)}
.gj-tape .gj-big{color:#1a1206;-webkit-text-stroke:0;filter:none}
.gj-sub{max-width:100%;padding:6px 14px;border-radius:12px;background:rgba(20,17,10,.82);font-size:14px;font-weight:700;color:#fff0c8}
.gj-toast{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 92px);z-index:8;transform:translateX(-50%);padding:7px 16px;font-size:14px;font-weight:800;white-space:nowrap;pointer-events:none}
/* the sheets */
.gj-veil{position:absolute;inset:0;z-index:20;background:rgba(10,8,4,.6)}
.gj-sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right,0px) + 16px) calc(var(--safe-bottom,0px) + 14px) calc(var(--safe-left,0px) + 16px);border-radius:24px 24px 0 0;background:linear-gradient(180deg,#2e2614,#1a1610);box-shadow:0 -1px 0 rgba(232,200,74,.4),0 -20px 40px rgba(0,0,0,.6);margin:0 auto;max-width:640px}
.gj-scroll{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding-bottom:8px}
.gj-item{display:flex;align-items:center;gap:12px;padding:10px;margin-bottom:8px;border-radius:16px;background:rgba(255,240,200,.05);box-shadow:inset 0 0 0 1px rgba(232,200,74,.14)}
.gj-item.sel{background:rgba(232,200,74,.12);box-shadow:inset 0 0 0 2px var(--mus)}
.gj-ic{flex-shrink:0;width:54px;height:54px;border-radius:14px;display:grid;place-items:center;background:radial-gradient(circle at 40% 30%,#4a3e24,#1a1610)}
.gj-tabs{display:flex;gap:4px;padding:4px;margin-bottom:10px;border-radius:14px;background:rgba(0,0,0,.3)}
.gj-tab{flex:1;border:0;padding:8px 6px;border-radius:10px;font-weight:800;font-size:13.5px;color:#f0e2b0;background:transparent}
.gj-tab.on{background:var(--mus);color:#2a1a00}
.gj-stats{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.gj-stats span{padding:1px 7px;border-radius:6px;background:rgba(255,240,200,.08);font-size:11px;font-weight:700;color:#e8dcb8}
.gj-lv{display:flex;gap:3px;margin-top:5px}
.gj-lv i{width:12px;height:6px;border-radius:3px;background:rgba(255,240,200,.15)}
.gj-lv i.on{background:var(--mus)}
.gj-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:10px 12px;border-radius:14px;background:rgba(255,240,200,.05);font-size:13.5px;font-weight:700}
.gj-levels{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.gj-level{position:relative;border-radius:16px;overflow:hidden;background:#1a1610;box-shadow:inset 0 0 0 1px rgba(232,200,74,.2)}
.gj-level canvas{display:block;width:100%;aspect-ratio:16/11}
.gj-level .lbl{padding:7px 9px 8px;font-weight:800;font-size:13.5px}
.gj-level.lock canvas{filter:grayscale(1) brightness(.45)}
.gj-level.now{box-shadow:inset 0 0 0 2px var(--mus)}
.gj-help{display:flex;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,240,200,.05)}
/* the tutorial */
.gj-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:16px;background:rgba(10,8,4,.72)}
.gj-tutcard{width:min(440px,100%);padding:18px 18px 16px}
.gj-tutbody{margin-top:10px;display:flex;flex-direction:column;gap:10px;font-size:15px;font-weight:600;color:#fff0c8;min-height:150px}
.gj-demo{display:flex;align-items:center;justify-content:center;gap:12px;padding:12px;border-radius:14px;background:rgba(0,0,0,.25)}
.gj-key{display:inline-grid;place-items:center;min-width:40px;height:40px;padding:0 8px;border-radius:10px;background:#f0e2b0;color:#2a1a00;font-weight:800;box-shadow:0 4px 0 #8a7a50}
.gj-key.wide{min-width:84px}
.gj-dpad{position:relative;display:inline-grid;place-items:center;width:58px;height:58px;border-radius:50%;color:#fff;background:var(--b1);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 4px 0 rgba(0,0,0,.45)}
.gj-dpad small{position:absolute;bottom:-17px;font-size:10px;font-weight:800;color:#f0e2b0;white-space:nowrap}
.gj-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.gj-dotsrow i{width:8px;height:8px;border-radius:50%;background:rgba(255,240,200,.25)}
.gj-dotsrow i.on{background:var(--mus);width:22px;border-radius:4px}
/* phones held upright: the mission card spans the top, the stats and coins sit under it */
@media (orientation:portrait){
  .gj-tc{left:calc(var(--safe-left,0px) + 10px);right:calc(var(--safe-right,0px) + 64px);width:auto;transform:none}
  .gj-tl{top:calc(var(--safe-top,0px) + 80px);width:min(44vw,180px)}
  .gj-tr{top:calc(var(--safe-top,0px) + 80px);right:calc(var(--safe-right,0px) + 10px)}
  .gj-toast{top:calc(var(--safe-top,0px) + 240px)}
  .gj-banner{top:30%}
}
/* phones on their side: everything shrinks to keep the middle clear */
@media (orientation:landscape) and (max-height:500px){
  .gj-tl{width:170px}
  .gj-stat{padding:6px 9px 6px;gap:4px}
  .gj-tc{width:min(38vw,330px)}
  .gj-obj{padding:6px 10px}
  .gj-obj .l{font-size:15px}
  .gj-pad{transform:scale(.82);transform-origin:right bottom}
  .gj-banner{top:20%}
  .gj-big{font-size:clamp(26px,6vw,44px)}
  .gj-home{flex-direction:row;align-items:center;justify-content:space-around;padding-top:calc(var(--safe-top,0px) + 3.2rem);gap:14px}
  .gj-home .gj-col{width:auto;flex:1;max-width:470px}
  .gj-logo .a{font-size:clamp(50px,11vw,96px)}
  .gj-sheet{max-height:94%}
}
@media (prefers-reduced-motion:reduce){.gj-cta::after,.gj-logo .grin path,.gj-danger.on{animation:none}}
`;
