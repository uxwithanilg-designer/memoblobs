// Brinefire Corsairs' interface: a 2026 "deep tide and brass" look. Navy-teal glass panels with a brass-to-turquoise
// edge, chunky clay buttons, Lilita One display type with a dark stroke, turquoise for the sea and your ship, brass
// gold for plunder and coral red for the enemy. Phone-first like a real mobile naval battler: a floating steering
// stick wherever the left thumb lands, three big round buttons under the right thumb (FIRE with a reload arc for each
// broadside, SPECIAL with its charge ring, BOOST). Banners say "Voyage … started!" with no pages in between. Safe
// areas on every edge, no blur over the game, transform / opacity animations only; portrait and landscape phones each
// get their own layout.
export const BRINE_CSS = `
.bc-root{position:absolute;inset:0;overflow:hidden;background:#06121c;color:#eef8ff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--sea:#2ad8d0;--sea2:#9af4ff;--gold:#ffd23a;--brass:#e8a83a;--coral:#ff5a5a;--lime:#7cff8a;--ink:#061420}
.bc-root *{box-sizing:border-box}
.bc-stage{position:absolute;inset:0}
.bc-canvas,.bc-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.bc-overlay{pointer-events:none;z-index:2}
.bc-touch{position:absolute;inset:0;z-index:3}
.bc-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;font-weight:400;letter-spacing:.01em}
.bc-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.bc-ui > *{pointer-events:auto}
.bc-glass{position:relative;background:linear-gradient(165deg,rgba(14,46,66,.93),rgba(6,20,32,.9));border-radius:18px;box-shadow:inset 0 1px 0 rgba(190,240,255,.18),inset 0 0 0 1px rgba(42,216,208,.28),0 16px 30px -18px rgba(0,0,0,.9)}
.bc-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--gold),#fff2c8 45%,var(--sea))}
.bc-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .85rem .42rem .55rem;font-weight:700;font-size:15px;line-height:1;border-radius:999px}
.bc-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:700;cursor:pointer;border-radius:16px;transition:transform .1s ease,box-shadow .1s ease;color:#fff;overflow:hidden}
.bc-btn:active{transform:translateY(3px)}
.bc-btn:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
.bc-btn:disabled{opacity:.45;cursor:default}
.bc-cta{background:linear-gradient(180deg,#9af4ff 0%,#2ac8d8 48%,#0a7aa8 100%);color:#fff;text-shadow:0 2px 0 rgba(0,40,70,.55);box-shadow:inset 0 2px 0 rgba(255,255,255,.55),inset 0 -6px 0 rgba(0,40,80,.35),0 6px 0 #064a6a,0 16px 30px -10px rgba(42,216,208,.7)}
.bc-cta:active{box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -3px 0 rgba(0,40,80,.35),0 3px 0 #064a6a}
.bc-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);transform:translateX(-120%);animation:bc-sweep 2.8s ease-in-out infinite}
@keyframes bc-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.bc-gold{background:linear-gradient(180deg,#ffe88a,#ffc23a 50%,#d88a1a);color:#2a1400;box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -4px 0 rgba(120,60,0,.3),0 4px 0 #7a4a0a}
.bc-ghost{background:linear-gradient(180deg,#164058,#0c2436);box-shadow:inset 0 1px 0 rgba(190,240,255,.2),inset 0 -4px 0 rgba(0,0,0,.25),0 4px 0 #04101a,0 10px 18px -12px rgba(0,0,0,.9)}
.bc-ghost:active{box-shadow:inset 0 1px 0 rgba(190,240,255,.2),inset 0 -2px 0 rgba(0,0,0,.25),0 1px 0 #04101a}
/* the logo: BRINEFIRE in brass and flame over CORSAIRS, with crossed sabres and a skull */
.bc-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.86;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.7))}
.bc-logo .crest{width:min(30%,120px);height:46px;margin-bottom:2px}
.bc-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(52px,15vw,116px);text-transform:uppercase;background:linear-gradient(180deg,#fff8e0 0%,#ffd23a 34%,#ff8a2a 66%,#d83a1a 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 0 #061420) drop-shadow(0 0 2px #061420) drop-shadow(0 0 22px rgba(255,138,42,.5));animation:bc-in .7s cubic-bezier(.2,1.4,.4,1) both}
.bc-logo .b{font-family:var(--font-lilita),sans-serif;font-size:clamp(20px,5.6vw,34px);letter-spacing:.32em;text-transform:uppercase;color:#9af4ff;-webkit-text-stroke:5px #061420;paint-order:stroke fill;margin-top:4px;animation:bc-in .7s .12s cubic-bezier(.2,1.4,.4,1) both}
@keyframes bc-in{from{transform:scale(.5);opacity:0}to{transform:none;opacity:1}}
.bc-tag{margin-top:8px;font-size:15px;font-weight:700;color:#e0f6ff;text-shadow:0 2px 6px #000;text-align:center}
.bc-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top,0px) + 4.2rem) calc(var(--safe-right,0px) + 1rem) calc(var(--safe-bottom,0px) + 1rem) calc(var(--safe-left,0px) + 1rem);background:radial-gradient(120% 70% at 50% 0%,rgba(6,18,28,.5),transparent 60%),linear-gradient(0deg,rgba(6,18,28,.92) 0%,rgba(6,18,28,.38) 38%,transparent 60%)}
.bc-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.bc-w{width:min(470px,100%)}
.bc-card{padding:14px 14px 12px}
.bc-card h3{font-family:var(--font-lilita),sans-serif;font-weight:400;font-size:22px;line-height:1.05;margin:0}
.bc-card .sea{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.bc-card .meta{font-size:12.5px;color:#a8d8e8;font-weight:700}
.bc-legs{display:flex;gap:5px;margin-top:9px;flex-wrap:wrap}
.bc-leg{display:inline-flex;align-items:center;gap:4px;padding:4px 8px 4px 6px;border-radius:999px;font-size:11.5px;font-weight:800;background:rgba(42,216,208,.13);color:#e0f8ff;box-shadow:inset 0 0 0 1px rgba(42,216,208,.25)}
.bc-leg.done{opacity:.45}
.bc-leg.now{background:rgba(255,210,58,.18);box-shadow:inset 0 0 0 1.5px var(--gold);color:#fff2c8}
.bc-leg.boss{background:rgba(255,90,90,.16);box-shadow:inset 0 0 0 1px rgba(255,90,90,.45)}
.bc-hud{position:absolute;inset:0;pointer-events:none;z-index:4}
.bc-hud.cine .bc-ctl,.bc-hud.cine .bc-tl,.bc-hud.cine .bc-tc,.bc-hud.cine .bc-tr{opacity:0;transition:opacity .25s}
.bc-hud .bc-ctl,.bc-hud .bc-tl,.bc-hud .bc-tc,.bc-hud .bc-tr{transition:opacity .25s}
.bc-bars{position:absolute;left:0;right:0;height:9vh;background:#000;z-index:3;transition:transform .45s cubic-bezier(.3,.8,.3,1);pointer-events:none}
.bc-bars.t{top:0;transform:translateY(-100%)}.bc-bars.b{bottom:0;transform:translateY(100%)}
.bc-hud.cine .bc-bars{transform:none}
.bc-tl{position:absolute;left:calc(var(--safe-left,0px) + 10px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;gap:6px;width:min(42vw,200px)}
.bc-stat{padding:9px 10px 8px}
.bc-row{display:flex;align-items:center;gap:7px}
.bc-bar{position:relative;flex:1;height:11px;border-radius:7px;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}
.bc-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:7px;transition:width .15s linear}
.bc-bar.hp i{background:linear-gradient(180deg,#a8ff9a,#3ad85a)}
.bc-bar.hp i.low{background:linear-gradient(180deg,#ff9aa8,#ff3a4a);animation:bc-pulse .6s ease-in-out infinite alternate}
.bc-bar.boss{height:14px}.bc-bar.boss i{background:linear-gradient(180deg,#ff8a7a,#d8263a)}
.bc-bar.goal{height:8px}.bc-bar.goal i{background:linear-gradient(90deg,var(--gold),#fff2a8)}
.bc-bar.ally{height:7px}.bc-bar.ally i{background:linear-gradient(90deg,#7cff8a,#c8ffb8)}
.bc-bar.prize{height:7px}.bc-bar.prize i{background:linear-gradient(90deg,#ffd23a,#ff8a2a)}
.bc-bar.crew{height:5px;margin-top:5px}.bc-bar.crew i{background:linear-gradient(90deg,var(--sea),#bffcff)}
@keyframes bc-pulse{from{opacity:1}to{opacity:.55}}
.bc-hearts{display:flex;gap:2px;margin-top:5px}
.bc-crew{display:inline-flex;align-items:center;gap:6px;padding:5px 10px 5px 7px;border-radius:999px;font-weight:800;font-size:13px;line-height:1;background:linear-gradient(180deg,rgba(10,90,110,.92),rgba(6,40,60,.92));box-shadow:inset 0 0 0 1px rgba(154,244,255,.4);width:max-content}
.bc-tc{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 8px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:min(46vw,390px)}
.bc-mission{width:100%;padding:8px 12px 9px;text-align:center}
.bc-mission .k{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.bc-mission .n{font-family:var(--font-lilita),sans-serif;font-size:19px;line-height:1.05;margin-top:2px}
.bc-mission .g{font-size:12px;font-weight:700;color:#b8e4f0;margin-top:3px}
.bc-mission .tm{display:inline-flex;align-items:center;gap:4px;margin-left:6px;padding:1px 7px;border-radius:999px;background:rgba(255,90,90,.2);color:#ffd0d0;font-weight:900}
.bc-boss{width:100%;padding:7px 12px 9px}
.bc-boss .n{font-family:var(--font-lilita),sans-serif;font-size:17px;text-align:center;color:#ffd0d6;margin-bottom:4px}
.bc-tr{position:absolute;right:calc(var(--safe-right,0px) + 66px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.bc-powers{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;max-width:170px}
.bc-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(6,20,32,.85)}
.bc-power .pring{position:absolute;inset:0;transform:rotate(-90deg)}
/* the right-thumb buttons */
.bc-pad{position:absolute;right:calc(var(--safe-right,0px) + 14px);bottom:calc(var(--safe-bottom,0px) + 16px);width:226px;height:200px;pointer-events:none}
.bc-pad > *{pointer-events:auto}
.bc-rb{position:absolute;display:grid;place-items:center;border-radius:50%;border:0;color:#fff;cursor:pointer;touch-action:none;transition:transform .08s ease}
.bc-rb:active,.bc-rb.down{transform:scale(.92)}
.bc-rb .lbl{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:10.5px;font-weight:900;letter-spacing:.08em;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap}
.bc-fire{right:0;bottom:0;width:100px;height:100px;background:radial-gradient(circle at 35% 30%,#ffd8b0,#ff6a3a 55%,#a82a0a);box-shadow:inset 0 -6px 0 rgba(80,10,0,.4),0 6px 0 #5a1400,0 0 22px rgba(255,106,58,.45)}
.bc-fire .ring{inset:-8px}
.bc-special{right:112px;bottom:4px;width:74px;height:74px;background:radial-gradient(circle at 35% 30%,#fff2b8,#ffc23a 55%,#b86a0a);box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00}
.bc-special.off{filter:grayscale(.8) brightness(.62)}
.bc-special.on{animation:bc-goldp .8s ease-in-out infinite alternate}
@keyframes bc-goldp{from{box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00,0 0 10px rgba(255,210,58,.5)}to{box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00,0 0 32px rgba(255,230,120,1)}}
.bc-boost{right:18px;bottom:118px;width:64px;height:64px;background:radial-gradient(circle at 35% 30%,#bff8ff,#2ad8d0 55%,#0a6a8a);box-shadow:inset 0 -5px 0 rgba(0,40,70,.35),0 5px 0 #063a5a}
.bc-boost.off{filter:grayscale(.7) brightness(.7)}
.bc-boost.live{animation:bc-glowp .4s ease-in-out infinite alternate}
@keyframes bc-glowp{from{box-shadow:inset 0 -5px 0 rgba(0,40,70,.35),0 5px 0 #063a5a,0 0 10px rgba(42,216,208,.5)}to{box-shadow:inset 0 -5px 0 rgba(0,40,70,.35),0 5px 0 #063a5a,0 0 30px rgba(154,244,255,1)}}
.bc-rb .ring{position:absolute;inset:-6px;transform:rotate(-90deg);pointer-events:none}
.bc-stick{position:absolute;pointer-events:none;z-index:6}
.bc-stick .ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(190,240,255,.5);background:rgba(42,216,208,.08)}
.bc-stick .knob{position:absolute;width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#effcff,#2ac8d8);box-shadow:0 3px 8px rgba(0,0,0,.45)}
.bc-ghoststick{position:absolute;left:calc(var(--safe-left,0px) + 44px);bottom:calc(var(--safe-bottom,0px) + 60px);width:116px;height:116px;border-radius:50%;border:2px dashed rgba(190,240,255,.35);display:grid;place-items:center;pointer-events:none;font-size:11px;font-weight:800;color:rgba(200,240,255,.65);letter-spacing:.1em}
.bc-keys{position:absolute;left:50%;bottom:calc(var(--safe-bottom,0px) + 12px);transform:translateX(-50%);padding:7px 14px;font-size:12.5px;font-weight:700;color:#d0f0ff;white-space:nowrap}
.bc-flash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 50%,transparent 55%,rgba(255,40,60,.5));animation:bc-fade .45s ease-out forwards}
@keyframes bc-fade{from{opacity:1}to{opacity:0}}
.bc-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(110% 80% at 50% 50%,transparent 60%,rgba(255,40,60,.35));animation:bc-pulse .7s ease-in-out infinite alternate}
.bc-banner{position:absolute;left:50%;top:24%;z-index:8;display:flex;flex-direction:column;align-items:center;gap:6px;width:min(94vw,640px);margin-left:max(-47vw,-320px);pointer-events:none;text-align:center}
.bc-banner .big{font-family:var(--font-lilita),sans-serif;font-size:clamp(34px,9vw,60px);line-height:.95;color:#fff;-webkit-text-stroke:7px #061420;paint-order:stroke fill;filter:drop-shadow(0 8px 0 rgba(0,0,0,.35)) drop-shadow(0 0 18px rgba(42,216,208,.45))}
.bc-banner .sub{font-size:clamp(13px,3.4vw,16px);font-weight:800;color:#fff;padding:6px 14px;border-radius:999px;background:rgba(6,20,32,.84);box-shadow:inset 0 0 0 1px rgba(154,244,255,.35)}
.bc-banner .rule{height:4px;width:min(70%,340px);border-radius:3px;background:linear-gradient(90deg,transparent,var(--c,#ffd23a),transparent)}
.bc-toast{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 96px);z-index:8;transform:translateX(-50%);padding:7px 16px;font-size:14px;font-weight:800;white-space:nowrap;pointer-events:none}
.bc-scrim{position:absolute;inset:0;z-index:20;background:rgba(2,8,14,.62)}
.bc-sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right,0px) + 16px) calc(var(--safe-bottom,0px) + 14px) calc(var(--safe-left,0px) + 16px);border-radius:24px 24px 0 0;background:linear-gradient(180deg,#123a52,#06141f 70%);box-shadow:0 -20px 40px -10px rgba(0,0,0,.8),inset 0 1px 0 rgba(190,240,255,.18)}
.bc-sheet h2{font-family:var(--font-lilita),sans-serif;font-weight:400;font-size:26px;margin:0}
.bc-tabs{display:flex;gap:6px;margin:10px 0 8px;overflow-x:auto;scrollbar-width:none}
.bc-tab{flex:none;padding:8px 14px;border-radius:999px;font-weight:800;font-size:13.5px;background:rgba(42,216,208,.13);color:#d0f0ff;border:0;cursor:pointer}
.bc-tab.on{background:#1aa8b8;color:#fff;box-shadow:0 3px 0 #064a6a}
.bc-list{overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;padding-bottom:4px;touch-action:pan-y}
.bc-item{display:flex;gap:10px;align-items:center;padding:10px;border-radius:16px;background:rgba(42,216,208,.09);box-shadow:inset 0 0 0 1px rgba(42,216,208,.22)}
.bc-item.on{box-shadow:inset 0 0 0 2px var(--gold);background:rgba(255,210,58,.08)}
.bc-item .ico{flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:rgba(2,10,18,.6)}
.bc-item .t{font-weight:800;font-size:15px}
.bc-item .d{font-size:12px;color:#a8d0e0;line-height:1.3;margin-top:2px}
.bc-item .act{margin-left:auto;flex:none}
.bc-lv{display:flex;gap:3px;margin-top:5px}
.bc-lv i{width:12px;height:5px;border-radius:2px;background:rgba(255,255,255,.15)}
.bc-lv i.on{background:var(--gold)}
.bc-seaitem{position:relative;overflow:hidden;padding:12px;border-radius:16px;min-height:86px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.bc-seaitem .t{font-family:var(--font-lilita),sans-serif;font-size:19px;text-shadow:0 2px 0 rgba(0,0,0,.5)}
.bc-seaitem .d{font-size:12px;font-weight:700;color:#fff;opacity:.92;text-shadow:0 1px 3px #000;margin-top:3px}
.bc-seaitem.lock{filter:grayscale(.8) brightness(.6)}
.bc-help p{font-size:14px;line-height:1.45;color:#d8f0fa;margin:0 0 8px}
.bc-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;background:rgba(2,8,14,.78);padding:calc(var(--safe-top,0px) + 16px) 16px calc(var(--safe-bottom,0px) + 16px)}
.bc-tut .box{width:min(440px,100%);padding:18px 18px 14px;text-align:center}
.bc-tut .art{height:120px;display:grid;place-items:center;margin:8px 0}
.bc-dots{display:flex;gap:6px;justify-content:center;margin:8px 0}
.bc-dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.2)}
.bc-dots i.on{background:var(--gold)}
@media (orientation:portrait){
  .bc-tc{left:calc(var(--safe-left,0px) + 10px);right:calc(var(--safe-right,0px) + 64px);width:auto;transform:none}
  .bc-tl{top:calc(var(--safe-top,0px) + 104px);width:min(46vw,190px)}
  .bc-tr{top:calc(var(--safe-top,0px) + 104px);right:calc(var(--safe-right,0px) + 10px)}
  .bc-toast{top:44%}
  .bc-banner{top:25%}
  .bc-pad{transform:scale(.94);transform-origin:right bottom}
}
@media (orientation:landscape) and (max-height:500px){
  .bc-tl{width:180px}
  .bc-mission{padding:6px 10px 7px}.bc-mission .n{font-size:17px}.bc-mission .g{display:none}
  .bc-pad{transform:scale(.86);transform-origin:right bottom}
  .bc-banner{top:30%}
  .bc-toast{top:calc(var(--safe-top,0px) + 66px)}
  .bc-home{flex-direction:row;align-items:center;justify-content:space-around;padding-top:calc(var(--safe-top,0px) + 3rem);gap:14px}
  .bc-home .bc-col{width:auto;flex:1;max-width:470px}
  .bc-sheet{max-height:94%}
  .bc-bars{height:7vh}
}
@media (prefers-reduced-motion:reduce){.bc-cta::after,.bc-special.on,.bc-boost.live,.bc-vig{animation:none}}
`;
