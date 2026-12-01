// Jetstorm Squadron's interface: a 2026 holographic flight-deck look — dark smoked-glass panels with cut corners and
// cyan edge light, amber warnings, a segmented health bar and boost gauge, an objective strip with a progress bar,
// big round thumb controls (a floating stick on the left; FIRE, MISSILE with its lock ring, BOMB with its kind
// arrow, BOOST and FLARE on the right), radio calls from the commander, banners that slide in for "… started!",
// every phase and every boss, and safe areas on every edge. Phone first; no blur over the game; transform / opacity
// animations only.
export const JET_CSS = `
.jt-root{position:absolute;inset:0;overflow:hidden;background:#05080e;color:#EAF6FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.jt-root *{box-sizing:border-box}
.jt-stage{position:absolute;inset:0}
.js-canvas,.js-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.js-overlay{pointer-events:none;z-index:2}
.jt-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.jt-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.jt-ui > *{pointer-events:auto}
.jt-cut{clip-path:polygon(10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px)}
.jt-glass{background:linear-gradient(180deg,rgba(14,26,38,.86),rgba(8,14,22,.86));border:1.5px solid rgba(120,230,255,.28);box-shadow:inset 0 1px 0 rgba(160,240,255,.18),0 8px 24px -12px rgba(0,0,0,.8)}
.jt-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .8rem .3rem .45rem;font-weight:800;font-size:15px;line-height:1}
/* buttons */
.jt-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;color:#06121a;background:linear-gradient(180deg,#EAFBFF,#9AD8EA);box-shadow:0 5px 0 #3A7A8A,0 10px 22px -10px rgba(0,0,0,.7);transition:transform .1s ease,box-shadow .1s ease;letter-spacing:.04em}
.jt-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #3A7A8A}
.jt-btn:focus-visible{outline:3px solid #6AF0FF;outline-offset:3px}
.jt-cta{color:#1A0A00;background:linear-gradient(180deg,#FFD86A 0%,#FFB020 55%,#E88A10 100%);box-shadow:0 6px 0 #8A4A08,0 16px 32px -10px rgba(255,170,40,.6);text-transform:uppercase}
.jt-cta:active{box-shadow:0 2px 0 #8A4A08}
.jt-ghost{color:#DFF6FF;background:rgba(120,230,255,.08);box-shadow:inset 0 0 0 1.5px rgba(120,230,255,.35),0 4px 0 rgba(0,0,0,.4)}
.jt-ghost:active{box-shadow:inset 0 0 0 1.5px rgba(120,230,255,.35)}
.jt-btn:disabled{opacity:.45;cursor:default}
/* the logo */
.jt-logo{display:flex;flex-direction:column;align-items:center;line-height:.9;filter:drop-shadow(0 10px 18px rgba(0,0,0,.6))}
.jt-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(48px,14.5vw,104px);font-style:italic;background:linear-gradient(180deg,#FFFFFF 0%,#BFEFFF 45%,#4AC8E8 100%);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:2px rgba(10,40,60,.6);letter-spacing:.02em;transform:skewX(-6deg);animation:jt-in .6s cubic-bezier(.2,1.3,.4,1) both}
.jt-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(20px,6vw,40px);letter-spacing:.38em;color:#FFC04A;text-shadow:0 2px 0 #6A3A00,0 0 18px rgba(255,180,60,.5);transform:skewX(-6deg);animation:jt-in .6s cubic-bezier(.2,1.3,.4,1) .1s both}
.jt-logo .streak{height:3px;width:min(70vw,420px);margin-top:8px;background:linear-gradient(90deg,transparent,#6AF0FF,transparent);animation:jt-streak 2.4s ease-in-out infinite}
@keyframes jt-in{0%{transform:translateX(-40px) skewX(-6deg);opacity:0}100%{transform:skewX(-6deg);opacity:1}}
@keyframes jt-streak{0%,100%{opacity:.35;transform:scaleX(.6)}50%{opacity:1;transform:scaleX(1)}}
.jt-tag{margin-top:10px;font-weight:800;font-size:12.5px;letter-spacing:.24em;text-transform:uppercase;color:rgba(220,245,255,.92);text-shadow:0 2px 0 #000}
.jt-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(4,8,14,.45) 0%,rgba(4,8,14,0) 28%,rgba(4,8,14,0) 45%,rgba(4,8,14,.86) 100%)}
.jt-card{position:relative;width:min(440px,100%);padding:14px 16px 12px}
.jt-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;background:#6AF0FF;color:#04121a;font-weight:900;font-size:11px;letter-spacing:.14em;text-transform:uppercase}
.jt-phases{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.jt-ph{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;background:rgba(120,230,255,.1);font-size:11px;font-weight:800;color:#BFEFFF}
.jt-ph.now{background:#FFB020;color:#1A0A00}
.jt-ph.done{opacity:.45;text-decoration:line-through}
.jt-bar{height:7px;background:rgba(120,230,255,.12);margin-top:10px}
.jt-bar i{display:block;height:100%;background:linear-gradient(90deg,#4AC8E8,#6AF0FF)}
/* HUD */
.jt-hud{position:absolute;inset:0;pointer-events:none}
.jt-hud > *{transition:opacity .35s ease}
.jt-hud.jt-cine > *:not(.jt-keep){opacity:0}
.jt-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:5px;width:min(44vw,220px)}
.jt-hp{position:relative;height:15px;padding:2px;background:rgba(6,12,18,.85);border:1.5px solid rgba(120,230,255,.35)}
.jt-hp i{display:block;height:100%;background:repeating-linear-gradient(90deg,var(--hc) 0 8px,color-mix(in srgb,var(--hc) 65%,#000) 8px 10px);transition:width .15s linear}
.jt-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000;letter-spacing:.06em}
.jt-boost{height:6px;background:rgba(6,12,18,.85)}
.jt-boost i{display:block;height:100%;background:linear-gradient(90deg,#FF8A2A,#FFE04A)}
.jt-lives{display:flex;gap:3px}
.jt-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(58vw,380px)}
.jt-obj{width:100%;padding:5px 10px 7px;text-align:center}
.jt-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.05em;color:#FFC04A;line-height:1.1}
.jt-obj .l{font-weight:800;font-size:11.5px;opacity:.9}
.jt-obj .bar{height:5px;background:rgba(120,230,255,.15);margin-top:4px}
.jt-obj .bar i{display:block;height:100%;background:#6AF0FF;transition:width .25s}
.jt-side{width:100%;display:flex;align-items:center;gap:6px;padding:3px 8px;font-size:11px;font-weight:900;letter-spacing:.06em}
.jt-side .bar{flex:1;height:6px;background:rgba(255,255,255,.12)}
.jt-side .bar i{display:block;height:100%}
.jt-tr{position:absolute;right:calc(var(--safe-right) + 64px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
@media (max-width:560px){.jt-tc{top:calc(var(--safe-top) + 54px);width:min(64vw,330px)}.jt-tr{right:calc(var(--safe-right) + 62px)}.jt-tl{width:min(36vw,170px)}}
.jt-pwr{padding:2px 8px;font-weight:900;font-size:11px;color:#FFC04A;letter-spacing:.08em}
.jt-powers{display:flex;gap:5px;margin-top:2px}
.jt-power{position:relative;width:34px;height:34px;display:grid;place-items:center;background:rgba(6,12,18,.85)}
.jt-power svg.jt-ring{position:absolute;inset:0;transform:rotate(-90deg)}
/* thumb controls */
.jt-move{position:absolute;top:28%;bottom:0;left:0;width:48%;pointer-events:auto}
.jt-stick{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:2px solid rgba(120,230,255,.4);background:radial-gradient(circle,rgba(20,40,56,.35),rgba(6,12,18,.25));pointer-events:none;transition:opacity .2s}
.jt-stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#EAFBFF,#7ACCE0);box-shadow:0 4px 0 rgba(0,0,0,.35),0 0 18px rgba(106,240,255,.5)}
.jt-stick.idle{opacity:.4}
.jt-acts{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:220px;height:230px;pointer-events:none}
.jt-act{position:absolute;pointer-events:auto;border:0;border-radius:50%;display:grid;place-items:center;color:#fff;cursor:pointer;background:radial-gradient(circle at 50% 30%,var(--b1),var(--b2));box-shadow:0 6px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.35),0 0 0 2px rgba(255,255,255,.12);transition:transform .07s,box-shadow .07s}
.jt-act.on{transform:translateY(5px) scale(.95);box-shadow:0 1px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.35)}
.jt-act.off{filter:grayscale(.8);opacity:.55}
.jt-act small{position:absolute;bottom:-16px;font-weight:900;font-size:10px;letter-spacing:.12em;white-space:nowrap;text-shadow:0 1px 3px #000}
.jt-act .cnt{color:#fff;position:absolute;right:-5px;top:-5px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:11px;background:#08121a;border:2px solid #6AF0FF;font-size:11.5px;font-weight:900}
.jt-act svg.jt-ring{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);transform:rotate(-90deg);pointer-events:none}
.jt-fire{right:0;bottom:0;width:96px;height:96px;--b1:#FF7A5A;--b2:#C8202A}
.jt-miss{right:104px;bottom:10px;width:70px;height:70px;--b1:#FFD86A;--b2:#D88A10;color:#2a1600}
.jt-bomb{right:16px;bottom:118px;width:62px;height:62px;--b1:#8AA86A;--b2:#3A5A2A}
.jt-boostb{right:96px;bottom:104px;width:54px;height:54px;--b1:#7AE0FF;--b2:#1E7AB8}
.jt-flare{right:170px;bottom:92px;width:44px;height:44px;--b1:#FFB0E0;--b2:#B83A8A}
.jt-kind{position:absolute;right:70px;bottom:172px;width:28px;height:28px;border-radius:50%;border:2px solid rgba(255,255,255,.7);background:#FFC04A;color:#2a1600;display:grid;place-items:center;pointer-events:auto;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.4)}
@media (hover:hover) and (pointer:fine){.jt-acts{transform:scale(.8);transform-origin:bottom right}}
.jt-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:calc(var(--safe-left) + 12px);font-size:12px;font-weight:800;padding:7px 12px;white-space:nowrap}
/* banners, warnings, radio */
.jt-banner{position:absolute;left:0;right:0;top:25%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.jt-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,68px);line-height:1;font-style:italic;color:var(--c,#fff);text-shadow:0 3px 0 rgba(0,0,0,.8),0 0 26px color-mix(in srgb,var(--c,#fff) 50%,transparent)}
.jt-sub{margin-top:10px;font-weight:900;font-size:14.5px;letter-spacing:.06em;color:#EAF6FF;padding:6px 14px;background:rgba(6,12,18,.82);border:1px solid rgba(120,230,255,.3)}
.jt-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:38%;padding:7px 18px;font-family:var(--font-lilita),sans-serif;font-size:22px;letter-spacing:.06em;color:#1A0A00;background:linear-gradient(180deg,#FFD86A,#FF9A20);box-shadow:0 0 0 2px #FFF0B0,0 6px 20px -6px rgba(255,150,40,.8);z-index:8;pointer-events:none}
.jt-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:7px 16px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.jt-radio{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 160px);max-width:min(72vw,330px);display:flex;gap:8px;align-items:center;padding:7px 10px 7px 7px;font-weight:800;font-size:12.5px;z-index:11;pointer-events:none}
.jt-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 100px 26px rgba(255,40,40,.5);animation:jt-fl .45s ease-out forwards}
@keyframes jt-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.jt-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:#0A121C;border-top:3px solid #6AF0FF;z-index:20}
@media (min-width:760px){.jt-sheet{width:min(780px,94vw);margin:0 auto}}
.jt-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.jt-scroll::-webkit-scrollbar{display:none}
.jt-veil{position:absolute;inset:0;background:rgba(2,6,10,.62);z-index:19}
.jt-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.jt-tab{flex:1;min-width:64px;padding:8px 6px;font-weight:900;font-size:12.5px;letter-spacing:.04em;color:#DFF6FF;background:rgba(120,230,255,.07);border:1.5px solid transparent;cursor:pointer}
.jt-tab.on{border-color:#6AF0FF;background:rgba(106,240,255,.16)}
.jt-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(120,230,255,.06);margin-top:8px;border:1.5px solid transparent}
.jt-item.sel{border-color:#FFC04A}
.jt-dots{display:flex;gap:4px;margin-top:5px}
.jt-dots i{width:14px;height:6px;background:rgba(255,255,255,.18)}
.jt-dots i.on{background:#6AF0FF}
.jt-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.85}
.jt-stat span{padding:1px 6px;background:rgba(120,230,255,.1)}
.jt-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.jt-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111}
.jt-world canvas{position:absolute;inset:0;width:100%;height:100%}
.jt-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,0));font-weight:800;font-size:13px}
.jt-world.lock{filter:grayscale(.85) brightness(.55)}
.jt-world.now{outline:2px solid #FFC04A;outline-offset:-2px}
/* tutorial */
.jt-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(2,6,10,.75)}
.jt-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.jt-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.jt-tutbody p{margin-top:10px}
.jt-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(120,230,255,.06);margin-top:6px}
.jt-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;background:linear-gradient(180deg,#EAFBFF,#9AD8EA);color:#06121a;font-weight:900;font-size:14px;box-shadow:0 4px 0 #3A7A8A}
.jt-key.wide{min-width:80px;font-size:12.5px}
.jt-pad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.jt-pad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,var(--b1),color-mix(in srgb,var(--b1) 50%,#000));box-shadow:0 5px 0 rgba(0,0,0,.45)}
.jt-pad small{font-weight:900;font-size:10px;letter-spacing:.12em}
.jt-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.jt-dotsrow i{width:9px;height:9px;background:rgba(255,255,255,.2)}
.jt-dotsrow i.on{background:#6AF0FF;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .jt-home{padding:calc(var(--safe-top) + 3.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .jt-home > div:last-child{width:min(440px,56vw);gap:8px}
  .jt-home .jt-phases{display:none}
  .jt-logo .a{font-size:clamp(36px,11vh,70px)}
  .jt-acts{transform:scale(.78);transform-origin:bottom right}
  .jt-banner{top:14%}
  .jt-toast{top:calc(var(--safe-top) + 70px)}
  .jt-tc{top:calc(var(--safe-top) + 8px)}
  .jt-radio{bottom:calc(var(--safe-bottom) + 100px)}
}
`;
