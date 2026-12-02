// Stickman Neonstrike's interface: a 2026 neon-cyber look — deep navy glass panels with cyan light edges and cut
// corners, magenta highlights, bold condensed titles that glow, chunky press-down buttons, a health bar with a heart
// row and the hit counter, a zone card with its progress, a boss bar, power-up rings, and the thumb controls: a
// floating joystick on the left (push up to jump) and SLASH, JUMP, DASH and SPECIAL buttons on the right. Banners slam
// in for "Stage … started!" and every zone, with no pages in between. Phone first (portrait and landscape), safe areas
// on every edge, no blur over the game, transform / opacity animations only.
export const STICK_CSS = `
.sn-root{position:absolute;inset:0;overflow:hidden;background:#050814;color:#EAF6FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sn-root *{box-sizing:border-box}
.sn-stage{position:absolute;inset:0}
.sn-canvas,.sn-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sn-overlay{pointer-events:none;z-index:2}
.sn-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.04em}
.sn-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sn-ui > *{pointer-events:auto}
.sn-glass{background:linear-gradient(180deg,rgba(14,22,48,.9),rgba(6,10,26,.92));border:1.5px solid rgba(90,240,255,.32);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 0 18px -6px rgba(90,240,255,.45),0 12px 26px -14px rgba(0,0,0,.9);clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}
.sn-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.34rem .85rem .34rem .5rem;font-weight:800;font-size:15px;line-height:1}
.sn-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;color:#06101E;background:linear-gradient(180deg,#F2FBFF,#B8D8EA);box-shadow:0 5px 0 #4A6A84,0 12px 24px -12px rgba(0,0,0,.8);clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px);transition:transform .1s ease}
.sn-btn:active{transform:translateY(4px)}
.sn-btn:focus-visible{outline:3px solid #5AF0FF;outline-offset:3px}
.sn-cta{color:#04121C;background:linear-gradient(180deg,#9AFCFF 0%,#5AF0FF 50%,#1AB8E0 100%);box-shadow:0 6px 0 #0A6A8A,0 0 30px -4px rgba(90,240,255,.7);text-transform:uppercase}
.sn-ghost{color:#EAF6FF;background:rgba(90,240,255,.08);box-shadow:inset 0 0 0 1.5px rgba(90,240,255,.4),0 4px 0 rgba(0,0,0,.45)}
.sn-btn:disabled{opacity:.45;cursor:default}
/* the logo */
.sn-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.84;filter:drop-shadow(0 12px 22px rgba(0,0,0,.7))}
.sn-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(34px,10vw,70px);letter-spacing:.14em;color:#F4FBFF;-webkit-text-stroke:2px #06101E;paint-order:stroke fill;text-shadow:0 5px 0 #06101E;transform:skewX(-8deg);animation:sn-in .6s cubic-bezier(.2,1.5,.4,1) both}
.sn-logo .b{margin-top:2px;font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14.5vw,108px);color:#5AF0FF;-webkit-text-stroke:3px #06101E;paint-order:stroke fill;text-shadow:0 6px 0 #06101E,0 0 34px rgba(90,240,255,.75),0 0 70px rgba(255,74,216,.35);transform:skewX(-8deg);animation:sn-in .6s cubic-bezier(.2,1.5,.4,1) .08s both}
.sn-logo .b i{font-style:normal;color:#FF4AD8;text-shadow:0 6px 0 #06101E,0 0 30px rgba(255,74,216,.8)}
.sn-logo .slash{position:absolute;left:-6%;right:-6%;top:52%;height:4px;background:linear-gradient(90deg,transparent,#fff 30%,#5AF0FF 60%,transparent);transform:rotate(-8deg);box-shadow:0 0 16px #5AF0FF;animation:sn-cut .9s ease-out .35s both}
@keyframes sn-in{0%{transform:scale(1.6) skewX(-8deg);opacity:0}100%{transform:scale(1) skewX(-8deg);opacity:1}}
@keyframes sn-cut{0%{transform:rotate(-8deg) scaleX(0);opacity:0}40%{opacity:1}100%{transform:rotate(-8deg) scaleX(1);opacity:.85}}
.sn-tag{margin-top:14px;text-align:center;font-weight:800;font-size:12px;letter-spacing:.26em;text-transform:uppercase;color:#CFEFFF;text-shadow:0 2px 0 rgba(0,0,0,.7)}
.sn-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(4,6,16,.5) 0%,rgba(4,6,16,0) 28%,rgba(4,6,16,0) 46%,rgba(4,6,16,.88) 100%)}
.sn-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.sn-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;background:#5AF0FF;color:#04121C;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
.sn-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sn-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:rgba(90,240,255,.1);font-size:11px;font-weight:800;color:#D8F2FF;clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%)}
.sn-z.now{background:#5AF0FF;color:#04121C}
.sn-z.done{opacity:.45;text-decoration:line-through}
.sn-z.boss{background:rgba(255,74,216,.25);color:#FFB8F0}
.sn-bar{height:8px;background:rgba(90,240,255,.14);margin-top:10px;overflow:hidden;clip-path:polygon(4px 0,100% 0,calc(100% - 4px) 100%,0 100%)}
.sn-bar i{display:block;height:100%;background:linear-gradient(90deg,#5AF0FF,#FF4AD8)}
/* HUD */
.sn-hud{position:absolute;inset:0;pointer-events:none}
.sn-hud > *{transition:opacity .35s ease}
.sn-hud.sn-cine > *:not(.sn-keep){opacity:0}
.sn-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(46vw,220px)}
.sn-gauge{padding:7px 9px}
.sn-hp{position:relative;height:14px;background:rgba(0,0,0,.55);overflow:hidden;clip-path:polygon(5px 0,100% 0,calc(100% - 5px) 100%,0 100%)}
.sn-hp i{display:block;height:100%;background:linear-gradient(180deg,color-mix(in srgb,var(--hc) 70%,#fff),var(--hc));transition:width .15s linear;box-shadow:0 0 10px var(--hc)}
.sn-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000}
.sn-row{display:flex;align-items:center;gap:6px;margin-top:5px;font-weight:900;font-size:13px}
.sn-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,400px)}
.sn-obj{width:100%;padding:5px 12px 7px;text-align:center}
.sn-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.04em;color:#5AF0FF;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 12px rgba(90,240,255,.5)}
.sn-obj .l{font-weight:800;font-size:11.5px;opacity:.92}
.sn-obj .bar{height:6px;background:rgba(90,240,255,.15);margin-top:4px;overflow:hidden}
.sn-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,#5AF0FF,#9AFCFF);transition:width .25s}
.sn-boss{width:100%;display:flex;align-items:center;gap:6px;padding:4px 10px;font-size:11px;font-weight:900;letter-spacing:.06em}
.sn-boss .bar{flex:1;height:9px;background:rgba(255,255,255,.12);overflow:hidden}
.sn-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF2A6A,#FF8A4A);box-shadow:0 0 10px #FF2A6A}
.sn-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.sn-powers{display:flex;gap:5px;flex-wrap:wrap}
.sn-power{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(6,10,26,.9)}
.sn-power svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.sn-gun{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;font-weight:900}
@media (max-width:560px){
  .sn-tc{top:calc(var(--safe-top) + 66px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sn-tl{width:min(44vw,180px)}
  .sn-tl .sn-powers{margin-top:78px}
}
/* thumb controls */
.sn-joy{position:absolute;left:0;bottom:0;width:52%;height:58%;pointer-events:auto;touch-action:none}
.sn-joy .base{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(90,240,255,.45);background:radial-gradient(circle,rgba(90,240,255,.12),rgba(90,240,255,.02));box-shadow:0 0 22px -4px rgba(90,240,255,.6)}
.sn-joy .knob{position:absolute;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#E8FCFF,#5AF0FF 60%,#1A8AB0);box-shadow:0 0 18px rgba(90,240,255,.8)}
.sn-joy .ghost{position:absolute;left:calc(var(--safe-left) + 64px);bottom:calc(var(--safe-bottom) + 64px);width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:2px dashed rgba(90,240,255,.35);display:grid;place-items:center;color:rgba(200,240,255,.7);font-size:10px;font-weight:900;letter-spacing:.1em;animation:sn-pulse 1.8s ease-in-out infinite}
@keyframes sn-pulse{0%,100%{opacity:.55}50%{opacity:1}}
.sn-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:228px;height:212px;pointer-events:none}
.sn-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 28%,var(--b1),var(--b2,#0A1430));box-shadow:0 6px 0 rgba(0,0,0,.5),inset 0 2px 0 rgba(255,255,255,.35),0 0 0 2px rgba(255,255,255,.14),0 0 22px -6px var(--b1);transition:transform .07s}
.sn-act:active,.sn-act.on{transform:translateY(4px) scale(.94)}
.sn-act small{position:absolute;bottom:-15px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.sn-act .cnt{position:absolute;right:-5px;top:-5px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:11px;background:#06101E;border:2px solid #FFD04A;font-size:11px;font-weight:900}
.sn-act.off{filter:grayscale(.85);opacity:.55}
.sn-act .cd{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(0,0,0,.55) var(--p),transparent 0)}
.sn-slash{right:0;bottom:0;width:92px;height:92px}
.sn-jump{right:104px;bottom:2px;width:66px;height:66px}
.sn-dash{right:104px;bottom:86px;width:58px;height:58px}
.sn-spec{right:16px;bottom:112px;width:62px;height:62px}
.sn-swap{position:absolute;right:84px;bottom:160px;width:34px;height:34px;border-radius:50%;border:2px solid rgba(255,255,255,.55);background:#0E1838;color:#FFD04A;display:grid;place-items:center;cursor:pointer;pointer-events:auto}
@media (hover:hover) and (pointer:fine){.sn-pad{transform:scale(.82);transform-origin:bottom right}}
.sn-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:7px 14px;white-space:nowrap}
/* banners, warnings, toasts */
.sn-banner{position:absolute;left:0;right:0;top:23%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sn-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1;letter-spacing:.03em;color:var(--c,#fff);-webkit-text-stroke:2px rgba(4,6,16,.95);paint-order:stroke fill;text-shadow:0 5px 0 rgba(4,6,16,.9),0 0 30px color-mix(in srgb,var(--c,#fff) 55%,transparent);transform:skewX(-6deg)}
.sn-sub{margin-top:10px;font-weight:900;font-size:14px;letter-spacing:.03em;color:#EAF6FF;padding:6px 16px;background:rgba(6,10,26,.9);border:1px solid rgba(90,240,255,.35);clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}
.sn-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:40%;padding:7px 22px;font-family:var(--font-lilita),sans-serif;font-size:21px;letter-spacing:.06em;color:#fff;background:linear-gradient(90deg,#FF2A6A,#FF4AD8);box-shadow:0 0 0 2px #06101E,0 0 28px -4px rgba(255,42,106,.9);clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);z-index:8;pointer-events:none}
.sn-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 130px);padding:7px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.sn-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(255,20,60,.55);animation:sn-fl .45s ease-out forwards}
@keyframes sn-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.sn-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#0E1838,#060A1C);border-top:3px solid #5AF0FF;box-shadow:0 -10px 40px -10px rgba(90,240,255,.4);z-index:20;clip-path:polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%,0 18px)}
@media (min-width:760px){.sn-sheet{width:min(820px,94vw);margin:0 auto}}
.sn-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.sn-scroll::-webkit-scrollbar{display:none}
.sn-veil{position:absolute;inset:0;background:rgba(2,4,12,.66);z-index:19}
.sn-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.sn-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#EAF6FF;background:rgba(90,240,255,.07);border:1.5px solid transparent;cursor:pointer;clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
.sn-tab.on{border-color:#5AF0FF;background:rgba(90,240,255,.18)}
.sn-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(90,240,255,.06);margin-top:8px;border:1.5px solid transparent;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.sn-item.sel{border-color:#5AF0FF;background:rgba(90,240,255,.12)}
.sn-dots{display:flex;gap:4px;margin-top:5px}
.sn-dots i{width:14px;height:6px;background:rgba(255,255,255,.18)}
.sn-dots i.on{background:#5AF0FF;box-shadow:0 0 8px #5AF0FF}
.sn-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.88;flex-wrap:wrap}
.sn-stat span{padding:1px 7px;background:rgba(90,240,255,.12)}
.sn-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sn-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}
.sn-world canvas{position:absolute;inset:0;width:100%;height:100%}
.sn-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,0));font-weight:800;font-size:13px}
.sn-world.lock{filter:grayscale(.85) brightness(.55)}
.sn-world.now{outline:3px solid #5AF0FF;outline-offset:-3px}
/* tutorial */
.sn-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(2,4,12,.76)}
.sn-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.sn-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.sn-tutbody p{margin-top:10px}
.sn-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(90,240,255,.06);margin-top:6px}
.sn-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;background:linear-gradient(180deg,#F2FBFF,#B8D8EA);color:#06101E;font-weight:900;font-size:14px;box-shadow:0 4px 0 #4A6A84;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}
.sn-key.wide{min-width:80px;font-size:12.5px}
.sn-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.sn-dpad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,var(--b1),color-mix(in srgb,var(--b1) 40%,#000));box-shadow:0 5px 0 rgba(0,0,0,.45),0 0 18px -4px var(--b1)}
.sn-dpad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.sn-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sn-dotsrow i{width:9px;height:9px;border-radius:5px;background:rgba(255,255,255,.2)}
.sn-dotsrow i.on{background:#5AF0FF;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .sn-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .sn-home > div:last-child{width:min(460px,56vw);gap:8px}
  .sn-home .sn-zs{display:none}
  .sn-logo .a{font-size:clamp(26px,8vh,46px)}
  .sn-logo .b{font-size:clamp(36px,12vh,74px)}
  .sn-pad{transform:scale(.8);transform-origin:bottom right}
  .sn-banner{top:14%}
  .sn-toast{top:calc(var(--safe-top) + 70px)}
}
`;
