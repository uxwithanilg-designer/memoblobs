// Chop Hop's look: a bright pastel sky (the world's colours), soft clouds, chunky white cards with a candy-pink accent,
// big bouncy type; in a stage the HUD floats over the 3D view (coins, a progress bar from start to finish, the level).
export const CHP_CSS = `
.chp-root{position:absolute;inset:0;overflow:hidden;color:#24203a;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:linear-gradient(180deg,var(--s1),var(--s2));transition:background 1s ease}
.chp-root *{box-sizing:border-box}
.chp-clouds{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.chp-clouds i{position:absolute;height:46px;border-radius:99px;background:#fff;opacity:.85;filter:drop-shadow(0 6px 10px rgba(80,120,180,.18));animation:chp-drift linear infinite}
.chp-clouds i::before,.chp-clouds i::after{content:"";position:absolute;border-radius:50%;background:#fff}
.chp-clouds i::before{width:54%;height:150%;left:14%;bottom:20%}.chp-clouds i::after{width:40%;height:120%;right:12%;bottom:25%}
@keyframes chp-drift{from{transform:translateX(-30vw)}to{transform:translateX(130vw)}}
.chp-hills{position:absolute;inset:auto -10% -40px -10%;height:34%;pointer-events:none;background:radial-gradient(ellipse 40% 60% at 20% 100%,var(--g1) 98%,transparent 100%),radial-gradient(ellipse 45% 70% at 70% 100%,var(--g2) 98%,transparent 100%),radial-gradient(ellipse 30% 50% at 100% 100%,var(--g1) 98%,transparent 100%)}
.chp-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.chp-scroll::-webkit-scrollbar{display:none}
.chp-display{font-family:var(--font-titan),var(--font-lilita),sans-serif;letter-spacing:.01em}
.chp-stage{position:absolute;inset:0}
.chp-round{position:relative;border-radius:999px;color:#fff;background:linear-gradient(180deg,#ff8ac4,#ff4a9a);border:3px solid #fff;box-shadow:0 4px 0 #c42a72,0 8px 16px -6px rgba(196,42,114,.6)}
.chp-round:active{transform:translateY(2px);box-shadow:0 2px 0 #c42a72}
.chp-btn{border-radius:999px;font-weight:800;transition:transform .12s ease}
.chp-btn:active{transform:translateY(2px) scale(.98)}
.chp-cta{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.2);background:linear-gradient(180deg,#ff9ac8,#ff4a9a 55%,#f0307e);border:3px solid #fff;box-shadow:0 5px 0 #b8226a,0 12px 24px -8px rgba(240,48,126,.7)}
.chp-cta2{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.2);background:linear-gradient(180deg,#8ae0ff,#3ab0f0);border:3px solid #fff;box-shadow:0 5px 0 #1a7ab8,0 12px 24px -8px rgba(26,122,184,.6)}
.chp-soft{color:inherit;background:rgba(36,32,58,.07)}
.chp-card{border-radius:26px;background:#fff;border:3px solid #fff;box-shadow:0 8px 0 rgba(36,32,90,.08),0 24px 44px -18px rgba(36,32,90,.45);color:#24203a}
.chp-head{background:linear-gradient(140deg,#ff9ac8,#ff4a9a 60%,#b05aff);color:#fff;border-bottom:3px solid #fff}
.chp-bar{position:relative;height:12px;border-radius:99px;background:rgba(36,32,58,.12);border:2px solid #fff;overflow:hidden}
.chp-bar>b{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#ffd23a,#ff4a9a);transition:width .3s ease}
.chp-shine{position:relative;overflow:hidden}
.chp-shine::after{content:"";position:absolute;inset:-40%;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.45) 50%,transparent 60%);animation:chp-sweep 3.6s ease-in-out infinite;pointer-events:none}
@keyframes chp-sweep{0%{transform:translateX(-60%)}60%,100%{transform:translateX(60%)}}
.chp-chip{display:inline-flex;white-space:nowrap;align-items:center;gap:5px;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,.92);color:#24203a;font-weight:900;font-variant-numeric:tabular-nums;box-shadow:0 3px 0 rgba(36,32,90,.12)}
.chp-coins{font-family:var(--font-titan),sans-serif;font-size:30px;line-height:1;color:#fff;-webkit-text-stroke:2px #24203a;paint-order:stroke;text-shadow:0 3px 0 #24203a}
.chp-prog{position:relative;height:14px;border-radius:99px;background:rgba(255,255,255,.75);border:2.5px solid #fff;box-shadow:0 3px 0 rgba(36,32,90,.15)}
.chp-prog>b{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#5ad0ff,#ff4a9a)}
.chp-prog>i{position:absolute;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:#fff;border:3px solid #ff4a9a;display:grid;place-items:center;font-size:13px;font-style:normal}
.chp-pop{position:absolute;pointer-events:none;font-family:var(--font-titan),sans-serif;color:#ffe45a;-webkit-text-stroke:2px #24203a;paint-order:stroke;text-shadow:0 3px 0 #24203a;white-space:nowrap;transform:translate(-50%,-50%)}
.chp-flash{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle,rgba(255,74,168,.0),rgba(255,74,168,.55))}
.chp-mult{font-family:var(--font-titan),sans-serif;color:#fff;-webkit-text-stroke:3px #24203a;paint-order:stroke;text-shadow:0 5px 0 #24203a,0 0 30px rgba(255,210,58,.8)}
.chp-tap{position:absolute;left:50%;bottom:16%;transform:translateX(-50%);pointer-events:none;font-family:var(--font-titan),sans-serif;font-size:22px;color:#fff;-webkit-text-stroke:2px #24203a;paint-order:stroke;text-shadow:0 3px 0 #24203a;animation:chp-pulse 1.1s ease-in-out infinite}
@keyframes chp-pulse{50%{transform:translateX(-50%) scale(1.08)}}
.chp-knife{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 6px;border-radius:18px;background:#fff;border:3px solid transparent;box-shadow:0 4px 0 rgba(36,32,90,.08)}
.chp-knife.on{border-color:#ff4a9a;box-shadow:0 0 0 3px #ffd0e6}
.chp-knife.locked svg{filter:grayscale(1) brightness(.6);opacity:.6}

/* the title: CHOP in blocky candy type with a deep 3D edge, HOP in round bouncing letters, a knife flipping over them */
.chp-title{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;height:clamp(170px,min(50vw,30vh),270px);cursor:pointer;filter:drop-shadow(0 12px 18px rgba(40,30,90,.25))}
.chp-chop{display:flex;font-family:var(--font-bungee),var(--font-lilita),sans-serif;font-size:clamp(62px,17vw,108px);line-height:.95;letter-spacing:.02em}
.chp-chop span{position:relative;display:inline-block;color:transparent;animation:chp-slam .5s cubic-bezier(.25,1.6,.45,1) both}
.chp-chop span::before{content:attr(data-t);position:absolute;inset:0;color:#24203a;-webkit-text-stroke:.16em #24203a;transform:translate(.03em,.1em)}
.chp-chop span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.07em #fff;background:linear-gradient(180deg,#ffd0e8 0%,#ff7ab8 45%,#ff3a8a 55%,#e01a6a 100%);-webkit-background-clip:text;background-clip:text}
@keyframes chp-slam{0%{transform:translateY(-80%) scale(1.4);opacity:0}100%{transform:none;opacity:1}}
.chp-hop{display:flex;gap:.04em;font-family:var(--font-titan),var(--font-lilita),sans-serif;font-size:clamp(54px,15vw,92px);line-height:1;margin-top:-.06em}
.chp-hop span{position:relative;display:inline-block;color:transparent;animation:chp-in .5s cubic-bezier(.3,1.6,.5,1) both,chp-bounce 1.8s cubic-bezier(.3,0,.4,1) infinite}
.chp-hop span::before{content:attr(data-t);position:absolute;inset:0;color:#24203a;-webkit-text-stroke:.17em #24203a;transform:translateY(.08em)}
.chp-hop span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.06em #fff;background:radial-gradient(ellipse 55% 25% at 40% 28%,rgba(255,255,255,.95),rgba(255,255,255,0) 70%),linear-gradient(180deg,var(--a),var(--b));-webkit-background-clip:text;background-clip:text}
@keyframes chp-in{0%{transform:scale(0) rotate(-20deg)}100%{transform:none}}
@keyframes chp-bounce{0%,55%,100%{transform:translateY(0) scale(1,1)}12%{transform:translateY(0) scale(1.12,.86)}30%{transform:translateY(-.22em) scale(.94,1.08)}48%{transform:translateY(0) scale(1.08,.9)}}
.chp-fly{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}
.chp-fly svg{position:absolute;width:clamp(44px,11vw,70px);height:auto;left:0;top:0;offset-path:path("M 10 120 C 60 -40, 160 -40, 210 60");animation:chp-flip 2.4s cubic-bezier(.45,.05,.55,.95) infinite;offset-rotate:0deg}
@keyframes chp-flip{0%{offset-distance:0%;transform:rotate(0deg);opacity:0}8%{opacity:1}70%{offset-distance:100%;transform:rotate(360deg);opacity:1}80%,100%{offset-distance:100%;transform:rotate(360deg);opacity:0}}
`;
