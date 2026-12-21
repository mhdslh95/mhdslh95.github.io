/* صفحة المصنع: شاشة عرض للفيديوهات (مشغّل 9:16 + تنقّل + تعديل قبل النشر) + أفكار النهاردة + حالة الإنتاج.
   أي حاجة مش جاية من المصنع بتتكتب «مش متاح دلوقتي» — مفيش أرقام ولا وعود من عندنا. */
(function () {
  'use strict';
  var BASE = 'https://ai-robot-social-command-center-tts2.onrender.com';
  var NA = 'مش متاح دلوقتي';
  var videos = [];
  var caps = {};
  var idx = 0;
  var draft = { audio: null, audioName: '', image: null, imageName: '', regen: false };
  var recorder = null, chunks = [];
  var pollTimer = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getJSON(url, opts) {
    return fetch(url, opts || {}).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  var STATUS = {
    ready: ['جاهز', 'ready'], done: ['جاهز', 'ready'],
    rendering: ['بيرندر', 'rendering'], processing: ['بيرندر', 'rendering'], running: ['بيرندر', 'rendering'],
    failed: ['فشل', 'failed'], error: ['فشل', 'failed'],
    queued: ['في الانتظار', 'queued'], pending: ['في الانتظار', 'queued'], waiting: ['في الانتظار', 'queued']
  };
  function badge(s) {
    var k = String(s || '').toLowerCase();
    var hit = STATUS[k] || [s ? String(s) : NA, 'queued'];
    return '<span class="fw-badge ' + hit[1] + '">' + esc(hit[0]) + '</span>';
  }
  function isReady(s) { var k = String(s || '').toLowerCase(); return k === 'ready' || k === 'done'; }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }
  function isDirectVideo(u) { return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(u || '')); }
  function can(name) { return caps && caps[name] === true; }

  /* ---------- الأفكار ---------- */
  function ideasBlock(g) {
    if (!g) return '';
    var list = (g.ideas || []).slice(0, 6);
    var rows = list.map(function (it, i) {
      var picked = it.selected ? '<span class="fw-pick">مختارة</span>' : '';
      var src = it.source ? '<small class="fw-src">' + esc(it.source) + '</small>' : '';
      return '<div class="fw-row"><span class="n">' + esc(it.n || i + 1) + '</span><span class="tx"><b>' + esc(it.title || '') + '</b>' +
        (it.one_liner ? '<small>' + esc(it.one_liner) + '</small>' : '') + src + '</span>' + picked + '</div>';
    }).join('');
    return '<div class="fw-card"><h3>' + esc(g.label || g.id || '') + '</h3>' +
      (g.generated_at ? '<p class="sub">اتولّدت ' + esc(when(g.generated_at)) + '</p>' : '<p class="sub"></p>') +
      (rows || '<div class="fw-empty">مفيش أفكار للمجموعة دي النهاردة.</div>') + '</div>';
  }

  /* ---------- الحالة ---------- */
  function statsBlock(st) {
    if (!st) return '<div class="fw-empty">' + NA + '.</div>';
    var cells = [
      ['في الانتظار', st.queued != null ? st.queued : st.pending],
      ['بيرندر', st.rendering != null ? st.rendering : st.running],
      ['جاهز', st.ready != null ? st.ready : st.done],
      ['فشل', st.failed != null ? st.failed : st.errors]
    ];
    var html = cells.map(function (c) {
      var v = (c[1] == null || isNaN(Number(c[1]))) ? '—' : Number(c[1]).toLocaleString('en-US');
      return '<div class="fw-stat"><b>' + v + '</b><span>' + c[0] + '</span></div>';
    }).join('');
    return '<div class="fw-stats">' + html + '</div>' +
      (st.total != null ? '<p class="fw-note">إجمالي المهام: ' + esc(st.total) + '</p>' : '');
  }
  function unavailable(what) {
    return '<div class="fw-empty">' + NA + ' — ' + esc(what) +
      ' (المصنع مش سامح للوحة تقرا منه من المتصفح).</div>';
  }

  /* ---------- كتالوج الأصوات ---------- */
  var VOICES = [["ar-EG-ShakirNeural", "مصري — رجل (Shakir)"], ["ar-EG-SalmaNeural", "مصري — ست (Salma)"], ["ar-SA-HamedNeural", "سعودي — رجل"], ["ar-SA-ZariyahNeural", "سعودي — ست"], ["ar-AE-HamdanNeural", "إماراتي — رجل"], ["ar-AE-FatimaNeural", "إماراتي — ست"], ["ar-JO-TaimNeural", "أردني — رجل"], ["ar-JO-SanaNeural", "أردني — ست"], ["ar-LB-RamiNeural", "لبناني — رجل"], ["ar-LB-LaylaNeural", "لبناني — ست"], ["ar-SY-LaithNeural", "سوري — رجل"], ["ar-SY-AmanyNeural", "سوري — ست"], ["ar-IQ-BasselNeural", "عراقي — رجل"], ["ar-IQ-RanaNeural", "عراقي — ست"], ["ar-KW-FahedNeural", "كويتي — رجل"], ["ar-KW-NouraNeural", "كويتي — ست"], ["ar-QA-MoazNeural", "قطري — رجل"], ["ar-QA-AmalNeural", "قطري — ست"], ["ar-BH-AliNeural", "بحريني — رجل"], ["ar-BH-LailaNeural", "بحريني — ست"], ["ar-OM-AbdullahNeural", "عماني — رجل"], ["ar-OM-AyshaNeural", "عماني — ست"], ["ar-MA-JamalNeural", "مغربي — رجل"], ["ar-MA-MounaNeural", "مغربي — ست"], ["ar-DZ-IsmaelNeural", "جزائري — رجل"], ["ar-DZ-AminaNeural", "جزائري — ست"], ["ar-TN-HediNeural", "تونسي — رجل"], ["ar-TN-ReemNeural", "تونسي — ست"], ["ar-LY-OmarNeural", "ليبي — رجل"], ["ar-LY-ImanNeural", "ليبي — ست"], ["ar-YE-SalehNeural", "يمني — رجل"], ["ar-YE-MaryamNeural", "يمني — ست"], ["piper:ar_JO-kareem", "Piper — فصحى (أردني)"], ["Orus", "Gemini — Orus"], ["Kore", "Gemini — Kore"], ["Vindemiatrix", "Gemini — Vindemiatrix"]];
  var VOICE_MAP = {};
  var VOICES_LOADED = false;
  function voiceOptions(sel) {
    return VOICES.map(function (row) {
      return '<option value="' + row[0] + '"' + (row[0] === sel ? ' selected' : '') + '>' + row[1] + '</option>';
    }).join('');
  }
  function loadVoiceSamples() {
    if (VOICES_LOADED) return Promise.resolve(VOICE_MAP);
    VOICES_LOADED = true;
    return fetch('voices.json', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : { voices: [] }; })
      .then(function (d) {
        (d.voices || []).forEach(function (v) { if (v && v.id && v.url) VOICE_MAP[v.id] = v.url; });
        return VOICE_MAP;
      })
      .catch(function () { return VOICE_MAP; });
  }
  function playVoiceSample(id) {
    loadVoiceSamples().then(function (map) {
      var url = map[id];
      var state = $('edVoiceState');
      if (!url) { if (state) state.textContent = 'مفيش عينة محفوظة للصوت ده'; return; }
      if (state) state.textContent = 'بسمّع العينة…';
      try { new Audio(url).play(); } catch (e) { if (state) state.textContent = 'مقدرتش أشغّل العينة'; }
    });
  }
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'edVoicePlay') {
      var sel = $('edVoice');
      if (sel) playVoiceSample(sel.value);
    }
  });

  /* ---------- لوحة التعديل ---------- */
  function editPanel(v) {
    var off = !can('edit');
    var offR = !can('rerender');
    var script = v.script || v.caption || v.title || '';
    return '<div class="ed" id="stEditPanel" hidden>' +
      '<label class="ed-l" for="edText">نص الحلقة</label>' +
      '<textarea id="edText" class="ed-ta" rows="4" placeholder="اكتب النص اللي يتقال في الحلقة">' + esc(script) + '</textarea>' +

      '<div class="ed-l">الصوت</div>' +
      '<div class="ed-row">' +
      '<button class="ed-b" type="button" id="edRec"' + (off ? ' disabled' : '') + '>' + (off ? NA : 'سجّل صوت') + '</button>' +
      '<label class="ed-b ed-file' + (off ? ' off' : '') + '">ارفع ملف صوت<input type="file" id="edAudio" accept="audio/*" hidden' + (off ? ' disabled' : '') + '></label>' +
      '<button class="ed-b" type="button" id="edRegen"' + (off ? ' disabled' : '') + '>' + (off ? NA : 'ولّد الصوت تاني من النص') + '</button>' +
      '</div>' +
      '<div class="ed-state" id="edAudioState">مفيش صوت جديد مختار</div>' +

      '<div class="ed-l">صورة / لقطة</div>' +
      '<div class="ed-row">' +
      '<label class="ed-b ed-file' + (off ? ' off' : '') + '">ارفع صورة لاستبدال اللقطة<input type="file" id="edImage" accept="image/*" hidden' + (off ? ' disabled' : '') + '></label>' +
      '</div>' +
      '<div class="ed-state" id="edImageState">مفيش صورة جديدة مختارة</div>' +

      '<div class="ed-actions">' +
      '<button class="st-approve" type="button" id="edApply"' + (offR ? ' disabled' : '') + '>' + (offR ? NA : 'طبّق وأعد الرندر') + '</button>' +
      '<button class="st-edit" type="button" id="edCancel">إلغاء</button>' +
      '</div>' +
      '<div class="st-msg" id="edMsg" hidden></div>' +
      '</div>';
  }

  /* ---------- الاستوديو ---------- */
  function studioHTML() {
    if (!videos.length) return '<div class="fw-empty">المصنع مقالش إن فيه فيديوهات لسه.</div>';
    var v = videos[idx] || {};
    var stage;
    if (v.url && isDirectVideo(v.url)) {
      stage = '<video id="stVideo" src="' + esc(v.url) + '" controls playsinline preload="metadata"></video>';
    } else if (v.url) {
      stage = '<div class="ph">الفيديو ده مش ملف مباشر على المصنع.<br><a class="fw-open" href="' + esc(v.url) + '" target="_blank" rel="noopener">افتحه من عند المصنع ↗</a></div>';
    } else {
      stage = '<div class="ph">' + esc(NA) + ' — مفيش لينك للفيديو ده.</div>';
    }
    var approve = '';
    if (isReady(v.status)) {
      approve = v.approved
        ? '<button class="st-approve" type="button" disabled>الموافقة متسجلة ✓</button>'
        : '<button class="st-approve" type="button" data-id="' + esc(v.id || '') + '" data-token="' + esc(v.approve_token || '') + '">موافق — انشر</button>';
    }
    var metaBits = [v.group ? 'المجموعة ' + v.group : '', when(v.created_at || v.updated_at)].filter(Boolean).join(' · ');

    return '<div class="st">' +
      '<div class="st-stage" id="stStage">' + stage +
      '<span class="st-count">' + (idx + 1) + ' / ' + videos.length + '</span>' +
      '<button class="st-arrow st-prev" type="button" id="stPrev" aria-label="السابق"' + (idx === 0 ? ' disabled' : '') + '>‹</button>' +
      '<button class="st-arrow st-next" type="button" id="stNext" aria-label="التالي"' + (idx === videos.length - 1 ? ' disabled' : '') + '>›</button>' +
      '</div>' +
      '<div class="st-info"><h3>' + esc(v.title || v.id || 'فيديو') + '</h3>' +
      '<div class="st-meta">' + badge(v.status) + (metaBits ? '<span>' + esc(metaBits) + '</span>' : '') + '</div>' +
      '<div class="st-acts">' + approve +
      '<button class="st-edit" type="button" id="stEdit">تعديل</button>' +
      '</div>' + editPanel(v) + '</div></div>' +
      '<div class="fw-card"><h3>كل فيديوهات المصنع</h3><p class="sub">دوس على أي واحد يفتح في الشاشة</p>' +
      videos.map(function (x, i) {
        return '<div class="fw-v' + (i === idx ? ' on' : '') + '" data-i="' + i + '"><span class="tx"><b>' + esc(x.title || x.id || 'فيديو') +
          '</b><small>' + esc([x.group ? 'المجموعة ' + x.group : '', when(x.created_at || x.updated_at)].filter(Boolean).join(' · ')) +
          '</small></span>' + badge(x.status) + '</div>';
      }).join('') + '</div>';
  }

  function paintStudio() {
    var box = $('fwStudio');
    if (!box) return;
    box.innerHTML = studioHTML();
    var prev = $('stPrev'), next = $('stNext'), edit = $('stEdit');
    if (prev) prev.addEventListener('click', function () { go(idx - 1); });
    if (next) next.addEventListener('click', function () { go(idx + 1); });
    if (edit) edit.addEventListener('click', toggleEdit);
    var rows = box.querySelectorAll('.fw-v[data-i]');
    for (var i = 0; i < rows.length; i++) {
      rows[i].addEventListener('click', function () { go(Number(this.getAttribute('data-i'))); });
    }
    var ap = box.querySelector('.st-approve[data-id]');
    if (ap) ap.addEventListener('click', function () { approve(this); });
    wireEdit();
    swipe($('stStage'));
  }

  function go(i) {
    if (i < 0 || i >= videos.length || i === idx) return;
    idx = i;
    resetDraft();
    paintStudio();
    var st = $('fwStudio');
    if (st && st.scrollIntoView) st.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function swipe(stage) {
    if (!stage) return;
    var x0 = null, y0 = null;
    stage.addEventListener('touchstart', function (e) {
      var t = e.changedTouches[0]; x0 = t.clientX; y0 = t.clientY;
    }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      if (x0 == null) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
      go(dx < 0 ? idx + 1 : idx - 1);
    }, { passive: true });
  }

  /* ---------- التعديل ---------- */
  function resetDraft() {
    draft = { audio: null, audioName: '', image: null, imageName: '', regen: false };
    chunks = [];
    if (recorder && recorder.state === 'recording') { try { recorder.stop(); } catch (e) {} }
    recorder = null;
  }

  function toggleEdit() {
    var p = $('stEditPanel');
    if (!p) return;
    p.hidden = !p.hidden;
    if (!p.hidden && p.scrollIntoView) p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function wireEdit() {
    var rec = $('edRec'), audio = $('edAudio'), regen = $('edRegen'), img = $('edImage');
    var apply = $('edApply'), cancel = $('edCancel');
    if (rec) rec.addEventListener('click', toggleRecord);
    if (audio) audio.addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      draft.audio = f; draft.audioName = f.name || 'ملف صوت';
      setState('edAudioState', 'صوت جديد: ' + draft.audioName);
    });
    if (regen) regen.addEventListener('click', function () {
      draft.regen = true; draft.audio = null; draft.audioName = '';
      setState('edAudioState', 'هيتولّد صوت جديد من النص المعدّل');
    });
    if (img) img.addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      draft.image = f; draft.imageName = f.name || 'صورة';
      setState('edImageState', 'صورة جديدة: ' + draft.imageName);
    });
    if (cancel) cancel.addEventListener('click', function () {
      resetDraft();
      setState('edAudioState', 'مفيش صوت جديد مختار');
      setState('edImageState', 'مفيش صورة جديدة مختارة');
      var p = $('stEditPanel'); if (p) p.hidden = true;
    });
    if (apply) apply.addEventListener('click', applyChanges);
  }

  function setState(id, txt) {
    var e = $(id);
    if (e) e.textContent = txt;
  }
  function showMsg(txt) {
    var m = $('edMsg');
    if (!m) return;
    m.textContent = txt;
    m.hidden = false;
  }

  function toggleRecord() {
    var btn = $('edRec');
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      showMsg('المتصفح ده مش بيسمح بالتسجيل من الموبايل — ارفع ملف صوتي بدل التسجيل.');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        draft.audio = new File([blob], 'record.webm', { type: blob.type });
        draft.audioName = 'تسجيل من الموبايل';
        draft.regen = false;
        if (btn) btn.textContent = 'سجّل صوت';
        setState('edAudioState', 'تسجيل جاهز (' + Math.round(blob.size / 1024) + ' كيلوبايت)');
      };
      recorder.start();
      if (btn) btn.textContent = 'إيقاف التسجيل';
      setState('edAudioState', 'بسجّل… دوس «إيقاف التسجيل» لما تخلص');
    }).catch(function (e) {
      showMsg('مقدرتش أفتح المايك (' + (e && e.name ? e.name : 'خطأ') + '). ارفع ملف صوتي بدل التسجيل.');
    });
  }

  function applyChanges() {
    var v = videos[idx] || {};
    if (!can('rerender')) { showMsg(NA + ' — محتاج مسار «إعادة الرندر» من المصنع. مفيش حاجة اتبعتت.'); return; }
    var text = ($('edText') && $('edText').value || '').trim();
    var fd = new FormData();
    fd.append('id', v.id || '');
    if (v.approve_token) fd.append('token', v.approve_token);
    fd.append('script', text);
    if (draft.regen) fd.append('regen_audio', '1');
    if (draft.audio) fd.append('audio', draft.audio, draft.audioName || 'audio');
    if (draft.image) fd.append('image', draft.image, draft.imageName || 'image');
    var vsel = $('edVoice');
    if (vsel && vsel.value) fd.append('voice', vsel.value);

    var btn = $('edApply');
    var old = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'ببعت للمصنع…';
    fetch(BASE + '/api/public/rerender', { method: 'POST', credentials: 'omit', body: fd })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function () {
        btn.textContent = 'اتبعت — مستني الرندر';
        showMsg('التعديلات وصلت المصنع. الصفحة هتتابع الحالة لحد ما النسخة الجديدة تخلص.');
        watchRender(v.id);
      })
      .catch(function (e) {
        btn.disabled = false;
        btn.textContent = old;
        showMsg('مقدرتش أبعت التعديلات (' + e.message + ') — مفيش حاجة اتغيرت ولا اتبعتت.');
      });
  }

  function watchRender(id) {
    if (pollTimer) clearInterval(pollTimer);
    var tries = 0;
    pollTimer = setInterval(function () {
      tries++;
      if (tries > 40) { clearInterval(pollTimer); pollTimer = null; return; }
      getJSON(BASE + '/api/public/factory', { credentials: 'omit', cache: 'no-store' }).then(function (d) {
        var list = (d && d.videos) || [];
        var fresh = list.filter(function (x) { return x.id === id; })[0];
        if (!fresh) return;
        videos = list;
        if (isReady(fresh.status) || String(fresh.status).toLowerCase() === 'failed') {
          clearInterval(pollTimer); pollTimer = null;
          paintStudio();
          var p = $('stEditPanel'); if (p) p.hidden = true;
        } else {
          var m = $('edMsg');
          if (m) { m.hidden = false; m.textContent = 'المصنع بيرندر النسخة الجديدة… (' + (STATUS[String(fresh.status || '').toLowerCase()] || ['—'])[0] + ')'; }
        }
      }).catch(function () {});
    }, 5000);
  }

  /* ---------- الموافقة ---------- */
  function approve(btn) {
    var id = btn.getAttribute('data-id');
    var token = btn.getAttribute('data-token');
    var old = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'بسجّل…';
    fetch(BASE + '/api/public/approve', {
      method: 'POST',
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: id, token: token })
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      btn.textContent = 'الموافقة متسجلة ✓';
      if (videos[idx]) videos[idx].approved = true;
    }).catch(function (e) {
      btn.disabled = false;
      btn.textContent = old;
      var info = document.querySelector('.st-info');
      if (!info) return;
      var p = document.createElement('p');
      p.className = 'st-msg';
      p.textContent = 'مقدرتش أسجّل الموافقة (' + e.message + ') — مفيش حاجة اتغيرت.';
      info.appendChild(p);
      setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 6000);
    });
  }

  /* ---------- التحميل ---------- */
  function render(data) {
    var f = data.factory, ideas = f && f.ideas, legacy = data.ideas;
    caps = (f && f.caps) || {};

    var ideasBox = $('fwIdeas');
    if (ideas) {
      var gA = ideas.A || ideas.a || (Array.isArray(ideas) ? ideas[0] : null);
      var gB = ideas.B || ideas.b || (Array.isArray(ideas) ? ideas[1] : null);
      ideasBox.innerHTML = (gA || gB) ? ideasBlock(gA) + ideasBlock(gB) : unavailable('أفكار النهاردة');
    } else if (legacy && legacy.groups) {
      ideasBox.innerHTML = legacy.groups.map(ideasBlock).join('') || unavailable('أفكار النهاردة');
    } else {
      ideasBox.innerHTML = unavailable('أفكار النهاردة') +
        '<div style="text-align:center"><button class="fw-retry" type="button" id="fwRetry">حاول تاني</button></div>';
    }

    videos = (f && Array.isArray(f.videos)) ? f.videos : [];
    idx = 0;
    resetDraft();
    if (f) paintStudio();
    else $('fwStudio').innerHTML = unavailable('فيديوهات المصنع');

    $('fwStats').innerHTML = f ? statsBlock(f.stats) : unavailable('حالة الإنتاج');

    var at = f && (f.updated_at || f.updatedAt);
    $('fwUpdated').textContent = at ? 'آخر تحديث من المصنع: ' + when(at) : '';

    var retry = $('fwRetry');
    if (retry) retry.addEventListener('click', load);
  }

  function load() {
    var out = { factory: null, ideas: null };
    getJSON(BASE + '/api/public/factory', { credentials: 'omit', cache: 'no-store' })
      .then(function (d) { out.factory = d; render(out); })
      .catch(function () {
        return getJSON(BASE + '/api/ideas/today', { credentials: 'omit', cache: 'no-store' })
          .then(function (d) { out.ideas = d; render(out); })
          .catch(function () { render(out); });
      });
  }

  load();
})();
