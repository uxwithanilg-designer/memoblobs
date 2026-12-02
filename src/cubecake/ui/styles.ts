// Cubecake Merge — the screens' look: cream "frosting" cards with chocolate outlines and soft candy shadows, a chunky
// pixel display font over a pixel body font, glossy strawberry and mint buttons, order bubbles that float over the
// customers' heads, and an app-style bottom bar (boosters around a big gumball DROP button), sized for thumbs on
// phones (safe areas included) and for a mouse on computers.
export const CC_CSS = `
.cc{position:absolute;inset:0;overflow:hidden;background:#2a1430;color:#3a1a2a;font-family:var(--font-ccb),ui-monospace,monospace;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none}
.cc *{box-sizing:border-box}
.cc-view{position:absolute;inset:0}
.cc-d{font-family:var(--font-ccd),var(--font-ccb),monospace;letter-spacing:1px;font-weight:400}
.cc-btn{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;background:none}
.cc-card{background:linear-gradient(#fffaf4,#fff0e4);border:3px solid #3a1a2a;border-radius:18px;box-shadow:inset 0 3px 0 #fff,inset 0 -4px 0 rgba(255,150,170,.25),0 5px 0 #3a1a2a,0 10px 18px rgba(40,10,40,.25)}
.cc-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 10px 3px 4px;border-radius:999px;background:#fffaf4;border:3px solid #3a1a2a;box-shadow:0 3px 0 #3a1a2a;font-weight:700;font-size:15px;line-height:1;white-space:nowrap}
.cc-pill img,.cc-pill .ic{width:24px;height:24px;image-rendering:pixelated;display:inline-flex;align-items:center;justify-content:center;font-size:17px}
.cc-cta{display:block;width:100%;padding:12px 10px 14px;font-size:clamp(24px,7vw,34px);white-space:nowrap;border-radius:18px;background:linear-gradient(#ff9ccb 0%,#ff5d9e 55%,#f03a86 100%);border:3px solid #3a1a2a;box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -6px 0 rgba(150,0,70,.3),0 6px 0 #3a1a2a;color:#fff;text-shadow:0 3px 0 #a0144e}
.cc-cta:active{transform:translateY(3px);box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -6px 0 rgba(150,0,70,.3),0 3px 0 #3a1a2a}
.cc-ghost{background:#fffaf4;border:3px solid #3a1a2a;border-radius:14px;padding:8px 12px;font-size:15px;box-shadow:0 3px 0 #3a1a2a;font-weight:600}
.cc-ghost:active{transform:translateY(2px);box-shadow:0 1px 0 #3a1a2a}
.cc-mint{background:linear-gradient(#a8f4d8,#4ad0a8);color:#0a3a2a}
/* home */
.cc-home{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:max(12px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));pointer-events:none}
.cc-home>*{pointer-events:auto}
.cc-logo{text-align:center;line-height:.82;margin-top:7vh;pointer-events:none}
.cc-logo .a,.cc-logo .b{display:block;font-size:clamp(58px,17vw,104px);color:#fff;text-shadow:0 4px 0 #ff5d9e,0 8px 0 #c02a6e,0 12px 0 #3a1a2a,-3px 0 0 #3a1a2a,3px 0 0 #3a1a2a,0 -3px 0 #3a1a2a,-3px -3px 0 #3a1a2a,3px -3px 0 #3a1a2a}
.cc-logo .b{color:#fff4c0;text-shadow:0 4px 0 #4ad0a8,0 8px 0 #1a8a6a,0 12px 0 #3a1a2a,-3px 0 0 #3a1a2a,3px 0 0 #3a1a2a,0 -3px 0 #3a1a2a,-3px -3px 0 #3a1a2a,3px -3px 0 #3a1a2a}
.cc-logo .c{display:inline-block;margin-top:18px;padding:6px 14px 7px;font-size:clamp(13px,3.6vw,17px);letter-spacing:3px;background:#3a1a2a;border-radius:10px;color:#ffd36f;box-shadow:0 3px 0 rgba(0,0,0,.35)}
.cc-panel{padding:14px;display:flex;flex-direction:column;gap:10px;max-width:440px;width:100%;margin:0 auto}
.cc-stage{display:flex;gap:10px;align-items:center}
.cc-stage .ico{width:56px;height:56px;border-radius:16px;background:linear-gradient(#ffe0ee,#ffc0d8);border:3px solid #3a1a2a;display:flex;align-items:center;justify-content:center;flex:none;box-shadow:inset 0 3px 0 #fff}
.cc-stage .ico img{width:48px;height:48px;image-rendering:pixelated}
.cc-stage .n{font-size:13px;color:#a04a6a;letter-spacing:.5px}
.cc-stage .t{font-size:24px;line-height:1;color:#3a1a2a}
.cc-brief{font-size:14px;line-height:1.35;color:#5a2a40;background:rgba(255,190,215,.3);border-radius:12px;padding:8px 10px}
.cc-brief b{color:#c02a6e}
.cc-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:440px;width:100%;margin:12px auto 0}
.cc-tab{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px 7px;border-radius:16px;background:#fffaf4;border:3px solid #3a1a2a;box-shadow:inset 0 3px 0 #fff,0 4px 0 #3a1a2a;font-size:12px;font-weight:600}
.cc-tab b{font-size:22px;line-height:1}
.cc-tab:active{transform:translateY(2px);box-shadow:0 2px 0 #3a1a2a}
/* hud */
.cc-hud{position:absolute;left:0;right:0;top:0;padding:max(6px,env(safe-area-inset-top)) 8px 0;pointer-events:none;display:flex;flex-direction:column;gap:6px;align-items:stretch}
.cc-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.cc-stagepill{background:linear-gradient(#ff9ccb,#ff5d9e);color:#fff;text-shadow:0 2px 0 #a0144e;padding:4px 12px 5px;font-size:20px}
.cc-sugar{flex:1;min-width:120px;max-width:300px;position:relative;height:34px;border-radius:999px;background:#fffaf4;border:3px solid #3a1a2a;box-shadow:0 3px 0 #3a1a2a;overflow:hidden;display:flex;align-items:center}
.cc-sugar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#ffe08a,#ffb02f);transition:width .25s;border-right:2px solid rgba(58,26,42,.25)}
.cc-sugar span{position:relative;display:flex;align-items:center;gap:4px;padding-left:6px;font-weight:700;font-size:15px}
.cc-sugar span em{font-style:normal;font-size:11px;color:#8a4a2a;font-weight:600}
.cc-sugar.low i{background:linear-gradient(#ff9a9a,#ff3b5c);animation:ccBlink .5s infinite alternate}
@keyframes ccBlink{to{opacity:.55}}
.cc-goals{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.cc-goal{display:inline-flex;align-items:center;gap:4px;padding:3px 10px 3px 4px;border-radius:14px;background:#fffaf4;border:3px solid #3a1a2a;box-shadow:0 3px 0 #3a1a2a;font-size:17px;font-weight:700}
.cc-goal img,.cc-goal .ic{width:28px;height:28px;image-rendering:pixelated;display:inline-flex;align-items:center;justify-content:center;font-size:19px}
.cc-goal small{font-size:11px;color:#a04a6a;font-weight:600}
.cc-goal.ok{background:linear-gradient(#c8ffe0,#7ae0a8)}
.cc-boss{display:flex;flex-direction:column;gap:3px;padding:5px 10px 7px;min-width:200px;max-width:340px;margin:0 auto;width:100%}
.cc-boss .nm{display:flex;justify-content:space-between;font-size:13px;font-weight:700}
.cc-boss .nm em{font-style:normal;color:#c02a6e}
.cc-hp{height:14px;border-radius:7px;background:#3a1a2a;overflow:hidden;border:2px solid #3a1a2a}
.cc-hp i{display:block;height:100%;background:linear-gradient(#c8ff6a,#6ac81a);transition:width .25s}
.cc-hud.land{flex-direction:row;align-items:flex-start;justify-content:space-between;padding-left:max(8px,env(safe-area-inset-left))}
.cc-hud.land .cc-goals{justify-content:flex-start}
/* order bubbles */
.cc-bubbles{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.cc-bub{position:absolute;left:0;top:0;opacity:0;transition:opacity .2s;will-change:transform}
.cc-bub .in{display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 6px 5px;background:#fffaf4;border:3px solid #3a1a2a;border-radius:14px;box-shadow:0 3px 0 #3a1a2a;position:relative;animation:ccPop .35s cubic-bezier(.2,1.6,.4,1) both}
.cc-bub .in:after{content:"";position:absolute;left:50%;bottom:-9px;margin-left:-6px;border:6px solid transparent;border-top-color:#3a1a2a}
.cc-bub .it{display:flex;gap:2px}
.cc-bub .it span{position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center}
.cc-bub .it img{width:30px;height:30px;image-rendering:pixelated}
.cc-bub .it span.got img{opacity:.35}
.cc-bub .it span.got:after{content:"✔";position:absolute;font-size:18px;color:#1aa86a;text-shadow:0 0 3px #fff,0 0 3px #fff}
.cc-bub .pt{width:100%;height:6px;border-radius:3px;background:#f0d8e0;overflow:hidden}
.cc-bub .pt i{display:block;height:100%;background:#4ad0a8;transition:width .25s}
.cc-bub .pt.hot i{background:#ff3b5c}
@keyframes ccPop{from{transform:scale(.3);opacity:0}to{transform:scale(1);opacity:1}}
/* bottom bar */
.cc-bar{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;align-items:flex-end;gap:14px;padding:6px 12px max(10px,env(safe-area-inset-bottom));pointer-events:none}
.cc-bar.land{left:auto;right:0;flex-direction:column;align-items:center;justify-content:flex-end;gap:8px;padding:6px max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) 8px}
.cc-bar.land .cc-drop{order:9;width:136px;height:64px;border-radius:20px}
.cc-bar.land .cc-drop .l b{font-size:26px}
.cc-bar.land .cc-boost{width:52px;height:52px;font-size:24px;border-radius:16px}
@media (max-height:340px){.cc-bar.land .cc-boost{width:44px;height:44px;font-size:20px}.cc-bar.land{gap:5px}}
@media (max-width:370px){.cc-boost{width:52px;height:52px;font-size:24px}.cc-bar{gap:9px}}
.cc-intro.land{left:auto;right:170px;transform:none;bottom:12px;width:min(48vw,380px);animation:none}
.cc-boost{pointer-events:auto;position:relative;width:60px;height:60px;border-radius:18px;font-size:28px;background:linear-gradient(#fffaf4,#ffe8f0);border:3px solid #3a1a2a;box-shadow:inset 0 3px 0 #fff,0 4px 0 #3a1a2a}
.cc-boost:active{transform:translateY(2px);box-shadow:0 2px 0 #3a1a2a}
.cc-boost.on{background:linear-gradient(#a8f4d8,#4ad0a8);box-shadow:0 0 0 4px #ffd36f,0 4px 0 #3a1a2a;animation:ccWig .5s infinite alternate}
@keyframes ccWig{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.cc-boost.off{filter:grayscale(.6);opacity:.75}
.cc-boost em{position:absolute;right:-6px;top:-6px;min-width:24px;height:24px;padding:0 5px;border-radius:12px;background:#ff5d9e;color:#fff;font-size:13px;font-style:normal;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #3a1a2a}
.cc-drop{pointer-events:auto;position:relative;width:min(46vw,190px);height:74px;border-radius:24px;background:linear-gradient(#ff9ccb 0%,#ff5d9e 55%,#f03a86 100%);border:3px solid #3a1a2a;box-shadow:inset 0 5px 0 rgba(255,255,255,.55),inset 0 -7px 0 rgba(150,0,70,.3),0 6px 0 #3a1a2a;color:#fff;display:flex;align-items:center;justify-content:center;gap:8px;text-shadow:0 3px 0 #a0144e}
.cc-drop:active,.cc-drop.hit{transform:translateY(3px);box-shadow:inset 0 5px 0 rgba(255,255,255,.55),inset 0 -7px 0 rgba(150,0,70,.3),0 3px 0 #3a1a2a}
.cc-drop .g{font-size:34px;filter:drop-shadow(0 2px 0 #a0144e)}
.cc-drop .l{display:flex;flex-direction:column;align-items:flex-start;line-height:.9}
.cc-drop .l b{font-size:30px;font-weight:400}
.cc-drop .l small{font-size:13px;letter-spacing:1px;color:#ffe0ee;text-shadow:0 2px 0 #a0144e}
.cc-drop.off{filter:grayscale(.7)}
/* banners, cards and toasts — none of them stop play */
.cc-banner{position:absolute;left:50%;top:31%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;animation:ccIn .55s cubic-bezier(.2,1.6,.4,1) both;width:max-content;max-width:94vw;z-index:3}
.cc-banner .k{display:inline-block;font-size:14px;letter-spacing:3px;color:#3a1a2a;background:#ffd36f;border:3px solid #3a1a2a;border-radius:10px;padding:2px 10px 3px;text-transform:uppercase;box-shadow:0 3px 0 #3a1a2a;font-weight:700}
.cc-banner .big{font-size:clamp(40px,12vw,76px);line-height:.95;margin-top:6px;color:#fff;text-shadow:0 4px 0 var(--bc,#ff5d9e),0 8px 0 #3a1a2a,-3px 0 0 #3a1a2a,3px 0 0 #3a1a2a,0 -3px 0 #3a1a2a,-3px -3px 0 #3a1a2a,3px -3px 0 #3a1a2a}
.cc-banner .sub{display:inline-block;margin-top:10px;font-size:clamp(14px,3.8vw,18px);color:#3a1a2a;background:#fffaf4;border:3px solid #3a1a2a;border-radius:12px;padding:4px 12px 5px;box-shadow:0 3px 0 #3a1a2a;font-weight:600}
.cc-banner img{width:84px;height:84px;image-rendering:pixelated;display:block;margin:0 auto -4px;animation:ccSpin 1.2s ease-out both}
@keyframes ccSpin{from{transform:scale(.2) rotate(-200deg)}to{transform:scale(1) rotate(0)}}
@keyframes ccIn{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
.cc-banner.out{animation:ccOut .35s ease-in both}
@keyframes ccOut{to{transform:translate(-50%,-80%) scale(.8);opacity:0}}
.cc-intro{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(104px + env(safe-area-inset-bottom));width:min(92vw,420px);pointer-events:none;animation:ccUp .45s ease-out both;z-index:2}
.cc-intro .box{padding:10px 14px 12px;text-align:center}
.cc-intro .s{font-size:12px;letter-spacing:1px;color:#a04a6a;font-weight:600}
.cc-intro .t{font-size:24px;line-height:1;margin:3px 0}
.cc-intro .w{font-size:13px;color:#c02a6e;font-weight:600}
.cc-intro .b{font-size:14px;margin-top:6px;color:#3a1a2a;line-height:1.3}
@keyframes ccUp{from{transform:translate(-50%,30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
.cc-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(112px + env(safe-area-inset-bottom));padding:6px 14px 7px;border-radius:14px;background:#3a1a2a;border:3px solid #3a1a2a;font-size:16px;pointer-events:none;animation:ccUp .3s ease-out both;white-space:nowrap;color:#fff;z-index:3}
.cc-fail{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);text-align:center;width:min(92vw,380px);padding:14px;animation:ccIn .4s cubic-bezier(.2,1.6,.4,1) both;z-index:4}
.cc-fail .big{font-size:38px;line-height:1;color:#f03a86}
.cc-fail .sub{font-size:14px;margin:6px 0 12px;color:#5a2a40}
.cc-fail .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.cc-sheet{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(100%,520px);max-height:84%;overflow:auto;padding:14px 14px max(16px,env(safe-area-inset-bottom));border-radius:22px 22px 0 0!important;animation:ccSheet .3s ease-out both;z-index:6}
@keyframes ccSheet{from{transform:translate(-50%,100%)}to{transform:translate(-50%,0)}}
.cc-sheet h3{margin:0 0 10px;display:flex;justify-content:space-between;align-items:center;font-size:28px;font-weight:400}
.cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.cc-item{display:flex;flex-direction:column;gap:4px;padding:10px;border-radius:14px;background:#fff;border:3px solid #3a1a2a;text-align:left;box-shadow:0 3px 0 #3a1a2a}
.cc-item .nm{font-size:16px;font-weight:700}
.cc-item .tx{font-size:13px;color:#5a2a40;line-height:1.3}
.cc-item .pr{font-size:14px;color:#c06a1a;display:flex;align-items:center;gap:4px;font-weight:700}
.cc-tiers{display:grid;grid-template-columns:repeat(6,1fr);gap:4px}
.cc-tiers span{display:flex;flex-direction:column;align-items:center;font-size:10px;text-align:center;line-height:1.1;color:#5a2a40}
.cc-tiers img{width:40px;height:40px;image-rendering:pixelated}
.cc-tiers span.no img{filter:brightness(0) opacity(.25)}
.cc-tip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(104px + env(safe-area-inset-bottom));width:min(92vw,420px);padding:10px 14px;font-size:14px;line-height:1.35;pointer-events:none;text-align:center;z-index:2}
.cc-keys{position:absolute;left:10px;bottom:8px;font-size:12px;color:#fff;opacity:.85;pointer-events:none;text-shadow:1px 1px 0 #3a1a2a}
.cc-dim{position:absolute;inset:0;background:rgba(40,10,40,.35);z-index:5}
`;
