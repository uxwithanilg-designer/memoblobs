// Starjewel Blocks look: a deep starry sky that slowly drifts and twinkles (pure CSS, no per-frame work), glossy navy
// panels with a light rim, candy-bevel buttons, and the title spelled in bevelled jewel tiles.
export const SJW_CSS = `
.sjw-root{position:absolute;inset:0;overflow:hidden;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(120% 80% at 50% 0%,var(--s3) 0%,var(--s2) 38%,var(--s1) 100%)}
.sjw-root *{box-sizing:border-box}
.sjw-sky{position:absolute;inset:-20%;pointer-events:none;opacity:.9;
  background-image:radial-gradient(1.6px 1.6px at 12% 18%,#fff,transparent),radial-gradient(1.2px 1.2px at 32% 72%,#fff,transparent),radial-gradient(2px 2px at 58% 28%,#fff,transparent),
  radial-gradient(1.3px 1.3px at 78% 62%,#fff,transparent),radial-gradient(1.8px 1.8px at 88% 14%,#fff,transparent),radial-gradient(1.1px 1.1px at 6% 86%,#fff,transparent),
  radial-gradient(1.4px 1.4px at 46% 92%,#fff,transparent),radial-gradient(1px 1px at 66% 46%,#fff,transparent),radial-gradient(1.5px 1.5px at 22% 44%,#fff,transparent);
  background-size:340px 340px;animation:sjw-drift 90s linear infinite}
.sjw-sky.b{background-size:520px 520px;opacity:.55;animation-duration:150s;animation-direction:reverse}
.sjw-tw{animation:sjw-drift 90s linear infinite,sjw-twinkle 3.2s ease-in-out infinite}
.sjw-neb{position:absolute;inset:0;pointer-events:none;background:radial-gradient(40% 30% at 20% 30%,var(--neb),transparent 70%),radial-gradient(35% 28% at 85% 70%,var(--neb),transparent 70%);opacity:.22;mix-blend-mode:screen;animation:sjw-neb 18s ease-in-out infinite alternate}
@keyframes sjw-drift{to{transform:translate(340px,170px)}}
@keyframes sjw-twinkle{0%,100%{opacity:.9}50%{opacity:.45}}
@keyframes sjw-neb{0%{transform:scale(1) translateY(0)}100%{transform:scale(1.12) translateY(-3%)}}
.sjw-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.sjw-scroll::-webkit-scrollbar{display:none}
.sjw-display{font-family:var(--font-bungee),var(--font-lilita),sans-serif;letter-spacing:.01em}
.sjw-panel{border-radius:22px;background:linear-gradient(180deg,rgba(40,52,120,.92),rgba(20,26,70,.94));border:2px solid rgba(255,255,255,.18);box-shadow:inset 0 2px 0 rgba(255,255,255,.18),0 10px 30px -10px rgba(0,0,30,.7)}
.sjw-btn{border-radius:16px;font-weight:900;transition:transform .12s ease;font-family:var(--font-bungee),sans-serif;letter-spacing:.02em}
.sjw-btn:active{transform:translateY(3px) scale(.97)}
.sjw-cta{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.3);background:linear-gradient(180deg,#7aff8a,#2ad85a 50%,#13a83a);border:2px solid #b8ffc0;box-shadow:0 5px 0 #0a7a2a,0 12px 24px -8px rgba(40,220,90,.6)}
.sjw-cta2{color:#3a2000;background:linear-gradient(180deg,#fff29a,#ffd23a 50%,#f0a000);border:2px solid #fff6c0;box-shadow:0 5px 0 #b06a00}
.sjw-blue{color:#fff;background:linear-gradient(180deg,#7ad0ff,#2a8aff 50%,#1a5ad8);border:2px solid #c0e8ff;box-shadow:0 5px 0 #0a3a9a}
.sjw-soft{color:#fff;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.18)}
.sjw-round{display:grid;place-items:center;border-radius:14px;color:#fff;background:linear-gradient(180deg,rgba(60,80,170,.9),rgba(30,40,110,.95));border:2px solid rgba(255,255,255,.25);box-shadow:0 3px 0 rgba(0,0,40,.5)}
.sjw-chip{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;padding:4px 12px 4px 6px;border-radius:999px;background:rgba(10,14,50,.7);border:2px solid rgba(255,255,255,.2);font-weight:900;font-variant-numeric:tabular-nums}
.sjw-board{position:absolute;inset:0}
.sjw-board canvas{display:block;touch-action:none}
.sjw-goal{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-width:52px;padding:6px 8px 5px;border-radius:14px;background:rgba(10,14,50,.55);border:2px solid rgba(255,255,255,.16)}
.sjw-goal.done{border-color:#5aff8a;background:rgba(20,90,50,.55)}
.sjw-goal b{font-family:var(--font-bungee),sans-serif;font-size:15px;line-height:1;font-variant-numeric:tabular-nums}
.sjw-moves{display:flex;flex-direction:column;align-items:center;justify-content:center;width:70px;height:62px;border-radius:18px;background:linear-gradient(180deg,#ff7aa8,#c83a8a);border:2px solid #ffc0dc;box-shadow:0 4px 0 #7a1a5a}
.sjw-moves.low{background:linear-gradient(180deg,#ff6a5a,#d81a2a);border-color:#ffb8b0;box-shadow:0 4px 0 #8a0a1a;animation:sjw-beat .8s ease-in-out infinite}
@keyframes sjw-beat{50%{transform:scale(1.07)}}
.sjw-moves b{font-family:var(--font-bungee),sans-serif;font-size:26px;line-height:1}
.sjw-booster{position:relative;display:grid;place-items:center;width:54px;height:54px;border-radius:16px;font-size:26px;background:linear-gradient(180deg,rgba(80,100,200,.95),rgba(36,46,130,.95));border:2px solid rgba(255,255,255,.3);box-shadow:0 4px 0 rgba(0,0,40,.55)}
.sjw-booster.on{background:linear-gradient(180deg,#ffd23a,#f08a00);border-color:#fff3b0}
.sjw-booster i{position:absolute;right:-6px;top:-6px;min-width:22px;height:22px;padding:0 5px;border-radius:99px;background:#ff3a6a;border:2px solid #fff;font-style:normal;font-size:12px;font-weight:900;display:grid;place-items:center}
.sjw-pop{position:absolute;pointer-events:none;font-family:var(--font-bungee),sans-serif;color:#fff;-webkit-text-stroke:2px #1a0e4a;paint-order:stroke;text-shadow:0 4px 0 #1a0e4a;white-space:nowrap;transform:translate(-50%,-50%)}

/* the title: STARJEWEL on bevelled jewel tiles that drop in and twinkle, BLOCKS in gold */
.sjw-title{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 0 6px;cursor:pointer}
.sjw-tiles{display:flex;gap:clamp(2px,.8vw,6px)}
.sjw-tile{position:relative;display:grid;place-items:center;width:clamp(30px,9.2vw,54px);height:clamp(34px,10.4vw,60px);border-radius:9px;font-family:var(--font-bungee),sans-serif;font-size:clamp(20px,6.4vw,38px);color:#fff;
  text-shadow:0 2px 0 rgba(0,0,0,.35);background:linear-gradient(180deg,var(--l),var(--m) 55%,var(--d));
  box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 3px 0 0 rgba(255,255,255,.25),inset -3px 0 0 rgba(0,0,0,.18),inset 0 -4px 0 rgba(0,0,0,.28),0 5px 0 rgba(0,0,30,.45);
  animation:sjw-drop .7s cubic-bezier(.3,1.5,.5,1) both}
.sjw-tile::after{content:"";position:absolute;left:12%;top:10%;width:34%;height:22%;border-radius:50%;background:rgba(255,255,255,.55);transform:rotate(-20deg);animation:sjw-glint 3.6s ease-in-out infinite;animation-delay:inherit}
@keyframes sjw-drop{0%{transform:translateY(-140%) rotate(-12deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes sjw-glint{0%,70%,100%{opacity:.25}80%{opacity:1}}
.sjw-blocks{font-family:var(--font-bungee),sans-serif;font-size:clamp(34px,11vw,66px);line-height:1;color:transparent;background:linear-gradient(180deg,#fffbe0,#ffe45a 45%,#ff9a1a);-webkit-background-clip:text;background-clip:text;
  filter:drop-shadow(0 3px 0 #6a2a00) drop-shadow(0 6px 10px rgba(0,0,0,.4));letter-spacing:.08em;animation:sjw-zoom .6s .5s cubic-bezier(.2,1.5,.4,1) both}
@keyframes sjw-zoom{0%{transform:scale(.3);opacity:0}100%{transform:none;opacity:1}}
`;
