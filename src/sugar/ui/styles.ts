// Sugarfall — the screens' look: candy-coloured pixel panels with hard shadows, a pixel font, chunky app-style buttons
// and a tab bar, sized for thumbs on phones (safe areas included) and for a mouse on computers.
export const SF_CSS = `
.sf{position:absolute;inset:0;overflow:hidden;background:#1a0a2a;color:#fff;font-family:var(--font-sf),ui-monospace,monospace;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:none}
.sf *{box-sizing:border-box}
.sf-view{position:absolute;inset:0}
.sf-pix{text-shadow:2px 2px 0 #2a0a2a}
.sf-btn{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sf-panel{background:rgba(42,14,52,.84);border:3px solid #120614;box-shadow:inset 0 3px 0 rgba(255,255,255,.18),inset 0 -4px 0 rgba(0,0,0,.25),0 5px 0 rgba(0,0,0,.35);border-radius:14px}
.sf-cta{display:block;width:100%;padding:14px 10px;font-size:clamp(18px,5.6vw,26px);white-space:nowrap;font-weight:700;letter-spacing:2px;border-radius:16px;background:linear-gradient(#ff8fc0,#ff3b8a);border:3px solid #5a0a2e;box-shadow:inset 0 4px 0 rgba(255,255,255,.45),inset 0 -6px 0 rgba(120,0,50,.35),0 6px 0 #5a0a2e;color:#fff;text-shadow:2px 2px 0 #7a1040}
.sf-cta:active{transform:translateY(3px);box-shadow:inset 0 4px 0 rgba(255,255,255,.45),inset 0 -6px 0 rgba(120,0,50,.35),0 3px 0 #5a0a2e}
.sf-ghost{background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.25);border-radius:12px;padding:8px 12px;font-size:15px}
.sf-ghost:active{background:rgba(255,255,255,.22)}
.sf-home{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:max(12px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom));pointer-events:none}
.sf-home>*{pointer-events:auto}
.sf-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.sf-coins{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;background:rgba(20,6,26,.7);border:2px solid #120614;font-size:15px;font-weight:700;align-self:flex-start;flex:none}
.sf-logo{text-align:center;line-height:.95;margin-top:9vh}
.sf-logo .a{display:block;font-size:clamp(44px,12vw,78px);font-weight:700;letter-spacing:3px;color:#fff4fa;text-shadow:0 4px 0 #ff3b8a,0 8px 0 #a01a5a,4px 12px 0 #2a0a2a,-3px -3px 0 #2a0a2a,3px -3px 0 #2a0a2a,-3px 3px 0 #2a0a2a}
.sf-logo .b{display:inline-block;margin-top:12px;padding:5px 12px;font-size:clamp(13px,3.6vw,18px);letter-spacing:3px;background:#2a0a2a;border-radius:8px;color:#ffd36f;box-shadow:0 3px 0 #120614}
.sf-card{padding:14px;display:flex;flex-direction:column;gap:10px;max-width:440px;width:100%;margin:0 auto}
.sf-stage{display:flex;gap:10px;align-items:center}
.sf-stage .n{font-size:13px;color:#ffd0e8;letter-spacing:1px}
.sf-stage .t{font-size:19px;font-weight:700;line-height:1.15}
.sf-brief{font-size:14px;line-height:1.35;color:#f4e0ff}
.sf-face{width:52px;height:56px;image-rendering:pixelated;flex:none}
.sf-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:440px;width:100%;margin:10px auto 0}
.sf-tab{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px;border-radius:14px;background:rgba(42,14,52,.84);border:3px solid #120614;box-shadow:inset 0 3px 0 rgba(255,255,255,.15),0 4px 0 rgba(0,0,0,.35);font-size:12px}
.sf-tab b{font-size:22px;line-height:1}
.sf-hud{position:absolute;left:0;right:0;top:0;padding:max(6px,env(safe-area-inset-top)) 8px 0;pointer-events:none;display:flex;flex-direction:column;gap:6px}
.sf-hud.land{right:auto;width:min(230px,32vw);bottom:0;padding:max(8px,env(safe-area-inset-top)) 8px 8px max(8px,env(safe-area-inset-left))}
.sf-bar{display:flex;align-items:stretch;gap:6px}
.sf-goals{flex:1;display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 8px;min-height:58px}
.sf-goal{display:inline-flex;align-items:center;gap:3px;padding:2px 6px 2px 2px;border-radius:10px;background:rgba(0,0,0,.25);font-size:17px;font-weight:700;text-shadow:1px 1px 0 #1a0418}
.sf-goal img{width:24px;height:24px;image-rendering:pixelated}
.sf-goal.ok{background:rgba(60,200,120,.35)}
.sf-goal.ok i{color:#7aff9a;font-style:normal}
.sf-moves{width:70px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 2px;background:linear-gradient(#ffe46f,#ffb02f);border:3px solid #6a3a0a;border-radius:14px;box-shadow:inset 0 3px 0 rgba(255,255,255,.5),0 4px 0 rgba(0,0,0,.35);color:#5a2a0a;text-shadow:none}
.sf-moves b{font-size:28px;line-height:1}
.sf-moves span{font-size:10px;letter-spacing:1px}
.sf-moves.low{background:linear-gradient(#ff8f8f,#ff3b5c);color:#fff;border-color:#6a0a1a;animation:sfPulse .6s infinite alternate}
@keyframes sfPulse{to{transform:scale(1.06)}}
.sf-info{display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:2px 6px;color:#fff;text-shadow:1px 1px 0 #1a0418;background:rgba(26,8,30,.45);border-radius:8px}
.sf-dots{display:flex;gap:3px}
.sf-dots i{width:9px;height:9px;border-radius:3px;background:rgba(255,255,255,.25);border:1px solid rgba(0,0,0,.4)}
.sf-dots i.on{background:#7aff9a}
.sf-dots i.cur{background:#ffd36f;box-shadow:0 0 6px #ffd36f}
.sf-boss{padding:6px 8px}
.sf-boss .nm{display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;text-shadow:1px 1px 0 #1a0418}
.sf-hp{height:12px;border-radius:6px;background:#2a0a1a;border:2px solid #120614;overflow:hidden}
.sf-hp i{display:block;height:100%;background:linear-gradient(#ff8f8f,#ff2a4a);transition:width .25s}
.sf-duel{padding:6px 8px;font-size:13px;text-shadow:1px 1px 0 #1a0418}
.sf-tug{display:flex;height:14px;border-radius:7px;overflow:hidden;border:2px solid #120614;margin-top:4px}
.sf-tug i{display:block;transition:flex-grow .3s}
.sf-boosts{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:10px;padding:6px 10px max(8px,env(safe-area-inset-bottom));pointer-events:none}
.sf-boosts.land{left:max(8px,env(safe-area-inset-left));right:auto;width:min(230px,32vw);justify-content:flex-start;gap:6px}
.sf-boost{pointer-events:auto;position:relative;width:58px;height:58px;border-radius:16px;font-size:26px;background:rgba(42,14,52,.88);border:3px solid #120614;box-shadow:inset 0 3px 0 rgba(255,255,255,.18),0 4px 0 rgba(0,0,0,.4)}
.sf-boost.land{width:50px;height:50px;font-size:22px}
.sf-boost.on{background:#ff3b8a;box-shadow:0 0 0 3px #ffd36f,0 4px 0 rgba(0,0,0,.4)}
.sf-boost.off{opacity:.5}
.sf-boost em{position:absolute;right:-5px;bottom:-5px;min-width:22px;height:22px;padding:0 5px;border-radius:11px;background:#ffd36f;color:#5a2a0a;font-size:13px;font-style:normal;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #120614}
.sf-banner{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;animation:sfIn .5s cubic-bezier(.2,1.6,.4,1) both;width:max-content;max-width:94vw}
.sf-banner .k{font-size:13px;letter-spacing:3px;color:#ffd36f;text-transform:uppercase}
.sf-banner .big{font-size:clamp(28px,8vw,52px);font-weight:700;letter-spacing:2px;text-shadow:0 3px 0 #a01a5a,3px 6px 0 #2a0a2a,-2px -2px 0 #2a0a2a,2px -2px 0 #2a0a2a}
.sf-banner .sub{margin-top:6px;font-size:clamp(13px,3.6vw,18px);color:#fff4fa;text-shadow:2px 2px 0 #2a0a2a}
@keyframes sfIn{from{transform:translate(-50%,-50%) scale(.4);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.sf-intro{position:absolute;left:50%;transform:translateX(-50%);bottom:12%;width:min(92vw,420px);pointer-events:none;animation:sfUp .45s ease-out both}
.sf-intro .box{padding:12px 14px;text-align:center}
.sf-intro .s{font-size:12px;letter-spacing:2px;color:#ffd36f}
.sf-intro .t{font-size:20px;font-weight:700;margin:2px 0}
.sf-intro .w{font-size:13px;color:#ffd0e8}
.sf-intro .b{font-size:14px;margin-top:6px;color:#fff4fa}
@keyframes sfUp{from{transform:translate(-50%,30px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
.sf-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:110px;padding:8px 14px;border-radius:12px;background:rgba(20,6,26,.85);border:2px solid #120614;font-size:15px;pointer-events:none;animation:sfUp .3s ease-out both;white-space:nowrap}
.sf-fail{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);text-align:center;width:min(92vw,380px);padding:14px;animation:sfIn .4s cubic-bezier(.2,1.6,.4,1) both}
.sf-fail .big{font-size:30px;font-weight:700;color:#ff8fa8}
.sf-fail .sub{font-size:14px;margin:6px 0 12px;color:#fff4fa}
.sf-fail .row{display:flex;gap:8px;justify-content:center}
.sf-sheet{background:#2a0e34!important;position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(100%,520px);max-height:82%;overflow:auto;padding:14px 14px max(16px,env(safe-area-inset-bottom));border-radius:18px 18px 0 0;animation:sfSheet .3s ease-out both;z-index:5}
@keyframes sfSheet{from{transform:translate(-50%,100%)}to{transform:translate(-50%,0)}}
.sf-sheet h3{margin:0 0 10px;display:flex;justify-content:space-between;align-items:center;font-size:20px}
.sf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.sf-item{display:flex;flex-direction:column;gap:4px;padding:10px;border-radius:14px;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.14);text-align:left}
.sf-item .nm{font-size:16px;font-weight:700}
.sf-item .tx{font-size:13px;color:#f4e0ff;line-height:1.3}
.sf-item .pr{font-size:14px;color:#ffd36f;display:flex;align-items:center;gap:4px}
.sf-tip{position:absolute;left:50%;transform:translateX(-50%);bottom:96px;width:min(92vw,420px);padding:10px 14px;font-size:14px;line-height:1.35;pointer-events:none;text-align:center}
.sf-keys{position:absolute;right:10px;bottom:8px;font-size:11px;opacity:.75;pointer-events:none}
`;
