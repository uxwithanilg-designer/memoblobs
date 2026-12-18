// Thunderback's interface: a 2026 "storm chrome" look — gunmetal glass panels lit by an electric-blue rim and an amber
// underglow, chunky molten-amber buttons that press down, a crackling lightning crest behind the logo, steel-blue / amber /
// ember-red accents. Phone first: a floating move stick on the left, drag anywhere on the right to turn the camera, a big
// SMASH button with JUMP, GRAB, FIRE, BOMB, ROAR, POWER and CAM around it; hearts and health top-left, the sector card
// top-centre, coins top-right. No blur over the game, safe areas on every edge, transform / opacity only.
export const THUNDER_CSS = `
.tb-root{position:absolute;inset:0;overflow:hidden;background:#0A0F1C;color:#F2F6FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.tb-root *{box-sizing:border-box}
.tb-stage{position:absolute;inset:0}
.tb-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.tb-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.tb-ui > *{pointer-events:auto}
.tb-glass{position:relative;background:linear-gradient(160deg,rgba(30,40,62,.95),rgba(10,14,26,.96));box-shadow:inset 0 0 0 1px rgba(140,210,255,.26),inset 0 1.5px 0 rgba(220,240,255,.22),inset 0 -3px 0 rgba(255,176,42,.42),0 16px 30px -18px rgba(0,0,0,.9);border-radius:18px}
.tb-px{clip-path:polygon(0 8px,4px 8px,4px 4px,8px 4px,8px 0,calc(100% - 8px) 0,calc(100% - 8px) 4px,calc(100% - 4px) 4px,calc(100% - 4px) 8px,100% 8px,100% calc(100% - 8px),calc(100% - 4px) calc(100% - 8px),calc(100% - 4px) calc(100% - 4px),calc(100% - 8px) calc(100% - 4px),calc(100% - 8px) 100%,8px 100%,8px calc(100% - 4px),4px calc(100% - 4px),4px calc(100% - 8px),0 calc(100% - 8px));border-radius:0}
.tb-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.36rem .85rem .36rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px;white-space:nowrap}
.tb-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:16px;transition:transform .1s ease;color:#F2F6FF}
.tb-btn:active{transform:translateY(4px)}
.tb-btn:focus-visible{outline:3px solid #3AD8FF;outline-offset:3px}
.tb-cta{color:#2A1404;text-shadow:0 1px 0 rgba(255,255,220,.7);background:linear-gradient(180deg,#FFF0A0 0%,#FFC23A 45%,#FF8A1A 100%);box-shadow:inset 0 2px 0 rgba(255,255,230,.95),inset 0 -6px 0 #C8560A,0 12px 0 -6px #7A3204,0 18px 30px -12px rgba(255,160,40,.7);text-transform:uppercase}
.tb-ghost{background:linear-gradient(180deg,rgba(40,54,82,.96),rgba(16,22,38,.96));box-shadow:inset 0 0 0 1px rgba(140,210,255,.28),inset 0 1.5px 0 rgba(220,240,255,.2),inset 0 -4px 0 rgba(0,0,0,.4),0 10px 20px -14px rgba(0,0,0,.9)}
.tb-btn:disabled{opacity:.45;cursor:default}
/* logo: two words over a spinning holo cube */
.tb-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 18px rgba(0,0,0,.6))}
.tb-logo .crest{position:absolute;left:50%;top:50%;width:clamp(130px,30vw,220px);transform:translate(-50%,-50%);z-index:-1;opacity:.9}
.tb-logo .crest .spin{transform-origin:100px 100px;animation:tb-spin 26s linear infinite}
@keyframes tb-spin{to{transform:rotate(360deg)}}
.tb-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,108px);letter-spacing:.06em;color:#FFFFFF;-webkit-text-stroke:3px #0A0F1C;paint-order:stroke fill;text-shadow:0 4px 0 #3AD8FF,0 9px 0 #0A0F1C,0 0 38px rgba(58,216,255,.6);animation:tb-in .6s cubic-bezier(.2,1.5,.4,1) both}
.tb-logo .a i{font-style:normal;color:#FFC23A;text-shadow:0 4px 0 #FF5A2A,0 9px 0 #0A0F1C,0 0 38px rgba(255,58,200,.6)}
@keyframes tb-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.tb-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(10,14,26,.92);box-shadow:inset 0 0 0 1px rgba(58,216,255,.55);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#CDEBFF}
@media (max-width:440px){.tb-tag{font-size:10.5px;letter-spacing:.1em;padding:5px 12px;white-space:nowrap}}
.tb-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(8,12,24,.5) 0%,rgba(8,12,24,0) 26%,rgba(8,12,24,0) 46%,rgba(6,10,20,.88) 100%)}
/* the mission card */
.tb-card{position:relative;width:min(480px,100%);display:flex;overflow:hidden}
.tb-card .stub{position:relative;flex:0 0 78px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:linear-gradient(160deg,#FFC23A,#3AD8FF);color:#0A0F1C;box-shadow:inset -3px 0 0 rgba(14,20,48,.25)}
.tb-card .stub b{font-family:var(--font-lilita),sans-serif;font-size:28px;line-height:1}
.tb-card .stub small{font-weight:900;font-size:9.5px;letter-spacing:.14em}
.tb-card .body{flex:1;min-width:0;padding:12px 14px 12px}
.tb-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:rgba(58,216,255,.14);color:#9ADFFF;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase;max-width:100%}
.tb-secs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.tb-s{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);font-size:11px;font-weight:800;color:#D8E2F4}
.tb-s.now{background:var(--c);color:#0A0F1C}
.tb-s.done{opacity:.45;text-decoration:line-through}
.tb-s.boss{box-shadow:inset 0 0 0 1px rgba(255,58,120,.6);color:#FFB0A0}
.tb-s.boss.now{color:#fff;background:#FF4A3A}
.tb-bar{height:7px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:10px;overflow:hidden}
.tb-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AD8FF,#FFC23A,#FF5A2A)}
/* HUD */
.tb-hud{position:absolute;inset:0;pointer-events:none}
.tb-hud > *{transition:opacity .35s ease}
.tb-hud.tb-cine > *:not(.tb-keep){opacity:0;pointer-events:none}
.tb-hud button{pointer-events:auto}
.tb-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:5px;width:min(200px,34vw)}
.tb-hearts{display:flex;align-items:center;flex-wrap:wrap;gap:1px;padding:5px 9px;border-radius:14px;width:max-content;max-width:100%}
.tb-hp{display:flex;align-items:center;gap:6px;padding:5px 9px;border-radius:12px;font-weight:900;font-size:12px}
.tb-hp .b{flex:1;height:10px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.tb-hp .b i{display:block;height:100%;background:linear-gradient(90deg,#7AF29A,#FFC23A);transition:width .15s}
.tb-hp.low .b i{background:linear-gradient(90deg,#FF3A5A,#FF8A3A)}
.tb-hp.low{animation:tb-pulse .6s ease-in-out infinite}
.tb-stg{font-weight:900;font-size:11px;letter-spacing:.05em;padding:4px 10px;border-radius:12px;color:#C4D0EA;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:max-content;max-width:100%}
.tb-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(42vw,360px)}
.tb-obj{width:100%;padding:7px 14px 8px;text-align:center}
.tb-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14px;letter-spacing:.03em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-obj .l{font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#E8EEFF}
.tb-obj .bar{height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:5px;overflow:hidden}
.tb-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AD8FF,#FFC23A);transition:width .25s}
.tb-dots{display:flex;gap:4px;justify-content:center;flex-wrap:wrap}
.tb-dots i{width:14px;height:5px;border-radius:2px;background:rgba(255,255,255,.2)}
.tb-dots i.done{background:#FFC23A}
.tb-dots i.now{background:var(--c,#3AD8FF);width:22px}
.tb-dots i.boss{background:rgba(255,58,120,.6)}
.tb-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px;color:#FFB0A0}
.tb-boss .bar{flex:1;height:12px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden}
.tb-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF4A3A,#FFB03A);transition:width .2s}
.tb-boss.rage{color:#FFD23A;animation:tb-pulse .5s ease-in-out infinite}
.tb-core{display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;font-size:10px;font-weight:900;letter-spacing:.08em;color:#FFE08A;width:100%}
.tb-core .m{flex:1;height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.tb-core .m i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#FFD23A,#3AD8FF);transition:width .15s}
.tb-core.hot{color:#FF6A5A;animation:tb-pulse .45s ease-in-out infinite}
.tb-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.tb-kills{font-family:var(--font-lilita),sans-serif;font-size:15px;color:#fff;-webkit-text-stroke:2px #0A0F1C;paint-order:stroke fill;padding-right:4px;display:flex;align-items:center;gap:4px}
.tb-armed{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:160px}
.tb-armed span{position:relative;width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:conic-gradient(var(--c) var(--f),rgba(10,14,26,.92) 0);box-shadow:0 0 12px -2px var(--c)}
.tb-armed span::before{content:"";position:absolute;inset:3px;border-radius:7px;background:rgba(10,14,26,.95)}
.tb-armed span svg{position:relative}
@keyframes tb-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
@media (max-width:620px){
  .tb-tc{top:calc(var(--safe-top) + 74px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .tb-tr{right:calc(var(--safe-right) + 56px);gap:4px}
  .tb-tr .tb-pill{padding:.3rem .6rem .3rem .4rem;font-size:13px}
  .tb-tl .tb-stg{display:none}
}
/* crosshair, hit marks, damage, waypoint */
.tb-cross{position:absolute;left:50%;top:50%;width:0;height:0;--sp:10px;transition:opacity .2s}
.tb-cross i{position:absolute;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.55);border-radius:1px}
.tb-cross .u,.tb-cross .d{width:2px;height:8px;left:-1px}
.tb-cross .l,.tb-cross .r{width:8px;height:2px;top:-1px}
.tb-cross .u{top:calc(-1 * var(--sp) - 8px)}.tb-cross .d{top:var(--sp)}
.tb-cross .l{left:calc(-1 * var(--sp) - 8px)}.tb-cross .r{left:var(--sp)}
.tb-cross .c{width:4px;height:4px;left:-2px;top:-2px;border-radius:50%;background:#FFC23A}
.tb-hitm{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.tb-hitm i{position:absolute;width:12px;height:3px;background:#fff;left:-6px;top:-1.5px;box-shadow:0 0 6px rgba(0,0,0,.6);border-radius:2px}
.tb-hitm i:nth-child(1){transform:rotate(45deg) translateX(-13px)}.tb-hitm i:nth-child(2){transform:rotate(-45deg) translateX(-13px)}.tb-hitm i:nth-child(3){transform:rotate(45deg) translateX(13px)}.tb-hitm i:nth-child(4){transform:rotate(-45deg) translateX(13px)}
.tb-hitm.head i{background:#FFD23A}
.tb-hitm.kill i{background:#FF3A5A;width:16px;left:-8px}
.tb-hitm{animation:tb-hm .28s ease-out forwards}
@keyframes tb-hm{0%{transform:scale(1.4);opacity:1}100%{transform:scale(1);opacity:0}}
.tb-dmg{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.tb-dmg i{position:absolute;left:-60px;top:-150px;width:120px;height:40px;border-radius:50% 50% 0 0/100% 100% 0 0;border-top:6px solid rgba(255,50,70,.9);filter:drop-shadow(0 0 8px rgba(255,40,60,.8));animation:tb-fl .9s ease-out forwards}
.tb-vig{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px 40px rgba(255,20,50,.75);opacity:0;transition:opacity .3s}
.tb-way{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;opacity:0;transition:opacity .25s}
.tb-way .m{position:absolute;left:-13px;top:-34px;width:26px;height:26px;display:grid;place-items:center;border-radius:8px 8px 8px 0;transform:rotate(-45deg);background:#FFC23A;box-shadow:0 0 0 2px #0A0F1C,0 0 16px rgba(255,194,58,.8)}
.tb-way .m svg{transform:rotate(45deg)}
.tb-way b{position:absolute;left:-30px;top:-4px;width:60px;text-align:center;font-weight:900;font-size:11px;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95)}
.tb-streak{position:absolute;left:0;right:0;top:34%;text-align:center;pointer-events:none;font-family:var(--font-lilita),sans-serif;font-size:clamp(26px,6vw,46px);color:#FFD23A;-webkit-text-stroke:3px #0A0F1C;paint-order:stroke fill;text-shadow:0 4px 0 #FF5A2A,0 0 26px rgba(255,210,58,.7);z-index:8}
/* touch controls */
.tb-stick{position:absolute;width:118px;height:118px;margin:-59px 0 0 -59px;border-radius:50%;background:radial-gradient(circle,rgba(58,216,255,.1),rgba(58,216,255,.04) 70%);box-shadow:inset 0 0 0 2px rgba(200,240,255,.4);pointer-events:none}
.tb-stick i{position:absolute;left:34px;top:34px;width:50px;height:50px;border-radius:14px;background:linear-gradient(180deg,#7AE0FF,#2A7AD8);box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 -4px 0 rgba(0,0,0,.3),0 6px 14px -4px rgba(0,0,0,.7)}
.tb-stick.sprint i{background:linear-gradient(180deg,#FFF0A0,#FF8A1A)}
.tb-stickhint{position:absolute;left:calc(var(--safe-left) + 50px);bottom:calc(var(--safe-bottom) + 50px);width:96px;height:96px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(200,240,255,.22);pointer-events:none;display:grid;place-items:center;font-weight:900;font-size:10px;letter-spacing:.1em;color:rgba(220,240,255,.5)}
.tb-rb{position:absolute;display:grid;place-items:center;border-radius:18px;color:#fff;font-weight:900;font-size:9.5px;letter-spacing:.08em;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 28%,color-mix(in srgb,var(--b1,#34507A) 60%,#fff),var(--b1,#34507A) 58%,color-mix(in srgb,var(--b1,#34507A) 55%,#000));box-shadow:inset 0 0 0 2px rgba(220,240,255,.55),inset 0 -5px 0 rgba(0,0,0,.32),0 10px 20px -10px rgba(0,0,0,.9);transition:transform .08s}
.tb-rb .ic{display:grid;place-items:center;margin-bottom:-6px}
.tb-rb small{font-size:9px;letter-spacing:.08em;margin-top:2px}
.tb-rb:active,.tb-rb.on{transform:scale(.92)}
.tb-rb.on{box-shadow:inset 0 0 0 3px #fff,0 0 0 4px var(--b1),0 0 22px 4px color-mix(in srgb,var(--b1) 70%,transparent)}
.tb-rb.fire{border-radius:50%;--b1:#FF4A3A}
.tb-rb.off{filter:grayscale(.85);opacity:.5}
.tb-rb .cnt{position:absolute;right:-5px;top:-5px;min-width:22px;height:20px;padding:0 5px;display:grid;place-items:center;border-radius:10px;background:#F2F6FF;color:#0A0F1C;border:2px solid var(--b1);font-size:10.5px;font-weight:900;letter-spacing:0}
.tb-rb .ring{position:absolute;inset:-4px;border-radius:inherit;background:conic-gradient(#FFC23A calc(var(--p,0) * 100%),transparent 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0);mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0)}
.tb-gun{position:absolute;right:calc(var(--safe-right) + 14px);bottom:calc(var(--safe-bottom) + 14px);display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:16px;pointer-events:none}
.tb-gun .n{font-weight:900;font-size:12px;letter-spacing:.06em;color:#C4D0EA;text-transform:uppercase}
.tb-gun .a{font-family:var(--font-lilita),sans-serif;font-size:28px;line-height:1;color:#fff}
.tb-gun .a small{font-size:14px;opacity:.6;margin-left:2px}
.tb-gun .a.low{color:#FF6A7A}
.tb-gun .rl{height:4px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:3px}
.tb-gun .rl i{display:block;height:100%;background:#3AD8FF}
.tb-gun.touch{right:auto;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 8px);padding:5px 12px;gap:8px}
.tb-gun.touch .a{font-size:20px}
.tb-loot{color:#FFD23A !important}
.tb-tray{position:absolute;right:calc(var(--safe-right) + 96px);bottom:calc(var(--safe-bottom) + 210px);display:grid;grid-template-columns:repeat(4,52px);gap:18px 10px;padding:12px 12px 24px;border-radius:20px;pointer-events:auto;z-index:7}
.tb-tray .tb-rb{position:relative;width:52px;height:52px}
@media (hover:hover) and (pointer:fine){.tb-tray{bottom:calc(var(--safe-bottom) + 90px);right:calc(var(--safe-right) + 14px)}}
.tb-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:calc(var(--safe-left) + 12px);font-size:11.5px;font-weight:800;padding:8px 14px;border-radius:14px;color:#D8E2F4;max-width:min(560px,calc(100vw - 400px));line-height:1.35}
.tb-lock{position:absolute;left:50%;top:58%;transform:translateX(-50%);padding:10px 18px;border-radius:99px;font-weight:900;font-size:14px;color:#FFC23A;pointer-events:none;animation:tb-bob 1.4s ease-in-out infinite}
@keyframes tb-bob{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-4px)}}
/* banners, toasts */
.tb-banner{position:absolute;left:0;right:0;top:20%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.tb-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,8.6vw,64px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:3px #0A0F1C;paint-order:stroke fill;text-shadow:0 5px 0 #0A0F1C,0 0 34px color-mix(in srgb,var(--c,#fff) 55%,transparent)}
.tb-kick{margin-bottom:6px;font-weight:900;font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#CDEBFF;text-shadow:0 2px 4px rgba(0,0,0,.9)}
.tb-sub{margin-top:12px;font-weight:900;font-size:14px;color:#F2F6FF;padding:7px 18px;border-radius:99px;background:rgba(10,14,26,.94);box-shadow:inset 0 0 0 1px rgba(150,230,255,.3),0 8px 18px -10px rgba(0,0,0,.8);max-width:94vw}
.tb-shine{position:absolute;left:50%;top:50%;width:min(96vw,620px);height:4px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,194,58,.95),transparent);animation:tb-sweep .7s ease-out forwards}
@keyframes tb-sweep{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.tb-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 120px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
@media (max-width:620px){.tb-toast{top:calc(var(--safe-top) + 150px);font-size:13px}}
.tb-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 130px 36px var(--fc,rgba(255,40,70,.55));animation:tb-fl .7s ease-out forwards}
.tb-white{position:absolute;inset:0;pointer-events:none;background:#EAF6FF;animation:tb-wh 1.1s ease-out forwards;z-index:4}
@keyframes tb-fl{0%{opacity:.95}100%{opacity:0}}
@keyframes tb-wh{0%{opacity:.95}100%{opacity:0}}
.tb-bars{position:absolute;inset:0;pointer-events:none;z-index:3}
.tb-bars::before,.tb-bars::after{content:"";position:absolute;left:0;right:0;height:8vh;background:#03060E;transition:transform .55s ease}
.tb-bars::before{top:0;transform:translateY(-100%)}
.tb-bars::after{bottom:0;transform:translateY(100%)}
.tb-bars.on::before,.tb-bars.on::after{transform:none}
/* sheets */
.tb-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#1E2A44,#0A0F1C);border-radius:26px 26px 0 0;box-shadow:inset 0 1.5px 0 rgba(150,230,255,.35),0 -20px 40px -20px rgba(0,0,0,.9);z-index:20}
@media (min-width:760px){.tb-sheet{width:min(900px,94vw);margin:0 auto}}
.tb-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px;touch-action:pan-y}
.tb-scroll::-webkit-scrollbar{display:none}
.tb-veil{position:absolute;inset:0;background:rgba(2,6,14,.55);z-index:19}
.tb-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(255,255,255,.06)}
.tb-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#C4D0EA;background:transparent;border:0;cursor:pointer;border-radius:12px}
.tb-tab.on{background:linear-gradient(180deg,#FFC23A,#FF8A1A);color:#2A1404;box-shadow:0 6px 14px -8px rgba(120,255,90,.9)}
.tb-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,.06);margin-top:8px;border-radius:18px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.tb-item.sel{background:rgba(58,216,255,.1);box-shadow:inset 0 0 0 2px #3AD8FF}
.tb-lv{display:flex;gap:3px;margin-top:5px}
.tb-lv i{width:14px;height:6px;border-radius:2px;background:rgba(255,255,255,.14)}
.tb-lv i.on{background:#FFC23A}
.tb-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.tb-stat span{padding:1px 7px;border-radius:99px;background:rgba(58,216,255,.12);color:#9ADFFF}
.tb-slot{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:900;background:#FFC23A;color:#2A1404;margin-left:6px}
.tb-heroes{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tb-hero{position:relative;padding:10px 10px 12px;border-radius:18px;background:radial-gradient(circle at 50% 22%,rgba(58,216,255,.2),rgba(255,255,255,.05) 60%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);text-align:center}
.tb-hero.sel{box-shadow:inset 0 0 0 2px #FFC23A}
.tb-hero svg{display:block;width:96px;height:96px;margin:0 auto}
.tb-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tb-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#101828;border-radius:18px;box-shadow:0 8px 16px -10px rgba(0,0,0,.8)}
.tb-world canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.tb-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(4,8,18,.92),rgba(4,8,18,0));font-weight:800;font-size:13px;color:#fff}
.tb-world.lock{filter:grayscale(.85) brightness(.6)}
.tb-world.now{box-shadow:inset 0 0 0 3px #FFC23A,0 8px 16px -10px rgba(0,0,0,.8)}
.tb-help{display:flex;align-items:flex-start;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.06)}
.tb-set{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.06);margin-top:8px;font-weight:800}
.tb-set input[type=range]{width:min(220px,46vw);accent-color:#FFC23A}
.tb-sw{position:relative;width:52px;height:30px;border-radius:99px;border:0;background:rgba(255,255,255,.16);cursor:pointer;flex:0 0 auto}
.tb-sw::after{content:"";position:absolute;left:4px;top:4px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}
.tb-sw.on{background:#FF8A1A}
.tb-sw.on::after{transform:translateX(22px)}
/* how-to */
.tb-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(2,6,14,.62)}
.tb-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px;touch-action:pan-y}
.tb-tutbody{margin-top:8px;font-size:15px;line-height:1.45;color:#E8EEFF}
.tb-tutbody p{margin-top:10px}
.tb-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;padding:16px 8px;background:rgba(58,216,255,.08);margin-top:6px;border-radius:18px}
.tb-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:10px;background:linear-gradient(180deg,#34486E,#1C2840);color:#fff;font-weight:900;font-size:14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),inset 0 -4px 0 rgba(0,0,0,.4)}
.tb-key.wide{min-width:80px;font-size:12.5px}
.tb-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.tb-dotsrow i{width:9px;height:9px;border-radius:2px;background:rgba(255,255,255,.2)}
.tb-dotsrow i.on{background:#FFC23A}
.tb-rotate{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 210px);transform:translateX(-50%);padding:7px 14px;border-radius:99px;font-weight:900;font-size:12px;color:#CDEBFF;white-space:nowrap;pointer-events:none}
@media (orientation:landscape) and (max-height:520px){
  .tb-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:4vw}
  .tb-home > div:last-child{width:min(480px,56vw);gap:8px}
  .tb-home .tb-secs{display:none}
  .tb-home > div:first-child{flex:1 1 0;min-width:0;max-width:40vw}
  .tb-logo .a{font-size:clamp(28px,min(10vh,4.4vw),64px);letter-spacing:.03em}
  .tb-logo .crest{width:clamp(90px,30vh,170px)}
  .tb-tag{font-size:9.5px;letter-spacing:.1em;padding:4px 10px;margin-top:10px;white-space:nowrap}
  .tb-banner{top:12%}
  .tb-big{font-size:clamp(26px,9vh,52px)}
  .tb-toast{top:calc(var(--safe-top) + 74px)}
  .tb-tc{width:min(38vw,330px)}
  .tb-streak{top:26%}
}
@media (orientation:portrait){.tb-rb.fire{transform-origin:bottom right}}

.tb-roar{position:absolute;inset:-4px;border-radius:inherit;background:conic-gradient(#FFC23A calc(var(--p,0) * 100%),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0);mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0)}
.tb-rb.smash{border-radius:50%;--b1:#FF5A2A}
.tb-rb.ready{animation:tb-ready 1.2s ease-in-out infinite}
@keyframes tb-ready{0%,100%{box-shadow:inset 0 0 0 2px rgba(220,240,255,.55),0 0 0 0 rgba(255,194,58,0)}50%{box-shadow:inset 0 0 0 2px #fff,0 0 18px 4px rgba(255,194,58,.75)}}
.tb-combo{position:absolute;right:calc(var(--safe-right) + 18px);top:46%;font-family:var(--font-lilita),sans-serif;font-size:clamp(22px,4.6vw,34px);color:#FFC23A;-webkit-text-stroke:3px #0A0F1C;paint-order:stroke fill;text-shadow:0 3px 0 #FF5A2A;pointer-events:none;text-align:right;line-height:1}
.tb-combo small{display:block;font-size:12px;letter-spacing:.14em;color:#CDEBFF;-webkit-text-stroke:0;text-shadow:0 1px 3px rgba(0,0,0,.9)}
.tb-ape svg{display:block;width:96px;height:96px;margin:0 auto}
.tb-rage{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 30px rgba(255,60,40,.42);animation:tb-rg 1.1s ease-in-out infinite}
@keyframes tb-rg{0%,100%{opacity:.6}50%{opacity:1}}
`;
