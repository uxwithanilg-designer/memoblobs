// Moonblade Ninja — the screens' styles: ink-and-moonlight panels with pixel edges, a pixel display font, app-style
// sheets and tab bar, the in-game HUD, cinematic cards and banners, and the thumb controls over a full-screen game (a
// floating joystick and round action buttons, as in the site's shooting games). Phone-first; nothing blurs over the game.
export const MN_CSS = `
.mn{position:absolute;inset:0;overflow:hidden;background:#05040a;color:#eef2ff;font-family:var(--font-mn),ui-sans-serif,system-ui;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.mn *{box-sizing:border-box}
.mn-view{position:absolute;left:0;right:0;top:0;bottom:0;background:#05040a}
.mn-pix{font-family:var(--font-mn),monospace;letter-spacing:.02em}
.mn-btn{appearance:none;border:0;cursor:pointer;font:inherit;color:inherit;background:none;padding:0}
.mn-panel{background:linear-gradient(180deg,rgba(22,18,40,.94),rgba(10,8,20,.96));border:2px solid #2c2650;box-shadow:0 0 0 2px #05040a,0 8px 0 rgba(0,0,0,.35);border-radius:6px}
.mn-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 30px;border-radius:6px;background:linear-gradient(180deg,#ff5a6a,#d8243a);color:#fff;font-weight:700;font-size:22px;letter-spacing:.06em;box-shadow:0 0 0 2px #05040a,inset 0 -5px 0 rgba(0,0,0,.25),inset 0 2px 0 rgba(255,255,255,.35),0 0 26px rgba(255,74,106,.45);text-shadow:0 2px 0 rgba(0,0,0,.35)}
.mn-cta:active{transform:translateY(2px)}
.mn-ghost{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:0 14px;border-radius:6px;background:rgba(255,255,255,.07);border:2px solid #2c2650;font-weight:600;font-size:14px}
.mn-home{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:max(12px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));background:linear-gradient(180deg,rgba(5,4,10,.55),rgba(5,4,10,0) 30%,rgba(5,4,10,0) 52%,rgba(5,4,10,.86))}
.mn-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.mn-coins{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:6px;background:rgba(5,4,10,.7);border:2px solid #2c2650;font-weight:700;font-size:15px}
.mn-logo{text-align:center;line-height:.86;margin-top:2vh;filter:drop-shadow(0 4px 0 #05040a)}
.mn-logo .a{display:block;font-size:clamp(40px,9vw,92px);font-weight:700;color:#eaf6ff;text-shadow:0 0 18px rgba(140,210,255,.55),3px 3px 0 #2a3566,-2px -2px 0 #05040a}
.mn-logo .b{display:block;font-size:clamp(30px,6.4vw,64px);font-weight:700;color:#ff4a62;letter-spacing:.32em;text-shadow:0 0 18px rgba(255,74,98,.55),3px 3px 0 #3a0a14}
.mn-logo .moon{display:inline-block;width:.62em;height:.62em;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff,#cfe4ff 60%,#8ab0e8);box-shadow:0 0 22px #9fd8ff;margin:0 .06em;transform:translateY(-.05em)}
.mn-card{max-width:560px;margin:0 auto;width:100%;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.mn-stage{display:flex;align-items:center;justify-content:space-between;gap:10px}
.mn-stage .n{font-size:13px;color:#9aa4d8;letter-spacing:.14em;text-transform:uppercase}
.mn-stage .t{font-size:21px;font-weight:700;line-height:1.1}
.mn-mission{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:6px;background:rgba(255,255,255,.05);border:2px dashed #2c2650;font-size:14px;line-height:1.3;color:#d8def8}
.mn-mission .i{font-size:22px}
.mn-row{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
.mn-tabs{display:flex;justify-content:center;gap:6px;max-width:560px;margin:0 auto;width:100%}
.mn-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:6px;background:rgba(5,4,10,.72);border:2px solid #2c2650;font-size:12px;font-weight:600;color:#c8d0f8}
.mn-tab b{font-size:19px;line-height:1}
.mn-sheet{position:absolute;left:0;right:0;bottom:0;max-height:86%;overflow:auto;padding:16px 16px max(16px,env(safe-area-inset-bottom));z-index:30;border-radius:12px 12px 0 0;animation:mnUp .22s ease-out}
.mn-sheet h3{margin:0 0 10px;font-size:22px;display:flex;justify-content:space-between;align-items:center}
.mn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.mn-item{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:6px;background:rgba(255,255,255,.05);border:2px solid #2c2650;text-align:left}
.mn-item.on{border-color:#ff5a6a;box-shadow:0 0 14px rgba(255,90,106,.35)}
.mn-item .nm{font-weight:700;font-size:16px}
.mn-item .tx{font-size:12px;color:#aab2e0;line-height:1.35}
.mn-item .pr{font-size:13px;font-weight:700;color:#ffd23f}
.mn-face{width:100%;aspect-ratio:1;border-radius:4px;background:radial-gradient(circle at 50% 40%,#2a3566,#0c0a18);image-rendering:pixelated}
.mn-bar{height:6px;border-radius:3px;background:#1a1630;overflow:hidden}.mn-bar i{display:block;height:100%;background:linear-gradient(90deg,#5ab8ff,#bfe8ff)}
@keyframes mnUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
/* hud */
.mn-hud{position:absolute;inset:0;pointer-events:none;padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 8px max(10px,env(safe-area-inset-left))}
.mn-hl{position:absolute;left:max(10px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));display:flex;flex-direction:column;gap:5px}
.mn-hearts{display:flex;gap:2px;filter:drop-shadow(0 2px 0 #05040a)}
.mn-stat{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:14px;text-shadow:0 2px 0 #05040a}
.mn-gauge{width:84px;height:9px;border-radius:2px;background:#120e22;border:2px solid #05040a;overflow:hidden}.mn-gauge i{display:block;height:100%;background:linear-gradient(90deg,#5ab8ff,#e8f6ff)}
.mn-gauge.full i{background:linear-gradient(90deg,#ffd23f,#fff4b0);animation:mnPulse .6s infinite alternate}
@keyframes mnPulse{to{filter:brightness(1.4)}}
.mn-hc{position:absolute;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;max-width:62%}
.mn-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:4px;background:rgba(5,4,10,.72);border:2px solid #2c2650;font-weight:700;font-size:13px;white-space:nowrap}
.mn-chip.done{border-color:#7cff8a;color:#c8ffd0}
.mn-dots{display:flex;gap:3px}.mn-dots i{width:7px;height:7px;border-radius:1px;background:#2c2650;border:1px solid #05040a}.mn-dots i.on{background:#ffe2a0}.mn-dots i.cur{background:#ff5a6a}
.mn-hr{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));text-align:right;font-size:12px;color:#c8d0f8;text-shadow:0 2px 0 #05040a;font-weight:700}
.mn-boss{position:absolute;left:50%;top:max(54px,calc(env(safe-area-inset-top) + 46px));transform:translateX(-50%);width:min(520px,70%);text-align:center}
.mn-boss .nm{font-size:15px;font-weight:700;color:#ffd0d8;text-shadow:0 2px 0 #05040a}
.mn-boss .bar{height:10px;margin-top:3px;border:2px solid #05040a;background:#2a0a14;border-radius:2px;overflow:hidden}.mn-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff2a4a,#ff8a5a);transition:width .15s}
.mn-banner{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;width:92%;animation:mnIn .35s cubic-bezier(.2,1.4,.5,1)}
.mn-banner .k{font-size:13px;letter-spacing:.3em;color:#ffd23f;text-transform:uppercase;text-shadow:0 2px 0 #05040a}
.mn-banner .big{font-size:clamp(30px,6.4vw,58px);font-weight:700;line-height:1;text-shadow:0 0 18px currentColor,3px 3px 0 #05040a}
.mn-banner .sub{font-size:15px;margin-top:6px;color:#eef2ff;text-shadow:0 2px 0 #05040a}
@keyframes mnIn{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.mn-toast{position:absolute;left:50%;bottom:24%;transform:translateX(-50%);padding:6px 12px;border-radius:4px;background:rgba(5,4,10,.8);border:2px solid currentColor;font-weight:700;font-size:14px;white-space:nowrap;animation:mnIn2 .25s ease-out}
@keyframes mnIn2{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}
.mn-intro{position:absolute;left:0;right:0;bottom:15%;display:flex;justify-content:center;pointer-events:none;animation:mnIn2 .4s ease-out}
.mn-intro .box{padding:12px 18px;max-width:min(560px,92%);text-align:center}
.mn-intro .s{font-size:12px;letter-spacing:.28em;color:#ffd23f;text-transform:uppercase}
.mn-intro .t{font-size:clamp(22px,4.6vw,34px);font-weight:700;line-height:1.1;margin:4px 0}
.mn-intro .w{font-size:13px;color:#9aa4d8}
.mn-intro .b{font-size:14px;color:#eef2ff;margin-top:6px}
.mn-clear{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;animation:mnIn .4s cubic-bezier(.2,1.4,.5,1)}
.mn-clear .big{font-size:clamp(34px,7vw,64px);font-weight:700;color:#bfe8ff;text-shadow:0 0 22px #5ab8ff,3px 3px 0 #05040a}
.mn-clear .st{display:flex;gap:14px;justify-content:center;margin-top:8px;font-weight:700;font-size:15px;text-shadow:0 2px 0 #05040a}
.mn-tip{position:absolute;left:50%;bottom:18%;transform:translateX(-50%);max-width:min(520px,92%);padding:8px 12px;text-align:center;font-size:13px;line-height:1.35;pointer-events:none}
.mn-keys{position:absolute;right:10px;bottom:8px;font-size:11px;color:#8a92c0;text-shadow:0 1px 0 #05040a;pointer-events:none}
/* thumb controls (as in the site's shooting games): a floating joystick on the left, round action buttons on the right */
.mn{--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--sb:env(safe-area-inset-bottom,0px)}
.mn-joy{position:absolute;left:0;bottom:0;width:50%;height:62%;pointer-events:auto;touch-action:none;z-index:5}
.mn-joy .base{position:absolute;width:124px;height:124px;margin:-62px 0 0 -62px;border-radius:50%;border:2px solid rgba(160,210,255,.5);background:radial-gradient(circle,rgba(120,190,255,.14),rgba(120,190,255,.03));box-shadow:0 0 22px -4px rgba(120,190,255,.6)}
.mn-joy .knob{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#f2f8ff,#8ac8ff 60%,#2a5ab0);box-shadow:0 0 18px rgba(140,200,255,.85),0 4px 0 rgba(0,0,0,.4)}
.mn-joy .ghost{position:absolute;left:calc(var(--sl) + 70px);bottom:calc(var(--sb) + 70px);width:100px;height:100px;margin:0 0 -50px -50px;border-radius:50%;border:2px dashed rgba(160,210,255,.4);display:grid;place-items:center;align-content:center;gap:2px;color:rgba(210,230,255,.75)}
.mn-joy .ghost i{font-style:normal;font-size:10px;letter-spacing:.14em;font-weight:700}
.mn-acts{position:absolute;right:calc(var(--sr) + 12px);bottom:calc(var(--sb) + 18px);width:246px;height:200px;pointer-events:none;z-index:6;transform-origin:bottom right}
.mn-act{position:absolute;display:grid;place-items:center;border:0;padding:0;border-radius:50%;color:#fff;cursor:pointer;pointer-events:auto;touch-action:none;-webkit-touch-callout:none;background:radial-gradient(circle at 50% 28%,var(--b1),#120c24 82%);box-shadow:0 6px 0 rgba(0,0,0,.5),inset 0 2px 0 rgba(255,255,255,.35),0 0 0 2px rgba(255,255,255,.16),0 0 22px -6px var(--b1);transition:transform .07s}
.mn-act:active,.mn-act.on{transform:translateY(4px) scale(.94)}
.mn-act small{position:absolute;bottom:-15px;font-weight:700;font-size:10px;letter-spacing:.12em;white-space:nowrap;text-shadow:0 1px 3px #000}
.mn-act .cnt{position:absolute;right:-5px;top:-5px;min-width:22px;height:22px;padding:0 5px;display:grid;place-items:center;border-radius:11px;background:#0e0a1c;border:2px solid #9fe8ff;font-size:11px;font-weight:700}
.mn-act.off{filter:grayscale(.85);opacity:.55}
.mn-act .fill{position:absolute;inset:0;border-radius:50%;background:conic-gradient(transparent var(--p),rgba(0,0,0,.55) 0)}
.mn-act.mn-moon:not(.off){animation:mnPulse .55s infinite alternate;box-shadow:0 6px 0 rgba(0,0,0,.5),inset 0 2px 0 rgba(255,255,255,.35),0 0 0 2px #ffd23f,0 0 26px #ffd23f}
.mn-slash{right:0;bottom:0;width:94px;height:94px}
.mn-jump{right:106px;bottom:2px;width:70px;height:70px}
.mn-dash{right:110px;bottom:94px;width:60px;height:60px}
.mn-star{right:18px;bottom:114px;width:62px;height:62px}
.mn-moon{right:184px;bottom:40px;width:56px;height:56px}
@media (orientation:landscape) and (max-height:500px){.mn-acts{transform:scale(.84)}.mn-joy .ghost{transform:scale(.85)}}
@media (orientation:portrait){.mn-acts{transform:scale(.92)}}
.mn.touch .mn-keys{display:none}
.mn.touch .mn-tip{bottom:42%}
.mn.touch .mn-toast{bottom:auto;top:calc(env(safe-area-inset-top,0px) + 74px)}
.mn.touch .mn-intro{bottom:auto;top:24%}
`;
