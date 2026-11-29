"use client";
// Plays a game card's gameplay clip (public/games/<slug>/preview.mp4, made by scripts/art/record_previews.py):
//   - computers: while the pointer rests on a card (after a short pause, so sweeping across a row doesn't start them);
//   - phones and tablets: on the card nearest the middle of the screen once scrolling stops (the page or a row).
// One clip plays at a time. The <video> is made only when needed and removed when it stops, so a page full of cards
// loads nothing extra until someone looks at one. No autoplay on phones with Data Saver or reduced motion.
// Cards opt in with data-pv="<clip url>" and hold a [data-pv-box] element the video goes into (GameTile).
import { useEffect } from "react";

const HOVER_DELAY = 160;
const SCROLL_IDLE = 220;

export function PreviewPlayer() {
  useEffect(() => {
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    let current: { card: HTMLElement; video: HTMLVideoElement } | null = null;
    let hoverT = 0, scrollT = 0;

    const stop = () => {
      if (!current) return;
      const { card, video } = current;
      current = null;
      card.removeAttribute("data-pv-on");
      video.pause();
      video.removeAttribute("src");
      video.load(); // frees the decoder at once
      video.remove();
    };
    const start = (card: HTMLElement) => {
      if (current?.card === card) return;
      stop();
      const url = card.dataset.pv, box = card.querySelector<HTMLElement>("[data-pv-box]");
      if (!url || !box || document.hidden) return;
      const video = document.createElement("video");
      video.muted = true; video.loop = true; video.playsInline = true; video.preload = "auto";
      video.setAttribute("muted", ""); video.setAttribute("playsinline", ""); video.setAttribute("aria-hidden", "true");
      video.disablePictureInPicture = true;
      video.className = "pv-video";
      video.addEventListener("playing", () => { if (current?.video === video) card.setAttribute("data-pv-on", ""); }, { once: true });
      video.src = url;
      box.appendChild(video);
      current = { card, video };
      video.play().catch(() => { if (current?.video === video) stop(); });
    };

    // ---- computers: hover
    const cardOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-pv]") : null);
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const card = cardOf(e.target);
      if (!card || card === current?.card) return;
      clearTimeout(hoverT);
      hoverT = window.setTimeout(() => start(card), HOVER_DELAY);
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const card = cardOf(e.target);
      if (!card || (e.relatedTarget instanceof Node && card.contains(e.relatedTarget))) return;
      clearTimeout(hoverT);
      if (current?.card === card) stop();
    };

    // ---- phones: the card nearest the middle of the screen when scrolling stops
    const pick = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const cx = vw / 2, cy = vh * 0.45;
      let best: HTMLElement | null = null, bestD = Infinity;
      for (const card of document.querySelectorAll<HTMLElement>("[data-pv]")) {
        const r = card.getBoundingClientRect();
        if (r.width < 60 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
        // mostly on screen, both ways
        const visW = Math.min(r.right, vw) - Math.max(r.left, 0), visH = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        if (visW < r.width * 0.7 || visH < r.height * 0.7) continue;
        const d = Math.hypot(r.left + r.width / 2 - cx, (r.top + r.height / 2 - cy) * 1.4);
        if (d < bestD) { bestD = d; best = card; }
      }
      if (best) start(best); else stop();
    };
    const scrolled = () => { clearTimeout(scrollT); scrollT = window.setTimeout(pick, SCROLL_IDLE); };

    const hidden = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hidden);
    if (canHover) {
      document.addEventListener("pointerover", over, { passive: true });
      document.addEventListener("pointerout", out, { passive: true });
    } else if (!calm) {
      // capture: also hears the sideways rows scrolling
      document.addEventListener("scroll", scrolled, { capture: true, passive: true });
      scrollT = window.setTimeout(pick, 1200);
    }
    return () => {
      clearTimeout(hoverT); clearTimeout(scrollT); stop();
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", out);
      document.removeEventListener("scroll", scrolled, { capture: true });
    };
  }, []);
  return null;
}
