// Skybrawl Aces' interface: a sunny 2026 air-show look — rounded midnight-glass panels with a soft rim of light,
// chunky candy buttons that press down, a sticker-style logo with wings, a live standings board and a kill feed, a
// round card with its progress, a heart row for lives, a split health and turbo gauge, power-up rings, big round thumb
// controls (a floating stick on the left; FIRE, ROCKET with its lock ring, BOMB, TURBO, FLIP and ROLL on the right),
// banners that swoop in for "Stage … started!", every round and every boss, and safe areas on every edge. Phone first;
// no blur over the game; transform / opacity animations only.
export const BRAWL_CSS = `
.sb-root{position:absolute;inset:0;overflow:hidden;background:#0A1430;color:#F4F8FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sb-root *{box-sizing:border-box}
.sb-stage{position:absolute;inset:0}
.sb-canvas,.sb-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sb-overlay{pointer-events:none;z-index:2}
.sb-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.02em}
.sb-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sb-ui > *{pointer-events:auto}
.sb-glass{background:linear-gradient(180deg,rgba(18,30,66,.84),rgba(10,18,44,.86));border:1.5px solid rgba(190,220,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 10px 26px -14px rgba(0,0,0,.85);border-radius:16px}
.sb-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.32rem .85rem .32rem .45rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
/* buttons */
.sb-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:16px;font-weight:800;cursor:pointer;color:#0A1430;background:linear-gradient(180deg,#FFFFFF,#CFE4FF);box-shadow:0 5px 0 #6A8AC0,0 12px 24px -12px rgba(0,0,0,.7);transition:transform .1s ease,box-shadow .1s ease}
.sb-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #6A8AC0}
.sb-btn:focus-visible{outline:3px solid #FFD44A;outline-offset:3px}
.sb-cta{color:#3A1600;background:linear-gradient(180deg,#FFE680 0%,#FFC43A 50%,#FF9A1E 100%);box-shadow:0 6px 0 #B0560A,0 18px 34px -12px rgba(255,170,40,.7);text-transform:uppercase}
.sb-cta:active{box-shadow:0 2px 0 #B0560A}
.sb-ghost{color:#EAF2FF;background:rgba(160,200,255,.1);box-shadow:inset 0 0 0 1.5px rgba(190,220,255,.3),0 4px 0 rgba(0,0,0,.35)}
.sb-ghost:active{box-shadow:inset 0 0 0 1.5px rgba(190,220,255,.3)}
.sb-btn:disabled{opacity:.45;cursor:default}
/* the logo */
.sb-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.86;filter:drop-shadow(0 12px 20px rgba(0,10,40,.55))}
.sb-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(50px,15vw,110px);color:#FFFFFF;-webkit-text-stroke:3px #10214A;paint-order:stroke fill;text-shadow:0 6px 0 #10214A,0 0 30px rgba(120,200,255,.45);transform:rotate(-4deg);animation:sb-pop .7s cubic-bezier(.2,1.4,.4,1) both}
.sb-logo .a em{font-style:normal;color:#FFD44A}
.sb-logo .b{margin-top:6px;padding:4px 18px 6px;border-radius:999px;font-family:var(--font-lilita),sans-serif;font-size:clamp(18px,5.6vw,36px);letter-spacing:.32em;color:#3A1600;background:linear-gradient(180deg,#FFE680,#FF9A1E);box-shadow:0 4px 0 #B0560A;transform:rotate(-4deg);animation:sb-pop .7s cubic-bezier(.2,1.4,.4,1) .12s both}
.sb-logo svg{position:absolute;top:-10%;width:clamp(70px,22vw,150px);animation:sb-fly 3.2s ease-in-out infinite}
@keyframes sb-pop{0%{transform:scale(.4) rotate(-12deg);opacity:0}100%{transform:scale(1) rotate(-4deg);opacity:1}}
@keyframes sb-fly{0%,100%{transform:translate(-120%,6px) rotate(-8deg)}50%{transform:translate(-110%,-6px) rotate(-2deg)}}
.sb-tag{margin-top:12px;font-weight:800;font-size:12.5px;letter-spacing:.22em;text-transform:uppercase;color:#EAF2FF;text-shadow:0 2px 0 rgba(0,0,0,.6)}
.sb-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(8,16,40,.35) 0%,rgba(8,16,40,0) 26%,rgba(8,16,40,0) 46%,rgba(8,16,40,.82) 100%)}
.sb-card{position:relative;width:min(450px,100%);padding:14px 16px 13px}
.sb-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:var(--acc,#FFD44A);color:#14203E;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase}
.sb-rounds{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sb-rd{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(160,200,255,.12);font-size:11px;font-weight:800;color:#D8E8FF}
.sb-rd.now{background:#FFC43A;color:#3A1600}
.sb-rd.done{opacity:.45;text-decoration:line-through}
.sb-rd.boss{background:rgba(255,90,74,.22);color:#FFB0A8}
.sb-bar{height:8px;border-radius:999px;background:rgba(160,200,255,.14);margin-top:10px;overflow:hidden}
.sb-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#5AC8FF,#7AF0C8)}
/* HUD */
.sb-hud{position:absolute;inset:0;pointer-events:none}
.sb-hud > *{transition:opacity .35s ease}
.sb-hud.sb-cine > *:not(.sb-keep){opacity:0}
.sb-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(44vw,214px)}
.sb-gauge{position:relative;padding:5px 7px 6px;border-radius:14px}
.sb-hp{position:relative;height:13px;border-radius:999px;background:rgba(0,0,0,.45);overflow:hidden}
.sb-hp i{display:block;height:100%;border-radius:999px;background:linear-gradient(180deg,color-mix(in srgb,var(--hc) 80%,#fff),var(--hc));transition:width .15s linear}
.sb-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:9.5px;font-weight:900;text-shadow:0 1px 0 #000;letter-spacing:.06em}
.sb-turbo{height:5px;margin-top:4px;border-radius:999px;background:rgba(0,0,0,.45);overflow:hidden}
.sb-turbo i{display:block;height:100%;background:linear-gradient(90deg,#4AF0E0,#5AB8FF)}
.sb-lives{display:flex;gap:3px;margin-top:5px}
.sb-board{padding:6px 8px 6px;border-radius:14px}
.sb-board p.h{font-size:9.5px;font-weight:900;letter-spacing:.18em;opacity:.7;margin-bottom:2px}
.sb-row{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;line-height:1.5}
.sb-row .n{width:14px;opacity:.65;font-size:11px}
.sb-row .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;box-shadow:0 0 0 1.5px rgba(255,255,255,.7)}
.sb-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sb-row .s{font-variant-numeric:tabular-nums;color:#FFD44A}
.sb-row.you{color:#7AF0C8}
.sb-row.you .s{color:#7AF0C8}
.sb-feed{position:absolute;left:calc(var(--safe-left) + 10px);bottom:calc(var(--safe-bottom) + 12px);display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:800;pointer-events:none}
.sb-feed p{padding:3px 9px;border-radius:999px;background:rgba(10,18,44,.66);width:max-content;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:sb-feed .3s ease-out both}
.sb-feed p.you{background:rgba(255,196,58,.85);color:#3A1600}
.sb-feed p.me{background:rgba(255,74,74,.8)}
@keyframes sb-feed{0%{transform:translateX(-20px);opacity:0}100%{transform:none;opacity:1}}
.sb-touch .sb-feed{bottom:auto;top:calc(var(--safe-top) + 196px)}
.sb-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,390px)}
.sb-obj{width:100%;padding:5px 12px 7px;text-align:center;border-radius:14px}
.sb-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;color:#FFD44A;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-obj .l{font-weight:800;font-size:11.5px;opacity:.92}
.sb-obj .bar{height:6px;border-radius:999px;background:rgba(160,200,255,.16);margin-top:4px;overflow:hidden}
.sb-obj .bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#FFD44A,#FF9A1E);transition:width .25s}
.sb-side{width:100%;display:flex;align-items:center;gap:6px;padding:4px 10px;font-size:11px;font-weight:900;letter-spacing:.05em;border-radius:999px}
.sb-side .bar{flex:1;height:7px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.sb-side .bar i{display:block;height:100%}
.sb-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.sb-pw{position:absolute;display:none;flex-direction:column;gap:5px;right:calc(var(--safe-right) + 10px);top:calc(var(--safe-top) + 134px)}
@media (max-width:560px){
  .sb-tc{top:calc(var(--safe-top) + 64px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sb-tl{width:min(40vw,168px)}
  .sb-tl .sb-powers{display:none}
  .sb-pw{display:flex}
  .sb-board{margin-top:76px}
  .sb-row{font-size:11px}
  .sb-touch .sb-feed{top:calc(var(--safe-top) + 262px)}
}
.sb-pwr{padding:3px 9px;font-weight:900;font-size:11px;color:#FFD44A;letter-spacing:.06em;border-radius:999px}
.sb-powers{display:flex;gap:5px;flex-wrap:wrap}
.sb-power{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(10,18,44,.85)}
.sb-power svg.sb-ring{position:absolute;inset:0;transform:rotate(-90deg)}
/* thumb controls */
.sb-move{position:absolute;top:30%;bottom:0;left:0;width:50%;pointer-events:auto}
.sb-stick{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:2px solid rgba(255,255,255,.4);background:radial-gradient(circle,rgba(30,50,100,.32),rgba(10,18,44,.22));pointer-events:none;transition:opacity .2s}
.sb-stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#FFFFFF,#A8CCF8);box-shadow:0 4px 0 rgba(0,0,0,.35),0 0 18px rgba(160,210,255,.6)}
.sb-stick.idle{opacity:.42}
.sb-acts{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:226px;height:236px;pointer-events:none}
.sb-act{position:absolute;pointer-events:auto;border:0;border-radius:50%;display:grid;place-items:center;color:#fff;cursor:pointer;background:radial-gradient(circle at 50% 28%,var(--b1),var(--b2));box-shadow:0 6px 0 rgba(0,0,0,.42),inset 0 2px 0 rgba(255,255,255,.4),0 0 0 3px rgba(255,255,255,.14);transition:transform .07s,box-shadow .07s}
.sb-act.on{transform:translateY(5px) scale(.95);box-shadow:0 1px 0 rgba(0,0,0,.42),inset 0 2px 0 rgba(255,255,255,.4)}
.sb-act.off{filter:grayscale(.8);opacity:.5}
.sb-act small{position:absolute;bottom:-16px;font-weight:900;font-size:10px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.sb-act .cnt{color:#fff;position:absolute;right:-5px;top:-5px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:11px;background:#10214A;border:2px solid #FFD44A;font-size:11.5px;font-weight:900}
.sb-act svg.sb-ring{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);transform:rotate(-90deg);pointer-events:none}
.sb-act .cd{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(0,0,0,.55) calc(var(--cd) * 360deg),transparent 0);pointer-events:none}
.sb-fire{right:0;bottom:0;width:96px;height:96px;--b1:#FF8A6A;--b2:#D8283A}
.sb-rock{right:104px;bottom:8px;width:70px;height:70px;--b1:#FFE680;--b2:#E88A10;color:#3A1600}
.sb-bomb{right:14px;bottom:118px;width:62px;height:62px;--b1:#9ACB6A;--b2:#3A6A2A}
.sb-turb{right:96px;bottom:102px;width:56px;height:56px;--b1:#8AF0F0;--b2:#1E8AB8}
.sb-flip{right:176px;bottom:30px;width:50px;height:50px;--b1:#C8A8FF;--b2:#6A3AC8}
.sb-roll{right:166px;bottom:104px;width:46px;height:46px;--b1:#FFB0D8;--b2:#C83A8A}
@media (hover:hover) and (pointer:fine){.sb-acts{transform:scale(.8);transform-origin:bottom right}}
.sb-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);right:calc(var(--safe-right) + 12px);font-size:12px;font-weight:800;padding:7px 13px;white-space:nowrap;border-radius:999px}
/* banners, warnings, toasts */
.sb-banner{position:absolute;left:0;right:0;top:24%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sb-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,70px);line-height:1;color:var(--c,#fff);-webkit-text-stroke:2px rgba(10,20,50,.9);paint-order:stroke fill;text-shadow:0 5px 0 rgba(10,20,50,.85),0 0 30px color-mix(in srgb,var(--c,#fff) 45%,transparent)}
.sb-sub{margin-top:10px;font-weight:900;font-size:14.5px;letter-spacing:.03em;color:#F4F8FF;padding:6px 16px;border-radius:999px;background:rgba(10,18,44,.85);border:1px solid rgba(190,220,255,.25)}
.sb-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:38%;padding:7px 20px;border-radius:999px;font-family:var(--font-lilita),sans-serif;font-size:22px;letter-spacing:.05em;color:#3A1600;background:linear-gradient(180deg,#FFE680,#FF9A1E);box-shadow:0 0 0 3px #FFF4C0,0 8px 22px -6px rgba(255,150,40,.8);z-index:8;pointer-events:none}
.sb-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 126px);padding:7px 18px;border-radius:999px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.sb-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 110px 30px rgba(255,50,60,.5);animation:sb-fl .45s ease-out forwards}
@keyframes sb-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.sb-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#14224E,#0C1636);border-radius:24px 24px 0 0;border-top:3px solid #FFD44A;z-index:20}
@media (min-width:760px){.sb-sheet{width:min(800px,94vw);margin:0 auto}}
.sb-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.sb-scroll::-webkit-scrollbar{display:none}
.sb-veil{position:absolute;inset:0;background:rgba(4,8,24,.6);z-index:19}
.sb-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.sb-tab{flex:1;min-width:64px;padding:8px 6px;border-radius:999px;font-weight:900;font-size:12.5px;color:#EAF2FF;background:rgba(160,200,255,.08);border:1.5px solid transparent;cursor:pointer}
.sb-tab.on{border-color:#FFD44A;background:rgba(255,212,74,.16)}
.sb-item{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:rgba(160,200,255,.07);margin-top:8px;border:1.5px solid transparent}
.sb-item.sel{border-color:#FFD44A}
.sb-rar{display:inline-block;margin-left:6px;padding:0 7px;border-radius:999px;font-size:9.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;vertical-align:2px}
.sb-dots{display:flex;gap:4px;margin-top:5px}
.sb-dots i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.18)}
.sb-dots i.on{background:#FFD44A}
.sb-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.88;flex-wrap:wrap}
.sb-stat span{padding:1px 7px;border-radius:999px;background:rgba(160,200,255,.12)}
.sb-skies{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sb-sky{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;border-radius:16px}
.sb-sky canvas{position:absolute;inset:0;width:100%;height:100%}
.sb-sky .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.82),rgba(0,0,0,0));font-weight:800;font-size:13px}
.sb-sky.lock{filter:grayscale(.85) brightness(.55)}
.sb-sky.now{outline:3px solid #FFD44A;outline-offset:-3px}
/* tutorial */
.sb-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(4,8,24,.74)}
.sb-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.sb-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.sb-tutbody p{margin-top:10px}
.sb-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;border-radius:16px;background:rgba(160,200,255,.07);margin-top:6px}
.sb-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:10px;background:linear-gradient(180deg,#FFFFFF,#CFE4FF);color:#0A1430;font-weight:900;font-size:14px;box-shadow:0 4px 0 #6A8AC0}
.sb-key.wide{min-width:80px;font-size:12.5px}
.sb-pad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.sb-pad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,var(--b1),color-mix(in srgb,var(--b1) 50%,#000));box-shadow:0 5px 0 rgba(0,0,0,.45)}
.sb-pad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.sb-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sb-dotsrow i{width:9px;height:9px;border-radius:5px;background:rgba(255,255,255,.2)}
.sb-dotsrow i.on{background:#FFD44A;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .sb-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .sb-home > div:last-child{width:min(450px,56vw);gap:8px}
  .sb-home .sb-rounds{display:none}
  .sb-logo .a{font-size:clamp(38px,11vh,74px)}
  .sb-acts{transform:scale(.78);transform-origin:bottom right}
  .sb-banner{top:13%}
  .sb-toast{top:calc(var(--safe-top) + 70px)}
  .sb-tc{top:calc(var(--safe-top) + 8px)}
  .sb-touch .sb-feed{top:auto;bottom:calc(var(--safe-bottom) + 10px);left:50%;transform:translateX(-50%)}
  .sb-board .sb-row:nth-child(n+5){display:none}
}
`;
