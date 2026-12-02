// Stickman Cube Hunter's interface: a 2026 "voxel glass" look — deep indigo glass panels with stepped pixel corners and
// a warm gold edge, chunky toy-block buttons (a lit top, a dark block edge underneath that presses down), a blocky
// extruded logo, and the thumb controls: a floating joystick on the left (push up to jump, hold up to fly the
// jetpack) and FIRE, JUMP, BOMB and swap-gun buttons on the right. Banners pop in for "Stage … started!" and every
// zone with no pages in between. Phone first (portrait and landscape), safe areas on every edge, no blur over the
// game, transform / opacity animations only.
const PX = "polygon(0 8px,4px 8px,4px 4px,8px 4px,8px 0,calc(100% - 8px) 0,calc(100% - 8px) 4px,calc(100% - 4px) 4px,calc(100% - 4px) 8px,100% 8px,100% calc(100% - 8px),calc(100% - 4px) calc(100% - 8px),calc(100% - 4px) calc(100% - 4px),calc(100% - 8px) calc(100% - 4px),calc(100% - 8px) 100%,8px 100%,8px calc(100% - 4px),4px calc(100% - 4px),4px calc(100% - 8px),0 calc(100% - 8px))";
const PXS = "polygon(0 4px,4px 4px,4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px))";
export const HUNT_CSS = `
.sh-root{position:absolute;inset:0;overflow:hidden;background:#0B0E1E;color:#FFF6E8;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sh-root *{box-sizing:border-box}
.sh-stage{position:absolute;inset:0}
.sh-canvas,.sh-overlay{position:absolute;inset:0;display:block;width:100%;height:100%}
.sh-overlay{pointer-events:none;z-index:2}
.sh-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.03em}
.sh-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.sh-ui > *{pointer-events:auto}
.sh-glass{background:linear-gradient(180deg,rgba(30,28,62,.92),rgba(14,14,34,.94));box-shadow:inset 0 2px 0 rgba(255,214,120,.32),inset 0 -3px 0 rgba(0,0,0,.35),0 12px 26px -14px rgba(0,0,0,.9);clip-path:${PX}}
.sh-pill{display:inline-flex;align-items:center;gap:.4rem;padding:.36rem .85rem .36rem .55rem;font-weight:800;font-size:15px;line-height:1}
.sh-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;font-weight:800;cursor:pointer;color:#2A1606;background:linear-gradient(180deg,#FFF3D6 0%,#FFE2A0 50%,#F2C060 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.7),inset 0 -6px 0 #C8862A;clip-path:${PX};transition:transform .1s ease}
.sh-btn:active{transform:translateY(3px)}
.sh-btn:focus-visible{outline:3px solid #FFC83A;outline-offset:3px}
.sh-cta{color:#FFFFFF;text-shadow:0 2px 0 #7A1010;background:linear-gradient(180deg,#FF7A5A 0%,#FF3A3A 48%,#D81E2A 100%);box-shadow:inset 0 3px 0 rgba(255,220,200,.75),inset 0 -7px 0 #8A0E18;text-transform:uppercase}
.sh-ghost{color:#FFF6E8;background:linear-gradient(180deg,rgba(255,200,58,.16),rgba(255,200,58,.06));box-shadow:inset 0 2px 0 rgba(255,214,120,.4),inset 0 -4px 0 rgba(0,0,0,.4)}
.sh-btn:disabled{opacity:.45;cursor:default}
/* the logo: blocky, extruded */
.sh-logo{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;line-height:.86;filter:drop-shadow(0 14px 20px rgba(0,0,0,.6))}
.sh-logo .a{font-family:var(--font-lilita),sans-serif;font-size:clamp(28px,8.6vw,58px);letter-spacing:.16em;color:#FFFFFF;-webkit-text-stroke:2px #1A0C08;paint-order:stroke fill;text-shadow:0 2px 0 #FF3A3A,0 4px 0 #B81E1E,0 6px 0 #1A0C08;animation:sh-drop .55s cubic-bezier(.2,1.6,.4,1) both}
.sh-logo .b{margin-top:4px;font-family:var(--font-lilita),sans-serif;font-size:clamp(46px,14vw,104px);color:#FFC83A;-webkit-text-stroke:3px #1A0C08;paint-order:stroke fill;text-shadow:0 3px 0 #F29A1A,0 6px 0 #C86A0A,0 9px 0 #8A3A06,0 12px 0 #1A0C08,0 0 40px rgba(255,180,40,.45);animation:sh-drop .6s cubic-bezier(.2,1.6,.4,1) .1s both}
.sh-logo .cubes{position:absolute;inset:-14px -30px auto auto;display:flex;gap:6px;animation:sh-bob 2.4s ease-in-out infinite}
.sh-logo .cubes i{display:block;width:16px;height:16px;background:#5AD86A;box-shadow:inset 0 3px 0 rgba(255,255,255,.45),inset 0 -4px 0 rgba(0,0,0,.35)}
.sh-logo .cubes i:nth-child(2){background:#FF7A3A;width:12px;height:12px;margin-top:10px}
@keyframes sh-drop{0%{transform:translateY(-40px) scale(1.3);opacity:0}100%{transform:none;opacity:1}}
@keyframes sh-bob{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-6px) rotate(6deg)}}
.sh-tag{margin-top:16px;text-align:center;font-weight:800;font-size:12px;letter-spacing:.24em;text-transform:uppercase;color:#FFE8C0;text-shadow:0 2px 0 rgba(0,0,0,.75)}
.sh-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);background:linear-gradient(180deg,rgba(8,8,20,.45) 0%,rgba(8,8,20,0) 26%,rgba(8,8,20,0) 46%,rgba(8,8,20,.86) 100%)}
.sh-card{position:relative;width:min(460px,100%);padding:14px 16px 13px}
.sh-kicker{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;background:#FFC83A;color:#2A1606;font-weight:900;font-size:11px;letter-spacing:.12em;text-transform:uppercase;clip-path:${PXS}}
.sh-zs{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.sh-z{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:rgba(255,200,58,.12);font-size:11px;font-weight:800;color:#FFE8C0;clip-path:${PXS}}
.sh-z.now{background:#FFC83A;color:#2A1606}
.sh-z.done{opacity:.45;text-decoration:line-through}
.sh-z.boss{background:rgba(255,58,58,.3);color:#FFC0B8}
.sh-bar{height:8px;background:rgba(255,200,58,.14);margin-top:10px;overflow:hidden;clip-path:${PXS}}
.sh-bar i{display:block;height:100%;background:linear-gradient(90deg,#FFC83A,#FF3A3A)}
/* HUD */
.sh-hud{position:absolute;inset:0;pointer-events:none}
.sh-hud > *{transition:opacity .35s ease}
.sh-hud.sh-cine > *:not(.sh-keep){opacity:0}
.sh-tl{position:absolute;left:calc(var(--safe-left) + 10px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;gap:6px;width:min(46vw,224px)}
.sh-gauge{padding:8px 10px}
.sh-hp{position:relative;height:15px;background:rgba(0,0,0,.55);overflow:hidden;clip-path:${PXS}}
.sh-hp i{display:block;height:100%;background:linear-gradient(180deg,color-mix(in srgb,var(--hc) 65%,#fff),var(--hc));transition:width .15s linear}
.sh-hp b{position:absolute;inset:0;display:grid;place-items:center;font-size:10px;font-weight:900;text-shadow:0 1px 0 #000}
.sh-fuel{height:5px;margin-top:5px;background:rgba(0,0,0,.5);overflow:hidden}
.sh-fuel i{display:block;height:100%;background:linear-gradient(90deg,#FFB040,#FFE27A);transition:width .1s linear}
.sh-row{display:flex;align-items:center;gap:6px;margin-top:5px;font-weight:900;font-size:13px}
.sh-tc{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:center;gap:5px;width:min(56vw,400px)}
.sh-obj{width:100%;padding:6px 12px 8px;text-align:center}
.sh-obj .t{font-family:var(--font-lilita),sans-serif;font-size:14.5px;letter-spacing:.03em;color:#FFC83A;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sh-obj .l{font-weight:800;font-size:11.5px;opacity:.92}
.sh-obj .bar{height:6px;background:rgba(255,200,58,.16);margin-top:4px;overflow:hidden}
.sh-obj .bar i{display:block;height:100%;background:linear-gradient(90deg,#FFC83A,#FFE8A0);transition:width .25s}
.sh-boss{width:100%;display:flex;align-items:center;gap:6px;padding:5px 10px;font-size:11px;font-weight:900;letter-spacing:.06em}
.sh-boss .bar{flex:1;height:10px;background:rgba(255,255,255,.12);overflow:hidden;clip-path:${PXS}}
.sh-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF3A3A,#FF9A3A)}
.sh-tr{position:absolute;right:calc(var(--safe-right) + 62px);top:calc(var(--safe-top) + 8px);display:flex;flex-direction:column;align-items:flex-end;gap:5px}
.sh-powers{display:flex;gap:5px;flex-wrap:wrap}
.sh-power{position:relative;width:34px;height:34px;display:grid;place-items:center;background:rgba(14,14,34,.92);clip-path:${PXS}}
.sh-power svg.ring{position:absolute;inset:0;transform:rotate(-90deg)}
.sh-gun{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;font-size:12px;font-weight:900}
.sh-gun .am{min-width:44px;text-align:right;color:#FFE27A;font-variant-numeric:tabular-nums}
.sh-gun.hot{box-shadow:inset 0 0 0 2px #FFC83A}
@media (max-width:560px){
  .sh-tc{top:calc(var(--safe-top) + 74px);left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 10px);transform:none;width:auto}
  .sh-tl{width:min(44vw,180px)}
  .sh-tl .sh-powers{margin-top:84px}
}
/* thumb controls */
.sh-joy{position:absolute;left:0;bottom:0;width:52%;height:60%;pointer-events:auto;touch-action:none}
.sh-joy .base{position:absolute;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:30%;border:3px solid rgba(255,200,58,.5);background:radial-gradient(circle,rgba(255,200,58,.14),rgba(255,200,58,.02))}
.sh-joy .knob{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:30%;background:linear-gradient(180deg,#FFF3D6,#F2C060);box-shadow:inset 0 -5px 0 #C8862A,0 6px 14px rgba(0,0,0,.5)}
.sh-joy .up{position:absolute;width:124px;margin-left:-62px;text-align:center;font-size:10px;font-weight:900;letter-spacing:.12em;color:#FFE8C0;opacity:.8}
.sh-joy .ghost{position:absolute;left:calc(var(--safe-left) + 66px);bottom:calc(var(--safe-bottom) + 66px);width:98px;height:98px;margin:-49px 0 0 -49px;border-radius:30%;border:2px dashed rgba(255,200,58,.4);display:grid;place-items:center;color:rgba(255,232,192,.75);animation:sh-pulse 1.8s ease-in-out infinite}
@keyframes sh-pulse{0%,100%{opacity:.55}50%{opacity:1}}
.sh-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:232px;height:214px;pointer-events:none}
.sh-act{position:absolute;display:grid;place-items:center;border:0;border-radius:28%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;background:linear-gradient(180deg,color-mix(in srgb,var(--b1) 60%,#fff) 0%,var(--b1) 45%,color-mix(in srgb,var(--b1) 70%,#000) 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -6px 0 color-mix(in srgb,var(--b1) 45%,#000),0 8px 16px -6px rgba(0,0,0,.7);transition:transform .07s}
.sh-act:active,.sh-act.on{transform:translateY(4px) scale(.95)}
.sh-act small{position:absolute;bottom:-16px;font-weight:900;font-size:9.5px;letter-spacing:.1em;white-space:nowrap;text-shadow:0 1px 3px #000}
.sh-act .cnt{position:absolute;right:-6px;top:-6px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;background:#14122A;border:2px solid #FFC83A;font-size:11px;font-weight:900;clip-path:${PXS}}
.sh-act.off{filter:grayscale(.85);opacity:.55}
.sh-fire{right:0;bottom:0;width:96px;height:96px}
.sh-jump{right:108px;bottom:2px;width:68px;height:68px}
.sh-bomb{right:16px;bottom:116px;width:62px;height:62px}
.sh-swap{position:absolute;right:108px;bottom:96px;width:46px;height:46px;border-radius:28%;border:0;background:linear-gradient(180deg,#3A3A66,#24244A);box-shadow:inset 0 2px 0 rgba(255,255,255,.3),inset 0 -4px 0 #14142A;color:#FFC83A;display:grid;place-items:center;cursor:pointer;pointer-events:auto}
.sh-auto{position:absolute;right:84px;bottom:160px;padding:3px 7px;font-size:9px;font-weight:900;letter-spacing:.1em;border:0;cursor:pointer;pointer-events:auto;color:#2A1606;background:#FFC83A;clip-path:${PXS};opacity:.9}
.sh-auto.off{background:#3A3A66;color:#FFE8C0}
@media (hover:hover) and (pointer:fine){.sh-pad{transform:scale(.82);transform-origin:bottom right}}
.sh-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12px;font-weight:800;padding:8px 14px;white-space:nowrap}
/* banners, warnings, toasts */
.sh-banner{position:absolute;left:0;right:0;top:22%;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;padding:0 14px;z-index:9}
.sh-big{font-family:var(--font-lilita),sans-serif;font-size:clamp(30px,9vw,64px);line-height:1;letter-spacing:.02em;color:var(--c,#fff);-webkit-text-stroke:2px #1A0C08;paint-order:stroke fill;text-shadow:0 3px 0 color-mix(in srgb,var(--c,#fff) 60%,#000),0 6px 0 #1A0C08,0 0 30px color-mix(in srgb,var(--c,#fff) 45%,transparent)}
.sh-sub{margin-top:12px;font-weight:900;font-size:14px;letter-spacing:.02em;color:#FFF6E8;padding:7px 16px;background:rgba(14,14,34,.92);box-shadow:inset 0 2px 0 rgba(255,214,120,.3);clip-path:${PXS}}
.sh-warn{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:92vw;top:40%;padding:8px 22px;font-family:var(--font-lilita),sans-serif;font-size:21px;letter-spacing:.05em;color:#fff;background:linear-gradient(180deg,#FF5A3A,#D81E2A);box-shadow:inset 0 3px 0 rgba(255,220,200,.6),inset 0 -5px 0 #8A0E18;clip-path:${PX};z-index:8;pointer-events:none}
.sh-toast{position:absolute;left:0;right:0;margin-inline:auto;width:max-content;max-width:94vw;top:calc(var(--safe-top) + 136px);padding:8px 18px;font-weight:900;font-size:14px;z-index:12;pointer-events:none}
.sh-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 32px rgba(255,30,30,.55);animation:sh-fl .45s ease-out forwards}
@keyframes sh-fl{0%{opacity:.9}100%{opacity:0}}
/* sheets */
.sh-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;padding:16px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);background:linear-gradient(180deg,#24204A,#100E26);box-shadow:inset 0 4px 0 #FFC83A;z-index:20;clip-path:polygon(0 12px,6px 12px,6px 6px,12px 6px,12px 0,calc(100% - 12px) 0,calc(100% - 12px) 6px,calc(100% - 6px) 6px,calc(100% - 6px) 12px,100% 12px,100% 100%,0 100%)}
@media (min-width:760px){.sh-sheet{width:min(820px,94vw);margin:0 auto}}
.sh-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px 4px}
.sh-scroll::-webkit-scrollbar{display:none}
.sh-veil{position:absolute;inset:0;background:rgba(6,6,16,.68);z-index:19}
.sh-tabs{display:flex;gap:5px;margin-bottom:10px;flex-wrap:wrap}
.sh-tab{flex:1;min-width:60px;padding:8px 6px;font-weight:900;font-size:12.5px;color:#FFF6E8;background:rgba(255,200,58,.08);border:0;cursor:pointer;clip-path:${PXS};box-shadow:inset 0 -3px 0 rgba(0,0,0,.35)}
.sh-tab.on{background:#FFC83A;color:#2A1606;box-shadow:inset 0 -3px 0 #C8862A}
.sh-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,200,58,.07);margin-top:8px;clip-path:${PX}}
.sh-item.sel{background:rgba(255,200,58,.18);box-shadow:inset 0 0 0 2px #FFC83A}
.sh-dots{display:flex;gap:3px;margin-top:5px}
.sh-dots i{width:12px;height:7px;background:rgba(255,255,255,.18)}
.sh-dots i.on{background:#FFC83A}
.sh-stat{display:flex;gap:6px;margin-top:4px;font-size:10.5px;font-weight:800;opacity:.9;flex-wrap:wrap}
.sh-stat span{padding:1px 7px;background:rgba(255,200,58,.14)}
.sh-switch{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;background:rgba(90,216,255,.08);clip-path:${PX};font-weight:800}
.sh-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sh-world{position:relative;aspect-ratio:16/11;overflow:hidden;background:#111;clip-path:${PX}}
.sh-world canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.sh-world .lbl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,0));font-weight:800;font-size:13px}
.sh-world.lock{filter:grayscale(.85) brightness(.55)}
.sh-world.now{box-shadow:inset 0 0 0 3px #FFC83A}
/* tutorial */
.sh-tut{position:absolute;inset:0;z-index:30;display:grid;place-items:center;padding:calc(var(--safe-top) + 12px) calc(var(--safe-right) + 12px) calc(var(--safe-bottom) + 12px) calc(var(--safe-left) + 12px);background:rgba(6,6,16,.76)}
.sh-tutcard{width:min(520px,100%);max-height:100%;overflow-y:auto;padding:18px}
.sh-tutbody{margin-top:8px;font-size:15px;line-height:1.45}
.sh-tutbody p{margin-top:10px}
.sh-demo{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:14px;padding:16px 8px;background:rgba(255,200,58,.07);margin-top:6px;clip-path:${PXS}}
.sh-key{display:inline-grid;place-items:center;min-width:42px;height:42px;padding:0 10px;background:linear-gradient(180deg,#FFF3D6,#F2C060);color:#2A1606;font-weight:900;font-size:14px;box-shadow:inset 0 -5px 0 #C8862A;clip-path:${PXS}}
.sh-key.wide{min-width:80px;font-size:12.5px}
.sh-dpad{display:inline-flex;flex-direction:column;align-items:center;gap:6px}
.sh-dpad .dot{width:64px;height:64px;border-radius:28%;display:grid;place-items:center;color:#fff;background:linear-gradient(180deg,color-mix(in srgb,var(--b1) 60%,#fff),var(--b1));box-shadow:inset 0 -6px 0 color-mix(in srgb,var(--b1) 45%,#000)}
.sh-dpad small{font-weight:900;font-size:10px;letter-spacing:.1em}
.sh-dotsrow{display:flex;justify-content:center;gap:6px;margin-top:14px}
.sh-dotsrow i{width:9px;height:9px;background:rgba(255,255,255,.2)}
.sh-dotsrow i.on{background:#FFC83A;width:22px}
@media (orientation:landscape) and (max-height:500px){
  .sh-home{padding:calc(var(--safe-top) + 3rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + .7rem) calc(var(--safe-left) + 1rem);flex-direction:row;align-items:center;justify-content:center;gap:clamp(16px,4vw,48px)}
  .sh-home > div:last-child{width:min(460px,56vw);gap:8px}
  .sh-home .sh-zs{display:none}
  .sh-logo .a{font-size:clamp(22px,7vh,40px)}
  .sh-logo .b{font-size:clamp(34px,11.5vh,70px)}
  .sh-pad{transform:scale(.8);transform-origin:bottom right}
  .sh-banner{top:14%}
  .sh-toast{top:calc(var(--safe-top) + 70px)}
  .sh-tc{top:calc(var(--safe-top) + 8px)}
}
`;
