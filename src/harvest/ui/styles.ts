// Blade Harvest's look: a painted sunset orchard market behind the produce, warm glowing panels and buttons,
// white pill labels and white sheets — calm and tidy, big juicy score type, floating combo pops, and the world tinting the backdrop.
export const HRV_CSS = `
.hrv-root{position:absolute;inset:0;overflow:hidden;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:linear-gradient(180deg,#3a2050,#c86a6a 55%,#ffcf8a);transition:background 1s ease}
.hrv-dark{color:#fff}
.hrv-bubbles{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.hrv-bubbles i{position:absolute;bottom:-60px;border-radius:50%;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.9),rgba(255,255,255,.15) 60%,rgba(255,255,255,.05));border:1px solid rgba(255,255,255,.5);animation:hrv-rise linear infinite}
@keyframes hrv-rise{to{transform:translateY(-120vh) translateX(30px)}}
.hrv-root *{box-sizing:border-box}
/* unused */.hrv-grain{position:absolute;inset:0;pointer-events:none;opacity:.25;background:repeating-linear-gradient(88deg,rgba(90,40,10,.18) 0 1px,transparent 1px 9px),repeating-linear-gradient(92deg,rgba(255,220,170,.15) 0 1px,transparent 1px 13px)}
.hrv-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.hrv-scroll::-webkit-scrollbar{display:none}
.hrv-display{font-family:var(--font-lilita),var(--font-fredoka),sans-serif;letter-spacing:.01em}
.hrv-stage{position:absolute;inset:0}
.hrv-amber{position:relative;border-radius:999px;color:#fff;background:radial-gradient(circle at 35% 30%,#8ad8ff,#2a9ae0 60%,#1a6ab0);border:3px solid #fff;box-shadow:0 4px 0 #1a5a9a,0 8px 16px -6px rgba(26,90,154,.6)}
.hrv-amber:active{transform:translateY(2px);box-shadow:0 2px 0 #1a5a9a}
.hrv-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 16px;border-radius:14px;background:#fff;box-shadow:0 4px 12px -4px rgba(60,30,10,.45);color:#2a6ae0;font-weight:800}
.hrv-chip{display:inline-flex;white-space:nowrap;align-items:center;gap:4px;padding:3px 12px;border-radius:999px;background:rgba(30,24,60,.55);color:#fff;font-weight:800;font-variant-numeric:tabular-nums}
.hrv-low{color:#ff7a6a;animation:hrv-blink 1s ease-in-out infinite}
@keyframes hrv-blink{50%{opacity:.55}}
.hrv-btn{border-radius:999px;font-weight:800;transition:transform .12s ease}
.hrv-btn:active{transform:translateY(2px) scale(.98)}
.hrv-cta{color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.25);background:linear-gradient(180deg,color-mix(in srgb,var(--paint) 70%,#fff),var(--paint));border:3px solid #fff;box-shadow:0 4px 0 color-mix(in srgb,var(--paint) 60%,#000),0 10px 22px -8px var(--paint)}
.hrv-soft{color:inherit;background:rgba(60,30,10,.08)}
.hrv-sheet{border-radius:26px;background:#ffffff;border:3px solid color-mix(in srgb,var(--paint) 50%,#fff);box-shadow:0 30px 60px -20px rgba(30,20,60,.45);color:#2a2440}
.hrv-head{background:linear-gradient(140deg,color-mix(in srgb,var(--paint) 60%,#fff),var(--paint));color:#fff;border-bottom:3px solid #fff}
.hrv-tool{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;font-weight:800;color:inherit}
.hrv-tool-ico{position:relative;display:grid;place-items:center;width:52px;height:48px}
.hrv-tool-on .hrv-tool-ico{box-shadow:0 0 0 3px #fff,0 0 18px 4px rgba(255,215,90,.9)}
.hrv-badge{position:absolute;top:-8px;right:-8px;min-width:20px;height:20px;padding:0 5px;border-radius:99px;background:#e0402a;color:#fff;font-size:11px;font-weight:900;display:grid;place-items:center;border:2px solid #fff;text-shadow:none}
.hrv-bar{position:relative;height:10px;border-radius:99px;background:rgba(40,20,6,.35);border:2px solid #fff}
.hrv-bar>b{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#8ae05a,#3ab04a);transition:width .4s ease}
.hrv-shine{position:relative;overflow:hidden}
.hrv-shine::after{content:"";position:absolute;inset:-40%;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.35) 50%,transparent 60%);animation:hrv-sweep 3.6s ease-in-out infinite;pointer-events:none}
@keyframes hrv-sweep{0%{transform:translateX(-60%)}60%,100%{transform:translateX(60%)}}
.hrv-title{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.1em;height:clamp(150px,min(46vw,27vh),250px);cursor:pointer;filter:drop-shadow(0 10px 18px rgba(40,10,40,.35))}
.hrv-blade{position:relative;font-family:var(--font-blade),var(--font-lilita),sans-serif;font-size:clamp(64px,18vw,112px);line-height:.9;letter-spacing:.05em;margin:0 .12em;animation:hrv-in .5s cubic-bezier(.2,1.5,.4,1) both}
.hrv-bl{display:block;position:relative;color:transparent;transition:transform .2s}
.hrv-bl::after{content:attr(data-t);position:absolute;inset:0;color:transparent;background:linear-gradient(176deg,#ffffff 0%,#eef4fb 36%,#9fb2c8 49%,#5f7088 52%,#c9d6e4 66%,#ffffff 100%);-webkit-background-clip:text;background-clip:text}
.hrv-bl::before{content:attr(data-t);position:absolute;inset:0;color:#1c1430;-webkit-text-stroke:.14em #1c1430;text-shadow:0 .09em 0 #1c1430,0 .16em .2em rgba(20,10,40,.4)}
.hrv-bl-b{position:absolute;inset:0}
.hrv-bl-a{clip-path:polygon(0 0,100% 0,100% 40%,0 64%);animation:hrv-cut-a .45s .9s cubic-bezier(.2,1.4,.4,1) both}
.hrv-bl-b{clip-path:polygon(0 64%,100% 40%,100% 100%,0 100%);animation:hrv-cut-b .45s .9s cubic-bezier(.2,1.4,.4,1) both}
@keyframes hrv-cut-a{to{transform:translate(-.035em,-.045em) rotate(-1.2deg)}}
@keyframes hrv-cut-b{to{transform:translate(.035em,.04em) rotate(.6deg)}}
.hrv-slash{position:absolute;left:-6%;right:-6%;top:51%;height:.07em;border-radius:99px;background:linear-gradient(90deg,transparent,#fff 18%,#fffbe0 60%,rgba(255,255,255,0));box-shadow:0 0 .12em #fff,0 0 .35em #ffd27a,0 0 .7em #ff7a3a;transform-origin:left center;transform:rotate(-6.5deg) scaleX(0);animation:hrv-slash 1.4s .75s ease-out both}
@keyframes hrv-slash{0%{transform:rotate(-6.5deg) scaleX(0);opacity:1}18%{transform:rotate(-6.5deg) scaleX(1);opacity:1}100%{transform:rotate(-6.5deg) scaleX(1);opacity:0}}
.hrv-spray{position:absolute;right:4%;top:40%;width:.11em;height:.11em;border-radius:50%;background:var(--c);box-shadow:0 0 0 .02em #1c1430;opacity:0;animation:hrv-spray .9s ease-out both}
@keyframes hrv-spray{0%{opacity:1;transform:translate(0,0) scale(1.3)}100%{opacity:0;transform:translate(var(--dx),calc(var(--dy) + .5em)) scale(.4)}}
.hrv-juice{display:flex;justify-content:center;font-family:var(--font-juice),var(--font-lilita),sans-serif;font-size:clamp(40px,11.5vw,72px);line-height:1;letter-spacing:.02em;margin-top:-.08em}
.hrv-juice span{position:relative;display:inline-block;color:transparent;margin:0 .02em;animation:hrv-drop .55s cubic-bezier(.3,1.6,.5,1) both,hrv-wob 3.2s ease-in-out infinite}
.hrv-juice span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;background:radial-gradient(ellipse 60% 26% at 42% 24%,rgba(255,255,255,.95),rgba(255,255,255,0) 70%),linear-gradient(180deg,var(--a) 8%,var(--b) 62%);-webkit-background-clip:text;background-clip:text}
.hrv-juice span::before{content:attr(data-t);position:absolute;inset:0;color:#1c1430;-webkit-text-stroke:.16em #1c1430;text-shadow:0 .1em 0 #1c1430}
@keyframes hrv-in{0%{transform:scale(.6) rotate(-6deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes hrv-drop{0%{transform:translateY(-120%) rotate(-12deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes hrv-wob{50%{transform:rotate(-3deg) translateY(-4%)}}
.hrv-screw{display:inline-block;width:.62em;height:.62em;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3c0,#e8c25a 45%,#8a6a1a);box-shadow:0 .05em 0 #3a1a06;position:relative;vertical-align:middle;animation:hrv-spin 4s linear infinite}
.hrv-screw::before,.hrv-screw::after{content:"";position:absolute;left:18%;right:18%;top:44%;height:12%;background:#5a4210;border-radius:2px}
.hrv-screw::after{transform:rotate(90deg)}
@keyframes hrv-spin{to{transform:rotate(360deg)}}

.hrv-card{position:relative;border-radius:20px;background:#fff;border:3px solid #fff;box-shadow:0 8px 0 rgba(20,30,70,.18),0 14px 30px -10px rgba(10,20,60,.5);padding:6px}
.hrv-card canvas{display:block}
.hrv-card-tag{position:absolute;top:-10px;left:50%;transform:translateX(-50%);padding:1px 10px;border-radius:99px;background:var(--paint);color:#fff;font-size:10px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;border:2px solid #fff;white-space:nowrap}
.hrv-pop{animation:hrv-pop .5s cubic-bezier(.3,1.8,.5,1)}
@keyframes hrv-pop{0%{transform:scale(.8)}100%{transform:scale(1)}}
.hrv-bg{position:absolute;inset:0;pointer-events:none;background-size:cover;background-position:center;background-image:var(--bg-wide)}
@media (max-aspect-ratio:1/1){.hrv-bg{background-image:var(--bg-tall)}}
.hrv-tint{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,var(--s3),var(--s2) 55%,var(--s1));opacity:.32;mix-blend-mode:soft-light;transition:background 1s}
.hrv-score{font-family:var(--font-lilita),sans-serif;font-size:38px;line-height:1;color:#fff;-webkit-text-stroke:2px #5a1a2a;paint-order:stroke;text-shadow:0 3px 0 #5a1a2a,0 0 18px rgba(255,180,90,.6)}
.hrv-goal{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:rgba(30,10,30,.55);border:2px solid rgba(255,220,160,.6);color:#fff;font-weight:900;backdrop-filter:blur(4px)}
.hrv-goalbar{position:relative;width:150px;height:8px;border-radius:99px;background:rgba(255,255,255,.2);overflow:hidden}
.hrv-goalbar>b{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#ffd23a,#ff6a3a);transition:width .25s}
.hrv-pop{position:absolute;pointer-events:none;font-family:var(--font-lilita),sans-serif;color:#fff;-webkit-text-stroke:2px #8a1a3a;paint-order:stroke;text-shadow:0 3px 0 #8a1a3a;white-space:nowrap;transform:translate(-50%,-50%)}
.hrv-flash{position:absolute;inset:0;pointer-events:none;background:#fff}
.hrv-frost{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 30px rgba(120,200,255,.6);border:6px solid rgba(190,235,255,.5)}
.hrv-orb{position:relative;display:grid;place-items:center;width:62px;height:62px;border-radius:50%;color:#fff;box-shadow:0 4px 0 rgba(0,0,0,.3),inset 0 2px 0 rgba(255,255,255,.45)}
.hrv-orb.on{box-shadow:0 0 0 4px #fff,0 0 20px 8px rgba(140,210,255,.9)}
.hrv-start{border-radius:24px;background:rgba(30,12,36,.78);border:2px solid rgba(255,210,150,.6);box-shadow:0 20px 50px -10px rgba(0,0,0,.6);color:#fff;backdrop-filter:blur(6px)}
@media (prefers-reduced-motion:reduce){.hrv-shine::after,.hrv-word span,.hrv-screw{animation:none}}
`;
