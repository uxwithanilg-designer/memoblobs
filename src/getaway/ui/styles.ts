// Getaway Gunner's interface: a 2026 arcade-racing look — dark glass panels (solid, no blur, so phones stay smooth)
// with a sunset-to-neon racing stripe, skewed road-sign chips, chunky pixel lettering with a stepped chrome shadow,
// colours that follow the world (--acc), safe areas on every edge, and a thumb pad (FIRE, GRENADE, ability, RELOAD,
// SWAP) on phones; the whole rest of the screen aims. Animations are transform/opacity only.
export const GG_CSS = `
.gg-root{position:absolute;inset:0;overflow:hidden;background:#0a0814;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none;cursor:crosshair}
.gg-root *{box-sizing:border-box}
.gg-host{position:absolute;inset:0}
.gg-px{font-family:var(--font-pixel),monospace;letter-spacing:.02em}
.gg-ui{position:absolute;inset:0;pointer-events:none;z-index:5;cursor:default}
.gg-ui > *{pointer-events:auto}
.gg-panel{position:relative;background:linear-gradient(180deg,rgba(20,16,36,.9),rgba(10,8,22,.9));border:1.5px solid rgba(255,255,255,.12);border-radius:14px;box-shadow:0 4px 0 rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.12),0 16px 34px -16px rgba(0,0,0,.8)}
.gg-stripe::before{content:"";position:absolute;left:10px;right:10px;top:-1.5px;height:3px;border-radius:2px;background:linear-gradient(90deg,#FF5A3A,#FFB627 35%,var(--acc) 70%,#4AF0FF)}
.gg-pill{display:inline-flex;align-items:center;gap:.38rem;border-radius:12px;padding:.32rem .66rem .32rem .4rem;font-weight:800;font-size:15px;line-height:1}
.gg-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;border:0;border-radius:14px;font-weight:800;cursor:pointer;color:#16102a;
  background:linear-gradient(180deg,#fff 0%,#e6e0f2 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),inset 0 -4px 0 rgba(0,0,0,.12),0 5px 0 #8a7fa8,0 12px 22px -10px rgba(0,0,0,.6);transition:transform .1s ease,box-shadow .1s ease}
.gg-btn:active{transform:translateY(4px);box-shadow:inset 0 3px 0 rgba(255,255,255,.9),0 1px 0 #8a7fa8}
.gg-cta{color:#200800;background:linear-gradient(180deg,#FFE97A 0%,#FFB627 45%,#FF5A3A 100%);box-shadow:inset 0 3px 0 rgba(255,255,255,.55),inset 0 -5px 0 rgba(150,30,0,.35),0 6px 0 #A8320C,0 18px 34px -10px rgba(255,110,40,.75)}
.gg-cta:active{box-shadow:inset 0 3px 0 rgba(255,255,255,.55),0 2px 0 #A8320C}
.gg-ghost{color:#fff;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2),inset 0 2px 0 rgba(255,255,255,.1),0 4px 0 rgba(0,0,0,.4)}
.gg-ghost:active{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)}
.gg-shine::after{content:"";position:absolute;inset:4px 10% auto;height:34%;border-radius:8px;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none}
/* the title: pixel letters with a stepped chrome-and-shadow extrusion, tilted like a road sign */
.gg-logo{display:flex;flex-direction:column;align-items:center;line-height:.84;transform:skewY(-5deg);filter:drop-shadow(0 14px 24px rgba(0,0,0,.55))}
.gg-logo span{display:inline-block;font-family:var(--font-pixel),monospace;font-weight:700;color:var(--c);
  text-shadow:2px 2px 0 var(--d),4px 4px 0 var(--d),6px 6px 0 var(--d),8px 8px 0 rgba(0,0,0,.4),-2px -2px 0 #120a1e,2px -2px 0 #120a1e,-2px 2px 0 #120a1e;animation:gg-in .7s cubic-bezier(.3,1.6,.5,1) both,gg-bob 3.2s ease-in-out infinite}
@keyframes gg-in{0%{transform:translateX(-60%) scale(.6);opacity:0}100%{transform:none;opacity:1}}
@keyframes gg-bob{50%{transform:translateY(-3%)}}
.gg-tag{font-weight:800;font-size:12.5px;letter-spacing:.24em;text-transform:uppercase;color:rgba(255,255,255,.9);text-shadow:0 2px 6px rgba(0,0,0,.7)}
/* home */
.gg-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;
  padding:calc(var(--safe-top) + 4.2rem) calc(var(--safe-right) + 1rem) calc(var(--safe-bottom) + 1.1rem) calc(var(--safe-left) + 1rem);
  background:linear-gradient(180deg,rgba(8,6,18,.2) 0%,rgba(8,6,18,0) 32%,rgba(8,6,18,.68) 100%)}
.gg-runcard{width:min(440px,100%);padding:13px 14px}
.gg-bar{height:9px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.3)}
.gg-bar i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#FF5A3A,#FFB627,var(--acc));box-shadow:0 0 12px var(--acc);transition:width .25s}
.gg-crew{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;padding:4px 2px 8px;width:min(440px,100%);scroll-snap-type:x mandatory}
.gg-crew::-webkit-scrollbar{display:none}
.gg-mate{position:relative;flex:none;width:80px;border-radius:15px;padding:7px 4px 6px;text-align:center;background:rgba(14,10,28,.78);border:1.5px solid rgba(255,255,255,.12);color:#fff;cursor:pointer;scroll-snap-align:center}
.gg-mate.sel{border-color:var(--acc);background:rgba(36,24,64,.92);box-shadow:0 0 18px -4px var(--acc)}
.gg-mate.lock{opacity:.6}
.gg-mate canvas{display:block;width:48px;height:60px;margin:0 auto;image-rendering:pixelated}
.gg-mate p{font-weight:900;font-size:12px;line-height:1.1;margin-top:3px}
.gg-mate small{display:block;font-size:9px;font-weight:800;opacity:.75}
/* HUD */
.gg-hud{position:absolute;inset:0;pointer-events:none}
.gg-top{position:absolute;left:calc(var(--safe-left) + 10px);right:calc(var(--safe-right) + 64px);top:calc(var(--safe-top) + 8px);display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.gg-chip{padding:6px 11px 7px 7px;display:flex;align-items:center;gap:8px;max-width:min(64vw,340px)}
.gg-badge{display:grid;place-items:center;min-width:36px;height:36px;padding:0 6px;border-radius:9px;transform:skewX(-8deg);background:linear-gradient(180deg,var(--acc),color-mix(in srgb,var(--acc) 50%,#000));font-family:var(--font-pixel),monospace;font-weight:700;font-size:16px;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),inset 0 -3px 0 rgba(0,0,0,.25)}
.gg-sec{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;opacity:.92}
.gg-meters{display:flex;flex-direction:column;gap:5px;margin-top:6px;width:max-content}
.gg-meter{display:flex;align-items:center;gap:6px;padding:4px 8px 4px 6px;border-radius:10px}
.gg-mbar{position:relative;width:clamp(96px,26vw,168px);height:10px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden;box-shadow:inset 0 2px 0 rgba(0,0,0,.35)}
.gg-mbar i{position:absolute;inset:0 auto 0 0;transition:width .15s linear,background .3s}
.gg-mbar i::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(0,0,0,0) 0 9px,rgba(0,0,0,.28) 9px 10px)}
.gg-obj{margin-top:6px;padding:6px 9px 7px;border-radius:11px;width:min(64vw,310px)}
.gg-obj p{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:900;font-size:12.5px;line-height:1.1}
.gg-obj p b{color:var(--acc);font-family:var(--font-pixel),monospace;font-size:14px;white-space:nowrap}
.gg-obj .gg-mbar{width:100%;height:7px;margin-top:5px}
.gg-low{animation:gg-blink .5s steps(2) infinite}
@keyframes gg-blink{50%{opacity:.35}}
.gg-bossbar{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--safe-top) + 10px);width:min(460px,60vw);padding:7px 11px 9px;text-align:center;z-index:2}
.gg-bossbar .gg-mbar{width:100%;height:13px}
.gg-pips{display:flex;gap:4px;justify-content:center;margin-top:5px}
.gg-pips i{width:16px;height:6px;border-radius:2px;background:#FF8A3D;box-shadow:0 0 8px #FF8A3D}
.gg-pips i.off{background:rgba(255,255,255,.18);box-shadow:none}
.gg-combo{position:absolute;right:calc(var(--safe-right) + 14px);top:38%;font-family:var(--font-pixel),monospace;font-weight:700;font-size:30px;color:#FFD23F;text-shadow:2px 2px 0 #120a1e,-2px -2px 0 #120a1e,2px -2px 0 #120a1e,-2px 2px 0 #120a1e;pointer-events:none;transform:skewX(-8deg)}
.gg-combo small{display:block;font-size:12px;letter-spacing:.12em;color:#fff}
/* desktop: the weapon card and the key hints */
.gg-loadout{position:absolute;left:calc(var(--safe-left) + 12px);bottom:calc(var(--safe-bottom) + 14px);display:flex;gap:6px;pointer-events:none}
.gg-slot{position:relative;min-width:68px;height:60px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:10.5px;text-align:center;line-height:1.05;padding:4px 8px 0}
.gg-slot.on{outline:2.5px solid var(--acc);outline-offset:-1px;background:rgba(44,30,76,.92)}
.gg-slot i{position:absolute;top:3px;left:6px;font-style:normal;font-size:10px;opacity:.6}
.gg-slot u{text-decoration:none;font-size:13px;color:#FFE45C;font-family:var(--font-pixel),monospace}
.gg-slot.pw{background:linear-gradient(180deg,rgba(90,40,150,.92),rgba(40,20,80,.92))}
.gg-slot.pw.on{outline-color:#B98AFF}
.gg-stats{display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;margin-top:6px;font-size:10px;font-weight:800;opacity:.85;text-align:left}
.gg-stats b{color:#FFE45C;font-family:var(--font-pixel),monospace;font-weight:700}
.gg-gun{cursor:default}
.gg-gun canvas{width:96px;height:48px}
.gg-plist{display:flex;flex-wrap:wrap;gap:6px}
.gg-plist span{padding:4px 9px;border-radius:8px;background:rgba(255,255,255,.06);border:1px solid;font-size:12px}
.gg-bombrow{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.06);font-size:13px;line-height:1.2}
.gg-keys{position:absolute;bottom:calc(var(--safe-bottom) + 12px);right:calc(var(--safe-right) + 12px);font-size:12px;font-weight:800;opacity:.85;white-space:nowrap;padding:6px 12px;border-radius:12px;pointer-events:none}
/* touch: aim anywhere, the pad on the right */
.gg-aim{position:absolute;inset:0;pointer-events:auto}
.gg-pad{position:absolute;right:calc(var(--safe-right) + 12px);bottom:calc(var(--safe-bottom) + 14px);width:232px;height:220px;pointer-events:none}
.gg-b{position:absolute;pointer-events:auto;display:grid;place-items:center;border-radius:22px;border:2px solid rgba(255,255,255,.32);color:#fff;
  box-shadow:inset 0 3px 0 rgba(255,255,255,.32),inset 0 -6px 0 rgba(0,0,0,.25),0 7px 0 rgba(0,0,0,.38),0 16px 30px -12px rgba(0,0,0,.6);transition:transform .07s,box-shadow .07s}
.gg-b.on{transform:translateY(5px) scale(.96);box-shadow:inset 0 3px 0 rgba(255,255,255,.32),0 2px 0 rgba(0,0,0,.38)}
.gg-b small{position:absolute;bottom:6px;font-weight:900;font-size:9px;letter-spacing:.12em;opacity:.95}
.gg-b em{position:absolute;top:-7px;right:-7px;min-width:24px;height:22px;padding:0 5px;border-radius:8px;background:#140e26;border:2px solid rgba(255,255,255,.3);font-style:normal;font-weight:900;font-size:12px;display:grid;place-items:center}
.gg-fire{right:0;bottom:0;width:106px;height:106px;border-radius:32px;background:linear-gradient(180deg,rgba(255,110,70,.82),rgba(210,40,60,.68))}
.gg-gren{right:122px;bottom:6px;width:64px;height:64px;border-radius:20px;background:linear-gradient(180deg,rgba(110,200,90,.72),rgba(40,110,40,.6))}
.gg-abil{right:16px;bottom:120px;width:74px;height:74px;border-radius:50%;background:linear-gradient(180deg,rgba(74,240,255,.62),rgba(40,90,200,.6))}
.gg-abil.ready{animation:gg-glow 1.2s ease-in-out infinite}
.gg-abil.wait{filter:saturate(.35) brightness(.8)}
.gg-abil.act{background:linear-gradient(180deg,rgba(255,214,63,.85),rgba(255,120,40,.7))}
@keyframes gg-glow{50%{box-shadow:inset 0 3px 0 rgba(255,255,255,.32),0 0 0 6px rgba(74,240,255,.38),0 7px 0 rgba(0,0,0,.38)}}
.gg-abring{position:absolute;inset:-4px;width:calc(100% + 8px);height:calc(100% + 8px);transform:rotate(-90deg)}
.gg-fire.pw{background:linear-gradient(180deg,rgba(185,138,255,.85),rgba(110,40,200,.72))}
.gg-gren{background:linear-gradient(180deg,rgba(255,120,70,.78),rgba(150,40,30,.66))}
.gg-next{right:194px;bottom:20px;width:36px;height:36px;border-radius:12px;background:rgba(20,14,40,.84)}
.gg-reload{right:124px;bottom:82px;width:58px;height:44px;border-radius:15px;background:rgba(20,14,40,.84)}
.gg-swap{right:104px;bottom:138px;width:76px;height:50px;border-radius:16px;background:rgba(60,40,110,.86)}
.gg-swap.pw{background:rgba(110,50,190,.9)}
.gg-swap small,.gg-reload small{bottom:3px;font-size:8.5px}
/* centre messages: static full-width rows (the motion is on the child) */
.gg-wrap{position:absolute;left:0;right:0;display:flex;justify-content:center;pointer-events:none;padding:0 12px}
.gg-popwrap{top:30%;transform:translateY(-50%);z-index:9}.gg-toastwrap{top:calc(var(--safe-top) + 160px);z-index:12}.gg-clearwrap{top:14%;z-index:10}
.gg-pop{text-align:center;pointer-events:none;max-width:94vw}
.gg-big{font-family:var(--font-pixel),monospace;font-weight:700;font-size:clamp(34px,10vw,76px);line-height:.95;color:#fff;transform:skewX(-6deg);
  text-shadow:2px 2px 0 #120a1e,-2px -2px 0 #120a1e,2px -2px 0 #120a1e,-2px 2px 0 #120a1e,4px 5px 0 rgba(0,0,0,.5)}
.gg-sub{margin-top:8px;font-weight:800;font-size:15px;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.75)}
.gg-kicker{display:inline-block;padding:6px 14px;border-radius:8px;transform:skewX(-10deg);background:linear-gradient(90deg,#FF5A3A,#FFB627);color:#1a0800;font-weight:900;font-size:13px;letter-spacing:.14em;text-transform:uppercase;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 4px 0 rgba(0,0,0,.4)}
.gg-goal{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:7px 13px;border-radius:11px;font-weight:800;font-size:15px;max-width:94vw}
.gg-intro{position:absolute;left:0;right:0;top:calc(var(--safe-top) + 15%);text-align:center;pointer-events:none;padding:0 16px;z-index:8}
.gg-legs{display:flex;gap:5px;justify-content:center;margin-top:9px;flex-wrap:wrap;max-width:min(94vw,720px);margin-left:auto;margin-right:auto}
.gg-legs span{padding:3px 9px;border-radius:7px;background:rgba(16,12,32,.88);border:1px solid rgba(255,255,255,.16);font-weight:900;font-size:11.5px}
.gg-mods{display:flex;gap:6px;justify-content:center;margin-top:8px;flex-wrap:wrap}
.gg-mods span{padding:4px 10px;border-radius:8px;background:rgba(255,70,120,.86);font-weight:900;font-size:12px;letter-spacing:.06em}
.gg-skip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--safe-bottom) + 24px);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;opacity:.7;pointer-events:none}
.gg-clear{text-align:center;pointer-events:none;width:min(92vw,540px)}
.gg-toast{padding:8px 15px;border-radius:12px;font-weight:800;white-space:nowrap;pointer-events:none;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gg-veil{position:absolute;inset:0;background:rgba(4,3,12,.58);z-index:19}
.gg-sheet{position:absolute;inset:auto 0 0 0;max-height:88%;display:flex;flex-direction:column;border-radius:24px 24px 0 0;padding:14px calc(var(--safe-right) + 16px) calc(var(--safe-bottom) + 16px) calc(var(--safe-left) + 16px);
  background:linear-gradient(180deg,#261b3c,#130e24);box-shadow:0 -6px 0 rgba(255,255,255,.05),0 -20px 50px -10px rgba(0,0,0,.6);z-index:20;cursor:default}
.gg-grab{width:46px;height:6px;border-radius:3px;background:rgba(255,255,255,.25);margin:0 auto 12px}
.gg-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;margin:0 -4px;padding:0 4px}
.gg-scroll::-webkit-scrollbar{display:none}
.gg-tabs{display:flex;gap:6px;margin-bottom:12px}
.gg-tabs button{flex:1;padding:9px 0;border-radius:11px;font-weight:800;background:rgba(255,255,255,.08);color:#fff;border:0;cursor:pointer}
.gg-tabs button.on{background:linear-gradient(90deg,#FF5A3A,#FFB627);color:#1a0800;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 3px 0 rgba(0,0,0,.35)}
.gg-up{display:flex;align-items:center;gap:10px;padding:10px;border-radius:13px;background:rgba(255,255,255,.06);margin-top:8px}
.gg-dots{display:flex;gap:3px;margin-top:5px;flex-wrap:wrap}
.gg-dots i{width:11px;height:7px;border-radius:2px;background:rgba(255,255,255,.16)}
.gg-dots i.on{background:#FFB627;box-shadow:0 0 8px #FFB627}
.gg-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}
.gg-card{border-radius:16px;padding:10px;background:rgba(255,255,255,.06);border:2px solid transparent;text-align:center;color:#fff;cursor:pointer}
.gg-card.sel{border-color:#FFB627;background:rgba(255,255,255,.12)}
.gg-card canvas{display:block;width:96px;height:96px;margin:0 auto;image-rendering:pixelated}
.gg-worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.gg-world{position:relative;border-radius:16px;overflow:hidden;aspect-ratio:16/11;background:#222;box-shadow:0 4px 0 rgba(0,0,0,.45)}
.gg-world canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.gg-world .gg-wl{position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(0deg,rgba(0,0,0,.82),rgba(0,0,0,0));font-weight:800;font-size:14px}
.gg-world.lock{filter:grayscale(.85) brightness(.55)}
.gg-world.now{outline:3px solid #FFB627;outline-offset:-3px}
.gg-toggle{position:relative;width:52px;height:30px;border-radius:9px;background:rgba(255,255,255,.18);border:0;cursor:pointer;flex:none}
.gg-toggle i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:7px;background:#fff;transition:transform .15s}
.gg-toggle.on{background:#3EE08F}.gg-toggle.on i{transform:translateX(22px)}
/* upright phones: notices below the HUD column, the boss bar joins the left column */
@media (orientation:portrait){
  .gg-toastwrap{top:calc(var(--safe-top) + 206px)}
  .gg-toast{white-space:normal;max-width:min(100%,300px);text-align:center;line-height:1.25}
  .gg-popwrap{top:40%}
  .gg-bossbar{left:calc(var(--safe-left) + 10px);transform:none;top:calc(var(--safe-top) + 160px);width:min(300px,calc(100vw - 30px))}
  .gg-combo{top:30%}
}
@media (orientation:landscape) and (max-height:800px){
  .gg-home{padding-top:calc(var(--safe-top) + 3.4rem);padding-bottom:calc(var(--safe-bottom) + .7rem)}
  .gg-tag{display:none}
  .gg-runcard{padding:9px 12px}
  .gg-mate{width:70px;padding:5px 3px 5px}
  .gg-mate canvas{width:38px;height:48px}
}
@media (orientation:landscape) and (max-height:520px){
  .gg-home{padding-top:calc(var(--safe-top) + 2.8rem)}
  .gg-intro{top:calc(var(--safe-top) + 8%)}
  .gg-bossbar{top:calc(var(--safe-top) + 6px);width:min(360px,46vw)}
  .gg-pad{transform:scale(.86);transform-origin:right bottom}
}
`;
