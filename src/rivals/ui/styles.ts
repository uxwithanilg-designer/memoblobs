// Blockshot Rivals' own look for its screens: an esports broadcast in pixels. Dark glass panels with a neon edge that
// runs cyan to magenta and cut corners, angled team slabs (blue for your squad, red for the rivals) in a TV-style score
// bug, a kill feed, neon pill buttons that press in, a pixel display font, an app-style bottom bar and bottom sheets on
// phones, and the first-person HUD (segmented health, ammo, cross-hairs and scope, hit and kill pops, streak banners,
// the countdown, the plant / defuse bar, champion and VIP bars, the respawn card, the scoreboard) and thumb controls
// with recharge rings. Scoped to .rv-root; every panel has a solid translucent fill so it reads fine without blur.
export const RV_CSS = `
.rv-root{position:relative;width:100%;height:100%;overflow:hidden;background:#050812;color:#F2F6FF;font-family:var(--font-body,system-ui),system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.rv-root *{box-sizing:border-box}
.rv-host{position:absolute;inset:0}
.rv-px{font-family:var(--font-rv),monospace;letter-spacing:.04em}
.rv-ui{position:absolute;inset:0;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.rv-ui>*{pointer-events:auto}
.rv-vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(125% 95% at 50% 42%,transparent 52%,rgba(2,4,12,.62) 100%)}
.rv-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(4,6,16,.6) 0%,transparent 28%,transparent 52%,rgba(4,6,16,.9) 100%)}
.rv-scan{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px);mix-blend-mode:overlay}
/* glass panels with a neon edge and cut corners */
.rv-panel{position:relative;background:linear-gradient(160deg,rgba(18,24,46,.94),rgba(8,12,26,.92));border-radius:4px;box-shadow:0 12px 30px rgba(0,0,0,.5);clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px))}
.rv-panel:before{content:"";position:absolute;inset:0;padding:2px;border-radius:inherit;background:linear-gradient(120deg,var(--e1,#3AF0FF),var(--e2,#B04AFF) 55%,var(--e3,#FF4AD8));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
.rv-panel:after{content:"";position:absolute;left:14px;right:28px;top:0;height:2px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.7),transparent);opacity:.5;pointer-events:none}
html:not(.perf-lite) .rv-panel{backdrop-filter:blur(8px)}
/* the logo */
.rv-logo{display:flex;flex-direction:column;align-items:center;line-height:.86;filter:drop-shadow(0 8px 0 rgba(0,0,0,.4))}
.rv-logo span{font-family:var(--font-rv),monospace;font-weight:400;color:#fff;white-space:nowrap;letter-spacing:.06em;animation:rvIn .7s cubic-bezier(.2,1.5,.4,1) both}
.rv-logo .a{background:linear-gradient(180deg,#FFFFFF 0 45%,#BFF6FF 45% 100%);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 3px 0 #1A3AA8) drop-shadow(0 3px 0 #0E1E66) drop-shadow(0 0 22px rgba(58,240,255,.55))}
.rv-logo .b{color:#FF4AD8;transform:skewX(-8deg);filter:drop-shadow(0 3px 0 #6A0E5A) drop-shadow(0 3px 0 #3A0630) drop-shadow(0 0 22px rgba(255,74,216,.6));animation-delay:.1s}
@keyframes rvIn{0%{transform:translateY(-50px) skewX(-8deg);opacity:0}100%{opacity:1}}
.rv-tag{font-weight:900;letter-spacing:.3em;text-transform:uppercase;font-size:clamp(10px,1.6vh,13px);color:#BFF6FF;text-shadow:0 2px 0 rgba(0,0,0,.6)}
/* buttons */
.rv-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45em;border:0;cursor:pointer;font-weight:900;text-transform:uppercase;letter-spacing:.08em;border-radius:6px;color:#06101E;background:linear-gradient(180deg,#9AF8FF,#3AD8F0 55%,#1EA8D8);box-shadow:0 5px 0 #0E5A88,0 10px 22px rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.7);transition:transform .08s,box-shadow .08s,filter .15s;clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,10px 100%,0 calc(100% - 10px))}
.rv-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #0E5A88,0 4px 8px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.6)}
.rv-btn:disabled{filter:grayscale(1) brightness(.7);cursor:default}
.rv-btn.m{background:linear-gradient(180deg,#FF9AE8,#FF4AD8 55%,#C82AA8);color:#fff;box-shadow:0 5px 0 #6A0E5A,0 10px 22px rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.5)}
.rv-btn.m:active{box-shadow:0 1px 0 #6A0E5A}
.rv-btn.y{background:linear-gradient(180deg,#FFF0A0,#FFD23F 55%,#F0A010);color:#1A1204;box-shadow:0 5px 0 #8A5A0A,0 10px 22px rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.65)}
.rv-btn.y:active{box-shadow:0 1px 0 #8A5A0A}
.rv-btn.g{background:rgba(255,255,255,.07);color:#F2F6FF;box-shadow:0 3px 0 rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.16)}
.rv-btn.g:active{box-shadow:0 1px 0 rgba(0,0,0,.45)}
.rv-play{font-family:var(--font-rv),monospace;font-size:clamp(24px,3.9vh,36px);padding:.38em 1.8em;background:linear-gradient(100deg,#3AF0FF,#8A6AFF 50%,#FF4AD8);color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.4);box-shadow:0 5px 0 #3A1A8A,0 0 34px rgba(160,90,255,.55),0 12px 26px rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.55);animation:rvPulse 2.2s ease-in-out infinite}
.rv-play:active{box-shadow:0 1px 0 #3A1A8A}
@keyframes rvPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.15)}}
.rv-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:4px;font-weight:900;font-size:14px;background:rgba(8,12,26,.84);border:1px solid rgba(58,240,255,.3);box-shadow:inset 0 -2px 0 rgba(0,0,0,.3)}
.rv-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:3px;font-weight:800;font-size:11px;letter-spacing:.08em;text-transform:uppercase;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16)}
.rv-bar{height:8px;border-radius:2px;background:rgba(0,0,0,.5);overflow:hidden;border:1px solid rgba(255,255,255,.12)}
.rv-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--acc,#3AF0FF),#FF4AD8);transition:width .25s}
/* home */
.rv-home{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:max(16px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom))}
.rv-card{width:min(580px,100%);padding:15px 16px 13px}
.rv-vs{display:flex;align-items:center;gap:8px;font-weight:900;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
.rv-vs .t{flex:1;padding:4px 10px;transform:skewX(-12deg);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rv-vs .t>span{display:inline-block;transform:skewX(12deg)}
.rv-vs .x{font-family:var(--font-rv),monospace;font-size:18px;color:#FFD23F;text-shadow:0 2px 0 #000}
.rv-agents{display:flex;gap:9px;overflow-x:auto;width:min(780px,100%);padding:8px 4px 10px;scroll-snap-type:x mandatory;scrollbar-width:none}
.rv-agents::-webkit-scrollbar{display:none}
.rv-agent{flex:0 0 auto;width:84px;scroll-snap-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 4px 7px;border-radius:4px;cursor:pointer;background:linear-gradient(170deg,rgba(18,24,46,.92),rgba(8,12,26,.9));border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 3px 0 rgba(58,240,255,.45);transition:transform .12s,box-shadow .12s;color:#F2F6FF;clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px))}
.rv-agent p{font-weight:900;font-size:12px;margin:0}
.rv-agent small{font-size:9.5px;opacity:.75;font-weight:700;text-align:center;line-height:1.1}
.rv-agent.sel{transform:translateY(-4px);box-shadow:inset 0 3px 0 #FF4AD8,0 0 0 2px #FF4AD8,0 0 18px rgba(255,74,216,.45)}
.rv-agent.lock{opacity:.58;box-shadow:inset 0 3px 0 #4A4E5A}
.rv-nav{display:flex;gap:6px;justify-content:center;width:min(580px,100%)}
.rv-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:4px;font-size:10.5px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;background:linear-gradient(170deg,rgba(18,24,46,.92),rgba(8,12,26,.9));border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 2px 0 rgba(58,240,255,.4);color:#E6F4FF;cursor:pointer}
.rv-tab svg{width:20px;height:20px}
.rv-tab:active{transform:translateY(2px)}
/* bottom sheets */
.rv-sheetwrap{position:absolute;inset:0;background:rgba(2,4,12,.6);display:flex;align-items:flex-end;justify-content:center;z-index:30}
.rv-sheet{width:min(740px,100%);max-height:86%;display:flex;flex-direction:column;padding:16px 14px max(14px,env(safe-area-inset-bottom));animation:rvUp .28s cubic-bezier(.2,1.2,.4,1) both}
@media (min-width:900px) and (min-height:560px){.rv-sheetwrap{align-items:center}.rv-sheet{max-height:80%}}
@keyframes rvUp{0%{transform:translateY(40px);opacity:0}100%{transform:none;opacity:1}}
.rv-sheet h2{font-family:var(--font-rv),monospace;font-size:24px;margin:0;letter-spacing:.06em}
.rv-grab{width:44px;height:4px;border-radius:2px;background:rgba(255,255,255,.25);margin:0 auto 8px}
.rv-scroll{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
.rv-row{display:flex;align-items:center;gap:10px;padding:10px;border-radius:3px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08)}
.rv-sec{font-size:11px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;opacity:.75;margin-top:4px}
.rv-stat{display:flex;flex-direction:column;align-items:center;min-width:40px}
.rv-stat b{font-size:14px}.rv-stat i{font-style:normal;font-size:9px;opacity:.65;font-weight:800;letter-spacing:.08em}
/* the HUD */
.rv-hud{position:absolute;inset:0;pointer-events:none}
.rv-hud .tl{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));display:flex;gap:8px;align-items:flex-start}
.rv-hud .tc{position:absolute;left:50%;top:max(6px,env(safe-area-inset-top));transform:translateX(-50%);width:min(470px,52vw);display:flex;flex-direction:column;gap:5px;align-items:stretch}
.rv-hud .tr{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(56px,calc(env(safe-area-inset-top) + 50px));display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.rv-face{width:44px;height:50px;padding:2px;image-rendering:pixelated}
.rv-hp{width:clamp(130px,22vw,240px)}
.rv-hpbar{position:relative;height:15px;overflow:hidden;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.22);transform:skewX(-14deg)}
.rv-hpbar i{position:absolute;inset:0;right:auto;background:linear-gradient(180deg,#7CFFB8,#2EC870);transition:width .15s;box-shadow:inset 0 -4px 0 rgba(0,0,0,.2),inset 0 3px 0 rgba(255,255,255,.3)}
.rv-hpbar i.mid{background:linear-gradient(180deg,#FFE27A,#F0A010)}
.rv-hpbar i.low{background:linear-gradient(180deg,#FF7A8A,#E8343A);animation:rvBlink .6s steps(2) infinite}
.rv-hpbar s{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 2px),rgba(0,0,0,.45) calc(10% - 2px) 10%);text-decoration:none}
@keyframes rvBlink{50%{filter:brightness(1.6)}}
/* the score bug */
.rv-bug{display:flex;align-items:stretch;height:44px;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}
.rv-bug .s{display:flex;align-items:center;justify-content:center;min-width:64px;padding:0 12px;font-family:var(--font-rv),monospace;font-size:28px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.5)}
.rv-bug .s.u{background:linear-gradient(180deg,#5AB0FF,#1E6AD8);clip-path:polygon(0 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.rv-bug .s.t{background:linear-gradient(180deg,#FF6A7A,#C8242A);clip-path:polygon(10px 0,100% 0,100% 100%,0 100%)}
.rv-bug .s.y{background:linear-gradient(180deg,#5AF0FF,#1E9AC8);clip-path:polygon(0 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.rv-bug .m{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:3px 10px;background:linear-gradient(180deg,rgba(14,20,40,.96),rgba(6,10,22,.96));text-align:center}
.rv-bug .m .k{font-size:9.5px;font-weight:900;letter-spacing:.16em;text-transform:uppercase;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rv-bug .m .n{font-family:var(--font-rv),monospace;font-size:15px;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.04em}
.rv-goal{padding:5px 10px 6px;background:rgba(6,10,22,.86);border-left:3px solid var(--acc,#3AF0FF);font-size:11.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rv-goal .rv-bar{margin-top:4px;height:5px}
.rv-zones{display:flex;gap:6px;justify-content:center}
.rv-zones b{display:grid;place-items:center;width:24px;height:24px;font-family:var(--font-rv),monospace;font-size:14px;color:#fff;border:2px solid rgba(255,255,255,.6);transform:rotate(45deg)}
.rv-zones b>span{transform:rotate(-45deg)}
.rv-bossbar{padding:8px 10px 6px}
.rv-bossbar .bar{height:9px;background:rgba(0,0,0,.6);overflow:hidden;border:1px solid rgba(255,255,255,.2);transform:skewX(-14deg)}
.rv-bossbar .bar i{display:block;height:100%;background:linear-gradient(90deg,#FFD23F,#FF8A3D);transition:width .2s}
.rv-feed{display:flex;flex-direction:column;gap:3px;align-items:flex-end;margin-top:4px}
.rv-feed div{display:flex;align-items:center;gap:6px;padding:3px 8px;background:rgba(6,10,22,.8);border-right:3px solid var(--fc,#3AF0FF);font-size:11.5px;font-weight:800;white-space:nowrap;animation:rvFeed .25s ease-out both}
.rv-feed div.me{background:rgba(58,240,255,.18)}
.rv-feed.l{align-items:flex-start;margin-top:2px}.rv-feed.l div{border-right:0;border-left:3px solid var(--fc,#3AF0FF);font-size:10.5px;padding:2px 7px}
.rv-feed em{font-style:normal;opacity:.8;font-size:10.5px}
@keyframes rvFeed{0%{transform:translateX(30px);opacity:0}100%{transform:none;opacity:1}}
.rv-cross{position:absolute;left:50%;top:50%;width:34px;height:34px;transform:translate(-50%,-50%);pointer-events:none;transition:width .12s,height .12s}
.rv-cross.ads{width:18px;height:18px}
.rv-cross i{position:absolute;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.6)}
.rv-cross .a{left:50%;top:0;width:2px;height:9px;margin-left:-1px}.rv-cross .b{left:50%;bottom:0;width:2px;height:9px;margin-left:-1px}
.rv-cross .c{top:50%;left:0;height:2px;width:9px;margin-top:-1px}.rv-cross .d{top:50%;right:0;height:2px;width:9px;margin-top:-1px}
.rv-cross .e{left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%}
.rv-cross.on i{background:#FF4A6A}
.rv-scope{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 50%,transparent 0 min(36vh,36vw),#000 calc(min(36vh,36vw) + 2px))}
.rv-scope:before,.rv-scope:after{content:"";position:absolute;background:#000}
.rv-scope:before{left:50%;top:calc(50% - min(36vh,36vw));width:2px;height:calc(2 * min(36vh,36vw));margin-left:-1px}
.rv-scope:after{top:50%;left:calc(50% - min(36vh,36vw));height:2px;width:calc(2 * min(36vh,36vw));margin-top:-1px}
.rv-scope i{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;background:#FF3A6A;border-radius:50%}
.rv-ammo{position:absolute;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:flex-end;gap:2px;pointer-events:none;text-shadow:0 2px 0 rgba(0,0,0,.65)}
.rv-ammo .n{font-family:var(--font-rv),monospace;font-size:40px;line-height:1}
.rv-ammo .n small{font-size:18px;opacity:.7}
.rv-ammo .w{font-weight:900;font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.85}
.rv-ammo .rl{width:120px}
.rv-toast{position:absolute;left:50%;top:21%;transform:translateX(-50%);padding:7px 16px;font-weight:900;font-size:clamp(12px,1.9vh,15px);white-space:nowrap;background:rgba(6,10,22,.9);border:1px solid var(--tc,#3AF0FF);border-left-width:4px;color:var(--tc,#3AF0FF);pointer-events:none;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
.rv-banner{position:absolute;left:0;right:0;top:31%;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;text-align:center;padding:0 12px}
.rv-banner .kick{font-weight:900;letter-spacing:.32em;text-transform:uppercase;font-size:clamp(10px,1.7vh,14px);color:#fff;opacity:.88;text-shadow:0 2px 0 #000}
.rv-banner .big{font-family:var(--font-rv),monospace;font-size:clamp(30px,7.4vh,68px);line-height:1;color:var(--bc,#3AF0FF);transform:skewX(-8deg);text-shadow:0 4px 0 rgba(0,0,0,.6),0 0 28px var(--bc,#3AF0FF);animation:rvPop .4s cubic-bezier(.2,1.6,.4,1) both;letter-spacing:.04em}
.rv-banner .sub{font-weight:800;font-size:clamp(12px,2.1vh,17px);text-shadow:0 2px 0 #000;max-width:640px}
@keyframes rvPop{0%{transform:scale(.6) skewX(-8deg);opacity:0}100%{transform:skewX(-8deg);opacity:1}}
.rv-elim{position:absolute;left:50%;top:62%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:none;animation:rvPop .3s cubic-bezier(.2,1.6,.4,1) both}
.rv-elim .t{font-weight:900;font-size:11px;letter-spacing:.3em;color:#FF6A7A;text-shadow:0 2px 0 #000}
.rv-elim .n{font-family:var(--font-rv),monospace;font-size:clamp(18px,3.2vh,26px);color:#fff;text-shadow:0 2px 0 #000,0 0 16px rgba(255,74,106,.6)}
.rv-elim .p{font-weight:900;font-size:12px;color:#FFD23F;text-shadow:0 2px 0 #000}
.rv-count{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-family:var(--font-rv),monospace;font-size:clamp(70px,18vh,160px);color:#fff;text-shadow:0 6px 0 rgba(0,0,0,.5),0 0 40px rgba(58,240,255,.7);pointer-events:none;animation:rvPop .35s ease-out both}
.rv-intro{position:absolute;left:50%;bottom:calc(9vh + 14px);transform:translateX(-50%);width:min(580px,94vw);padding:18px 18px 14px;text-align:left;pointer-events:none}
.rv-intro .op{font-family:var(--font-rv),monospace;font-size:clamp(22px,3.8vh,34px);line-height:1.05;letter-spacing:.04em}
.rv-letter{position:absolute;left:0;right:0;height:9vh;background:#000;pointer-events:none}
.rv-dead{position:absolute;left:50%;top:58%;transform:translateX(-50%);padding:12px 18px;text-align:center;pointer-events:none;min-width:min(340px,90vw)}
.rv-plant{position:absolute;left:50%;top:60%;transform:translateX(-50%);width:min(240px,60vw);pointer-events:none;text-align:center;font-weight:900;font-size:11px;letter-spacing:.14em;text-transform:uppercase}
.rv-board{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);max-height:80%;padding:14px 14px 10px;pointer-events:none;display:flex;flex-direction:column;gap:6px}
.rv-board table{width:100%;border-collapse:collapse;font-size:12.5px;font-weight:800}
.rv-board td{padding:3px 6px;border-bottom:1px solid rgba(255,255,255,.07)}
.rv-board td.k{text-align:right;width:46px}
.rv-flash{position:absolute;inset:0;pointer-events:none;background:#fff}
/* thumb controls */
.rv-touch{position:absolute;inset:0;pointer-events:none}
.rv-stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(58,240,255,.45);background:rgba(6,10,22,.35);pointer-events:none}
.rv-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#BFF6FF);box-shadow:0 0 16px rgba(58,240,255,.6)}
.rv-sticky-hint{position:absolute;left:max(24px,env(safe-area-inset-left));bottom:max(30px,env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:2px dashed rgba(58,240,255,.3);pointer-events:none}
.rv-rb{position:absolute;pointer-events:auto;border-radius:50%;border:2px solid rgba(255,255,255,.3);background:rgba(6,10,22,.6);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:9.5px;letter-spacing:.06em;touch-action:none;box-shadow:inset 0 -3px 0 rgba(0,0,0,.3)}
.rv-rb .ic{font-size:19px;line-height:1}
.rv-rb.fire{width:94px;height:94px;background:radial-gradient(circle at 50% 35%,rgba(255,110,160,.96),rgba(200,40,120,.92));border-color:rgba(255,255,255,.5);font-size:12px;box-shadow:0 0 22px rgba(255,74,216,.45)}
.rv-rb.fire.on{transform:scale(.94);box-shadow:0 0 0 6px rgba(255,74,216,.25)}
.rv-rb .ring{position:absolute;inset:-3px;border-radius:inherit;background:conic-gradient(var(--rc,#3AF0FF) calc(var(--p,1)*360deg),rgba(255,255,255,.08) 0);-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%);pointer-events:none}
.rv-rb.ready{box-shadow:0 0 0 3px rgba(58,240,255,.3),0 0 18px rgba(58,240,255,.5)}
.rv-rb.on2{border-color:#3AF0FF;background:rgba(20,70,100,.7)}
.rv-slots{position:absolute;display:flex;gap:6px;pointer-events:auto}
.rv-tslots{position:static;flex-direction:column;gap:5px;align-items:flex-start}
.rv-tslots .rv-slot{min-width:0;padding:5px 8px;font-size:10.5px}
.rv-slot{min-width:64px;padding:6px 9px;background:rgba(6,10,22,.78);border:1px solid rgba(255,255,255,.16);border-left:3px solid rgba(255,255,255,.3);font-weight:900;font-size:11px;color:#fff;text-align:left;cursor:pointer}
.rv-slot.sel{border-left-color:#3AF0FF;box-shadow:0 0 0 1px rgba(58,240,255,.35),0 0 12px rgba(58,240,255,.25)}
.rv-slot small{display:block;font-size:9px;opacity:.7;letter-spacing:.06em}
.rv-keys{position:absolute;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);font-size:11px;font-weight:800;opacity:.7;white-space:nowrap;pointer-events:none}
.rv-keys b{display:inline-block;min-width:18px;padding:1px 5px;margin:0 2px;border-radius:3px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);text-align:center}
.rv-red{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px rgba(255,20,60,.55)}
.rv-red.pulse{animation:rvRed .9s ease-in-out infinite}
@keyframes rvRed{0%,100%{opacity:.35}50%{opacity:.75}}
.rv-slidefx{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,.08),transparent 18%,transparent 82%,rgba(255,255,255,.08))}
.rv-clear{position:absolute;left:50%;bottom:max(11%,64px);transform:translateX(-50%);width:min(480px,92vw);padding:20px 18px 16px;text-align:center}
.rv-tip{position:absolute;left:50%;bottom:max(120px,22%);transform:translateX(-50%);padding:8px 14px;font-weight:800;font-size:12.5px;background:rgba(6,10,22,.9);border:1px solid rgba(255,210,63,.6);color:#FFE7A0;max-width:92vw;text-align:center;pointer-events:none}
@media (max-height:540px) and (orientation:landscape){
.rv-hud .tc{width:min(400px,46vw)}.rv-bug{height:38px}.rv-bug .s{font-size:22px;min-width:52px}.rv-goal{font-size:10.5px}.rv-hp{width:clamp(120px,20vw,200px)}
.rv-logo span{font-size:clamp(20px,7vh,36px)!important}
.rv-logo{margin-top:clamp(26px,8vh,42px)!important}
.rv-tag{display:none}
.rv-bottom{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"p h" "c h" "c i" "n b";gap:6px 14px;width:min(1000px,100%)!important;align-items:center}
.rv-bottom>.a-p{grid-area:p;width:100%!important}.rv-bottom>.a-c{grid-area:c;width:100%}.rv-bottom>.a-h{grid-area:h;width:100%}.rv-bottom>.a-i{grid-area:i;margin:0}.rv-bottom>.a-b{grid-area:b;justify-self:center}.rv-bottom>.a-n{grid-area:n;width:100%}
.rv-agent{width:66px;padding:6px 3px 5px}.rv-agent small{display:none}
.rv-play{font-size:22px;padding:.35em 1.3em}
.rv-tab{padding:5px 3px;font-size:9px}.rv-tab svg{width:16px;height:16px}
.rv-card{padding:11px 12px 9px}
.rv-ammo .n{font-size:28px}
.rv-feed div{font-size:10.5px;padding:2px 6px}
}
@media (max-height:540px) and (orientation:landscape){.rv-toast{top:25%}.rv-banner{top:35%}.rv-intro{bottom:12px;width:min(520px,62vw);padding:11px 12px 9px}.rv-intro .op{font-size:20px}.rv-intro p{font-size:11px!important}.rv-letter{height:6vh}}
@media (max-aspect-ratio:4/5){
.rv-hud .tc{left:max(10px,env(safe-area-inset-left));right:56px;width:auto;transform:none;top:max(6px,env(safe-area-inset-top))}
.rv-hud .tl{top:max(118px,calc(env(safe-area-inset-top) + 110px))}
.rv-bug{height:38px}.rv-bug .s{font-size:22px;min-width:48px}
.rv-hp{width:150px}
.rv-toast{top:23%}.rv-banner{top:38%}
.rv-hud .tr{top:max(200px,calc(env(safe-area-inset-top) + 190px))}
}
`;
