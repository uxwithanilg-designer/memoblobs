// Finley's Reef Rescue — the screens' styles: deep-sea glass panels with pixel edges and aqua light, a pixel display
// font, app-style sheets and tab bar, the HUD, big round thumb buttons (HINT, RETRY), and cinematic cards and banners
// over a full-screen game. Phone-first; nothing blurs over the game.
export const RF_CSS = `
.rf{position:absolute;inset:0;overflow:hidden;background:#041a2a;color:#eafcff;font-family:var(--font-rf),ui-sans-serif,system-ui;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--sb:env(safe-area-inset-bottom,0px);--st:env(safe-area-inset-top,0px)}
.rf *{box-sizing:border-box}
.rf-view{position:absolute;inset:0;background:#06324a}
.rf-pix{font-family:var(--font-rf),monospace;letter-spacing:.02em}
.rf-btn{appearance:none;border:0;cursor:pointer;font:inherit;color:inherit;background:none;padding:0}
.rf-panel{background:linear-gradient(180deg,rgba(8,52,82,.94),rgba(4,26,46,.96));border:2px solid #1a6a8a;box-shadow:0 0 0 2px #021220,0 8px 0 rgba(0,0,0,.3),inset 0 2px 0 rgba(140,240,255,.18);border-radius:10px}
.rf-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:58px;padding:0 34px;border-radius:12px;background:linear-gradient(180deg,#ffb03a,#ff6a3a);color:#fff;font-weight:700;font-size:23px;letter-spacing:.06em;box-shadow:0 0 0 2px #3a1406,inset 0 -5px 0 rgba(0,0,0,.22),inset 0 2px 0 rgba(255,255,255,.45),0 0 30px rgba(255,150,60,.5);text-shadow:0 2px 0 rgba(90,30,0,.45);animation:rfBob 1.6s ease-in-out infinite}
.rf-cta:active{transform:translateY(2px)}
@keyframes rfBob{50%{transform:translateY(-2px);box-shadow:0 0 0 2px #3a1406,inset 0 -5px 0 rgba(0,0,0,.22),inset 0 2px 0 rgba(255,255,255,.45),0 0 40px rgba(255,170,70,.7)}}
.rf-ghost{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:42px;padding:0 14px;border-radius:10px;background:rgba(140,240,255,.08);border:2px solid #1a6a8a;font-weight:600;font-size:14px}
.rf-home{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:max(12px,var(--st)) max(14px,var(--sr)) max(12px,var(--sb)) max(14px,var(--sl));background:linear-gradient(180deg,rgba(2,18,32,.5),rgba(2,18,32,0) 30%,rgba(2,18,32,0) 50%,rgba(2,18,32,.84))}
.rf-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:54px}
.rf-coins{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:10px;background:rgba(2,18,32,.72);border:2px solid #1a6a8a;font-weight:700;font-size:15px}
.rf-logo{text-align:center;line-height:.9;margin-top:1vh;filter:drop-shadow(0 4px 0 #021220)}
.rf-logo .a{display:block;font-size:clamp(26px,5.4vw,52px);font-weight:700;color:#ffd23f;letter-spacing:.2em;text-shadow:0 0 16px rgba(255,210,63,.5),3px 3px 0 #6a3a00}
.rf-logo .b{display:block;font-size:clamp(40px,9.4vw,96px);font-weight:700;color:#eafcff;text-shadow:0 0 22px rgba(90,230,255,.65),4px 4px 0 #0a4a6a,-2px -2px 0 #021220}
.rf-logo .c{display:inline-block;margin-top:10px;padding:4px 12px;border-radius:999px;background:rgba(2,18,32,.6);border:2px solid #1a6a8a;font-size:clamp(11px,2vw,15px);letter-spacing:.22em;text-transform:uppercase;color:#8af0ff}
.rf-card{max-width:560px;margin:0 auto;width:100%;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.rf-stage{display:flex;align-items:center;justify-content:space-between;gap:10px}
.rf-stage .n{font-size:12px;color:#8ad0e8;letter-spacing:.14em;text-transform:uppercase}
.rf-stage .t{font-size:21px;font-weight:700;line-height:1.1}
.rf-me{flex:none;width:72px;height:54px;display:grid;place-items:center;border-radius:10px;background:radial-gradient(circle at 50% 40%,#1a8ab0,#06324a);animation:rfSwim 2.2s ease-in-out infinite}
@keyframes rfSwim{50%{transform:translateY(-3px) rotate(-3deg)}}
.rf-mission{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(140,240,255,.06);border:2px dashed #1a6a8a;font-size:14px;line-height:1.3;color:#d0f4ff}
.rf-mission .i{font-size:22px}
.rf-row{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
.rf-sub{text-align:center;font-size:13px;color:#8ad0e8}
.rf-col{display:flex;flex-direction:column;gap:10px;font-size:14px}
.rf-tabs{display:flex;justify-content:center;gap:6px;max-width:560px;margin:10px auto 0;width:100%}
.rf-tab{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px;border-radius:10px;background:rgba(2,18,32,.74);border:2px solid #1a6a8a;font-size:12px;font-weight:600;color:#c0ecff}
.rf-tab b{font-size:19px;line-height:1}
.rf-sheet{position:absolute;left:0;right:0;bottom:0;max-height:86%;overflow:auto;padding:16px 16px max(16px,var(--sb));z-index:30;border-radius:16px 16px 0 0;animation:rfUp .22s ease-out}
.rf-sheet h3{margin:0 0 10px;font-size:22px;display:flex;justify-content:space-between;align-items:center}
.rf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.rf-item{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:10px;background:rgba(140,240,255,.05);border:2px solid #1a6a8a;text-align:left}
.rf-item.on{border-color:#ffb03a;box-shadow:0 0 16px rgba(255,176,58,.35)}
.rf-item .pic{display:grid;place-items:center;height:76px;border-radius:8px;background:radial-gradient(circle at 50% 40%,#1a8ab0,#06324a)}
.rf-item .nm{font-weight:700;font-size:16px}
.rf-item .tx{font-size:12px;color:#a8d8ea;line-height:1.38}
.rf-item .pr{font-size:13px;font-weight:700;color:#ffd23f;display:inline-flex;gap:4px;align-items:center}
@keyframes rfUp{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
/* hud */
.rf-hud{position:absolute;inset:0;pointer-events:none}
.rf-hl{position:absolute;left:max(10px,var(--sl));top:max(8px,var(--st));display:flex;flex-direction:column;gap:5px}
.rf-stat{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:14px;text-shadow:0 2px 0 #021220;padding:3px 8px;border-radius:8px;background:rgba(2,18,32,.55)}
.rf-hc{position:absolute;left:50%;top:max(8px,var(--st));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;width:min(620px,64%)}
.rf-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:rgba(2,18,32,.74);border:2px solid #1a6a8a;font-weight:700;font-size:13px;white-space:nowrap}
.rf-dots{display:flex;gap:3px;flex-wrap:wrap;justify-content:center;max-width:100%}.rf-dots i{width:8px;height:8px;border-radius:2px;background:#0e4a66;border:1px solid #021220}.rf-dots i.on{background:#7cffb0}.rf-dots i.cur{background:#ffb03a;box-shadow:0 0 6px #ffb03a}
.rf-prompt{font-size:13px;font-weight:600;text-align:center;color:#eafcff;text-shadow:0 2px 0 #021220,0 0 8px #021220;line-height:1.25}
.rf-moves{font-size:13px;font-weight:700;color:#8af0ff;padding:2px 10px;border-radius:999px;background:rgba(2,18,32,.6)}.rf-moves.low{color:#ff8a8a;animation:rfPulse .5s infinite alternate}
@keyframes rfPulse{to{filter:brightness(1.5)}}
.rf-boss{position:absolute;left:50%;bottom:max(14px,calc(var(--sb) + 10px));transform:translateX(-50%);width:min(440px,52%);text-align:center}
.rf-boss .nm{font-size:14px;font-weight:700;color:#ffd0d8;text-shadow:0 2px 0 #021220}
.rf-boss .bar{height:10px;margin-top:3px;border:2px solid #021220;background:#3a0a14;border-radius:3px;overflow:hidden}.rf-boss .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff2a4a,#ff9a5a);transition:width .4s}
.rf-keys{position:absolute;left:10px;bottom:8px;font-size:11px;color:#8ab8cc;text-shadow:0 1px 0 #021220}
/* thumb buttons */
.rf-acts{position:absolute;right:calc(var(--sr) + 14px);bottom:calc(var(--sb) + 22px);display:flex;flex-direction:column;gap:22px;align-items:center;z-index:6;pointer-events:none}
.rf-act{position:relative;display:grid;place-items:center;width:64px;height:64px;border-radius:50%;color:#fff;pointer-events:auto;touch-action:manipulation;background:radial-gradient(circle at 50% 28%,var(--b1),#052238 84%);box-shadow:0 6px 0 rgba(0,0,0,.45),inset 0 2px 0 rgba(255,255,255,.4),0 0 0 2px rgba(255,255,255,.18),0 0 22px -6px var(--b1);transition:transform .07s}
.rf-act:active{transform:translateY(4px) scale(.94)}
.rf-act small{position:absolute;bottom:-16px;font-weight:700;font-size:10px;letter-spacing:.12em;text-shadow:0 1px 3px #000}
.rf-act .cnt{position:absolute;right:-6px;top:-6px;min-width:22px;height:22px;padding:0 5px;display:inline-flex;gap:2px;align-items:center;justify-content:center;border-radius:11px;background:#052238;border:2px solid #ffd23f;font-size:11px;font-weight:700}
.rf-act.hint{--b1:#ffc23a;width:72px;height:72px}
.rf-act.retry{--b1:#3ab8e8;width:54px;height:54px}
/* cards and banners */
.rf-banner{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;width:92%;animation:rfIn .35s cubic-bezier(.2,1.4,.5,1)}
.rf-banner .k{font-size:13px;letter-spacing:.3em;color:#ffd23f;text-transform:uppercase;text-shadow:0 2px 0 #021220}
.rf-banner .big{font-size:clamp(32px,6.6vw,62px);font-weight:700;line-height:1;text-shadow:0 0 18px currentColor,3px 3px 0 #021220}
.rf-banner .sub{font-size:15px;margin-top:6px;color:#eafcff;text-shadow:0 2px 0 #021220,0 0 10px #021220}
@keyframes rfIn{from{transform:translate(-50%,-50%) scale(.6);opacity:0}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
.rf-toast{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);padding:6px 14px;border-radius:999px;background:rgba(2,18,32,.84);border:2px solid currentColor;font-weight:700;font-size:14px;white-space:nowrap;max-width:94%;overflow:hidden;text-overflow:ellipsis;animation:rfIn2 .25s ease-out;pointer-events:none}
@keyframes rfIn2{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}
.rf-intro{position:absolute;left:0;right:0;bottom:14%;display:flex;justify-content:center;pointer-events:none;animation:rfRise .4s ease-out}
@keyframes rfRise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.rf-intro .box{padding:12px 20px;max-width:min(560px,90%);text-align:center}
.rf-intro .s{font-size:12px;letter-spacing:.26em;color:#ffd23f;text-transform:uppercase}
.rf-intro .t{font-size:clamp(22px,4.6vw,34px);font-weight:700;line-height:1.1;margin:4px 0}
.rf-intro .w{font-size:13px;color:#8ad0e8}
.rf-intro .b{font-size:14px;color:#eafcff;margin-top:6px}
.rf-clear{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;width:94%;animation:rfIn .4s cubic-bezier(.2,1.4,.5,1)}
.rf-clear .big{font-size:clamp(34px,7vw,66px);font-weight:700;color:#ffd23f;text-shadow:0 0 22px #ffb03a,3px 3px 0 #021220}
.rf-clear .st{display:flex;gap:14px;justify-content:center;margin-top:8px;font-weight:700;font-size:15px;text-shadow:0 2px 0 #021220}
.rf-clear .nx{margin-top:8px;font-size:13px;color:#8af0ff;letter-spacing:.14em;text-transform:uppercase;text-shadow:0 2px 0 #021220}
.rf-tip{position:absolute;left:50%;bottom:16%;transform:translateX(-50%);max-width:min(520px,80%);padding:8px 12px;text-align:center;font-size:13px;line-height:1.35;pointer-events:none}
@media (orientation:portrait){.rf-hl{flex-direction:row}.rf-hc{top:calc(max(8px,var(--st)) + 38px);width:calc(100% - 20px)}.rf-acts{bottom:calc(var(--sb) + 26px)}}
@media (max-height:460px){.rf-prompt{font-size:12px}.rf-act.hint{width:62px;height:62px}.rf-act.retry{width:48px;height:48px}.rf-acts{gap:18px}}
.rf.touch .rf-keys{display:none}
.rf.touch .rf-toast{bottom:auto;top:calc(var(--st) + 104px)}
`;
