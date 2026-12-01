// Silkweb Spider Solitaire's look: a midnight velvet table with a faint silk sheen, crisp white cards, silver-blue
// trim and glass panels with solid backgrounds (no blur needed, so phones in lite mode read the same).
export const SPIDER_CSS = `
.spi-root{position:absolute;inset:0;overflow:hidden;color:#eef3fb;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(120% 90% at 50% 20%,#1a2438 0%,#0c1220 60%,#070a12 100%)}
.spi-root *{box-sizing:border-box}
.spi-svg{display:block;width:100%;height:100%}
.spi-serif{font-family:'Times New Roman','Noto Serif',Georgia,serif}
/* ------------------------------------------------ table */
.spi-table{position:absolute;inset:0}
.spi-felt{position:absolute;inset:0;background:var(--sheen,none),radial-gradient(ellipse 85% 75% at 50% 40%,color-mix(in srgb,var(--f1) 100%,#fff 5%) 0%,var(--f1) 35%,var(--f2) 100%);background-size:260px 260px,auto;background-blend-mode:soft-light,normal}
.spi-felt::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 70% 60% at 50% 45%,transparent 60%,rgba(0,0,0,.35));pointer-events:none}
.spi-top{position:absolute;left:0;right:0;top:0;z-index:40;display:flex;align-items:flex-start;gap:8px;padding:calc(max(env(safe-area-inset-top),6px) + 8px) calc(max(env(safe-area-inset-right),6px) + 64px) 0 calc(max(env(safe-area-inset-left),6px) + 12px);pointer-events:none}
.spi-title{display:flex;flex-direction:column;min-width:0;padding:5px 12px;border-radius:12px;background:rgba(8,12,22,.66);border:1px solid rgba(201,214,234,.22)}
.spi-title b{font-size:14px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spi-title span{font-size:10.5px;opacity:.7;white-space:nowrap}
.spi-stats{margin-left:auto;display:flex;gap:4px;padding:4px 6px;border-radius:12px;background:rgba(8,12,22,.66);border:1px solid rgba(201,214,234,.22)}
.spi-stats span{display:flex;flex-direction:column;align-items:center;min-width:46px;line-height:1.05}
.spi-stats small{font-size:9px;letter-spacing:.08em;text-transform:uppercase;opacity:.65}
.spi-stats b{font-size:16px;font-variant-numeric:tabular-nums;color:#dfe9f8}
.spi-play{position:absolute;inset:0;z-index:5;touch-action:none}
.spi-slot{position:absolute;border-radius:7px;border:1.5px dashed rgba(201,214,234,.2);background:rgba(255,255,255,.025)}
.spi-stock-slot,.spi-found-slot{position:absolute;border-radius:6px;border:1.5px dashed rgba(201,214,234,.18)}
.spi-stock-slot{cursor:pointer;display:grid;place-items:center;font-size:10px;opacity:.8}
.spi-slot-hint{box-shadow:0 0 0 2px #9fd3ff,0 0 22px rgba(159,211,255,.7);animation:spi-pulse 1s ease-in-out infinite}
@keyframes spi-pulse{50%{box-shadow:0 0 0 3px #cfe9ff,0 0 30px rgba(159,211,255,.95)}}
.spi-count{position:absolute;transform:translateX(-50%);font-size:10.5px;font-weight:700;white-space:nowrap;opacity:.75;pointer-events:none;z-index:200}
/* ------------------------------------------------ cards */
.spi-card{position:absolute;left:0;top:0;transform-origin:50% 50%;transition:transform .34s cubic-bezier(.22,.8,.26,1);cursor:pointer;touch-action:none;contain:layout}
.spi-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .34s cubic-bezier(.3,.7,.3,1);transform:rotateY(180deg)}
.spi-flip.up{transform:rotateY(0)}
.spi-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:8%/5.7%;box-shadow:0 1px 1px rgba(0,0,0,.25),0 3px 8px rgba(0,0,0,.25)}
.spi-back{transform:rotateY(180deg)}
.spi-card.is-movable .spi-front{box-shadow:0 0 0 1.5px rgba(159,211,255,.75),0 3px 8px rgba(0,0,0,.3)}
.spi-card.is-hint .spi-front{animation:spi-hint .9s ease-in-out infinite}
@keyframes spi-hint{50%{box-shadow:0 0 0 3px #ffe27a,0 0 22px rgba(255,226,122,.9)}}
.spi-shake{animation:spi-shake .36s ease}
@keyframes spi-shake{20%{margin-left:-5px}40%{margin-left:5px}60%{margin-left:-3px}80%{margin-left:3px}}
.spi-won .spi-card{transition-duration:.6s}
/* ------------------------------------------------ bar and panels */
.spi-bar{position:absolute;left:50%;transform:translateX(-50%);z-index:300;display:flex;gap:8px}
.spi-bar-side{left:auto;transform:translateY(-50%);flex-direction:column}
.spi-bar-side .spi-btn{flex-direction:column;gap:2px;padding:6px 8px;min-width:56px;font-size:11px}
.spi-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:0 16px;border-radius:12px;font-weight:700;font-size:14px;color:#eef3fb;
  background:linear-gradient(180deg,#2a3650,#18213a);border:1px solid rgba(201,214,234,.3);box-shadow:0 3px 0 rgba(0,0,0,.45);white-space:nowrap;transition:transform .1s}
.spi-btn:active{transform:translateY(1px) scale(.98)}
.spi-btn:disabled{opacity:.4}
.spi-btn-main{color:#0b1830;background:linear-gradient(180deg,#e8f3ff,#9fc6ef);border-color:#ffffff;box-shadow:0 3px 0 #4c6f99,0 8px 18px rgba(159,198,239,.35)}
.spi-title .spi-mis{font-size:10.5px;opacity:.9;color:#ffe9a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spi-toast{position:absolute;left:50%;top:96px;z-index:500;max-width:88%;padding:8px 16px;border-radius:12px;background:rgba(10,14,24,.94);border:1px solid rgba(159,211,255,.45);font-size:13.5px;font-weight:600;text-align:center;pointer-events:none}
.spi-scrim{position:absolute;inset:0;z-index:800;display:grid;place-items:center;padding:14px;background:rgba(4,6,12,.55)}
.spi-panel{width:min(420px,100%);padding:18px;border-radius:20px;text-align:center;background:linear-gradient(180deg,#1c2640,#111829);border:1px solid rgba(201,214,234,.35);box-shadow:0 30px 70px rgba(0,0,0,.7)}
.spi-h{font-family:'Times New Roman','Noto Serif',Georgia,serif;font-size:28px;font-weight:700;color:#e6f0ff}
.spi-p{margin-top:6px;font-size:14px;opacity:.85}
.spi-winbanner{position:absolute;left:50%;top:42%;z-index:700;padding:18px 26px;border-radius:20px;text-align:center;background:rgba(12,18,32,.94);border:1px solid rgba(201,214,234,.5);box-shadow:0 30px 70px rgba(0,0,0,.6);white-space:nowrap}
.spi-shine{background:linear-gradient(90deg,#cfe0f5,#ffffff,#ffe9a8,#cfe0f5);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:spi-sh 2.4s linear infinite}
@keyframes spi-sh{to{background-position:300% 0}}
/* ------------------------------------------------ lobby */
.spi-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.spi-scroll::-webkit-scrollbar{display:none}
.spi-wrap{max-width:980px;margin:0 auto;padding:calc(max(env(safe-area-inset-top),12px) + 62px) 16px 40px}
.spi-hero{position:relative;overflow:hidden;border-radius:26px;padding:22px;border:1px solid rgba(201,214,234,.35);
  background:radial-gradient(90% 120% at 85% 0%,rgba(159,211,255,.18),transparent 60%),radial-gradient(ellipse 80% 90% at 30% 70%,var(--f1),var(--f2));box-shadow:inset 0 0 60px rgba(0,0,0,.45),0 20px 40px rgba(0,0,0,.45)}
.spi-logo{font-family:'Times New Roman','Noto Serif',Georgia,serif;font-weight:700;line-height:.95;color:#f2f7ff;text-shadow:0 2px 0 rgba(0,0,0,.35),0 10px 30px rgba(0,0,0,.35)}
.spi-logo small{display:block;font-size:.3em;letter-spacing:.5em;text-transform:uppercase;color:#9fd3ff;margin-bottom:.35em}
.spi-kicker{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9fd3ff}
.spi-glass{border-radius:18px;background:rgba(12,18,32,.8);border:1px solid rgba(201,214,234,.22);box-shadow:0 10px 24px rgba(0,0,0,.35)}
.spi-tile{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:18px;text-align:left;background:linear-gradient(180deg,rgba(30,40,64,.92),rgba(16,22,38,.92));border:1px solid rgba(201,214,234,.25);transition:transform .12s,border-color .2s}
.spi-tile:hover{border-color:rgba(159,211,255,.6)}
.spi-tile:active{transform:scale(.985)}
.spi-h2{font-family:'Times New Roman','Noto Serif',Georgia,serif;font-size:22px;font-weight:700;color:#e6f0ff}
.spi-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)}
.spi-seg{display:flex;flex-wrap:wrap;gap:6px}
.spi-seg button{min-height:40px;padding:0 14px;border-radius:11px;font-weight:700;font-size:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);color:#e6eefb}
.spi-seg button[aria-pressed="true"]{background:linear-gradient(180deg,#e8f3ff,#9fc6ef);color:#0b1830;border-color:#fff}
.spi-sheet{width:min(560px,100%);max-height:calc(100% - 10px);display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;border-radius:20px;background:linear-gradient(180deg,#1c2640,#111829);border:1px solid rgba(201,214,234,.4);box-shadow:0 30px 70px rgba(0,0,0,.7)}
.spi-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.spi-sheet-head small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.spi-sheet-head b{font-family:'Times New Roman','Noto Serif',Georgia,serif;font-size:22px;color:#e6f0ff}
.spi-x{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.08)}
.spi-body{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.spi-prog{height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.spi-prog>b{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#7fb6ea,#e6f2ff)}
.spi-mini{display:inline-block;flex:none;border-radius:4px;overflow:hidden;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.spi-banner{position:absolute;left:50%;top:38%;z-index:900;padding:12px 22px;border-radius:16px;background:rgba(10,14,24,.94);border:1px solid rgba(201,214,234,.55);font-family:'Times New Roman','Noto Serif',Georgia,serif;font-size:22px;font-weight:700;color:#e6f0ff;white-space:nowrap;box-shadow:0 20px 50px rgba(0,0,0,.6)}
@media (max-width:560px){.spi-top{flex-wrap:wrap;row-gap:6px}.spi-title{max-width:calc(100% - 4px)}.spi-stats{margin-left:0}.spi-stats span{min-width:40px}.spi-stats b{font-size:14px}}
@media (prefers-reduced-motion:reduce){.spi-card,.spi-flip{transition-duration:.12s!important}.spi-shine,.spi-slot-hint,.spi-card.is-hint .spi-front{animation:none}}
`;
