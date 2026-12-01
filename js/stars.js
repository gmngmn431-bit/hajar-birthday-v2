/* ==========================================================================
   stars.js — 6 نجوم مخفية في الموقع. كل نجمة تكشف جملة من رسائلك.
   عند جمعها كلها تظهر «الجائزة الكبرى» (كارت خربشة).
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, store, toast, Modal, icon, reduceMotion } = HB;
  const defs = window.HB_CONTENT.stars;
  const total = defs.length;
  const prize = window.HB_CONTENT.prize;

  const foundList = () => store.get('stars', []);
  const isComplete = () => foundList().length >= total;

  function updateChip(pulse) {
    const n = Math.min(foundList().length, total);
    $('#stars-count').textContent = n + '/' + total;
    const chip = $('#stars-chip');
    chip.classList.toggle('is-complete', n === total);
    chip.setAttribute('aria-label', n === total ? 'الجائزة الكبرى' : 'النجوم المخفية: وجدتِ ' + n + ' من ' + total);
    if (pulse) { chip.classList.remove('pulse'); void chip.offsetWidth; chip.classList.add('pulse'); }
  }

  /** النجمة تطير إلى عدّاد النجوم في الأعلى */
  function fly(fromEl) {
    if (reduceMotion()) return;
    const a = fromEl.getBoundingClientRect();
    const b = $('#stars-chip').getBoundingClientRect();
    const s = icon('i-spark', 'fly-star');
    s.style.left = (a.left + a.width / 2 - 11) + 'px';
    s.style.top = (a.top + a.height / 2 - 11) + 'px';
    document.body.append(s);
    requestAnimationFrame(() => {
      const dx = (b.left + b.width / 2) - (a.left + a.width / 2);
      const dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      s.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.5) rotate(200deg)';
      s.style.opacity = '.2';
    });
    setTimeout(() => s.remove(), 1000);
  }

  function collect(spot) {
    const id = spot.dataset.star;
    const list = foundList();
    if (list.includes(id)) return;
    const def = defs.find((d) => d.id === id);
    if (!def) return;
    list.push(id); store.set('stars', list);
    fly(spot);
    spot.classList.add('is-found');
    spot.hidden = true;
    updateChip(true);
    toast(def.text, { quote: true, icon: 'i-spark', cls: 'toast-star', ms: 5200, small: 'نجمة ' + list.length + ' من ' + total });
    if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* ignore */ } }
    if (list.length >= total) setTimeout(openPrize, 1900);
  }

  /* ---------- كارت الخربشة ---------- */
  const scratch = { ctx: null, w: 0, h: 0, cells: null, cleared: 0, drawing: false, last: null, done: false };
  const COLS = 22, ROWS = 13;

  function drawCover() {
    const c = $('#scratch-canvas');
    const rect = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(rect.width * dpr); c.height = Math.round(rect.height * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scratch.ctx = ctx; scratch.w = rect.width; scratch.h = rect.height;
    const g = ctx.createLinearGradient(0, 0, rect.width, rect.height);
    g.addColorStop(0, '#d6dbe8'); g.addColorStop(.5, '#aeb6cc'); g.addColorStop(1, '#cdd3e2');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g; ctx.fillRect(0, 0, rect.width, rect.height);
    // زخرفة نجوم خفيفة على الغطاء
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 26; i++) {
      const x = (i * 53) % rect.width, y = (i * 37) % rect.height;
      ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, 6.28); ctx.fill();
    }
    ctx.fillStyle = '#5b6482'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 19px Readex Pro, Tahoma, sans-serif';
    ctx.fillText('خربشي هنا باش تشوفي الكادو', rect.width / 2, rect.height / 2);
    scratch.cells = new Uint8Array(COLS * ROWS); scratch.cleared = 0; scratch.done = false;
  }

  function scratchAt(x, y) {
    const ctx = scratch.ctx; if (!ctx) return;
    const R = 24;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = R * 2;
    ctx.beginPath();
    if (scratch.last) { ctx.moveTo(scratch.last.x, scratch.last.y); ctx.lineTo(x, y); } else { ctx.arc(x, y, R, 0, 6.28); }
    ctx.stroke(); ctx.fill();
    scratch.last = { x, y };
    // نقيس نسبة ما انكشف بشبكة خلايا (بدون قراءة بكسلات ثقيلة)
    const cw = scratch.w / COLS, ch = scratch.h / ROWS;
    const c0 = Math.max(0, Math.floor((x - R) / cw)), c1 = Math.min(COLS - 1, Math.floor((x + R) / cw));
    const r0 = Math.max(0, Math.floor((y - R) / ch)), r1 = Math.min(ROWS - 1, Math.floor((y + R) / ch));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * COLS + c;
      if (scratch.cells[i]) continue;
      const dx = (c + .5) * cw - x, dy = (r + .5) * ch - y;
      if (dx * dx + dy * dy <= R * R) { scratch.cells[i] = 1; scratch.cleared++; }
    }
    if (!scratch.done && scratch.cleared / (COLS * ROWS) > 0.5) revealPrize();
  }

  function revealPrize() {
    if (scratch.done) return;
    scratch.done = true;
    $('#scratch').classList.add('is-revealed');
    $('#prize .dialog').classList.add('is-revealed');
    store.set('prizeSeen', true);
    const cv = $('#prize-confetti');
    if (cv) HB.confetti(cv, { count: 130, origins: [{ x: .2, y: .9 }, { x: .8, y: .9 }], duration: 3800 });
    if (navigator.vibrate) { try { navigator.vibrate([20, 40, 20]); } catch (e) { /* ignore */ } }
  }

  function bindScratch() {
    const c = $('#scratch-canvas');
    const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('pointerdown', (e) => {
      if (scratch.done) return;
      e.preventDefault(); scratch.drawing = true; scratch.last = null;
      try { c.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      const p = pos(e); scratchAt(p.x, p.y);
    });
    c.addEventListener('pointermove', (e) => { if (scratch.drawing && !scratch.done) { const p = pos(e); scratchAt(p.x, p.y); } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => c.addEventListener(ev, () => { scratch.drawing = false; scratch.last = null; }));
    $('#scratch-reveal').addEventListener('click', revealPrize);
  }

  function openPrize() {
    if (Modal.isOpen() || HB.intro.isActive && HB.intro.isActive()) { setTimeout(openPrize, 1500); return; }
    $('#prize-text').textContent = prize.title;
    $('#prize-sub').textContent = prize.sub;
    const sc = $('#scratch'), dlg = $('#prize .dialog');
    const seen = store.get('prizeSeen', false);
    sc.classList.toggle('is-revealed', seen); dlg.classList.toggle('is-revealed', seen);
    scratch.done = seen;
    Modal.open($('#prize'), { focus: '.dialog-close' });
    if (!seen) requestAnimationFrame(drawCover);
  }

  HB.stars = {
    init() {
      $$('.star-spot').forEach((s) => {
        if (foundList().includes(s.dataset.star)) { s.classList.add('is-found'); s.hidden = true; }
        s.addEventListener('click', (e) => { e.stopPropagation(); collect(s); });
      });
      $('#stars-chip').addEventListener('click', () => {
        if (isComplete()) openPrize();
        else {
          const n = foundList().length;
          toast('كاينين ' + total + ' نجوم مخبيين فالموقع، لقيتي ' + n + '. دوري عليهم ✨', { icon: 'i-spark', ms: 4200 });
        }
      });
      bindScratch();
      updateChip(false);
    },
    isComplete,
  };
})(window.HB = window.HB || {});
