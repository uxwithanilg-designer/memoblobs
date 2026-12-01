// Neon Ace Hold'em's look: a dark casino floor with neon light, an oval felt table (each casino has its colour) inside a
// padded black rail with a neon edge; white jumbo-index cards; glossy chips; dark glass panels and bold action buttons
// (red fold, teal call, gold raise). Panels have solid translucent backgrounds (no blur needed), so phones in lite mode
// read the same.
export const HOLDEM_CSS = `
.hld-root{position:absolute;inset:0;overflow:hidden;color:#f1f0fb;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(110% 80% at 50% 0%,#2a1f4e 0%,#140f2a 45%,#07060f 100%)}
.hld-root *{box-sizing:border-box}
.hld-svg{display:block;width:100%;height:100%}
.hld-display{font-family:'Arial Black','Helvetica Neue',Arial,sans-serif;letter-spacing:.02em}
/* ------------------------------------------------ table */
.hld-table{position:absolute;inset:0}
.hld-room{position:absolute;inset:0;background:radial-gradient(60% 40% at 15% 0%,color-mix(in srgb,var(--neon) 22%,transparent),transparent 70%),radial-gradient(60% 40% at 85% 0%,rgba(255,79,216,.16),transparent 70%),radial-gradient(90% 70% at 50% 60%,rgba(0,0,0,0),rgba(0,0,0,.55))}
.hld-top{position:absolute;left:0;right:0;top:0;z-index:60;display:flex;padding:calc(max(env(safe-area-inset-top),6px) + 6px) calc(max(env(safe-area-inset-right),6px) + 64px) 0 calc(max(env(safe-area-inset-left),6px) + 10px);pointer-events:none}
.hld-info{display:flex;flex-direction:column;min-width:0;padding:5px 12px;border-radius:12px;background:rgba(10,8,24,.72);border:1px solid color-mix(in srgb,var(--neon) 35%,transparent)}
.hld-info b{font-size:13.5px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hld-info span{font-size:11px;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hld-play{position:absolute;inset:0;z-index:5}
.hld-felt{position:absolute;border-radius:50%;background:var(--felt-img,none),radial-gradient(ellipse 70% 65% at 50% 42%,color-mix(in srgb,var(--f1) 100%,#fff 10%) 0%,var(--f1) 45%,var(--f2) 100%);background-size:220px 220px,auto;background-blend-mode:soft-light,normal;
  box-shadow:0 0 0 clamp(8px,1.6vmin,16px) #15131c,0 0 0 calc(clamp(8px,1.6vmin,16px) + 2px) color-mix(in srgb,var(--neon) 85%,transparent),0 0 26px calc(clamp(8px,1.6vmin,16px) + 2px) color-mix(in srgb,var(--neon) 30%,transparent),inset 0 0 50px rgba(0,0,0,.5),inset 0 2px 0 rgba(255,255,255,.06)}
.hld-felt::after{content:"";position:absolute;inset:7%;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--neon) 25%,transparent);pointer-events:none}
.hld-felt-logo{position:absolute;left:50%;top:70%;transform:translate(-50%,-50%);font-family:'Arial Black',Arial,sans-serif;font-size:clamp(14px,2.4vmin,22px);letter-spacing:.45em;color:rgba(255,255,255,.08);white-space:nowrap}
.hld-deck{position:absolute;transform:translate(-50%,-50%) rotate(-8deg);z-index:4;filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))}
.hld-deck::before{content:"";position:absolute;inset:0;transform:translate(2px,2px);border-radius:9%;background:#cfd2da}
.hld-deck>svg{position:relative}
.hld-pot{position:absolute;transform:translate(-50%,-50%);z-index:80;display:flex;align-items:center;gap:6px;white-space:nowrap}
.hld-pot b{padding:2px 10px;border-radius:99px;background:rgba(8,6,18,.75);font-size:13px;color:#ffe08a;border:1px solid rgba(255,224,138,.35)}
/* ------------------------------------------------ cards */
.hld-card{position:absolute;left:0;top:0;transform-origin:50% 50%;transition:transform .42s cubic-bezier(.22,.8,.26,1),opacity .3s,filter .3s;contain:layout;pointer-events:none}
.hld-card.is-gone{opacity:0;transition:transform .45s cubic-bezier(.4,0,.6,1),opacity .3s .2s}
.hld-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .42s cubic-bezier(.3,.7,.3,1);transform:rotateY(180deg)}
.hld-flip.up{transform:rotateY(0)}
.hld-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:9%/6.4%;box-shadow:0 1px 1px rgba(0,0,0,.25),0 4px 10px rgba(0,0,0,.35)}
.hld-back{transform:rotateY(180deg)}
.hld-card.is-win .hld-face{box-shadow:0 0 0 2.5px #ffe08a,0 0 20px rgba(255,214,120,.85)}
.hld-card.is-dim .hld-face{filter:brightness(.55) saturate(.6)}
/* ------------------------------------------------ chips */
.hld-stack{position:relative;display:inline-block;flex:none}
.hld-stack>span{position:absolute;left:0;filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}
.hld-bet{position:absolute;transform:translate(-50%,-50%);z-index:90;display:flex;align-items:flex-end;gap:4px;white-space:nowrap;pointer-events:none}
.hld-bet b{padding:1px 7px;border-radius:99px;background:rgba(8,6,18,.72);font-size:11.5px;color:#fff}
.hld-fly{position:absolute;transform:translate(-50%,-50%);z-index:95;transition:left .42s cubic-bezier(.5,0,.4,1),top .42s cubic-bezier(.5,0,.4,1),opacity .25s .3s;pointer-events:none}
.hld-fly-slow{transition:left .7s cubic-bezier(.4,0,.3,1),top .7s cubic-bezier(.4,0,.3,1),opacity .3s .55s}
.hld-dealer{position:absolute;transform:translate(-50%,-50%);z-index:85;transition:left .5s,top .5s;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
/* ------------------------------------------------ seats */
.hld-seat{position:absolute;z-index:150;transform:translate(-50%,-50%);display:flex;align-items:center;gap:7px;padding:4px 12px 4px 4px;border-radius:999px;background:rgba(10,8,24,.86);border:1.5px solid rgba(255,255,255,.14);transition:box-shadow .25s,border-color .25s,opacity .3s;white-space:nowrap}
.hld-seat.is-you{transform:translate(-50%,-50%);padding-right:16px}
.hld-seat.is-turn{border-color:var(--neon);box-shadow:0 0 0 2px color-mix(in srgb,var(--neon) 50%,transparent),0 0 22px color-mix(in srgb,var(--neon) 55%,transparent)}
.hld-seat.is-folded{opacity:.62}
.hld-seat.is-out{opacity:.38}
.hld-seat.is-winner{border-color:#ffe08a;box-shadow:0 0 0 2px rgba(255,224,138,.6),0 0 26px rgba(255,214,120,.6)}
.hld-av{display:block;flex:none;width:38px;height:38px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.25)}
.hld-mono{display:grid;place-items:center;width:100%;height:100%;font-weight:800;font-size:14px;color:#fff}
.hld-seat-txt{display:flex;flex-direction:column;line-height:1.1;min-width:0}
.hld-seat-txt b{font-size:13px;display:flex;align-items:center;gap:4px}
.hld-seat-txt em{font-style:normal;font-size:13.5px;font-weight:800;color:#ffe08a;font-variant-numeric:tabular-nums}
.hld-lv{display:inline-grid;place-items:center;width:15px;height:15px;border-radius:4px;font-style:normal;font-size:9.5px;font-weight:800}
.hld-lv-easy{background:#2e7d4f;color:#e6ffef}.hld-lv-medium{background:#a8741a;color:#fff3d6}.hld-lv-hard{background:#9b2c2c;color:#ffe3e3}
.hld-think{display:flex;gap:2px;margin-left:2px}.hld-think i{width:4px;height:4px;border-radius:50%;background:var(--neon);animation:hld-dot 1s infinite}
.hld-think i:nth-child(2){animation-delay:.15s}.hld-think i:nth-child(3){animation-delay:.3s}
@keyframes hld-dot{0%,100%{opacity:.25}50%{opacity:1}}
.hld-act{position:absolute;left:50%;top:calc(100% + 4px);transform:translateX(-50%);padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:800;white-space:nowrap;background:#e9e6ff;color:#1b1740;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.hld-seat-t .hld-act{top:50%;left:calc(100% + 6px);transform:translateY(-50%)}
.hld-act-fold{background:#4a4a56;color:#d8d8e2}.hld-act-raise,.hld-act-bet{background:#ffd24d;color:#3b2a00}.hld-act-allin{background:#ff4d6d;color:#fff}.hld-act-call{background:#4fe3c0;color:#06312a}
.hld-handname{position:absolute;left:50%;bottom:calc(100% + 4px);transform:translateX(-50%);padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;white-space:nowrap;background:rgba(8,6,18,.85);border:1px solid rgba(255,255,255,.2)}
.hld-seat-t .hld-handname{bottom:auto;top:50%;left:auto;right:calc(100% + 6px);transform:translateY(-50%)}
.hld-seat-l .hld-handname,.hld-seat-r .hld-handname{bottom:auto;top:calc(100% + 4px)}
.hld-handname.is-win{border-color:#ffe08a;color:#ffe08a}
.hld-mine{position:absolute;transform:translate(-50%,-50%);z-index:320;padding:2px 10px;border-radius:99px;background:rgba(8,6,18,.78);border:1px solid color-mix(in srgb,var(--neon) 40%,transparent);font-size:12px;font-weight:700;white-space:nowrap;pointer-events:none}
/* ------------------------------------------------ action bar */
.hld-bar{position:absolute;right:calc(max(env(safe-area-inset-right),6px) + 10px);bottom:calc(max(env(safe-area-inset-bottom),6px) + 8px);left:calc(max(env(safe-area-inset-left),6px) + 10px);z-index:400;display:flex;align-items:flex-end;justify-content:space-between;gap:10px;pointer-events:none}
.hld-bar>*{pointer-events:auto}
.hld-tools{display:flex;gap:6px}
.hld-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:rgba(10,8,24,.8);border:1px solid color-mix(in srgb,var(--neon) 35%,transparent);color:#f1f0fb}
.hld-icon:disabled{opacity:.4}
.hld-acts{display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(470px,62vw)}
.hld-raise{display:flex;flex-direction:column;gap:5px;width:100%;padding:6px 8px;border-radius:14px;background:rgba(10,8,24,.82);border:1px solid rgba(255,255,255,.12)}
.hld-presets{display:flex;gap:4px;justify-content:flex-end}
.hld-presets button{flex:1;min-height:30px;padding:0 6px;border-radius:9px;font-size:12px;font-weight:800;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);color:#f1f0fb}
.hld-presets button.is-on{background:#ffd24d;color:#3b2a00;border-color:#ffe9a3}
.hld-raise input[type=range]{width:100%;accent-color:#ffd24d;height:22px}
.hld-btns{display:flex;gap:6px;width:100%;justify-content:flex-end}
.hld-btn{min-height:48px;min-width:96px;padding:0 16px;border-radius:13px;font-weight:800;font-size:15px;color:#fff;border:1px solid rgba(255,255,255,.2);box-shadow:0 3px 0 rgba(0,0,0,.45);white-space:nowrap;transition:transform .1s}
.hld-btn:active,.hld-icon:active{transform:translateY(1px) scale(.98)}
.hld-btn-fold{background:linear-gradient(180deg,#e0435a,#a3172d)}
.hld-btn-call{background:linear-gradient(180deg,#2fc7a7,#11806b)}
.hld-btn-raise{color:#3b2a00;background:linear-gradient(180deg,#ffe07a,#e0a41c);border-color:#fff0b8}
.hld-btn.is-hint{box-shadow:0 0 0 3px #7fd1ff,0 0 18px rgba(127,209,255,.8)}
.hld-wait{padding:8px 14px;border-radius:12px;background:rgba(10,8,24,.72);font-size:13px;font-weight:600;opacity:.9}
.hld-bar-port{flex-direction:column;align-items:stretch;gap:6px}
.hld-bar-port .hld-tools{position:absolute;left:0;bottom:calc(100% + 6px)}
.hld-bar-port .hld-acts{max-width:none;width:100%;align-items:stretch}
.hld-bar-port .hld-btns{justify-content:stretch}
.hld-bar-port .hld-btn{flex:1;min-width:0;padding:0 8px;font-size:14px}
.hld-bar-port .hld-wait{text-align:center}
.hld-result{position:absolute;left:50%;top:calc(max(env(safe-area-inset-top),6px) + 64px);z-index:500;display:grid;gap:2px;max-width:min(560px,92vw);padding:8px 16px;border-radius:14px;background:rgba(10,8,24,.92);border:1px solid rgba(255,224,138,.45);text-align:center;font-size:13.5px;font-weight:700;pointer-events:none}
.hld-result p.is-you{color:#ffe08a}
.hld-toast{position:absolute;left:50%;top:42%;z-index:520;max-width:88%;padding:9px 16px;border-radius:12px;background:rgba(10,8,24,.94);border:1px solid color-mix(in srgb,var(--neon) 55%,transparent);font-size:13.5px;font-weight:700;text-align:center;pointer-events:none}
/* ------------------------------------------------ sheets */
.hld-scrim{position:absolute;inset:0;z-index:800;display:grid;place-items:center;padding:14px;background:rgba(4,3,10,.62)}
.hld-sheet{width:min(580px,100%);max-height:calc(100% - 10px);display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;border-radius:20px;background:linear-gradient(180deg,#1f1a3a,#100d22);border:1px solid rgba(181,160,255,.4);box-shadow:0 30px 70px rgba(0,0,0,.7)}
.hld-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.hld-sheet-head small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.hld-sheet-title{font-family:'Arial Black',Arial,sans-serif;font-size:20px;color:#ffe08a}
.hld-x{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.08)}
.hld-sheet-body{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.hld-mini{display:inline-block;flex:none;border-radius:4px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,.4)}
/* ------------------------------------------------ lobby */
.hld-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.hld-scroll::-webkit-scrollbar{display:none}
.hld-wrap{max-width:1000px;margin:0 auto;padding:calc(max(env(safe-area-inset-top),12px) + 62px) 16px 40px}
.hld-hero{position:relative;overflow:hidden;border-radius:26px;padding:22px 22px 20px;border:1px solid color-mix(in srgb,var(--neon,#ff4fd8) 45%,transparent);
  background:radial-gradient(80% 110% at 85% 0%,color-mix(in srgb,var(--neon,#ff4fd8) 22%,transparent),transparent 60%),radial-gradient(ellipse 80% 90% at 30% 70%,var(--f1),var(--f2));box-shadow:inset 0 0 60px rgba(0,0,0,.45),0 20px 40px rgba(0,0,0,.45)}
.hld-logo{font-family:'Arial Black','Helvetica Neue',Arial,sans-serif;font-weight:900;line-height:.92;color:#fff;text-shadow:0 0 18px rgba(255,79,216,.75),0 0 2px #fff,0 4px 0 rgba(0,0,0,.3)}
.hld-logo span{color:#4fe3ff;text-shadow:0 0 18px rgba(79,227,255,.8),0 0 2px #fff}
.hld-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ffd24d}
.hld-pnl{border-radius:18px;background:rgba(12,10,28,.84);border:1px solid rgba(181,160,255,.25);box-shadow:0 10px 24px rgba(0,0,0,.35)}
.hld-tile{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:18px;text-align:left;background:linear-gradient(180deg,rgba(36,28,70,.92),rgba(16,12,34,.92));border:1px solid rgba(181,160,255,.25);transition:transform .12s,border-color .2s}
.hld-tile:hover{border-color:rgba(255,210,77,.6)}
.hld-tile:active{transform:scale(.985)}
.hld-h2{font-family:'Arial Black',Arial,sans-serif;font-size:20px;color:#ffe08a}
.hld-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1)}
.hld-seg{display:flex;flex-wrap:wrap;gap:6px}
.hld-seg button{min-height:40px;padding:0 14px;border-radius:11px;font-weight:700;font-size:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#f1f0fb}
.hld-seg button[aria-pressed="true"]{background:linear-gradient(180deg,#ffe07a,#e0a41c);color:#3b2a00;border-color:#fff0b8}
.hld-gold{color:#3b2a00;background:linear-gradient(180deg,#ffe07a,#e0a41c);border-color:#fff0b8;box-shadow:0 3px 0 #8a6214,0 8px 18px rgba(224,164,28,.35)}
.hld-plain{background:linear-gradient(180deg,#3a3460,#221d40)}
.hld-prog{height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.hld-prog>b{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#ff4fd8,#ffd24d)}
.hld-faces{display:flex;align-items:center}
.hld-faces .hld-mono{width:28px;height:28px;border-radius:50%;font-size:11px;margin-left:-6px;box-shadow:0 0 0 2px #120e26}
.hld-faces .hld-mono:first-child{margin-left:0}
.hld-banner{position:absolute;left:50%;top:38%;z-index:900;padding:12px 22px;border-radius:16px;background:rgba(10,8,24,.95);border:1px solid rgba(255,224,138,.6);font-family:'Arial Black',Arial,sans-serif;font-size:20px;color:#ffe08a;white-space:nowrap;box-shadow:0 20px 50px rgba(0,0,0,.6)}
.hld-shine{background:linear-gradient(90deg,#ffe08a,#fff,#ff4fd8,#4fe3ff,#ffe08a);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;animation:hld-sh 2.6s linear infinite}
@keyframes hld-sh{to{background-position:300% 0}}
@media (max-width:560px){
  .hld-seat{gap:4px;padding:3px 8px 3px 3px}
  .hld-av{width:30px;height:30px}
  .hld-seat-txt b{font-size:11.5px}
  .hld-seat-txt em{font-size:12px}
  .hld-lv{display:none}
  .hld-act{font-size:10.5px;padding:1px 7px}
}
@media (max-height:520px) and (orientation:landscape){
  .hld-btn{min-height:42px;min-width:84px;font-size:14px}
  .hld-av{width:30px;height:30px}
  .hld-seat{padding:3px 9px 3px 3px}
  .hld-presets button{min-height:26px}
  .hld-raise{padding:4px 6px;gap:3px}
  .hld-icon{width:40px;height:40px}
}
@media (prefers-reduced-motion:reduce){.hld-card,.hld-flip,.hld-fly{transition-duration:.15s!important}.hld-shine{animation:none}}
`;
