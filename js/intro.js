/* ==========================================================================
   intro.js — الافتتاحية: هاجر تشعل الفانوس بالضغط المطوّل، فيتّسع الضوء
   ويكشف عن الموقع. يمكن تجاوزها بزر «تخطّي» أو Esc.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, rand, store, reduceMotion } = HB;

  const HOLD_MS = 1500;      // مدة الضغط لإشعال الفانوس
  const DECAY_MS = 700;      // سرعة انطفاء الضوء عند ترك الضغط مبكراً
  const REVEAL_MS = 1100;    // مدة اتساع الضوء

  const state = { progress: 0, held: false, running: false, done: false, last: 0 };
  let root, lantern, hit, soundSwitch;

  function setProgress(p) {
    state.progress = Math.max(0, Math.min(1, p));
    lantern.style.setProperty('--glow', state.progress.toFixed(3));
  }

  function loop(now) {
    const dt = Math.min(64, now - state.last);
    state.last = now;
    if (state.done) { state.running = false; return; }
    if (state.held) setProgress(state.progress + dt / HOLD_MS);
    else setProgress(state.progress - dt / DECAY_MS);
    if (state.progress >= 1) { state.running = false; reveal(REVEAL_MS); return; }
    if (state.progress <= 0 && !state.held) { state.running = false; return; }
    requestAnimationFrame(loop);
  }
  function startLoop() {
    if (state.running || state.done) return;
    state.running = true; state.last = performance.now();
    requestAnimationFrame(loop);
  }

  function hold(on) {
    if (state.done) return;
    state.held = on;
    lantern.classList.toggle('is-held', on);
    if (on) { if (soundSwitch.checked) HB.audio.unlock(); startLoop(); }
  }

  /** كشف الموقع: ثقب دائري يتّسع من قلب الفانوس */
  function reveal(ms) {
    if (state.done) return;
    state.done = true;
    state.held = false;
    root.classList.add('is-opening');
    setProgress(1);
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) { /* ignore */ } }

    const glass = lantern.querySelector('.lantern-svg').getBoundingClientRect();
    const cx = glass.left + glass.width / 2;
    const cy = glass.top + glass.height * 0.5;
    root.style.setProperty('--cx', cx + 'px');
    root.style.setProperty('--cy', cy + 'px');
    const maxR = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 60;

    store.set('musicPref', soundSwitch.checked);
    if (soundSwitch.checked) HB.audio.playSong({ fromStart: true });

    const finish = () => {
      root.hidden = true;
      document.body.classList.remove('is-intro');
      ['#main', '#topbar', '#dock'].forEach((s) => { const n = $(s); if (n) n.inert = false; });
      const main = $('#main'); if (main) main.focus({ preventScroll: true });
      HB.emit('intro:done');
    };
    if (reduceMotion()) { finish(); return; }
    const t0 = performance.now();
    (function step(now) {
      const k = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      root.style.setProperty('--r', (eased * maxR).toFixed(1) + 'px');
      if (k < 1) requestAnimationFrame(step); else finish();
    })(t0);
  }

  function skip() {
    if (state.done) return;
    store.set('musicPref', soundSwitch.checked);
    reveal(450);
  }

  function makeStars() {
    const host = $('.intro-stars');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 46; i++) {
      const s = document.createElement('i');
      s.style.left = rand(2, 98).toFixed(1) + '%';
      s.style.top = rand(2, 80).toFixed(1) + '%';
      s.style.setProperty('--d', rand(2.2, 5).toFixed(1) + 's');
      s.style.setProperty('--dl', (-rand(0, 5)).toFixed(1) + 's');
      if (i % 7 === 0) { s.style.width = s.style.height = '4px'; }
      frag.append(s);
    }
    host.append(frag);
  }

  HB.intro = {
    isActive: () => !state.done,
    init(skipIntro) {
      root = $('#intro'); lantern = $('#intro-lantern'); hit = $('#lantern-hit'); soundSwitch = $('#intro-sound');
      if (skipIntro) {               // رابط مباشر لصفحة معيّنة: بدون افتتاحية
        root.hidden = true; document.body.classList.remove('is-intro'); state.done = true; return;
      }
      soundSwitch.checked = store.get('musicPref', true) !== false;
      ['#main', '#topbar', '#dock'].forEach((s) => { const n = $(s); if (n) n.inert = true; });
      makeStars();

      hit.addEventListener('pointerdown', (e) => { e.preventDefault(); try { hit.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } hold(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => hit.addEventListener(ev, () => hold(false)));
      hit.addEventListener('contextmenu', (e) => e.preventDefault());
      // لوحة المفاتيح: Space/Enter بالضغط المستمر
      hit.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } });
      hit.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(false); } });
      // قارئات الشاشة تُطلق click بدون ضغط مطوّل: نُشعل الفانوس تلقائياً
      hit.addEventListener('click', (e) => { if (e.detail === 0 && !state.held && state.progress < 1) { state.held = true; startLoop(); } });

      $('#intro-skip').addEventListener('click', skip);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !state.done) skip(); });   // Esc يعمل حتى دون تركيز داخل الافتتاحية
      soundSwitch.addEventListener('pointerdown', (e) => e.stopPropagation());
      // لا تركيز تلقائي على الفانوس (كان يُظهر إطاراً سميكاً بلا سبب)؛ مستخدم لوحة المفاتيح يصل إليه بـ Tab.
    },
  };
})(window.HB = window.HB || {});
