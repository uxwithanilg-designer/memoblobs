// Twinkle Tap's look: deep space glass — translucent violet panels with soft glowing edges, candy-bright buttons, big
// rounded numbers; the shop is a bottom bar like a phone app, the powers are glowing orbs with a cooldown ring.
export const TWK_CSS = `
.twk-root{position:absolute;inset:0;overflow:hidden;color:#fff;font-family:var(--font-fredoka),system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none;
  background:radial-gradient(ellipse at 50% 30%,var(--s2),var(--s1) 70%)}
.twk-root *{box-sizing:border-box}
.twk-stage{position:absolute;inset:0}
.twk-scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;z-index:2}
.twk-scroll::-webkit-scrollbar{display:none}
.twk-sky{position:absolute;inset:0;pointer-events:none;background:radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1.5px 1.5px at 70% 20%,#fff,transparent),radial-gradient(1px 1px at 40% 70%,#fff,transparent),radial-gradient(2px 2px at 85% 60%,#fff,transparent),radial-gradient(1px 1px at 10% 85%,#fff,transparent),radial-gradient(1.5px 1.5px at 55% 45%,#fff,transparent);background-size:340px 340px;opacity:.8;animation:twk-tw 4s ease-in-out infinite alternate}
@keyframes twk-tw{to{opacity:.35}}
.twk-display{font-family:var(--font-grand),var(--font-lilita),sans-serif;font-weight:900;letter-spacing:.01em}
.twk-glass{background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.06));border:1.5px solid rgba(255,255,255,.28);box-shadow:0 10px 30px -12px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.25);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.twk-card{border-radius:24px}
.twk-btn{border-radius:999px;font-weight:900;transition:transform .12s ease,filter .2s}
.twk-btn:active{transform:translateY(2px) scale(.97)}
.twk-btn:disabled{filter:grayscale(.8) brightness(.7)}
.twk-cta{color:#2a1050;background:linear-gradient(180deg,#fff6a0,#ffd23a 55%,#ffae1a);border:2.5px solid #fff;box-shadow:0 5px 0 #c87a0a,0 14px 30px -10px rgba(255,190,40,.8)}
.twk-cta2{color:#fff;background:linear-gradient(180deg,#a88aff,#7a4aff 55%,#5a2ae0);border:2.5px solid rgba(255,255,255,.8);box-shadow:0 5px 0 #3a1a9a,0 14px 30px -10px rgba(122,74,255,.8)}
.twk-soft{color:#fff;background:rgba(255,255,255,.12)}
.twk-round{display:grid;place-items:center;border-radius:999px;color:#fff;background:rgba(20,10,50,.55);border:2px solid rgba(255,255,255,.35)}
.twk-count{font-family:var(--font-grand),sans-serif;font-weight:900;font-size:clamp(30px,8vw,44px);line-height:1;color:#fff8c0;text-shadow:0 0 18px rgba(255,220,90,.7),0 3px 0 #6a3aaa}
.twk-goal{border-radius:16px;padding:6px 12px}
.twk-bar{position:relative;height:9px;border-radius:99px;background:rgba(0,0,0,.35);overflow:hidden}
.twk-bar>b{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#ffe45a,#ff7ab8,#b07aff);transition:width .25s ease}
.twk-bar.boss>b{background:linear-gradient(90deg,#ff3a6a,#ff8a3a)}
.twk-shop{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.twk-up{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 4px 6px;border-radius:18px;text-align:center;transition:transform .12s ease}
.twk-up:active{transform:scale(.96)}
.twk-up.can{background:linear-gradient(180deg,rgba(255,228,90,.32),rgba(255,180,40,.18));border-color:rgba(255,228,90,.7);box-shadow:0 0 18px -4px rgba(255,210,60,.7)}
.twk-up .ico{font-size:22px;line-height:1;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))}
.twk-up .lv{position:absolute;top:4px;right:6px;font-size:10px;font-weight:900;opacity:.8}
.twk-orb{position:relative;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;font-size:22px;border:2.5px solid rgba(255,255,255,.8);box-shadow:0 0 20px -2px var(--c);background:radial-gradient(circle at 35% 30%,#fff,var(--c) 60%)}
.twk-orb.cd{filter:grayscale(.7) brightness(.6);box-shadow:none}
.twk-orb.lock{opacity:.35;filter:grayscale(1)}
.twk-orb i{position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(rgba(255,255,255,.9) var(--p),transparent 0);-webkit-mask:radial-gradient(circle,transparent 58%,#000 60%);mask:radial-gradient(circle,transparent 58%,#000 60%)}
.twk-orb.on{animation:twk-glow .6s ease-in-out infinite alternate}
@keyframes twk-glow{to{box-shadow:0 0 34px 6px var(--c)}}
.twk-pop{position:absolute;pointer-events:none;font-family:var(--font-grand),sans-serif;font-weight:900;color:#fff8c0;text-shadow:0 0 10px rgba(255,210,60,.9),0 2px 0 #5a2a9a;white-space:nowrap;transform:translate(-50%,-50%)}
.twk-banner{font-family:var(--font-grand),sans-serif;font-weight:900;color:#fff;text-shadow:0 0 24px rgba(255,220,90,.9),0 4px 0 #5a2a9a}
.twk-flash{position:absolute;inset:0;pointer-events:none;background:#fff}
.twk-over{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 20px rgba(255,74,154,.55)}
.twk-mode{display:inline-flex;border-radius:99px;background:rgba(0,0,0,.3);padding:2px}
.twk-mode button{padding:2px 9px;border-radius:99px;font-size:11px;font-weight:900;opacity:.7}
.twk-mode button.on{background:#ffe45a;color:#2a1050;opacity:1}

/* the title: TWINKLE in glittering gold rounded type, TAP in bold candy letters that pulse like a tap */
.twk-title{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;height:clamp(170px,min(48vw,30vh),270px);cursor:pointer}
.twk-tw{display:flex;font-family:var(--font-grand),sans-serif;font-weight:900;font-size:clamp(56px,15vw,100px);line-height:.95;letter-spacing:.01em}
.twk-tw span,.twk-tap span{position:relative;display:inline-block;color:transparent}
.twk-tw span{animation:twk-in .55s cubic-bezier(.3,1.6,.5,1) both,twk-float 3s ease-in-out infinite}
.twk-tw span::before,.twk-tap span::before{content:attr(data-t);position:absolute;inset:0;color:#2a0e5a;-webkit-text-stroke:.15em #2a0e5a;transform:translateY(.07em)}
.twk-tw span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.05em #fff;background:radial-gradient(ellipse 60% 22% at 38% 26%,rgba(255,255,255,.95),rgba(255,255,255,0) 70%),linear-gradient(180deg,#fffbd0 0%,#ffe45a 40%,#ffb01a 75%,#ff8a1a 100%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 10px rgba(255,220,90,.55))}
.twk-tap{display:flex;gap:.06em;font-family:var(--font-bowlby),sans-serif;font-size:clamp(50px,13vw,86px);line-height:1;margin-top:-.02em}
.twk-tap span{animation:twk-in .55s cubic-bezier(.3,1.6,.5,1) both,twk-press 1.6s ease-in-out infinite}
.twk-tap span::after{content:attr(data-t);position:absolute;inset:0;color:transparent;-webkit-text-stroke:.05em #fff;background:radial-gradient(ellipse 55% 24% at 40% 26%,rgba(255,255,255,.9),rgba(255,255,255,0) 70%),linear-gradient(180deg,var(--a),var(--b));-webkit-background-clip:text;background-clip:text}
.twk-tap span b{position:absolute;left:50%;top:55%;width:1.1em;height:1.1em;margin:-.55em 0 0 -.55em;border-radius:50%;border:3px solid var(--a);opacity:0;animation:twk-ring 1.6s ease-out infinite;animation-delay:inherit;pointer-events:none}
@keyframes twk-in{0%{transform:scale(0) rotate(-25deg)}100%{transform:none}}
@keyframes twk-float{50%{transform:translateY(-.05em) rotate(-2deg)}}
@keyframes twk-press{0%,70%,100%{transform:scale(1)}78%{transform:scale(.86,.8)}88%{transform:scale(1.08)}}
@keyframes twk-ring{0%,70%{transform:scale(.4);opacity:0}75%{opacity:.9}100%{transform:scale(1.6);opacity:0}}
.twk-spark{position:absolute;color:#fff6b0;text-shadow:0 0 10px #ffe45a;animation:twk-blink 1.8s ease-in-out infinite;pointer-events:none}
@keyframes twk-blink{0%,100%{opacity:.15;transform:scale(.6) rotate(0)}50%{opacity:1;transform:scale(1.15) rotate(45deg)}}
`;
