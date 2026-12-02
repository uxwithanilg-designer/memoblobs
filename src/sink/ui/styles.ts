// Sinkhole Havoc's interface: a 2026 "neon glass" look — deep navy glass panels with soft rounded corners, a mint
// neon edge light, chunky rounded display type, candy-gloss buttons that press down, a spinning vortex in the logo, and
// phone-first thumb controls (a floating joystick on the left, FIRE with its ammo count and BOMB on the right, an AUTO
// switch). Banners pop in for "Stage … started!" and every phase with no pages in between. Safe areas on every edge, no
// blur over the game, transform / opacity animations only.
export const SINK_CSS = `
.sh-root{position:absolute;inset:0;overflow:hidden;background:#070a18;color:#F2F6FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sh-root *{box-sizing:border-box}
.sh-stage{position:absolute;inset:0}
.sh-canvas,.sh-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sh-overlay{pointer-events:none;z-index:2}
.sh-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.sh-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sh-ui > *{pointer-events:auto}
.sh-glass{background:linear-gradient(160deg,rgba(26,34,66,.92),rgba(10,14,34,.94));box-shadow:inset 0 0 0 1.5px rgba(122,255,216,.28),inset 0 1px 0 rgba(255,255,255,.14),0 16px 30px -18px rgba(0,0,0,.9);border-radius:20px}
.sh-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.36rem .85rem .36rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.sh-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:18px;transition:transform .1s ease;color:#0a1020;background:linear-gradient(180deg,#E8FFF7 0%,#7AFFD8 50%,#2AC8A0 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.8),inset 0 -5px 0 #138a6e,0 10px 22px -10px rgba(58,242,192,.7)}
.sh-btn:active{transform:translateY(3px) scale(.99)}
.sh-btn:focus-visible{outline:3px solid #7AFFD8;outline-offset:3px}
.sh-cta{color:#fff;text-shadow:0 2px 0 rgba(90,10,60,.8);background:linear-gradient(180deg,#FF9AD0 0%,#FF4A9A 48%,#C81E6E 100%);box-shadow:inset 0 2px 0 rgba(255,220,240,.8),inset 0 -6px 0 #7a0a40,0 14px 30px -12px rgba(255,74,154,.75);text-transform:uppercase}
.sh-ghost{color:#F2F6FF;background:linear-gradient(180deg,rgba(122,255,216,.12),rgba(122,255,216,.04));box-shadow:inset 0 0 0 1.5px rgba(122,255,216,.38),inset 0 -4px 0 rgba(0,0,0,.35)}
.sh-btn:disabled{opacity:.45;cursor:default}
/* logo: the words over a spinning vortex */
.sh-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 14px 22px rgba(0,0,0,.7))}
.sh-logo .vx{position:absolute;left:50%;top:50%;width:clamp(150px,44vw,300px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#000 0 34%,transparent 35%),conic-gradient(from 0deg,#3AF2C0,#7A5AFF,#FF4A9A,#FFD23A,#3AF2C0);-webkit-mask:radial-gradient(circle,#000 0 60%,transparent 70%);mask:radial-gradient(circle,#000 0 60%,transparent 70%);opacity:.55;animation:sh-spin 6s linear infinite;z-index:-1}
@keyframes sh-spin{to{transform:translate(-50%,-50%) rotate(360deg)}}
.sh-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);letter-spacing:.04em;color:#7AFFD8;-webkit-text-stroke:3px #06101c;paint-order:stroke fill;text-shadow:0 4px 0 #2AC8A0,0 8px 0 #06101c,0 0 40px rgba(58,242,192,.55);animation:sh-in .6s cubic-bezier(.2,1.5,.4,1) both}
.sh-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(34px,11vw,80px);letter-spacing:.14em;color:#FFFFFF;-webkit-text-stroke:3px #06101c;paint-order:stroke fill;text-shadow:0 4px 0 #FF4A9A,0 8px 0 #4a0a2a,0 0 30px rgba(255,74,154,.55);animation:sh-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
@keyframes sh-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.sh-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(6,8,20,.72);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#CFE8FF;text-shadow:0 2px 0 rgba(0,0,0,.8)}
.sh-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(6,8,20,.55) 0%,rgba(6,8,20,0) 30%,rgba(6,8,20,0) 46%,rgba(6,8,20,.92) 100%)}
.sh-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.sh-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#7AFFD8;color:#06101c;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.sh-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sh-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(122,255,216,.1);font-size:11px;font-weight:800;color:#CFE8FF}
.sh-z.now{background:#7AFFD8;color:#06101c}
.sh-z.done{opacity:.45;text-decoration:line-through}
.sh-z.boss{background:rgba(255,74,154,.3);color:#FFC8E0}
.sh-bar{height:8px;border-radius:99px;background:rgba(122,255,216,.12);margin-top:10px;overflow:hidden}
.sh-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7AFFD8,#FF4A9A)}
/* HUD */
.sh-hud{position:absolute;inset:0;pointer-events:none}
.sh-hud > *{transition:opacity .35s ease}
.sh-hud.sh-cine > *:not(.sh-keep){opacity:0}
.sh-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px}
.sh-size{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:999px}
.sh-ring{position:relative;width:44px;height:44px;flex:none}
.sh-ring svg{position:absolute;inset:0;transform:rotate(-90deg)}
.sh-ring b{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--font-lilita),sans-serif;font-size:17px;color:#fff;text-shadow:0 2px 0 #000}
.sh-ring.pop{animation:sh-pop .5s cubic-bezier(.2,1.6,.4,1)}
@keyframes sh-pop{0%{transform:scale(1.5)}100%{transform:scale(1)}}
.sh-size .lbl{font-size:10px;font-weight:900;letter-spacing:.14em;opacity:.8;text-transform:uppercase}
.sh-lives{display:flex;gap:2px;margin-top:2px}
.sh-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,420px)}
.sh-obj{width:100%;padding:7px 14px 9px;text-align:center}
.sh-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;color:#7AFFD8;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sh-obj .l{font-weight:800;font-size:11.5px;opacity:.95;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sh-obj .bar{height:6px;border-radius:99px;background:rgba(122,255,216,.14);margin-top:5px;overflow:hidden}
.sh-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7AFFD8,#FFE27A);transition:width .25s}
.sh-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px}
.sh-boss .bar{flex:1;height:10px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.sh-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF4A9A,#FF9A3A)}
.sh-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px;max-width:42vw}
.sh-board{display:flex;flex-direction:column;gap:2px;padding:6px 8px;border-radius:14px;min-width:132px}
.sh-board p{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;white-space:nowrap}
.sh-board p i{width:8px;height:8px;border-radius:50%;flex:none}
.sh-board p span{flex:1;overflow:hidden;text-overflow:ellipsis}
.sh-board p.me{color:#7AFFD8}
.sh-powers{display:flex;gap:5px;flex-wrap:wrap}
.sh-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(10,14,34,.92)}
.sh-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.sh-feed{display:flex;flex-direction:column;align-items:flex-end;gap:3px}
.sh-feed p{padding:2px 9px;border-radius:99px;font-size:11px;font-weight:800;background:rgba(10,14,34,.75);white-space:nowrap}
.sh-feed p.me{color:#7AFFD8}
@media (max-width:560px){
  .sh-tc{top:calc(var(--safe-top) + 62px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sh-tr{right:calc(var(--safe-right) + 58px)}
  .sh-board{display:none}
  .sh-feed{display:none}
  .sh-tl .sh-powers{margin-top:74px}
}
/* thumb controls */
.sh-joy{position:absolute;left:0;bottom:0;width:55%;height:64%;pointer-events:auto;touch-action:none}
.sh-joy .base{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:2px solid rgba(122,255,216,.5);background:radial-gradient(circle,rgba(122,255,216,.16),rgba(122,255,216,.02));box-shadow:0 0 24px rgba(58,242,192,.25)}
.sh-joy .knob{position:absolute;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;background:radial-gradient(circle at 40% 32%,#E8FFF7,#3AF2C0 62%,#138a6e);box-shadow:0 6px 14px rgba(0,0,0,.55),inset 0 -3px 0 rgba(0,0,0,.25)}
.sh-joy .ghost{position:absolute;left:calc(var(--safe-left) + 70px);bottom:calc(var(--safe-bottom) + 70px);width:104px;height:104px;margin:-52px 0 0 -52px;border-radius:50%;border:2px dashed rgba(122,255,216,.45);display:grid;place-items:center;color:rgba(207,232,255,.8);animation:sh-pulse 1.8s ease-in-out infinite}
@keyframes sh-pulse{0%,100%{opacity:.5}50%{opacity:1}}
.sh-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:220px;height:200px;pointer-events:none}
.sh-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 50%,#fff) 0%,var(--b1) 46%,color-mix(in srgb,var(--b1) 55%,#000) 100%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.55),inset 0 -6px 0 rgba(0,0,0,.3),0 10px 20px -8px color-mix(in srgb,var(--b1) 70%,#000);transition:transform .07s}
.sh-act:active,.sh-act.on{transform:scale(.92)}
.sh-act small{position:absolute;bottom:-16px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.sh-act .cnt{position:absolute;right:-5px;top:-5px;min-width:24px;height:22px;padding:0 6px;display:grid;place-items:center;border-radius:11px;background:#0a0e22;border:2px solid #7AFFD8;font-size:11px;font-weight:900}
.sh-act.off{filter:grayscale(.85);opacity:.55}
.sh-fire{right:0;bottom:0;width:98px;height:98px}
.sh-bomb{right:112px;bottom:4px;width:70px;height:70px}
.sh-auto{position:absolute;right:6px;bottom:124px;padding:4px 9px;border-radius:99px;font-size:9.5px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#06101c;background:#7AFFD8}
.sh-auto.off{background:#2a3456;color:#CFE8FF}
@media (hover:hover) and (pointer:fine){.sh-pad{transform:scale(.84);transform-origin:bottom right}}
.sh-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px}
/* banners, warnings, toasts */
.sh-banner{position:absolute;left:0;right:0;top:21%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sh-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:2.5px #060a18;paint-order:stroke fill;text-shadow:0 4px 0 color-mix(in srgb,var(--c,#fff) 50%,#000),0 7px 0 #060a18,0 0 36px color-mix(in srgb,var(--c,#fff) 50%,transparent)}
.sh-sub{margin-top:12px;font-weight:900;font-size:14px;letter-spacing:.01em;color:#F2F6FF;padding:7px 18px;border-radius:99px;background:rgba(10,14,34,.94);box-shadow:inset 0 0 0 1.5px rgba(122,255,216,.4)}
.sh-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:42%;padding:8px 22px;border-radius:99px;font-family:var(--font-lilita),sans-serif;font-size:20px;letter-spacing:.04em;color:#fff;background:linear-gradient(180deg,#FF5A7A,#C81E4E);box-shadow:inset 0 0 0 2px rgba(255,220,230,.6),0 10px 24px -10px rgba(255,40,90,.8);z-index:8;pointer-events:none}
.sh-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.sh-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(255,30,90,.55);animation:sh-fl .5s ease-out forwards}
@keyframes sh-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.sh-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#141c3e,#080c1e);box-shadow:inset 0 2px 0 #7AFFD8,0 -20px 40px rgba(0,0,0,.5);z-index:20;border-radius:26px 26px 0 0}
@media (min-width:760px){.sh-sheet{width:min(840px,94vw);margin:0 auto}}
.sh-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.sh-scroll::-webkit-scrollbar{display:none}
.sh-veil{position:absolute;inset:0;background:rgba(4,6,16,.7);z-index:19}
.sh-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(122,255,216,.06)}
.sh-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#F2F6FF;background:transparent;border:0;cursor:pointer;border-radius:12px}
.sh-tab.on{background:#7AFFD8;color:#06101c;box-shadow:0 6px 14px -8px rgba(58,242,192,.8)}
.sh-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(122,255,216,.06);margin-top:8px;border-radius:18px}
.sh-item.sel{background:rgba(122,255,216,.14);box-shadow:inset 0 0 0 2px #7AFFD8}
.sh-dots{display:flex;gap:3px;margin-top:5px}
.sh-dots i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.18)}
.sh-dots i.on{background:#7AFFD8}
.sh-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.9;flex-wrap:wrap}
.sh-stat span{padding:1px 7px;border-radius:99px;background:rgba(122,255,216,.12)}
.sh-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(255,74,154,.08);border-radius:18px;font-weight:800}
.sh-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sh-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;border-radius:18px}
.sh-world canvas{position:absolute;inset:0;width:100%;height:100%}
.sh-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,0));font-weight:800;font-size:13px}
.sh-world.lock{filter:grayscale(.85) brightness(.55)}
.sh-world.now{box-shadow:inset 0 0 0 3px #7AFFD8}
/* tutorial */
.sh-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(4,6,16,.78)}
.sh-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.sh-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.sh-tutbody p{margin-top:10px}
.sh-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(122,255,216,.06);margin-top:6px;border-radius:18px}
.sh-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:12px;background:linear-gradient(180deg,#E8FFF7,#7AFFD8);color:#06101c;font-weight:900;font-size:14px;box-shadow:inset 0 -5px 0 #2AC8A0}
.sh-key.wide{min-width:80px;font-size:12.5px}
.sh-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.sh-dpad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 50%,#fff),var(--b1));box-shadow:inset 0 0 0 3px rgba(255,255,255,.55)}
.sh-dpad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.sh-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sh-dotsrow i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.2)}
.sh-dotsrow i.on{background:#7AFFD8}
@media (orientation:landscape) and (max-height:500px){
  .sh-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .sh-home > div:last-child{width:min(460px,56vw);gap:8px}
  .sh-home .sh-zs{display:none}
  .sh-logo .a{font-size:clamp(34px,11.5vh,70px)}
  .sh-logo .b{font-size:clamp(26px,9vh,56px)}
  .sh-pad{transform:scale(.8);transform-origin:bottom right}
  .sh-banner{top:14%}
  .sh-toast{top:calc(var(--safe-top) + 70px)}
  .sh-feed{display:none}
}
`;
