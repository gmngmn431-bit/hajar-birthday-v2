/* ==========================================================================
   core.js — أدوات أساسية: تخزين آمن، أحداث، ثيم، إشعارات، نوافذ، تنقل.
   كل الوحدات تتشارك المساحة window.HB.
   ========================================================================== */
(function (HB) {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  /** إنشاء عنصر DOM بسرعة: el('div', {class:'x', onclick:fn}, child1, 'text') */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(n.dataset, v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c)); });
    return n;
  }
  /** أيقونة من الـ sprite */
  function icon(id, cls) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls || 'icon');
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + id);
    s.appendChild(u);
    return s;
  }

  /* ---------- تخزين آمن (قد يفشل في الوضع الخاص) ---------- */
  const memory = {};
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem('hb:' + k); return v === null ? (k in memory ? memory[k] : d) : JSON.parse(v); }
      catch (e) { return k in memory ? memory[k] : d; }
    },
    set(k, v) { memory[k] = v; try { localStorage.setItem('hb:' + k, JSON.stringify(v)); } catch (e) { /* يبقى في الذاكرة */ } },
  };
  const session = {
    get(k, d) {
      try { const v = sessionStorage.getItem('hb:' + k); return v === null ? (('s:' + k) in memory ? memory['s:' + k] : d) : JSON.parse(v); }
      catch (e) { return ('s:' + k) in memory ? memory['s:' + k] : d; }
    },
    set(k, v) { memory['s:' + k] = v; try { sessionStorage.setItem('hb:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };

  /* ---------- ناقل أحداث بسيط ---------- */
  const bus = {};
  const on = (ev, fn) => { (bus[ev] = bus[ev] || []).push(fn); };
  const emit = (ev, data) => { (bus[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); };

  /* ---------- الرحلة: ما فُتح وما لم يُفتح ---------- */
  const progress = {
    get() { return store.get('progress', {}); },
    has(k) { return !!this.get()[k]; },
    mark(k) {
      const p = this.get();
      if (p[k]) return;
      p[k] = Date.now(); store.set('progress', p); emit('progress', k);
    },
  };

  /* ---------- الثيم (فاتح / مظلم) ---------- */
  const theme = {
    get() { return document.documentElement.getAttribute('data-theme') || 'light'; },
    set(t, persist) {
      document.documentElement.setAttribute('data-theme', t);
      const meta = $('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t === 'dark' ? '#0a0f2e' : '#f6eddc');
      const btn = $('#theme-btn');
      if (btn) {
        btn.querySelector('use').setAttribute('href', t === 'dark' ? '#i-sun' : '#i-moon');
        btn.setAttribute('aria-label', t === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع المظلم');
        btn.title = btn.getAttribute('aria-label');
      }
      if (persist) store.set('theme', t);
      emit('theme', t);
    },
    toggle() { this.set(this.get() === 'dark' ? 'light' : 'dark', true); },
    init() {
      this.set(this.get(), false);
      $('#theme-btn').addEventListener('click', () => this.toggle());
      // تتبّع تغيّر إعداد النظام فقط إن لم تختر هاجر وضعاً بنفسها
      if (window.matchMedia) {
        const mq = matchMedia('(prefers-color-scheme: dark)');
        const h = (e) => { if (store.get('theme', null) == null) this.set(e.matches ? 'dark' : 'light', false); };
        (mq.addEventListener ? mq.addEventListener('change', h) : mq.addListener && mq.addListener(h));
      }
    },
  };

  /* ---------- إشعارات قصيرة ---------- */
  function toast(message, opts) {
    opts = opts || {};
    const host = $('#toasts');
    const node = el('div', { class: 'toast' + (opts.cls ? ' ' + opts.cls : ''), role: 'status' });
    if (opts.icon) node.append(icon(opts.icon));
    const body = el('div', null);
    if (opts.quote) { body.append(el('q', null, message)); if (opts.small) body.append(el('small', null, opts.small)); }
    else body.textContent = message;
    node.append(body);
    host.append(node);
    while (host.children.length > 3) host.firstChild.remove();
    const ms = opts.ms || 3600;
    let done = false;
    const close = () => {
      if (done) return; done = true;
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 380);
    };
    node.addEventListener('click', close);
    setTimeout(close, ms);
    return close;
  }

  /* ---------- النوافذ: تُغلق بزر الرجوع في الهاتف أيضاً ---------- */
  const modals = [];
  const FOCUSABLE = 'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';
  const Modal = {
    open(node, opts) {
      if (!node || modals.some((m) => m.node === node)) return;
      opts = opts || {};
      const entry = { node, returnTo: document.activeElement, onClose: opts.onClose };
      modals.push(entry);
      node.hidden = false;
      document.body.style.overflow = 'hidden';
      // نحوّل زر الرجوع إلى إغلاق النافذة بدل مغادرة الموقع
      try { history.pushState({ hbModal: modals.length }, ''); } catch (e) { entry.noHistory = true; }
      const first = opts.focus ? $(opts.focus, node) : $('[data-close]', node) || $(FOCUSABLE, node);
      requestAnimationFrame(() => first && first.focus({ preventScroll: true }));
      if (opts.onOpen) opts.onOpen();
    },
    /** إغلاق من الواجهة: نرجع في السجل فيُغلق عبر popstate */
    close(node) {
      const top = modals[modals.length - 1];
      if (!top) return;
      if (node && top.node !== node) { this._finish(modals.findIndex((m) => m.node === node)); return; }
      if (top.noHistory) this._finish(modals.length - 1);
      else history.back();
    },
    closeAllSilently() { while (modals.length) this._finish(modals.length - 1); },
    isOpen() { return modals.length > 0; },
    _finish(i) {
      if (i < 0) return;
      const [m] = modals.splice(i, 1);
      m.node.hidden = true;
      if (!modals.length) document.body.style.overflow = '';
      if (m.onClose) m.onClose();
      if (m.returnTo && document.contains(m.returnTo)) m.returnTo.focus({ preventScroll: true });
    },
    init() {
      window.addEventListener('popstate', () => { if (modals.length) this._finish(modals.length - 1); });
      document.addEventListener('click', (e) => {
        const c = e.target.closest('[data-close]');
        if (!c) return;
        const ov = c.closest('.overlay');
        if (ov) this.close(ov);
      });
      document.addEventListener('keydown', (e) => {
        if (!modals.length) return;
        const top = modals[modals.length - 1];
        if (e.key === 'Escape') { e.preventDefault(); this.close(top.node); return; }
        if (e.key === 'Tab') { // حبس التركيز داخل النافذة
          const items = $$(FOCUSABLE, top.node).filter((n) => n.offsetParent !== null);
          if (!items.length) return;
          const a = items[0], z = items[items.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
          else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
      });
    },
  };

  /* ---------- التنقل بين الصفحات (hash) ---------- */
  const PAGES = ['home', 'letters', 'voices', 'birthday', 'memories', 'talk'];
  const handlers = {};
  let current = null;
  const Router = {
    parse() {
      const parts = location.hash.replace(/^#\/?/, '').split('/');
      const page = PAGES.includes(parts[0]) ? parts[0] : 'home';
      return { page, sub: parts[1] || '', valid: PAGES.includes(parts[0]) };
    },
    go(path) { location.hash = '#/' + path; },
    current() { return current; },
    register(page, h) { handlers[page] = h; },
    render() {
      const { page, sub, valid } = this.parse();
      if (location.hash && !valid) { try { history.replaceState(history.state, '', '#/home'); } catch (e) { /* ignore */ } }   // رابط غير معروف → الرئيسية
      const changed = current !== page;
      if (modals.length) Modal.closeAllSilently();
      if (changed) {
        if (current && handlers[current] && handlers[current].leave) handlers[current].leave();
        $$('.page').forEach((p) => { p.hidden = p.dataset.page !== page; p.classList.remove('is-entering'); });
        const pg = $('#page-' + page);
        void pg.offsetWidth;
        if (!reduceMotion()) pg.classList.add('is-entering');
        window.scrollTo(0, 0);
        current = page;
        $$('.dock-item').forEach((a) => {
          const on_ = a.dataset.nav === page;
          a.classList.toggle('is-active', on_);
          if (on_) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
        document.title = (({ home: 'إلى أختي هاجر', letters: 'كلام من القلب', voices: 'رسائل بصوت القلب', birthday: 'ميلادك السعيد', memories: 'كبسولة الذكريات', talk: 'هضري معايا' })[page]) + ' · 23';
        requestAnimationFrame(() => observeReveals(pg));
      }
      if (handlers[page] && handlers[page].enter) handlers[page].enter(sub, changed);
      emit('route', { page, sub, changed });
    },
    init() {
      window.addEventListener('hashchange', () => this.render());
      $$('.dock-item').forEach((a) => a.addEventListener('click', (e) => {
        // الضغط على الصفحة الحالية يرجع لأعلى الصفحة بدل ألا يفعل شيئاً
        if (a.dataset.nav === current) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); }
      }));
      this.render();
    },
  };

  /* ---------- ظهور تدريجي عند التمرير ---------- */
  let io = null;
  function observeReveals(root) {
    const nodes = $$('.reveal:not(.in)', root || document);
    if (!('IntersectionObserver' in window) || reduceMotion()) { nodes.forEach((n) => n.classList.add('in')); return; }
    io = io || new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    nodes.forEach((n, i) => { n.style.transitionDelay = Math.min(i * 60, 240) + 'ms'; io.observe(n); });
  }

  /* ---------- لمعة صغيرة عند اللمس (بدل قلوب النسخة القديمة التي لم تكن تظهر) ---------- */
  function initTapSparks() {
    if (reduceMotion()) return;
    let last = 0, live = 0;
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (document.body.classList.contains('is-intro')) return;
      if (e.target.closest('input, textarea, canvas, .lb-dialog, .star-spot, .blow-btn, .seek')) return;
      const now = performance.now();
      if (now - last < 160 || live > 10) return;
      last = now; live++;
      const s = icon('i-spark', 'tap-spark');
      s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
      document.body.append(s);
      setTimeout(() => { s.remove(); live--; }, 820);
    }, { passive: true });
  }

  /* ---------- أدوات صغيرة ---------- */
  const fmtTime = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  };
  /** تطبيع نص الكود: حروف صغيرة، حذف التشكيل والمسافات، توحيد الألف والهاء */
  const normalizeCode = (s) => String(s || '').toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, '').trim();

  Object.assign(HB, {
    $, $$, el, icon, sleep, rand, reduceMotion, store, session, on, emit,
    progress, theme, toast, Modal, Router, observeReveals, initTapSparks, fmtTime, normalizeCode,
  });
})(window.HB = window.HB || {});
