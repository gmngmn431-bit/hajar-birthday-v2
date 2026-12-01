/* ==========================================================================
   birthday.js — مفاجأة عيد الميلاد الثالث والعشرين:
   كعكة بـ 23 شمعة تُطفأ بالضغط المطوّل («نفخة»)، ثم احتفال وفوانيس تطير
   ورسالة عيد ميلاد من كلماتك، وخانة تكتب فيها هاجر كلمتها لك.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, el, rand, store, session, progress, Router, reduceMotion, sleep } = HB;
  const C = window.HB_CONTENT.birthday;
  const AGE = window.HB_CONTENT.hero.age;
  const NS = 'http://www.w3.org/2000/svg';

  const HOLD_MS = 2400;   // مدة الضغط لإطفاء كل الشموع
  const DECAY_MS = 900;   // الشموع «الماكرة» تُشعل نفسها إن تركتِ الزر مبكراً

  let stage, cake, blowBtn, ringEl, candles = [], order = [];
  const st = { progress: 0, held: false, raf: 0, last: 0, finished: false, lastOut: 0, warned: false };
  let timers = [];
  let stopConfetti = null;

  const svg = (tag, attrs, ...kids) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    kids.forEach((k) => k && n.append(k));
    return n;
  };
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  /* ---------------------------- رسم الكعكة ---------------------------- */
  function buildCake() {
    cake = $('#cake');
    cake.textContent = '';
    const defs = svg('defs', null,
      svg('linearGradient', { id: 'ck-body', x1: 0, y1: 0, x2: 0, y2: 1 },
        svg('stop', { offset: 0, 'stop-color': '#f7b6c8' }), svg('stop', { offset: 1, 'stop-color': '#e07b9b' })),
      svg('linearGradient', { id: 'ck-top', x1: 0, y1: 0, x2: 1, y2: 1 },
        svg('stop', { offset: 0, 'stop-color': '#fff7ea' }), svg('stop', { offset: 1, 'stop-color': '#ffe2c2' })),
      svg('linearGradient', { id: 'ck-gold', x1: 0, y1: 0, x2: 0, y2: 1 },
        svg('stop', { offset: 0, 'stop-color': '#fff1bd' }), svg('stop', { offset: 1, 'stop-color': '#f0a93a' })),
      svg('linearGradient', { id: 'ck-plate', x1: 0, y1: 0, x2: 1, y2: 0 },
        svg('stop', { offset: 0, 'stop-color': '#9aa4d6' }), svg('stop', { offset: .5, 'stop-color': '#e8ecff' }), svg('stop', { offset: 1, 'stop-color': '#8a94c9' })),
      svg('radialGradient', { id: 'ck-halo' },
        svg('stop', { offset: 0, 'stop-color': '#ffe9a6', 'stop-opacity': .95 }), svg('stop', { offset: 1, 'stop-color': '#ff9a3c', 'stop-opacity': 0 })),
      svg('radialGradient', { id: 'ck-glow' },
        svg('stop', { offset: 0, 'stop-color': '#ffbe55', 'stop-opacity': .55 }), svg('stop', { offset: 1, 'stop-color': '#ffbe55', 'stop-opacity': 0 })));
    cake.append(defs);

    cake.append(svg('ellipse', { cx: 160, cy: 118, rx: 150, ry: 92, fill: 'url(#ck-glow)', class: 'cake-glow', style: 'opacity:var(--lit,1)' }));
    cake.append(svg('ellipse', { cx: 160, cy: 262, rx: 152, ry: 22, fill: 'url(#ck-plate)' }));
    cake.append(svg('ellipse', { cx: 160, cy: 258, rx: 140, ry: 18, fill: '#fff', opacity: .12 }));
    // جسم الكعكة
    cake.append(svg('path', { d: 'M32 168 L32 240 A128 36 0 0 0 288 240 L288 168 Z', fill: 'url(#ck-body)' }));
    // حبات لؤلؤ ذهبية على الحزام
    for (let k = 0; k <= 20; k++) {
      const a = Math.PI * k / 20;
      cake.append(svg('circle', { cx: (160 - 128 * Math.cos(a)).toFixed(1), cy: (212 + 36 * Math.sin(a)).toFixed(1), r: 2.7, fill: 'url(#ck-gold)' }));
    }
    // وجه الكعكة العلوي + تقطير الكريمة
    cake.append(svg('ellipse', { cx: 160, cy: 168, rx: 128, ry: 36, fill: 'url(#ck-top)' }));
    for (let x = 46; x <= 274; x += 21) {
      const edge = 168 + 36 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 160) / 128, 2)));
      const len = 9 + ((x * 7) % 17);
      cake.append(svg('path', { d: `M${x - 7} ${edge - 3} L${x - 7} ${edge + len} a7 7 0 0 0 14 0 L${x + 7} ${edge - 3} Z`, fill: '#fff7ea' }));
    }
    cake.append(svg('ellipse', { cx: 160, cy: 168, rx: 112, ry: 29, fill: 'none', stroke: 'rgba(224,123,155,.35)', 'stroke-width': 1.5, 'stroke-dasharray': '2 6', 'stroke-linecap': 'round' }));

    // 23 شمعة على حلقة بيضاوية
    const N = AGE;
    const palette = ['#ffe4a8', '#ff9ac1', '#9ad7ff', '#b9f0c8', '#ffd0a0', '#d6b8ff'];
    const list = [];
    for (let k = 0; k < N; k++) {
      const th = (Math.PI * 2 * k) / N + 0.14;
      list.push({ k, x: 160 + 96 * Math.cos(th), y: 168 + 24 * Math.sin(th), color: palette[k % palette.length], back: Math.sin(th) < 0 });
    }
    const makeCandle = (c) => {
      const g = svg('g', { class: 'candle', 'data-i': c.k, style: '--i:' + c.k });
      g.append(svg('rect', { x: (c.x - 2.8).toFixed(1), y: (c.y - 30).toFixed(1), width: 5.6, height: 30, rx: 1.6, fill: c.color }));
      g.append(svg('rect', { x: (c.x - 2.8).toFixed(1), y: (c.y - 22).toFixed(1), width: 5.6, height: 3, fill: 'rgba(255,255,255,.55)' }));
      g.append(svg('line', { x1: c.x.toFixed(1), y1: (c.y - 30).toFixed(1), x2: c.x.toFixed(1), y2: (c.y - 34).toFixed(1), stroke: '#3a2a1a', 'stroke-width': 1.2 }));
      const fx = c.x.toFixed(1), fy = (c.y - 36).toFixed(1);
      const pos = svg('g', { transform: `translate(${fx} ${fy})` });
      pos.append(svg('circle', { class: 'halo', r: 15, cy: -6, fill: 'url(#ck-halo)' }));
      pos.append(svg('g', { class: 'flame' },
        svg('path', { d: 'M0 -14 C5 -7 6.5 -1 0 3.5 C-6.5 -1 -5 -7 0 -14 Z', fill: '#ffb347' }),
        svg('path', { d: 'M0 -8.5 C2.8 -4.5 3.3 -1 0 2 C-3.3 -1 -2.8 -4.5 0 -8.5 Z', fill: '#fff3c4' })));
      pos.append(svg('path', { class: 'smoke', d: 'M0 -2 q-5 -7 0 -13 t0 -13', fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 1.6, 'stroke-linecap': 'round' }));
      g.append(pos);
      return g;
    };
    list.filter((c) => c.back).forEach((c) => cake.append(makeCandle(c)));
    cake.append(svg('text', { x: 160, y: 176, 'text-anchor': 'middle', 'font-size': 44, 'font-weight': 700, 'font-family': 'Readex Pro, Tahoma, sans-serif', fill: 'url(#ck-gold)', stroke: 'rgba(120,60,0,.35)', 'stroke-width': 2.2, 'paint-order': 'stroke', direction: 'ltr' }, String(N)));
    list.filter((c) => !c.back).forEach((c) => cake.append(makeCandle(c)));

    candles = $$('.candle', cake).sort((a, b) => a.dataset.i - b.dataset.i);
    order = candles.map((_, i) => i).sort(() => Math.random() - 0.5);
  }

  /* ---------------------------- النفخ ---------------------------- */
  function render() {
    const n = candles.length;
    const out = Math.min(n, Math.floor(st.progress * n + 1e-6));
    if (out !== st.lastOut) {
      for (let k = 0; k < n; k++) candles[order[k]].classList.toggle('is-out', k < out);
      st.lastOut = out;
    }
    stage.style.setProperty('--lit', ((n - out) / n).toFixed(3));
    ringEl.style.strokeDasharray = (st.progress * 100).toFixed(1) + ' 100';
    cake.classList.toggle('is-blowing', st.held && st.progress < 1);
  }

  function tick(now) {
    const dt = Math.min(64, now - st.last);
    st.last = now;
    st.progress = Math.max(0, Math.min(1, st.progress + (st.held ? dt / HOLD_MS : -dt / DECAY_MS)));
    render();
    if (st.progress >= 1 && !st.finished) { finish(); return; }
    if (st.held || st.progress > 0) st.raf = requestAnimationFrame(tick); else st.raf = 0;
  }
  function kick() { if (!st.raf && !st.finished) { st.last = performance.now(); st.raf = requestAnimationFrame(tick); } }

  function hold(on) {
    if (st.finished) return;
    if (on === st.held) return;
    st.held = on;
    blowBtn.classList.toggle('is-holding', on);
    if (on) { HB.audio.unlock(); kick(); }
    else if (st.progress > 0.08 && !st.warned) {
      st.warned = true;
      HB.toast('شموع ماكرة 😄 بقي ضاغطة حتى تطفي كاع!', { ms: 3200 });
    }
    if (on && navigator.vibrate) { try { navigator.vibrate(10); } catch (e) { /* ignore */ } }
  }

  /* ---------------------------- الاحتفال ---------------------------- */
  function launchLanterns() {
    const host = $('#sky-lanterns');
    host.textContent = '';
    const frag = document.createDocumentFragment();
    const count = reduceMotion() ? 8 : AGE;
    for (let i = 0; i < count; i++) {
      const s = svg('svg', { class: 'sky-lantern', 'aria-hidden': 'true' }, svg('use', { href: '#lantern-mini' }));
      s.style.left = rand(3, 90).toFixed(1) + '%';
      s.style.setProperty('--dur', rand(7.5, 11).toFixed(1) + 's');
      s.style.setProperty('--delay', rand(0.1, 3.2).toFixed(1) + 's');
      frag.append(s);
    }
    host.append(frag);
    later(() => { host.textContent = ''; }, 16000);
  }

  function fillMessage() {
    const m = $('#stage-message');
    m.textContent = '';
    m.append(el('span', { class: 'big' }, String(AGE)), C.cheer, el('small', null, C.wishDone));
  }

  function showLetter(animate) {
    const L = $('#bday-letter');
    L.hidden = false;
    if (!animate) L.style.animation = 'none';
    else { L.style.animation = ''; }
  }

  function finish() {
    st.finished = true; st.held = false; st.raf = 0;
    blowBtn.classList.remove('is-holding');
    $('#blow').hidden = true;
    progress.mark('birthday');
    session.set('blown', true);
    $('[data-nav="birthday"]').classList.remove('is-new');
    cake.classList.remove('is-blowing');
    stage.style.setProperty('--lit', 0);
    $('#stage-message').textContent = '';
    if (navigator.vibrate) { try { navigator.vibrate([30, 40, 60]); } catch (e) { /* ignore */ } }

    later(() => {
      if (Router.current() !== 'birthday') return;
      stage.dataset.state = 'done';
      fillMessage();
      stopConfetti = HB.confetti($('#confetti'), { count: 170, origins: [{ x: .12, y: .96 }, { x: .5, y: .98 }, { x: .88, y: .96 }], duration: 4600 });
      launchLanterns();
      if (store.get('musicPref', true) !== false && !HB.audio.songFailed()) HB.audio.playSong({ fromStart: true });
    }, 500);
    later(() => {
      showLetter(true);
      later(() => {
        if (Router.current() !== 'birthday') return;
        $('#bday-letter').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      }, 2600);
    }, 1700);
  }

  /** حالة «تم الإطفاء» الثابتة (عند العودة للصفحة أو عند إعادة تحميلها في نفس الجلسة) */
  function applyDoneStatic() {
    st.finished = true; st.progress = 1;
    candles.forEach((c) => { c.classList.add('is-out'); c.querySelector('.smoke').style.animation = 'none'; });
    st.lastOut = candles.length;
    stage.style.setProperty('--lit', 0);
    stage.dataset.state = 'done';
    fillMessage();
    $('#blow').hidden = true;
    ringEl.style.strokeDasharray = '100 100';
    showLetter(false);
  }

  function resetAll() {
    clearTimers();
    if (stopConfetti) { stopConfetti(); stopConfetti = null; }
    cancelAnimationFrame(st.raf);
    Object.assign(st, { progress: 0, held: false, raf: 0, finished: false, lastOut: 0, warned: false });
    candles.forEach((c) => { c.classList.remove('is-out'); c.querySelector('.smoke').style.animation = ''; });
    order = candles.map((_, i) => i).sort(() => Math.random() - 0.5);
    stage.dataset.state = 'ready';
    stage.style.setProperty('--lit', 1);
    $('#stage-message').textContent = '';
    $('#sky-lanterns').textContent = '';
    $('#bday-letter').hidden = true;
    $('#blow').hidden = false;
    ringEl.style.strokeDasharray = '0 100';
    session.set('blown', false);
  }

  /* ---------------------------- رد هاجر ---------------------------- */
  function initReply() {
    const input = $('#bday-reply'), err = $('#bday-error'), btn = $('#bday-send');
    input.addEventListener('input', () => { err.hidden = true; input.classList.remove('is-invalid'); });
    btn.addEventListener('click', async () => {
      const text = input.value.trim();
      if (!text) { err.textContent = 'كتبي شي حاجة بعدا! 😊'; err.hidden = false; input.classList.add('is-invalid'); input.focus(); return; }
      btn.classList.add('is-loading'); err.hidden = true;
      try {
        await HB.telegram.sendText('🎂 كلمة بعد إطفاء الشموع', text);
        input.value = '';
        HB.talk.showAck(window.HB_CONTENT.talk.ok);
        progress.mark('talk');
      } catch (e) {
        err.textContent = e.message || 'ما وصلاتش الرسالة، عاودي جربي.'; err.hidden = false;
      } finally { btn.classList.remove('is-loading'); }
    });
    $('#bday-again').addEventListener('click', () => {
      resetAll();
      window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    });
  }

  /* ---------------------------- تسجيل الصفحة ---------------------------- */
  HB.birthday = {
    init() {
      stage = $('#stage'); blowBtn = $('#blow-btn'); ringEl = $('#blow-ring');
      $('#bday-wish').textContent = C.wish;
      $('#blow-hint').textContent = C.holdHint;
      $('#bday-cheer').textContent = C.cheer;
      $('#bday-letter-title').textContent = C.letterTitle;
      $('#bday-letter-body').append(...C.letter.map((t) => el('p', null, t)));
      $('#bday-yourturn').textContent = C.yourTurn;
      const twinkles = $('.stage-twinkles');
      for (let i = 0; i < 34; i++) {
        const s = document.createElement('i');
        s.style.left = rand(3, 97).toFixed(1) + '%'; s.style.top = rand(3, 60).toFixed(1) + '%';
        s.style.setProperty('--d', rand(2.2, 5).toFixed(1) + 's'); s.style.setProperty('--dl', (-rand(0, 5)).toFixed(1) + 's');
        twinkles.append(s);
      }
      buildCake();
      initReply();

      blowBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { blowBtn.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } hold(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => blowBtn.addEventListener(ev, () => hold(false)));
      blowBtn.addEventListener('contextmenu', (e) => e.preventDefault());
      blowBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } });
      blowBtn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(false); } });
      blowBtn.addEventListener('blur', () => hold(false));

      if (!progress.has('birthday')) $('[data-nav="birthday"]').classList.add('is-new');

      Router.register('birthday', {
        enter() {
          // إن أُطفئت الشموع في هذه الجلسة نعرض الحالة النهائية كاملة (حتى لو غادرت في منتصف الاحتفال)
          if (session.get('blown', false) && (stage.dataset.state !== 'done' || $('#bday-letter').hidden)) applyDoneStatic();
        },
        leave() {
          hold(false);
          clearTimers();
          if (stopConfetti) { stopConfetti(); stopConfetti = null; }
          $('#sky-lanterns').textContent = '';
        },
      });
    },
  };
})(window.HB = window.HB || {});
