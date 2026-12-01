// Wobble Wheels' look: bright sky, chunky white cards, candy buttons; in a stage a slim HUD (time, coins, crashes, a
// progress bar with checkpoint marks) and four big round touch buttons (brake, gas, tip back, tip forward).
export const WBL_CSS = `
.wbl-root{position:absolute;inset:0;overflow:hidden;color:#24203a;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:linear-gradient(180deg,var(--s1),var(--s2))}
.wbl-root *{box-sizing:border-box}
.wbl-stage{position:absolute;inset:0}
.wbl-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.wbl-scroll::-webkit-scrollbar{display:none}
.wbl-display{font-family:var(--font-racing),var(--font-lilita),sans-serif;letter-spacing:.01em}
.wbl-card{border-radius:24px;background:#fff;border:3px solid #fff;box-shadow:0 8px 0 rgba(36,32,90,.1),0 24px 44px -18px rgba(36,32,90,.45);color:#24203a}
.wbl-btn{border-radius:999px;font-weight:900;transition:transform .12s ease}
.wbl-btn:active{transform:translateY(2px) scale(.97)}
.wbl-cta{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.2);background:linear-gradient(180deg,#ff8a8a,#ff3a4a 55%,#e01a3a);border:3px solid #fff;box-shadow:0 5px 0 #a8102a,0 12px 24px -8px rgba(224,26,58,.7)}
.wbl-cta2{color:#24203a;background:linear-gradient(180deg,#fff2a0,#ffd23a);border:3px solid #fff;box-shadow:0 5px 0 #c8920a}
.wbl-soft{color:inherit;background:rgba(36,32,58,.07)}
.wbl-round{display:grid;place-items:center;border-radius:999px;color:#fff;background:rgba(36,32,58,.45);border:2px solid rgba(255,255,255,.7)}
.wbl-chip{display:inline-flex;white-space:nowrap;align-items:center;gap:5px;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,.92);color:#24203a;font-weight:900;font-variant-numeric:tabular-nums;box-shadow:0 3px 0 rgba(36,32,90,.15)}
.wbl-time{font-family:var(--font-racing),sans-serif;font-size:28px;line-height:1;color:#fff;-webkit-text-stroke:2px #24203a;paint-order:stroke;text-shadow:0 3px 0 #24203a;font-variant-numeric:tabular-nums}
.wbl-prog{position:relative;height:12px;border-radius:99px;background:rgba(255,255,255,.7);border:2.5px solid #fff;box-shadow:0 3px 0 rgba(36,32,90,.15)}
.wbl-prog>b{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#ffd23a,#ff3a4a)}
.wbl-prog>i{position:absolute;top:-4px;width:4px;height:16px;margin-left:-2px;border-radius:2px;background:#3ad05a;border:1px solid #fff}
.wbl-prog>u{position:absolute;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#fff;border:3px solid #ff3a4a;display:grid;place-items:center;font-size:11px;text-decoration:none}
.wbl-pad{position:relative;display:grid;place-items:center;width:clamp(64px,17vw,84px);height:clamp(64px,17vw,84px);border-radius:50%;font-size:30px;font-weight:900;color:#fff;border:3px solid rgba(255,255,255,.9);background:rgba(36,32,58,.38);box-shadow:0 5px 0 rgba(36,32,58,.35);touch-action:none;backdrop-filter:blur(4px)}
.wbl-pad.on{transform:translateY(3px) scale(.95);box-shadow:0 2px 0 rgba(36,32,58,.35)}
.wbl-pad.gas{background:linear-gradient(180deg,#7ae86a,#2ab84a)}
.wbl-pad.brake{background:linear-gradient(180deg,#ff8a8a,#e8303a)}
.wbl-pop{position:absolute;pointer-events:none;font-family:var(--font-racing),sans-serif;color:#fff;-webkit-text-stroke:2px #24203a;paint-order:stroke;text-shadow:0 3px 0 #24203a;white-space:nowrap;transform:translate(-50%,-50%)}
.wbl-car{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 6px;border-radius:18px;background:#fff;border:3px solid transparent;box-shadow:0 4px 0 rgba(36,32,90,.08)}
.wbl-car.on{border-color:#ff3a4a;box-shadow:0 0 0 3px #ffd0d6}
.wbl-car.locked svg{filter:grayscale(1) brightness(.75);opacity:.6}

/* the title: WOBBLE in squishy jelly letters that wobble, WHEELS in fast italic racing type with speed streaks */
.wbl-title{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;height:clamp(170px,min(48vw,30vh),270px);cursor:pointer}
.wbl-wob{display:flex;font-family:var(--font-chewy),var(--font-lilita),sans-serif;font-size:clamp(60px,16vw,104px);line-height:.95}
.wbl-wob span{position:relative;display:inline-block;color:transparent;transform-origin:50% 100%;animation:wbl-drop .6s cubic-bezier(.3,1.6,.5,1) both,wbl-jelly 1.9s ease-in-out infinite}
.wbl-wob span::before{content:attr(data-t);position:absolute;inset:0;color:#24203a;-webkit-text-stroke:.14em #24203a;transform:translateY(.07em)}
.wbl-wob span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.05em #fff;background:radial-gradient(ellipse 45% 22% at 35% 25%,rgba(255,255,255,.95),rgba(255,255,255,0) 70%),linear-gradient(180deg,var(--a),var(--b));-webkit-background-clip:text;background-clip:text}
@keyframes wbl-drop{0%{transform:translateY(-90%) scale(.6);opacity:0}100%{transform:none;opacity:1}}
@keyframes wbl-jelly{0%,100%{transform:scale(1,1)}20%{transform:scale(1.12,.86)}40%{transform:scale(.92,1.1)}60%{transform:scale(1.04,.96)}80%{transform:scale(.99,1.01)}}
.wbl-whe{position:relative;display:flex;font-family:var(--font-racing),sans-serif;font-size:clamp(50px,13.5vw,86px);line-height:1;margin-top:-.04em;transform:skewX(-8deg)}
.wbl-whe span{position:relative;display:inline-block;color:transparent;animation:wbl-zoom .5s cubic-bezier(.2,1.4,.4,1) both}
.wbl-whe span::before{content:attr(data-t);position:absolute;inset:0;color:#24203a;-webkit-text-stroke:.15em #24203a;transform:translate(.04em,.07em)}
.wbl-whe span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.05em #fff;background:linear-gradient(180deg,#fffbd0 0%,#ffe45a 45%,#ff9a1a 100%);-webkit-background-clip:text;background-clip:text}
.wbl-streak{position:absolute;left:-26%;top:42%;width:24%;height:.09em;border-radius:99px;background:linear-gradient(90deg,transparent,#fff);opacity:.9;animation:wbl-streak 1.2s ease-in-out infinite}
@keyframes wbl-zoom{0%{transform:translateX(-120%);opacity:0}100%{transform:none;opacity:1}}
@keyframes wbl-streak{0%,100%{transform:scaleX(.6);opacity:.4}50%{transform:scaleX(1);opacity:.95}}
`;
