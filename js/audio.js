/* ==========================================================================
   audio.js — مدير صوت واحد: لا يعمل أكثر من تسجيل في نفس الوقت.
   - موسيقى الخلفية (أغنية الميلاد) بدخول/خروج تدريجي.
   - التسجيلات الصوتية توقف الموسيقى مؤقتاً ثم تعيدها عند انتهائها.
   - إذا كان الملف مفقوداً أو غير مدعوم لا نُوهم أحداً بأنه يعمل.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, store, toast, emit } = HB;
  const cfg = window.HB_CONFIG.music;
  const content = window.HB_CONTENT;

  const song = new Audio();
  song.loop = true;
  song.preload = 'none';
  song.src = content.song.src;
  song.volume = 0;

  let songFailed = false;
  const intent = { song: false };            // هل نريد الموسيقى تعمل الآن؟
  const resume = { song: false, hidden: false };
  const voices = {};
  let active = null;                         // معرّف التسجيل الجاري

  const clamp = (v) => Math.max(0, Math.min(1, v));

  function fade(a, to, ms) {
    const id = (a._fade = (a._fade || 0) + 1);
    const from = a.volume, t0 = performance.now();
    return new Promise((resolve) => {
      (function step(now) {
        if (a._fade !== id) return resolve();
        const k = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
        a.volume = clamp(from + (to - from) * k);
        if (k < 1) requestAnimationFrame(step); else resolve();
      })(t0);
      // إن كان التبويب مخفياً فلن ينفّذ المتصفح requestAnimationFrame
      setTimeout(() => { if (a._fade === id) { a.volume = clamp(to); resolve(); } }, ms + 120);
    });
  }

  function updateButton() {
    const btn = $('#sound-btn');
    if (!btn) return;
    const playing = !song.paused && intent.song;
    btn.setAttribute('aria-pressed', String(playing));
    btn.setAttribute('aria-label', playing ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى');
    btn.title = btn.getAttribute('aria-label');
    btn.querySelector('use').setAttribute('href', playing ? '#i-sound' : '#i-sound-off');
    emit('audio:song', playing);
  }

  /** يُستدعى داخل حدث لمس لفتح قفل التشغيل في iOS/Safari */
  function unlock() {
    if (songFailed || !song.paused) return;
    try {
      song.muted = true;
      const p = song.play();
      if (p && p.then) p.then(() => {
        if (!intent.song) { song.pause(); song.currentTime = 0; }
        song.muted = false;
      }).catch(() => { song.muted = false; });
    } catch (e) { song.muted = false; }
  }

  async function playSong(opts) {
    opts = opts || {};
    if (songFailed) { toast('ملف الموسيقى غير متوفر حالياً 😔', { ms: 3000 }); return false; }
    intent.song = true;
    song.muted = false;
    try {
      if (opts.fromStart) song.currentTime = 0;
      if (song.paused) song.volume = 0;
      await song.play();
      fade(song, cfg.volume, cfg.fadeMs);
      updateButton();
      return true;
    } catch (e) {
      intent.song = false;
      if (e && e.name === 'NotAllowedError') toast('اضغطي على زر الصوت 🔊 لتشغيل الموسيقى', { ms: 3200 });
      else if (!songFailed) toast('تعذّر تشغيل الموسيقى على هذا المتصفح.', { ms: 3200 });
      updateButton();
      return false;
    }
  }

  async function pauseSong(ms) {
    intent.song = false;
    updateButton();
    await fade(song, 0, ms == null ? cfg.fadeMs * 0.6 : ms);
    if (!intent.song) song.pause();
  }

  function stopVoicesSilently() {
    Object.keys(voices).forEach((k) => { voices[k].pause(); });
    active = null;
  }

  async function toggleSong() {
    if (active) { stopVoicesSilently(); resume.song = false; emit('voice:stopped'); }
    if (!song.paused && intent.song) { await pauseSong(); store.set('musicPref', false); }
    else { const ok = await playSong(); if (ok) store.set('musicPref', true); }
  }

  /* ---------- التسجيلات الصوتية ---------- */
  function voice(id) {
    if (voices[id]) return voices[id];
    const meta = content.voices.find((v) => v.id === id);
    const a = new Audio();
    a.preload = 'metadata';
    a.src = meta.src;
    a._failed = false;
    a.addEventListener('error', () => { a._failed = true; emit('voice:error', id); });
    a.addEventListener('ended', () => {
      if (active === id) active = null;
      emit('voice:ended', id);
      if (resume.song) { resume.song = false; playSong(); }
    });
    voices[id] = a;
    return a;
  }

  async function playVoice(id) {
    const a = voice(id);
    if (a._failed) return false;
    Object.keys(voices).forEach((k) => { if (k !== id) voices[k].pause(); });
    if (!active && !song.paused && intent.song) resume.song = true;
    active = id;
    if (a.ended) a.currentTime = 0;
    try {
      await a.play();
      if (resume.song) pauseSong(350);
      return true;
    } catch (e) {
      if (active === id) active = null;
      if (!a._failed) toast('تعذّر تشغيل التسجيل. جربي مرة أخرى.', { ms: 3000 });
      return false;
    }
  }

  function pauseVoice(id) { const a = voices[id]; if (a) a.pause(); }

  /** إيقاف كل التسجيلات (عند مغادرة الصفحة) وإعادة الموسيقى إن كانت تعمل قبلها */
  function stopVoices() {
    const had = active;
    Object.keys(voices).forEach((k) => { voices[k].pause(); voices[k].currentTime = 0; });
    active = null;
    if (had) emit('voice:stopped');
    if (resume.song) { resume.song = false; playSong(); }
  }

  /* ---------- أخطاء الملفات ---------- */
  song.addEventListener('error', () => { songFailed = true; intent.song = false; updateButton(); });
  song.addEventListener('play', updateButton);
  song.addEventListener('pause', updateButton);

  /* ---------- لا نُبقي الصوت يعمل عندما يغادر التبويب ---------- */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!song.paused && intent.song) { resume.hidden = true; song.pause(); }
      Object.keys(voices).forEach((k) => voices[k].pause());
    } else if (resume.hidden) {
      resume.hidden = false;
      if (intent.song) song.play().catch(() => {});
    }
  });

  HB.audio = {
    init() { $('#sound-btn').addEventListener('click', toggleSong); updateButton(); },
    unlock, playSong, pauseSong, toggleSong,
    isSongPlaying: () => !song.paused && intent.song,
    songFailed: () => songFailed,
    voice, playVoice, pauseVoice, stopVoices, active: () => active,
  };
})(window.HB = window.HB || {});
