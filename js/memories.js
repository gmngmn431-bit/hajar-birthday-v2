/* ==========================================================================
   memories.js — كبسولة الذكريات + معرض الصور.
   - المحتوى كله في content.js (أضف عنصراً جديداً ويظهر هنا).
   - صور Unsplash تُبنى من المعرّف؛ وإن تعذّر تحميل صورة تظهر بطاقة بديلة بدل فراغ.
   - عناصر unlockAt تظهر مقفلة مع عدّاد تنازلي حتى موعدها (كبسولة زمنية حقيقية).
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, el, icon, Modal, Router, progress, reduceMotion } = HB;
  const C = window.HB_CONTENT;

  const urlFor = (m, w) => m.src || ('https://images.unsplash.com/photo-' + m.id + '?auto=format&fit=crop&w=' + w + '&q=72');
  let filter = 'all';
  let photos = [];          // الصور الظاهرة حالياً (للمعرض)
  let countdownTimer = 0;

  const isLocked = (m) => m.unlockAt && new Date(m.unlockAt).getTime() > Date.now();

  function countdownText(m) {
    let s = Math.max(0, Math.floor((new Date(m.unlockAt).getTime() - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const mi = Math.floor(s / 60);
    const parts = [];
    if (d) parts.push(d + ' يوم');
    if (h || d) parts.push(h + ' ساعة');
    parts.push(mi + ' دقيقة');
    return 'تنفتح بعد ' + parts.join(' و ');
  }

  /* ---------------------------- الشبكة ---------------------------- */
  function renderFilters() {
    const host = $('#memory-filters');
    host.textContent = '';
    C.memoryCats.forEach((c) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(filter === c.id), 'data-cat': c.id }, c.label);
      b.addEventListener('click', () => { filter = c.id; renderFilters(); renderGrid(); });
      host.append(b);
    });
  }

  function photoCard(m, idx) {
    const ratio = (m.ratio || '1/1').replace('/', ' / ');
    const img = el('img', { alt: m.alt || m.caption || '', loading: idx < 4 ? 'eager' : 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: urlFor(m, 640) });
    const card = el('button', { class: 'mem is-loading', type: 'button', 'aria-label': 'فتح الصورة: ' + (m.caption || m.alt || '') },
      img,
      el('span', { class: 'mem-fallback', 'aria-hidden': 'true' }, icon('i-image')),
      el('span', { class: 'mem-cap' }, m.caption || ''));
    card.style.setProperty('--ratio', ratio);
    img.addEventListener('load', () => { card.classList.remove('is-loading'); card.classList.add('is-loaded'); });
    img.addEventListener('error', () => { card.classList.remove('is-loading'); card.classList.add('is-error'); });
    card.addEventListener('click', () => openLightbox(photos.indexOf(m)));
    return card;
  }

  function renderGrid() {
    const host = $('#memories');
    host.textContent = '';
    clearInterval(countdownTimer);
    const items = C.memories.filter((m) => m.type === 'note' || isLocked(m) || filter === 'all' || m.cat === filter);
    photos = items.filter((m) => m.type === 'photo' && !isLocked(m));
    const locked = [];
    let n = 0;
    items.forEach((m) => {
      if (isLocked(m)) {
        const sub = el('span', null, countdownText(m));
        host.append(el('div', { class: 'mem-locked' }, icon('i-lock'), el('strong', null, m.title || 'كبسولة مقفولة'), sub));
        locked.push({ m, sub });
      } else if (m.type === 'note') {
        host.append(el('article', { class: 'mem-note' },
          m.title ? el('h3', null, m.title) : null, el('p', null, m.text), m.date ? el('small', null, m.date) : null));
      } else {
        host.append(photoCard(m, n++));
      }
    });
    if (locked.length) {
      countdownTimer = setInterval(() => {
        if (Router.current() !== 'memories') return;
        if (locked.some(({ m }) => !isLocked(m))) { renderGrid(); return; }
        locked.forEach(({ m, sub }) => { sub.textContent = countdownText(m); });
      }, 30000);
    }
  }

  /* ---------------------------- المعرض ---------------------------- */
  const lb = { i: 0, token: 0, x: 0, y: 0, tracking: false };

  function showPhoto(i) {
    if (!photos.length) return;
    lb.i = (i + photos.length) % photos.length;
    const m = photos[lb.i];
    const token = ++lb.token;
    const fig = $('#lb-figure'), img = $('#lb-img');
    fig.classList.remove('is-ready', 'is-error');
    img.alt = m.alt || m.caption || '';
    img.onload = () => { if (token === lb.token) fig.classList.add('is-ready'); };
    img.onerror = () => { if (token === lb.token) fig.classList.add('is-error'); };
    img.src = urlFor(m, 1400);
    if (img.complete && img.naturalWidth) fig.classList.add('is-ready');
    $('#lb-caption').textContent = m.caption || '';
    $('#lb-count').textContent = (lb.i + 1) + ' / ' + photos.length;
    // تحميل مسبق للصورتين المجاورتين
    [lb.i + 1, lb.i - 1].forEach((k) => { const n = photos[(k + photos.length) % photos.length]; if (n && n !== m) { const p = new Image(); p.referrerPolicy = 'no-referrer'; p.src = urlFor(n, 1400); } });
  }

  function openLightbox(i) {
    if (i < 0) return;
    showPhoto(i);
    Modal.open($('#lightbox'), { focus: '.lb-top [data-close]' });
  }
  const next = () => showPhoto(lb.i + 1);   // RTL: التالي إلى اليسار
  const prev = () => showPhoto(lb.i - 1);

  function initLightbox() {
    $('#lb-next').addEventListener('click', next);
    $('#lb-prev').addEventListener('click', prev);
    document.addEventListener('keydown', (e) => {
      if ($('#lightbox').hidden) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); prev(); }
    });
    const stageEl = $('#lb-stage');
    stageEl.addEventListener('pointerdown', (e) => { if (e.target.closest('.lb-nav')) return; lb.x = e.clientX; lb.y = e.clientY; lb.tracking = true; });
    stageEl.addEventListener('pointerup', (e) => {
      if (!lb.tracking) return; lb.tracking = false;
      const dx = e.clientX - lb.x, dy = e.clientY - lb.y;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx > 0) next(); else prev(); }  // السحب لليمين = التالي في RTL
    });
    stageEl.addEventListener('pointercancel', () => { lb.tracking = false; });
  }

  HB.memories = {
    init() {
      $('#memories-note').textContent = C.memoriesNote;
      renderFilters(); renderGrid(); initLightbox();
      Router.register('memories', {
        enter(sub, changed) {
          if (!changed) return;
          progress.mark('memories');
          if (C.memories.some((m) => m.unlockAt)) renderGrid();   // يُحدّث حالة الكبسولات المقفلة
        },
        leave() { clearInterval(countdownTimer); },
      });
    },
  };
})(window.HB = window.HB || {});
