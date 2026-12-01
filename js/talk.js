/* ==========================================================================
   talk.js — «هضري معايا»: أمنية / رسالة / تسجيل صوتي → تيليجرام.
   - لا نمسح ما كتبته هاجر إلا بعد نجاح الإرسال.
   - الميكروفون يُغلق فعلياً بعد التسجيل (كان يبقى مفتوحاً في النسخة القديمة).
   - بعد التسجيل تسمع المعاينة وتقرر: إرسال أو إعادة.
   ========================================================================== */
(function (HB) {
  'use strict';
  const { $, $$, Modal, Router, progress, fmtTime } = HB;
  const T = window.HB_CONTENT.talk;
  const CFG = window.HB_CONFIG;
  const TABS = ['wish', 'msg', 'voice'];

  function selectTab(name) {
    TABS.forEach((t) => {
      const sel = t === name, tab = $('#ttab-' + t);
      tab.setAttribute('aria-selected', String(sel)); tab.tabIndex = sel ? 0 : -1;
      $('#tpanel-' + t).hidden = !sel;
    });
    if (name !== 'voice') rec.cancel();
  }

  function showAck(text) {
    $('#ack-text').textContent = text || T.ok;
    Modal.open($('#ack'), { focus: '#ack .btn' });
  }

  /* ---------------------- نص: أمنية / رسالة ---------------------- */
  function bindTextForm(kind, label) {
    const input = $('#' + kind + '-input'), btn = $('#' + kind + '-send'), err = $('#' + kind + '-error'), counter = $('#' + kind + '-counter');
    const max = CFG.maxMessageLength;
    input.maxLength = max;
    const upd = () => { counter.textContent = input.value.length + ' / ' + max; err.hidden = true; input.classList.remove('is-invalid'); };
    input.addEventListener('input', upd); upd();
    btn.addEventListener('click', async () => {
      const text = input.value.trim();
      if (!text) {
        err.textContent = kind === 'wish' ? 'شنو هي الأمنية؟ كتبيها ليا! 🌟' : 'والو مكتوب! كتبي شي حاجة.';
        err.hidden = false; input.classList.add('is-invalid'); input.focus(); return;
      }
      btn.classList.add('is-loading');
      try {
        await HB.telegram.sendText(label, text);
        input.value = ''; upd();
        progress.mark('talk');
        showAck(T.ok);
      } catch (e) {
        err.textContent = e.message || 'ما وصلاتش، عاودي جربي.'; err.hidden = false;
      } finally { btn.classList.remove('is-loading'); }
    });
  }

  /* ---------------------- تسجيل صوتي ---------------------- */
  const rec = (function () {
    let mr = null, stream = null, chunks = [], t0 = 0, timer = 0, blob = null, url = '', mime = '', stopping = false, discard = false;
    const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

    const ui = () => ({ box: $('#recorder'), btn: $('#rec-btn'), status: $('#rec-status'), time: $('#rec-time'), prev: $('#rec-preview'), audio: $('#rec-audio'), err: $('#voice-error') });
    const setState = (s, text) => {
      const u = ui(); u.box.dataset.state = s;
      if (text) u.status.textContent = text;
      u.btn.setAttribute('aria-label', s === 'recording' ? 'إيقاف التسجيل' : 'بدء التسجيل');
      u.btn.querySelector('use').setAttribute('href', s === 'recording' ? '#i-stop' : '#i-mic');
    };
    const showError = (msg) => { const u = ui(); u.err.textContent = msg; u.err.hidden = !msg; };
    const pickMime = () => {
      const list = ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
      return list.find((m) => window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    };
    const releaseStream = () => { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } };
    const clearPreview = () => {
      const u = ui();
      if (url) { URL.revokeObjectURL(url); url = ''; }
      u.audio.removeAttribute('src'); u.audio.load();
      u.prev.hidden = true; blob = null;
    };
    const tickTime = () => {
      const s = (performance.now() - t0) / 1000;
      ui().time.textContent = fmtTime(s);
      if (s >= CFG.maxRecordingSeconds) stop();
    };

    async function start() {
      const u = ui();
      showError('');
      if (!supported()) { showError('التسجيل غير مدعوم على هذا المتصفح. جربي متصفحاً آخر أو اكتبي رسالة.'); return; }
      if (window.isSecureContext === false) { showError('التسجيل كيخدم غير فـ https (رابط آمن). افتحي الموقع من الرابط الأصلي.'); return; }
      HB.audio.stopVoices();
      if (HB.audio.isSongPlaying()) HB.audio.pauseSong(200);   // حتى لا تُسجَّل الموسيقى مع الصوت
      clearPreview();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        showError(denied ? 'خاصك تعطي صلاحية الميكروفون باش تقدري تسجلي! 🎤' : 'ما لقيتش ميكروفون فهاد الجهاز.');
        return;
      }
      mime = pickMime(); chunks = []; discard = false; stopping = false;
      try { mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
      catch (e) { releaseStream(); showError('تعذّر بدء التسجيل على هذا المتصفح.'); return; }
      mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
      mr.onstop = onStop;
      mr.onerror = () => { releaseStream(); setState('idle', 'اضغطي للبدء'); showError('وقع مشكل فالتسجيل، عاودي جربي.'); };
      mr.start();
      t0 = performance.now();
      timer = setInterval(tickTime, 250);
      u.time.textContent = '0:00';
      setState('recording', 'جاري التسجيل... (اضغطي باش تحبسي)');
    }

    function stop() {
      if (!mr || mr.state === 'inactive' || stopping) return;
      stopping = true;
      clearInterval(timer);
      try { mr.stop(); } catch (e) { /* ignore */ }
    }

    function onStop() {
      clearInterval(timer);
      releaseStream();                            // إغلاق الميكروفون فعلياً
      const secs = (performance.now() - t0) / 1000;
      if (discard) { setState('idle', 'اضغطي للبدء'); return; }
      if (secs < 1 || !chunks.length) { setState('idle', 'اضغطي للبدء'); showError('التسجيل قصير بزاف، عاودي.'); return; }
      blob = new Blob(chunks, { type: (mr && mr.mimeType) || mime || 'audio/webm' });
      blob._secs = secs;
      url = URL.createObjectURL(blob);
      const u = ui();
      u.audio.src = url; u.prev.hidden = false;
      setState('ready', 'سمعي تسجيلك قبل ما تصيفطيه');
    }

    function toggle() { const s = ui().box.dataset.state; if (s === 'recording') stop(); else if (s !== 'sending') start(); }

    /** إلغاء كامل (عند مغادرة الصفحة أو تغيير التبويب) */
    function cancel() {
      const s = ui().box.dataset.state;
      if (s === 'recording') { discard = true; stop(); }
      if (s === 'ready') { clearPreview(); setState('idle', 'اضغطي للبدء'); }
      releaseStream(); showError('');
    }

    async function send() {
      if (!blob) return;
      const u = ui(), btn = $('#rec-send');
      btn.classList.add('is-loading'); showError(''); setState('sending', 'جاري الإرسال...');
      try {
        await HB.telegram.sendVoice(blob, blob._secs);
        clearPreview(); setState('idle', 'اضغطي للبدء');
        progress.mark('talk');
        showAck('الأوديو وصلني! ✅');
      } catch (e) {
        setState('ready', 'سمعي تسجيلك قبل ما تصيفطيه');
        showError(e.message || 'ما وصلاتش، عاودي جربي.');
      } finally { btn.classList.remove('is-loading'); u.btn.disabled = false; }
    }

    function init() {
      $('#rec-btn').addEventListener('click', toggle);
      $('#rec-send').addEventListener('click', send);
      $('#rec-discard').addEventListener('click', () => { clearPreview(); setState('idle', 'اضغطي للبدء'); showError(''); });
      if (!supported()) { $('#rec-status').textContent = 'التسجيل غير مدعوم على هذا المتصفح'; $('#rec-btn').disabled = true; }
    }
    return { init, cancel };
  })();

  HB.talk = {
    showAck,
    init() {
      $('#talk-title').textContent = T.title;
      $('#talk-intro').textContent = T.intro;
      $('#wish-label').textContent = T.wishLabel;
      $('#wish-input').placeholder = T.wishPlaceholder;
      $('#wish-btn-text').textContent = T.wishBtn;
      $('#msg-label').textContent = T.msgLabel;
      $('#msg-input').placeholder = T.msgPlaceholder;
      $('#msg-btn-text').textContent = T.msgBtn;
      $('#voice-label').textContent = T.voiceLabel;

      const tabs = TABS.map((t) => $('#ttab-' + t));
      tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectTab(tab.dataset.ttab));
        tab.addEventListener('keydown', (e) => {
          let j = null;
          if (e.key === 'ArrowLeft') j = (i + 1) % tabs.length;
          else if (e.key === 'ArrowRight') j = (i - 1 + tabs.length) % tabs.length;
          if (j == null) return;
          e.preventDefault(); selectTab(TABS[j]); tabs[j].focus();
        });
      });
      bindTextForm('wish', '🌟 أمنية جديدة من هاجر');
      bindTextForm('msg', '💌 رسالة من هاجر');
      rec.init();
      Router.register('talk', { leave() { rec.cancel(); } });
      window.addEventListener('pagehide', () => rec.cancel());
    },
  };
})(window.HB = window.HB || {});
