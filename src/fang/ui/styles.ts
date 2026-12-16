// Sunfang Run's interface: a 2026 "sunstone glass" look — deep teal-ink panels with a fine gold rim, a warm sunrise
// glow along their bottom edge and carved-stone corners, a golden sun-medallion crest behind the logo, amber candy
// buttons that press down, jade and coral accents. Phone first: swipe anywhere to run, BOMB and POWER bottom-right, CAM
// bottom-left, hearts and coins in the corners, the leg card at the top. No blur over the game, safe areas on every
// edge, transform / opacity animations only.
export const FANG_CSS = `
.sf-root{position:absolute;inset:0;overflow:hidden;background:#071820;color:#FFF8EA;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sf-root *{box-sizing:border-box}
.sf-stage{position:absolute;inset:0}
.sf-canvas,.sf-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sf-canvas{touch-action:none}
.sf-overlay{pointer-events:none;z-index:2}
.sf-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.sf-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sf-ui > *{pointer-events:auto}
.sf-glass{background:linear-gradient(168deg,rgba(14,48,58,.95),rgba(7,26,34,.94));box-shadow:inset 0 0 0 1px rgba(255,214,130,.22),inset 0 1.5px 0 rgba(255,236,190,.22),inset 0 -3px 0 rgba(255,150,60,.3),0 16px 30px -18px rgba(0,0,0,.85);border-radius:20px}
.sf-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.38rem .85rem .38rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px;white-space:nowrap}
.sf-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:18px;transition:transform .1s ease;color:#FFF8EA}
.sf-btn:active{transform:translateY(3px) scale(.99)}
.sf-btn:focus-visible{outline:3px solid #3EE8C8;outline-offset:3px}
.sf-cta{color:#3A1A04;text-shadow:0 1px 0 rgba(255,240,200,.7);background:linear-gradient(180deg,#FFF0A8 0%,#FFC83A 42%,#FF8A2A 100%);box-shadow:inset 0 2px 0 rgba(255,250,220,.95),inset 0 -6px 0 #B85A10,0 14px 30px -12px rgba(255,150,40,.85);text-transform:uppercase}
.sf-ghost{background:linear-gradient(180deg,rgba(24,72,84,.95),rgba(10,38,48,.95));box-shadow:inset 0 0 0 1px rgba(255,214,130,.25),inset 0 1.5px 0 rgba(255,236,190,.2),inset 0 -4px 0 rgba(0,0,0,.35),0 10px 20px -14px rgba(0,0,0,.9)}
.sf-btn:disabled{opacity:.45;cursor:default}
/* logo: a gold sun medallion behind two words */
.sf-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 18px rgba(0,0,0,.55))}
.sf-logo .crest{position:absolute;left:50%;top:50%;width:clamp(180px,50vw,340px);transform:translate(-50%,-50%);z-index:-1}
.sf-logo .crest .rays{transform-origin:100px 100px;animation:sf-spin 40s linear infinite}
@keyframes sf-spin{to{transform:rotate(360deg)}}
.sf-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(52px,16vw,118px);letter-spacing:.1em;color:#FFE27A;-webkit-text-stroke:3px #2A1404;paint-order:stroke fill;text-shadow:0 4px 0 #E8761A,0 9px 0 #2A1404,0 0 40px rgba(255,190,60,.7);animation:sf-in .6s cubic-bezier(.2,1.5,.4,1) both}
.sf-logo .b{margin-top:2px;font-family:var(--font-lilita),sans-serif;font-size:clamp(40px,12vw,90px);letter-spacing:.18em;color:#FFFFFF;-webkit-text-stroke:3px #2A1404;paint-order:stroke fill;text-shadow:0 4px 0 #1AA89A,0 9px 0 #2A1404,0 0 32px rgba(62,232,200,.55);animation:sf-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
@keyframes sf-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.sf-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(7,26,34,.9);box-shadow:inset 0 0 0 1px rgba(255,200,90,.55);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#FFE6A8}
@media (max-width:440px){.sf-tag{font-size:10.5px;letter-spacing:.1em;padding:5px 12px;white-space:nowrap}}
.sf-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(7,24,32,.5) 0%,rgba(7,24,32,0) 26%,rgba(7,24,32,0) 46%,rgba(5,16,22,.84) 100%)}
/* the expedition card: a carved stone tablet with a gold stub */
.sf-card{position:relative;width:min(470px,100%);display:flex;overflow:hidden}
.sf-card .stub{position:relative;flex:0 0 76px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:radial-gradient(circle at 50% 30%,#FFF2B0,#FFC83A 55%,#E8861A);color:#3A1A04;box-shadow:inset -3px 0 0 rgba(58,26,4,.25)}
.sf-card .stub b{font-family:var(--font-lilita),sans-serif;font-size:28px;line-height:1}
.sf-card .stub small{font-weight:900;font-size:9.5px;letter-spacing:.14em}
.sf-card .body{flex:1;min-width:0;padding:12px 14px 12px}
.sf-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:rgba(62,232,200,.16);color:#8AF4DE;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase;max-width:100%}
.sf-legs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sf-l{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);font-size:11px;font-weight:800;color:#E8E0CC}
.sf-l.now{background:var(--c);color:#1A1004}
.sf-l.done{opacity:.45;text-decoration:line-through}
.sf-l.boss{box-shadow:inset 0 0 0 1px rgba(255,74,106,.6);color:#FF9AAA}
.sf-l.boss.now{color:#fff;background:#FF4A6A}
.sf-bar{height:7px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:10px;overflow:hidden}
.sf-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3EE8C8,#FFC83A,#FF6A3A)}
/* HUD */
.sf-hud{position:absolute;inset:0;pointer-events:none}
.sf-hud > *{transition:opacity .35s ease}
.sf-hud.sf-cine > *:not(.sf-keep){opacity:0;pointer-events:none}
.sf-hud button{pointer-events:auto}
.sf-swipe{position:absolute;inset:0;pointer-events:auto;touch-action:none}
.sf-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:5px;max-width:190px}
.sf-hearts{display:flex;align-items:center;flex-wrap:wrap;gap:1px;padding:5px 9px;border-radius:15px;width:max-content;max-width:100%}
.sf-stg{font-weight:900;font-size:11px;letter-spacing:.05em;padding:4px 10px;border-radius:12px;color:#CDE8E0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:max-content;max-width:100%}
.sf-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(44vw,370px)}
.sf-obj{width:100%;padding:7px 14px 8px;text-align:center}
.sf-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sf-obj .l{font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#E8F2EC}
.sf-obj .bar{height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:5px;overflow:hidden}
.sf-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3EE8C8,#FFC83A);transition:width .25s}
.sf-dots{display:flex;gap:5px;justify-content:center}
.sf-dots i{width:16px;height:5px;border-radius:3px;background:rgba(255,255,255,.18)}
.sf-dots i.done{background:#3EE8C8}
.sf-dots i.now{background:var(--c,#FFC83A);width:24px}
.sf-dots i.boss{background:rgba(255,74,106,.55)}
.sf-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px;color:#FF9AAA}
.sf-boss .bar{flex:1;height:11px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.sf-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF4A6A,#FFB03A);transition:width .2s}
.sf-chase{display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;font-size:10px;font-weight:900;letter-spacing:.08em;color:#FFD8A8}
.sf-chase .m{width:90px;height:7px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.sf-chase .m i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#FFC83A,#FF4A3A);transition:width .15s}
.sf-chase.hot{color:#FF6A5A;animation:sf-pulse .45s ease-in-out infinite}
.sf-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.sf-dist{font-family:var(--font-lilita),sans-serif;font-size:18px;color:#fff;-webkit-text-stroke:2px #1A1004;paint-order:stroke fill;text-shadow:0 3px 0 rgba(0,0,0,.4);padding-right:4px}
.sf-dist small{font-size:11px;margin-left:2px;opacity:.8}
.sf-armed{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:160px}
.sf-armed span{position:relative;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) var(--f),rgba(7,26,34,.92) 0);box-shadow:0 0 12px -2px var(--c)}
.sf-armed span::before{content:"";position:absolute;inset:3px;border-radius:50%;background:rgba(7,26,34,.95)}
.sf-armed span svg{position:relative}
.sf-combo{font-family:var(--font-lilita),sans-serif;font-size:14px;color:#FFE27A;-webkit-text-stroke:2px #1A1004;paint-order:stroke fill;padding-right:4px}
@keyframes sf-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@media (max-width:620px){
  .sf-tc{top:calc(var(--safe-top) + 58px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sf-tr{right:calc(var(--safe-right) + 56px);gap:4px}
  .sf-tr .sf-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .sf-dist{font-size:15px}
  .sf-tl .sf-stg{display:none}
}
.sf-hint{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 150px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:8px 16px;border-radius:99px;font-weight:900;font-size:13.5px;white-space:nowrap;animation:sf-bob 1.4s ease-in-out infinite;max-width:94vw}
@media (hover:hover) and (pointer:fine){.sf-hint{bottom:calc(var(--safe-bottom) + 70px)}}
@keyframes sf-bob{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-4px)}}
/* touch buttons */
.sf-left{position:absolute;left:calc(var(--safe-left) + 14px);bottom:calc(var(--safe-bottom) + 22px);display:flex;flex-direction:column;align-items:flex-start;gap:16px;pointer-events:none}
.sf-right{position:absolute;right:calc(var(--safe-right) + 14px);bottom:calc(var(--safe-bottom) + 22px);display:flex;flex-direction:column;align-items:flex-end;gap:16px;pointer-events:none}
.sf-row{display:flex;gap:12px;align-items:flex-end}
.sf-act{position:relative;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;width:64px;height:64px;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 65%,#fff),var(--b1) 55%,color-mix(in srgb,var(--b1) 60%,#000));box-shadow:inset 0 0 0 2px rgba(255,240,200,.6),inset 0 -5px 0 rgba(0,0,0,.3),0 10px 22px -10px rgba(0,0,0,.9);transition:transform .08s}
.sf-act:active{transform:scale(.92)}
.sf-act.on{box-shadow:inset 0 0 0 3px #fff,0 0 0 4px var(--b1),0 0 22px 4px color-mix(in srgb,var(--b1) 70%,transparent)}
.sf-act small{position:absolute;bottom:-15px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95)}
.sf-act .cnt{position:absolute;right:-5px;top:-5px;min-width:23px;height:21px;padding:0 6px;display:grid;place-items:center;border-radius:11px;background:#FFF8EA;color:#1A1004;border:2px solid var(--b1);font-size:11px;font-weight:900}
.sf-act.off{filter:grayscale(.85);opacity:.5}
.sf-act.sm{width:50px;height:50px}
.sf-tray{display:grid;grid-template-columns:repeat(3,50px);gap:16px 10px;padding:10px 10px 22px;border-radius:20px;pointer-events:auto}
.sf-tray .sf-act{width:50px;height:50px}
.sf-tray .sf-act small{font-size:8.5px;bottom:-14px;letter-spacing:.04em}
.sf-swipehint{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 120px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;font-weight:900;font-size:13px;color:#FFF2C8;text-shadow:0 2px 6px rgba(0,0,0,.9)}
.sf-swipehint .hand{width:46px;height:46px;border-radius:50%;background:rgba(255,255,255,.18);box-shadow:inset 0 0 0 2px rgba(255,255,255,.7);animation:sf-swipe 2.4s ease-in-out infinite}
@keyframes sf-swipe{0%,100%{transform:translate(0,0)}20%{transform:translate(-46px,0)}40%{transform:translate(0,0)}60%{transform:translate(46px,0)}80%{transform:translate(0,-30px)}}
@media (hover:hover) and (pointer:fine){.sf-right,.sf-left{transform:scale(.9)}.sf-right{transform-origin:bottom right}.sf-left{transform-origin:bottom left}}
.sf-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px;color:#E0EEE8}
/* banners, toasts */
.sf-banner{position:absolute;left:0;right:0;top:21%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sf-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:3px #1A1004;paint-order:stroke fill;text-shadow:0 5px 0 #1A1004,0 0 34px color-mix(in srgb,var(--c,#fff) 55%,transparent)}
.sf-kick{margin-bottom:6px;font-weight:900;font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#FFE6A8;text-shadow:0 2px 4px rgba(0,0,0,.9)}
.sf-sub{margin-top:12px;font-weight:900;font-size:14px;color:#FFF8EA;padding:7px 18px;border-radius:99px;background:rgba(7,26,34,.94);box-shadow:inset 0 0 0 1px rgba(255,214,130,.3),0 8px 18px -10px rgba(0,0,0,.8);max-width:94vw}
.sf-shine{position:absolute;left:50%;top:50%;width:min(96vw,620px);height:4px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,240,200,.95),transparent);animation:sf-sweep .7s ease-out forwards}
@keyframes sf-sweep{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.sf-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 128px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
@media (max-width:620px){.sf-toast{top:auto;bottom:calc(var(--safe-bottom, 0px) + 150px);font-size:13px}}
.sf-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 130px 36px var(--fc,rgba(255,40,70,.55));animation:sf-fl .7s ease-out forwards}
.sf-white{position:absolute;inset:0;pointer-events:none;background:#FFF6D8;animation:sf-wh 1.1s ease-out forwards;z-index:4}
@keyframes sf-fl{0%{opacity:.95}100%{opacity:0}}
@keyframes sf-wh{0%{opacity:.95}100%{opacity:0}}
.sf-bars{position:absolute;inset:0;pointer-events:none;z-index:3}
.sf-bars::before,.sf-bars::after{content:"";position:absolute;left:0;right:0;height:7.5vh;background:#040E12;transition:transform .55s ease}
.sf-bars::before{top:0;transform:translateY(-100%)}
.sf-bars::after{bottom:0;transform:translateY(100%)}
.sf-bars.on::before,.sf-bars.on::after{transform:none}
.sf-danger{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 110px 20px rgba(255,60,30,var(--d,0));transition:box-shadow .2s}
/* sheets */
.sf-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#123A44,#08202A);border-radius:26px 26px 0 0;box-shadow:inset 0 1.5px 0 rgba(255,220,150,.3),0 -20px 40px -20px rgba(0,0,0,.9);z-index:20}
@media (min-width:760px){.sf-sheet{width:min(880px,94vw);margin:0 auto}}
.sf-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px;touch-action:pan-y}
.sf-scroll::-webkit-scrollbar{display:none}
.sf-veil{position:absolute;inset:0;background:rgba(3,10,14,.55);z-index:19}
.sf-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(255,255,255,.06)}
.sf-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#BFDCD4;background:transparent;border:0;cursor:pointer;border-radius:12px}
.sf-tab.on{background:linear-gradient(180deg,#FFC83A,#FF8A2A);color:#3A1A04;box-shadow:0 6px 14px -8px rgba(255,150,40,.9)}
.sf-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,.06);margin-top:8px;border-radius:18px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.sf-item.sel{background:rgba(62,232,200,.1);box-shadow:inset 0 0 0 2px #3EE8C8}
.sf-lv{display:flex;gap:3px;margin-top:5px}
.sf-lv i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.14)}
.sf-lv i.on{background:#3EE8C8}
.sf-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.sf-stat span{padding:1px 7px;border-radius:99px;background:rgba(62,232,200,.12);color:#9AF2E0}
.sf-runners{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sf-runner{position:relative;padding:10px 10px 12px;border-radius:18px;background:radial-gradient(circle at 50% 22%,rgba(255,200,90,.22),rgba(255,255,255,.05) 60%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);text-align:center}
.sf-runner.sel{box-shadow:inset 0 0 0 2px #3EE8C8}
.sf-runner svg{display:block;width:96px;height:96px;margin:0 auto}
.sf-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sf-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#0E2A34;border-radius:18px;box-shadow:0 8px 16px -10px rgba(0,0,0,.8)}
.sf-world canvas{position:absolute;inset:0;width:100%;height:100%}
.sf-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(4,14,18,.92),rgba(4,14,18,0));font-weight:800;font-size:13px;color:#fff}
.sf-world.lock{filter:grayscale(.85) brightness(.6)}
.sf-world.now{box-shadow:inset 0 0 0 3px #FFC83A,0 8px 16px -10px rgba(0,0,0,.8)}
.sf-help{display:flex;align-items:flex-start;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.06)}
/* how-to */
.sf-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(3,10,14,.6)}
.sf-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px;touch-action:pan-y}
.sf-tutbody{margin-top:8px;font-size:15px;line-height:1.45;color:#E8F2EC}
.sf-tutbody p{margin-top:10px}
.sf-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(62,232,200,.08);margin-top:6px;border-radius:18px}
.sf-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:12px;background:linear-gradient(180deg,#1E5A68,#0E3A48);color:#fff;font-weight:900;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),inset 0 -4px 0 rgba(0,0,0,.4)}
.sf-key.wide{min-width:80px;font-size:12.5px}
.sf-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sf-dotsrow i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.2)}
.sf-dotsrow i.on{background:#FFC83A}
@media (orientation:landscape) and (max-height:520px){
  .sf-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:4vw}
  .sf-home > div:last-child{width:min(470px,56vw);gap:8px}
  .sf-home .sf-legs{display:none}
  .sf-logo .a{font-size:clamp(38px,13vh,78px)}
  .sf-logo .b{font-size:clamp(30px,10vh,60px)}
  .sf-left,.sf-right{transform:scale(.82)}
  .sf-left{transform-origin:bottom left}.sf-right{transform-origin:bottom right}
  .sf-banner{top:13%}
  .sf-toast{top:calc(var(--safe-top) + 78px)}
  .sf-tc{width:min(40vw,340px)}
  .sf-hint,.sf-swipehint{bottom:calc(var(--safe-bottom) + 24px)}
}
`;
