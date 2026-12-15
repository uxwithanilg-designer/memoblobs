// Featherbolt Wars' interface: a 2026 "toy-box dusk" look — creamy porcelain panels with a pearly inner edge and a soft
// sunset underglow, deep plum ink, ember-orange candy buttons that press down, sky-teal accents, a lightning-feather
// crest behind the logo, and phone-first controls (drag anywhere to pull and aim, tap anywhere for the trick, the flock
// lined up bottom-left, BOMB and POWER buttons bottom-right, a fort-view toggle). Banners pop in for "Stage … started!",
// every fort and "Fort cleared!" with no pages in between. Safe areas on every edge, no blur over the game,
// transform / opacity animations only.
export const BOLT_CSS = `
.fb-root{position:absolute;inset:0;overflow:hidden;background:#8FC8F0;color:#2A1840;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.fb-root *{box-sizing:border-box}
.fb-stage{position:absolute;inset:0}
.fb-canvas,.fb-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.fb-canvas{touch-action:none}
.fb-overlay{pointer-events:none;z-index:2}
.fb-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.fb-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.fb-ui > *{pointer-events:auto}
.fb-glass{background:linear-gradient(170deg,rgba(255,252,247,.95),rgba(255,243,232,.9));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.95),inset 0 -3px 0 rgba(255,150,110,.22),0 14px 28px -16px rgba(40,20,70,.6);border-radius:22px}
.fb-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.38rem .85rem .38rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.fb-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:18px;transition:transform .1s ease;color:#10324a;background:linear-gradient(180deg,#F0FCFF 0%,#9AE4F2 52%,#3AB8D8 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.9),inset 0 -5px 0 #1A86A8,0 10px 20px -10px rgba(30,140,180,.7)}
.fb-btn:active{transform:translateY(3px) scale(.99)}
.fb-btn:focus-visible{outline:3px solid #FF8A3A;outline-offset:3px}
.fb-cta{color:#fff;text-shadow:0 2px 0 rgba(140,20,20,.6);background:linear-gradient(180deg,#FFC870 0%,#FF7A3A 48%,#E8343A 100%);box-shadow:inset 0 2px 0 rgba(255,236,200,.9),inset 0 -6px 0 #A81E2A,0 14px 28px -12px rgba(232,60,50,.75);text-transform:uppercase}
.fb-ghost{color:#2A1840;background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,240,230,.86));box-shadow:inset 0 0 0 1.5px #fff,inset 0 -4px 0 rgba(255,140,100,.3),0 8px 18px -12px rgba(40,20,70,.55)}
.fb-btn:disabled{opacity:.5;cursor:default}
/* logo: a lightning feather crest behind two words */
.fb-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 18px rgba(40,10,70,.5))}
.fb-logo .crest{position:absolute;left:50%;top:50%;width:clamp(170px,48vw,330px);transform:translate(-50%,-52%);z-index:-1;animation:fb-float 5s ease-in-out infinite}
@keyframes fb-float{0%,100%{transform:translate(-50%,-52%) rotate(-4deg)}50%{transform:translate(-50%,-58%) rotate(4deg)}}
.fb-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(40px,12.5vw,96px);letter-spacing:.03em;color:#FFFFFF;-webkit-text-stroke:3px #2A1048;paint-order:stroke fill;text-shadow:0 4px 0 #FF7A3A,0 8px 0 #2A1048,0 0 34px rgba(255,170,90,.6);animation:fb-in .6s cubic-bezier(.2,1.5,.4,1) both}
.fb-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(38px,12vw,90px);letter-spacing:.2em;color:#FFE04A;-webkit-text-stroke:3px #2A1048;paint-order:stroke fill;text-shadow:0 4px 0 #E8343A,0 8px 0 #2A1048,0 0 30px rgba(255,220,90,.6);animation:fb-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
@keyframes fb-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.fb-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(255,252,247,.92);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#5A2A6A;box-shadow:0 6px 14px -8px rgba(40,10,70,.5)}
@media (max-width:440px){.fb-tag{font-size:10.5px;letter-spacing:.1em;padding:5px 12px;white-space:nowrap}}
.fb-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(255,236,214,.3) 0%,rgba(255,236,214,0) 26%,rgba(255,236,214,0) 46%,rgba(40,16,70,.6) 100%)}
.fb-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.fb-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#3AB8D8;color:#fff;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.fb-forts{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.fb-f{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(58,184,216,.14);font-size:11px;font-weight:800;color:#3A2A5A}
.fb-f.now{background:#FF7A3A;color:#fff}
.fb-f.done{opacity:.5;text-decoration:line-through}
.fb-f.boss{background:rgba(232,52,58,.16);color:#A81E2A}
.fb-f.boss.now{background:#E8343A;color:#fff}
.fb-bar{height:8px;border-radius:99px;background:rgba(42,24,64,.12);margin-top:10px;overflow:hidden}
.fb-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AB8D8,#FFE04A,#FF7A3A)}
/* HUD */
.fb-hud{position:absolute;inset:0;pointer-events:none}
.fb-hud > *{transition:opacity .35s ease}
.fb-hud.fb-cine > *:not(.fb-keep){opacity:0}
.fb-hud button{pointer-events:auto}
.fb-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:5px}
.fb-hearts{display:flex;align-items:center;gap:2px;padding:6px 10px;border-radius:16px}
.fb-stg{font-weight:900;font-size:11px;letter-spacing:.06em;padding:4px 10px;border-radius:12px;color:#5A2A6A;white-space:nowrap}
.fb-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(50vw,400px)}
.fb-obj{width:100%;padding:7px 14px 9px;text-align:center}
.fb-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fb-obj .l{font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fb-obj .bar{height:7px;border-radius:99px;background:rgba(42,24,64,.12);margin-top:5px;overflow:hidden}
.fb-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AB8D8,#9AE4F2,#FFE04A);transition:width .25s}
.fb-dots{display:flex;gap:5px;justify-content:center;margin-top:5px}
.fb-dots i{width:16px;height:6px;border-radius:3px;background:rgba(42,24,64,.16)}
.fb-dots i.done{background:#3AB8D8}
.fb-dots i.now{background:#FF7A3A;width:24px}
.fb-dots i.boss{background:rgba(232,52,58,.35)}
.fb-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px;color:#A81E2A}
.fb-boss .bar{flex:1;height:11px;border-radius:99px;background:rgba(42,24,64,.14);overflow:hidden}
.fb-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#E8343A,#FF9A3A);transition:width .2s}
.fb-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.fb-score{font-family:var(--font-lilita),sans-serif;font-size:18px;color:#fff;-webkit-text-stroke:2px #2A1048;paint-order:stroke fill;text-shadow:0 3px 0 rgba(40,10,70,.35);padding-right:4px}
.fb-armed{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:160px}
.fb-armed span{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:rgba(255,252,247,.95);box-shadow:inset 0 0 0 2px var(--c),0 4px 10px -6px rgba(40,10,70,.6);animation:fb-pulse 1.4s ease-in-out infinite}
@keyframes fb-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
@media (max-width:560px){
  .fb-tc{top:calc(var(--safe-top) + 58px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .fb-tr{right:calc(var(--safe-right) + 56px);gap:4px}
  .fb-tr .fb-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .fb-score{font-size:15px}
}
/* the flock, bottom-left */
.fb-flock{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 12px);display:flex;align-items:flex-end;gap:4px;padding:6px 10px 6px 6px;border-radius:20px;max-width:60vw}
.fb-flock .now{display:flex;align-items:center;gap:6px;padding-right:6px;margin-right:2px;border-right:1.5px solid rgba(42,24,64,.12)}
.fb-flock .now p{font-weight:900;font-size:12px;line-height:1.1;max-width:120px}
.fb-flock .now small{display:block;font-weight:700;font-size:10px;opacity:.7;line-height:1.15;max-width:130px;white-space:normal}
.fb-flock .q{display:flex;align-items:flex-end;gap:2px;overflow:hidden}
.fb-flock .more{font-weight:900;font-size:11px;padding:0 2px 4px;opacity:.75}
/* the right-hand buttons */
.fb-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none}
.fb-row{display:flex;gap:10px;align-items:flex-end}
.fb-act{position:relative;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;width:64px;height:64px;background:radial-gradient(circle at 50% 28%,color-mix(in srgb,var(--b1) 45%,#fff) 0%,var(--b1) 48%,color-mix(in srgb,var(--b1) 62%,#000) 100%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.75),inset 0 -6px 0 rgba(0,0,0,.2),0 10px 20px -8px color-mix(in srgb,var(--b1) 60%,#000);transition:transform .07s}
.fb-act:active{transform:scale(.92)}
.fb-act.on{box-shadow:inset 0 0 0 3px #fff,0 0 0 4px var(--b1),0 0 22px 4px color-mix(in srgb,var(--b1) 70%,transparent)}
.fb-act small{position:absolute;bottom:-16px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(20,10,40,.9)}
.fb-act .cnt{position:absolute;right:-5px;top:-5px;min-width:24px;height:22px;padding:0 6px;display:grid;place-items:center;border-radius:11px;background:#fff;color:#2A1840;border:2px solid var(--b1);font-size:11px;font-weight:900}
.fb-act.off{filter:grayscale(.85);opacity:.55}
.fb-act.sm{width:48px;height:48px}
.fb-tray{display:grid;grid-template-columns:repeat(4,48px);gap:12px 8px;padding:10px 10px 18px;border-radius:20px;pointer-events:auto}
.fb-tray .fb-act{width:48px;height:48px}
.fb-tray .fb-act small{font-size:8.5px;bottom:-14px;letter-spacing:.04em}
@media (hover:hover) and (pointer:fine){.fb-pad{transform:scale(.9);transform-origin:bottom right}}
.fb-tap{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 96px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:8px 18px;border-radius:99px;font-weight:900;font-size:15px;white-space:nowrap;animation:fb-bob .7s ease-in-out infinite;pointer-events:none}
@keyframes fb-bob{0%,100%{transform:translate(-50%,0) scale(1)}50%{transform:translate(-50%,-4px) scale(1.05)}}
.fb-aimhint{position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6px;color:#fff;font-weight:900;font-size:14px;text-shadow:0 2px 6px rgba(20,10,40,.8);pointer-events:none;animation:fb-fade 1.6s ease-in-out infinite}
.fb-aimhint .hand{animation:fb-drag 1.6s ease-in-out infinite}
@keyframes fb-drag{0%{transform:translate(0,0)}60%{transform:translate(-46px,30px)}100%{transform:translate(-46px,30px);opacity:0}}
@keyframes fb-fade{0%,100%{opacity:.75}50%{opacity:1}}
.fb-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px}
/* banners, toasts */
.fb-banner{position:absolute;left:0;right:0;top:21%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.fb-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:3px #2A1048;paint-order:stroke fill;text-shadow:0 4px 0 color-mix(in srgb,var(--c,#fff) 55%,#000),0 7px 0 #2A1048,0 0 30px color-mix(in srgb,var(--c,#fff) 55%,transparent)}
.fb-sub{margin-top:12px;font-weight:900;font-size:14px;color:#2A1840;padding:7px 18px;border-radius:99px;background:rgba(255,252,247,.96);box-shadow:0 8px 18px -10px rgba(40,10,70,.6);max-width:94vw}
.fb-shine{position:absolute;left:50%;top:50%;width:min(96vw,620px);height:4px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);animation:fb-sweep .9s ease-out both;z-index:-1}
@keyframes fb-sweep{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.fb-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 132px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.fb-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(255,60,80,.5);animation:fb-fl .6s ease-out forwards}
@keyframes fb-fl{0%{opacity:.9}100%{opacity:0}}
.fb-bars{position:absolute;inset:0;pointer-events:none;z-index:3}
.fb-bars::before,.fb-bars::after{content:"";position:absolute;left:0;right:0;height:7vh;background:#120820;transition:transform .5s ease}
.fb-bars::before{top:0;transform:translateY(-100%)}
.fb-bars::after{bottom:0;transform:translateY(100%)}
.fb-bars.on::before,.fb-bars.on::after{transform:none}
/* sheets */
.fb-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#FFFBF6,#FFEFE4);box-shadow:inset 0 2px 0 #fff,0 -20px 40px rgba(40,10,70,.35);z-index:20;border-radius:26px 26px 0 0}
@media (min-width:760px){.fb-sheet{width:min(860px,94vw);margin:0 auto}}
.fb-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.fb-scroll::-webkit-scrollbar{display:none}
.fb-veil{position:absolute;inset:0;background:rgba(30,12,56,.45);z-index:19}
.fb-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(58,184,216,.12)}
.fb-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#3A2A5A;background:transparent;border:0;cursor:pointer;border-radius:12px}
.fb-tab.on{background:#FF7A3A;color:#fff;box-shadow:0 6px 14px -8px rgba(255,100,60,.8)}
.fb-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,.78);margin-top:8px;border-radius:18px;box-shadow:inset 0 0 0 1px rgba(255,180,150,.35)}
.fb-item.sel{background:rgba(58,184,216,.14);box-shadow:inset 0 0 0 2px #3AB8D8}
.fb-item.lock{opacity:.6}
.fb-lv{display:flex;gap:3px;margin-top:5px}
.fb-lv i{width:14px;height:6px;border-radius:3px;background:rgba(42,24,64,.15)}
.fb-lv i.on{background:#3AB8D8}
.fb-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.fb-stat span{padding:1px 7px;border-radius:99px;background:rgba(58,184,216,.15);color:#3A2A5A}
.fb-sub2{margin:14px 2px 2px;font-size:11px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#E8543A}
.fb-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.fb-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#8FC8F0;border-radius:18px;box-shadow:0 8px 16px -10px rgba(40,10,70,.5)}
.fb-world canvas{position:absolute;inset:0;width:100%;height:100%}
.fb-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(30,12,56,.86),rgba(30,12,56,0));font-weight:800;font-size:13px;color:#fff}
.fb-world.lock{filter:grayscale(.8) brightness(.7)}
.fb-world.now{box-shadow:inset 0 0 0 3px #FF7A3A,0 8px 16px -10px rgba(40,10,70,.5)}
.fb-help{display:flex;align-items:flex-start;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.78)}
/* how-to */
.fb-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(30,12,56,.55)}
.fb-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.fb-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.fb-tutbody p{margin-top:10px}
.fb-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(58,184,216,.1);margin-top:6px;border-radius:18px}
.fb-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:12px;background:linear-gradient(180deg,#FFFFFF,#EAF8FC);color:#2A1840;font-weight:900;font-size:14px;box-shadow:inset 0 -5px 0 #9AE4F2,0 4px 10px -6px rgba(40,10,70,.5)}
.fb-key.wide{min-width:80px;font-size:12.5px}
.fb-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.fb-dotsrow i{width:9px;height:9px;border-radius:50%;background:rgba(42,24,64,.18)}
.fb-dotsrow i.on{background:#FF7A3A}
@media (orientation:landscape) and (max-height:500px){
  .fb-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .fb-home > div:last-child{width:min(460px,56vw);gap:8px}
  .fb-home .fb-forts{display:none}
  .fb-logo .a{font-size:clamp(32px,11vh,68px)}
  .fb-logo .b{font-size:clamp(30px,10.5vh,64px)}
  .fb-pad{transform:scale(.82);transform-origin:bottom right}
  .fb-banner{top:13%}
  .fb-toast{top:calc(var(--safe-top) + 74px)}
  .fb-tc{width:min(42vw,360px)}
  .fb-flock{transform:scale(.88);transform-origin:bottom left}
  .fb-tap{bottom:calc(var(--safe-bottom) + 16px)}
}
`;
