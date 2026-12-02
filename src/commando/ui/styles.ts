// Cubeland Commando's own look for its screens: panels built like blocks (a slate body with a bright grass edge on top
// and pixel-notched corners), chunky 3D buttons in gold, emerald and amethyst that press in, a stacked block-letter
// logo, an app-style bottom bar and bottom sheets on phones, and the first-person HUD (health in segments, the phase
// card, the "Cubeland saved" meter, boss bars, the ammo counter, the cross-hairs and the sniper scope, the Blight
// warning, and thumb controls with recharge rings). Scoped to .cc-root; every panel has a solid translucent fill so it
// reads fine without blur (phones turn blur off).
export const CC_CSS = `
.cc-root{position:relative;width:100%;height:100%;overflow:hidden;background:#07100c;color:#F4FFF4;font-family:var(--font-body,system-ui),system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.cc-root *{box-sizing:border-box}
.cc-host{position:absolute;inset:0}
.cc-px{font-family:var(--font-cc),monospace;letter-spacing:.02em}
.cc-ui{position:absolute;inset:0;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.cc-ui>*{pointer-events:auto}
.cc-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(125% 95% at 50% 42%,transparent 50%,rgba(3,8,6,.62) 100%)}
.cc-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(4,10,8,.55) 0%,transparent 26%,transparent 55%,rgba(4,10,8,.86) 100%)}
/* block panels: slate body, grass edge on top, notched pixel corners */
.cc-panel{position:relative;background:linear-gradient(180deg,rgba(26,34,40,.92),rgba(14,20,24,.9));border:2px solid rgba(0,0,0,.55);border-top:0;border-radius:6px;box-shadow:0 10px 26px rgba(0,0,0,.45),inset 0 -3px 0 rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.05);clip-path:polygon(0 6px,6px 6px,6px 0,calc(100% - 6px) 0,calc(100% - 6px) 6px,100% 6px,100% calc(100% - 6px),calc(100% - 6px) calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,6px calc(100% - 6px),0 calc(100% - 6px))}
.cc-panel:before{content:"";position:absolute;left:0;right:0;top:0;height:7px;background:repeating-linear-gradient(90deg,var(--edge,#5DBB3F) 0 10px,var(--edge2,#4AA632) 10px 14px,var(--edge,#5DBB3F) 14px 22px,var(--edge3,#78D252) 22px 26px);box-shadow:0 2px 0 rgba(0,0,0,.35)}
html:not(.perf-lite) .cc-panel{backdrop-filter:blur(8px)}
.cc-glow{box-shadow:0 0 0 2px var(--acc,#7CE84A),0 0 22px color-mix(in srgb,var(--acc,#7CE84A) 45%,transparent),0 10px 26px rgba(0,0,0,.45)}
/* the logo: block letters stacked in layers, a grass cap, dropping in */
.cc-logo{display:flex;flex-direction:column;align-items:center;line-height:.9;filter:drop-shadow(0 8px 0 rgba(0,0,0,.35))}
.cc-logo span{font-family:var(--font-cc),monospace;font-weight:700;color:var(--c);text-shadow:0 3px 0 var(--d),0 6px 0 var(--d),0 9px 0 var(--d2,var(--d)),0 12px 0 #0a0f0c,0 0 34px var(--g,transparent);animation:ccDrop .75s cubic-bezier(.2,1.6,.4,1) both;letter-spacing:.05em;white-space:nowrap}
@keyframes ccDrop{0%{transform:translateY(-70px) scale(.9);opacity:0}100%{transform:none;opacity:1}}
.cc-tag{font-weight:900;letter-spacing:.26em;text-transform:uppercase;font-size:clamp(10px,1.6vh,13px);color:#C8FFB0;text-shadow:0 2px 0 rgba(0,0,0,.6)}
/* buttons */
.cc-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45em;border:0;cursor:pointer;font-weight:900;text-transform:uppercase;letter-spacing:.06em;border-radius:8px;color:#1A1204;background:linear-gradient(180deg,#FFE27A,#FFB627 60%,#F09A10);box-shadow:0 6px 0 #9A5A0A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.65),inset 0 -3px 0 rgba(0,0,0,.12);transition:transform .08s,box-shadow .08s,filter .15s}
.cc-btn:active{transform:translateY(5px);box-shadow:0 1px 0 #9A5A0A,0 4px 8px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6)}
.cc-btn:disabled{filter:grayscale(1) brightness(.7);cursor:default}
.cc-btn.e{background:linear-gradient(180deg,#9CF06A,#5DBB3F 60%,#46A02C);box-shadow:0 6px 0 #2A6A1A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.55);color:#0C1A08}
.cc-btn.e:active{box-shadow:0 1px 0 #2A6A1A}
.cc-btn.v{background:linear-gradient(180deg,#D8A8FF,#A05AF0 60%,#7A3CD8);color:#fff;box-shadow:0 6px 0 #4A1E8A,0 10px 18px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.4)}
.cc-btn.v:active{box-shadow:0 1px 0 #4A1E8A}
.cc-btn.g{background:rgba(255,255,255,.08);color:#F4FFF4;box-shadow:0 4px 0 rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.14)}
.cc-btn.g:active{box-shadow:0 1px 0 rgba(0,0,0,.45)}
.cc-play{font-family:var(--font-cc),monospace;font-size:clamp(22px,3.6vh,32px);padding:.45em 1.7em;animation:ccPulse 2.2s ease-in-out infinite}
@keyframes ccPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.12) drop-shadow(0 0 18px rgba(255,190,40,.6))}}
.cc-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;font-weight:900;font-size:14px;background:rgba(10,16,18,.82);border:2px solid rgba(255,255,255,.12);box-shadow:inset 0 -2px 0 rgba(0,0,0,.3)}
.cc-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:6px;font-weight:800;font-size:11px;letter-spacing:.06em;text-transform:uppercase;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14)}
.cc-bar{height:9px;border-radius:3px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid rgba(255,255,255,.1)}
.cc-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--acc,#7CE84A),#E8FFB0);transition:width .25s;box-shadow:inset 0 -3px 0 rgba(0,0,0,.18)}
/* home */
.cc-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:max(16px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom))}
.cc-card{width:min(560px,100%);padding:16px 16px 13px}
.cc-heroes{display:flex;gap:10px;overflow-x:auto;width:min(760px,100%);padding:8px 4px 10px;scroll-snap-type:x mandatory;scrollbar-width:none}
.cc-heroes::-webkit-scrollbar{display:none}
.cc-hero{flex:0 0 auto;width:86px;scroll-snap-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:10px 4px 7px;border-radius:6px;cursor:pointer;background:linear-gradient(180deg,rgba(26,34,40,.9),rgba(14,20,24,.88));border:2px solid rgba(0,0,0,.5);box-shadow:inset 0 4px 0 #4AA632;transition:transform .12s,box-shadow .12s;color:#F4FFF4}
.cc-hero canvas{width:52px;height:60px;image-rendering:pixelated}
.cc-hero p{font-weight:900;font-size:12px;margin:0}
.cc-hero small{font-size:9.5px;opacity:.75;font-weight:700;text-align:center;line-height:1.1}
.cc-hero.sel{transform:translateY(-4px);box-shadow:inset 0 4px 0 #FFD23F,0 0 0 3px #FFD23F,0 8px 20px rgba(0,0,0,.45)}
.cc-hero.lock{opacity:.6;box-shadow:inset 0 4px 0 #5A5A64}
.cc-nav{display:flex;gap:6px;justify-content:center;width:min(560px,100%)}
.cc-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:6px;font-size:10.5px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;background:linear-gradient(180deg,rgba(26,34,40,.9),rgba(14,20,24,.88));border:2px solid rgba(0,0,0,.5);box-shadow:inset 0 3px 0 #4AA632;color:#E8FFE8;cursor:pointer}
.cc-tab svg{width:20px;height:20px}
.cc-tab:active{transform:translateY(2px)}
/* bottom sheets */
.cc-sheetwrap{position:absolute;inset:0;background:rgba(2,6,4,.58);display:flex;align-items:flex-end;justify-content:center;z-index:30}
.cc-sheet{width:min(720px,100%);max-height:86%;display:flex;flex-direction:column;padding:16px 14px max(14px,env(safe-area-inset-bottom));animation:ccUp .28s cubic-bezier(.2,1.2,.4,1) both}
@media (min-width:900px) and (min-height:560px){.cc-sheetwrap{align-items:center}.cc-sheet{max-height:80%}}
@keyframes ccUp{0%{transform:translateY(40px);opacity:0}100%{transform:none;opacity:1}}
.cc-sheet h2{font-family:var(--font-cc),monospace;font-size:21px;margin:0}
.cc-grab{width:44px;height:5px;border-radius:2px;background:rgba(255,255,255,.25);margin:0 auto 8px}
.cc-scroll{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
.cc-row{display:flex;align-items:center;gap:10px;padding:10px;border-radius:6px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}
.cc-stat{display:flex;flex-direction:column;align-items:center;min-width:40px}
.cc-stat b{font-size:14px}.cc-stat i{font-style:normal;font-size:9px;opacity:.65;font-weight:800;letter-spacing:.08em}
/* the HUD */
.cc-hud{position:absolute;inset:0;pointer-events:none}
.cc-hud .tl{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start}
.cc-hud .tc{position:absolute;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);width:min(440px,50vw);display:flex;flex-direction:column;gap:6px;align-items:stretch}
.cc-hud .tr{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(62px,calc(env(safe-area-inset-top) + 54px));display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.cc-face{width:46px;height:52px;padding:2px;image-rendering:pixelated}
.cc-hp{width:clamp(130px,22vw,240px)}
.cc-hpbar{position:relative;height:16px;border-radius:3px;overflow:hidden;background:rgba(0,0,0,.6);border:2px solid rgba(255,255,255,.18)}
.cc-hpbar i{position:absolute;inset:0;right:auto;background:linear-gradient(180deg,#FF6A7A,#E8343A);transition:width .15s;box-shadow:inset 0 -4px 0 rgba(0,0,0,.2),inset 0 3px 0 rgba(255,255,255,.25)}
.cc-hpbar i.low{animation:ccBlink .6s steps(2) infinite}
.cc-hpbar s{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),rgba(0,0,0,.45) calc(10% - 2px) 10%);text-decoration:none}
@keyframes ccBlink{50%{filter:brightness(1.6)}}
.cc-phasecard{padding:12px 12px 9px}
.cc-phasecard .k{font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;opacity:.78}
.cc-phasecard .n{font-family:var(--font-cc),monospace;font-size:clamp(13px,2vh,17px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-phasecard .g{font-size:11.5px;font-weight:700;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cc-saved{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase}
.cc-saved .cc-bar{flex:1;height:7px}
.cc-saved .cc-bar>i{background:linear-gradient(90deg,#3EE08F,#B8FF6A)}
.cc-bossbar{padding:10px 10px 6px}
.cc-bossbar .bar{height:10px;border-radius:2px;background:rgba(0,0,0,.6);overflow:hidden;border:1px solid rgba(255,255,255,.2)}
.cc-bossbar .bar i{display:block;height:100%;background:linear-gradient(90deg,#C84AFF,#FF5AA8);transition:width .2s}
.cc-cross{position:absolute;left:50%;top:50%;width:36px;height:36px;transform:translate(-50%,-50%);pointer-events:none;transition:width .12s,height .12s}
.cc-cross.ads{width:20px;height:20px}
.cc-cross i{position:absolute;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.6);transition:transform .1s}
.cc-cross .a{left:50%;top:0;width:3px;height:9px;margin-left:-1.5px}.cc-cross .b{left:50%;bottom:0;width:3px;height:9px;margin-left:-1.5px}
.cc-cross .c{top:50%;left:0;height:3px;width:9px;margin-top:-1.5px}.cc-cross .d{top:50%;right:0;height:3px;width:9px;margin-top:-1.5px}
.cc-cross .e{left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px}
.cc-cross.on i{background:#FF4A4A}
.cc-scope{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 50%,transparent 0 min(36vh,36vw),#000 calc(min(36vh,36vw) + 2px))}
.cc-scope:before,.cc-scope:after{content:"";position:absolute;background:#000}
.cc-scope:before{left:50%;top:calc(50% - min(36vh,36vw));width:2px;height:calc(2 * min(36vh,36vw));margin-left:-1px}
.cc-scope:after{top:50%;left:calc(50% - min(36vh,36vw));height:2px;width:calc(2 * min(36vh,36vw));margin-top:-1px}
.cc-scope i{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#FF3A3A;border-radius:50%}
.cc-ammo{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:2px;pointer-events:none;text-shadow:0 2px 0 rgba(0,0,0,.65)}
.cc-ammo .n{font-family:var(--font-cc),monospace;font-size:38px;line-height:1}
.cc-ammo .n small{font-size:18px;opacity:.7}
.cc-ammo .w{font-weight:900;font-size:12px;letter-spacing:.1em;text-transform:uppercase;opacity:.85}
.cc-ammo .rl{width:120px}
.cc-toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:8px 16px;border-radius:6px;font-weight:900;font-size:clamp(12px,1.9vh,15px);white-space:nowrap;background:rgba(8,14,12,.88);border:2px solid var(--tc,#7CE84A);color:var(--tc,#7CE84A);pointer-events:none;max-width:92vw;overflow:hidden;text-overflow:ellipsis;box-shadow:inset 0 -3px 0 rgba(0,0,0,.3)}
.cc-banner{position:absolute;left:0;right:0;top:33%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;text-align:center;padding:0 12px}
.cc-banner .kick{font-weight:900;letter-spacing:.3em;text-transform:uppercase;font-size:clamp(10px,1.7vh,14px);color:#fff;opacity:.88;text-shadow:0 2px 0 #000}
.cc-banner .big{font-family:var(--font-cc),monospace;font-weight:700;font-size:clamp(28px,7vh,64px);line-height:1;color:var(--bc,#7CE84A);text-shadow:0 4px 0 rgba(0,0,0,.6),0 8px 0 rgba(0,0,0,.25),0 0 26px var(--bc,#7CE84A);animation:ccPop .4s cubic-bezier(.2,1.6,.4,1) both}
.cc-banner .sub{font-weight:800;font-size:clamp(12px,2.1vh,17px);text-shadow:0 2px 0 #000;max-width:640px}
@keyframes ccPop{0%{transform:scale(.6);opacity:0}100%{transform:none;opacity:1}}
.cc-intro{position:absolute;left:50%;bottom:max(16%,90px);transform:translateX(-50%);width:min(600px,94vw);padding:18px 18px 14px;text-align:left;pointer-events:none}
.cc-intro .op{font-family:var(--font-cc),monospace;font-size:clamp(18px,3.4vh,30px);line-height:1.1}
.cc-letter{position:absolute;left:0;right:0;height:9vh;background:#000;pointer-events:none}
/* thumb controls */
.cc-touch{position:absolute;inset:0;pointer-events:none}
.cc-stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:3px solid rgba(255,255,255,.3);background:rgba(10,16,14,.35);pointer-events:none}
.cc-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:12px;background:rgba(255,255,255,.8);box-shadow:0 4px 12px rgba(0,0,0,.4),inset 0 -4px 0 rgba(0,0,0,.15)}
.cc-sticky-hint{position:absolute;left:max(24px,env(safe-area-inset-left));bottom:max(30px,env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:3px dashed rgba(255,255,255,.22);pointer-events:none}
.cc-rb{position:absolute;pointer-events:auto;border-radius:14px;border:3px solid rgba(255,255,255,.28);background:rgba(10,16,14,.62);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:10px;letter-spacing:.06em;touch-action:none;box-shadow:inset 0 -4px 0 rgba(0,0,0,.3)}
.cc-rb .ic{font-size:20px;line-height:1}
.cc-rb.fire{width:94px;height:94px;border-radius:50%;background:radial-gradient(circle at 50% 35%,rgba(255,120,90,.95),rgba(210,40,40,.9));border-color:rgba(255,255,255,.45);font-size:12px}
.cc-rb.fire.on{transform:scale(.94);box-shadow:0 0 0 6px rgba(255,90,90,.25)}
.cc-rb .ring{position:absolute;inset:-3px;border-radius:inherit;background:conic-gradient(var(--rc,#7CE84A) calc(var(--p,1)*360deg),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%);pointer-events:none}
.cc-rb.ready{box-shadow:0 0 0 4px rgba(124,232,74,.3),0 0 18px rgba(124,232,74,.5)}
.cc-rb.on2{border-color:#7CE84A;background:rgba(40,90,30,.7)}
.cc-slots{position:absolute;display:flex;gap:6px;pointer-events:auto}
.cc-tslots{position:absolute;left:0;top:62px;flex-direction:column;gap:5px}
.cc-tslots .cc-slot{min-width:0;padding:5px 8px;font-size:10.5px}
.cc-slot{min-width:64px;padding:6px 9px;border-radius:6px;background:rgba(10,16,14,.75);border:2px solid rgba(255,255,255,.14);font-weight:900;font-size:11px;color:#fff;text-align:left;cursor:pointer;box-shadow:inset 0 -3px 0 rgba(0,0,0,.3)}
.cc-slot.sel{border-color:#FFD23F;box-shadow:0 0 0 2px rgba(255,210,63,.25),inset 0 -3px 0 rgba(0,0,0,.3)}
.cc-slot small{display:block;font-size:9px;opacity:.7;letter-spacing:.06em}
.cc-keys{position:absolute;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:11px;font-weight:800;opacity:.72;white-space:nowrap;pointer-events:none}
.cc-keys b{display:inline-block;min-width:18px;padding:1px 5px;margin:0 2px;border-radius:4px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);text-align:center}
.cc-red{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(255,20,20,.55)}
.cc-red.pulse{animation:ccRed .9s ease-in-out infinite}
@keyframes ccRed{0%,100%{opacity:.35}50%{opacity:.75}}
.cc-blight{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 140px rgba(170,50,255,.55);background:linear-gradient(0deg,rgba(120,30,180,.22),transparent 30%);animation:ccRed 1.4s ease-in-out infinite}
.cc-clear{position:absolute;left:50%;bottom:max(12%,70px);transform:translateX(-50%);width:min(460px,92vw);padding:20px 18px 16px;text-align:center}
.cc-tip{position:absolute;left:50%;bottom:max(120px,22%);transform:translateX(-50%);padding:8px 14px;border-radius:6px;font-weight:800;font-size:12.5px;background:rgba(8,14,12,.88);border:2px solid rgba(255,210,63,.6);color:#FFE7A0;max-width:92vw;text-align:center;pointer-events:none}
@media (max-height:540px) and (orientation:landscape){
.cc-hud .tc{width:min(380px,44vw)}.cc-phasecard{padding:10px 10px 7px}.cc-phasecard .g{font-size:10.5px}.cc-hp{width:clamp(120px,20vw,200px)}
.cc-logo span{font-size:clamp(18px,6.5vh,32px)!important}
.cc-logo{margin-top:clamp(30px,9vh,46px)!important}
.cc-tag{display:none}
.cc-bottom{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"p h" "c h" "c i" "n b";gap:6px 14px;width:min(980px,100%)!important;align-items:center}
.cc-bottom>.a-p{grid-area:p;width:100%!important}.cc-bottom>.a-c{grid-area:c;width:100%}.cc-bottom>.a-h{grid-area:h;width:100%}.cc-bottom>.a-i{grid-area:i;margin:0}.cc-bottom>.a-b{grid-area:b;justify-self:center}.cc-bottom>.a-n{grid-area:n;width:100%}
.cc-hero{width:68px;padding:7px 3px 5px}.cc-hero small{display:none}
.cc-play{font-size:20px;padding:.4em 1.3em}
.cc-tab{padding:5px 3px;font-size:9px}.cc-tab svg{width:16px;height:16px}
.cc-card{padding:12px 12px 9px}
.cc-ammo .n{font-size:28px}
}
@media (max-aspect-ratio:4/5){
.cc-hud .tc{left:max(10px,env(safe-area-inset-left));right:62px;width:auto;transform:none;top:max(8px,env(safe-area-inset-top))}
.cc-hud .tl{top:max(122px,calc(env(safe-area-inset-top) + 114px))}
.cc-phasecard{padding:10px 10px 7px}.cc-phasecard .n{font-size:13px}.cc-phasecard .g{font-size:11px}
.cc-hp{width:150px}
.cc-toast{top:32%}
}
`;
