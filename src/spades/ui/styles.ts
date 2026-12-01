// Spades Night's look: a late-night card club — a deep felt table (each club has its own colour) under a warm lamp,
// with a copper inlay ring where the tricks fall; warm white cards with art-deco courts; dark glass panels with copper
// trim and copper primary buttons. Panels have solid translucent backgrounds (no blur needed), so phones in lite mode
// read the same.
export const SPADES_CSS = `
.spd-root{position:absolute;inset:0;overflow:hidden;color:#f7ead9;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(120% 90% at 50% 25%,#2b1418 0%,#160a0d 58%,#0b0507 100%)}
.spd-root *{box-sizing:border-box}
.spd-serif{font-family:'Didot','Bodoni 72','Times New Roman','Noto Serif',Georgia,serif;letter-spacing:.02em}
.spd-svg{display:block;width:100%;height:100%}
/* ------------------------------------------------ table */
.spd-table{position:absolute;inset:0}
.spd-felt{position:absolute;inset:0;background:var(--felt-img,none),radial-gradient(ellipse 70% 62% at 50% 46%,color-mix(in srgb,var(--f1) 100%,#fff 8%) 0%,var(--f1) 40%,var(--f2) 100%);background-size:240px 240px,auto;background-blend-mode:soft-light,normal}
.spd-felt::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 45%,transparent 55%,rgba(0,0,0,.42));pointer-events:none}
.spd-top{position:absolute;left:0;top:0;z-index:40;padding:calc(max(env(safe-area-inset-top),6px) + 6px) 0 0 calc(max(env(safe-area-inset-left),6px) + 8px);pointer-events:none}
.spd-top>*{pointer-events:auto}
.spd-board{display:grid;gap:2px;padding:6px 10px 5px;border-radius:14px;background:rgba(18,8,11,.78);border:1px solid color-mix(in srgb,var(--acc) 40%,transparent);color:inherit;text-align:left;min-width:170px}
.spd-board-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:10px;align-items:baseline;padding:2px 0}
.spd-board-row+.spd-board-row{border-top:1px solid rgba(255,255,255,.08)}
.spd-board-row em{font-style:normal;font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px;opacity:.85}
.spd-board-row.is-us em{color:var(--acc);opacity:1}
.spd-board-row b{grid-row:span 2;font-family:'Didot','Bodoni 72','Times New Roman',serif;font-size:21px;line-height:1;text-align:right;font-variant-numeric:lining-nums tabular-nums}
.spd-board-row small{font-size:10px;opacity:.65;white-space:nowrap}
.spd-board-foot{font-size:9.5px;letter-spacing:.04em;opacity:.6;margin-top:1px;white-space:nowrap}
.spd-play{position:absolute;inset:0;touch-action:none;z-index:5}
.spd-instant .spd-card,.spd-instant .spd-flip{transition:none!important}
.spd-ring{position:absolute;transform:translate(-50%,-50%);border-radius:50%;border:1.5px solid color-mix(in srgb,var(--acc) 30%,transparent);box-shadow:inset 0 0 40px rgba(0,0,0,.22),0 0 0 6px color-mix(in srgb,var(--acc) 6%,transparent);pointer-events:none;transition:box-shadow .3s,border-color .3s}
.spd-ring.is-hot{border-color:color-mix(in srgb,var(--acc) 65%,transparent);box-shadow:inset 0 0 40px rgba(0,0,0,.22),0 0 26px color-mix(in srgb,var(--acc) 30%,transparent)}
/* ------------------------------------------------ cards */
.spd-card{position:absolute;left:0;top:0;transform-origin:50% 50%;transition:transform .44s cubic-bezier(.22,.8,.26,1),opacity .3s;cursor:pointer;touch-action:none;contain:layout}
.spd-card.is-gone{opacity:0;pointer-events:none;transition:transform .55s cubic-bezier(.5,0,.6,1),opacity .35s .3s}
.spd-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .4s cubic-bezier(.3,.7,.3,1);transform:rotateY(180deg)}
.spd-flip.up{transform:rotateY(0)}
.spd-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:7.5%/5.4%;box-shadow:0 1px 1px rgba(0,0,0,.25),0 4px 10px rgba(0,0,0,.3)}
.spd-back{transform:rotateY(180deg)}
.spd-card.is-sel .spd-face{box-shadow:0 0 0 2.5px var(--acc),0 10px 22px rgba(0,0,0,.45)}
.spd-card.is-new .spd-face{box-shadow:0 0 0 2.5px #9ff0c8,0 0 18px rgba(159,240,200,.75)}
.spd-card.is-win .spd-face{box-shadow:0 0 0 2.5px #ffe08a,0 0 22px rgba(255,214,120,.8)}
.spd-card.is-hint .spd-face{animation:spd-hint 1s ease-in-out infinite}
@keyframes spd-hint{50%{box-shadow:0 0 0 3px #7fd1ff,0 0 24px rgba(127,209,255,.9)}}
.spd-card.is-dim .spd-face{filter:brightness(.55) saturate(.55)}
@media (hover:hover){.spd-card:not(.is-dim):hover .spd-flip.up{transform:translateY(-7px)}}
/* ------------------------------------------------ seats */
.spd-seat{position:absolute;z-index:320;display:flex;align-items:center;gap:7px;padding:4px 10px 4px 4px;border-radius:999px;background:rgba(18,8,11,.8);border:1px solid rgba(255,255,255,.12);pointer-events:none;transition:box-shadow .25s,border-color .25s;max-width:46vw}
.spd-seat-l{transform:translateY(-50%)}
.spd-seat-r{transform:translate(-100%,-50%);flex-direction:row-reverse;padding:4px 4px 4px 10px;text-align:right}
.spd-seat.is-you{transform:translateY(-100%)}
.spd-seat.is-turn{border-color:var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 55%,transparent),0 0 18px color-mix(in srgb,var(--acc) 45%,transparent)}
.spd-mono{position:relative;display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;font-family:'Didot','Times New Roman',serif;font-weight:700;font-size:13px;color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 0 0 2px color-mix(in srgb,var(--acc) 70%,transparent)}
.is-you .spd-mono{background:linear-gradient(180deg,#f6c49a,#c47a45)!important;color:#2a1306;font-size:11px}
.spd-dealer{position:absolute;right:-5px;bottom:-4px;display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:#f7ead9;color:#3a1a10;font-style:normal;font-size:9.5px;font-weight:800;box-shadow:0 1px 3px rgba(0,0,0,.5)}
.spd-seat-txt{display:flex;flex-direction:column;min-width:0;line-height:1.1}
.spd-seat-txt b{font-size:13px;white-space:nowrap;display:flex;align-items:center;gap:5px}
.spd-seat-r .spd-seat-txt b{flex-direction:row-reverse}
.spd-seat-bid{display:flex;gap:6px;font-size:11.5px;white-space:nowrap}
.spd-seat-r .spd-seat-bid{justify-content:flex-end}
.spd-seat-bid em{font-style:normal;font-weight:700;color:var(--acc)}
.spd-seat-bid em.is-nil{color:#9ff0c8}.spd-seat-bid em.is-bust{color:#ff9b8f;text-decoration:line-through}
.spd-seat-bid strong{font-weight:600;opacity:.9}
.spd-lv{display:inline-block;padding:0 6px;border-radius:99px;font-size:9px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.spd-lv-easy{background:#2e7d4f;color:#e6ffef}.spd-lv-medium{background:#a8741a;color:#fff3d6}.spd-lv-hard{background:#9b2c2c;color:#ffe3e3}
.spd-bubble{position:absolute;white-space:nowrap;padding:4px 11px;border-radius:12px;background:#fbf1e3;color:#2a1410;font-size:13px;font-weight:700;box-shadow:0 6px 16px rgba(0,0,0,.4)}
.spd-bubble-0{left:8px;bottom:calc(100% + 6px)}
.spd-bubble-1{left:8px;top:calc(100% + 6px)}
.spd-bubble-2{left:8px;top:calc(100% + 6px)}
.spd-bubble-3{right:8px;top:calc(100% + 6px)}
.spd-status{position:absolute;z-index:310;transform:translateX(-50%);max-width:min(560px,70%);padding:4px 14px;border-radius:99px;background:rgba(18,8,11,.6);text-align:center;font-size:13px;font-weight:600;color:#f7ead9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.spd-status-port{transform:translate(-50%,-50%);max-width:calc(100% - 20px);font-size:12.5px}
.spd-tools{position:absolute;right:calc(max(env(safe-area-inset-right),6px) + 10px);z-index:330;display:flex;gap:6px}
.spd-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:rgba(18,8,11,.78);border:1px solid color-mix(in srgb,var(--acc) 40%,transparent);color:#f7ead9}
.spd-icon:disabled{opacity:.4}
.spd-icon:active,.spd-btn:active{transform:translateY(1px) scale(.98)}
/* ------------------------------------------------ panels */
.spd-panel{position:absolute;left:50%;top:46%;z-index:600;width:min(380px,92vw);padding:14px 16px 16px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(40,18,22,.97),rgba(20,9,12,.97));border:1px solid color-mix(in srgb,var(--acc) 60%,transparent);box-shadow:0 24px 60px rgba(0,0,0,.65)}
.spd-panel-h{font-family:'Didot','Bodoni 72','Times New Roman',serif;font-size:24px;font-weight:700;color:#ffd9b4;line-height:1.1;margin-bottom:4px}
.spd-bidgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:12px}
.spd-bidgrid button{height:42px;border-radius:11px;font-family:'Didot','Times New Roman',serif;font-size:19px;font-weight:700;color:#f7ead9;background:linear-gradient(180deg,#4a2a2e,#2b161a);border:1px solid rgba(255,255,255,.16);box-shadow:0 3px 0 rgba(0,0,0,.45)}
.spd-bidgrid button:disabled{opacity:.25}
.spd-bidgrid button:not(:disabled):hover{border-color:var(--acc)}
.spd-bidgrid button.is-hint{border-color:#7fd1ff;box-shadow:0 0 0 2px #7fd1ff,0 0 16px rgba(127,209,255,.6)}
.spd-bidgrid .spd-nilbtn{font-family:var(--font-fredoka),system-ui,sans-serif;font-size:15px;color:#062a1d;background:linear-gradient(180deg,#b8f5d8,#5fcf9c);border-color:#e4fff1}
.spd-swapbar{position:absolute;left:50%;top:40%;z-index:600;display:flex;align-items:center;gap:10px;padding:8px 10px 8px 16px;border-radius:16px;background:rgba(22,10,13,.95);border:1px solid color-mix(in srgb,var(--acc) 55%,transparent);font-size:13px;font-weight:600}
.spd-last{position:absolute;left:50%;top:70px;z-index:650;padding:8px 12px 10px;border-radius:16px;background:rgba(22,10,13,.96);border:1px solid color-mix(in srgb,var(--acc) 50%,transparent);text-align:center}
.spd-last small{font-size:11px;opacity:.75}
.spd-last>div{display:flex;gap:8px;margin-top:6px}
.spd-last span{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px}
.spd-last span em{font-style:normal;opacity:.8}
.spd-last span.is-win .spd-mini{box-shadow:0 0 0 2px #ffe08a,0 0 14px rgba(255,214,120,.7)}
.spd-btn{min-height:44px;padding:0 18px;border-radius:12px;font-weight:700;font-size:15px;color:#f7ead9;background:linear-gradient(180deg,#4a2a2e,#2b161a);border:1px solid rgba(255,255,255,.18);box-shadow:0 3px 0 rgba(0,0,0,.45);white-space:nowrap;transition:transform .1s}
.spd-btn:disabled{opacity:.45}
.spd-btn-gold{color:#2a1306;background:linear-gradient(180deg,#f8d0a8,#cf8550);border-color:#ffe3c8;box-shadow:0 3px 0 #7d4522,0 8px 18px rgba(207,133,80,.35)}
.spd-btn-nil{color:#062a1d;background:linear-gradient(180deg,#b8f5d8,#5fcf9c);border-color:#e4fff1;box-shadow:0 3px 0 #2c7a58,0 0 20px rgba(95,207,156,.45)}
.spd-toast{position:absolute;left:50%;top:calc(max(env(safe-area-inset-top),6px) + 92px);z-index:700;max-width:88%;padding:8px 16px;border-radius:12px;background:rgba(22,10,13,.94);border:1px solid color-mix(in srgb,var(--acc) 55%,transparent);font-size:13.5px;font-weight:600;text-align:center;pointer-events:none}
/* ------------------------------------------------ sheets */
.spd-scrim{position:absolute;inset:0;z-index:800;display:grid;place-items:center;padding:14px;background:rgba(8,3,5,.62)}
.spd-sheet{width:min(560px,100%);max-height:calc(100% - 10px);display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;border-radius:20px;background:linear-gradient(180deg,#2a1519,#170a0d);border:1px solid rgba(240,180,138,.45);box-shadow:0 30px 70px rgba(0,0,0,.7)}
.spd-handres{width:min(640px,100%);overflow:auto}
.spd-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.spd-sheet-head small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.spd-sheet-head b{font-family:'Didot','Bodoni 72','Times New Roman',serif;font-size:22px;color:#ffd9b4}
.spd-x{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.08)}
.spd-sheet-body{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.spd-res{padding:8px 10px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1)}
.spd-res.is-us{border-color:rgba(240,180,138,.5);background:rgba(240,180,138,.07)}
.spd-res-h{display:flex;justify-content:space-between;gap:8px;font-size:14px}
.spd-res-h strong{font-family:'Didot','Times New Roman',serif;font-size:20px}
.spd-res ul{margin:6px 0;display:grid;gap:2px;font-size:12.5px}
.spd-res li{display:flex;justify-content:space-between;gap:10px;padding:2px 8px;border-radius:7px;background:rgba(255,255,255,.04)}
.spd-res-tot{display:flex;justify-content:space-between;font-weight:700;color:#ffd9b4;border-top:1px solid rgba(240,180,138,.3);padding-top:4px;font-size:13px}
.spd-tbl{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}
.spd-tbl th{position:sticky;top:0;background:#2a1519;font-size:10px;letter-spacing:.05em;text-transform:uppercase;opacity:.8;padding:4px 6px;text-align:right;white-space:nowrap}
.spd-tbl th:first-child,.spd-tbl td:first-child{text-align:left;width:26px}
.spd-tbl td{padding:4px 6px;border-top:1px solid rgba(255,255,255,.06);text-align:right;white-space:nowrap}
.spd-tbl td em{font-style:normal;display:inline-block;min-width:38px;color:#ffd9b4;font-weight:700}
.spd-totals{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:10px}
.spd-total{display:flex;flex-direction:column;align-items:center;padding:8px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.spd-total span{font-size:12px;opacity:.8}
.spd-total b{font-family:'Didot','Times New Roman',serif;font-size:26px;color:#ffd9b4}
.spd-total small{font-size:10.5px;opacity:.6}
.spd-total.is-win{border-color:#ffe08a;box-shadow:0 0 18px rgba(255,214,120,.3)}
/* ------------------------------------------------ lobby */
.spd-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.spd-scroll::-webkit-scrollbar{display:none}
.spd-wrap{max-width:980px;margin:0 auto;padding:calc(max(env(safe-area-inset-top),12px) + 62px) 16px 40px}
.spd-hero{position:relative;overflow:hidden;border-radius:26px;padding:22px 22px 20px;border:1px solid rgba(240,180,138,.4);
  background:radial-gradient(90% 120% at 85% 0%,rgba(240,180,138,.2),transparent 60%),radial-gradient(ellipse 80% 90% at 30% 70%,var(--f1),var(--f2));box-shadow:inset 0 0 60px rgba(0,0,0,.45),0 20px 40px rgba(0,0,0,.45)}
.spd-logo{font-family:'Didot','Bodoni 72','Times New Roman',serif;font-weight:700;line-height:.95;color:#ffe2c4;text-shadow:0 2px 0 rgba(0,0,0,.35),0 10px 30px rgba(0,0,0,.35)}
.spd-logo small{display:block;font-size:.3em;letter-spacing:.5em;text-transform:uppercase;color:#f0b48a;margin-bottom:.35em}
.spd-kicker{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#f0b48a}
.spd-pnl{border-radius:18px;background:rgba(24,10,13,.82);border:1px solid rgba(240,180,138,.22);box-shadow:0 10px 24px rgba(0,0,0,.35)}
.spd-tile{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:18px;text-align:left;background:linear-gradient(180deg,rgba(44,22,26,.92),rgba(24,10,13,.92));border:1px solid rgba(240,180,138,.25);transition:transform .12s,border-color .2s}
.spd-tile:hover{border-color:rgba(240,180,138,.6)}
.spd-tile:active{transform:scale(.985)}
.spd-h2{font-family:'Didot','Bodoni 72','Times New Roman',serif;font-size:22px;font-weight:700;color:#ffd9b4}
.spd-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1)}
.spd-seg{display:flex;flex-wrap:wrap;gap:6px}
.spd-seg button{min-height:40px;padding:0 14px;border-radius:11px;font-weight:700;font-size:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#f7ead9}
.spd-seg button[aria-pressed="true"]{background:linear-gradient(180deg,#f8d0a8,#cf8550);color:#2a1306;border-color:#ffe3c8}
.spd-mini{display:inline-block;flex:none;border-radius:4px;overflow:hidden;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.spd-prog{height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.spd-prog>b{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#cf8550,#f8d0a8)}
.spd-banner{position:absolute;left:50%;top:38%;z-index:900;padding:12px 22px;border-radius:16px;background:rgba(22,10,13,.95);border:1px solid rgba(240,180,138,.6);font-family:'Didot','Bodoni 72','Times New Roman',serif;font-size:22px;font-weight:700;color:#ffd9b4;white-space:nowrap;box-shadow:0 20px 50px rgba(0,0,0,.6)}
.spd-shine{background:linear-gradient(90deg,#ffd9b4,#fff3e4,#9ff0c8,#ffd9b4);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:spd-sh 2.4s linear infinite}
@keyframes spd-sh{to{background-position:300% 0}}
.spd-faces{display:flex;align-items:center}
.spd-faces .spd-mono{width:30px;height:30px;font-size:12px;margin-left:-6px}
.spd-faces .spd-mono:first-child{margin-left:0}
@media (max-width:560px){
  .spd-btn{padding:0 14px;font-size:14px}
  .spd-board{min-width:150px;padding:5px 8px 4px}
  .spd-board-row b{font-size:18px}
  .spd-seat{gap:5px;padding:3px 8px 3px 3px}
  .spd-seat-r{padding:3px 3px 3px 8px}
  .spd-mono{width:28px;height:28px;font-size:11px}
  .spd-seat-txt b{font-size:12px}
  .spd-seat-bid{font-size:10.5px}
  .spd-seat .spd-lv{display:none}
  .spd-bidgrid button{height:38px;font-size:17px}
}
@media (max-height:520px) and (orientation:landscape){
  .spd-board{min-width:150px;padding:4px 8px 3px;gap:0}
  .spd-board-row{padding:1px 0}
  .spd-board-row em{font-size:10.5px}
  .spd-board-row b{font-size:17px}
  .spd-board-row small{font-size:9px}
  .spd-board-foot{font-size:8.5px}
  .spd-mono{width:28px;height:28px;font-size:11px}
  .spd-seat{gap:5px;padding:3px 8px 3px 3px}
  .spd-seat-r{padding:3px 3px 3px 8px}
  .spd-seat-txt b{font-size:12px}
  .spd-seat-bid{font-size:10.5px}
  .spd-icon{width:40px;height:40px}
  .spd-bidgrid{gap:5px;margin-top:8px}
  .spd-bidgrid button{height:34px;font-size:16px}
  .spd-panel{padding:10px 12px 12px}
  .spd-panel-h{font-size:20px}
}
@media (prefers-reduced-motion:reduce){.spd-card,.spd-flip{transition-duration:.15s!important}.spd-shine{animation:none}}
`;
