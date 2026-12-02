// Throttle Isles' own look for its screens: sky-glass panels (deep blue with a sunset-gold edge), chunky 3D pixel
// buttons that press in, a pixel logo stacked in layers, an app-style bottom bar and bottom sheets on phones, and the
// HUD (the speedometer, fuel and nitro gauges, the section card with its job, the course bar, boss bars, trick
// call-outs, the falling-bridge warning, thumb pads). Scoped to .ti-root; every panel has a solid translucent fill so it
// reads fine without blur (phones turn blur off).
export const TI_CSS = `
.ti-root{position:relative;width:100%;height:100%;overflow:hidden;background:#06101f;color:#F4F6FF;font-family:var(--font-body,system-ui),system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.ti-root *{box-sizing:border-box}
.ti-host{position:absolute;inset:0}
.ti-px{font-family:var(--font-pixel),monospace;letter-spacing:.02em}
.ti-ui{position:absolute;inset:0;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.ti-ui>*{pointer-events:auto}
.ti-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,transparent 45%,rgba(2,8,22,.72) 100%)}
.ti-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(4,12,30,.55) 0%,transparent 28%,transparent 55%,rgba(4,12,30,.85) 100%)}
.ti-panel{background:rgba(10,22,46,.78);border:2px solid rgba(255,255,255,.1);border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08)}
html:not(.perf-lite) .ti-panel{backdrop-filter:blur(10px)}
.ti-edge{position:relative}
.ti-edge:before{content:"";position:absolute;inset:-2px;border-radius:inherit;padding:2px;background:linear-gradient(130deg,var(--acc,#FFB627),transparent 40%,transparent 60%,#3AC8FF);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none;opacity:.9}
/* the logo: stacked pixel layers that drop in */
.ti-logo{display:flex;flex-direction:column;align-items:center;line-height:.86;filter:drop-shadow(0 10px 0 rgba(0,0,0,.35))}
.ti-logo span{font-family:var(--font-pixel),monospace;font-weight:700;color:var(--c);text-shadow:0 3px 0 var(--d),0 6px 0 var(--d),0 9px 0 var(--d),0 12px 0 #000,0 0 30px var(--g,transparent);animation:tiDrop .7s cubic-bezier(.2,1.6,.4,1) both;letter-spacing:.04em;white-space:nowrap}
@keyframes tiDrop{0%{transform:translateY(-60px) scale(.9);opacity:0}100%{transform:none;opacity:1}}
.ti-tag{font-weight:800;letter-spacing:.24em;text-transform:uppercase;font-size:clamp(10px,1.6vh,13px);color:#FFE3A0;text-shadow:0 2px 0 rgba(0,0,0,.6)}
/* buttons */
.ti-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45em;border:0;cursor:pointer;font-weight:900;text-transform:uppercase;letter-spacing:.06em;border-radius:14px;color:#0A0A14;background:linear-gradient(180deg,#FFE07A,#FF9A1F);box-shadow:0 6px 0 #A8520A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6);transition:transform .08s,box-shadow .08s,filter .15s}
.ti-btn:active{transform:translateY(5px);box-shadow:0 1px 0 #A8520A,0 4px 8px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6)}
.ti-btn:disabled{filter:grayscale(1) brightness(.7);cursor:default}
.ti-btn.v{background:linear-gradient(180deg,#7AE0FF,#3AC8FF);color:#fff;box-shadow:0 6px 0 #1E5A8A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.4)}
.ti-btn.v:active{box-shadow:0 1px 0 #1E5A8A}
.ti-btn.g{background:rgba(255,255,255,.08);color:#F4F6FF;box-shadow:0 4px 0 rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.14)}
.ti-btn.g:active{box-shadow:0 1px 0 rgba(0,0,0,.45)}
.ti-play{font-family:var(--font-pixel),monospace;font-size:clamp(22px,3.6vh,32px);padding:.5em 1.6em;border-radius:18px;animation:tiPulse 2.2s ease-in-out infinite}
@keyframes tiPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.15) drop-shadow(0 0 18px rgba(255,182,39,.55))}}
.ti-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font-weight:900;font-size:14px;background:rgba(8,18,40,.8);border:2px solid rgba(255,255,255,.12)}
.ti-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-weight:800;font-size:11px;letter-spacing:.06em;text-transform:uppercase;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.ti-bar{height:9px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}
.ti-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--acc,#FFB627),#FFF3C8);transition:width .25s}
/* home */
.ti-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:max(16px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom))}
.ti-card{width:min(560px,100%);padding:14px 16px}
.ti-heroes{display:flex;gap:10px;overflow-x:auto;width:min(760px,100%);padding:6px 4px 10px;scroll-snap-type:x mandatory;scrollbar-width:none}
.ti-heroes::-webkit-scrollbar{display:none}
.ti-hero{flex:0 0 auto;width:86px;scroll-snap-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px 7px;border-radius:16px;cursor:pointer;background:rgba(10,22,46,.75);border:2px solid rgba(255,255,255,.1);transition:transform .12s,border-color .12s}
.ti-hero canvas{width:52px;height:60px;image-rendering:pixelated}
.ti-hero p{font-weight:900;font-size:12px;margin:0}
.ti-hero small{font-size:9.5px;opacity:.75;font-weight:700;text-align:center;line-height:1.1}
.ti-hero.sel{border-color:var(--acc,#FFB627);transform:translateY(-4px);box-shadow:0 0 0 3px rgba(255,182,39,.25),0 8px 20px rgba(0,0,0,.4)}
.ti-hero.lock{opacity:.62}
.ti-nav{display:flex;gap:6px;justify-content:center;width:min(560px,100%)}
.ti-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:14px;font-size:10.5px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;background:rgba(10,22,46,.75);border:2px solid rgba(255,255,255,.1);color:#E8ECFF;cursor:pointer}
.ti-tab svg{width:20px;height:20px}
.ti-tab:active{transform:translateY(2px)}
/* bottom sheets */
.ti-sheetwrap{position:absolute;inset:0;background:rgba(3,4,12,.55);display:flex;align-items:flex-end;justify-content:center;z-index:30}
.ti-sheet{width:min(720px,100%);max-height:86%;display:flex;flex-direction:column;border-radius:22px 22px 0 0;padding:12px 14px max(14px,env(safe-area-inset-bottom));animation:tiUp .28s cubic-bezier(.2,1.2,.4,1) both}
@media (min-width:900px) and (min-height:560px){.ti-sheetwrap{align-items:center}.ti-sheet{border-radius:22px;max-height:80%}}
@keyframes tiUp{0%{transform:translateY(40px);opacity:0}100%{transform:none;opacity:1}}
.ti-sheet h2{font-family:var(--font-pixel),monospace;font-size:20px;margin:0}
.ti-grab{width:44px;height:5px;border-radius:9px;background:rgba(255,255,255,.25);margin:0 auto 8px}
.ti-scroll{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
.ti-row{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
.ti-stat{display:flex;flex-direction:column;align-items:center;min-width:42px}
.ti-stat b{font-size:14px}.ti-stat i{font-style:normal;font-size:9px;opacity:.65;font-weight:800;letter-spacing:.08em}
/* the HUD */
.ti-hud{position:absolute;inset:0;pointer-events:none}
.ti-hud .tl{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start}
.ti-hud .tc{position:absolute;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);width:min(440px,52vw);display:flex;flex-direction:column;gap:6px;align-items:stretch}
.ti-hud .tr{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(62px,calc(env(safe-area-inset-top) + 54px));display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.ti-face{width:46px;height:52px;border-radius:12px;padding:2px;image-rendering:pixelated}
@keyframes tiBlink{50%{filter:brightness(1.5)}}
.ti-phasecard{padding:7px 12px 9px}
.ti-phasecard .k{font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;opacity:.75}
.ti-phasecard .n{font-family:var(--font-pixel),monospace;font-size:clamp(12px,1.9vh,16px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ti-phasecard .g{font-size:11.5px;font-weight:700;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ti-bossbar{padding:6px 10px}
.ti-bossbar .bar{height:10px;border-radius:4px;background:rgba(0,0,0,.6);overflow:hidden;border:1px solid rgba(255,255,255,.2)}
.ti-bossbar .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF3AD8,#FF8A3D);transition:width .2s}
.ti-toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;font-weight:900;font-size:clamp(12px,1.9vh,15px);white-space:nowrap;background:rgba(6,14,32,.86);border:2px solid var(--tc,#FFB627);color:var(--tc,#FFB627);pointer-events:none;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
.ti-banner{position:absolute;left:0;right:0;top:25%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;text-align:center;padding:0 12px}
.ti-banner .kick{font-weight:900;letter-spacing:.3em;text-transform:uppercase;font-size:clamp(10px,1.7vh,14px);color:#fff;opacity:.85;text-shadow:0 2px 0 #000}
.ti-banner .big{font-family:var(--font-pixel),monospace;font-weight:700;font-size:clamp(28px,7vh,64px);line-height:1;color:var(--bc,#FFB627);text-shadow:0 4px 0 rgba(0,0,0,.6),0 0 26px var(--bc,#FFB627)}
.ti-banner .sub{font-weight:800;font-size:clamp(12px,2.1vh,17px);text-shadow:0 2px 0 #000;max-width:640px}
.ti-intro{position:absolute;left:50%;bottom:max(16%,90px);transform:translateX(-50%);width:min(600px,94vw);padding:14px 18px;text-align:left;pointer-events:none}
.ti-intro .op{font-family:var(--font-pixel),monospace;font-size:clamp(18px,3.4vh,30px);line-height:1.1}
.ti-letter{position:absolute;left:0;right:0;height:9vh;background:#000;pointer-events:none;transition:transform .5s}
/* thumb controls */
.ti-touch{position:absolute;inset:0;pointer-events:none}
.ti-rb{position:absolute;pointer-events:auto;border-radius:50%;border:3px solid rgba(255,255,255,.28);background:rgba(8,18,40,.6);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:10px;letter-spacing:.06em;touch-action:none}
.ti-rb .ic{font-size:20px;line-height:1}
.ti-rb .ring{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(var(--rc,#FFB627) calc(var(--p,1)*360deg),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%);pointer-events:none}
.ti-rb.ready{box-shadow:0 0 0 4px rgba(255,182,39,.3),0 0 18px rgba(255,182,39,.5)}
.ti-keys{position:absolute;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:11px;font-weight:800;opacity:.7;white-space:nowrap;pointer-events:none}
.ti-keys b{display:inline-block;min-width:18px;padding:1px 5px;margin:0 2px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);text-align:center}
.ti-red{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(255,20,20,.55);transition:opacity .2s}
.ti-red.pulse{animation:tiRed .9s ease-in-out infinite}
@keyframes tiRed{0%,100%{opacity:.35}50%{opacity:.75}}
.ti-clear{position:absolute;left:50%;bottom:max(12%,64px);transform:translateX(-50%);width:min(460px,92vw);padding:18px;text-align:center}
.ti-tip{position:absolute;left:50%;bottom:max(120px,22%);transform:translateX(-50%);padding:8px 14px;border-radius:12px;font-weight:800;font-size:12.5px;background:rgba(6,14,32,.86);border:2px solid rgba(255,210,63,.6);color:#FFE7A0;max-width:92vw;text-align:center;pointer-events:none}
@media (max-height:540px) and (orientation:landscape){
.ti-hud .tc{width:min(380px,44vw)}.ti-phasecard{padding:5px 10px 7px}.ti-phasecard .g{font-size:10.5px}.ti-hp{width:clamp(120px,20vw,200px)}
.ti-logo span{font-size:clamp(18px,6.5vh,32px)!important}
.ti-logo{margin-top:clamp(30px,9vh,46px)!important}
.ti-tag{display:none}
.ti-bottom{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"p h" "c h" "c i" "n b";gap:6px 14px;width:min(980px,100%)!important;align-items:center}
.ti-bottom>.a-p{grid-area:p;width:100%!important}.ti-bottom>.a-c{grid-area:c;width:100%}.ti-bottom>.a-h{grid-area:h;width:100%}.ti-bottom>.a-i{grid-area:i;margin:0}.ti-bottom>.a-b{grid-area:b;justify-self:center}.ti-bottom>.a-n{grid-area:n;width:100%}
.ti-hero{width:68px;padding:5px 3px}.ti-hero small{display:none}
.ti-play{font-size:20px;padding:.4em 1.3em}
.ti-tab{padding:5px 3px;font-size:9px}.ti-tab svg{width:16px;height:16px}
.ti-card{padding:9px 12px}
}
@media (max-aspect-ratio:4/5){
.ti-hud .tc{left:max(10px,env(safe-area-inset-left));right:62px;width:auto;transform:none;top:max(8px,env(safe-area-inset-top))}
.ti-hud .tl{top:max(104px,calc(env(safe-area-inset-top) + 96px))}
.ti-phasecard{padding:6px 10px 8px}.ti-phasecard .n{font-size:13px}.ti-phasecard .g{font-size:11px}
.ti-toast{top:30%}
}
/* Throttle Isles extras: the sky-glass look, gauges, the course bar, tricks, thumb pads */
.ti-root{background:linear-gradient(180deg,#0b2a55,#06101f)}
.ti-panel{background:linear-gradient(160deg,rgba(14,34,66,.82),rgba(8,18,40,.86))}
.ti-logo span{animation-duration:.75s}
.ti-tag{color:#BFEAFF}
.ti-gauge{display:flex;flex-direction:column;gap:5px;padding:8px 10px;min-width:clamp(150px,19vw,220px)}
.ti-speed{display:flex;align-items:baseline;gap:6px;line-height:1}
.ti-speed b{font-family:var(--font-pixel),monospace;font-size:clamp(24px,4.4vh,38px);color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.5)}
.ti-speed small{font-size:10px;font-weight:900;letter-spacing:.14em;opacity:.7}
.ti-meter{position:relative;height:10px;border-radius:5px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.18);overflow:hidden}
.ti-meter i{position:absolute;inset:0;right:auto;transition:width .15s}
.ti-meter.fuel i{background:linear-gradient(90deg,#FF6A3A,#FFD23F)}
.ti-meter.fuel.low i{background:linear-gradient(90deg,#FF2A2A,#FF7A5A);animation:tiBlink .5s steps(2) infinite}
.ti-meter.nitro i{background:linear-gradient(90deg,#3A8AFF,#3AF0FF)}
.ti-meter.nitro.on i{box-shadow:0 0 12px #3AF0FF;filter:brightness(1.3)}
.ti-meter s{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),rgba(0,0,0,.4) calc(10% - 1px) 10%);text-decoration:none}
.ti-mlabel{display:flex;justify-content:space-between;font-size:9.5px;font-weight:900;letter-spacing:.12em;opacity:.8;text-transform:uppercase}
.ti-course{position:relative;height:8px;border-radius:4px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16);margin-top:5px}
.ti-course>i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:linear-gradient(90deg,var(--acc,#FFB627),#FFF3C8)}
.ti-course>u{position:absolute;top:-2px;bottom:-2px;width:2px;background:rgba(255,255,255,.55);text-decoration:none}
.ti-course>b{position:absolute;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:4px;background:#fff;border:2px solid var(--acc,#FFB627);box-shadow:0 0 10px rgba(255,255,255,.6)}
.ti-warn{padding:5px 12px;border-radius:999px;font-weight:900;font-size:11.5px;letter-spacing:.06em;background:rgba(60,8,8,.82);border:2px solid #FF5A3A;color:#FFB0A0;text-align:center}
.ti-warn.hot{animation:tiRed .5s ease-in-out infinite}
.ti-trick{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;pointer-events:none;animation:tiTrick 1.5s cubic-bezier(.2,1.4,.4,1) both;text-align:center}
.ti-trick .n{font-family:var(--font-pixel),monospace;font-size:clamp(22px,5.4vh,48px);color:#fff;text-shadow:0 4px 0 rgba(0,0,0,.55),0 0 24px var(--tc,#3AF0FF);white-space:nowrap}
.ti-trick .c{font-weight:900;font-size:clamp(13px,2.2vh,18px);color:#FFD23F;text-shadow:0 2px 0 #000}
.ti-trick .p{font-family:var(--font-pixel),monospace;font-size:clamp(12px,2vh,16px);color:#FFD23F;letter-spacing:.2em;text-shadow:0 2px 0 #000}
@keyframes tiTrick{0%{transform:translate(-50%,-30%) scale(.6);opacity:0}15%{transform:translate(-50%,-50%) scale(1.08);opacity:1}75%{transform:translate(-50%,-56%) scale(1);opacity:1}100%{transform:translate(-50%,-70%) scale(.96);opacity:0}}
.ti-pad{position:absolute;pointer-events:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:22px;border:3px solid rgba(255,255,255,.26);background:rgba(8,18,40,.55);color:#fff;font-weight:900;font-size:10px;letter-spacing:.08em;touch-action:none;transition:transform .06s,background .1s}
.ti-pad .ic{font-size:26px;line-height:1}
.ti-pad.on{transform:scale(.93);background:rgba(255,182,39,.35);border-color:#FFD86A}
.ti-pad.round{border-radius:50%}
.ti-pad.jump{background:radial-gradient(circle at 50% 35%,rgba(255,200,80,.95),rgba(230,120,20,.92));border-color:rgba(255,255,255,.5)}
.ti-pad.nitro{background:radial-gradient(circle at 50% 35%,rgba(90,200,255,.9),rgba(30,90,200,.9))}
.ti-pad .ring{position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(#3AF0FF calc(var(--p,1)*360deg),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(circle,transparent 63%,#000 64%);mask:radial-gradient(circle,transparent 63%,#000 64%);pointer-events:none}
.ti-riders{display:flex;gap:10px;overflow-x:auto;width:min(760px,100%);padding:6px 4px 10px;scroll-snap-type:x mandatory;scrollbar-width:none}
.ti-riders::-webkit-scrollbar{display:none}
.ti-face{width:46px;height:52px;border-radius:12px;padding:2px;image-rendering:pixelated}
.ti-statbar{display:grid;grid-template-columns:44px 1fr;gap:2px 6px;align-items:center;font-size:9.5px;font-weight:900;letter-spacing:.08em;opacity:.9}
.ti-statbar span{height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
.ti-statbar span i{display:block;height:100%;background:linear-gradient(90deg,#FFB627,#FFE07A)}
@media (max-aspect-ratio:4/5){
.ti-hud .tl{top:max(122px,calc(env(safe-area-inset-top) + 114px))}
.ti-gauge{min-width:130px;padding:6px 8px}
.ti-trick{top:40%}
.ti-banner{top:37%}
}
@media (max-height:540px) and (orientation:landscape){
.ti-gauge{min-width:120px;padding:5px 8px;gap:3px}.ti-speed b{font-size:22px}
}
`;
