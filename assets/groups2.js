/* Group workspace: one page per publishing group, nothing mixed. */
(function () {
  'use strict';
  var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var GROUPS = {
    a: { name: 'المجموعة الدينية', channelId: 'UCI3x0OaMS6ldInVmii7Uqag', yt: '@MOuhSalah95', tiktok: ['@mouhsalah95'], fb: true, fbPage: '1453768341158545', fbAcc: ['fb:page', 'fb:personal'] },
    b: { name: '«عندك مشكلة؟»', channelId: 'UCtSdIZh4bWckBBs4FK0V63A', yt: '@andakmoshkela', tiktok: ['@enggrz'], fb: true, fbPage: '1507521432448768', fbAcc: ['fb:page:b'] }
  };
  var key = (window.GROUP_KEY === 'b') ? 'b' : 'a';
  var G = GROUPS[key];
  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function tz(d) { return d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); }
  function todayKey() { return tz(new Date()); }
  function dayOf(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d.getTime()) ? '' : tz(d); }
  function hm(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ar-EG', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }); }
  function dm(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit' }); }
  async function getJSON(path, tok2) {
    var r = await fetch(W + path, { credentials: 'include', headers: tok2 ? { 'x-mou-tv-session': tok2 } : {} });
    if (!r.ok) throw new Error(path + ' -> ' + r.status);
    return r.json();
  }
  function isTiktok(x) { return String(x.platform) === 'tiktok'; }
  function belongsTt(x) {
    if (isTiktok(x)) return G.tiktok.indexOf(String(x.account || '')) !== -1;
    if (String(x.platform) === 'facebook') { if (!G.fb) return false; var fa = String(x.account || 'fb:page'); return G.fbAcc.indexOf(fa) !== -1; }
    return false;
  }
  function badge(p) {
    var map = { youtube: ['YouTube', 'yt'], tiktok: ['TikTok', 'tt'], facebook: ['Facebook', 'fb'] };
    var m = map[p] || [String(p || '؟'), 'na'];
    return '<span class="bg ' + m[1] + '">' + m[0] + '</span>';
  }
  function row(o) {
    var parts = ['<div class="r">'];
    parts.push('<div class="rt">' + badge(o.platform) + '<span class="ttl">' + esc(o.title) + '</span></div>');
    parts.push('<div class="rm">' + (o.when ? '<span class="when">' + esc(o.when) + '</span>' : '') + (o.link ? '<a class="lnk" href="' + esc(o.link) + '" target="_blank" rel="noopener">فتح</a>' : '') + '</div>');
    if (o.cause) parts.push('<div class="cause">' + esc(o.cause) + '</div>');
    parts.push('</div>');
    return parts.join('');
  }
  function fill(id, items, emptyText) {
    var box = $(id);
    if (!box) return;
    if (!items.length) { box.innerHTML = '<div class="empty">' + esc(emptyText) + '</div>'; return; }
    box.innerHTML = items.map(row).join('');
  }
  function count(id, n) { setText(id, n); }
  async function boot() {
    var sess = await getJSON('/api/session');
    var tok2 = sess.token || '';
    var res = await Promise.all([getJSON('/api/schedule?cb=' + Date.now(), tok2), getJSON('/api/tt?cb=' + Date.now(), tok2), getJSON('/api/mine?cb=' + Date.now(), tok2)]);
    var jobs = res[0].jobs || [];
    var items = res[1].items || [];
    var mine = res[2].items || [];
    try {
      var fbPath = (key === 'b') ? '/api/fb-b/stats' : '/api/fb/stats';
      var fbS = await getJSON(fbPath + '?cb=' + Date.now(), tok2);
      var host = document.querySelector('main');
      if (host) {
        var sec = document.createElement('section');
        var nm = (fbS && fbS.pageName) ? fbS.pageName : (G.fbPage || 'مش مربوطة');
        var body = (fbS && fbS.ok)
          ? ('<div class="r"><div class="rt">' + badge('facebook') + '<span class="ttl">' + esc(nm) + '</span></div>' +
             '<div class="rm"><span>متابعون: ' + (fbS.followers == null ? '—' : fbS.followers) + '</span>' +
             '<span>مشاهدات ٣٠ يوم: ' + (fbS.views == null ? '—' : fbS.views) + '</span>' +
             '<span>تفاعل: ' + (fbS.engagement == null ? '—' : fbS.engagement) + '</span></div></div>')
          : ('<div class="empty">صفحة فيسبوك مش مربوطة للمجموعة دي: ' + esc((fbS && fbS.reason) || 'مفيش بيانات') + '</div>');
        sec.innerHTML = '<h2>فيسبوك</h2>' + body;
        host.insertBefore(sec, host.firstChild);
      }
    } catch (e) {}

    var today = todayKey();
    var ytJobs = jobs.filter(function (j) { return j.channelId === G.channelId; });
    var ytMine = mine.filter(function (v) { return v.channelId === G.channelId; });
    var ttMine = items.filter(belongsTt);
    var unattr = items.filter(function (x) { return !x.platform; });
    var published = [];
    ytMine.filter(function (v) { return dayOf(v.publishedAt) === today; }).forEach(function (v) {
      published.push({ platform: 'youtube', title: v.title, when: hm(v.publishedAt), link: 'https://youtu.be/' + v.videoId });
    });
    ttMine.filter(function (x) { return x.status === 'done' && dayOf(x.updatedAt || x.when) === today; }).forEach(function (x) {
      published.push({ platform: x.platform, title: x.title, when: hm(x.updatedAt || x.when), link: x.url || '' });
    });
    var sched = [];
    ytJobs.filter(function (j) { return j.status !== 'published' && j.status !== 'canceled' && j.status !== 'failed'; }).forEach(function (j) {
      sched.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: '' });
    });
    ttMine.filter(function (x) { return x.status === 'requested'; }).forEach(function (x) {
      sched.push({ platform: x.platform, title: x.title, when: x.when ? dm(x.when) + ' ' + hm(x.when) : 'بانتظار التنفيذ', link: '', cause: x.reason || '' });
    });
    var failed = [];
    ytJobs.filter(function (j) { return j.status === 'failed' || j.error; }).forEach(function (j) {
      failed.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: String(j.error || 'فشل من غير رسالة') });
    });
    ttMine.filter(function (x) { return x.status === 'failed'; }).forEach(function (x) {
      failed.push({ platform: x.platform, title: x.title, when: dm(x.when) + ' ' + hm(x.when), link: '', cause: String(x.reason || 'فشل من غير رسالة') });
    });
    var canceled = [];
    ytJobs.filter(function (j) { return j.status === 'canceled'; }).forEach(function (j) {
      canceled.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: String(j.error || j.note || 'اتلغى من غير سبب مسجّل') });
    });
    ttMine.filter(function (x) { return x.status === 'canceled'; }).forEach(function (x) {
      canceled.push({ platform: x.platform, title: x.title, when: dm(x.when) + ' ' + hm(x.when), link: '', cause: String(x.reason || 'اتلغى من غير سبب مسجّل') });
    });
    var gnameEl = $('gname') || document.querySelector('header h1'); if (gnameEl) gnameEl.textContent = G.name;
    if ($('gplat')) $('gplat').innerHTML = '<span class="bg yt">YouTube ' + esc(G.yt) + '</span>' + G.tiktok.map(function (a) { return '<span class="bg tt">TikTok ' + esc(a) + '</span>'; }).join('') + (G.fb ? '<span class="bg fb">Facebook صفحة</span>' : '');
    count('cToday', published.length); count('cSched', sched.length); count('cFail', failed.length); count('cCancel', canceled.length);
    fill('today', published, 'مفيش حاجة اتنشرت النهاردة على منصات المجموعة دي.');
    fill('sched', sched, 'مفيش حاجة مجدولة دلوقتي.');
    fill('failed', failed, 'مفيش فشل مسجّل.');
    fill('canceled', canceled, 'مفيش حاجة اتلغت.');
    var note = 'المصدر: /api/schedule و /api/tt و /api/mine — آخر تحديث ' + hm(new Date().toISOString());
    if (unattr.length) note += ' · ' + unattr.length + ' عنصر في الطابور مش متسجّل عليه منصة ولا حساب، فمش محسوب على أي مجموعة.';
    setText('meta', note);
  }
  boot().catch(function (e) {
    setText('err', 'تعذر تحميل البيانات: ' + e.message);
    if ($('err')) $('err').style.display = 'block';
  });
})();
