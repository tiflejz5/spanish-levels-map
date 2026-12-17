/*
 * confetti.js — a short confetti burst in the app's colours (stage 25, DESIGN.md 3.3). Only for a passed checkpoint,
 * a new rank and a new badge (js/motivation.js); a plain stop gets a toast. Nothing with prefers-reduced-motion.
 *
 *   LM.confetti.burst()   about 1.6 s of paper pieces falling from the top centre; a canvas over the page that never takes
 *                         clicks (pointer-events: none) and is hidden from screen readers; a second burst while one runs
 *                         is ignored. The colours are the accent and the six level colours, read from the CSS tokens.
 */
window.LM = window.LM || {};

(function (LM) {
  "use strict";

  const DURATION = 1600;
  const COUNT = 90;
  const TOKENS = ["--accent", "--lvl-a1", "--lvl-a2", "--lvl-b1", "--lvl-b2", "--lvl-c1", "--lvl-c2"];
  let running = false;

  function colours() {
    const st = getComputedStyle(document.documentElement);
    const out = TOKENS.map(function (t) { return st.getPropertyValue(t).trim(); }).filter(Boolean);
    return out.length ? out : ["#c2410c"];
  }

  function burst() {
    if (running || typeof document === "undefined" || !document.body) return;
    if (LM.reducedMotion && LM.reducedMotion()) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;
    running = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.className = "confetti-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    ctx.scale(dpr, dpr);
    const cols = colours();
    const pieces = [];
    for (let i = 0; i < COUNT; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const speed = 6 + Math.random() * 7;
      pieces.push({
        x: w / 2 + (Math.random() - 0.5) * 80, y: h * 0.28,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 5, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        colour: cols[i % cols.length]
      });
    }
    const start = performance.now();
    let last = start;
    function frame(now) {
      const t = now - start, dt = Math.min(2, (now - last) / 16.7);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const fade = t > DURATION * 0.7 ? 1 - (t - DURATION * 0.7) / (DURATION * 0.3) : 1;
      ctx.globalAlpha = Math.max(0, fade);
      pieces.forEach(function (p) {
        p.vy += 0.25 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      if (t < DURATION) requestAnimationFrame(frame);
      else { canvas.remove(); running = false; }
    }
    requestAnimationFrame(frame);
  }

  LM.confetti = { burst: burst };
})(window.LM);
