// Runaway Toy Express's interface: a 2026 toy-shelf look — glossy candy-coloured buttons that press in, soft clay
// panels with warm cream text, a ticket-shaped stage card with a perforated edge, a brass-and-teal logo, a train-track
// progress bar with a little locomotive racing to the end, hearts and coins that pop, and banners that slide in for
// "… started!", every leg, the brake and the outlaw. Phone first (safe areas, big targets, no blur over the game);
// animations are transform / opacity only.
export const EXPRESS_CSS = `
.ex-root{position:absolute;inset:0;overflow:hidden;background:#1a1020;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.ex-root *{box-sizing:border-box}
.ex-stage{position:absolute;inset:0}
.ex-canvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}
.ex-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.02em}
.ex-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.ex-ui > *{pointer-events:auto}
.ex-glass{background:rgba(28,16,30,.72);border:2px solid rgba(255,255,255,.14);border-radius:18px}
.ex-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .8rem .3rem .35rem;border-radius:999px;font-weight:800;font-size:15px;line-height:1;background:rgba(28,16,30,.78);border:2px solid rgba(255,255,255,.16);box-shadow:0 3px 0 rgba(0,0,0,.25)}
/* buttons: glossy toy buttons that press in */
.ex-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:18px;font-weight:800;cursor:pointer;color:#2a1608;background:linear-gradient(180deg,#FFF6E4,#F0DDBA);box-shadow:0 6px 0 #B8926A,0 10px 20px -8px rgba(0,0,0,.5),inset 0 2px 0 rgba(255,255,255,.8);transition:transform .1s ease,box-shadow .1s ease}
.ex-btn:active{transform:translateY(5px);box-shadow:0 1px 0 #B8926A,inset 0 2px 0 rgba(255,255,255,.8)}
.ex-btn:focus-visible{outline:3px solid #5BE8D8;outline-offset:3px}
.ex-cta{color:#fff;background:linear-gradient(180deg,#FF9A5A 0%,#F2602E 55%,#D8441E 100%);box-shadow:0 7px 0 #8A2A10,0 16px 30px -10px rgba(255,110,50,.75),inset 0 2px 0 rgba(255,220,180,.7);text-shadow:0 2px 0 rgba(110,30,0,.5)}
.ex-cta:active{box-shadow:0 2px 0 #8A2A10,inset 0 2px 0 rgba(255,220,180,.7)}
.ex-teal{color:#fff;background:linear-gradient(180deg,#5BE8D8,#22A8A0);box-shadow:0 6px 0 #106A64,inset 0 2px 0 rgba(220,255,250,.7);text-shadow:0 2px 0 rgba(0,70,60,.45)}
.ex-teal:active{box-shadow:0 1px 0 #106A64,inset 0 2px 0 rgba(220,255,250,.7)}
.ex-ghost{color:#fff;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 4px 0 rgba(0,0,0,.3)}
.ex-ghost:active{box-shadow:inset 0 0 0 2px rgba(255,255,255,.22)}
.ex-btn:disabled{opacity:.45;cursor:default}
/* the logo */
.ex-logo{display:flex;flex-direction:column;align-items:center;line-height:.86;filter:drop-shadow(0 8px 0 rgba(30,10,10,.35))}
.ex-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(20px,6vw,34px);letter-spacing:.32em;color:#FFE7B8;text-shadow:0 3px 0 #8A3A1A;animation:ex-in .5s ease both}
.ex-logo .b{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,96px);color:#FFB84A;text-shadow:0 3px 0 #C8501E,0 6px 0 #8A2A10,0 9px 0 #4A1408,0 14px 18px rgba(0,0,0,.4);animation:ex-in .6s cubic-bezier(.2,1.4,.4,1) .08s both}
.ex-logo .c{margin-top:6px;display:flex;align-items:center;gap:10px;font-family:var(--font-lilita),sans-serif;font-size:clamp(26px,8vw,54px);color:#5BE8D8;text-shadow:0 3px 0 #1A7A72,0 6px 0 #0A3A36,0 10px 14px rgba(0,0,0,.35);animation:ex-in .6s cubic-bezier(.2,1.4,.4,1) .16s both}
@keyframes ex-in{0%{transform:translateY(-30px) scale(.8);opacity:0}100%{transform:none;opacity:1}}
.ex-tag{margin-top:10px;font-weight:800;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,240,220,.95);text-shadow:0 2px 0 #000}
/* home */
.ex-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;
  padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);
  background:linear-gradient(180deg,rgba(20,8,16,.45) 0%,rgba(20,8,16,0) 28%,rgba(20,8,16,0) 46%,rgba(20,8,16,.82) 100%)}
.ex-ticket{position:relative;width:min(430px,100%);padding:14px 16px 12px 22px;color:#3A2014;background:linear-gradient(180deg,#FFF4DC,#F6E2BC);border-radius:16px;box-shadow:0 8px 0 #B8926A,0 18px 30px -12px rgba(0,0,0,.6)}
.ex-ticket::before{content:"";position:absolute;left:8px;top:10px;bottom:10px;width:0;border-left:3px dotted rgba(140,90,50,.45)}
.ex-ticket .strip{position:absolute;right:0;top:0;bottom:0;width:10px;border-radius:0 16px 16px 0;background:var(--acc)}
.ex-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#3A2014;color:#FFE7B8;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.ex-legs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.ex-leg{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;background:rgba(58,32,20,.1);font-size:11px;font-weight:800;color:#5A3420}
.ex-leg.now{background:#F2602E;color:#fff}
.ex-leg.done{opacity:.5;text-decoration:line-through}
.ex-track{position:relative;height:10px;border-radius:6px;background:repeating-linear-gradient(90deg,#8A5A30 0 4px,transparent 4px 9px),linear-gradient(#6A6A74,#6A6A74) 0 50%/100% 2px no-repeat;margin-top:10px}
.ex-track i{position:absolute;left:0;top:-3px;height:16px;border-radius:8px;background:linear-gradient(90deg,rgba(242,96,46,.0),rgba(242,96,46,.55))}
.ex-track b{position:absolute;top:-9px;width:22px;height:22px;margin-left:-11px;display:grid;place-items:center}
/* HUD */
.ex-hud{position:absolute;inset:0;pointer-events:none}
.ex-hud > *{transition:opacity .35s ease}
.ex-hud.ex-cine > *:not(.ex-keep){opacity:0}
.ex-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px}
.ex-hearts{display:flex;gap:3px}
.ex-hearts.shake{animation:ex-shake .45s ease}
@keyframes ex-shake{0%,100%{transform:none}20%{transform:translateX(-6px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(2px)}}
.ex-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:6px;width:min(64vw,360px)}
.ex-where{display:flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;font-weight:900;font-size:12.5px;white-space:nowrap;background:rgba(28,16,30,.78);border:2px solid rgba(255,255,255,.14)}
.ex-where em{font-style:normal;color:#FFB84A}
.ex-run{position:relative;width:100%;height:14px;border-radius:8px;background:rgba(28,16,30,.75);border:2px solid rgba(255,255,255,.14);overflow:visible}
.ex-run .rails{position:absolute;inset:3px 6px;border-radius:4px;background:repeating-linear-gradient(90deg,rgba(255,220,170,.35) 0 3px,transparent 3px 8px)}
.ex-run .fill{position:absolute;left:4px;top:3px;bottom:3px;border-radius:4px;background:linear-gradient(90deg,#FFB84A,#F2602E);transition:width .2s linear}
.ex-run .loco{position:absolute;right:-6px;top:-8px}
.ex-run .me{position:absolute;top:-9px;margin-left:-10px;transition:left .2s linear}
.ex-tr{position:absolute;right:calc(var(--safe-right) + 64px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
@media (max-width:520px){.ex-tc{top:calc(var(--safe-top) + 52px);width:min(80vw,340px)}.ex-tr{right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 10px);flex-direction:row}.ex-tr .ex-pill{font-size:14px;padding:.25rem .6rem .25rem .3rem}}
.ex-powers{display:flex;gap:6px}
.ex-power{position:relative;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(28,16,30,.82)}
.ex-power svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.ex-boss{width:100%;padding:6px 10px 8px;text-align:center;border-radius:14px;background:rgba(40,10,14,.82);border:2px solid rgba(255,120,120,.35)}
.ex-boss p{font-family:var(--font-lilita),sans-serif;font-size:14px;color:#FF8A7A;letter-spacing:.06em}
.ex-boss .hp{display:flex;gap:4px;justify-content:center;margin-top:4px}
.ex-boss .hp i{width:22px;height:9px;border-radius:5px;background:#FF4A5A;box-shadow:inset 0 2px 0 rgba(255,255,255,.4)}
.ex-boss .hp i.off{background:rgba(255,255,255,.15);box-shadow:none}
.ex-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:40%;padding:8px 18px;border-radius:999px;font-family:var(--font-lilita),sans-serif;font-size:22px;letter-spacing:.04em;color:#2a1608;background:linear-gradient(180deg,#FFE07A,#F2B030);box-shadow:0 5px 0 #8A5A10;white-space:nowrap;z-index:8;pointer-events:none}
.ex-keys{position:absolute;bottom:calc(var(--safe-bottom) + 14px);left:50%;transform:translateX(-50%);font-size:12.5px;font-weight:800;opacity:.92;white-space:nowrap;padding:7px 14px}
.ex-hint{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 18%);transform:translateX(-50%);display:flex;gap:14px;align-items:center;pointer-events:none;opacity:.9}
.ex-hand{width:54px;height:54px;border-radius:50%;display:grid;place-items:center;background:rgba(28,16,30,.6);border:2px solid rgba(255,255,255,.3)}
.ex-hand.l svg{animation:ex-swl 1.4s ease-in-out infinite}.ex-hand.r svg{animation:ex-swr 1.4s ease-in-out infinite}.ex-hand.u svg{animation:ex-swu 1.4s ease-in-out infinite}.ex-hand.d svg{animation:ex-swd 1.4s ease-in-out infinite}
@keyframes ex-swl{0%,100%{transform:translateX(8px)}50%{transform:translateX(-8px)}}
@keyframes ex-swr{0%,100%{transform:translateX(-8px)}50%{transform:translateX(8px)}}
@keyframes ex-swu{0%,100%{transform:translateY(8px)}50%{transform:translateY(-8px)}}
@keyframes ex-swd{0%,100%{transform:translateY(-8px)}50%{transform:translateY(8px)}}
/* banners and toasts */
.ex-banner{position:absolute;left:0;right:0;top:24%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.ex-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(32px,9.5vw,70px);line-height:.98;color:var(--c,#fff);text-shadow:0 3px 0 rgba(60,20,10,.9),0 7px 0 rgba(0,0,0,.35),0 12px 24px rgba(0,0,0,.35)}
.ex-sub{margin-top:10px;font-weight:900;font-size:15px;letter-spacing:.04em;color:#FFF4DC;padding:6px 14px;border-radius:999px;background:rgba(28,16,30,.78)}
.ex-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 118px);padding:8px 16px;border-radius:999px;font-weight:900;white-space:nowrap;z-index:12;pointer-events:none;font-size:14px;background:rgba(28,16,30,.85);border:2px solid rgba(255,255,255,.16)}
.ex-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 90px 24px rgba(255,40,60,.55);animation:ex-fl .45s ease-out forwards}
@keyframes ex-fl{0%{opacity:.9}100%{opacity:0}}
.ex-white{position:absolute;inset:0;pointer-events:none;background:#FFF4E0;animation:ex-wh .5s ease-out forwards;z-index:7}
@keyframes ex-wh{0%{opacity:.85}100%{opacity:0}}
/* sheets */
.ex-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:#2A1A28;border-top:4px solid #FFB84A;border-radius:24px 24px 0 0;z-index:20}
@media (min-width:760px){.ex-sheet{width:min(760px,94vw);margin:0 auto}}
.ex-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.ex-scroll::-webkit-scrollbar{display:none}
.ex-veil{position:absolute;inset:0;background:rgba(10,4,10,.6);z-index:19}
.ex-tabs{display:flex;gap:6px;margin-bottom:10px}
.ex-tab{flex:1;padding:9px 6px;border-radius:14px;font-weight:900;font-size:13.5px;color:#fff;background:rgba(255,255,255,.07);border:2px solid transparent;cursor:pointer}
.ex-tab.on{border-color:#FFB84A;background:rgba(255,184,74,.16)}
.ex-item{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.06);margin-top:8px;border:2px solid transparent}
.ex-item.sel{border-color:#5BE8D8}
.ex-dots{display:flex;gap:4px;margin-top:5px}
.ex-dots i{width:14px;height:7px;border-radius:4px;background:rgba(255,255,255,.18)}
.ex-dots i.on{background:#FFB84A}
.ex-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.ex-world{position:relative;aspect-ratio:16/11;overflow:hidden;border-radius:16px;background:#222}
.ex-world canvas{position:absolute;inset:0;width:100%;height:100%}
.ex-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,0));font-weight:800;font-size:13.5px}
.ex-world.lock{filter:grayscale(.85) brightness(.55)}
.ex-world.now{outline:3px solid #FFB84A;outline-offset:-3px}
.ex-swatch{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;box-shadow:inset 0 -4px 0 rgba(0,0,0,.2)}
/* the controls tutorial */
.ex-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(10,4,10,.72)}
.ex-tutcard{width:min(500px,100%);max-height:100%;overflow-y:auto;padding:18px 18px 16px;border-radius:24px;background:#2A1A28;border:3px solid #FFB84A;color:#fff}
.ex-tutbody{margin-top:8px;font-size:15.5px;line-height:1.45}
.ex-tutbody p{margin-top:10px}
.ex-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;border-radius:16px;background:rgba(255,255,255,.05);margin-top:6px}
.ex-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:9px;background:linear-gradient(180deg,#FFF6E4,#E8D4B0);color:#2a1608;font-weight:900;font-size:15px;box-shadow:0 4px 0 #8A6A4A}
.ex-key.wide{min-width:80px;font-size:13px}
.ex-pad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.ex-pad .dot{width:66px;height:66px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 35%,var(--b1),color-mix(in srgb,var(--b1) 55%,#000));box-shadow:0 5px 0 rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.35)}
.ex-pad small{font-weight:900;font-size:10.5px;letter-spacing:.12em}
.ex-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.ex-dotsrow i{width:9px;height:9px;border-radius:5px;background:rgba(255,255,255,.2)}
.ex-dotsrow i.on{background:#FFB84A;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .ex-home{padding:calc(var(--safe-top) + 3.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .ex-home > div:first-child{flex:none}
  .ex-home > div:last-child{width:min(430px,56vw);gap:8px}
  .ex-home .ex-legs{display:none}
  .ex-logo .b{font-size:clamp(36px,11vh,64px)}.ex-logo .c{font-size:clamp(22px,7vh,40px)}
  .ex-banner{top:14%}
  .ex-toast{top:calc(var(--safe-top) + 64px)}
  .ex-tc{top:calc(var(--safe-top) + 8px)}
}
`;
