/* core.js — طبقة الاتصال والتخزين المحلي لتطبيق السنتر
   - كود الموظفين (قفل الجهاز)
   - استدعاء Apps Script عبر JSONP (بيتخطى مشكلة CORS)
   - طابور أوفلاين + مزامنة تلقائية
   - كاش بيانات محلي
*/
(function () {
  'use strict';

  var K_CODE = 'ctr_staff', K_DID = 'ctr_device', K_Q = 'ctr_queue_v1',
      K_LAST = 'ctr_last_save', K_BOOT = 'ctr_boot', K_OFFLINE = 'ctr_force_offline';

  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function deviceId() {
    var v = lsGet(K_DID);
    if (!v) { v = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); lsSet(K_DID, v); }
    return v;
  }

  function api() { return window.CENTER_API || ''; }
  function staff() { return lsGet(K_CODE); }

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function money(n) {
    n = Number(n || 0);
    return n.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' ج.م';
  }
  function arDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    var days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    return days[d.getDay()] + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function monthLabel(m) {
    if (!m) return '';
    var names = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var p = String(m).split('-');
    return (names[Number(p[1]) - 1] || '') + ' ' + p[0];
  }
  function toast(msg, ms) {
    var t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('on'); }, ms || 2400);
  }

  /* ---------- قفل الموظفين ---------- */
  var gate = null;
  function buildGate(msg, mode) {
    if (gate) {
      if (msg) { var m = gate.querySelector('#gMsg'); if (m) m.textContent = msg; }
      return gate;
    }
    mode = mode || 'enter';
    gate = document.createElement('div');
    gate.id = 'ctrGate';
    gate.innerHTML =
      '<div class="gcard">' +
      '<div class="gbadge">سنتر</div>' +
      '<h2 id="gTitle">' + (mode === 'setup' ? 'أنشئ كود الموظفين' : 'دخول الموظفين') + '</h2>' +
      '<p class="gmsg" id="gMsg">' + esc(msg || (mode === 'setup'
        ? 'أول تشغيل: اختار كود للموظفين (٤ أرقام أو أكتر). الكود ده بيمنع أي حد غير الموظفين من فتح بيانات السنتر.'
        : 'اكتب كود الموظفين عشان تفتح بيانات السنتر. بيتحفظ على الجهاز ده ومش هيتطلب تاني.')) + '</p>' +
      '<input id="gInput" type="password" inputmode="numeric" autocomplete="off" placeholder="كود الموظفين">' +
      '<input id="gInput2" class="hidden" type="password" inputmode="numeric" autocomplete="off" placeholder="تأكيد الكود">' +
      '<button id="gBtn" type="button">' + (mode === 'setup' ? 'حفظ وفتح' : 'دخول') + '</button>' +
      '<div id="gErr"></div>' +
      '</div>';
    var st = document.createElement('style');
    st.textContent = '#ctrGate{position:fixed;inset:0;background:rgba(18,58,90,.62);display:flex;align-items:center;justify-content:center;z-index:9999;padding:18px;font-family:Cairo,system-ui,Tahoma,sans-serif;direction:rtl}' +
      '#ctrGate .gcard{background:#fff;border-radius:20px;padding:22px;max-width:400px;width:100%;box-shadow:0 14px 44px rgba(0,0,0,.32);text-align:center}' +
      '#ctrGate .gbadge{display:inline-block;background:#0f8f8f;color:#fff;font-size:12px;font-weight:800;padding:3px 14px;border-radius:999px;letter-spacing:1px}' +
      '#ctrGate h2{margin:12px 0 8px;color:#123a5a;font-size:20px}' +
      '#ctrGate .gmsg{color:#5b7183;font-size:13.5px;line-height:1.8;margin:0 0 14px}' +
      '#ctrGate input{width:100%;box-sizing:border-box;min-height:50px;border:1.5px solid #dde5ee;border-radius:13px;padding:10px 12px;font-size:20px;text-align:center;letter-spacing:5px;font-family:inherit;margin-bottom:10px}' +
      '#ctrGate button{width:100%;min-height:50px;border:0;border-radius:14px;background:#0f8f8f;color:#fff;font-size:17px;font-weight:800;font-family:inherit}' +
      '#ctrGate #gErr{color:#c62828;font-size:13.5px;margin-top:10px;min-height:18px}';
    document.head.appendChild(st);
    document.body.appendChild(gate);
    var i1 = gate.querySelector('#gInput'), i2 = gate.querySelector('#gInput2'), btn = gate.querySelector('#gBtn');
    if (mode === 'setup') i2.classList.remove('hidden');
    function submit() {
      var v = (i1.value || '').trim();
      var err = gate.querySelector('#gErr');
      err.textContent = '';
      if (v.length < 4) { err.textContent = 'الكود لازم ٤ أرقام أو أكتر'; return; }
      if (mode === 'setup') {
        if (v !== (i2.value || '').trim()) { err.textContent = 'التأكيد مش مطابق'; return; }
        btn.disabled = true;
        call('setup', { code: v }).then(function (r) {
          btn.disabled = false;
          if (r && r.ok) { lsSet(K_CODE, v); location.reload(); }
          else err.textContent = (r && r.message) || 'حصل خطأ، جرب تاني';
        }).catch(function () { btn.disabled = false; err.textContent = 'مفيش اتصال بالسيرفر'; });
        return;
      }
      lsSet(K_CODE, v);
      btn.disabled = true;
      call('ping', {}, { noGate: true }).then(function (r) {
        btn.disabled = false;
        if (r && r.ok) { location.reload(); return; }
        if (r && r.error === 'setup_required') { gate = null; document.getElementById('ctrGate').remove(); buildGate(null, 'setup'); return; }
        lsDel(K_CODE);
        err.textContent = (r && r.error === 'locked') ? 'محاولات كتير غلط، استنى ٥ دقايق' : 'الكود غلط';
      }).catch(function () { btn.disabled = false; lsDel(K_CODE); err.textContent = 'مفيش اتصال بالسيرفر — جرب لما النت يرجع'; });
    }
    btn.addEventListener('click', submit);
    i1.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    i2.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    setTimeout(function () { try { i1.focus(); } catch (e) {} }, 120);
    return gate;
  }

  function handleAuth(r) {
    if (r && r.ok === false) {
      if (r.error === 'unauthorized') {
        var had = !!staff();
        lsDel(K_CODE);
        buildGate(had ? 'الكود اتغير على جهاز تاني. اكتب كود الموظفين الجديد.' : null);
        return true;
      }
      if (r.error === 'setup_required') { buildGate(null, 'setup'); return true; }
      if (r.error === 'locked') { buildGate('محاولات كتير غلط. استنى ٥ دقايق وجرب تاني.'); return true; }
    }
    return false;
  }

  /* ---------- JSONP ---------- */
  function qs(obj) {
    var out = [];
    for (var k in obj) {
      if (!obj.hasOwnProperty(k)) continue;
      var v = obj[k];
      if (v === undefined || v === null) continue;
      if (typeof v === 'object') v = JSON.stringify(v);
      out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    }
    return out.join('&');
  }

  function call(action, params, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var base = api();
      if (!base) { reject(new Error('no_api')); return; }
      var cb = '__cb' + Math.floor(Math.random() * 1e9);
      var s = document.createElement('script');
      var done = false;
      var tm = setTimeout(function () { finish(); reject(new Error('timeout')); }, opts.timeout || 25000);
      function finish() {
        if (done) return;
        done = true; clearTimeout(tm);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }
      window[cb] = function (r) {
        finish();
        if (!opts.noGate && handleAuth(r)) { reject(new Error('auth')); return; }
        resolve(r);
      };
      s.onerror = function () { finish(); reject(new Error('network')); };
      var p = { action: action, callback: cb, _: Date.now(), did: deviceId() };
      if (!opts.noGate) p.staff = staff();
      for (var k in params) if (params.hasOwnProperty(k)) p[k] = params[k];
      s.src = base + '?' + qs(p);
      document.body.appendChild(s);
    });
  }

  /* ---------- أوفلاين ---------- */
  function readQ() { try { var v = JSON.parse(lsGet(K_Q) || '[]'); return v instanceof Array ? v : []; } catch (e) { return []; } }
  function writeQ(q) { lsSet(K_Q, JSON.stringify(q.slice(-500))); paint(); }
  function pending() { return readQ().length; }
  function online() { if (lsGet(K_OFFLINE) === '1') return false; return navigator.onLine !== false; }
  function lastSave() { return lsGet(K_LAST); }

  function setLastSave() { lsSet(K_LAST, new Date().toISOString()); paint(); }

  function enqueue(action, params) {
    var q = readQ();
    var item = { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts: stamp(), action: action, params: params || {}, tries: 0 };
    q.push(item); writeQ(q);
    return item;
  }

  /* إرسال أوفلاين-أولًا: العملية تتسجل محليًا أولًا، وبعدين تتزامن لما النت يبقى موجود */
  function send(action, params) {
    if (!staff()) return Promise.reject(new Error('auth'));
    var item = enqueue(action, params);
    if (!online()) return Promise.resolve({ queued: true, pending: pending() });
    return flush().then(function (res) {
      var still = readQ().some(function (x) { return x.id === item.id; });
      return {
        queued: still, pending: pending(), sent: !still,
        rejected: (res && res.rejected) || [], error: (res && res.error) || ''
      };
    });
  }

  var PERMANENT = { dup_code: 1, bad: 1, not_found: 1, bad_code: 1, already: 1, unknown_action: 1, score_over_max: 1 };

  var flushing = false, lastError = '';
  function flush() {
    if (flushing) return Promise.resolve({ busy: true });
    if (!staff() || !online() || !pending()) return Promise.resolve({ sent: 0, pending: pending() });
    flushing = true; paint();
    var sent = 0;
    var rejected = [];
    lastError = '';
    function step() {
      var q = readQ();
      if (!q.length) { flushing = false; if (sent) setLastSave(); paint(); return { sent: sent, pending: 0, rejected: rejected }; }
      var item = q[0];
      var p = {};
      for (var k in item.params) if (item.params.hasOwnProperty(k)) p[k] = item.params[k];
      p.qts = item.ts; p.opid = item.id;
      return call(item.action, p, { timeout: 30000 }).then(function (r) {
        if (r && r.ok) {
          sent++;
          writeQ(readQ().filter(function (x) { return x.id !== item.id; }));
          return step();
        }
        if (r && (r.error === 'duplicate' || PERMANENT[r.error])) {
          /* الطلب مرفوض نهائيًا: نشيله من الطابور ونحفظ سبب الرفض */
          lastError = (r && r.message) || (r && r.error) || '';
          writeQ(readQ().filter(function (x) { return x.id !== item.id; }));
          rejected.push({ action: item.action, error: lastError });
          return step();
        }
        flushing = false; paint();
        return { sent: sent, pending: pending(), error: (r && r.error) || 'server' };
      }).catch(function (err) {
        flushing = false; paint();
        return { sent: sent, pending: pending(), error: (err && err.message) || 'network' };
      });
    }
    return Promise.resolve().then(step);
  }

  function statusText() {
    var bits = [online() ? 'متصل' : 'بدون نت'];
    var l = lastSave();
    if (l) {
      var d = new Date(l);
      bits.push('آخر حفظ: ' + pad(d.getHours()) + ':' + pad(d.getMinutes()));
    } else bits.push('لسه محصلش حفظ على الشيت');
    var n = pending();
    if (n) bits.push('مستني يترفع: ' + n);
    if (flushing) bits.push('بيزامن…');
    return bits.join(' · ');
  }

  function paint() {
    var els = document.querySelectorAll('.netstat');
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = statusText();
      els[i].className = 'netstat' + (online() ? '' : ' off') + (pending() ? ' pend' : '');
    }
  }

  /* ---------- كاش ---------- */
  function cacheGet() {
    try { return JSON.parse(lsGet(K_BOOT) || 'null'); } catch (e) { return null; }
  }
  function cacheSet(data) {
    try { lsSet(K_BOOT, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
  }
  function refresh() {
    return call('bootstrap', {}).then(function (r) {
      if (r && r.ok) { cacheSet(r); setLastSave(); return r; }
      return r;
    });
  }

  /* ---------- جاهزية الصفحة ---------- */
  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  function boot() {
    paint();
    window.addEventListener('online', function () { paint(); flush(); });
    window.addEventListener('offline', paint);
    setInterval(function () { if (online() && pending() && !flushing) flush(); }, 25000);
    if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('./sw.js').catch(function () {}); } catch (e) {} }
    if (window.CTR_PUBLIC) return;
    if (!staff()) {
      call('ping', {}, { noGate: true }).then(function (r) {
        if (r && r.ok && r.needsSetup) buildGate(null, 'setup');
        else buildGate();
      }).catch(function () { buildGate(); });
    }
  }

  window.C = {
    api: api, staff: staff, staffSet: function (v) { lsSet(K_CODE, v); }, deviceId: deviceId,
    call: call, send: send, flush: flush, lastError: function () { return lastError; }, pending: pending, online: online, statusText: statusText, paint: paint,
    cacheGet: cacheGet, cacheSet: cacheSet, refresh: refresh, lastSave: lastSave, setLastSave: setLastSave,
    esc: esc, money: money, todayISO: todayISO, stamp: stamp, arDate: arDate, monthLabel: monthLabel,
    toast: toast, ready: ready, gate: buildGate, forceOffline: function (v) { lsSet(K_OFFLINE, v ? '1' : '0'); paint(); },
    isForcedOffline: function () { return lsGet(K_OFFLINE) === '1'; },
    logout: function () { lsDel(K_CODE); location.reload(); }
  };

  ready(boot);
})();
