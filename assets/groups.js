/* Group workspace: one page per publishing group, nothing mixed. */
(function () {
  'use strict';
  var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var FEED = 'https://tiktok-data.surge.sh/data.json';
  var GROUPS = {
    a: { name: 'المجموعة الدينية', channelId: 'UCI3x0OaMS6ldInVmii7Uqag', yt: '@MOuhSalah95', tiktok: ['@mouhsalah95'], fb: true, fbPage: '1453768341158545', fbAccounts: ['fb:page'] },
    b: { name: '«عندك مشكلة؟»', channelId: 'UCtSdIZh4bWckBBs4FK0V63A', yt: '@andakmoshkela', tiktok: ['@enggrz'], fb: true, fbPage: '1507521432448768', fbAccounts: ['fb:page:b'] }
  };
  var key = (window.GROUP_KEY === 'b' ||
    (document.body && document.body.getAttribute('data-group')) === 'b' ||
    /group-b\.html/i.test(location.pathname)) ? 'b' : 'a';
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
    if (String(x.platform) === 'facebook') return G.fbAccounts.indexOf(String(x.account || '')) !== -1;
    return false;
  }
  function badge(p) {
    var map = { youtube: ['YouTube', 'yt'], tiktok: ['TikTok', 'tt'], facebook: ['Facebook', 'fb'] };
    var m = map[p] || [String(p || '؟'), 'na'];
    return '<span class="bg ' + m[1] + '">' + m[0] + '</span>';
  }
  var PLAT_ICON = {
    youtube: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10.2 9.6 5 2.4-5 2.4z" fill="currentColor" stroke="none"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M13.5 21v-7h2.4l.4-2.9h-2.8V9.2c0-.8.2-1.4 1.5-1.4h1.4V5.2c-.6-.1-1.4-.2-2.3-.2-2.3 0-3.8 1.4-3.8 3.9v2.2H8v2.9h2.3v7z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M16.6 5.8a5 5 0 0 1-1.2-3.3h-3v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.3a5.9 5.9 0 1 0 4.8 5.8V8.6a8 8 0 0 0 4.1 1.2V6.7a5 5 0 0 1-2.9-1z"/></svg>'
  };
  function thumb(o) {
    var icon = PLAT_ICON[o.platform] || PLAT_ICON.youtube;
    var ph = '<span class="ph">' + icon + '</span>';
    if (o.platform === 'youtube' && o.vid) {
      return '<span class="th"><img src="https://i.ytimg.com/vi/' + esc(o.vid) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="this.remove()">' + ph + '</span>';
    }
    return '<span class="th pending">' + ph + '</span>';
  }
  /* معرّف الفيديو من الرابط نفسه لو مش جاي من الرد — عشان كل عنصر منشور يفتح صفحة مشاهدة. */
  function ytIdOf(o) {
    if (o.vid) return String(o.vid);
    var m = String(o.link || '').match(/(?:shorts\/|watch\?v=|&v=|youtu\.be\/|live\/)([A-Za-z0-9_-]{8,})/);
    return m ? m[1] : '';
  }
  function ttIdOf(o) {
    if (o.feedId) return String(o.feedId);
    var m = String(o.link || '').match(/\/video\/(\d{6,})/);
    return m ? m[1] : '';
  }
  function watchHref(o) {
    if (!o) return '';
    var yv = ytIdOf(o), tv = ttIdOf(o);
    if (o.platform === 'youtube' && yv) return 'watch.html?platform=youtube&id=' + encodeURIComponent(yv);
    if (o.platform === 'tiktok' && tv) return 'watch.html?platform=tiktok&id=' + encodeURIComponent(tv);
    if (o.platform === 'facebook' && o.link) return 'watch.html?platform=facebook&url=' + encodeURIComponent(o.link) + '&title=' + encodeURIComponent(o.title || '');
    return '';
  }
  function row(o) {
    var w = watchHref(o);
    var open = w ? '<a class="r" href="' + esc(w) + '" style="display:block;text-decoration:none;color:inherit">' : '<div class="r">';
    var close = w ? '</a>' : '</div>';
    var parts = [open + '<div class="rrow">'];
    parts.push(thumb(o));
    parts.push('<div class="rmain">');
    parts.push('<div class="rt">' + badge(o.platform) + '<span class="ttl">' + esc(o.title) + '</span></div>');
    parts.push('<div class="rm">' + (o.when ? '<span class="when">' + esc(o.when) + '</span>' : '') + (o.link ? '<a class="lnk" href="' + esc(o.link) + '" target="_blank" rel="noopener">فتح</a>' : '') + '</div>');
    parts.push(window.StatChips ? window.StatChips.html(o.stats) : '');
    parts.push('</div></div>');
    if (o.cause) parts.push('<div class="cause">' + esc(o.cause) + '</div>');
    parts.push(close);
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
    var res = await Promise.all([getJSON('/api/schedule?cb=' + Date.now(), tok2), getJSON('/api/tt?cb=' + Date.now(), tok2), getJSON('/api/mine?cb=' + Date.now(), tok2),
      fetch(FEED + '?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })]);
    var jobs = res[0].jobs || [];
    var items = res[1].items || [];
    var mine = res[2].items || [];
    var feed = res[3] || null;
    /* أرقام كل عنصر من مصدره: يوتيوب من /api/mine، وتيك توك من الفيد.
       اللي مفيش له رقم في المصدر بيفضل null، وStatChips بيعرض «—». */
    var ytStat = {}, feedByUrl = {}, feedById = {};
    mine.forEach(function (v) { if (v && v.videoId) ytStat[v.videoId] = { views: v.views, likes: v.likes, comments: v.comments }; });
    ((feed && feed.videos) || []).forEach(function (v) {
      if (!v) return;
      if (v.url) feedByUrl[String(v.url)] = v;
      if (v.id) feedById[String(v.id)] = v;
    });
    function statOf(o) {
      if (!o) return null;
      if (o.platform === 'youtube' && o.vid && ytStat[o.vid]) return ytStat[o.vid];
      var f = (o.link && feedByUrl[String(o.link)]) || (o.feedId && feedById[String(o.feedId)]) || null;
      if (f) return { views: f.views, likes: f.likes, comments: f.comments };
      return null;
    }
    var today = todayKey();
    var ytJobs = jobs.filter(function (j) { return j.channelId === G.channelId; });
    var ytMine = mine.filter(function (v) { return v.channelId === G.channelId; });
    var ttMine = items.filter(belongsTt);
    var unattr = items.filter(function (x) { return !x.platform; });
    var published = [];
    ytMine.filter(function (v) { return dayOf(v.publishedAt) === today; }).forEach(function (v) {
      published.push({ platform: 'youtube', title: v.title, when: hm(v.publishedAt), link: 'https://youtu.be/' + v.videoId, vid: v.videoId, lib: v.libraryUrl || '' });
    });
    ttMine.filter(function (x) { return x.status === 'done' && dayOf(x.updatedAt || x.when) === today; }).forEach(function (x) {
      published.push({ platform: x.platform, title: x.title, when: hm(x.updatedAt || x.when), link: x.url || '', feedId: x.id || '', lib: x.libraryUrl || '' });
    });
    var sched = [];
    ytJobs.filter(function (j) { return j.status !== 'published' && j.status !== 'canceled' && j.status !== 'failed'; }).forEach(function (j) {
      sched.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: '', vid: j.videoId || '', lib: j.libraryUrl || '' });
    });
    ttMine.filter(function (x) { return x.status === 'requested'; }).forEach(function (x) {
      sched.push({ platform: x.platform, title: x.title, when: x.when ? dm(x.when) + ' ' + hm(x.when) : 'بانتظار التنفيذ', link: '', cause: x.reason || '', lib: x.libraryUrl || '' });
    });
    var failed = [];
    ytJobs.filter(function (j) { return j.status === 'failed' || j.error; }).forEach(function (j) {
      failed.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: String(j.error || 'فشل من غير رسالة'), vid: j.videoId || '', lib: j.libraryUrl || '' });
    });
    ttMine.filter(function (x) { return x.status === 'failed'; }).forEach(function (x) {
      failed.push({ platform: x.platform, title: x.title, when: dm(x.when) + ' ' + hm(x.when), link: '', cause: String(x.reason || 'فشل من غير رسالة'), lib: x.libraryUrl || '' });
    });
    var canceled = [];
    ytJobs.filter(function (j) { return j.status === 'canceled'; }).forEach(function (j) {
      canceled.push({ platform: 'youtube', title: j.title, when: dm(j.when) + ' ' + hm(j.when), link: '', cause: String(j.error || j.note || 'اتلغى من غير سبب مسجّل'), vid: j.videoId || '', lib: j.libraryUrl || '' });
    });
    ttMine.filter(function (x) { return x.status === 'canceled'; }).forEach(function (x) {
      canceled.push({ platform: x.platform, title: x.title, when: dm(x.when) + ' ' + hm(x.when), link: '', cause: String(x.reason || 'اتلغى من غير سبب مسجّل'), lib: x.libraryUrl || '' });
    });
    [published, sched, failed, canceled].forEach(function (list) {
      list.forEach(function (o) { o.stats = statOf(o); });
    });
    var gnameEl = $('gname') || document.querySelector('header h1'); if (gnameEl) gnameEl.textContent = G.name;
    if ($('gplat')) $('gplat').innerHTML = '<span class="bg yt">YouTube ' + esc(G.yt) + '</span>' + G.tiktok.map(function (a) { return '<span class="bg tt">TikTok ' + esc(a) + '</span>'; }).join('') + (G.fb ? '<span class="bg fb">Facebook ' + esc(G.name) + '</span>' : '');
    count('cToday', published.length); count('cSched', sched.length); count('cFail', failed.length); count('cCancel', canceled.length);
    fill('today', published, 'مفيش حاجة اتنشرت النهاردة على منصات المجموعة دي.');
    fill('sched', sched, 'مفيش حاجة مجدولة دلوقتي.');
    fill('failed', failed, 'مفيش فشل مسجّل.');
    fill('canceled', canceled, 'مفيش حاجة اتلغت.');
    var note = 'المصدر: /api/schedule و /api/tt و /api/mine — آخر تحديث ' + hm(new Date().toISOString());
    note += ' · الأرقام تحت كل عنصر: مشاهدات/لايكات/تعليقات من /api/mine ليوتيوب ومن فيد TikTok لتيك توك. «—» يعني المصدر مرجّعش الرقم، مش صفر. أرقام كل منشور على فيسبوك مش متاحة من ميتا، فبتظهر «—».';
    if (unattr.length) note += ' · ' + unattr.length + ' عنصر في الطابور مش متسجّل عليه منصة ولا حساب، فمش محسوب على أي مجموعة.';
    setText('meta', note);
  }
  boot().catch(function (e) {
    setText('err', 'تعذر تحميل البيانات: ' + e.message);
    if ($('err')) $('err').style.display = 'block';
  });
})();
