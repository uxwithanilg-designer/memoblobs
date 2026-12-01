// Bubble Siege's look: the world's warm gradient behind floating soft bubbles, chunky white cards, glossy round buttons,
// a goal chip and a row of wave pips at the top; the title is BUBBLE in bubble letters over a stormy SIEGE.
export const SGE_CSS = `
.sge-root{position:absolute;inset:0;overflow:hidden;color:#2a2050;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(ellipse at 50% 45%,var(--b2),var(--b1) 75%);transition:background 1s ease}
.sge-root *{box-sizing:border-box}
.sge-bokeh{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.sge-bokeh i{position:absolute;border-radius:50%;background:radial-gradient(circle at 32% 30%,rgba(255,255,255,.55),rgba(255,255,255,.08) 60%,rgba(255,255,255,.02));border:1px solid rgba(255,255,255,.25);animation:sge-float linear infinite}
@keyframes sge-float{from{transform:translateY(20vh)}to{transform:translateY(-120vh)}}
.sge-stage{position:absolute;inset:0}
.sge-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.sge-scroll::-webkit-scrollbar{display:none}
.sge-display{font-family:var(--font-passion),var(--font-lilita),sans-serif;font-weight:900;letter-spacing:.01em}
.sge-card{border-radius:24px;background:#fff;border:3px solid #fff;box-shadow:0 8px 0 rgba(42,32,80,.1),0 24px 44px -18px rgba(42,32,80,.45);color:#2a2050}
.sge-btn{border-radius:999px;font-weight:900;transition:transform .12s ease}
.sge-btn:active{transform:translateY(2px) scale(.97)}
.sge-cta{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.2);background:linear-gradient(180deg,#7ad0ff,#3a8aff 55%,#2a6ae8);border:3px solid #fff;box-shadow:0 5px 0 #1a4aa8,0 12px 24px -8px rgba(42,106,232,.7)}
.sge-cta2{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.2);background:linear-gradient(180deg,#ffa0c8,#ff4a8a);border:3px solid #fff;box-shadow:0 5px 0 #b8226a,0 12px 24px -8px rgba(255,74,138,.7)}
.sge-soft{color:inherit;background:rgba(42,32,80,.07)}
.sge-round{display:grid;place-items:center;border-radius:999px;color:#fff;background:rgba(42,32,80,.45);border:2px solid rgba(255,255,255,.6)}
.sge-chip{display:inline-flex;white-space:nowrap;align-items:center;gap:6px;padding:5px 14px;border-radius:999px;background:rgba(255,255,255,.92);color:#2a2050;font-weight:900;box-shadow:0 3px 0 rgba(42,32,80,.15)}
.sge-pips{display:flex;gap:4px}
.sge-pips i{width:10px;height:10px;border-radius:50%;background:rgba(42,32,80,.12);border:2px solid rgba(42,32,80,.25)}
.sge-pips i.on{background:#ff4a6a;border-color:#ff4a6a}
.sge-score{font-family:var(--font-passion),sans-serif;font-weight:900;font-size:30px;line-height:1;color:#fff;-webkit-text-stroke:2px #2a2050;paint-order:stroke;text-shadow:0 3px 0 #2a2050}
.sge-orb{position:relative;display:grid;place-items:center;width:60px;height:60px;border-radius:50%;border:3px solid #fff;font-size:26px;box-shadow:0 5px 0 rgba(42,32,80,.25)}
.sge-orb .n{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;padding:0 5px;border-radius:99px;background:#ff3a5a;color:#fff;font-size:12px;font-weight:900;display:grid;place-items:center;border:2px solid #fff}
.sge-orb.off{filter:grayscale(.8) brightness(.85)}
.sge-orb.ready{animation:sge-ready .7s ease-in-out infinite alternate}
@keyframes sge-ready{to{box-shadow:0 5px 0 rgba(42,32,80,.25),0 0 26px 6px rgba(255,255,255,.9)}}
.sge-meter{position:absolute;inset:-6px;border-radius:50%;background:conic-gradient(#ff3a3a,#ffd23a,#3ad05a,#3a8aff,#b04aff,#ff3a3a);-webkit-mask:radial-gradient(circle,transparent 62%,#000 64%) ,conic-gradient(#000 var(--p),transparent 0);-webkit-mask-composite:source-in;mask:radial-gradient(circle,transparent 62%,#000 64%),conic-gradient(#000 var(--p),transparent 0);mask-composite:intersect}
.sge-pop{position:absolute;pointer-events:none;font-family:var(--font-passion),sans-serif;font-weight:900;color:#fff;-webkit-text-stroke:2px #2a2050;paint-order:stroke;text-shadow:0 3px 0 #2a2050;white-space:nowrap;transform:translate(-50%,-50%)}
.sge-danger{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px 30px rgba(255,40,70,var(--d));transition:box-shadow .4s}

/* title: BUBBLE in bubble letters (each a different glossy colour), SIEGE in chunky storm-blue type with a lightning edge */
.sge-title{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;height:clamp(170px,min(48vw,30vh),270px);cursor:pointer}
.sge-bub{display:flex;font-family:var(--font-bubbles),sans-serif;font-size:clamp(52px,14vw,92px);line-height:1}
.sge-bub span{position:relative;display:inline-block;color:var(--b);text-shadow:0 .05em 0 #2a2050,.03em .07em 0 #2a2050,0 .1em .18em rgba(42,32,80,.35);animation:sge-in .55s cubic-bezier(.3,1.7,.5,1) both,sge-bob 2.6s ease-in-out infinite}
.sge-sie{display:flex;gap:.03em;font-family:var(--font-passion),sans-serif;font-weight:900;font-size:clamp(60px,16vw,104px);line-height:.9;letter-spacing:.04em;margin-top:-.08em;transform:skewX(-6deg)}
.sge-sie span{position:relative;display:inline-block;color:transparent;animation:sge-slam .45s cubic-bezier(.25,1.6,.45,1) both}
.sge-sie span::before{content:attr(data-t);position:absolute;inset:0;color:#1a1040;-webkit-text-stroke:.16em #1a1040;transform:translate(.03em,.08em)}
.sge-sie span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.05em #fff;background:linear-gradient(180deg,#e8f4ff 0%,#7ac0ff 38%,#3a5aff 52%,#6a2ae8 100%);-webkit-background-clip:text;background-clip:text}
.sge-bolt{position:absolute;right:12%;top:46%;width:clamp(26px,6vw,40px);filter:drop-shadow(0 0 10px #ffe45a);animation:sge-flash 2.4s ease-in-out infinite}
@keyframes sge-in{0%{transform:scale(0)}100%{transform:none}}
@keyframes sge-bob{50%{transform:translateY(-.06em) scale(1.04)}}
@keyframes sge-slam{0%{transform:translateY(-70%) scale(1.3);opacity:0}100%{transform:none;opacity:1}}
@keyframes sge-flash{0%,60%,100%{opacity:.2;transform:scale(.8) rotate(-8deg)}65%,75%{opacity:1;transform:scale(1.15) rotate(4deg)}70%{opacity:.4}}
`;
