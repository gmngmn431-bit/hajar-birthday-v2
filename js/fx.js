/* ==========================================================================
   fx.js — مؤثرات خفيفة: قصاصات احتفال على canvas + نجوم متطايرة.
   تُوقَف تلقائياً عند الانتهاء، وتقلّ كثيراً مع «تقليل الحركة».
   ========================================================================== */
(function (HB) {
  'use strict';
  const { rand, reduceMotion } = HB;
  const COLORS = ['#ffbe55', '#ff7a59', '#7fa8ff', '#5fd3c6', '#ffe9a8', '#ff9ac1', '#b7a2ff'];

  /**
   * confetti(canvas, { count, origins:[{x,y}] , duration })
   * origins بنسب من 0 إلى 1 من أبعاد العنصر. تُرجع دالة إلغاء.
   */
  function confetti(canvas, opts) {
    opts = opts || {};
    if (canvas._cancelConfetti) canvas._cancelConfetti();
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return () => {};
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const total = reduceMotion() ? 28 : (opts.count || 150);
    const origins = opts.origins || [{ x: 0.5, y: 0.78 }];
    const maxMs = opts.duration || 4200;
    const parts = [];
    for (let i = 0; i < total; i++) {
      const o = origins[i % origins.length];
      const ang = (-90 + rand(-62, 62)) * Math.PI / 180;
      const sp = rand(7, 15) * (h / 420);
      parts.push({
        x: o.x * w, y: o.y * h, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        s: rand(5, 10), r: rand(0, 6.28), vr: rand(-.25, .25), c: COLORS[i % COLORS.length],
        round: i % 4 === 0, wob: rand(0, 6.28),
      });
    }
    let raf = 0, stopped = false;
    const t0 = performance.now();
    function frame(now) {
      if (stopped) return;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of parts) {
        p.vy += 0.28; p.vx *= 0.992; p.vy *= 0.992;
        p.x += p.vx + Math.sin(p.wob += 0.08) * 0.6; p.y += p.vy; p.r += p.vr;
        if (p.y < h + 20) alive++; else continue;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        const fade = Math.max(0, Math.min(1, 1 - (now - t0 - maxMs * 0.7) / (maxMs * 0.3)));
        ctx.globalAlpha = fade;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.28); ctx.fill(); }
        else ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.62);
        ctx.restore();
      }
      if (alive && now - t0 < maxMs) raf = requestAnimationFrame(frame);
      else stop();
    }
    function stop() {
      stopped = true; cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h); canvas._cancelConfetti = null;
    }
    canvas._cancelConfetti = stop;
    raf = requestAnimationFrame(frame);
    return stop;
  }

  HB.confetti = confetti;
})(window.HB = window.HB || {});
