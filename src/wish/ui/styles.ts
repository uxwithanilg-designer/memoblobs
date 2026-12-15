// Wishwater Isles' interface: a 2026 "sunny glass" look — warm milk-glass panels with a soft inner highlight and a
// thin pearl edge, deep-sea ink type, coral-to-sunset candy buttons that press down, aqua accents, an iridescent wish
// bubble floating behind the logo, and phone-first thumb controls (a floating joystick on the left; FIRE, JUMP, BOMB and a
// contextual action button on the right, an AUTO switch). Banners pop in for "Stage … started!" and every phase with
// no pages in between. Safe areas on every edge, no blur over the game, transform / opacity animations only.
export const WISH_CSS = `
.wi-root{position:absolute;inset:0;overflow:hidden;background:#7FD3F2;color:#1F2D4A;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.wi-root *{box-sizing:border-box}
.wi-stage{position:absolute;inset:0}
.wi-canvas,.wi-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.wi-overlay{pointer-events:none;z-index:2}
.wi-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.wi-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.wi-ui > *{pointer-events:auto}
.wi-glass{background:linear-gradient(165deg,rgba(255,253,246,.94),rgba(255,246,228,.88));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.95),inset 0 -3px 0 rgba(255,190,140,.25),0 14px 28px -16px rgba(20,40,80,.55);border-radius:22px}
.wi-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.38rem .85rem .38rem .5rem;font-weight:800;font-size:15px;line-height:1;border-radius:999px}
.wi-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;border-radius:18px;transition:transform .1s ease;color:#10324a;background:linear-gradient(180deg,#F2FFFD 0%,#8DF0E4 52%,#2EC7C0 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.9),inset 0 -5px 0 #1A928C,0 10px 20px -10px rgba(30,170,170,.7)}
.wi-btn:active{transform:translateY(3px) scale(.99)}
.wi-btn:focus-visible{outline:3px solid #FF8A4A;outline-offset:3px}
.wi-cta{color:#fff;text-shadow:0 2px 0 rgba(150,40,10,.6);background:linear-gradient(180deg,#FFC47A 0%,#FF7A4A 50%,#F2463A 100%);box-shadow:inset 0 2px 0 rgba(255,236,200,.9),inset 0 -6px 0 #B02A1E,0 14px 28px -12px rgba(255,100,60,.75);text-transform:uppercase}
.wi-ghost{color:#1F2D4A;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(255,244,226,.85));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,1),inset 0 -4px 0 rgba(255,170,110,.35),0 8px 18px -12px rgba(20,40,80,.5)}
.wi-btn:disabled{opacity:.5;cursor:default}
/* logo: two words over a floating iridescent wish bubble */
.wi-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 12px 18px rgba(10,40,90,.45))}
.wi-logo .bub{position:absolute;left:50%;top:52%;width:clamp(150px,42vw,290px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 7%,rgba(255,255,255,0) 18%),radial-gradient(circle at 50% 50%,rgba(255,255,255,0) 58%,rgba(255,255,255,.55) 70%,rgba(255,255,255,0) 72%),conic-gradient(from 30deg,rgba(255,170,200,.55),rgba(255,236,150,.55),rgba(150,255,220,.55),rgba(140,200,255,.55),rgba(210,170,255,.55),rgba(255,170,200,.55));-webkit-mask:radial-gradient(circle,#000 0 66%,transparent 71%);mask:radial-gradient(circle,#000 0 66%,transparent 71%);opacity:.8;animation:wi-float 5s ease-in-out infinite;z-index:-1}
@keyframes wi-float{0%,100%{transform:translate(-50%,-50%) scale(1) rotate(0)}50%{transform:translate(-50%,-56%) scale(1.04,0.97) rotate(8deg)}}
.wi-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);letter-spacing:.04em;color:#FFFFFF;-webkit-text-stroke:3px #12345A;paint-order:stroke fill;text-shadow:0 4px 0 #2EC7C0,0 8px 0 #12345A,0 0 34px rgba(120,255,240,.6);animation:wi-in .6s cubic-bezier(.2,1.5,.4,1) both}
.wi-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(36px,11.5vw,84px);letter-spacing:.16em;color:#FFE27A;-webkit-text-stroke:3px #12345A;paint-order:stroke fill;text-shadow:0 4px 0 #FF7A4A,0 8px 0 #12345A,0 0 30px rgba(255,180,90,.6);animation:wi-in .6s cubic-bezier(.2,1.5,.4,1) .1s both}
@keyframes wi-in{0%{transform:scale(1.5);opacity:0}100%{transform:scale(1);opacity:1}}
.wi-tag{margin-top:16px;padding:5px 14px;border-radius:999px;background:rgba(255,253,246,.9);text-align:center;font-weight:800;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#1F4A6A;box-shadow:0 6px 14px -8px rgba(10,40,90,.5)}
.wi-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(255,240,210,.35) 0%,rgba(255,240,210,0) 28%,rgba(255,240,210,0) 48%,rgba(14,50,90,.55) 100%)}
.wi-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.wi-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#2EC7C0;color:#fff;font-weight:900;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.wi-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.wi-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:999px;background:rgba(46,199,192,.14);font-size:11px;font-weight:800;color:#1F4A6A}
.wi-z.now{background:#FF7A4A;color:#fff}
.wi-z.done{opacity:.5;text-decoration:line-through}
.wi-z.boss{background:rgba(242,70,58,.18);color:#B02A1E}
.wi-bar{height:8px;border-radius:99px;background:rgba(31,45,74,.12);margin-top:10px;overflow:hidden}
.wi-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#2EC7C0,#FFE27A,#FF7A4A)}
/* HUD */
.wi-hud{position:absolute;inset:0;pointer-events:none}
.wi-hud > *{transition:opacity .35s ease}
.wi-hud.wi-cine > *:not(.wi-keep){opacity:0}
.wi-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(40vw,210px)}
.wi-hp{display:flex;align-items:center;gap:8px;padding:6px 12px 7px 8px;border-radius:18px}
.wi-hp .col{flex:1;min-width:0}
.wi-hp .hb{height:10px;border-radius:99px;background:rgba(31,45,74,.14);overflow:hidden}
.wi-hp .hb i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#FF5A7A,#FF9A6A);transition:width .2s}
.wi-hp .hb i.low{animation:wi-blink .6s steps(2) infinite}
@keyframes wi-blink{50%{opacity:.4}}
.wi-lives{display:flex;gap:2px;margin-top:3px}
.wi-powers{display:flex;gap:5px;flex-wrap:wrap}
.wi-power{position:relative;width:34px;height:34px;display:grid;place-items:center;border-radius:50%;background:rgba(255,253,246,.94);box-shadow:0 6px 12px -8px rgba(10,40,90,.6)}
.wi-power svg.pring{position:absolute;inset:0;transform:rotate(-90deg)}
.wi-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(52vw,420px)}
.wi-obj{width:100%;padding:7px 14px 9px;text-align:center}
.wi-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;color:#FF6A3A;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wi-obj .l{font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wi-obj .bar{height:7px;border-radius:99px;background:rgba(31,45,74,.12);margin-top:5px;overflow:hidden}
.wi-obj .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#2EC7C0,#8DF0E4,#FFE27A);transition:width .25s}
.wi-boss{width:100%;display:flex;align-items:center;gap:6px;padding:6px 12px;font-size:11px;font-weight:900;letter-spacing:.06em;border-radius:14px;color:#B02A1E}
.wi-boss .bar{flex:1;height:10px;border-radius:99px;background:rgba(31,45,74,.14);overflow:hidden}
.wi-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#F2463A,#FF9A3A);transition:width .2s}
.wi-boss.tree{color:#1A7A4A}
.wi-boss.tree .bar i{background:linear-gradient(90deg,#3AC86A,#B6F27A)}
.wi-orders{display:flex;gap:5px;flex-wrap:wrap;justify-content:center}
.wi-order{display:flex;align-items:center;gap:3px;padding:4px 8px;border-radius:14px;font-size:11px;font-weight:900}
.wi-order i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-style:normal}
.wi-carry{display:flex;align-items:center;gap:4px;padding:3px 10px 3px 4px;border-radius:99px;font-size:11px;font-weight:900}
.wi-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.wi-combo{font-family:var(--font-lilita),sans-serif;font-size:20px;color:#FF7A4A;-webkit-text-stroke:2px #fff;paint-order:stroke fill;text-shadow:0 3px 0 rgba(10,40,90,.35)}
.wi-fish{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 210px);width:min(70vw,300px);padding:8px 12px 10px;text-align:center}
.wi-fish .row{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;margin-top:4px}
.wi-fish .row span{width:58px;text-align:left}
.wi-fish .bar{position:relative;flex:1;height:12px;border-radius:99px;background:rgba(31,45,74,.14);overflow:hidden}
.wi-fish .bar i{display:block;height:100%;border-radius:99px;transition:width .1s}
.wi-fish .bar.ten{background:linear-gradient(90deg,rgba(46,199,192,.25) 0 66%,rgba(255,170,60,.3) 66% 86%,rgba(242,70,58,.35) 86%)}
.wi-fish .t{font-family:var(--font-lilita),sans-serif;font-size:18px;color:#1F4A6A}
@media (max-width:560px){
  .wi-tc{top:calc(var(--safe-top) + 64px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .wi-tl{width:min(46vw,200px)}
  .wi-tl .wi-powers{position:absolute;top:100%;margin-top:92px}
  .wi-tr{flex-direction:row;align-items:center;right:calc(var(--safe-right) + 56px);gap:4px}
  .wi-tr .wi-pill{padding:.32rem .6rem .32rem .4rem;font-size:13px}
  .wi-combo{position:absolute;right:0;top:118px}
}
/* thumb controls */
.wi-joy{position:absolute;left:0;bottom:0;width:52%;height:62%;pointer-events:auto;touch-action:none}
.wi-joy .base{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:2.5px solid rgba(255,255,255,.85);background:radial-gradient(circle,rgba(255,255,255,.32),rgba(255,255,255,.06));box-shadow:0 8px 24px -8px rgba(10,40,90,.45)}
.wi-joy .knob{position:absolute;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;background:radial-gradient(circle at 40% 32%,#FFFFFF,#8DF0E4 58%,#2EC7C0);box-shadow:0 6px 14px rgba(10,40,90,.45),inset 0 -3px 0 rgba(0,0,0,.15)}
.wi-joy .ghost{position:absolute;left:calc(var(--safe-left) + 72px);bottom:calc(var(--safe-bottom) + 72px);width:104px;height:104px;margin:-52px 0 0 -52px;border-radius:50%;border:2.5px dashed rgba(255,255,255,.9);display:grid;place-items:center;color:#fff;filter:drop-shadow(0 2px 3px rgba(10,40,90,.5));animation:wi-pulse 1.8s ease-in-out infinite}
@keyframes wi-pulse{0%,100%{opacity:.55}50%{opacity:1}}
.wi-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 18px);width:236px;height:214px;pointer-events:none}
.wi-act{position:absolute;display:grid;place-items:center;border:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;background:radial-gradient(circle at 50% 28%,color-mix(in srgb,var(--b1) 45%,#fff) 0%,var(--b1) 48%,color-mix(in srgb,var(--b1) 62%,#000) 100%);box-shadow:inset 0 0 0 3px rgba(255,255,255,.75),inset 0 -6px 0 rgba(0,0,0,.2),0 10px 20px -8px color-mix(in srgb,var(--b1) 60%,#000);transition:transform .07s;filter:drop-shadow(0 2px 2px rgba(10,40,90,.25))}
.wi-act:active,.wi-act.on{transform:scale(.92)}
.wi-act small{position:absolute;bottom:-17px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;color:#fff;text-shadow:0 1px 3px rgba(10,30,60,.9)}
.wi-act .cnt{position:absolute;right:-5px;top:-5px;min-width:24px;height:22px;padding:0 6px;display:grid;place-items:center;border-radius:11px;background:#fff;color:#1F2D4A;border:2px solid var(--b1);font-size:11px;font-weight:900}
.wi-act.off{filter:grayscale(.85);opacity:.55}
.wi-fire{right:0;bottom:0;width:96px;height:96px}
.wi-jump{right:108px;bottom:0;width:72px;height:72px}
.wi-bomb{right:14px;bottom:116px;width:62px;height:62px}
.wi-do{right:96px;bottom:92px;width:82px;height:82px;animation:wi-nudge 1.1s ease-in-out infinite}
.wi-do small{font-size:11px}
@keyframes wi-nudge{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
.wi-auto{position:absolute;right:86px;bottom:186px;padding:4px 9px;border-radius:99px;font-size:9.5px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#fff;background:#2EC7C0;box-shadow:0 4px 10px -4px rgba(10,40,90,.6)}
.wi-auto.off{background:rgba(31,45,74,.7);color:#E8F4FF}
@media (hover:hover) and (pointer:fine){.wi-pad{transform:scale(.84);transform-origin:bottom right}}
.wi-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 16px;white-space:nowrap;border-radius:99px}
/* banners, toasts */
.wi-banner{position:absolute;left:0;right:0;top:21%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.wi-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,66px);line-height:1.02;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:3px #12345A;paint-order:stroke fill;text-shadow:0 4px 0 color-mix(in srgb,var(--c,#fff) 55%,#000),0 7px 0 #12345A,0 0 30px color-mix(in srgb,var(--c,#fff) 55%,transparent)}
.wi-sub{margin-top:12px;font-weight:900;font-size:14px;color:#1F2D4A;padding:7px 18px;border-radius:99px;background:rgba(255,253,246,.96);box-shadow:0 8px 18px -10px rgba(10,40,90,.6)}
.wi-shine{position:absolute;left:50%;top:50%;width:min(96vw,620px);height:4px;transform:translate(-50%,-50%);background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);animation:wi-sweep .9s ease-out both;z-index:-1}
@keyframes wi-sweep{0%{transform:translate(-50%,-50%) scaleX(0);opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
.wi-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 132px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none;border-radius:99px}
.wi-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(255,60,80,.5);animation:wi-fl .5s ease-out forwards}
@keyframes wi-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.wi-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#FFFBF2,#FFF0DC);box-shadow:inset 0 2px 0 #fff,0 -20px 40px rgba(10,40,90,.35);z-index:20;border-radius:26px 26px 0 0}
@media (min-width:760px){.wi-sheet{width:min(860px,94vw);margin:0 auto}}
.wi-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.wi-scroll::-webkit-scrollbar{display:none}
.wi-veil{position:absolute;inset:0;background:rgba(14,40,80,.45);z-index:19}
.wi-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap;padding:4px;border-radius:16px;background:rgba(46,199,192,.12)}
.wi-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#1F4A6A;background:transparent;border:0;cursor:pointer;border-radius:12px}
.wi-tab.on{background:#FF7A4A;color:#fff;box-shadow:0 6px 14px -8px rgba(255,100,60,.8)}
.wi-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,.75);margin-top:8px;border-radius:18px;box-shadow:inset 0 0 0 1px rgba(255,200,150,.35)}
.wi-item.sel{background:rgba(46,199,192,.14);box-shadow:inset 0 0 0 2px #2EC7C0}
.wi-dots{display:flex;gap:3px;margin-top:5px}
.wi-dots i{width:14px;height:6px;border-radius:3px;background:rgba(31,45,74,.15)}
.wi-dots i.on{background:#2EC7C0}
.wi-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;flex-wrap:wrap}
.wi-stat span{padding:1px 7px;border-radius:99px;background:rgba(46,199,192,.15);color:#1F4A6A}
.wi-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(255,122,74,.1);border-radius:18px;font-weight:800}
.wi-sub2{margin:14px 2px 2px;font-size:11px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#FF6A3A}
.wi-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.wi-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#7FD3F2;border-radius:18px;box-shadow:0 8px 16px -10px rgba(10,40,90,.5)}
.wi-world canvas{position:absolute;inset:0;width:100%;height:100%}
.wi-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(10,30,60,.86),rgba(10,30,60,0));font-weight:800;font-size:13px;color:#fff}
.wi-world.lock{filter:grayscale(.8) brightness(.7)}
.wi-world.now{box-shadow:inset 0 0 0 3px #FF7A4A,0 8px 16px -10px rgba(10,40,90,.5)}
.wi-help{display:flex;align-items:flex-start;gap:12px;padding:12px;border-radius:16px;background:rgba(255,255,255,.75)}
/* tutorial */
.wi-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(14,40,80,.55)}
.wi-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.wi-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.wi-tutbody p{margin-top:10px}
.wi-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(46,199,192,.1);margin-top:6px;border-radius:18px}
.wi-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;border-radius:12px;background:linear-gradient(180deg,#FFFFFF,#E8FBF8);color:#1F2D4A;font-weight:900;font-size:14px;box-shadow:inset 0 -5px 0 #8DF0E4,0 4px 10px -6px rgba(10,40,90,.5)}
.wi-key.wide{min-width:80px;font-size:12.5px}
.wi-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.wi-dpad .dot{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--b1) 45%,#fff),var(--b1));box-shadow:inset 0 0 0 3px rgba(255,255,255,.75)}
.wi-dpad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.wi-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.wi-dotsrow i{width:9px;height:9px;border-radius:50%;background:rgba(31,45,74,.18)}
.wi-dotsrow i.on{background:#FF7A4A}
@media (orientation:landscape) and (max-height:500px){
  .wi-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .wi-home > div:last-child{width:min(460px,56vw);gap:8px}
  .wi-home .wi-zs{display:none}
  .wi-logo .a{font-size:clamp(34px,11.5vh,70px)}
  .wi-logo .b{font-size:clamp(28px,9.5vh,58px)}
  .wi-pad{transform:scale(.78);transform-origin:bottom right}
  .wi-banner{top:14%}
  .wi-toast{top:calc(var(--safe-top) + 74px)}
  .wi-fish{bottom:calc(var(--safe-bottom) + 14px)}
  .wi-tc{width:min(44vw,380px)}
}
`;
