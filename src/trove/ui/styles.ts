// Treasure Smash's interface: a mobile-game look built from blocks — chunky buttons with a voxel bevel, solid dark
// panels with a gold rim (no blur, so phones stay smooth), a pixel display font, colours that follow the world (--acc),
// safe areas on every edge, a floating thumb stick and a thumb pad of USE / JUMP / BOMB / SCAN buttons. Animations are
// transform/opacity only.
export const TROVE_CSS = `
.tr-root{position:absolute;inset:0;overflow:hidden;background:#080a18;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.tr-root *{box-sizing:border-box}
.tr-stage{position:absolute;inset:0}
.tr-px{font-family:var(--font-pixel),var(--font-lilita),monospace;letter-spacing:.02em}
.tr-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.tr-ui > *{pointer-events:auto}
.tr-panel{background:rgba(14,14,34,.8);border:2px solid rgba(255,214,90,.28);border-radius:14px;box-shadow:0 4px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.1),0 14px 30px -14px rgba(0,0,0,.7)}
.tr-pill{display:inline-flex;align-items:center;gap:.38rem;border-radius:12px;padding:.3rem .62rem .3rem .38rem;font-weight:800;font-size:15px;line-height:1}
.tr-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:14px;font-weight:800;cursor:pointer;color:#141028;
  background:linear-gradient(180deg,#fff 0%,#e4e0f4 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),inset 0 -4px 0 rgba(0,0,0,.12),0 5px 0 #8f88b4,0 12px 22px -10px rgba(0,0,0,.6);transition:transform .1s ease,box-shadow .1s ease}
.tr-btn:active{transform:translateY(4px);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),inset 0 -2px 0 rgba(0,0,0,.12),0 1px 0 #8f88b4,0 6px 14px -8px rgba(0,0,0,.6)}
.tr-cta{color:#1b0a00;background:linear-gradient(180deg,#FFE97A 0%,#FFC23D 50%,#FF8F1F 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -5px 0 rgba(160,60,0,.35),0 6px 0 #A9530C,0 16px 30px -10px rgba(255,150,30,.7)}
.tr-cta:active{box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(160,60,0,.35),0 2px 0 #A9530C,0 8px 18px -8px rgba(255,150,30,.6)}
.tr-ghost{color:#fff;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),inset 0 2px 0 rgba(255,255,255,.12),0 4px 0 rgba(0,0,0,.35)}
.tr-ghost:active{box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 0 0 rgba(0,0,0,.35)}
.tr-shine::after{content:"";position:absolute;inset:4px 10% auto;height:34%;border-radius:8px;background:linear-gradient(180deg,rgba(255,255,255,.6),rgba(255,255,255,0));pointer-events:none}
/* title: pixel letters with a stepped voxel shadow */
.tr-logo{display:flex;flex-direction:column;align-items:center;line-height:.82;filter:drop-shadow(0 12px 22px rgba(0,0,0,.5))}
.tr-logo span{display:inline-block;font-family:var(--font-pixel),monospace;font-weight:700;color:var(--c);
  text-shadow:2px 2px 0 var(--d),4px 4px 0 var(--d),6px 6px 0 var(--d),8px 8px 0 rgba(0,0,0,.35),-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a;animation:tr-drop .7s cubic-bezier(.3,1.6,.5,1) both,tr-bob 3.4s ease-in-out infinite}
.tr-logo .l1{font-size:clamp(50px,15vw,104px)}.tr-logo .l2{font-size:clamp(56px,17vw,120px);margin-top:.04em}
@keyframes tr-drop{0%{transform:translateY(-90%) scale(.5);opacity:0}100%{transform:none;opacity:1}}
@keyframes tr-bob{50%{transform:translateY(-3%)}}
.tr-tag{font-weight:800;font-size:13px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.88);text-shadow:0 2px 6px rgba(0,0,0,.6)}
/* home */
.tr-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;
  padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.2rem) calc(var(--safe-left) + 1rem);
  background:linear-gradient(180deg,rgba(6,8,22,.15) 0%,rgba(6,8,22,0) 30%,rgba(6,8,22,.62) 100%)}
.tr-card{width:min(430px,100%);padding:14px}
.tr-bar{height:10px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.25)}
.tr-bar i{display:block;height:100%;border-radius:4px;background:repeating-linear-gradient(90deg,var(--acc) 0 8px,color-mix(in srgb,var(--acc) 75%,#fff) 8px 10px);box-shadow:0 0 12px var(--acc);transition:width .25s}
/* HUD */
.tr-hud{position:absolute;inset:0;pointer-events:none}
.tr-top{position:absolute;left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 64px);top:calc(var(--safe-top) + 8px);display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.tr-chip{padding:6px 10px 7px 7px;display:flex;align-items:center;gap:8px;max-width:min(62vw,330px)}
.tr-badge{display:grid;place-items:center;min-width:36px;height:36px;padding:0 6px;border-radius:9px;background:linear-gradient(180deg,var(--acc),color-mix(in srgb,var(--acc) 55%,#000));font-family:var(--font-pixel),monospace;font-weight:700;font-size:17px;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -3px 0 rgba(0,0,0,.25)}
.tr-meters{display:flex;flex-direction:column;gap:5px;margin-top:6px;width:max-content}
.tr-meter{display:flex;align-items:center;gap:6px;padding:4px 8px 4px 6px;border-radius:10px}
.tr-mbar{position:relative;width:clamp(92px,26vw,160px);height:11px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.3)}
.tr-mbar i{position:absolute;inset:0 auto 0 0;transition:width .15s linear,background .3s}
.tr-mbar i::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(0,0,0,0) 0 9px,rgba(0,0,0,.25) 9px 10px)}
.tr-low{animation:tr-blink .55s steps(2) infinite}
@keyframes tr-blink{50%{opacity:.3}}
.tr-hearts{display:flex;gap:2px;justify-content:flex-end}
.tr-boss{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 100px);width:min(440px,82vw);padding:7px 10px 9px;text-align:center}
.tr-boss .tr-mbar{width:100%;height:13px}
.tr-powers{position:absolute;right:calc(var(--safe-right) + 10px);top:calc(var(--safe-top) + 92px);display:flex;flex-direction:column;gap:8px}
.tr-power{position:relative;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:rgba(10,12,30,.78);box-shadow:0 4px 0 rgba(0,0,0,.4)}
.tr-power svg.tr-ring{position:absolute;inset:-3px;width:48px;height:48px;transform:rotate(-90deg)}
/* touch controls */
.tr-left{position:absolute;left:0;top:22%;bottom:0;width:46%;pointer-events:auto}
.tr-right{position:absolute;right:0;top:18%;bottom:0;width:54%;pointer-events:auto}
.tr-stick{position:absolute;width:130px;height:130px;margin:-65px 0 0 -65px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.08) 55%,rgba(255,255,255,.18) 56%,rgba(255,255,255,.08) 70%);border:2px solid rgba(255,255,255,.28);pointer-events:none}
.tr-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(220,220,240,.7));box-shadow:inset 0 -4px 0 rgba(0,0,0,.18),0 6px 14px rgba(0,0,0,.4)}
.tr-stickhint{position:absolute;left:calc(var(--safe-left) + 34px);bottom:calc(var(--safe-bottom) + 40px);width:110px;height:110px;border-radius:50%;border:2px dashed rgba(255,255,255,.25);display:grid;place-items:center;font-size:11px;font-weight:800;letter-spacing:.1em;opacity:.75;pointer-events:none}
.tr-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12.5px;font-weight:800;opacity:.85;white-space:nowrap;padding:6px 12px;border-radius:12px}
/* centre messages */
/* the animated messages sit in static full-width rows (their own transform belongs to the animation) */
.tr-wrap{position:absolute;left:0;right:0;display:flex;justify-content:center;pointer-events:none;padding:0 12px}
.tr-popwrap{top:31%;transform:translateY(-50%);z-index:9}.tr-streakwrap{top:44%;z-index:9}.tr-toastwrap{top:calc(var(--safe-top) + 150px);z-index:12}.tr-clearwrap{top:13%;z-index:10}
.tr-pop{text-align:center;pointer-events:none;white-space:nowrap}
.tr-big{font-family:var(--font-pixel),monospace;font-weight:700;font-size:clamp(38px,11vw,80px);line-height:.95;color:#fff;
  text-shadow:2px 2px 0 #14102a,-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a,4px 5px 0 rgba(0,0,0,.45)}
.tr-sub{margin-top:8px;font-weight:800;font-size:15px;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.7)}
.tr-intro{position:absolute;left:0;right:0;top:calc(var(--safe-top) + 17%);text-align:center;pointer-events:none;padding:0 16px;z-index:8}
.tr-kicker{display:inline-block;padding:6px 14px;border-radius:9px;background:var(--acc);color:#120e26;font-weight:900;font-size:13px;letter-spacing:.14em;text-transform:uppercase;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 4px 0 rgba(0,0,0,.35)}
.tr-goal{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:7px 13px;border-radius:11px;font-weight:800;font-size:15px}
.tr-mods{display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap}
.tr-mods span{padding:4px 10px;border-radius:8px;background:rgba(255,90,140,.85);font-weight:900;font-size:12px;letter-spacing:.06em}
.tr-skip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 26px);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;opacity:.7;pointer-events:none}
.tr-clear{text-align:center;pointer-events:none;width:min(92vw,520px)}
.tr-stars{display:flex;justify-content:center;gap:10px;margin-top:10px}
.tr-fade{position:absolute;inset:0;background:var(--fade);pointer-events:none;z-index:7}
.tr-toast{padding:8px 15px;border-radius:12px;font-weight:800;white-space:nowrap;pointer-events:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.tr-streak{font-family:var(--font-pixel),monospace;font-weight:700;font-size:26px;color:#FFD23F;text-shadow:2px 2px 0 #14102a,-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a;pointer-events:none;white-space:nowrap}
/* sheets */
.tr-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;border-radius:24px 24px 0 0;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);
  background:linear-gradient(180deg,#26213f,#141228);box-shadow:0 -6px 0 rgba(255,255,255,.06),0 -20px 50px -10px rgba(0,0,0,.6);z-index:20}
.tr-grab{width:46px;height:6px;border-radius:3px;background:rgba(255,255,255,.25);margin:0 auto 12px}
.tr-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px}
.tr-scroll::-webkit-scrollbar{display:none}
.tr-veil{position:absolute;inset:0;background:rgba(4,5,14,.55);z-index:19}
.tr-tabs{display:flex;gap:6px;margin-bottom:12px}
.tr-tabs button{flex:1;padding:9px 0;border-radius:11px;font-weight:800;background:rgba(255,255,255,.08);color:#fff;border:0;cursor:pointer}
.tr-tabs button.on{background:var(--acc);color:#120e26;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 3px 0 rgba(0,0,0,.35)}
.tr-up{display:flex;align-items:center;gap:10px;padding:10px;border-radius:13px;background:rgba(255,255,255,.06);margin-top:8px}
.tr-dots{display:flex;gap:3px;margin-top:5px}
.tr-dots i{width:12px;height:7px;border-radius:2px;background:rgba(255,255,255,.16)}
.tr-dots i.on{background:var(--acc);box-shadow:0 0 8px var(--acc)}
.tr-skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.tr-skin{border-radius:16px;padding:10px;background:rgba(255,255,255,.06);border:2px solid transparent;text-align:center;color:#fff;cursor:pointer}
.tr-skin.sel{border-color:var(--acc);background:rgba(255,255,255,.12)}
.tr-skin canvas{display:block;width:96px;height:120px;margin:0 auto;image-rendering:pixelated}
.tr-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tr-world{position:relative;border-radius:16px;overflow:hidden;aspect-ratio:16/11;background:#222;box-shadow:0 4px 0 rgba(0,0,0,.4)}
.tr-world canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.tr-world .tr-wl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.8),rgba(0,0,0,0));font-weight:800;font-size:14px}
.tr-world.lock{filter:grayscale(.85) brightness(.55)}
.tr-world.now{outline:3px solid var(--acc);outline-offset:-3px}
.tr-toggle{position:relative;width:52px;height:30px;border-radius:9px;background:rgba(255,255,255,.18);border:0;cursor:pointer;flex:none}
.tr-toggle i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:7px;background:#fff;transition:transform .15s}
.tr-toggle.on{background:#3EE08F}.tr-toggle.on i{transform:translateX(22px)}
@media (orientation:landscape) and (max-height:520px){
  .tr-home{padding-top:calc(var(--safe-top) + 3.4rem)}
  .tr-logo .l1{font-size:clamp(34px,9vh,64px)}.tr-logo .l2{font-size:clamp(40px,11vh,76px)}
      .tr-powers{top:calc(var(--safe-top) + 74px)}
  .tr-boss{top:calc(var(--safe-top) + 64px)}
  .tr-intro{top:calc(var(--safe-top) + 10%)}
}

/* the hunt: treasure counters, the detector, the zone */
.tr-loot{display:flex;align-items:center;gap:8px;margin-top:6px;padding:5px 9px;border-radius:11px;width:max-content;font-weight:900;font-size:14px}
.tr-loot b{display:inline-flex;align-items:center;gap:4px}
.tr-loot b.done{color:#3EE08F}
.tr-zone{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;opacity:.92}
.tr-sig{display:inline-flex;align-items:flex-end;gap:2px;height:16px;margin-left:2px}
.tr-sig i{width:4px;border-radius:1px;background:rgba(255,255,255,.22)}
.tr-sig i.on{background:#FFD23F;box-shadow:0 0 6px #FFD23F}
.tr-chest{display:inline-flex;align-items:center;gap:6px;margin-top:5px;padding:4px 9px;border-radius:10px;font-weight:800;font-size:12px;width:max-content}
.tr-warden{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 112px);width:min(440px,82vw);padding:7px 10px 9px;text-align:center}
.tr-warden .tr-mbar{width:100%;height:13px}
/* touch: the action pad (USE, JUMP, BOMB, SCAN, the tool switch) */
.tr-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:226px;height:226px;pointer-events:none}
.tr-b{position:absolute;pointer-events:auto;display:grid;place-items:center;border-radius:22px;border:2px solid rgba(255,255,255,.35);color:#fff;
  box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -6px 0 rgba(0,0,0,.25),0 7px 0 rgba(0,0,0,.35),0 16px 30px -12px rgba(0,0,0,.6);transition:transform .07s,box-shadow .07s}
.tr-b.on{transform:translateY(5px) scale(.96);box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -3px 0 rgba(0,0,0,.25),0 2px 0 rgba(0,0,0,.35)}
.tr-b small{position:absolute;bottom:6px;font-weight:900;font-size:9.5px;letter-spacing:.12em;opacity:.95}
.tr-b em{position:absolute;top:-7px;right:-7px;min-width:24px;height:22px;padding:0 5px;border-radius:8px;background:#141228;border:2px solid rgba(255,255,255,.3);font-style:normal;font-weight:900;font-size:12px;display:grid;place-items:center}
.tr-use{right:0;bottom:0;width:108px;height:108px;border-radius:30px;background:linear-gradient(180deg,rgba(255,196,61,.82),rgba(216,120,20,.7))}
.tr-use.gun{background:linear-gradient(180deg,rgba(255,92,92,.76),rgba(200,30,60,.62))}
.tr-jumpb{right:118px;bottom:2px;width:70px;height:70px;background:linear-gradient(180deg,rgba(124,245,255,.55),rgba(46,155,255,.45))}
.tr-bombb{right:126px;bottom:84px;width:64px;height:64px;border-radius:20px;background:linear-gradient(180deg,rgba(255,110,90,.7),rgba(150,30,40,.6))}
.tr-scanb{right:20px;bottom:120px;width:70px;height:70px;border-radius:50%;background:linear-gradient(180deg,rgba(255,226,110,.6),rgba(170,120,20,.55))}
.tr-scanb svg.tr-ring{position:absolute;inset:-5px;width:80px;height:80px;transform:rotate(-90deg)}
.tr-scanb.ready{animation:tr-glow 1.2s ease-in-out infinite}
@keyframes tr-glow{50%{box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 0 0 6px rgba(255,214,63,.35),0 7px 0 rgba(0,0,0,.35)}}
.tr-toolb{right:104px;bottom:160px;width:58px;height:50px;border-radius:16px;background:rgba(20,18,40,.8)}
.tr-toolb small{bottom:3px;font-size:8.5px}
.tr-act{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 250px);pointer-events:auto;padding:12px 22px;border-radius:16px;font-family:var(--font-pixel),monospace;font-weight:700;font-size:20px;
  background:linear-gradient(180deg,#FFE97A,#FF8F1F);color:#2a1300;border:0;box-shadow:inset 0 3px 0 rgba(255,255,255,.55),0 6px 0 #A9530C,0 16px 30px -10px rgba(255,150,30,.7);animation:tr-pulse 1s ease-in-out infinite}
.tr-act.locked{background:linear-gradient(180deg,#cfd3e6,#8a90ad);color:#1a1a2a;box-shadow:inset 0 3px 0 rgba(255,255,255,.55),0 6px 0 #4a4e66}
@keyframes tr-pulse{50%{transform:translateX(-50%) scale(1.05)}}
/* desktop: the tool bar */
.tr-tools{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 52px);display:flex;gap:6px;pointer-events:none}
.tr-slot{position:relative;width:64px;height:58px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:10.5px;text-align:center;line-height:1.05;padding-top:4px}
.tr-slot.on{outline:3px solid var(--acc);outline-offset:-1px;background:rgba(40,34,70,.9)}
.tr-slot i{position:absolute;top:3px;left:5px;font-style:normal;font-size:10px;opacity:.6}
.tr-slot u{text-decoration:none;font-size:11px;color:#FFE45C}
@media (orientation:landscape) and (max-height:520px){
  .tr-act{bottom:calc(var(--safe-bottom) + 190px)}
  .tr-warden{top:calc(var(--safe-top) + 70px)}
}
/* upright screens: the HUD column runs down the left and the radar sits under the coins (150–242px), so notices go
   below the radar (wrapping, never cut off), pop-ups a little lower, and the Warden's bar joins the left column */
@media (orientation:portrait){
  .tr-toastwrap{top:calc(var(--safe-top) + 252px)}
  .tr-toast{white-space:normal;max-width:min(100%,300px);text-align:center;line-height:1.25}
  .tr-popwrap{top:41%}.tr-streakwrap{top:49%}
  .tr-warden{left:calc(var(--safe-left) + 10px);transform:none;top:calc(var(--safe-top) + 178px);width:min(300px,calc(100vw - 134px))}
}
`;
