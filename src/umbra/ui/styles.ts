// Umbra Legion's interface: a 2026 "obsidian and ember" look. Deep violet glass panels with a gold-to-violet edge,
// chunky clay buttons, Lilita One display type with a dark stroke, violet for the shadow legion and gold for coins and
// glory. Phone-first like a real mobile war game: a floating stick wherever the left thumb lands, four big round
// buttons under the right thumb (ARISE with the souls you can raise, BOMB with its charges and a swap chip, DASH and
// the Umbral Burst ring). Banners say "Stage … started!" with no pages in between. Safe areas on every edge, no blur
// over the game, transform / opacity animations only; portrait and landscape phones each get their own layout.
export const UMBRA_CSS = `
.ul-root{position:absolute;inset:0;overflow:hidden;background:#0c0814;color:#f4ecff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;--vio:#9a5aff;--vio2:#c8a8ff;--gold:#ffd23a;--ember:#ff7a3a;--red:#ff4a5a;--lime:#7cff8a;--ink:#140a22}
.ul-root *{box-sizing:border-box}
.ul-stage{position:absolute;inset:0}
.ul-canvas,.ul-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.ul-overlay{pointer-events:none;z-index:2}
.ul-touch{position:absolute;inset:0;z-index:3}
.ul-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;font-weight:400;letter-spacing:.01em}
.ul-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.ul-ui > *{pointer-events:auto}
.ul-glass{position:relative;background:linear-gradient(165deg,rgba(40,24,66,.92),rgba(16,10,28,.9));border-radius:18px;box-shadow:inset 0 1px 0 rgba(230,210,255,.16),inset 0 0 0 1px rgba(154,90,255,.28),0 16px 30px -18px rgba(0,0,0,.9)}
.ul-glass.edge::before{content:"";position:absolute;left:14px;right:14px;top:0;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--gold),#fff2c8 45%,var(--vio))}
.ul-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .85rem .42rem .55rem;font-weight:700;font-size:15px;line-height:1;border-radius:999px}
.ul-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:700;cursor:pointer;border-radius:16px;transition:transform .1s ease,box-shadow .1s ease;color:#fff;overflow:hidden}
.ul-btn:active{transform:translateY(3px)}
.ul-btn:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
.ul-btn:disabled{opacity:.45;cursor:default}
.ul-cta{background:linear-gradient(180deg,#c8a0ff 0%,#9a5aff 48%,#6a2ad8 100%);color:#fff;text-shadow:0 2px 0 rgba(40,0,80,.5);box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -6px 0 rgba(40,0,90,.35),0 6px 0 #3a1478,0 16px 30px -10px rgba(154,90,255,.7)}
.ul-cta:active{box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -3px 0 rgba(40,0,90,.35),0 3px 0 #3a1478}
.ul-cta::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);transform:translateX(-120%);animation:ul-sweep 2.8s ease-in-out infinite}
@keyframes ul-sweep{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.ul-gold{background:linear-gradient(180deg,#ffe88a,#ffc23a 50%,#d88a1a);color:#2a1400;box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -4px 0 rgba(120,60,0,.3),0 4px 0 #7a4a0a}
.ul-ghost{background:linear-gradient(180deg,#3a2858,#22163a);box-shadow:inset 0 1px 0 rgba(230,210,255,.2),inset 0 -4px 0 rgba(0,0,0,.25),0 4px 0 #0e0818,0 10px 18px -12px rgba(0,0,0,.9)}
.ul-ghost:active{box-shadow:inset 0 1px 0 rgba(230,210,255,.2),inset 0 -2px 0 rgba(0,0,0,.25),0 1px 0 #0e0818}
/* the logo: UMBRA LEGION in obsidian and gold with a violet glow and a crown of blades */
.ul-logo{position:relative;display:flex;flex-direction:column;align-items:center;line-height:.86;text-align:center;filter:drop-shadow(0 14px 22px rgba(0,0,0,.75))}
.ul-logo .crown{width:min(46%,200px);height:30px;margin-bottom:2px}
.ul-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(60px,18vw,132px);text-transform:uppercase;background:linear-gradient(180deg,#fff8e0 0%,#ffd23a 38%,#e8862a 70%,#8a3ad8 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 0 #140a22) drop-shadow(0 0 2px #140a22) drop-shadow(0 0 22px rgba(154,90,255,.55));animation:ul-in .7s cubic-bezier(.2,1.4,.4,1) both}
.ul-logo .b{font-family:var(--font-lilita),sans-serif;font-size:clamp(18px,5vw,30px);letter-spacing:.3em;text-transform:uppercase;color:#d8c0ff;-webkit-text-stroke:5px #140a22;paint-order:stroke fill;margin-top:4px;animation:ul-in .7s .12s cubic-bezier(.2,1.4,.4,1) both}
@keyframes ul-in{from{transform:scale(.5);opacity:0}to{transform:none;opacity:1}}
.ul-tag{margin-top:8px;font-size:15px;font-weight:700;color:#e8dcff;text-shadow:0 2px 6px #000;text-align:center}
.ul-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top,0px) + 4.2rem) calc(var(--safe-right,0px) + 1rem) calc(var(--safe-bottom,0px) + 1rem) calc(var(--safe-left,0px) + 1rem);background:radial-gradient(120% 70% at 50% 0%,rgba(12,8,20,.55),transparent 60%),linear-gradient(0deg,rgba(12,8,20,.92) 0%,rgba(12,8,20,.4) 38%,transparent 60%)}
.ul-col{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
.ul-w{width:min(470px,100%)}
.ul-card{padding:14px 14px 12px}
.ul-card h3{font-family:var(--font-lilita),sans-serif;font-weight:400;font-size:22px;line-height:1.05;margin:0}
.ul-card .realm{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.ul-card .meta{font-size:12.5px;color:#cbb8f0;font-weight:700}
.ul-legs{display:flex;gap:5px;margin-top:9px;flex-wrap:wrap}
.ul-leg{display:inline-flex;align-items:center;gap:4px;padding:4px 8px 4px 6px;border-radius:999px;font-size:11.5px;font-weight:800;background:rgba(154,90,255,.14);color:#e8dcff;box-shadow:inset 0 0 0 1px rgba(154,90,255,.25)}
.ul-leg.done{opacity:.45}
.ul-leg.now{background:rgba(255,210,58,.18);box-shadow:inset 0 0 0 1.5px var(--gold);color:#fff2c8}
.ul-leg.boss{background:rgba(255,74,90,.16);box-shadow:inset 0 0 0 1px rgba(255,74,90,.45)}
.ul-hud{position:absolute;inset:0;pointer-events:none;z-index:4}
.ul-hud.cine .ul-ctl,.ul-hud.cine .ul-tl,.ul-hud.cine .ul-tc,.ul-hud.cine .ul-tr{opacity:0;transition:opacity .25s}
.ul-hud .ul-ctl,.ul-hud .ul-tl,.ul-hud .ul-tc,.ul-hud .ul-tr{transition:opacity .25s}
.ul-bars{position:absolute;left:0;right:0;height:9vh;background:#000;z-index:3;transition:transform .45s cubic-bezier(.3,.8,.3,1);pointer-events:none}
.ul-bars.t{top:0;transform:translateY(-100%)}.ul-bars.b{bottom:0;transform:translateY(100%)}
.ul-hud.cine .ul-bars{transform:none}
.ul-tl{position:absolute;left:calc(var(--safe-left,0px) + 10px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;gap:6px;width:min(42vw,196px)}
.ul-stat{padding:9px 10px 8px}
.ul-row{display:flex;align-items:center;gap:7px}
.ul-bar{position:relative;flex:1;height:11px;border-radius:7px;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}
.ul-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:7px;transition:width .15s linear}
.ul-bar.hp i{background:linear-gradient(180deg,#a8ff9a,#3ad85a)}
.ul-bar.hp i.low{background:linear-gradient(180deg,#ff9aa8,#ff3a4a);animation:ul-pulse .6s ease-in-out infinite alternate}
.ul-bar.boss{height:14px}.ul-bar.boss i{background:linear-gradient(180deg,#ff8a7a,#d8263a)}
.ul-bar.goal{height:8px}.ul-bar.goal i{background:linear-gradient(90deg,var(--gold),#fff2a8)}
@keyframes ul-pulse{from{opacity:1}to{opacity:.55}}
.ul-hearts{display:flex;gap:2px;margin-top:5px}
.ul-army{display:inline-flex;align-items:center;gap:6px;padding:5px 10px 5px 7px;border-radius:999px;font-weight:800;font-size:13.5px;line-height:1;background:linear-gradient(180deg,rgba(80,40,140,.9),rgba(40,18,80,.9));box-shadow:inset 0 0 0 1px rgba(200,168,255,.4);width:max-content}
.ul-army.full{box-shadow:inset 0 0 0 1.5px var(--gold)}
.ul-tc{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 8px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:min(46vw,390px)}
.ul-mission{width:100%;padding:8px 12px 9px;text-align:center}
.ul-mission .k{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}
.ul-mission .n{font-family:var(--font-lilita),sans-serif;font-size:19px;line-height:1.05;margin-top:2px}
.ul-mission .g{font-size:12px;font-weight:700;color:#d8c8f8;margin-top:3px}
.ul-boss{width:100%;padding:7px 12px 9px}
.ul-boss .n{font-family:var(--font-lilita),sans-serif;font-size:17px;text-align:center;color:#ffd0d6;margin-bottom:4px}
.ul-tr{position:absolute;right:calc(var(--safe-right,0px) + 66px);top:calc(var(--safe-top,0px) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.ul-powers{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;max-width:170px}
.ul-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(16,10,28,.85)}
.ul-power .pring{position:absolute;inset:0;transform:rotate(-90deg)}
/* the right-thumb buttons */
.ul-pad{position:absolute;right:calc(var(--safe-right,0px) + 14px);bottom:calc(var(--safe-bottom,0px) + 16px);width:236px;height:214px;pointer-events:none}
.ul-pad > *{pointer-events:auto}
.ul-rb{position:absolute;display:grid;place-items:center;border-radius:50%;border:0;color:#fff;cursor:pointer;touch-action:none;transition:transform .08s ease}
.ul-rb:active,.ul-rb.down{transform:scale(.92)}
.ul-rb .lbl{position:absolute;bottom:-17px;left:50%;transform:translateX(-50%);font-size:10.5px;font-weight:900;letter-spacing:.08em;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap}
.ul-rb .badge{position:absolute;top:-4px;right:-4px;min-width:24px;height:24px;padding:0 6px;border-radius:12px;display:grid;place-items:center;font-size:13px;font-weight:900;background:var(--gold);color:#2a1400;box-shadow:0 2px 0 #7a4a0a}
.ul-arise{right:0;bottom:0;width:98px;height:98px;background:radial-gradient(circle at 35% 30%,#d8b8ff,#9a5aff 55%,#4a1aa8);box-shadow:inset 0 -6px 0 rgba(30,0,70,.4),0 6px 0 #2a0a5a,0 0 24px rgba(154,90,255,.55)}
.ul-arise.ready{animation:ul-glowp 1s ease-in-out infinite alternate}
@keyframes ul-glowp{from{box-shadow:inset 0 -6px 0 rgba(30,0,70,.4),0 6px 0 #2a0a5a,0 0 14px rgba(154,90,255,.5)}to{box-shadow:inset 0 -6px 0 rgba(30,0,70,.4),0 6px 0 #2a0a5a,0 0 34px rgba(200,168,255,.95)}}
.ul-bomb{right:112px;bottom:2px;width:72px;height:72px;background:radial-gradient(circle at 35% 30%,#ffc8a0,#ff7a3a 55%,#a83a0a);box-shadow:inset 0 -5px 0 rgba(80,20,0,.35),0 5px 0 #5a1a00}
.ul-dash{right:98px;bottom:96px;width:62px;height:62px;background:radial-gradient(circle at 35% 30%,#bff4ff,#4ab8e8 55%,#1a5a9a);box-shadow:inset 0 -5px 0 rgba(0,30,70,.35),0 5px 0 #0a2a5a}
.ul-burst{right:14px;bottom:122px;width:68px;height:68px;background:radial-gradient(circle at 35% 30%,#fff2b8,#ffc23a 55%,#b86a0a);box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00}
.ul-burst.off{filter:grayscale(.85) brightness(.6)}
.ul-burst.on{animation:ul-gold 0.8s ease-in-out infinite alternate}
@keyframes ul-gold{from{box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00,0 0 10px rgba(255,210,58,.5)}to{box-shadow:inset 0 -5px 0 rgba(90,40,0,.35),0 5px 0 #6a3a00,0 0 34px rgba(255,230,120,1)}}
.ul-rb .ring{position:absolute;inset:-6px;transform:rotate(-90deg);pointer-events:none}
.ul-rb .cool{position:absolute;inset:0;border-radius:50%;background:rgba(10,6,20,.55)}
.ul-swap{position:absolute;right:186px;bottom:6px;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:rgba(30,18,50,.9);box-shadow:inset 0 0 0 1.5px rgba(255,180,120,.6)}
.ul-stick{position:absolute;pointer-events:none;z-index:6}
.ul-stick .ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(220,200,255,.5);background:rgba(154,90,255,.08)}
.ul-stick .knob{position:absolute;width:52px;height:52px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f4ecff,#9a5aff);box-shadow:0 3px 8px rgba(0,0,0,.45)}
.ul-ghoststick{position:absolute;left:calc(var(--safe-left,0px) + 44px);bottom:calc(var(--safe-bottom,0px) + 60px);width:116px;height:116px;border-radius:50%;border:2px dashed rgba(220,200,255,.35);display:grid;place-items:center;pointer-events:none;font-size:11px;font-weight:800;color:rgba(230,210,255,.6);letter-spacing:.1em}
.ul-keys{position:absolute;left:50%;bottom:calc(var(--safe-bottom,0px) + 12px);transform:translateX(-50%);padding:7px 14px;font-size:12.5px;font-weight:700;color:#e0d0ff;white-space:nowrap}
.ul-flash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 50%,transparent 55%,rgba(255,40,60,.5));animation:ul-fade .45s ease-out forwards}
@keyframes ul-fade{from{opacity:1}to{opacity:0}}
.ul-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(110% 80% at 50% 50%,transparent 60%,rgba(255,40,60,.35));animation:ul-pulse .7s ease-in-out infinite alternate}
.ul-banner{position:absolute;left:50%;top:24%;z-index:8;display:flex;flex-direction:column;align-items:center;gap:6px;width:min(94vw,640px);margin-left:max(-47vw,-320px);pointer-events:none;text-align:center}
.ul-banner .big{font-family:var(--font-lilita),sans-serif;font-size:clamp(34px,9vw,60px);line-height:.95;color:#fff;-webkit-text-stroke:7px #140a22;paint-order:stroke fill;filter:drop-shadow(0 8px 0 rgba(0,0,0,.35)) drop-shadow(0 0 18px rgba(154,90,255,.5))}
.ul-banner .sub{font-size:clamp(13px,3.4vw,16px);font-weight:800;color:#fff;padding:6px 14px;border-radius:999px;background:rgba(16,10,28,.82);box-shadow:inset 0 0 0 1px rgba(200,168,255,.35)}
.ul-banner .rule{height:4px;width:min(70%,340px);border-radius:3px;background:linear-gradient(90deg,transparent,var(--c,#ffd23a),transparent)}
.ul-toast{position:absolute;left:50%;top:calc(var(--safe-top,0px) + 96px);z-index:8;transform:translateX(-50%);padding:7px 16px;font-size:14px;font-weight:800;white-space:nowrap;pointer-events:none}
.ul-scrim{position:absolute;inset:0;z-index:20;background:rgba(6,3,12,.62)}
.ul-sheet{position:absolute;left:0;right:0;bottom:0;z-index:21;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right,0px) + 16px) calc(var(--safe-bottom,0px) + 14px) calc(var(--safe-left,0px) + 16px);border-radius:24px 24px 0 0;background:linear-gradient(180deg,#2a1a46,#140a22 70%);box-shadow:0 -20px 40px -10px rgba(0,0,0,.8),inset 0 1px 0 rgba(230,210,255,.18)}
.ul-sheet h2{font-family:var(--font-lilita),sans-serif;font-weight:400;font-size:26px;margin:0}
.ul-tabs{display:flex;gap:6px;margin:10px 0 8px;overflow-x:auto;scrollbar-width:none}
.ul-tab{flex:none;padding:8px 14px;border-radius:999px;font-weight:800;font-size:13.5px;background:rgba(154,90,255,.14);color:#e0d0ff;border:0;cursor:pointer}
.ul-tab.on{background:var(--vio);color:#fff;box-shadow:0 3px 0 #3a1478}
.ul-list{overflow-y:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;padding-bottom:4px;touch-action:pan-y}
.ul-item{display:flex;gap:10px;align-items:center;padding:10px;border-radius:16px;background:rgba(154,90,255,.1);box-shadow:inset 0 0 0 1px rgba(154,90,255,.22)}
.ul-item.on{box-shadow:inset 0 0 0 2px var(--gold);background:rgba(255,210,58,.08)}
.ul-item .ico{flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:rgba(10,6,20,.6)}
.ul-item .t{font-weight:800;font-size:15px}
.ul-item .d{font-size:12px;color:#c8b8e8;line-height:1.3;margin-top:2px}
.ul-item .act{margin-left:auto;flex:none}
.ul-lv{display:flex;gap:3px;margin-top:5px}
.ul-lv i{width:12px;height:5px;border-radius:2px;background:rgba(255,255,255,.15)}
.ul-lv i.on{background:var(--gold)}
.ul-realm{position:relative;overflow:hidden;padding:12px;border-radius:16px;min-height:86px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.ul-realm .t{font-family:var(--font-lilita),sans-serif;font-size:19px;text-shadow:0 2px 0 rgba(0,0,0,.5)}
.ul-realm .d{font-size:12px;font-weight:700;color:#fff;opacity:.9;text-shadow:0 1px 3px #000;margin-top:3px}
.ul-realm.lock{filter:grayscale(.8) brightness(.6)}
.ul-help p{font-size:14px;line-height:1.45;color:#e0d4ff;margin:0 0 8px}
.ul-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;background:rgba(6,3,12,.78);padding:calc(var(--safe-top,0px) + 16px) 16px calc(var(--safe-bottom,0px) + 16px)}
.ul-tut .box{width:min(440px,100%);padding:18px 18px 14px;text-align:center}
.ul-tut .art{height:120px;display:grid;place-items:center;margin:8px 0}
.ul-dots{display:flex;gap:6px;justify-content:center;margin:8px 0}
.ul-dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.2)}
.ul-dots i.on{background:var(--gold)}
@media (orientation:portrait){
  .ul-tc{left:calc(var(--safe-left,0px) + 10px);right:calc(var(--safe-right,0px) + 64px);width:auto;transform:none}
  .ul-tl{top:calc(var(--safe-top,0px) + 96px);width:min(46vw,186px)}
  .ul-tr{top:calc(var(--safe-top,0px) + 96px);right:calc(var(--safe-right,0px) + 10px)}
  .ul-toast{top:calc(var(--safe-top,0px) + 250px)}
  .ul-banner{top:30%}
  .ul-pad{transform:scale(.94);transform-origin:right bottom}
}
@media (orientation:landscape) and (max-height:500px){
  .ul-tl{width:176px}
  .ul-mission{padding:6px 10px 7px}.ul-mission .n{font-size:17px}.ul-mission .g{display:none}
  .ul-pad{transform:scale(.86);transform-origin:right bottom}
  .ul-banner{top:18%}
  .ul-home{flex-direction:row;align-items:center;justify-content:space-around;padding-top:calc(var(--safe-top,0px) + 3rem);gap:14px}
  .ul-home .ul-col{width:auto;flex:1;max-width:470px}
  .ul-sheet{max-height:94%}
  .ul-bars{height:7vh}
}
@media (prefers-reduced-motion:reduce){.ul-cta::after,.ul-arise.ready,.ul-burst.on,.ul-vig{animation:none}}
`;
