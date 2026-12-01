/* ==========================================================================
   telegram.js — إرسال الرسائل والأمنيات والتسجيلات الصوتية إلى بوت تيليجرام.
   - لا نُظهر «تم الإرسال» إلا بعد أن يردّ تيليجرام فعلاً بـ ok:true
     (النسخة القديمة كانت تُظهر النجاح حتى عند الفشل).
   - الأخطاء التقنية تُسجَّل في console، وهاجر ترى رسالة بسيطة.
   ========================================================================== */
(function (HB) {
  'use strict';
  const CFG = window.HB_CONFIG;
  const T = CFG.telegram || {};
  const MIN_GAP_MS = 2500;
  let lastSend = 0;

  const isPlaceholder = (v) => !v || /توكن|ايدي|YOUR|TOKEN|CHAT_ID/i.test(String(v));
  const enabled = () => !isPlaceholder(T.botToken) && !isPlaceholder(T.chatId);

  class SendError extends Error {}
  const fail = (msg, detail) => { if (detail) console.error('[telegram]', detail); return new SendError(msg); };

  async function call(method, body, timeoutMs) {
    if (!enabled()) throw fail('الإرسال غير مفعّل حالياً.', 'botToken/chatId غير مضبوطين في js/config.js');
    if (navigator.onLine === false) throw fail('ما كاينش انترنت دابا، عاودي جربي من بعد.');
    const now = Date.now();
    if (now - lastSend < MIN_GAP_MS) throw fail('تسناي ثواني وعاودي 🌸');
    lastSend = now;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 25000);
    let res, data = null;
    try {
      res = await fetch('https://api.telegram.org/bot' + T.botToken + '/' + method, { method: 'POST', body, signal: ctrl.signal });
    } catch (e) {
      lastSend = 0;
      throw fail(e && e.name === 'AbortError' ? 'الإرسال خد بزاف د الوقت، عاودي جربي.' : 'مشكل فالكونيكسيون، عاودي جربي.', e);
    } finally { clearTimeout(timer); }
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok || !data || data.ok !== true) {
      lastSend = 0;
      const d = data && data.description ? data.description : ('HTTP ' + res.status);
      if (res.status === 429) throw fail('بزاف د الطلبات، تسناي شوية وعاودي.', d);
      throw fail('ما وصلاتش، وقع مشكل فالإرسال. عاودي جربي.', d);
    }
    return data;
  }

  const stamp = () => new Date().toLocaleString('ar-MA', { dateStyle: 'medium', timeStyle: 'short' });

  /** إرسال نص. label يظهر في أول الرسالة ليعرف عبداللطيف من أين جاءت */
  function sendText(label, text) {
    const body = new URLSearchParams();
    body.set('chat_id', String(T.chatId));
    body.set('text', label + ':\n\n' + String(text).slice(0, CFG.maxMessageLength) + '\n\n🕒 ' + stamp());
    return call('sendMessage', body);
  }

  /** إرسال تسجيل صوتي. نجرّب sendVoice، وإن رفضه تيليجرام (صيغة WebM مثلاً) نرسله كملف */
  async function sendVoice(blob, durationSec) {
    const mime = (blob.type || '').toLowerCase();
    const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('aac') ? 'm4a' : mime.includes('mpeg') ? 'mp3' : 'webm';
    const caption = '🎤 تسجيل صوتي من هاجر\n🕒 ' + stamp();
    const make = (field) => {
      const f = new FormData();
      f.append('chat_id', String(T.chatId));
      f.append(field, blob, 'hajar-voice.' + ext);
      f.append('caption', caption);
      if (field === 'voice' && durationSec) f.append('duration', String(Math.round(durationSec)));
      return f;
    };
    const voiceOk = ext === 'ogg' || ext === 'm4a' || ext === 'mp3';
    if (voiceOk) {
      try { return await call('sendVoice', make('voice'), 60000); }
      catch (e) { if (!(e instanceof SendError) || /مشكل فالكونيكسيون|انترنت|ثواني|بزاف د الطلبات/.test(e.message)) throw e; /* نجرّب الإرسال كملف */ }
      lastSend = 0;
    }
    return call('sendDocument', make('document'), 60000);
  }

  HB.telegram = { enabled, sendText, sendVoice, SendError };
})(window.HB = window.HB || {});
