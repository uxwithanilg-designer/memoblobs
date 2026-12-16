// Valet Vendetta's interface: a 2026 "neon valet noir" look — deep midnight ink panels with a fine chrome rim and a warm
// glow along the bottom edge, valet-ticket cards with a punched stub, a gold key crest behind the logo, hot coral candy
// buttons that press down, cyan and gold accents. Phone first: steering arrows bottom-left, GAS and BRAKE pedals
// bottom-right with NITRO, DRIFT and BOMB above them, a joystick on foot, POWER and CAM on the left. No blur over the
// game, safe areas on every edge, transform / opacity animations only.
export const VALET_CSS = `
.vv-root{position:absolute;inset:0;overflow:hidden;background:#0E0A22;color:#F4F0FF;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.vv-root *{box-sizing:border-box}
.vv-stage{position:absolute;inset:0}
.vv-canvas,.vv-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.vv-canvas{touch-action:none}
.vv-overlay{pointer-events:none;z-index:2}
.vv-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.vv-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.vv-ui > *{pointer-events:auto}
.vv-glass{background:linear-gradient(168deg,rgba(34,26,72,.95),rgba(18,13,42,.93));box-shadow:inset 0 0 0 1px rgba(255,255,255,.13),inset 0 1.5px 0 rgba(255,255,255,.18),inset 0 -3px 0 rgba(255,90,95,.28),0 16px 30px -18px rgba(0,0,0,.85);border-radius:20px}
.vv-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.38rem .85rem .38rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.vv-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:18px;transition:transform .1s ease;color:#F4F0FF}
.vv-btn:active{transform:translateY(3px) scale(.99)}
.vv-btn:focus-visible{outline:3px solid #3AE8D8;outline-offset:3px}
.vv-cta{color:#fff;text-shadow:0 2px 0 rgba(120,10,40,.6);background:linear-gradient(180deg,#FFD36A 0%,#FF7A3A 46%,#FF3A6A 100%);box-shadow:inset 0 2px 0 rgba(255,236,200,.9),inset 0 -6px 0 #B0183E,0 14px 30px -12px rgba(255,60,90,.8);text-transform:uppercase}
.vv-ghost{background:linear-gradient(180deg,rgba(52,42,100,.95),rgba(28,22,62,.95));box-shadow:inset 0 0 0 1px rgba(255,255,255,.2),inset 0 1.5px 0 rgba(255,255,255,.22),inset 0 -4px 0 rgba(0,0,0,.35),0 10px 20px -14px rgba(0,0,0,.9)}
.vv-btn:disabled{opacity:.45;cursor:default}
/* logo: a gold valet key crest behind two words */
.vv-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 18px rgba(0,0,0,.6))}
.vv-logo .crest{position:absolute;left:50%;top:50%;width:clamp(170px,46vw,320px);transform:translate(-50%,-52%);z-index:-1;animation:vv-float 6s ease-in-out infinite}
@keyframes vv-float{0%,100%{transform:translate(-50%,-52%) rotate(-5deg)}50%{transform:translate(-50%,-57%) rotate(5deg)}}
.vv-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);letter-spacing:.12em;color:#FFFFFF;-webkit-text-stroke:3px #1A0F3A;paint-order:stroke fill;text-shadow:0 4px 0 #FF3A6A,0 8px 0 #1A0F3A,0 0 36px rgba(255,80,120,.65);animation:vv-in .6s cubic-bezier(.2,1.5,.4,1) both}
.vv-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(34px,10.5vw,80px);letter-spacing:.08em;color:#FFC93A;-webkit-text-stroke:3px #1A0F3A;paint-order:stroke fill;text-shadow:0 4px 0 #E8763A,0 8px 0 #1A0F3A,0 0 30px rgba(255,200,80,.6);animation:vv-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
@keyframes vv-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.vv-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(18,13,42,.9);box-shadow:inset 0 0 0 1px rgba(255,201,58,.5);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#FFE08A}
@media (max-width:440px){.vv-tag{font-size:10.5px;letter-spacing:.1em;padding:5px 12px;white-space:nowrap}}
.vv-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(14,10,34,.55) 0%,rgba(14,10,34,0) 28%,rgba(14,10,34,0) 44%,rgba(10,6,26,.82) 100%)}
/* the stage card: a valet ticket with a punched stub */
.vv-ticket{position:relative;width:min(470px,100%);display:flex;overflow:hidden}
.vv-ticket .stub{position:relative;flex:0 0 74px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:linear-gradient(180deg,#FFC93A,#FF8A3A);color:#2A1030;border-right:2px dashed rgba(42,16,48,.45)}
.vv-ticket .stub b{font-family:var(--font-lilita),sans-serif;font-size:28px;line-height:1}
.vv-ticket .stub small{font-weight:900;font-size:9.5px;letter-spacing:.14em}
.vv-ticket .stub::before,.vv-ticket .stub::after{content:"";position:absolute;right:-9px;width:16px;height:16px;border-radius:50%;background:#0E0A22}
.vv-ticket .stub::before{top:-8px}.vv-ticket .stub::after{bottom:-8px}
.vv-ticket .body{flex:1;min-width:0;padding:12px 14px 12px}
.vv-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:rgba(58,232,216,.16);color:#7AF2E6;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.vv-jobs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.vv-j{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.08);font-size:11px;font-weight:800;color:#D8D0F0}
.vv-j.now{background:var(--c);color:#14102A}
.vv-j.done{opacity:.45;text-decoration:line-through}
.vv-j.boss{box-shadow:inset 0 0 0 1px rgba(255,58,90,.6);color:#FF8A9A}
.vv-j.boss.now{color:#fff;background:#FF3A5A}
.vv-bar{height:7px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:10px;overflow:hidden}
.vv-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AE8D8,#FFC93A,#FF3A6A)}
/* HUD */
.vv-hud{position:absolute;inset:0;pointer-events:none}
.vv-hud > *{transition:opacity .35s ease}
.vv-hud.vv-cine > *:not(.vv-keep){opacity:0;pointer-events:none}
.vv-hud button{pointer-events:auto}
.vv-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:5px;width:172px}
.vv-hearts{display:flex;align-items:center;flex-wrap:wrap;gap:1px;padding:5px 9px;border-radius:15px;width:max-content;max-width:100%}
.vv-stg{font-weight:900;font-size:11px;letter-spacing:.05em;padding:4px 10px;border-radius:12px;color:#BFB4E8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:max-content;max-width:100%}
.vv-dash{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 72px);width:172px;padding:7px 10px 8px;border-radius:15px}
.vv-dash .row{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
.vv-dash .car{font-weight:900;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#E8E0FF}
.vv-dash .kmh{font-family:var(--font-lilita),sans-serif;font-size:19px;line-height:1;color:#fff}
.vv-dash .kmh small{font-family:var(--font-fredoka),sans-serif;font-size:9px;font-weight:900;opacity:.6;margin-left:2px}
.vv-meter{display:flex;align-items:center;gap:5px;margin-top:5px;font-size:9px;font-weight:900;letter-spacing:.06em;color:#BFB4E8}
.vv-meter .m{flex:1;height:7px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.vv-meter .m i{display:block;height:100%;border-radius:99px;transition:width .15s}
.vv-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(46vw,380px)}
.vv-obj{width:100%;padding:7px 14px 8px;text-align:center}
.vv-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vv-obj .l{font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#E8E0FF}
.vv-obj .bar{height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:5px;overflow:hidden}
.vv-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#3AE8D8,#FFC93A);transition:width .25s}
.vv-chips{display:flex;gap:5px;justify-content:center;margin-top:5px;flex-wrap:wrap}
.vv-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:900;background:rgba(255,255,255,.1)}
.vv-chip.hot{background:#FF3A5A;color:#fff;animation:vv-pulse .5s ease-in-out infinite}
.vv-alert{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:10px;font-weight:900;letter-spacing:.08em}
.vv-alert .m{flex:1;height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.vv-alert .m i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#B07AFF,#FF3A5A);transition:width .12s}
.vv-alert.hot{color:#FF6A7A}
.vv-dots{display:flex;gap:5px;justify-content:center;margin-top:5px}
.vv-dots i{width:16px;height:5px;border-radius:3px;background:rgba(255,255,255,.16)}
.vv-dots i.done{background:#3AE8D8}
.vv-dots i.now{background:var(--c,#FFC93A);width:24px}
.vv-dots i.boss{background:rgba(255,58,90,.5)}
.vv-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px;color:#FF8A9A}
.vv-boss .bar{flex:1;height:11px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden}
.vv-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF3A5A,#FFB03A);transition:width .2s}
.vv-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.vv-score{font-family:var(--font-lilita),sans-serif;font-size:18px;color:#fff;-webkit-text-stroke:2px #1A0F3A;paint-order:stroke fill;text-shadow:0 3px 0 rgba(0,0,0,.4);padding-right:4px}
.vv-armed{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:150px}
.vv-armed span{position:relative;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:rgba(18,13,42,.92);box-shadow:inset 0 0 0 2px var(--c),0 0 12px -2px var(--c)}
.vv-armed span b{position:absolute;bottom:-6px;right:-4px;font-size:9px;font-weight:900;background:#fff;color:#14102A;border-radius:6px;padding:0 3px;line-height:12px}
@keyframes vv-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
@media (max-width:620px){
  .vv-tc{top:calc(var(--safe-top) + 60px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto;padding-right:0}
  .vv-tr{right:calc(var(--safe-right) + 56px);gap:4px}
  .vv-tr .vv-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .vv-score{font-size:15px}
  .vv-tl{width:auto;flex-direction:row;align-items:flex-start}
  .vv-tl .vv-stg{display:none}
  .vv-dash{top:calc(var(--safe-top) + 146px);width:134px}
}
/* the park meter */
.vv-park{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 210px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:900;font-size:13px;letter-spacing:.12em;color:#7AF2E6;text-shadow:0 2px 6px rgba(0,0,0,.9)}
.vv-park svg{filter:drop-shadow(0 0 10px rgba(58,232,216,.7))}
@media (hover:hover) and (pointer:fine){.vv-park{bottom:calc(var(--safe-bottom) + 120px)}}
.vv-hint{position:absolute;left:50%;bottom:calc(var(--safe-bottom) + 220px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:8px 16px;border-radius:99px;font-weight:900;font-size:13.5px;white-space:nowrap;animation:vv-bob 1.4s ease-in-out infinite}
@media (hover:hover) and (pointer:fine){.vv-hint{bottom:calc(var(--safe-bottom) + 70px)}}
@keyframes vv-bob{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-4px)}}
/* touch controls */
.vv-pads{position:absolute;inset:auto 0 0 0;height:0;pointer-events:none}
.vv-left{position:absolute;left:calc(var(--safe-left) + 12px);bottom:calc(var(--safe-bottom) + 14px);display:flex;flex-direction:column;align-items:flex-start;gap:12px;pointer-events:none}
.vv-right{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);display:flex;flex-direction:column;align-items:flex-end;gap:12px;pointer-events:none}
.vv-row{display:flex;gap:10px;align-items:flex-end}
.vv-steer{display:grid;place-items:center;width:80px;height:80px;border:0;border-radius:24px;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;background:linear-gradient(180deg,rgba(60,48,120,.88),rgba(28,22,64,.9));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.22),inset 0 2px 0 rgba(255,255,255,.25),inset 0 -6px 0 rgba(0,0,0,.4),0 10px 20px -10px rgba(0,0,0,.9);transition:transform .08s}
.vv-steer.on,.vv-pedal.on{transform:scale(.93)}
.vv-steer.on{background:linear-gradient(180deg,#5AF2E2,#1AA8B8);box-shadow:inset 0 0 0 1.5px #fff,inset 0 -5px 0 #0A6878,0 0 24px -2px rgba(58,232,216,.8)}
.vv-pedal{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;width:70px;height:96px;padding-bottom:10px;border:0;border-radius:20px 20px 26px 26px;cursor:pointer;pointer-events:auto;touch-action:none;color:#fff;font-weight:900;font-size:11px;letter-spacing:.1em;transition:transform .08s;background-image:repeating-linear-gradient(180deg,rgba(255,255,255,.14) 0 3px,transparent 3px 11px),linear-gradient(180deg,var(--p1),var(--p2));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3),inset 0 2px 0 rgba(255,255,255,.35),inset 0 -7px 0 var(--p3),0 12px 22px -10px rgba(0,0,0,.9)}
.vv-pedal.gas{--p1:#7AF29A;--p2:#1AB85A;--p3:#0A7A3A;height:112px}
.vv-pedal.brake{--p1:#FF8A9A;--p2:#E8344A;--p3:#9A1A2A}
.vv-act{position:relative;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;width:62px;height:62px;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 70%,#fff),var(--b1) 55%,color-mix(in srgb,var(--b1) 60%,#000));box-shadow:inset 0 0 0 2px rgba(255,255,255,.55),inset 0 -5px 0 rgba(0,0,0,.3),0 10px 22px -10px rgba(0,0,0,.9);transition:transform .08s}
.vv-act:active,.vv-act.press{transform:scale(.92)}
.vv-act.on{box-shadow:inset 0 0 0 3px #fff,0 0 0 4px var(--b1),0 0 22px 4px color-mix(in srgb,var(--b1) 70%,transparent)}
.vv-act small{position:absolute;bottom:-15px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.95)}
.vv-act .cnt{position:absolute;right:-5px;top:-5px;min-width:23px;height:21px;padding:0 6px;display:grid;place-items:center;border-radius:11px;background:#fff;color:#14102A;border:2px solid var(--b1);font-size:11px;font-weight:900}
.vv-act.off{filter:grayscale(.85);opacity:.5}
.vv-act.sm{width:48px;height:48px}
.vv-act .fill{position:absolute;inset:3px;border-radius:50%;background:conic-gradient(rgba(255,255,255,.0) var(--f),rgba(0,0,0,.45) 0);pointer-events:none}
.vv-tray{display:grid;grid-template-columns:repeat(4,48px);gap:14px 8px;padding:10px 10px 20px;border-radius:20px;pointer-events:auto}
.vv-tray .vv-act{width:48px;height:48px}
.vv-tray .vv-act small{font-size:8.5px;bottom:-14px;letter-spacing:.04em}
.vv-stick{position:absolute;inset:auto auto 0 0;width:55%;height:62%;pointer-events:auto;touch-action:none}
.vv-knob{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;background:radial-gradient(circle,rgba(58,232,216,.12),rgba(58,232,216,.04));box-shadow:inset 0 0 0 2px rgba(255,255,255,.35);pointer-events:none}
.vv-knob i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle at 50% 35%,#9AF8EE,#1AB8C8);box-shadow:inset 0 0 0 2px #fff,0 6px 14px -4px rgba(0,0,0,.8)}
.vv-stickhint{position:absolute;left:calc(var(--safe-left) + 34px);bottom:calc(var(--safe-bottom) + 40px);width:120px;height:120px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25);display:grid;place-items:center;pointer-events:none;opacity:.8}
.vv-stickhint i{width:52px;height:52px;border-radius:50%;background:rgba(58,232,216,.45);box-shadow:inset 0 0 0 2px rgba(255,255,255,.7)}
@media (hover:hover) and (pointer:fine){.vv-right,.vv-left{transform:scale(.9)}.vv-right{transform-origin:bottom right}.vv-left{transform-origin:bottom left}}
.vv-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px;color:#D8D0F0}
/* banners, toasts */
.vv-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.vv-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:3px #120A2A;paint-order:stroke fill;text-shadow:0 5px 0 #120A2A,0 0 34px color-mix(in srgb,var(--c,#fff) 55%,transparent)}
.vv-sub{margin-top:12px;font-weight:900;font-size:14px;color:#F4F0FF;padding:7px 18px;border-radius:99px;background:rgba(18,13,42,.94);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),0 8px 18px -10px rgba(0,0,0,.8);max-width:94vw}
.vv-stars{display:flex;gap:6px;margin-top:6px}
.vv-stars svg{filter:drop-shadow(0 4px 0 #120A2A)}
.vv-shine{position:absolute;left:50%;top:50%;width:min(96vw,620px);height:4px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);animation:vv-sweep .7s ease-out forwards}
@keyframes vv-sweep{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.vv-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 132px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
@media (max-width:620px){.vv-toast{top:calc(var(--safe-top) + 200px)}}
.vv-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 130px 36px rgba(255,40,70,.55);animation:vv-fl .7s ease-out forwards}
.vv-flash.blue{box-shadow:inset 0 0 130px 36px rgba(176,122,255,.55)}
@keyframes vv-fl{0%{opacity:.95}100%{opacity:0}}
.vv-bars{position:absolute;inset:0;pointer-events:none;z-index:3}
.vv-bars::before,.vv-bars::after{content:"";position:absolute;left:0;right:0;height:7.5vh;background:#07040F;transition:transform .55s ease}
.vv-bars::before{top:0;transform:translateY(-100%)}
.vv-bars::after{bottom:0;transform:translateY(100%)}
.vv-bars.on::before,.vv-bars.on::after{transform:none}
/* sheets */
.vv-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#221A4A,#140F30);border-radius:26px 26px 0 0;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.2),0 -20px 40px -20px rgba(0,0,0,.9);z-index:20}
@media (min-width:760px){.vv-sheet{width:min(880px,94vw);margin:0 auto}}
.vv-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.vv-scroll::-webkit-scrollbar{display:none}
.vv-veil{position:absolute;inset:0;background:rgba(6,3,16,.55);z-index:19}
.vv-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(255,255,255,.06)}
.vv-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#BFB4E8;background:transparent;border:0;cursor:pointer;border-radius:12px}
.vv-tab.on{background:linear-gradient(180deg,#FF7A3A,#FF3A6A);color:#fff;box-shadow:0 6px 14px -8px rgba(255,60,90,.9)}
.vv-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,.06);margin-top:8px;border-radius:18px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.vv-item.sel{background:rgba(58,232,216,.1);box-shadow:inset 0 0 0 2px #3AE8D8}
.vv-item.lock{opacity:.55}
.vv-lv{display:flex;gap:3px;margin-top:5px}
.vv-lv i{width:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.14)}
.vv-lv i.on{background:#3AE8D8}
.vv-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.vv-stat span{padding:1px 7px;border-radius:99px;background:rgba(58,232,216,.12);color:#9AF2E8}
.vv-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.vv-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#1A1440;border-radius:18px;box-shadow:0 8px 16px -10px rgba(0,0,0,.8)}
.vv-world canvas{position:absolute;inset:0;width:100%;height:100%}
.vv-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(8,5,20,.92),rgba(8,5,20,0));font-weight:800;font-size:13px;color:#fff}
.vv-world.lock{filter:grayscale(.85) brightness(.6)}
.vv-world.now{box-shadow:inset 0 0 0 3px #FFC93A,0 8px 16px -10px rgba(0,0,0,.8)}
.vv-cars{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}
.vv-car{padding:10px 12px;border-radius:18px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
.vv-car.lock{opacity:.5}
.vv-car svg{display:block;width:100%;height:auto}
.vv-help{display:flex;align-items:flex-start;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.06)}
/* how-to */
.vv-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(6,3,16,.6)}
.vv-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.vv-tutbody{margin-top:8px;font-size:15px;line-height:1.45;color:#E8E0FF}
.vv-tutbody p{margin-top:10px}
.vv-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(58,232,216,.08);margin-top:6px;border-radius:18px}
.vv-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:12px;background:linear-gradient(180deg,#3A2E7A,#22195A);color:#fff;font-weight:900;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25),inset 0 -4px 0 rgba(0,0,0,.4)}
.vv-key.wide{min-width:80px;font-size:12.5px}
.vv-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.vv-dotsrow i{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.2)}
.vv-dotsrow i.on{background:#FF7A3A}
@media (orientation:landscape) and (max-height:520px){
  .vv-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:4vw}
  .vv-home > div:last-child{width:min(470px,56vw);gap:8px}
  .vv-home .vv-jobs{display:none}
  .vv-logo .a{font-size:clamp(34px,12vh,72px)}
  .vv-logo .b{font-size:clamp(26px,9vh,56px)}
  .vv-left,.vv-right{transform:scale(.8)}
  .vv-left{transform-origin:bottom left}.vv-right{transform-origin:bottom right}
  .vv-banner{top:14%}
  .vv-toast{top:calc(var(--safe-top) + 78px)}
  .vv-tc{width:min(40vw,340px)}
  .vv-park{bottom:calc(var(--safe-bottom) + 30px)}
  .vv-hint{bottom:calc(var(--safe-bottom) + 24px)}
  .vv-dash{top:calc(var(--safe-top) + 72px);width:150px}
  .vv-tl{flex-direction:column}
  .vv-tl .vv-stg{display:block}
}
`;
