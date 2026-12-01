// Horde Breakers' interface: a 2026 field-ops look — smoked olive-and-charcoal glass panels with a hazard-yellow edge,
// stencil-bold titles, toxic-green highlights for the horde, chunky press-down buttons, a health bar with a heart row,
// the squad's head-count, a sector card with its progress, a boss bar, power-up rings and a big round SPECIAL button
// for the thumb (with its count and a small button to swap the special), banners that slam in for "Stage … started!"
// and every sector, and safe areas on every edge. Phone first (portrait); no blur over the game; transform / opacity
// animations only.
export const HORDE_CSS = `
.hb-root{position:absolute;inset:0;overflow:hidden;background:#12160E;color:#F2F4EC;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.hb-root *{box-sizing:border-box}
.hb-stage{position:absolute;inset:0}
.hb-canvas,.hb-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.hb-overlay{pointer-events:none;z-index:2}
.hb-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.hb-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.hb-ui > *{pointer-events:auto}
.hb-glass{background:linear-gradient(180deg,rgba(34,40,28,.88),rgba(18,22,14,.9));border:1.5px solid rgba(232,200,64,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 10px 26px -14px rgba(0,0,0,.9);border-radius:14px}
.hb-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.32rem .85rem .32rem .45rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.hb-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:14px;font-weight:800;cursor:pointer;color:#14180E;background:linear-gradient(180deg,#F4F6EC,#C8D0B4);box-shadow:0 5px 0 #6A7454,0 12px 24px -12px rgba(0,0,0,.8);transition:transform .1s ease,box-shadow .1s ease}
.hb-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #6A7454}
.hb-btn:focus-visible{outline:3px solid #E8C840;outline-offset:3px}
.hb-cta{color:#1E1606;background:linear-gradient(180deg,#FFE070 0%,#F2C230 55%,#D89A18 100%);box-shadow:0 6px 0 #8A5A08,0 18px 34px -12px rgba(242,194,48,.6);text-transform:uppercase}
.hb-cta:active{box-shadow:0 2px 0 #8A5A08}
.hb-ghost{color:#EEF2E4;background:rgba(200,210,170,.09);box-shadow:inset 0 0 0 1.5px rgba(232,200,64,.32),0 4px 0 rgba(0,0,0,.4)}
.hb-ghost:active{box-shadow:inset 0 0 0 1.5px rgba(232,200,64,.32)}
.hb-btn:disabled{opacity:.45;cursor:default}
/* the logo */
.hb-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 20px rgba(0,0,0,.6))}
.hb-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);color:#F2F4EC;-webkit-text-stroke:3px #1A1E12;paint-order:stroke fill;text-shadow:0 6px 0 #1A1E12;transform:rotate(-3deg);animation:hb-slam .6s cubic-bezier(.2,1.5,.4,1) both}
.hb-logo .a em{font-style:normal;color:#8AF04A;text-shadow:0 6px 0 #1A1E12,0 0 26px rgba(138,240,74,.45)}
.hb-logo .b{margin-top:8px;padding:5px 18px 6px;font-family:var(--font-lilita),sans-serif;font-size:clamp(14px,4.4vw,26px);letter-spacing:.3em;color:#1E1606;background:repeating-linear-gradient(-45deg,#F2C230 0 14px,#1E1E1E 14px 28px);border-radius:6px;box-shadow:0 4px 0 #000;transform:rotate(-3deg);animation:hb-slam .6s cubic-bezier(.2,1.5,.4,1) .1s both}
.hb-logo .b span{background:#F2C230;padding:0 10px;border-radius:4px}
@keyframes hb-slam{0%{transform:scale(1.6) rotate(-8deg);opacity:0}100%{transform:scale(1) rotate(-3deg);opacity:1}}
.hb-tag{margin-top:12px;text-align:center;font-weight:800;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:#EEF2E4;text-shadow:0 2px 0 rgba(0,0,0,.7)}
.hb-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(10,12,8,.45) 0%,rgba(10,12,8,0) 26%,rgba(10,12,8,0) 46%,rgba(10,12,8,.86) 100%)}
.hb-card{position:relative;width:min(450px,100%);padding:14px 16px 13px}
.hb-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:6px;background:#8AF04A;color:#12160E;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.hb-secs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.hb-sc{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:6px;background:rgba(200,210,170,.12);font-size:11px;font-weight:800;color:#E4EAD4}
.hb-sc.now{background:#F2C230;color:#1E1606}
.hb-sc.done{opacity:.45;text-decoration:line-through}
.hb-sc.boss{background:rgba(255,90,74,.25);color:#FFB0A8}
.hb-bar{height:8px;border-radius:999px;background:rgba(200,210,170,.14);margin-top:10px;overflow:hidden}
.hb-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#8AF04A,#F2C230)}
/* HUD */
.hb-hud{position:absolute;inset:0;pointer-events:none}
.hb-hud > *{transition:opacity .35s ease}
.hb-hud.hb-cine > *:not(.hb-keep){opacity:0}
.hb-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(46vw,220px)}
.hb-gauge{padding:6px 8px 6px}
.hb-hp{position:relative;height:14px;border-radius:999px;background:rgba(0,0,0,.5);overflow:hidden}
.hb-hp i{display:block;height:100%;border-radius:999px;background:linear-gradient(180deg,color-mix(in srgb,var(--hc) 75%,#fff),var(--hc));transition:width .15s linear}
.hb-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000}
.hb-row{display:flex;align-items:center;gap:6px;margin-top:5px;font-weight:900;font-size:13px}
.hb-squad{display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 4px;border-radius:999px;background:rgba(90,232,216,.16);color:#9AF4E8}
.hb-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,390px)}
.hb-obj{width:100%;padding:5px 12px 7px;text-align:center}
.hb-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;color:#F2C230;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hb-obj .l{font-weight:800;font-size:11.5px;opacity:.92}
.hb-obj .bar{height:6px;border-radius:999px;background:rgba(200,210,170,.16);margin-top:4px;overflow:hidden}
.hb-obj .bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#8AF04A,#C8F04A);transition:width .25s}
.hb-side{width:100%;display:flex;align-items:center;gap:6px;padding:4px 10px;font-size:11px;font-weight:900;letter-spacing:.05em;border-radius:999px}
.hb-side .bar{flex:1;height:8px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.hb-side .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF4A3A,#FF8A4A)}
.hb-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.hb-pwr{padding:3px 9px;font-weight:900;font-size:11px;color:#F2C230;letter-spacing:.06em;border-radius:999px}
.hb-powers{display:flex;gap:5px;flex-wrap:wrap}
.hb-power{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(18,22,14,.88)}
.hb-power svg.hb-ring{position:absolute;inset:0;transform:rotate(-90deg)}
.hb-gun{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;font-size:12px;font-weight:900;border-radius:999px}
@media (max-width:560px){
  .hb-tc{top:calc(var(--safe-top) + 64px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .hb-tl{width:min(44vw,180px)}
  .hb-tl .hb-powers{margin-top:74px}
}
/* the thumb: drag anywhere; the special button */
.hb-drag{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 18px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;font-size:12px;font-weight:900;letter-spacing:.06em;color:#EEF2E4;background:rgba(18,22,14,.7);pointer-events:none;animation:hb-nudge 1.6s ease-in-out infinite}
@keyframes hb-nudge{0%,100%{transform:translateX(-58%)}50%{transform:translateX(-42%)}}
.hb-acts{position:absolute;right:calc(var(--safe-right) + 14px);bottom:calc(var(--safe-bottom) + 18px);display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:auto}
.hb-special{position:relative;width:86px;height:86px;border:0;border-radius:50%;display:grid;place-items:center;color:#fff;cursor:pointer;background:radial-gradient(circle at 50% 28%,var(--b1),var(--b2));box-shadow:0 6px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.4),0 0 0 3px rgba(255,255,255,.14);transition:transform .07s}
.hb-special:active{transform:translateY(5px) scale(.95)}
.hb-special.off{filter:grayscale(.85);opacity:.55}
.hb-special small{position:absolute;bottom:-17px;font-weight:900;font-size:10px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.hb-special .cnt{position:absolute;right:-4px;top:-4px;min-width:24px;height:24px;padding:0 6px;display:grid;place-items:center;border-radius:12px;background:#1A1E12;border:2px solid #F2C230;font-size:12px;font-weight:900}
.hb-swap{width:40px;height:40px;border-radius:50%;border:2px solid rgba(255,255,255,.6);background:#2A3020;color:#F2C230;display:grid;place-items:center;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.4)}
.hb-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:7px 13px;white-space:nowrap;border-radius:999px}
@media (hover:hover) and (pointer:fine){.hb-acts{transform:scale(.85);transform-origin:bottom right}}
/* banners, warnings, toasts */
.hb-banner{position:absolute;left:0;right:0;top:24%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.hb-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,68px);line-height:1;color:var(--c,#fff);-webkit-text-stroke:2px rgba(10,12,8,.95);paint-order:stroke fill;text-shadow:0 5px 0 rgba(10,12,8,.9),0 0 28px color-mix(in srgb,var(--c,#fff) 45%,transparent)}
.hb-sub{margin-top:10px;font-weight:900;font-size:14.5px;letter-spacing:.03em;color:#F2F4EC;padding:6px 16px;border-radius:999px;background:rgba(18,22,14,.88);border:1px solid rgba(232,200,64,.3)}
.hb-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:40%;padding:7px 20px;border-radius:8px;font-family:var(--font-lilita),sans-serif;font-size:22px;letter-spacing:.05em;color:#1E1606;background:repeating-linear-gradient(-45deg,#F2C230 0 12px,#E8A818 12px 24px);box-shadow:0 0 0 3px #1E1E1E,0 8px 22px -6px rgba(255,150,40,.8);z-index:8;pointer-events:none}
.hb-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:7px 18px;border-radius:999px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.hb-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 110px 30px rgba(200,20,20,.55);animation:hb-fl .45s ease-out forwards}
@keyframes hb-fl{0%{opacity:.9}100%{opacity:0}}
.hb-combo{position:absolute;right:calc(var(--safe-right) + 14px);top:42%;font-family:var(--font-lilita),sans-serif;font-size:26px;color:#8AF04A;-webkit-text-stroke:2px #12160E;paint-order:stroke fill;pointer-events:none}
/* sheets */
.hb-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#232A1A,#151A10);border-radius:22px 22px 0 0;border-top:4px solid #F2C230;z-index:20}
@media (min-width:760px){.hb-sheet{width:min(800px,94vw);margin:0 auto}}
.hb-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.hb-scroll::-webkit-scrollbar{display:none}
.hb-veil{position:absolute;inset:0;background:rgba(6,8,4,.62);z-index:19}
.hb-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.hb-tab{flex:1;min-width:64px;padding:8px 6px;border-radius:10px;font-weight:900;font-size:12.5px;color:#EEF2E4;background:rgba(200,210,170,.08);border:1.5px solid transparent;cursor:pointer}
.hb-tab.on{border-color:#F2C230;background:rgba(242,194,48,.16)}
.hb-item{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:rgba(200,210,170,.07);margin-top:8px;border:1.5px solid transparent}
.hb-item.sel{border-color:#F2C230}
.hb-dots{display:flex;gap:4px;margin-top:5px}
.hb-dots i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.18)}
.hb-dots i.on{background:#8AF04A}
.hb-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.88;flex-wrap:wrap}
.hb-stat span{padding:1px 7px;border-radius:999px;background:rgba(200,210,170,.12)}
.hb-regions{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.hb-region{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;border-radius:14px}
.hb-region canvas{position:absolute;inset:0;width:100%;height:100%}
.hb-region .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,0));font-weight:800;font-size:13px}
.hb-region.lock{filter:grayscale(.85) brightness(.55)}
.hb-region.now{outline:3px solid #F2C230;outline-offset:-3px}
/* tutorial */
.hb-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(6,8,4,.74)}
.hb-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.hb-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.hb-tutbody p{margin-top:10px}
.hb-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;border-radius:14px;background:rgba(200,210,170,.07);margin-top:6px}
.hb-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:9px;background:linear-gradient(180deg,#F4F6EC,#C8D0B4);color:#14180E;font-weight:900;font-size:14px;box-shadow:0 4px 0 #6A7454}
.hb-key.wide{min-width:80px;font-size:12.5px}
.hb-pad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.hb-pad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,var(--b1),color-mix(in srgb,var(--b1) 50%,#000));box-shadow:0 5px 0 rgba(0,0,0,.45)}
.hb-pad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.hb-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.hb-dotsrow i{width:9px;height:9px;border-radius:5px;background:rgba(255,255,255,.2)}
.hb-dotsrow i.on{background:#F2C230;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .hb-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .hb-home > div:last-child{width:min(450px,56vw);gap:8px}
  .hb-home .hb-secs{display:none}
  .hb-logo .a{font-size:clamp(36px,11vh,70px)}
  .hb-acts{transform:scale(.82);transform-origin:bottom right}
  .hb-banner{top:14%}
  .hb-toast{top:calc(var(--safe-top) + 70px)}
}
`;
