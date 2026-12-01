/* ==========================================================================
   main.js — نقطة البداية: يملأ الصفحة الرئيسية، يبني «الرحلة»، ثم يشغّل الوحدات.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, el, icon, rand, progress, on, toast, Router, store } = HB;
  const C = window.HB_CONTENT;
  const CFG = window.HB_CONFIG;

  /* ---------------------- الصفحة الرئيسية ---------------------- */
  function fillHero() {
    const h = C.hero;
    $('#hero-kicker').textContent = h.kicker;
    $('#hero-name').textContent = h.name;
    $('#hero-greeting').textContent = h.greeting;
    $('#hero-body').textContent = h.body;
    $('#hero-signature').textContent = h.signature;
    $$('.sig-name').forEach((n) => { n.textContent = h.signature; });
    const age = $('#hero-age');
    age.textContent = '';
    String(h.age).split('').forEach((d) => age.append(el('span', { class: 'digit' }, el('i', { class: 'mini-flame', 'aria-hidden': 'true' }), d)));
    const tw = $('.hero-twinkles');
    for (let i = 0; i < 30; i++) {
      const s = document.createElement('i');
      s.style.left = rand(4, 96).toFixed(1) + '%'; s.style.top = rand(4, 70).toFixed(1) + '%';
      s.style.setProperty('--d', rand(2.2, 5).toFixed(1) + 's'); s.style.setProperty('--dl', (-rand(0, 5)).toFixed(1) + 's');
      tw.append(s);
    }
  }

  /* ---------------------- عدّاد «عرفتك هادي» ---------------------- */
  function initSince() {
    const raw = CFG.friendshipStart;
    if (!raw) return;                                   // غير مضبوط: يبقى مخفياً
    const from = new Date(raw + 'T00:00:00');
    if (isNaN(from.getTime()) || from.getTime() > Date.now()) { console.warn('[config] friendshipStart غير صالح أو في المستقبل'); return; }
    const render = () => {
      const to = new Date();
      let y = to.getFullYear() - from.getFullYear();
      let m = to.getMonth() - from.getMonth();
      let d = to.getDate() - from.getDate();
      if (d < 0) { m--; d += new Date(to.getFullYear(), to.getMonth(), 0).getDate(); }
      if (m < 0) { y--; m += 12; }
      const parts = [];
      if (y) parts.push(y + (y === 1 ? ' سنة' : y === 2 ? ' سنتين' : y <= 10 ? ' سنين' : ' سنة'));
      if (m) parts.push(m + (m <= 10 ? ' شهور' : ' شهر'));
      parts.push(d + ' يوم');
      $('#since-value').textContent = parts.join(' و ') + ' ❤️';
    };
    render();
    $('#since').hidden = false;
    setInterval(render, 60 * 1000);
  }

  /* ---------------------- الرحلة (المحطات) ---------------------- */
  const STOPS = [
    { key: 'letters',  href: '#/letters',        title: 'كلام من القلب',    sub: 'رسائل كتبتها ليك، افتحيها وحدة بوحدة' },
    { key: 'moods',    href: '#/letters/moods',  title: 'افتحي عندما…',     sub: 'رسائل حسب الحالة: حزن، فرح، غضب، وتشجيع' },
    { key: 'voices',   href: '#/voices',         title: 'بصوت القلب',       sub: 'اسمعي القصيدة والرسالة وتابعي الكلمات' },
    { key: 'vault',    href: '#/letters/vault',  title: 'الصندوق السري',    sub: 'محتاج كود.. واش كتعرفيه؟' },
    { key: 'birthday', href: '#/birthday',       title: 'ميلادك',           sub: C.hero.age + ' شمعة كتسناك' },
    { key: 'memories', href: '#/memories',       title: 'كبسولة الذكريات',  sub: 'صور كتعبّر على صداقتنا وأخوتنا' },
  ];

  function buildTrail() {
    const host = $('#trail-list');
    host.textContent = '';
    STOPS.forEach((s) => {
      const lamp = icon('lantern-mini', 'lamp');
      const a = el('a', { class: 'stop reveal', href: s.href, 'data-key': s.key },
        el('span', { class: 'stop-badge', 'aria-hidden': 'true' }, lamp),
        el('span', { class: 'stop-body' }, el('strong', null, s.title), el('small', null, s.sub)),
        icon('i-next', 'icon stop-go'));
      host.append(el('li', null, a));
    });
    updateTrail(false);
  }

  function updateTrail(announce) {
    const p = progress.get();
    let lit = 0;
    $$('.stop[data-key]').forEach((a) => {
      const on_ = !!p[a.dataset.key];
      a.classList.toggle('is-lit', on_);
      if (on_) lit++;
    });
    const total = STOPS.length;
    $('#trail-count').textContent = lit + '/' + total;
    $('#trail-list').style.setProperty('--trail-p', (lit / total).toFixed(3));
    if (announce && lit === total && !store.get('trailDone', false)) {
      store.set('trailDone', true);
      toast('كملتي الرحلة 🌟 الله يخلينا لبعضياتنا.', { icon: 'i-spark', ms: 5000 });
    }
  }

  /* ---------------------- التشغيل ---------------------- */
  function boot() {
    HB.theme.init();
    HB.Modal.init();
    fillHero();
    initSince();
    buildTrail();
    HB.audio.init();
    HB.stars.init();
    HB.letters.init();
    HB.voices.init();
    HB.birthday.init();
    HB.memories.init();
    HB.talk.init();
    on('progress', () => updateTrail(true));
    HB.initTapSparks();

    // رابط مباشر لصفحة غير الرئيسية: لا افتتاحية
    const deep = /^#\/(letters|voices|birthday|memories|talk)/.test(location.hash);
    HB.intro.init(deep);
    Router.init();
    HB.observeReveals(document);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.HB = window.HB || {});
