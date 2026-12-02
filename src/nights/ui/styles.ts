// Emberwood Nights' look (Last Block Standing's screens in ember and moonlight): dark glass panels with a neon-lime edge, chunky 3D pixel buttons
// that press in, a pixel logo stacked in layers, an app-style bottom bar and bottom sheets on phones, and the HUD
// (health in segments, the phase card, boss bars, the cross-hairs, the thumb controls with recharge rings).
// Scoped to .lbs-root; every panel has a solid translucent fill so it reads fine without blur (phones turn blur off).
export const LBS_CSS = `
.lbs-root{position:relative;width:100%;height:100%;overflow:hidden;background:#05060f;color:#F4F6FF;font-family:var(--font-body,system-ui),system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.lbs-root *{box-sizing:border-box}
.lbs-host{position:absolute;inset:0}
.lbs-px{font-family:var(--font-pixel),monospace;letter-spacing:.02em}
.lbs-ui{position:absolute;inset:0;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.lbs-ui>*{pointer-events:auto}
.lbs-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,transparent 45%,rgba(4,4,14,.72) 100%)}
.lbs-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(5,6,18,.55) 0%,transparent 28%,transparent 55%,rgba(5,6,18,.85) 100%)}
.lbs-panel{background:rgba(12,14,32,.78);border:2px solid rgba(255,255,255,.1);border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08)}
html:not(.perf-lite) .lbs-panel{backdrop-filter:blur(10px)}
.lbs-edge{position:relative}
.lbs-edge:before{content:"";position:absolute;inset:-2px;border-radius:inherit;padding:2px;background:linear-gradient(130deg,var(--acc,#FFB03A),transparent 40%,transparent 60%,#5A6AE8);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none;opacity:.9}
/* the logo: stacked pixel layers that drop in */
.lbs-logo{display:flex;flex-direction:column;align-items:center;line-height:.86;filter:drop-shadow(0 10px 0 rgba(0,0,0,.35))}
.lbs-logo span{font-family:var(--font-pixel),monospace;font-weight:700;color:var(--c);text-shadow:0 3px 0 var(--d),0 6px 0 var(--d),0 9px 0 var(--d),0 12px 0 #000,0 0 30px var(--g,transparent);animation:lbsDrop .7s cubic-bezier(.2,1.6,.4,1) both;letter-spacing:.04em;white-space:nowrap}
@keyframes lbsDrop{0%{transform:translateY(-60px) scale(.9);opacity:0}100%{transform:none;opacity:1}}
.lbs-tag{font-weight:800;letter-spacing:.24em;text-transform:uppercase;font-size:clamp(10px,1.6vh,13px);color:#C8FFA0;text-shadow:0 2px 0 rgba(0,0,0,.6)}
/* buttons */
.lbs-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45em;border:0;cursor:pointer;font-weight:900;text-transform:uppercase;letter-spacing:.06em;border-radius:14px;color:#0A0A14;background:linear-gradient(180deg,#FFD27A,#FF8A2A);box-shadow:0 6px 0 #8A3A0A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6);transition:transform .08s,box-shadow .08s,filter .15s}
.lbs-btn:active{transform:translateY(5px);box-shadow:0 1px 0 #8A3A0A,0 4px 8px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6)}
.lbs-btn:disabled{filter:grayscale(1) brightness(.7);cursor:default}
.lbs-btn.v{background:linear-gradient(180deg,#9AB0FF,#5A6AE8);color:#fff;box-shadow:0 6px 0 #2A2E7A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.4)}
.lbs-btn.v:active{box-shadow:0 1px 0 #2A2E7A}
.lbs-btn.g{background:rgba(255,255,255,.08);color:#F4F6FF;box-shadow:0 4px 0 rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.14)}
.lbs-btn.g:active{box-shadow:0 1px 0 rgba(0,0,0,.45)}
.lbs-play{font-family:var(--font-pixel),monospace;font-size:clamp(22px,3.6vh,32px);padding:.5em 1.6em;border-radius:18px;animation:lbsPulse 2.2s ease-in-out infinite}
@keyframes lbsPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.15) drop-shadow(0 0 18px rgba(255,176,58,.55))}}
.lbs-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font-weight:900;font-size:14px;background:rgba(10,12,28,.8);border:2px solid rgba(255,255,255,.12)}
.lbs-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-weight:800;font-size:11px;letter-spacing:.06em;text-transform:uppercase;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.lbs-bar{height:9px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}
.lbs-bar>i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--acc,#FFB03A),#E8FFB0);transition:width .25s}
/* home */
.lbs-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:max(16px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom))}
.lbs-card{width:min(560px,100%);padding:14px 16px}
.lbs-heroes{display:flex;gap:10px;overflow-x:auto;width:min(760px,100%);padding:6px 4px 10px;scroll-snap-type:x mandatory;scrollbar-width:none}
.lbs-heroes::-webkit-scrollbar{display:none}
.lbs-hero{flex:0 0 auto;width:86px;scroll-snap-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px 7px;border-radius:16px;cursor:pointer;background:rgba(12,14,32,.75);border:2px solid rgba(255,255,255,.1);transition:transform .12s,border-color .12s}
.lbs-hero canvas{width:52px;height:60px;image-rendering:pixelated}
.lbs-hero p{font-weight:900;font-size:12px;margin:0}
.lbs-hero small{font-size:9.5px;opacity:.75;font-weight:700;text-align:center;line-height:1.1}
.lbs-hero.sel{border-color:var(--acc,#FFB03A);transform:translateY(-4px);box-shadow:0 0 0 3px rgba(255,176,58,.25),0 8px 20px rgba(0,0,0,.4)}
.lbs-hero.lock{opacity:.62}
.lbs-nav{display:flex;gap:6px;justify-content:center;width:min(560px,100%)}
.lbs-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:14px;font-size:10.5px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;background:rgba(12,14,32,.75);border:2px solid rgba(255,255,255,.1);color:#E8ECFF;cursor:pointer}
.lbs-tab svg{width:20px;height:20px}
.lbs-tab:active{transform:translateY(2px)}
/* bottom sheets */
.lbs-sheetwrap{position:absolute;inset:0;background:rgba(3,4,12,.55);display:flex;align-items:flex-end;justify-content:center;z-index:30}
.lbs-sheet{width:min(720px,100%);max-height:86%;display:flex;flex-direction:column;border-radius:22px 22px 0 0;padding:12px 14px max(14px,env(safe-area-inset-bottom));animation:lbsUp .28s cubic-bezier(.2,1.2,.4,1) both}
@media (min-width:900px) and (min-height:560px){.lbs-sheetwrap{align-items:center}.lbs-sheet{border-radius:22px;max-height:80%}}
@keyframes lbsUp{0%{transform:translateY(40px);opacity:0}100%{transform:none;opacity:1}}
.lbs-sheet h2{font-family:var(--font-pixel),monospace;font-size:20px;margin:0}
.lbs-grab{width:44px;height:5px;border-radius:9px;background:rgba(255,255,255,.25);margin:0 auto 8px}
.lbs-scroll{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
.lbs-row{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
.lbs-stat{display:flex;flex-direction:column;align-items:center;min-width:42px}
.lbs-stat b{font-size:14px}.lbs-stat i{font-style:normal;font-size:9px;opacity:.65;font-weight:800;letter-spacing:.08em}
/* the HUD */
.lbs-hud{position:absolute;inset:0;pointer-events:none}
.lbs-hud .tl{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start}
.lbs-hud .tc{position:absolute;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);width:min(440px,52vw);display:flex;flex-direction:column;gap:6px;align-items:stretch}
.lbs-hud .tr{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(62px,calc(env(safe-area-inset-top) + 54px));display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.lbs-face{width:46px;height:52px;border-radius:12px;padding:2px;image-rendering:pixelated}
.lbs-hp{width:clamp(130px,22vw,240px)}
.lbs-hpbar{position:relative;height:16px;border-radius:6px;overflow:hidden;background:rgba(0,0,0,.55);border:2px solid rgba(255,255,255,.18)}
.lbs-hpbar i{position:absolute;inset:0;right:auto;background:linear-gradient(180deg,#7CFF4F,#2EC83A);transition:width .15s}
.lbs-hpbar i.low{background:linear-gradient(180deg,#FF6A5A,#C8262A);animation:lbsBlink .6s steps(2) infinite}
.lbs-hpbar s{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),rgba(0,0,0,.45) calc(10% - 2px) 10%);text-decoration:none}
@keyframes lbsBlink{50%{filter:brightness(1.5)}}
.lbs-phasecard{padding:7px 12px 9px}
.lbs-phasecard .k{font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;opacity:.75}
.lbs-phasecard .n{font-family:var(--font-pixel),monospace;font-size:clamp(12px,1.9vh,16px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lbs-phasecard .g{font-size:11.5px;font-weight:700;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lbs-bossbar{padding:6px 10px}
.lbs-bossbar .bar{height:10px;border-radius:4px;background:rgba(0,0,0,.6);overflow:hidden;border:1px solid rgba(255,255,255,.2)}
.lbs-bossbar .bar i{display:block;height:100%;background:linear-gradient(90deg,#FF3AD8,#FF8A3D);transition:width .2s}
.lbs-cross{position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%);pointer-events:none}
.lbs-cross i{position:absolute;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.6);border-radius:2px;transition:transform .1s}
.lbs-cross .a{left:50%;top:0;width:3px;height:9px;margin-left:-1.5px}.lbs-cross .b{left:50%;bottom:0;width:3px;height:9px;margin-left:-1.5px}
.lbs-cross .c{top:50%;left:0;height:3px;width:9px;margin-top:-1.5px}.lbs-cross .d{top:50%;right:0;height:3px;width:9px;margin-top:-1.5px}
.lbs-cross .e{left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%}
.lbs-cross.on i{background:#FF4A4A}
.lbs-toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;font-weight:900;font-size:clamp(12px,1.9vh,15px);white-space:nowrap;background:rgba(8,10,24,.86);border:2px solid var(--tc,#FFB03A);color:var(--tc,#FFB03A);pointer-events:none;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
.lbs-banner{position:absolute;left:0;right:0;top:34%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;text-align:center;padding:0 12px}
.lbs-banner .kick{font-weight:900;letter-spacing:.3em;text-transform:uppercase;font-size:clamp(10px,1.7vh,14px);color:#fff;opacity:.85;text-shadow:0 2px 0 #000}
.lbs-banner .big{font-family:var(--font-pixel),monospace;font-weight:700;font-size:clamp(28px,7vh,64px);line-height:1;color:var(--bc,#FFB03A);text-shadow:0 4px 0 rgba(0,0,0,.6),0 0 26px var(--bc,#FFB03A)}
.lbs-banner .sub{font-weight:800;font-size:clamp(12px,2.1vh,17px);text-shadow:0 2px 0 #000;max-width:640px}
.lbs-intro{position:absolute;left:50%;bottom:max(16%,90px);transform:translateX(-50%);width:min(600px,94vw);padding:14px 18px;text-align:left;pointer-events:none}
.lbs-intro .op{font-family:var(--font-pixel),monospace;font-size:clamp(18px,3.4vh,30px);line-height:1.1}
.lbs-letter{position:absolute;left:0;right:0;height:9vh;background:#000;pointer-events:none;transition:transform .5s}
/* thumb controls */
.lbs-touch{position:absolute;inset:0;pointer-events:none}
.lbs-stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid rgba(255,255,255,.3);background:rgba(10,12,28,.35);pointer-events:none}
.lbs-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 4px 12px rgba(0,0,0,.4)}
.lbs-sticky-hint{position:absolute;left:max(24px,env(safe-area-inset-left));bottom:max(30px,env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:3px dashed rgba(255,255,255,.22);pointer-events:none}
.lbs-rb{position:absolute;pointer-events:auto;border-radius:50%;border:3px solid rgba(255,255,255,.28);background:rgba(10,12,28,.6);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:10px;letter-spacing:.06em;touch-action:none}
.lbs-rb .ic{font-size:20px;line-height:1}
.lbs-rb.fire{width:94px;height:94px;background:radial-gradient(circle at 50% 35%,rgba(255,106,90,.95),rgba(200,38,42,.9));border-color:rgba(255,255,255,.45);font-size:12px}
.lbs-rb.fire.on{transform:scale(.94);box-shadow:0 0 0 6px rgba(255,90,90,.25)}
.lbs-rb .ring{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(var(--rc,#FFB03A) calc(var(--p,1)*360deg),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%);pointer-events:none}
.lbs-rb.ready{box-shadow:0 0 0 4px rgba(255,176,58,.3),0 0 18px rgba(255,176,58,.5)}
.lbs-slots{position:absolute;display:flex;gap:6px;pointer-events:auto}
.lbs-tslots{position:absolute;left:0;top:62px;flex-direction:column;gap:5px}
.lbs-tslots .lbs-slot{min-width:0;padding:5px 8px;font-size:10.5px}
.lbs-slot{min-width:64px;padding:6px 9px;border-radius:12px;background:rgba(10,12,28,.72);border:2px solid rgba(255,255,255,.14);font-weight:900;font-size:11px;color:#fff;text-align:left;cursor:pointer}
.lbs-slot.sel{border-color:var(--acc,#FFB03A);box-shadow:0 0 0 2px rgba(255,176,58,.25)}
.lbs-slot small{display:block;font-size:9px;opacity:.7;letter-spacing:.06em}
.lbs-keys{position:absolute;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:11px;font-weight:800;opacity:.7;white-space:nowrap;pointer-events:none}
.lbs-keys b{display:inline-block;min-width:18px;padding:1px 5px;margin:0 2px;border-radius:5px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);text-align:center}
.lbs-red{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(255,20,20,.55);transition:opacity .2s}
.lbs-red.pulse{animation:lbsRed .9s ease-in-out infinite}
@keyframes lbsRed{0%,100%{opacity:.35}50%{opacity:.75}}
.lbs-shadow{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 160px rgba(90,20,160,.65);background:rgba(40,10,70,.12)}
.lbs-clear{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,92vw);padding:18px;text-align:center}
.lbs-tip{position:absolute;left:50%;bottom:max(120px,22%);transform:translateX(-50%);padding:8px 14px;border-radius:12px;font-weight:800;font-size:12.5px;background:rgba(8,10,24,.86);border:2px solid rgba(255,210,63,.6);color:#FFE7A0;max-width:92vw;text-align:center;pointer-events:none}
@media (max-height:540px) and (orientation:landscape){
.lbs-hud .tc{width:min(380px,44vw)}.lbs-phasecard{padding:5px 10px 7px}.lbs-phasecard .g{font-size:10.5px}.lbs-hp{width:clamp(120px,20vw,200px)}
.lbs-logo span{font-size:clamp(18px,6.5vh,32px)!important}
.lbs-logo{margin-top:clamp(30px,9vh,46px)!important}
.lbs-tag{display:none}
.lbs-bottom{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"p h" "c h" "c i" "n b";gap:6px 14px;width:min(980px,100%)!important;align-items:center}
.lbs-bottom>.a-p{grid-area:p;width:100%!important}.lbs-bottom>.a-c{grid-area:c;width:100%}.lbs-bottom>.a-h{grid-area:h;width:100%}.lbs-bottom>.a-i{grid-area:i;margin:0}.lbs-bottom>.a-b{grid-area:b;justify-self:center}.lbs-bottom>.a-n{grid-area:n;width:100%}
.lbs-hero{width:68px;padding:5px 3px}.lbs-hero small{display:none}
.lbs-play{font-size:20px;padding:.4em 1.3em}
.lbs-tab{padding:5px 3px;font-size:9px}.lbs-tab svg{width:16px;height:16px}
.lbs-card{padding:9px 12px}
}
@media (max-aspect-ratio:4/5){
.lbs-hud .tc{left:max(10px,env(safe-area-inset-left));right:62px;width:auto;transform:none;top:max(8px,env(safe-area-inset-top))}
.lbs-hud .tl{top:max(150px,calc(env(safe-area-inset-top) + 142px))}
.ewn-fire{margin-top:2px;padding:4px 8px;gap:5px}.ewn-time{min-width:60px}
.lbs-phasecard{padding:6px 10px 8px}.lbs-phasecard .n{font-size:13px}.lbs-phasecard .g{font-size:11px}
.lbs-hp{width:150px}
.lbs-toast{top:30%}
}

/* Emberwood Nights: the campfire meter, day and night, logs, prompts and the dark */
.ewn-fire{display:flex;align-items:center;gap:7px;margin-top:6px;padding:5px 10px;font-weight:900;font-size:11px;letter-spacing:.05em;border-color:rgba(255,176,58,.45)!important}
.ewn-fire.night{border-color:rgba(154,184,255,.5)!important;box-shadow:0 0 18px rgba(255,140,40,.22)}
.ewn-time{min-width:74px;text-transform:uppercase;color:#FFE0A0}.ewn-fire.night .ewn-time{color:#BFD0FF}
.ewn-flame{font-size:15px;animation:ewnFlick .45s ease-in-out infinite alternate;display:inline-block;transform-origin:50% 90%}
@keyframes ewnFlick{from{transform:scale(1,1) rotate(-3deg)}to{transform:scale(1.08,1.16) rotate(3deg)}}
.ewn-fuel{flex:1;min-width:70px;height:9px;border-radius:5px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid rgba(255,255,255,.12)}
.ewn-fuel i{display:block;height:100%;background:linear-gradient(90deg,#FF5A1A,#FFB03A,#FFE27A);transition:width .3s}
.ewn-fire.low .ewn-fuel i{background:linear-gradient(90deg,#FF2A2A,#FF6A2A);animation:lbsRed .7s ease-in-out infinite}
.ewn-pct{min-width:30px;text-align:right;color:#FFD27A}.ewn-fire.low .ewn-pct{color:#FF7A5A}
.ewn-logs{padding:2px 7px;border-radius:999px;background:rgba(200,160,112,.18);border:1px solid rgba(200,160,112,.45);color:#F2D8B0}
.ewn-logs.full{background:rgba(255,176,58,.3);border-color:#FFB03A;color:#FFF0C8}
.ewn-dark{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(4,6,20,0) 35%,rgba(4,6,20,.82) 100%);animation:ewnDark 1.6s ease-in-out infinite}
@keyframes ewnDark{50%{opacity:.75}}
.ewn-prompt{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);padding:6px 14px;border-radius:999px;background:rgba(10,8,18,.78);border:1px solid rgba(255,176,58,.5);font-weight:900;font-size:13px;white-space:nowrap;pointer-events:none}
.ewn-prompt b{color:#FFB03A;margin-right:3px}
.ewn-glow{box-shadow:0 0 0 2px rgba(255,255,255,.12),0 0 22px rgba(255,176,58,.55)!important;animation:ewnPulse 1s ease-in-out infinite alternate}
@keyframes ewnPulse{to{filter:brightness(1.25)}}
`;
