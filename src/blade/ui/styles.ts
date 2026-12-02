// Stormblade Royale's interface: a 2026 dark-fantasy "rune metal" look — obsidian glass panels with chamfered shield
// corners, a gold trim line and a soft rune glow, crimson and gold call-to-action plates that press down, a carved
// title with a blade through it, and the thumb controls: a floating joystick on the left and ATTACK (hold to charge,
// let go to dash-strike), SPECIAL (with its cooldown ring), BOMB and swap-weapon on the right, plus an AUTO switch.
// Banners slam in for "Stage … started!" and every round with no pages in between. Phone first (portrait and
// landscape), safe areas on every edge, no blur over the game, transform / opacity animations only.
const CH = "polygon(12px 0,calc(100% - 12px) 0,100% 12px,100% calc(100% - 12px),calc(100% - 12px) 100%,12px 100%,0 calc(100% - 12px),0 12px)";
const CHS = "polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)";
export const BLADE_CSS = `
.sb-root{position:absolute;inset:0;overflow:hidden;background:#0a0710;color:#F6EEE2;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sb-root *{box-sizing:border-box}
.sb-stage{position:absolute;inset:0}
.sb-canvas,.sb-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sb-overlay{pointer-events:none;z-index:2}
.sb-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.04em}
.sb-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sb-ui > *{pointer-events:auto}
.sb-glass{background:linear-gradient(180deg,rgba(28,18,34,.93),rgba(12,8,18,.95));box-shadow:inset 0 0 0 1.5px rgba(232,180,90,.42),inset 0 2px 0 rgba(255,220,150,.18),0 14px 28px -16px rgba(0,0,0,.95);clip-path:${CH}}
.sb-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.36rem .85rem .36rem .55rem;font-weight:800;font-size:15px;line-height:1}
.sb-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;color:#2a1604;background:linear-gradient(180deg,#FFF0C8 0%,#F2C870 48%,#C8902A 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 -5px 0 #8a5a14;clip-path:${CH};transition:transform .1s ease}
.sb-btn:active{transform:translateY(3px)}
.sb-btn:focus-visible{outline:3px solid #F2C870;outline-offset:3px}
.sb-cta{color:#fff;text-shadow:0 2px 0 #5a0a10;background:linear-gradient(180deg,#FF6A5A 0%,#D82A3A 50%,#9A1424 100%);box-shadow:inset 0 2px 0 rgba(255,200,190,.65),inset 0 -6px 0 #5a0a14,inset 0 0 0 2px rgba(255,210,140,.55);text-transform:uppercase}
.sb-ghost{color:#F6EEE2;background:linear-gradient(180deg,rgba(242,200,112,.14),rgba(242,200,112,.05));box-shadow:inset 0 0 0 1.5px rgba(242,200,112,.45),inset 0 -4px 0 rgba(0,0,0,.4)}
.sb-btn:disabled{opacity:.45;cursor:default}
/* the logo: carved, with a blade through it */
.sb-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 14px 22px rgba(0,0,0,.75))}
.sb-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);letter-spacing:.06em;color:#F2C870;-webkit-text-stroke:3px #1a0a04;paint-order:stroke fill;text-shadow:0 3px 0 #C8902A,0 6px 0 #6a3a08,0 9px 0 #1a0a04,0 0 40px rgba(255,170,60,.45);animation:sb-in .6s cubic-bezier(.2,1.5,.4,1) both}
.sb-logo .b{margin-top:6px;font-family:var(--font-lilita),sans-serif;font-size:clamp(26px,8vw,58px);letter-spacing:.32em;color:#FFFFFF;-webkit-text-stroke:2px #1a0a04;paint-order:stroke fill;text-shadow:0 3px 0 #D82A3A,0 5px 0 #5a0a14,0 0 26px rgba(255,60,60,.5);animation:sb-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
.sb-logo .blade{position:absolute;left:-8%;right:-8%;top:48%;height:5px;background:linear-gradient(90deg,transparent,#fff 20%,#F2C870 55%,#fff 80%,transparent);transform:rotate(-7deg);box-shadow:0 0 18px #F2C870;animation:sb-cut .9s ease-out .35s both}
@keyframes sb-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes sb-cut{0%{transform:rotate(-7deg) scaleX(0);opacity:0}40%{opacity:1}100%{transform:rotate(-7deg) scaleX(1);opacity:.85}}
.sb-tag{margin-top:16px;text-align:center;font-weight:800;font-size:12px;letter-spacing:.26em;text-transform:uppercase;color:#F2DDB8;text-shadow:0 2px 0 rgba(0,0,0,.8)}
.sb-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(8,4,12,.55) 0%,rgba(8,4,12,0) 28%,rgba(8,4,12,0) 46%,rgba(8,4,12,.9) 100%)}
.sb-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.sb-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;background:#F2C870;color:#2a1604;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase;clip-path:${CHS}}
.sb-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sb-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:rgba(242,200,112,.12);font-size:11px;font-weight:800;color:#F2DDB8;clip-path:${CHS}}
.sb-z.now{background:#F2C870;color:#2a1604}
.sb-z.done{opacity:.45;text-decoration:line-through}
.sb-z.boss{background:rgba(216,42,58,.35);color:#FFC0B8}
.sb-bar{height:8px;background:rgba(242,200,112,.14);margin-top:10px;overflow:hidden;clip-path:${CHS}}
.sb-bar i{display:block;height:100%;background:linear-gradient(90deg,#F2C870,#D82A3A)}
/* HUD */
.sb-hud{position:absolute;inset:0;pointer-events:none}
.sb-hud > *{transition:opacity .35s ease}
.sb-hud.sb-cine > *:not(.sb-keep){opacity:0}
.sb-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(46vw,230px)}
.sb-gauge{padding:8px 10px}
.sb-lv{display:flex;align-items:center;gap:7px}
.sb-lv b{display:grid;place-items:center;min-width:30px;height:30px;padding:0 4px;font-family:var(--font-lilita),sans-serif;font-size:15px;color:#2a1604;background:linear-gradient(180deg,#FFF0C8,#C8902A);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
.sb-lv .bars{flex:1;min-width:0}
.sb-hp{position:relative;height:14px;background:rgba(0,0,0,.6);overflow:hidden;clip-path:${CHS}}
.sb-hp i{display:block;height:100%;background:linear-gradient(180deg,color-mix(in srgb,var(--hc) 65%,#fff),var(--hc));transition:width .15s linear}
.sb-hp em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000}
.sb-xp{height:5px;margin-top:4px;background:rgba(0,0,0,.55);overflow:hidden}
.sb-xp i{display:block;height:100%;background:linear-gradient(90deg,#7affb0,#F2C870);transition:width .2s}
.sb-row{display:flex;align-items:center;gap:6px;margin-top:5px;font-weight:900;font-size:13px}
.sb-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,400px)}
.sb-obj{width:100%;padding:6px 14px 8px;text-align:center}
.sb-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.04em;color:#F2C870;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-obj .l{font-weight:800;font-size:11.5px;opacity:.92}
.sb-obj .bar{height:6px;background:rgba(242,200,112,.16);margin-top:4px;overflow:hidden}
.sb-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,#F2C870,#FFE8B0);transition:width .25s}
.sb-boss{width:100%;display:flex;align-items:center;gap:6px;padding:5px 12px;font-size:11px;font-weight:900;letter-spacing:.06em}
.sb-boss .bar{flex:1;height:10px;background:rgba(255,255,255,.12);overflow:hidden;clip-path:${CHS}}
.sb-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#D82A3A,#FF8A3A)}
.sb-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px;max-width:46vw}
.sb-powers{display:flex;gap:5px;flex-wrap:wrap}
.sb-power{position:relative;width:34px;height:34px;display:grid;place-items:center;background:rgba(14,8,20,.92);clip-path:${CHS}}
.sb-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.sb-wpn{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;font-size:12px;font-weight:900;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-wpn.hot{box-shadow:inset 0 0 0 2px #F2C870}
.sb-feed{display:flex;flex-direction:column;align-items:flex-end;gap:3px}
.sb-feed p{padding:2px 8px;font-size:11px;font-weight:800;background:rgba(12,8,18,.72);border-right:3px solid #D82A3A;white-space:nowrap}
.sb-feed p.me{border-right-color:#F2C870;color:#FFE8B0}
@media (max-width:560px){
  .sb-tc{top:calc(var(--safe-top) + 84px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sb-tl{width:min(46vw,190px)}
  .sb-tl .sb-powers{margin-top:94px}
  .sb-feed{display:none}
}
/* thumb controls */
.sb-joy{position:absolute;left:0;bottom:0;width:52%;height:62%;pointer-events:auto;touch-action:none}
.sb-joy .base{position:absolute;width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;border:2px solid rgba(242,200,112,.55);background:radial-gradient(circle,rgba(242,200,112,.14),rgba(242,200,112,.02));box-shadow:0 0 0 6px rgba(242,200,112,.06)}
.sb-joy .knob{position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:radial-gradient(circle at 40% 32%,#FFF0C8,#C8902A 70%,#6a3a08);box-shadow:0 6px 14px rgba(0,0,0,.55),inset 0 -3px 0 rgba(0,0,0,.3)}
.sb-joy .ghost{position:absolute;left:calc(var(--safe-left) + 68px);bottom:calc(var(--safe-bottom) + 68px);width:100px;height:100px;margin:-50px 0 0 -50px;border-radius:50%;border:2px dashed rgba(242,200,112,.45);display:grid;place-items:center;color:rgba(242,221,184,.8);animation:sb-pulse 1.8s ease-in-out infinite}
@keyframes sb-pulse{0%,100%{opacity:.55}50%{opacity:1}}
.sb-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:240px;height:220px;pointer-events:none}
.sb-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 55%,#fff) 0%,var(--b1) 45%,color-mix(in srgb,var(--b1) 55%,#000) 100%);box-shadow:inset 0 0 0 3px rgba(242,200,112,.75),inset 0 -6px 0 rgba(0,0,0,.35),0 8px 16px -6px rgba(0,0,0,.8);transition:transform .07s}
.sb-act:active,.sb-act.on{transform:scale(.93)}
.sb-act small{position:absolute;bottom:-16px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.sb-act .cnt{position:absolute;right:-5px;top:-5px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:11px;background:#14081a;border:2px solid #F2C870;font-size:11px;font-weight:900}
.sb-act .cd{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(0,0,0,.6) var(--p),transparent 0)}
.sb-act .chg{position:absolute;inset:-6px;border-radius:50%;background:conic-gradient(#F2C870 var(--p),transparent 0);-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%)}
.sb-act.off{filter:grayscale(.85);opacity:.55}
.sb-atk{right:0;bottom:0;width:100px;height:100px}
.sb-spec{right:112px;bottom:4px;width:70px;height:70px}
.sb-bomb{right:18px;bottom:120px;width:62px;height:62px}
.sb-swap{position:absolute;right:112px;bottom:100px;width:46px;height:46px;border-radius:50%;border:0;background:radial-gradient(circle at 50% 30%,#4a3a5a,#1e1428);box-shadow:inset 0 0 0 2px rgba(242,200,112,.6);color:#F2C870;display:grid;place-items:center;cursor:pointer;pointer-events:auto}
.sb-auto{position:absolute;right:92px;bottom:166px;padding:3px 8px;font-size:9px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#2a1604;background:#F2C870;clip-path:${CHS}}
.sb-auto.off{background:#3a2a4a;color:#F2DDB8}
@media (hover:hover) and (pointer:fine){.sb-pad{transform:scale(.82);transform-origin:bottom right}}
.sb-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap}
/* banners, warnings, toasts */
.sb-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sb-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1;letter-spacing:.03em;color:var(--c,#fff);-webkit-text-stroke:2px #14060a;paint-order:stroke fill;text-shadow:0 3px 0 color-mix(in srgb,var(--c,#fff) 55%,#000),0 6px 0 #14060a,0 0 32px color-mix(in srgb,var(--c,#fff) 45%,transparent)}
.sb-sub{margin-top:12px;font-weight:900;font-size:14px;letter-spacing:.02em;color:#F6EEE2;padding:7px 18px;background:rgba(14,8,20,.94);box-shadow:inset 0 0 0 1.5px rgba(242,200,112,.45);clip-path:${CHS}}
.sb-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:40%;padding:8px 24px;font-family:var(--font-lilita),sans-serif;font-size:21px;letter-spacing:.05em;color:#fff;background:linear-gradient(180deg,#E83A4A,#9A1424);box-shadow:inset 0 0 0 2px rgba(255,210,140,.6);clip-path:${CH};z-index:8;pointer-events:none}
.sb-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 140px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.sb-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(220,20,40,.55);animation:sb-fl .45s ease-out forwards}
@keyframes sb-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.sb-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#24162c,#0e0812);box-shadow:inset 0 3px 0 #F2C870;z-index:20;clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
@media (min-width:760px){.sb-sheet{width:min(840px,94vw);margin:0 auto}}
.sb-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.sb-scroll::-webkit-scrollbar{display:none}
.sb-veil{position:absolute;inset:0;background:rgba(6,2,10,.7);z-index:19}
.sb-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.sb-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#F6EEE2;background:rgba(242,200,112,.08);border:0;cursor:pointer;clip-path:${CHS};box-shadow:inset 0 -3px 0 rgba(0,0,0,.35)}
.sb-tab.on{background:#F2C870;color:#2a1604;box-shadow:inset 0 -3px 0 #8a5a14}
.sb-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(242,200,112,.07);margin-top:8px;clip-path:${CH}}
.sb-item.sel{background:rgba(242,200,112,.17);box-shadow:inset 0 0 0 2px #F2C870}
.sb-dots{display:flex;gap:3px;margin-top:5px}
.sb-dots i{width:12px;height:6px;background:rgba(255,255,255,.18);transform:skewX(-20deg)}
.sb-dots i.on{background:#F2C870}
.sb-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.9;flex-wrap:wrap}
.sb-stat span{padding:1px 7px;background:rgba(242,200,112,.14)}
.sb-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(122,232,255,.08);clip-path:${CH};font-weight:800}
.sb-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sb-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;clip-path:${CH}}
.sb-world canvas{position:absolute;inset:0;width:100%;height:100%}
.sb-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,0));font-weight:800;font-size:13px}
.sb-world.lock{filter:grayscale(.85) brightness(.55)}
.sb-world.now{box-shadow:inset 0 0 0 3px #F2C870}
/* tutorial */
.sb-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(6,2,10,.78)}
.sb-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.sb-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.sb-tutbody p{margin-top:10px}
.sb-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(242,200,112,.07);margin-top:6px;clip-path:${CHS}}
.sb-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;background:linear-gradient(180deg,#FFF0C8,#C8902A);color:#2a1604;font-weight:900;font-size:14px;box-shadow:inset 0 -5px 0 #8a5a14;clip-path:${CHS}}
.sb-key.wide{min-width:80px;font-size:12.5px}
.sb-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.sb-dpad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 55%,#fff),var(--b1));box-shadow:inset 0 0 0 3px rgba(242,200,112,.75)}
.sb-dpad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.sb-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sb-dotsrow i{width:9px;height:9px;background:rgba(255,255,255,.2);transform:rotate(45deg)}
.sb-dotsrow i.on{background:#F2C870}
@media (orientation:landscape) and (max-height:500px){
  .sb-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .sb-home > div:last-child{width:min(460px,56vw);gap:8px}
  .sb-home .sb-zs{display:none}
  .sb-logo .a{font-size:clamp(34px,11.5vh,70px)}
  .sb-logo .b{font-size:clamp(20px,6.5vh,40px)}
  .sb-pad{transform:scale(.8);transform-origin:bottom right}
  .sb-banner{top:14%}
  .sb-toast{top:calc(var(--safe-top) + 70px)}
  .sb-feed{display:none}
}
`;
