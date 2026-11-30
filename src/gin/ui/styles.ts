// Gin Rummy Lounge's look: a lamp-lit room around a felt table with a leather rail and a thin gold pinstripe; ivory
// cards; dark glass panels with gold trim; gold primary buttons. Panels have solid translucent backgrounds (no blur
// needed), so phones in lite mode read the same.
export const GIN_CSS = `
.gin-root{position:absolute;inset:0;overflow:hidden;color:#f4ecd8;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(120% 90% at 50% 30%,#2a2620 0%,#15130f 55%,#0b0a08 100%)}
.gin-root *{box-sizing:border-box}
.gin-serif{font-family:'Times New Roman','Noto Serif','Liberation Serif',Georgia,serif;letter-spacing:.02em}
.gin-svg{display:block;width:100%;height:100%}
/* ------------------------------------------------ table */
.gin-table{position:absolute;inset:0;display:flex;flex-direction:column}
.gin-felt{position:absolute;inset:max(env(safe-area-inset-top),6px) max(env(safe-area-inset-right),6px) max(env(safe-area-inset-bottom),6px) max(env(safe-area-inset-left),6px);border-radius:34px;
  background:var(--felt-img,none),radial-gradient(ellipse 75% 65% at 50% 48%,color-mix(in srgb,var(--f1) 100%,#fff 6%) 0%,var(--f1) 38%,var(--f2) 100%);background-size:220px 220px,auto;background-blend-mode:soft-light,normal;
  border:9px solid var(--rail);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--acc) 45%,transparent),inset 0 0 70px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06),0 18px 40px rgba(0,0,0,.6)}
.gin-felt::after{content:"";position:absolute;inset:10px;border-radius:24px;border:1px dashed color-mix(in srgb,var(--acc) 22%,transparent);pointer-events:none}
.gin-top{position:absolute;left:0;right:0;top:0;z-index:30;display:flex;align-items:flex-start;gap:8px;padding:calc(max(env(safe-area-inset-top),6px) + 12px) calc(max(env(safe-area-inset-right),6px) + 64px) 0 calc(max(env(safe-area-inset-left),6px) + 16px);pointer-events:none}
.gin-top>*{pointer-events:auto}
.gin-opp{position:relative;display:flex;align-items:center;gap:8px;min-width:0;max-width:46%;padding:5px 12px 5px 5px;border-radius:999px;background:rgba(12,14,12,.72);border:1px solid rgba(233,196,106,.28)}
.gin-opp b{font-size:14px;line-height:1.1}
.gin-mono{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;font-family:'Times New Roman','Noto Serif',serif;font-weight:700;font-size:15px;color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),0 0 0 2px rgba(233,196,106,.6)}
.gin-lv{display:inline-block;margin-top:1px;padding:0 7px;border-radius:99px;font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.gin-lv-easy{background:#2e7d4f;color:#e6ffef}.gin-lv-medium{background:#a8741a;color:#fff3d6}.gin-lv-hard{background:#9b2c2c;color:#ffe3e3}
.gin-dots{display:flex;gap:3px;margin-left:2px}.gin-dots i{width:5px;height:5px;border-radius:50%;background:#e9c46a;animation:gin-dot 1s infinite ease-in-out}
.gin-dots i:nth-child(2){animation-delay:.15s}.gin-dots i:nth-child(3){animation-delay:.3s}
@keyframes gin-dot{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}
.gin-bubble{position:absolute;left:44px;top:calc(100% + 6px);white-space:nowrap;padding:5px 11px;border-radius:12px;border-top-left-radius:3px;background:#f7efdc;color:#2a2116;font-size:13px;font-weight:600;box-shadow:0 6px 16px rgba(0,0,0,.35)}
.gin-score{margin-left:auto;display:grid;grid-template-columns:auto 1px auto;grid-template-rows:auto auto;align-items:center;column-gap:10px;padding:4px 14px 5px;border-radius:14px;background:rgba(12,14,12,.72);border:1px solid rgba(233,196,106,.28);color:inherit;text-align:center}
.gin-score span{display:flex;flex-direction:column;line-height:1}
.gin-score small{font-size:10px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gin-score b{font-family:'Times New Roman','Noto Serif',serif;font-size:22px;color:#f3d98b;font-variant-numeric:lining-nums tabular-nums}
.gin-score-sep{width:1px;height:26px;background:rgba(233,196,106,.35)}
.gin-score em{grid-column:1/-1;font-style:normal;font-size:10px;opacity:.65;margin-top:2px;white-space:nowrap}
.gin-play{position:absolute;inset:0;touch-action:none;z-index:5}
.gin-instant .gin-card,.gin-instant .gin-flip{transition:none!important}
.gin-slot{position:absolute;border-radius:9px;border:2px dashed rgba(255,255,255,.16);display:grid;place-items:end center;transition:opacity .4s,box-shadow .2s}
.gin-slot span{position:absolute;top:-24px;white-space:nowrap;padding:1px 8px;border-radius:99px;background:rgba(0,0,0,.3);font-size:11px;font-weight:700;color:#f3e6c4}
.gin-slot-hot{box-shadow:0 0 0 3px rgba(233,196,106,.7),0 0 22px rgba(233,196,106,.45)}
.gin-limit{position:absolute;transform:translate(-50%,0);white-space:nowrap;padding:3px 10px;border-radius:99px;background:rgba(0,0,0,.32);font-size:11px;font-weight:700;letter-spacing:.04em;color:#f3e6c4;pointer-events:none}
/* ------------------------------------------------ cards */
.gin-card{position:absolute;left:0;top:0;transform-origin:50% 50%;transition:transform .46s cubic-bezier(.22,.8,.26,1);cursor:pointer;touch-action:none;contain:layout}
.gin-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .42s cubic-bezier(.3,.7,.3,1);transform:rotateY(180deg)}
.gin-flip.up{transform:rotateY(0)}
.gin-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:7.5%/5.4%;box-shadow:0 1px 1px rgba(0,0,0,.25),0 4px 10px rgba(0,0,0,.28)}
.gin-back{transform:rotateY(180deg)}
.gin-card.is-sel .gin-face{box-shadow:0 0 0 2.5px #f3d98b,0 10px 22px rgba(0,0,0,.45)}
.gin-card.is-new .gin-face{box-shadow:0 0 0 2.5px #8fe3d6,0 0 18px rgba(143,227,214,.75)}
.gin-card.is-hint .gin-face{animation:gin-hint 1s ease-in-out infinite}
@keyframes gin-hint{50%{box-shadow:0 0 0 3px #7fd1ff,0 0 24px rgba(127,209,255,.9)}}
.gin-card.is-dim .gin-face{filter:brightness(.55) saturate(.6)}
.gin-card.is-deep .gin-face{box-shadow:none}
.gin-card.is-dead .gin-front{box-shadow:0 0 0 2px rgba(214,69,69,.85),0 4px 10px rgba(0,0,0,.3)}
.gin-bar{position:absolute;left:10%;right:10%;top:-7px;height:4px;border-radius:3px;box-shadow:0 0 6px rgba(0,0,0,.45);transition:opacity .3s}
@media (hover:hover){.gin-card:hover .gin-flip.up{transform:translateY(-6px)}}
/* ------------------------------------------------ action bar */
.gin-bar-row{position:absolute;left:0;right:0;z-index:300;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 calc(max(env(safe-area-inset-right),6px) + 18px) 0 calc(max(env(safe-area-inset-left),6px) + 18px);pointer-events:none}
.gin-bar-port{flex-wrap:wrap;row-gap:6px;padding-left:12px;padding-right:12px}
.gin-bar-port .gin-status{order:-1;flex-basis:100%}
.gin-status-float{position:absolute;left:50%;transform:translateX(-50%);max-width:60%;z-index:290;pointer-events:none}
.gin-bar-row>*{pointer-events:auto}
.gin-tools{display:flex;align-items:center;gap:6px}
.gin-icon{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:44px;height:44px;padding:0 6px;border-radius:12px;background:rgba(12,14,12,.7);border:1px solid rgba(233,196,106,.3);color:#f3e6c4}
.gin-icon small{font-size:9px;font-weight:700;letter-spacing:.04em;margin-top:1px}
.gin-icon:disabled{opacity:.4}
.gin-icon:active,.gin-btn:active{transform:translateY(1px) scale(.98)}
.gin-dw{display:flex;flex-direction:column;align-items:center;min-width:64px;padding:3px 10px;border-radius:12px;background:rgba(12,14,12,.7);border:1px solid rgba(255,255,255,.14);line-height:1}
.gin-dw small{font-size:9px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.gin-dw b{font-family:'Times New Roman','Noto Serif',serif;font-size:21px}
.gin-dw em{font-style:normal;font-size:10px;opacity:.75}
.gin-dw-ok{border-color:#e9c46a;box-shadow:0 0 12px rgba(233,196,106,.35)}
.gin-dw-gin{border-color:#8fe3d6;box-shadow:0 0 14px rgba(143,227,214,.5)}
.gin-status{min-width:0;text-align:center;font-size:13px;font-weight:600;color:#f3e6c4;text-shadow:0 1px 3px rgba(0,0,0,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gin-acts{display:flex;gap:6px;justify-content:flex-end}
.gin-btn{min-height:44px;padding:0 18px;border-radius:12px;font-weight:700;font-size:15px;color:#f4ecd8;background:linear-gradient(180deg,#3a3a36,#24241f);border:1px solid rgba(255,255,255,.18);box-shadow:0 3px 0 rgba(0,0,0,.45);white-space:nowrap;transition:transform .1s}
.gin-btn-gold{color:#2a1f08;background:linear-gradient(180deg,#f7dd8f,#d4a843);border-color:#fff0b8;box-shadow:0 3px 0 #8a6720,0 8px 18px rgba(212,168,67,.35)}
.gin-btn-on{background:linear-gradient(180deg,#e7e2d3,#b9b29c)}
.gin-btn-gin{color:#06231f;background:linear-gradient(180deg,#a8f0e4,#4fc3b0);border-color:#d8fff7;box-shadow:0 3px 0 #2a7d70,0 0 22px rgba(79,195,176,.6);animation:gin-pulse 1.2s ease-in-out infinite}
@keyframes gin-pulse{50%{box-shadow:0 3px 0 #2a7d70,0 0 34px rgba(79,195,176,.95)}}
.gin-toast{position:absolute;left:50%;top:84px;z-index:500;max-width:88%;padding:8px 16px;border-radius:12px;background:rgba(14,16,14,.92);border:1px solid rgba(233,196,106,.45);font-size:13.5px;font-weight:600;text-align:center;pointer-events:none}
/* ------------------------------------------------ showdown */
.gin-showtag{position:absolute;z-index:600;transform:translate(-50%,-50%);white-space:nowrap;padding:3px 12px;border-radius:99px;background:rgba(10,12,10,.78);border:1px solid rgba(233,196,106,.35);font-size:12px;font-weight:700;color:#f3e6c4;pointer-events:none}
.gin-result{position:absolute;left:50%;top:50%;z-index:700;width:min(360px,88vw);padding:16px 18px 18px;border-radius:20px;text-align:center;
  background:linear-gradient(180deg,rgba(28,26,20,.97),rgba(14,13,10,.97));border:1px solid rgba(233,196,106,.55);box-shadow:0 24px 60px rgba(0,0,0,.65)}
.gin-result-h{font-family:'Times New Roman','Noto Serif',serif;font-size:32px;font-weight:700;color:#f3d98b;line-height:1.05}
.gin-shine{background:linear-gradient(90deg,#f3d98b,#fff6d6,#a8f0e4,#f3d98b);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:gin-sh 2.4s linear infinite}
@keyframes gin-sh{to{background-position:300% 0}}
.gin-result-p{margin:2px 0 10px;font-size:17px;font-weight:700}
.gin-result ul{margin:0 0 12px;display:grid;gap:3px;font-size:13px}
.gin-result li{display:flex;justify-content:space-between;gap:12px;padding:3px 8px;border-radius:8px;background:rgba(255,255,255,.05)}
.gin-result li b{color:#f3d98b}
/* ------------------------------------------------ sheets */
.gin-scrim{position:absolute;inset:0;z-index:800;display:grid;place-items:center;padding:14px;background:rgba(5,6,5,.6)}
.gin-sheet{width:min(560px,100%);max-height:calc(100% - 10px);display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;border-radius:20px;background:linear-gradient(180deg,#1f1d18,#14130f);border:1px solid rgba(233,196,106,.45);box-shadow:0 30px 70px rgba(0,0,0,.7)}
.gin-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.gin-sheet-head small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.6}
.gin-sheet-head b{font-family:'Times New Roman','Noto Serif',serif;font-size:22px;color:#f3d98b}
.gin-x{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.08)}
.gin-sheet-body{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.gin-tbl{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
.gin-tbl th{position:sticky;top:0;background:#1f1d18;font-size:10px;letter-spacing:.06em;text-transform:uppercase;opacity:.75;padding:4px 6px;text-align:left}
.gin-tbl td{padding:4px 6px;border-top:1px solid rgba(255,255,255,.06)}
.gin-tbl td:nth-last-child(-n+2),.gin-tbl th:nth-last-child(-n+2){text-align:right}
.gin-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}
.gin-col{padding:8px 10px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.gin-col-h{font-weight:700;font-size:13px;margin-bottom:4px;display:flex;justify-content:space-between}
.gin-col-h em{font-style:normal;font-size:11px;opacity:.7}
.gin-col-row{display:grid;grid-template-columns:1fr 46px 46px;font-size:12px;padding:2px 0}
.gin-col-row b{text-align:right;font-variant-numeric:tabular-nums}
.gin-col-tot{border-top:1px solid rgba(233,196,106,.35);margin-top:3px;padding-top:4px;font-weight:700;color:#f3d98b}
/* ------------------------------------------------ lobby */
.gin-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.gin-scroll::-webkit-scrollbar{display:none}
.gin-wrap{max-width:980px;margin:0 auto;padding:calc(max(env(safe-area-inset-top),12px) + 62px) 16px 40px}
.gin-hero{position:relative;overflow:hidden;border-radius:26px;padding:22px 22px 20px;border:1px solid rgba(233,196,106,.4);
  background:radial-gradient(90% 120% at 85% 0%,rgba(233,196,106,.18),transparent 60%),radial-gradient(ellipse 80% 90% at 30% 70%,var(--f1),var(--f2));box-shadow:inset 0 0 60px rgba(0,0,0,.45),0 20px 40px rgba(0,0,0,.45)}
.gin-logo{font-family:'Times New Roman','Noto Serif',serif;font-weight:700;line-height:.95;color:#f6e6b4;text-shadow:0 2px 0 rgba(0,0,0,.35),0 10px 30px rgba(0,0,0,.35)}
.gin-logo small{display:block;font-size:.34em;letter-spacing:.42em;text-transform:uppercase;color:#e9c46a;margin-bottom:.3em}
.gin-kicker{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#e9c46a}
.gin-panel{border-radius:18px;background:rgba(20,19,15,.82);border:1px solid rgba(233,196,106,.22);box-shadow:0 10px 24px rgba(0,0,0,.35)}
.gin-tile{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:18px;text-align:left;background:linear-gradient(180deg,rgba(36,34,27,.92),rgba(20,19,15,.92));border:1px solid rgba(233,196,106,.25);transition:transform .12s,border-color .2s}
.gin-tile:hover{border-color:rgba(233,196,106,.6)}
.gin-tile:active{transform:scale(.985)}
.gin-h2{font-family:'Times New Roman','Noto Serif',serif;font-size:22px;font-weight:700;color:#f3d98b}
.gin-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1)}
.gin-seg{display:flex;flex-wrap:wrap;gap:6px}
.gin-seg button{min-height:40px;padding:0 14px;border-radius:11px;font-weight:700;font-size:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#f3e6c4}
.gin-seg button[aria-pressed="true"]{background:linear-gradient(180deg,#f7dd8f,#d4a843);color:#2a1f08;border-color:#fff0b8}
.gin-mini{display:inline-block;flex:none;border-radius:4px;overflow:hidden;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.gin-prog{height:6px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.gin-prog>b{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#d4a843,#f7dd8f)}
.gin-banner{position:absolute;left:50%;top:38%;z-index:900;padding:12px 22px;border-radius:16px;background:rgba(14,13,10,.94);border:1px solid rgba(233,196,106,.6);font-family:'Times New Roman','Noto Serif',serif;font-size:22px;font-weight:700;color:#f3d98b;white-space:nowrap;box-shadow:0 20px 50px rgba(0,0,0,.6)}
@media (max-width:560px){
  .gin-btn{padding:0 14px;font-size:14px}
  .gin-opp{max-width:58%}
  .gin-score b{font-size:19px}
}
@media (prefers-reduced-motion:reduce){.gin-card,.gin-flip{transition-duration:.15s!important}.gin-shine,.gin-btn-gin,.gin-dots i{animation:none}}
`;
