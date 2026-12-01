/* ==========================================================================
   letters.js — صفحة الرسائل: رسائل القلب، «افتحي عندما…»، والصندوق السري.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, el, icon, store, session, progress, Modal, Router, reduceMotion, normalizeCode } = HB;
  const C = window.HB_CONTENT;
  const CFG = window.HB_CONFIG;

  const TABS = ['letters', 'moods', 'vault'];
  let currentTab = null;

  /* ============================ التبويبات ============================ */
  function selectTab(name, replaceHash) {
    if (!TABS.includes(name)) name = 'letters';
    TABS.forEach((t) => {
      const sel = t === name;
      const tab = $('#tab-' + t), panel = $('#panel-' + t);
      tab.setAttribute('aria-selected', String(sel));
      tab.tabIndex = sel ? 0 : -1;
      panel.hidden = !sel;
    });
    if (replaceHash && currentTab !== name) {
      try { history.replaceState(history.state, '', '#/letters' + (name === 'letters' ? '' : '/' + name)); } catch (e) { /* ignore */ }
    }
    currentTab = name;
    HB.observeReveals($('#panel-' + name));
    if (name === 'vault') {
      if (session.get('vaultOpen', false)) showVaultOpen(true);
      else setTimeout(() => { const i = $('#vault-input'); if (i && !$('#panel-vault').hidden && matchMedia('(hover: hover)').matches) i.focus({ preventScroll: true }); }, 250);
    }
  }

  function initTabs() {
    const tabs = TABS.map((t) => $('#tab-' + t));
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectTab(tab.dataset.tab, true));
      tab.addEventListener('keydown', (e) => {
        // الاتجاه RTL: السهم الأيسر = التبويب التالي بصرياً
        let j = null;
        if (e.key === 'ArrowLeft') j = (i + 1) % tabs.length;
        else if (e.key === 'ArrowRight') j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = tabs.length - 1;
        if (j == null) return;
        e.preventDefault(); selectTab(tabs[j].dataset.tab, true); tabs[j].focus();
      });
    });
  }

  /* ============================ رسائل القلب ============================ */
  const readIds = () => store.get('lettersRead', []);

  function updateLettersProgress() {
    $('#letters-progress').textContent = readIds().length + ' من ' + C.letters.length;
  }

  function buildLetters() {
    const host = $('#letters-list');
    host.textContent = '';
    const read = readIds();
    C.letters.forEach((L, i) => {
      const bodyId = 'letter-body-' + L.id;
      const isRead = read.includes(L.id);
      const head = el('button', { class: 'letter-head', type: 'button', 'aria-expanded': 'false', 'aria-controls': bodyId },
        el('span', { class: 'seal', 'aria-hidden': 'true' }, L.emoji),
        el('span', { class: 'letter-title' },
          el('strong', null, L.title, L.tag ? el('span', { class: 'tag' }, L.tag) : null),
          el('small', null, isRead ? 'قريتيها ✓' : 'اضغطي باش تفتحي الرسالة')),
        icon('i-down', 'icon letter-chev'));
      const paper = el('div', { class: 'paper' }, el('p', null, L.text));
      if (L.seal) paper.append(el('span', { class: 'stamp' }, L.seal));
      const body = el('div', { class: 'letter-body', id: bodyId, role: 'region', 'aria-label': L.title },
        el('div', { class: 'letter-inner' }, paper));
      body.inert = true;
      const card = el('article', { class: 'letter reveal', 'data-open': 'false', 'data-read': String(isRead), 'data-id': L.id }, head, body);
      head.addEventListener('click', () => toggleLetter(card, L));
      host.append(card);
    });
    updateLettersProgress();
  }

  function toggleLetter(card, L) {
    const open = card.dataset.open !== 'true';
    card.dataset.open = String(open);
    $('.letter-head', card).setAttribute('aria-expanded', String(open));
    $('.letter-body', card).inert = !open;
    if (!open) return;
    if (card.dataset.read !== 'true') {
      card.dataset.read = 'true';
      const r = readIds(); if (!r.includes(L.id)) { r.push(L.id); store.set('lettersRead', r); }
      $('small', card).textContent = 'قريتيها ✓';
      updateLettersProgress();
      progress.mark('letters');
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* ignore */ } }
    }
    // نتأكد أن الرسالة المفتوحة ظاهرة بالكامل
    setTimeout(() => {
      const rc = card.getBoundingClientRect();
      const dockTop = innerHeight - 92;
      if (rc.top < 70 || rc.bottom > dockTop) {
        window.scrollTo({ top: window.scrollY + rc.top - 76, behavior: reduceMotion() ? 'auto' : 'smooth' });
      }
    }, 420);
  }

  /* ============================ افتحي عندما… ============================ */
  const sheet = { timers: [], token: 0 };
  const moodsRead = () => store.get('moodsRead', []);

  function buildMoods() {
    const host = $('#moods-grid');
    host.textContent = '';
    const read = moodsRead();
    C.moods.forEach((m) => {
      const b = el('button', { class: 'mood' + (read.includes(m.id) ? ' is-read' : ''), type: 'button', 'data-tone': m.tone, 'data-id': m.id },
        el('span', { class: 'mood-icon', 'aria-hidden': 'true' }, icon(m.icon)),
        el('span', { class: 'mood-label' }, m.label));
      b.addEventListener('click', () => openMood(m, b));
      host.append(b);
    });
  }

  function clearSheetTimers() { sheet.timers.forEach(clearTimeout); sheet.timers = []; }

  function openMood(m, tile) {
    const token = ++sheet.token;
    const stage = $('#mood-stage'), env = $('#envelope');
    const wasRead = moodsRead().includes(m.id);
    $('#sheet-title').textContent = m.label;
    $('#sheet-text').textContent = m.text;
    $('#sheet-icon use').setAttribute('href', '#' + m.icon);
    env.dataset.tone = m.tone;
    env.classList.remove('is-open');
    stage.dataset.state = (wasRead || reduceMotion()) ? 'read' : 'closed';
    clearSheetTimers();
    Modal.open($('#sheet'), { focus: '.sheet-close', onClose: clearSheetTimers });

    const markRead = () => {
      if (token !== sheet.token) return;
      const r = moodsRead(); if (!r.includes(m.id)) { r.push(m.id); store.set('moodsRead', r); }
      tile.classList.add('is-read');
      progress.mark('moods');
    };
    if (stage.dataset.state === 'read') { markRead(); return; }
    sheet.timers.push(setTimeout(() => { if (token === sheet.token) env.classList.add('is-open'); }, 450));
    sheet.timers.push(setTimeout(() => { if (token === sheet.token) { stage.dataset.state = 'read'; markRead(); } }, 1750));
  }

  /* ============================ الصندوق السري ============================ */
  function renderVaultCards() {
    const host = $('#vault-cards');
    host.textContent = '';
    C.vault.cards.forEach((c, i) => {
      const card = el('article', { class: 'secret secret-' + c.kind, style: '--i:' + i },
        c.title ? el('h4', null, c.title) : null, el('p', null, c.text));
      host.append(card);
    });
  }

  function showVaultOpen(instant) {
    $('#vault-form').hidden = true;
    $('#vault-open').hidden = false;
    if (instant) $$('.secret').forEach((s) => { s.style.animation = 'none'; s.style.opacity = '1'; });
  }

  function initVault() {
    $('#vault-prompt').textContent = C.vault.prompt;
    $('#vault-title').textContent = C.vault.title;
    renderVaultCards();
    const form = $('#vault-form'), input = $('#vault-input'), err = $('#vault-error'), hint = $('#vault-hint');
    const codes = CFG.vaultCodes.map(normalizeCode);
    let fails = 0;
    input.addEventListener('input', () => { err.hidden = true; input.classList.remove('is-invalid'); input.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = normalizeCode(input.value);
      if (v && codes.includes(v)) {
        const ic = $('#vault-icon');
        ic.classList.add('is-opening');
        ic.querySelector('use').setAttribute('href', '#i-unlock');
        progress.mark('vault');
        session.set('vaultOpen', true);
        if (navigator.vibrate) { try { navigator.vibrate([15, 30, 15]); } catch (x) { /* ignore */ } }
        setTimeout(() => {
          showVaultOpen(false);
          $('#vault-open').scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'auto' : 'smooth' });
        }, reduceMotion() ? 0 : 800);
      } else {
        fails++;
        err.textContent = C.vault.wrong; err.hidden = false;
        input.classList.add('is-invalid'); input.setAttribute('aria-invalid', 'true');
        if (fails >= 2) hint.textContent = C.vault.hint;
        form.classList.remove('is-shaking'); void form.offsetWidth; form.classList.add('is-shaking');
        input.focus();
      }
    });
  }

  /* ============================ تسجيل الصفحة ============================ */
  HB.letters = {
    init() {
      initTabs(); buildLetters(); buildMoods(); initVault();
      Router.register('letters', {
        enter(sub) { selectTab(sub, false); },
        leave() { Modal.closeAllSilently(); },
      });
    },
  };
})(window.HB = window.HB || {});
