// Blockfire Raiders' interface: a mobile-game look built from blocks — chunky buttons with a voxel bevel, solid dark
// glass panels with a cyan-violet rim (no blur, so phones stay smooth), a pixel display font, colours that follow the
// world (--acc), safe areas on every edge, a floating thumb stick and a thumb pad of FIRE / JUMP / GRENADE / ABILITY /
// RELOAD / SWAP buttons, the zone's target strip, perk cards and the raider picker. Animations are transform/opacity only.
export const RAID_CSS = `
.rd-root{position:absolute;inset:0;overflow:hidden;background:#080a18;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.rd-root *{box-sizing:border-box}
.rd-stage{position:absolute;inset:0}
.rd-px{font-family:var(--font-pixel),var(--font-lilita),monospace;letter-spacing:.02em}
.rd-ui{position:absolute;inset:0;pointer-events:none;z-index:5}
.rd-ui > *{pointer-events:auto}
.rd-panel{background:linear-gradient(180deg,rgba(18,20,44,.86),rgba(10,10,28,.86));border:2px solid rgba(124,245,255,.24);border-radius:14px;box-shadow:0 4px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.1),0 14px 30px -14px rgba(0,0,0,.7)}
.rd-pill{display:inline-flex;align-items:center;gap:.38rem;border-radius:12px;padding:.3rem .62rem .3rem .38rem;font-weight:800;font-size:15px;line-height:1}
.rd-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:14px;font-weight:800;cursor:pointer;color:#141028;
  background:linear-gradient(180deg,#fff 0%,#e4e0f4 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),inset 0 -4px 0 rgba(0,0,0,.12),0 5px 0 #8f88b4,0 12px 22px -10px rgba(0,0,0,.6);transition:transform .1s ease,box-shadow .1s ease}
.rd-btn:active{transform:translateY(4px);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),inset 0 -2px 0 rgba(0,0,0,.12),0 1px 0 #8f88b4,0 6px 14px -8px rgba(0,0,0,.6)}
.rd-cta{color:#1b0a00;background:linear-gradient(180deg,#FFE97A 0%,#FFC23D 50%,#FF8F1F 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -5px 0 rgba(160,60,0,.35),0 6px 0 #A9530C,0 16px 30px -10px rgba(255,150,30,.7)}
.rd-cta:active{box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -2px 0 rgba(160,60,0,.35),0 2px 0 #A9530C,0 8px 18px -8px rgba(255,150,30,.6)}
.rd-ghost{color:#fff;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),inset 0 2px 0 rgba(255,255,255,.12),0 4px 0 rgba(0,0,0,.35)}
.rd-ghost:active{box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 0 0 rgba(0,0,0,.35)}
.rd-shine::after{content:"";position:absolute;inset:4px 10% auto;height:34%;border-radius:8px;background:linear-gradient(180deg,rgba(255,255,255,.6),rgba(255,255,255,0));pointer-events:none}
/* title: pixel letters with a stepped voxel shadow */
.rd-logo{display:flex;flex-direction:column;align-items:center;line-height:.82;filter:drop-shadow(0 12px 22px rgba(0,0,0,.5))}
.rd-logo span{display:inline-block;font-family:var(--font-pixel),monospace;font-weight:700;color:var(--c);
  text-shadow:2px 2px 0 var(--d),4px 4px 0 var(--d),6px 6px 0 var(--d),8px 8px 0 rgba(0,0,0,.35),-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a;animation:rd-drop .7s cubic-bezier(.3,1.6,.5,1) both,rd-bob 3.4s ease-in-out infinite}
.rd-logo .l1{font-size:clamp(50px,15vw,104px)}.rd-logo .l2{font-size:clamp(56px,17vw,120px);margin-top:.04em}
@keyframes rd-drop{0%{transform:translateY(-90%) scale(.5);opacity:0}100%{transform:none;opacity:1}}
@keyframes rd-bob{50%{transform:translateY(-3%)}}
.rd-tag{font-weight:800;font-size:13px;letter-spacing:.22em;text-transform:uppercase;color:rgba(255,255,255,.88);text-shadow:0 2px 6px rgba(0,0,0,.6)}
/* home */
.rd-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;
  padding:calc(var(--safe-top) + 4.4rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.2rem) calc(var(--safe-left) + 1rem);
  background:linear-gradient(180deg,rgba(6,8,22,.15) 0%,rgba(6,8,22,0) 30%,rgba(6,8,22,.62) 100%)}
.rd-raidcard{width:min(430px,100%);padding:14px}
.rd-bar{height:10px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.25)}
.rd-bar i{display:block;height:100%;border-radius:4px;background:repeating-linear-gradient(90deg,var(--acc) 0 8px,color-mix(in srgb,var(--acc) 75%,#fff) 8px 10px);box-shadow:0 0 12px var(--acc);transition:width .25s}
/* HUD */
.rd-hud{position:absolute;inset:0;pointer-events:none}
.rd-top{position:absolute;left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 64px);top:calc(var(--safe-top) + 8px);display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.rd-chip{padding:6px 10px 7px 7px;display:flex;align-items:center;gap:8px;max-width:min(62vw,330px)}
.rd-badge{display:grid;place-items:center;min-width:36px;height:36px;padding:0 6px;border-radius:9px;background:linear-gradient(180deg,var(--acc),color-mix(in srgb,var(--acc) 55%,#000));font-family:var(--font-pixel),monospace;font-weight:700;font-size:17px;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -3px 0 rgba(0,0,0,.25)}
.rd-meters{display:flex;flex-direction:column;gap:5px;margin-top:6px;width:max-content}
.rd-meter{display:flex;align-items:center;gap:6px;padding:4px 8px 4px 6px;border-radius:10px}
.rd-mbar{position:relative;width:clamp(92px,26vw,160px);height:11px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.3)}
.rd-mbar i{position:absolute;inset:0 auto 0 0;transition:width .15s linear,background .3s}
.rd-mbar i::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(0,0,0,0) 0 9px,rgba(0,0,0,.25) 9px 10px)}
.rd-low{animation:rd-blink .55s steps(2) infinite}
@keyframes rd-blink{50%{opacity:.3}}
.rd-hearts{display:flex;gap:2px;justify-content:flex-end}
.rd-boss{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 100px);width:min(440px,82vw);padding:7px 10px 9px;text-align:center}
.rd-boss .rd-mbar{width:100%;height:13px}
.rd-powers{position:absolute;right:calc(var(--safe-right) + 10px);top:calc(var(--safe-top) + 92px);display:flex;flex-direction:column;gap:8px}
.rd-power{position:relative;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:rgba(10,12,30,.78);box-shadow:0 4px 0 rgba(0,0,0,.4)}
.rd-power svg.rd-ring{position:absolute;inset:-3px;width:48px;height:48px;transform:rotate(-90deg)}
/* touch controls */
.rd-left{position:absolute;left:0;top:22%;bottom:0;width:46%;pointer-events:auto}
.rd-right{position:absolute;right:0;top:18%;bottom:0;width:54%;pointer-events:auto}
.rd-stick{position:absolute;width:130px;height:130px;margin:-65px 0 0 -65px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.08) 55%,rgba(255,255,255,.18) 56%,rgba(255,255,255,.08) 70%);border:2px solid rgba(255,255,255,.28);pointer-events:none}
.rd-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(220,220,240,.7));box-shadow:inset 0 -4px 0 rgba(0,0,0,.18),0 6px 14px rgba(0,0,0,.4)}
.rd-stickhint{position:absolute;left:calc(var(--safe-left) + 34px);bottom:calc(var(--safe-bottom) + 40px);width:110px;height:110px;border-radius:50%;border:2px dashed rgba(255,255,255,.25);display:grid;place-items:center;font-size:11px;font-weight:800;letter-spacing:.1em;opacity:.75;pointer-events:none}
.rd-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);left:50%;transform:translateX(-50%);font-size:12.5px;font-weight:800;opacity:.85;white-space:nowrap;padding:6px 12px;border-radius:12px}
/* centre messages */
/* the animated messages sit in static full-width rows (their own transform belongs to the animation) */
.rd-wrap{position:absolute;left:0;right:0;display:flex;justify-content:center;pointer-events:none;padding:0 12px}
.rd-popwrap{top:31%;transform:translateY(-50%);z-index:9}.rd-streakwrap{top:44%;z-index:9}.rd-toastwrap{top:calc(var(--safe-top) + 150px);z-index:12}.rd-clearwrap{top:13%;z-index:10}
.rd-pop{text-align:center;pointer-events:none;white-space:nowrap}
.rd-big{font-family:var(--font-pixel),monospace;font-weight:700;font-size:clamp(38px,11vw,80px);line-height:.95;color:#fff;
  text-shadow:2px 2px 0 #14102a,-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a,4px 5px 0 rgba(0,0,0,.45)}
.rd-sub{margin-top:8px;font-weight:800;font-size:15px;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.7)}
.rd-intro{position:absolute;left:0;right:0;top:calc(var(--safe-top) + 17%);text-align:center;pointer-events:none;padding:0 16px;z-index:8}
.rd-kicker{display:inline-block;padding:6px 14px;border-radius:9px;background:var(--acc);color:#120e26;font-weight:900;font-size:13px;letter-spacing:.14em;text-transform:uppercase;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 4px 0 rgba(0,0,0,.35)}
.rd-goal{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:7px 13px;border-radius:11px;font-weight:800;font-size:15px}
.rd-mods{display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap}
.rd-mods span{padding:4px 10px;border-radius:8px;background:rgba(255,90,140,.85);font-weight:900;font-size:12px;letter-spacing:.06em}
.rd-skip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 26px);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;opacity:.7;pointer-events:none}
.rd-clear{text-align:center;pointer-events:none;width:min(92vw,520px)}
.rd-stars{display:flex;justify-content:center;gap:10px;margin-top:10px}
.rd-fade{position:absolute;inset:0;background:var(--fade);pointer-events:none;z-index:7}
.rd-toast{padding:8px 15px;border-radius:12px;font-weight:800;white-space:nowrap;pointer-events:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.rd-streak{font-family:var(--font-pixel),monospace;font-weight:700;font-size:26px;color:#FFD23F;text-shadow:2px 2px 0 #14102a,-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a;pointer-events:none;white-space:nowrap}
/* sheets */
.rd-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;border-radius:24px 24px 0 0;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);
  background:linear-gradient(180deg,#26213f,#141228);box-shadow:0 -6px 0 rgba(255,255,255,.06),0 -20px 50px -10px rgba(0,0,0,.6);z-index:20}
.rd-grab{width:46px;height:6px;border-radius:3px;background:rgba(255,255,255,.25);margin:0 auto 12px}
.rd-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px}
.rd-scroll::-webkit-scrollbar{display:none}
.rd-veil{position:absolute;inset:0;background:rgba(4,5,14,.55);z-index:19}
.rd-tabs{display:flex;gap:6px;margin-bottom:12px}
.rd-tabs button{flex:1;padding:9px 0;border-radius:11px;font-weight:800;background:rgba(255,255,255,.08);color:#fff;border:0;cursor:pointer}
.rd-tabs button.on{background:var(--acc);color:#120e26;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 3px 0 rgba(0,0,0,.35)}
.rd-up{display:flex;align-items:center;gap:10px;padding:10px;border-radius:13px;background:rgba(255,255,255,.06);margin-top:8px}
.rd-dots{display:flex;gap:3px;margin-top:5px}
.rd-dots i{width:12px;height:7px;border-radius:2px;background:rgba(255,255,255,.16)}
.rd-dots i.on{background:var(--acc);box-shadow:0 0 8px var(--acc)}
.rd-skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.rd-skin{border-radius:16px;padding:10px;background:rgba(255,255,255,.06);border:2px solid transparent;text-align:center;color:#fff;cursor:pointer}
.rd-skin.sel{border-color:var(--acc);background:rgba(255,255,255,.12)}
.rd-skin canvas{display:block;width:96px;height:120px;margin:0 auto;image-rendering:pixelated}
.rd-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.rd-world{position:relative;border-radius:16px;overflow:hidden;aspect-ratio:16/11;background:#222;box-shadow:0 4px 0 rgba(0,0,0,.4)}
.rd-world canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.rd-world .rd-wl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.8),rgba(0,0,0,0));font-weight:800;font-size:14px}
.rd-world.lock{filter:grayscale(.85) brightness(.55)}
.rd-world.now{outline:3px solid var(--acc);outline-offset:-3px}
.rd-toggle{position:relative;width:52px;height:30px;border-radius:9px;background:rgba(255,255,255,.18);border:0;cursor:pointer;flex:none}
.rd-toggle i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:7px;background:#fff;transition:transform .15s}
.rd-toggle.on{background:#3EE08F}.rd-toggle.on i{transform:translateX(22px)}
@media (orientation:landscape) and (max-height:520px){
  .rd-home{padding-top:calc(var(--safe-top) + 3.4rem)}
  .rd-logo .l1{font-size:clamp(34px,9vh,64px)}.rd-logo .l2{font-size:clamp(40px,11vh,76px)}
      .rd-powers{top:calc(var(--safe-top) + 74px)}
  .rd-boss{top:calc(var(--safe-top) + 64px)}
  .rd-intro{top:calc(var(--safe-top) + 10%)}
}

.rd-zone{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;opacity:.92}
.rd-bossbar{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 112px);width:min(440px,82vw);padding:7px 10px 9px;text-align:center}
.rd-bossbar .rd-mbar{width:100%;height:13px}
/* touch: the action pad (FIRE, JUMP, GRENADE, ABILITY, RELOAD, SWAP) */
.rd-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 16px);width:226px;height:226px;pointer-events:none}
.rd-b{position:absolute;pointer-events:auto;display:grid;place-items:center;border-radius:22px;border:2px solid rgba(255,255,255,.35);color:#fff;
  box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -6px 0 rgba(0,0,0,.25),0 7px 0 rgba(0,0,0,.35),0 16px 30px -12px rgba(0,0,0,.6);transition:transform .07s,box-shadow .07s}
.rd-b.on{transform:translateY(5px) scale(.96);box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -3px 0 rgba(0,0,0,.25),0 2px 0 rgba(0,0,0,.35)}
.rd-b small{position:absolute;bottom:6px;font-weight:900;font-size:9.5px;letter-spacing:.12em;opacity:.95}
.rd-b em{position:absolute;top:-7px;right:-7px;min-width:24px;height:22px;padding:0 5px;border-radius:8px;background:#141228;border:2px solid rgba(255,255,255,.3);font-style:normal;font-weight:900;font-size:12px;display:grid;place-items:center}
.rd-use{right:0;bottom:0;width:108px;height:108px;border-radius:30px;background:linear-gradient(180deg,rgba(255,196,61,.82),rgba(216,120,20,.7))}
.rd-use.gun{background:linear-gradient(180deg,rgba(255,92,92,.76),rgba(200,30,60,.62))}
.rd-jumpb{right:118px;bottom:2px;width:70px;height:70px;background:linear-gradient(180deg,rgba(124,245,255,.55),rgba(46,155,255,.45))}
@keyframes rd-glow{50%{box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 0 0 6px rgba(255,214,63,.35),0 7px 0 rgba(0,0,0,.35)}}
/* desktop: the tool bar */
.rd-tools{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 52px);display:flex;gap:6px;pointer-events:none}
.rd-slot{position:relative;width:64px;height:58px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:10.5px;text-align:center;line-height:1.05;padding-top:4px}
.rd-slot.on{outline:3px solid var(--acc);outline-offset:-1px;background:rgba(40,34,70,.9)}
.rd-slot i{position:absolute;top:3px;left:5px;font-style:normal;font-size:10px;opacity:.6}
.rd-slot u{text-decoration:none;font-size:11px;color:#FFE45C}
@media (orientation:landscape) and (max-height:520px){
  .rd-bossbar{top:calc(var(--safe-top) + 70px)}
}
/* upright screens: the HUD column runs down the left and the radar sits under the coins (150–242px), so notices go
   below the radar (wrapping, never cut off), pop-ups a little lower, and the boss bar joins the left column */
@media (orientation:portrait){
  .rd-toastwrap{top:calc(var(--safe-top) + 252px)}
  .rd-toast{white-space:normal;max-width:min(100%,300px);text-align:center;line-height:1.25}
  .rd-popwrap{top:41%}.rd-streakwrap{top:49%}
  .rd-bossbar{left:calc(var(--safe-left) + 10px);transform:none;top:calc(var(--safe-top) + 178px);width:min(300px,calc(100vw - 134px))}
}

/* the raid: the zone's target, the gun, the ability, perks, cards, the raider picker */
.rd-obj{margin-top:6px;padding:6px 9px 7px;border-radius:11px;width:min(62vw,300px)}
.rd-obj p{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:900;font-size:12.5px;line-height:1.1}
.rd-obj p b{color:var(--acc);font-family:var(--font-pixel),monospace;font-size:14px}
.rd-obj .rd-mbar{width:100%;height:8px;margin-top:5px}
.rd-obj.done{border-color:rgba(62,224,143,.6)}
.rd-zone{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;opacity:.92}
.rd-perks{display:flex;flex-wrap:wrap;gap:3px;margin-top:5px;max-width:min(60vw,300px)}
.rd-perks span{display:inline-flex;align-items:center;gap:1px;padding:1px 5px;border-radius:7px;background:rgba(10,12,30,.72);font-size:11px;font-weight:900;line-height:16px}
.rd-perks span i{font-style:normal;font-size:9px;opacity:.85}
.rd-gun{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:14px;pointer-events:none}
.rd-gun .n{font-family:var(--font-pixel),monospace;font-weight:700;font-size:26px;line-height:1}
.rd-gun .n small{font-size:14px;opacity:.6}
.rd-gun .k{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.rd-gun .alt{font-size:10.5px;font-weight:800;opacity:.7}
.rd-slots{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 52px);display:flex;gap:6px;pointer-events:none}
.rd-abilring{position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);transform:rotate(-90deg)}
.rd-fireb{right:0;bottom:0;width:108px;height:108px;border-radius:30px;background:linear-gradient(180deg,rgba(255,92,92,.78),rgba(200,30,60,.64))}
.rd-gren{right:126px;bottom:84px;width:62px;height:62px;border-radius:20px;background:linear-gradient(180deg,rgba(110,200,90,.7),rgba(40,110,40,.6))}
.rd-abil{right:18px;bottom:120px;width:72px;height:72px;border-radius:50%;background:linear-gradient(180deg,rgba(185,138,255,.72),rgba(100,50,200,.62))}
.rd-abil.ready{animation:rd-glow 1.2s ease-in-out infinite}
.rd-abil.wait{filter:saturate(.35) brightness(.8)}
@keyframes rd-glow{50%{box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 0 0 6px rgba(185,138,255,.4),0 7px 0 rgba(0,0,0,.35)}}
.rd-reload{right:100px;bottom:164px;width:54px;height:46px;border-radius:15px;background:rgba(20,18,40,.82)}
.rd-swapb{right:160px;bottom:158px;width:58px;height:50px;border-radius:16px;background:rgba(20,18,40,.82)}
.rd-swapb small,.rd-reload small{bottom:3px;font-size:8.5px}
.rd-cards{position:absolute;inset:0;z-index:15;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:calc(var(--safe-top) + 60px) 12px calc(var(--safe-bottom) + 30px);background:radial-gradient(circle at 50% 45%,rgba(20,14,46,.55),rgba(6,6,18,.82));pointer-events:auto}
.rd-cards .row{display:flex;gap:12px;justify-content:center;width:100%;max-width:720px}
.rd-card{flex:1;max-width:220px;min-height:210px;border-radius:20px;padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;cursor:pointer;color:#fff;
  background:linear-gradient(180deg,rgba(40,34,82,.96),rgba(16,14,38,.96));border:3px solid var(--rc);box-shadow:0 8px 0 rgba(0,0,0,.45),0 0 30px -6px var(--rc),inset 0 2px 0 rgba(255,255,255,.12);transition:transform .12s}
.rd-card:active{transform:translateY(4px) scale(.98)}
.rd-card .ic{font-size:40px;line-height:1;filter:drop-shadow(0 4px 0 rgba(0,0,0,.4))}
.rd-card .rar{font-size:10px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;color:var(--rc)}
.rd-card .nm{font-family:var(--font-pixel),monospace;font-weight:700;font-size:19px;line-height:1.05}
.rd-card .ln{font-size:13px;font-weight:700;opacity:.88}
.rd-card .lv{margin-top:auto;font-size:11px;font-weight:900;opacity:.7}
.rd-heroes{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:4px 2px 8px;width:min(430px,100%);scroll-snap-type:x mandatory}
.rd-heroes::-webkit-scrollbar{display:none}
.rd-hero{position:relative;flex:none;width:86px;border-radius:16px;padding:8px 4px 7px;text-align:center;background:rgba(10,12,30,.72);border:2px solid rgba(255,255,255,.14);color:#fff;cursor:pointer;scroll-snap-align:center}
.rd-hero.sel{border-color:var(--acc);background:rgba(30,30,70,.9);box-shadow:0 0 18px -4px var(--acc)}
.rd-hero.lock{opacity:.62}
.rd-hero canvas{display:block;width:54px;height:66px;margin:0 auto;image-rendering:pixelated}
.rd-hero p{font-weight:900;font-size:12.5px;line-height:1.1;margin-top:3px}
.rd-hero small{display:block;font-size:9.5px;font-weight:800;opacity:.75}
.rd-boost{position:absolute;right:calc(var(--safe-right) + 10px);top:calc(var(--safe-top) + 240px);padding:6px 10px;border-radius:12px;font-weight:900;font-size:13px}
.rd-streak{font-family:var(--font-pixel),monospace;font-weight:700;font-size:28px;color:#FFD23F;text-shadow:2px 2px 0 #14102a,-2px -2px 0 #14102a,2px -2px 0 #14102a,-2px 2px 0 #14102a;pointer-events:none;white-space:nowrap}
.rd-core{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 112px);width:min(360px,70vw);padding:6px 10px 8px;text-align:center}
.rd-core .rd-mbar{width:100%;height:10px}
@media (orientation:portrait){
  .rd-core{left:calc(var(--safe-left) + 10px);transform:none;top:calc(var(--safe-top) + 226px);width:min(260px,calc(100vw - 134px))}
  .rd-boost{top:calc(var(--safe-top) + 258px)}
  .rd-cards .row{flex-direction:column;align-items:center}
  .rd-card{width:min(320px,86vw);max-width:none;min-height:0;flex-direction:row;text-align:left;padding:12px 14px}
  .rd-card .ic{font-size:34px}
  .rd-card .lv{margin:0 0 0 auto}
}
@media (orientation:landscape) and (max-height:800px){
  .rd-home{padding-top:calc(var(--safe-top) + 3.6rem);padding-bottom:calc(var(--safe-bottom) + .8rem)}
  .rd-tag{display:none}
  .rd-raidcard{padding:10px 12px}
  .rd-hero{width:74px;padding:6px 3px 5px}
  .rd-hero canvas{width:40px;height:50px}
}
@media (orientation:landscape) and (max-height:520px){
  .rd-cards{padding-top:calc(var(--safe-top) + 20px)}
  .rd-card{min-height:150px}
}
`;
