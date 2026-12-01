/* ==========================================================================
   voices.js — رسائل بصوت القلب: النص مرئي دائماً، وكلماته تضيء مع التسجيل
   (متزامنة مع الزمن الفعلي للصوت، لا بسرعة ثابتة كما في النسخة القديمة).
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, el, icon, on, progress, Router, fmtTime } = HB;
  const C = window.HB_CONTENT;
  const cards = {};
  let built = false;

  function buildCard(v) {
    // تقسيم النص إلى كلمات مع وزن كل كلمة بعدد أحرفها ليتزامن الإضاءة مع الصوت
    const words = [];
    const lines = v.text.map((line) => {
      const lineEl = el('span', { class: 'vline' });
      line.split(/\s+/).filter(Boolean).forEach((w, i, arr) => {
        const s = el('span', { class: 'w' }, w);
        words.push({ node: s, weight: w.length + 1 });
        lineEl.append(s);
        if (i < arr.length - 1) lineEl.append(' ');
      });
      return lineEl;
    });
    const sum = words.reduce((a, w) => a + w.weight, 0);
    let acc = 0;
    words.forEach((w) => { w.start = acc / sum; acc += w.weight; });

    const playBtn = el('button', { class: 'play-btn', type: 'button', 'aria-label': 'تشغيل: ' + v.title }, icon('i-play'));
    const seek = el('input', { class: 'seek', type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'موضع التسجيل' });
    const curEl = el('span', null, '0:00'), durEl = el('span', null, '--:--');
    const note = el('p', { class: 'voice-note', hidden: true });
    const card = el('article', { class: 'card voice is-idle reveal', 'data-id': v.id },
      el('div', { class: 'voice-head' },
        el('span', { class: 'voice-icon', 'aria-hidden': 'true' }, icon(v.icon)),
        el('h3', { class: 'voice-title' }, v.title),
        el('span', { class: 'eq', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'), el('i'), el('i'))),
      el('div', { class: 'player' }, playBtn, el('div', { class: 'seek-wrap' }, seek, el('div', { class: 'time' }, curEl, durEl))),
      note,
      el('div', { class: 'vtext' }, lines));

    const ui = { v, card, words, playBtn, seek, curEl, durEl, note, lit: 0, cur: null, raf: 0, a: null };
    cards[v.id] = ui;
    return ui;
  }

  function setLit(ui, n) {
    n = Math.max(0, Math.min(ui.words.length, n));
    if (n > ui.lit) for (let i = ui.lit; i < n; i++) ui.words[i].node.classList.add('on');
    else if (n < ui.lit) for (let i = n; i < ui.lit; i++) ui.words[i].node.classList.remove('on');
    ui.lit = n;
    if (ui.cur) ui.cur.classList.remove('cur');
    ui.cur = n > 0 && n < ui.words.length ? ui.words[n - 1].node : null;
    if (ui.cur) ui.cur.classList.add('cur');
  }

  function litFor(ui, p) {
    let n = 0;
    const q = p + 0.012;
    while (n < ui.words.length && ui.words[n].start <= q) n++;
    return n;
  }

  function paint(ui) {
    const a = ui.a;
    const dur = a.duration;
    const t = a.currentTime || 0;
    const p = isFinite(dur) && dur > 0 ? Math.min(1, t / dur) : 0;
    ui.curEl.textContent = fmtTime(t);
    ui.seek.value = String(Math.round(p * 1000));
    ui.seek.style.setProperty('--p', (p * 100).toFixed(1) + '%');
    return p;
  }

  function loop(ui) {
    cancelAnimationFrame(ui.raf);
    const step = () => {
      const p = paint(ui);
      setLit(ui, litFor(ui, p));
      if (!ui.a.paused && !ui.a.ended) ui.raf = requestAnimationFrame(step);
    };
    ui.raf = requestAnimationFrame(step);
  }

  function setState(ui, s) {
    ['is-idle', 'is-playing', 'is-paused', 'is-done', 'is-unavailable'].forEach((c) => ui.card.classList.remove(c));
    ui.card.classList.add('is-' + s);
    const playing = s === 'playing';
    ui.playBtn.replaceChildren(icon(playing ? 'i-pause' : 'i-play'));
    ui.playBtn.setAttribute('aria-label', (playing ? 'إيقاف مؤقت: ' : s === 'done' ? 'إعادة التشغيل: ' : 'تشغيل: ') + ui.v.title);
  }

  function markUnavailable(ui) {
    setState(ui, 'unavailable');
    ui.playBtn.disabled = true; ui.seek.disabled = true;
    ui.durEl.textContent = '--:--';
    ui.note.textContent = 'التسجيل الصوتي غير متوفر حالياً، لكن الكلمات كاملة هنا 💌';
    ui.note.hidden = false;
    setLit(ui, ui.words.length);
  }

  function wire(ui) {
    const a = HB.audio.voice(ui.v.id);
    ui.a = a;
    a.addEventListener('loadedmetadata', () => { ui.durEl.textContent = fmtTime(a.duration); });
    a.addEventListener('play', () => { setState(ui, 'playing'); loop(ui); progress.mark('voices'); });
    a.addEventListener('pause', () => {
      cancelAnimationFrame(ui.raf);
      if (!a.ended && a.currentTime > 0) setState(ui, 'paused');
    });
    a.addEventListener('seeked', () => { const p = paint(ui); setLit(ui, litFor(ui, p)); });
    a.addEventListener('ended', () => {
      cancelAnimationFrame(ui.raf);
      setState(ui, 'done'); setLit(ui, ui.words.length);
      ui.seek.value = '1000'; ui.seek.style.setProperty('--p', '100%'); ui.curEl.textContent = fmtTime(a.duration);
    });
    ui.playBtn.addEventListener('click', async () => {
      if (!a.paused && !a.ended) { HB.audio.pauseVoice(ui.v.id); return; }
      if (a.ended || ui.card.classList.contains('is-done')) { setLit(ui, 0); }
      const ok = await HB.audio.playVoice(ui.v.id);
      if (!ok && a._failed) markUnavailable(ui);
    });
    ui.seek.addEventListener('input', () => {
      const d = a.duration;
      if (!isFinite(d) || !d) return;
      a.currentTime = (Number(ui.seek.value) / 1000) * d;
      const p = paint(ui);
      setLit(ui, litFor(ui, p));
      if (ui.card.classList.contains('is-idle') || ui.card.classList.contains('is-done')) setState(ui, 'paused');
    });
    if (a._failed || a.error) markUnavailable(ui);
    if (isFinite(a.duration) && a.duration) ui.durEl.textContent = fmtTime(a.duration);
  }

  function resetAll() {
    Object.values(cards).forEach((ui) => {
      cancelAnimationFrame(ui.raf);
      if (ui.card.classList.contains('is-unavailable')) return;
      setState(ui, 'idle'); setLit(ui, 0);
      ui.seek.value = '0'; ui.seek.style.setProperty('--p', '0%'); ui.curEl.textContent = '0:00';
      ui.words.forEach((w) => w.node.classList.remove('on', 'cur'));
    });
  }

  HB.voices = {
    init() {
      const host = $('#voices-list');
      Router.register('voices', {
        enter() {
          if (built) return;
          built = true;
          C.voices.forEach((v) => host.append(buildCard(v).card));
          Object.values(cards).forEach(wire);
          HB.observeReveals(host);
        },
        leave() { HB.audio.stopVoices(); resetAll(); },
      });
      on('voice:error', (id) => { if (cards[id]) markUnavailable(cards[id]); });
      on('voice:stopped', resetAll);
    },
  };
})(window.HB = window.HB || {});
