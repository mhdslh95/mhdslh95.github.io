window.__el=function(id){var e=document.getElementById(id);if(e)return e;var t=/File$/.test(id)?'select':'div';var d=document.createElement(t);d.id=id;d.hidden=true;d.style.display='none';document.body.appendChild(d);return d;};
/* توكن جلسة الوركر: بنجيبه من جديد قبل أي كتابة عشان مايفشلش لو الصفحة قعدت مفتوحة */
window.MOU_TOKEN = function (force) {
  var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var c = window.__mouTok;
  var fresh = c && c.t && (Date.now() - c.at) < 8 * 60 * 1000;
  if (!force && fresh) return Promise.resolve(c.t);
  return fetch(W + '/api/session', { cache: 'no-store', credentials: 'include' })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) {
      var t = (j && j.token) || '';
      if (t) window.__mouTok = { t: t, at: Date.now() };
      return t || (c && c.t) || '';
    })
    .catch(function () { return (c && c.t) || ''; });
};

/* Prefer the shared platform adapter for authenticated Worker reads.
   Pages without platform-data.js retain the existing session-token fallback. */
window.MOU_API_FETCH = function (path, options) {
  options = options || {};
  if (window.PlatformData && typeof window.PlatformData.request === 'function') {
    return window.PlatformData.request(path, options);
  }
  return window.MOU_TOKEN(false).then(function (token) {
    var init = Object.assign({ cache: 'no-store', credentials: 'include' }, options);
    init.headers = Object.assign({}, options.headers || {});
    if (token && !init.headers['x-mou-tv-session']) init.headers['x-mou-tv-session'] = token;
    return fetch('https://mou-tv-publisher.mhdslh95.workers.dev' + path, init);
  });
};

;
/* every worker call must carry the dashboard session cookie */
(function(){var of=window.fetch;window.fetch=function(u,o){var s=typeof u==='string'?u:((u&&u.url)||'');if(s.indexOf('mou-tv-publisher')>=0){o=o||{};o.credentials='include';}return of.call(window,u,o);};})();

;

(function () {
  'use strict';

  // This video-hub module is shared by several pages; skip it when its own UI is absent.
  // In particular, summary.html loads hub.js for other modules but has no video-hub DOM.
  var hubRequired = ['menuBtn', 'scrim', 'side', 'chips', 'channels', 'postsWrap', 'foot', 'searchForm', 'searchFormM', 'searchInput', 'searchInputM'];
  if (!hubRequired.every(function (id) { return document.getElementById(id); })) return;

  var FEED_URL = 'https://tiktok-data.surge.sh/data.json';
  var SAVED_KEY = 'mouHub.saved.v1';
  var DRAFT_KEY = 'mouHub.drafts.v3';

  var CHANNELS = [
    { id: 'yt-enggrs',   platform: 'youtube', account: '@enggrs',       name: '@enggrs',     handle: '@enggrs',        label: 'YouTube', initials: 'EN' },
    { id: 'yt-andak',    platform: 'youtube', account: 'andakmoshkela', name: 'عندك مشكلة؟', handle: '@andakmoshkela', label: 'YouTube', initials: 'ع' },
    { id: 'tt-enggrz',   platform: 'tiktok',  account: 'enggrz',        name: '@enggrz',     handle: '@enggrz',        label: 'TikTok',  initials: 'EN' },
    { id: 'tt-mouhslah', platform: 'tiktok',  account: 'mouhslah',      name: '@mouhslah',   handle: '@mouhslah',      label: 'TikTok',  initials: 'MO' }
  ];

  var state = { feed: null, error: null, view: 'home', filter: 'all', q: '' };

  var ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg>',
    trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12z"/></svg>',
    subs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M7 3.5h10"/></svg>',
    later: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>',
    lib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/></svg>',
    yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 002.4 7.2 26 26 0 002 12c0 1.6.1 3.2.4 4.8a2.5 2.5 0 001.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 001.8-1.8c.3-1.6.4-3.2.4-4.8s-.1-3.2-.4-4.8zM10 15.2V8.8L15.5 12 10 15.2z"/></svg>',
    tt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 3c.4 2.1 1.8 3.5 3.9 3.7v2.6c-1.4.1-2.8-.3-3.9-1.1v5.9c0 3.2-2.2 5.4-5.2 5.4A5.1 5.1 0 016 14.4c0-3 2.4-5.2 5.4-5v2.7c-.3-.1-.7-.2-1-.2-1.5 0-2.6 1.1-2.6 2.5 0 1.5 1.1 2.6 2.6 2.6 1.6 0 2.7-1.1 2.7-2.8V3h3.4z"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12v17l-6-4-6 4z"/></svg>',
    saved: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h12v17l-6-4-6 4z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l12 7-12 7z"/></svg>'
  };

  var el = {
    side: document.getElementById('side'),
    chips: document.getElementById('chips'),
    channels: document.getElementById('channels'),
    posts: document.getElementById('postsWrap'),
    foot: document.getElementById('foot'),
    menu: document.getElementById('menuBtn'),
    scrim: document.getElementById('scrim'),
    search: document.getElementById('searchForm'),
    searchInput: document.getElementById('searchInput'),
    searchM: document.getElementById('searchFormM'),
    searchInputM: document.getElementById('searchInputM')
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s || '').replace(/^@/, '').toLowerCase(); }
  function nOf(v) { if (v === null || v === undefined || v === '') return null; var n = Number(v); return isNaN(n) ? null : n; }
  function fmt(n) { var v = nOf(n); return v === null ? null : v.toLocaleString('en-US'); }
  function sumOf(list, key) {
    var any = false, total = 0;
    list.forEach(function (p) { var v = nOf(p[key]); if (v !== null) { any = true; total += v; } });
    return any ? total : null;
  }
  function chById(id) { return CHANNELS.filter(function (c) { return c.id === id; })[0] || null; }
  function chOfPost(p) {
    return CHANNELS.filter(function (c) { return c.platform === p.platform && norm(c.account) === norm(p.account); })[0] || null;
  }
  function postsOf(ch) {
    if (!state.feed || !Array.isArray(state.feed.videos)) return [];
    return state.feed.videos
      .filter(function (v) { return v.platform === ch.platform && norm(v.account) === norm(ch.account); })
      .sort(function (a, b) { return String(b.postedISO || '').localeCompare(String(a.postedISO || '')); });
  }
  function allPosts() {
    if (!state.feed || !Array.isArray(state.feed.videos)) return [];
    return state.feed.videos.slice().sort(function (a, b) { return String(b.postedISO || '').localeCompare(String(a.postedISO || '')); });
  }
  function savedSet() {
    try { var raw = localStorage.getItem(SAVED_KEY); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
  }
  function toggleSaved(id) {
    var s = savedSet(); var i = s.indexOf(id);
    if (i === -1) s.push(id); else s.splice(i, 1);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(s)); } catch (e) {}
  }
  function fmtDate(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  function matchesQuery(p, ch) {
    if (!state.q) return true;
    var q = state.q.toLowerCase();
    return ((p && p.caption || '') + ' ' + (ch ? ch.name + ' ' + ch.handle : '')).toLowerCase().indexOf(q) !== -1;
  }

  function renderSide() {
    var saved = savedSet();
    var items = [
      { id: 'home', icon: ICON.home, label: 'Home' },
      { id: 'trending', icon: ICON.trend, label: 'Trending' },
      { id: 'subs', icon: ICON.subs, label: 'Subscriptions' },
      { id: 'later', icon: ICON.later, label: 'Watch Later', count: saved.length }
    ];
    var html = items.map(function (it) {
      return '<button class="item' + (state.view === it.id ? ' on' : '') + '" data-view="' + it.id + '">' +
        it.icon + '<span style="flex:1">' + it.label + '</span>' +
        (it.count ? '<span class="cnt">' + it.count + '</span>' : '') + '</button>';
    }).join('');
    html += '<div class="sep"></div><div class="label">SUBSCRIPTIONS</div>';
    html += CHANNELS.map(function (ch) {
      var posts = postsOf(ch);
      return '<button class="ch' + (state.view === ch.id ? ' on' : '') + '" data-view="' + ch.id + '">' +
        '<span class="av av ' + (ch.platform === 'tiktok' ? 'tt' : 'yt') + '">' + esc(ch.initials) + '</span>' +
        '<span class="nm">' + esc(ch.name) + '</span>' +
        '<span class="pl">' + (ch.platform === 'tiktok' ? ICON.tt : ICON.yt) + '</span>' +
        '<span class="cnt">' + posts.length + '</span>' +
      '</button>';
    }).join('');
    html += '<div class="sep"></div>' +
      '<button class="item" data-view="library">' + ICON.lib +
      '<span style="flex:1">المكتبة والرفع</span></button>';
    el.side.innerHTML = html;
  }

  function renderChips() {
    var opts = [{ id: 'all', t: 'All' }, { id: 'youtube', t: 'YouTube' }, { id: 'tiktok', t: 'TikTok' }];
    el.chips.innerHTML = opts.map(function (o) {
      return '<button class="chip' + (state.filter === o.id ? ' on' : '') + '" data-filter="' + o.id + '">' + o.t + '</button>';
    }).join('');
  }

  function chCard(ch) {
    var posts = postsOf(ch);
    var views = sumOf(posts, 'views'), likes = sumOf(posts, 'likes');
    var last = posts[0];
    var platClass = ch.platform === 'tiktok' ? 'tt' : 'yt';
    var badge = '<span class="badge ' + platClass + '">' + (ch.platform === 'tiktok' ? ICON.tt : ICON.yt) + esc(ch.label) + '</span>';
    var lastText = last ? esc((last.caption || '').replace(/\s+/g, ' ').trim() || 'بوست من غير وصف') : 'مفيش بوستات في الفيد لسه';
    return '<button class="chcard" data-view="' + ch.id + '">' +
      '<span class="av ' + platClass + '">' + esc(ch.initials) + '</span>' +
      '<span class="body">' +
        '<span class="nm">' + esc(ch.name) + badge + '</span>' +
        '<span class="hd">' + esc(ch.handle) + '</span>' +
        '<span class="row"><span>بوستات <b>' + posts.length + '</b></span>' +
          '<span>مشاهدات <b>' + (views === null ? '—' : fmt(views)) + '</b></span>' +
          '<span>لايكات <b>' + (likes === null ? '—' : fmt(likes)) + '</b></span></span>' +
        '<span class="last">' + lastText + '</span>' +
      '</span>' +
    '</button>';
  }

  function vCard(p, showChannel) {
    var ch = chOfPost(p);
    var saved = savedSet().indexOf(p.id) !== -1;
    var thumb = p.thumb
      ? '<img src="' + esc(p.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
      : '<span class="ph">' + (p.platform === 'tiktok' ? ICON.tt : ICON.yt) + '</span>';
    var views = fmt(p.views);
    var sub = [];
    if (showChannel && ch) sub.push('<span>' + esc(ch.name) + '</span>');
    sub.push('<span>' + (views === null ? 'مشاهدات —' : views + ' مشاهدة') + '</span>');
    sub.push('<span>' + esc(fmtDate(p.postedISO)) + '</span>');
    if (p.local) sub.push('<span class="wv-local">محلي · لم يُنشر</span>');
    var title = (p.caption || '').trim() || 'بوست من غير وصف';
    return '<article class="vcard" role="button" tabindex="0" data-id="' + esc(p.id) + '" aria-label="' + esc(title) + '">' +
      '<div class="vthumb">' + thumb +
        (p.duration ? '<span class="dur">' + esc(p.duration) + '</span>' : '') +
        '<span class="pl">' + (p.platform === 'tiktok' ? ICON.tt : ICON.yt) + '</span>' +
        '<button class="save' + (saved ? ' on' : '') + '" data-save="' + esc(p.id) + '" aria-label="حفظ">' + (saved ? ICON.saved : ICON.save) + '</button>' +
      '</div>' +
      '<div class="vmeta">' +
        '<span class="av ' + (p.platform === 'tiktok' ? 'tt' : 'yt') + '">' + esc(ch ? ch.initials : '?') + '</span>' +
        '<span class="txt"><span class="t">' + esc(title) + '</span>' +
          '<span class="sub">' + sub.join('<span class="dot">·</span>') + '</span></span>' +
      '</div>' +
    '</article>';
  }

  function render() {
    renderSide();
    renderChips();

    if (state.error) {
      el.channels.innerHTML = '';
      el.posts.innerHTML = '<div class="empty"><b>مش قادرين نجيب الفيد دلوقتي.</b><br>' + esc(state.error) +
        '<br>مفيش أرقام معروضة لأننا مش بنخترع أرقام.</div>';
      el.foot.textContent = '';
      return;
    }
    if (!state.feed) {
      el.channels.innerHTML = '';
      el.posts.innerHTML = '<div class="empty">جاري تحميل الفيد…</div>';
      el.foot.textContent = '';
      return;
    }

    var ch = chById(state.view);
    var pool = ch ? postsOf(ch) : allPosts();
    if (state.filter !== 'all') pool = pool.filter(function (p) { return p.platform === state.filter; });
    if (state.q) pool = pool.filter(function (p) { return matchesQuery(p, chOfPost(p)); });

    if (state.view === 'later') {
      var saved = savedSet();
      pool = allPosts().filter(function (p) { return saved.indexOf(p.id) !== -1; });
      el.channels.innerHTML = '';
      el.posts.innerHTML = '<div class="sec-head"><h2>Watch Later<span class="n">' + pool.length + '</span></h2></div>' +
        (pool.length
          ? '<div class="grid-v">' + pool.map(function (p) { return vCard(p, true); }).join('') + '</div>'
          : '<div class="empty"><b>مفيش بوستات محفوظة.</b><br>دوس على علامة الحفظ في أي بوست عشان يظهر هنا.</div>');
      el.foot.innerHTML = footText();
      return;
    }

    if (state.view === 'trending') {
      pool = pool.slice().sort(function (a, b) { return (nOf(b.views) || 0) - (nOf(a.views) || 0); });
      el.channels.innerHTML = '';
      el.posts.innerHTML = '<div class="sec-head"><h2>Trending<span class="n">' + pool.length + '</span></h2></div>' +
        (pool.length ? '<div class="grid-v">' + pool.map(function (p) { return vCard(p, true); }).join('') + '</div>'
                     : '<div class="empty">مفيش بوستات مطابقة.</div>');
      el.foot.innerHTML = footText();
      return;
    }

    if (state.view === 'subs') {
      el.channels.innerHTML = '<div class="sec-head"><h2>Subscriptions<span class="n">4 قنوات</span></h2></div>' +
        '<div class="grid-ch">' + CHANNELS.map(chCard).join('') + '</div>';
      el.posts.innerHTML = '';
      el.foot.innerHTML = footText();
      return;
    }

    if (ch) {
      var posts = postsOf(ch);
      el.channels.innerHTML = '<div class="grid-ch">' + chCard(ch) + '</div>';
      el.posts.innerHTML = '<div class="sec-head"><h2>بوستات ' + esc(ch.name) + '<span class="n">' + posts.length + '</span></h2></div>' +
        (posts.length
          ? '<div class="grid-v">' + posts.map(function (p) { return vCard(p, false); }).join('') + '</div>'
          : '<div class="empty"><b>مفيش بوستات للقناة دي في الفيد.</b><br>' + esc(ch.handle) +
            ' مش موجودة في الفيد اللي بنقراه دلوقتي — أول ما تنزل هتظهر هنا بأرقامها.</div>') +
        writerHTML(ch);
      el.foot.innerHTML = footText();
      bindWriter(ch);
      return;
    }

    el.channels.innerHTML = '<div class="grid-ch">' + CHANNELS.map(chCard).join('') + '</div>';
    el.posts.innerHTML = '<div class="sec-head"><h2>أحدث البوستات<span class="n">' + pool.length + '</span></h2></div>' +
      (pool.length ? '<div class="grid-v">' + pool.map(function (p) { return vCard(p, true); }).join('') + '</div>'
                   : '<div class="empty">مفيش بوستات مطابقة للبحث.</div>');
    el.foot.innerHTML = footText();
  }

  function footText() {
    var upd = state.feed && (state.feed.updated || state.feed.updatedAt) || '';
    return 'الأرقام من فيد tiktok-data.surge.sh زي ما هي · آخر تحديث ' + esc(upd) +
      ' · أي رقم ناقص في الفيد بيتكتب — بدل ما نخترعه.';
  }

  function drafts() {
    try { var raw = localStorage.getItem(DRAFT_KEY); return raw ? JSON.parse(raw) : {}; } catch (e) { return {}; }
  }
  function writerHTML(ch) {
    var list = drafts()[ch.id] || [];
    return '<div class="writer"><h3>كتابة بوست</h3><p>مسودة محلية بس — مفيش نشر على القناة من الصفحة دي.</p>' +
      '<textarea id="draftText" placeholder="اكتب البوست هنا…"></textarea>' +
      '<div class="row"><button class="btn brand" id="saveDraft">حفظ كمسودة</button>' +
      '<button class="btn" id="clearDraft">مسح المسودات</button></div>' +
      list.map(function (t) { return '<div class="draft">' + esc(t) + '<div class="tag">مسودة · لم تُنشر</div></div>'; }).join('') +
      '</div>';
  }
  function bindWriter(ch) {
    var save = document.getElementById('saveDraft');
    var clear = document.getElementById('clearDraft');
    if (save) save.addEventListener('click', function () {
      var ta = document.getElementById('draftText');
      var text = (ta && ta.value || '').trim();
      if (!text) return;
      var all = drafts(); all[ch.id] = (all[ch.id] || []).concat([text]);
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(all)); } catch (e) {}
      render();
    });
    if (clear) clear.addEventListener('click', function () {
      var all = drafts(); delete all[ch.id];
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(all)); } catch (e) {}
      render();
    });
  }

  function go(view) {
    if (view === 'library') { document.dispatchEvent(new CustomEvent('hub:library')); return; }
    document.body.classList.remove('library');
    state.view = view;
    closeDrawer();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function openDrawer() { el.side.classList.add('open'); el.scrim.classList.add('show'); }
  function closeDrawer() { el.side.classList.remove('open'); el.scrim.classList.remove('show'); }

  el.menu.addEventListener('click', openDrawer);
  el.scrim.addEventListener('click', closeDrawer);

  el.side.addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]');
    if (!b) return;
    go(b.getAttribute('data-view'));
  });
  el.chips.addEventListener('click', function (e) {
    var b = e.target.closest('[data-filter]');
    if (!b) return;
    state.filter = b.getAttribute('data-filter');
    render();
  });
  el.channels.addEventListener('click', function (e) {
    var b = e.target.closest('[data-view]');
    if (!b) return;
    go(b.getAttribute('data-view'));
  });
  el.posts.addEventListener('click', function (e) {
    var b = e.target.closest('[data-save]');
    if (!b) return;
    e.preventDefault();
    toggleSaved(b.getAttribute('data-save'));
    render();
  });

  function onSearch(e) {
    e.preventDefault();
    state.q = (el.searchInput.value || el.searchInputM.value || '').trim();
    if (el.searchInput.value !== state.q) el.searchInput.value = state.q;
    if (el.searchInputM.value !== state.q) el.searchInputM.value = state.q;
    render();
  }
  el.search.addEventListener('submit', onSearch);
  el.searchM.addEventListener('submit', onSearch);
  el.searchInput.addEventListener('input', function () { state.q = el.searchInput.value.trim(); el.searchInputM.value = el.searchInput.value; render(); });
  el.searchInputM.addEventListener('input', function () { state.q = el.searchInputM.value.trim(); el.searchInput.value = el.searchInputM.value; render(); });

  window.__hub = {
    allPosts: allPosts, postsOf: postsOf, chOfPost: chOfPost, CHANNELS: CHANNELS,
    state: state, render: render, esc: esc, fmt: fmt, nOf: nOf, ICON: ICON, fmtDate: fmtDate
  };

  render();

  var feedRequest = window.PlatformData && window.PlatformData.loadTikTokFeed
    ? window.PlatformData.loadTikTokFeed()
    : fetch(FEED_URL + '?_=' + Date.now(), { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      });
  feedRequest
    .then(function (data) { state.feed = data; state.error = null; if (window.__hubReady) window.__hubReady(); render(); })
    .catch(function (err) { state.error = (err && err.message) || 'خطأ في الشبكة'; render(); });
})();

;

(function () {
  'use strict';
  var H = window.__hub;
  var KEY = 'mouHub.watch.v1';

  function db() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { videos: o.videos || [], comments: o.comments || {}, likes: o.likes || {},
               dislikes: o.dislikes || {}, deleted: o.deleted || [] };
    } catch (e) { return { videos: [], comments: {}, likes: {}, dislikes: {}, deleted: [] }; }
  }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function esc(s) { return H.esc(s); }
  function fmt(v) { return H.fmt(v); }
  function announce(m) {
    var el = document.getElementById('wvLive');
    if (!el) return;
    el.textContent = '';
    setTimeout(function () { el.textContent = m; }, 30);
  }
  function toast(m) {
    var t = document.getElementById('wvToast');
    t.textContent = m; t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function rel(iso) {
    if (!iso) return '—';
    var t = new Date(String(iso).replace(' ', 'T')).getTime();
    if (isNaN(t)) return '—';
    var ms = Date.now() - t;
    if (ms < 0) return '—';
    var h = Math.floor(ms / 3600000);
    if (h < 1) return 'منذ قليل';
    if (h < 24) return 'منذ ' + h + ' ساعة';
    var d = Math.floor(ms / 86400000);
    if (d === 1) return 'منذ يوم';
    if (d === 2) return 'منذ يومين';
    if (d <= 10) return 'منذ ' + d + ' أيام';
    return 'منذ ' + d + ' يوماً';
  }
  function ytId(v) {
    if (v.embed) { var m = String(v.embed).match(/embed\/([\w-]+)/); if (m) return m[1]; }
    if (v.url) { var m2 = String(v.url).match(/(?:shorts\/|watch\?v=|youtu\.be\/)([\w-]{6,})/); if (m2) return m2[1]; }
    return null;
  }
  function platName(v) { return v.platform === 'youtube' ? 'يوتيوب' : 'تيك توك'; }
  function label(v) {
    var ch = H.chOfPost(v);
    if (ch) return ch.name;
    return v.account ? (v.platform === 'youtube' ? '@' + String(v.account).replace(/^@/, '') : '@' + String(v.account).replace(/^@/, '')) : '—';
  }
  function findVideo(id) {
    var feed = (H.state.feed && H.state.feed.videos) || [];
    for (var i = 0; i < feed.length; i++) if (String(feed[i].id) === String(id)) return feed[i];
    return null;
  }

  /* merge local videos + hide deleted, called right after the feed loads */
  window.__hubReady = function () {
    var o = db();
    if (!H.state.feed || !Array.isArray(H.state.feed.videos)) return;
    var del = {};
    o.deleted.forEach(function (i) { del[String(i)] = 1; });
    H.state.feed.videos = H.state.feed.videos.filter(function (v) { return !del[String(v.id)]; });
    o.videos.forEach(function (v) {
      if (!del[String(v.id)]) H.state.feed.videos.push(v);
    });
  };

  /* ---------- watch page ---------- */
  function cmtCard(c) {
    return '<div class="wv-cmt"><span class="ca">' + esc((c.name || 'م').charAt(0)) + '</span>' +
      '<div style="flex:1;min-width:0"><div><span class="cn">' + esc(c.name || 'محمد صلاح') + '</span> ' +
      '<span class="wv-local">محلي · لم يُنشر</span></div>' +
      '<div class="ct">' + rel(c.at) + '</div><div class="cb">' + esc(c.text) + '</div></div></div>';
  }

  function full(u){ if(!u) return ''; return /^https?:/i.test(u) ? u : 'https://tiktok-numbers.surge.sh' + (u.charAt(0)==='/'?'':'/') + u; }
  function renderWatch(v) {
    var yt = v.platform === 'youtube';
    var yid = yt ? ytId(v) : null;
    var player;
    if (yid) {
      player = '<iframe src="https://www.youtube.com/embed/' + yid + '?rel=0" title="' + esc(v.caption || '') +
        '" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    } else {
      player = (v.thumb
        ? '<img src="' + esc(full(v.thumb)) + '" alt="" loading="lazy" decoding="async">'
        : '<span class="wv-ph">' + (yt ? H.ICON.yt : H.ICON.tt) + '</span>') +
        (v.url ? '<a class="wv-openpost" href="' + esc(v.url) + '" target="_blank" rel="noopener">فتح البوست على ' + platName(v) + ' ↗</a>' : '');
    }
    var feed = (H.state.feed && H.state.feed.videos) || [];
    var others = feed.filter(function (x) { return String(x.id) !== String(v.id); }).slice(0, 8);
    var o = db();
    var cmts = o.comments[String(v.id)] || [];
    var list = cmts.length ? cmts.map(cmtCard).join('') : '<div class="wv-none">لا توجد تعليقات بعد. كن أول من يضيف تعليقاً أو ملاحظة!</div>';
    var chName = label(v);
    var initial = (chName || '?').replace(/^@/, '').charAt(0).toUpperCase();
    var wrap = document.getElementById('wv');
    wrap.innerHTML =
      '<div class="wv-top"><button class="wv-back" id="wvBack">→ الرجوع إلى لوحة التحكم</button>' +
      '<button class="wv-del" id="wvDel" aria-label="حذف الفيديو من لوحة التحكم على جهازك">حذف الفيديو</button></div>' +
      '<div class="wv-layout"><div class="wv-main">' +
        '<div class="wv-player">' + player + '</div>' +
        '<h1 class="wv-title">' + esc(v.caption || 'بدون عنوان') + '</h1>' +
        '<div class="wv-bar">' +
          '<span class="wv-ava">' + esc(initial) + '</span>' +
          '<span><span class="wv-chname">' + esc(chName) + '</span>' +
            '<span class="wv-chsub" style="display:block">' + platName(v) + ' · ' + (fmt(v.views) === null ? '—' : fmt(v.views) + ' مشاهدة') + '</span></span>' +
          '<button class="wv-sub" id="wvSub" aria-pressed="false">اشتراك</button>' +
          '<span class="wv-pills">' +
            '<button class="wv-pill" id="wvLike" aria-pressed="false" title="إعجاب محلي على جهازك">👍 ' + (fmt(v.likes) === null ? '—' : fmt(v.likes)) + '</button>' +
            '<button class="wv-pill" id="wvDis" aria-pressed="false" title="ملاحظة محلية على جهازك">👎</button>' +
            '<button class="wv-pill" id="wvShare">↗ مشاركة</button>' +
          '</span>' +
        '</div>' +
        '<div class="wv-desc"><div class="wv-stats">' + (fmt(v.views) === null ? '—' : fmt(v.views) + ' مشاهدة') +
          '<span class="dot">•</span>' + rel(v.postedISO || v.posted) +
          '<span class="dot">•</span><span class="plat">' + platName(v) + '</span></div>' +
          '<p>' + esc(v.caption || 'بدون وصف') + '</p></div>' +
        '<div class="wv-cmts"><h3>التعليقات والملاحظات (' + cmts.length + ')</h3>' +
          '<div class="wv-cmbox"><input id="wvCIn" placeholder="اكتب تعليق أو ملاحظة..."><button id="wvCSend">نشر</button></div>' +
          '<div id="wvCList">' + list + '</div></div>' +
      '</div>' +
      '<aside class="wv-side"><h3>فيديوهات أخرى في قنواتك</h3>' +
        others.map(function (x) {
          var t = (x.caption || 'بدون عنوان');
          return '<button class="wv-card" data-wid="' + esc(x.id) + '">' +
            '<span class="wv-th">' + (x.thumb ? '<img src="' + esc(x.thumb) + '" alt="" loading="lazy">' : '<span class="wv-ph">' + (x.platform === 'youtube' ? H.ICON.yt : H.ICON.tt) + '</span>') + '</span>' +
            '<span class="wv-meta"><span class="wt">' + esc(t) + '</span>' +
            '<span class="wm">' + esc(label(x)) + ' · ' + (fmt(x.views) === null ? '—' : fmt(x.views) + ' مشاهدة') + '</span></span></button>';
        }).join('') +
      '</aside></div>';

    __el('wvBack').onclick = closeWatch;

    __el('wvDel').onclick = function () {
      if (!fpGate('تحذف الفيديو من لوحة التحكم على جهازك؟', document.getElementById('wvDel'))) return;
      var d = db(), k = String(v.id);
      if (d.deleted.indexOf(k) < 0) d.deleted.push(k);
      d.videos = d.videos.filter(function (x) { return String(x.id) !== k; });
      save(d);
      if (H.state.feed && H.state.feed.videos) {
        H.state.feed.videos = H.state.feed.videos.filter(function (x) { return String(x.id) !== k; });
      }
      closeWatch(); H.render();
      announce('اتحذف الفيديو من لوحة التحكم على جهازك');
      toast('اتحذف من لوحة التحكم على جهازك');
    };

    var sub = document.getElementById('wvSub');
    var subKey = 'mouHub.sub.' + (v.platform + '|' + v.account);
    function paintSub(on) { sub.classList.toggle('on', on); sub.textContent = on ? 'مشترك ✓' : 'اشتراك'; sub.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    paintSub(localStorage.getItem(subKey) === '1');
    sub.onclick = function () {
      var on = !sub.classList.contains('on');
      paintSub(on);
      try { localStorage.setItem(subKey, on ? '1' : '0'); } catch (e) {}
    };

    var likeBtn = document.getElementById('wvLike'), disBtn = document.getElementById('wvDis');
    function paintR() {
      var d = db(), k = String(v.id);
      var liked = !!d.likes[k], disliked = !!d.dislikes[k];
      likeBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
      disBtn.setAttribute('aria-pressed', disliked ? 'true' : 'false');
      var base = H.nOf(v.likes);
      likeBtn.textContent = '👍 ' + (base === null ? (liked ? '1' : '—') : (base + (liked ? 1 : 0)));
      likeBtn.classList.toggle('on', liked);
      disBtn.classList.toggle('on', disliked);
    }
    paintR();
    likeBtn.onclick = function () {
      var d = db(), k = String(v.id);
      d.likes[k] = !d.likes[k];
      if (d.likes[k]) d.dislikes[k] = false;
      save(d); paintR();
      announce(d.likes[k] ? 'اتسجّل إعجابك محليًا' : 'اتشال إعجابك المحلي');
    };
    disBtn.onclick = function () {
      var d = db(), k = String(v.id);
      d.dislikes[k] = !d.dislikes[k];
      if (d.dislikes[k]) d.likes[k] = false;
      save(d); paintR();
    };

    __el('wvShare').onclick = function () {
      var link = v.url || '';
      if (!link) { toast('مفيش لينك للبوست ده'); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { toast('اتنسخ لينك البوست'); }, function () { toast(link); });
      } else { toast(link); }
    };

    var ci = document.getElementById('wvCIn');
    function addC() {
      var t = (ci.value || '').trim();
      if (!t) return;
      var d = db(), k = String(v.id);
      var arr = d.comments[k] || [];
      arr.push({ name: 'محمد صلاح', text: t, at: new Date().toISOString() });
      d.comments[k] = arr; save(d);
      ci.value = '';
      document.getElementById('wvCList').innerHTML = arr.map(cmtCard).join('');
      wrap.querySelector('.wv-cmts h3').textContent = 'التعليقات والملاحظات (' + arr.length + ')';
      toast('اتحفظ محليًا على جهازك · لم يُنشر');
      announce('اتضاف تعليق محلي');
    }
    __el('wvCSend').onclick = addC;
    ci.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addC(); } });

    wrap.querySelectorAll('.wv-card').forEach(function (el) {
      el.onclick = function () { openWatch(el.getAttribute('data-wid')); };
    });
    var ttl = wrap.querySelector('.wv-title');
    if (ttl) ttl.setAttribute('tabindex', '-1');
  }

  function openWatch(id) {
    var v = findVideo(id);
    if (!v) return;
    renderWatch(v);
    document.body.classList.add('watching');
    window.scrollTo(0, 0);
    var t = document.querySelector('#wv .wv-title');
    if (t) t.focus();
    try { history.replaceState(null, '', '#w=' + encodeURIComponent(id)); } catch (e) {}
  }
  function closeWatch() {
    document.body.classList.remove('watching');
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    window.scrollTo(0, 0);
  }

  /* cards open the watch page */
  document.addEventListener('click', function (e) {
    var card = e.target.closest('.vcard');
    if (card && !e.target.closest('[data-save]')) {
      openWatch(card.getAttribute('data-id'));
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var card = e.target.closest && e.target.closest('.vcard');
    if (card) { e.preventDefault(); openWatch(card.getAttribute('data-id')); }
  });

  /* ---------- bottom tabs ---------- */
  var tabs = document.querySelectorAll('.wv-tabs button');
  /* صفحات مفيهاش مودال إضافة الفيديو: نعمل عناصر مخفية عشان الإعداد ميكسرش الصفحة */
  ['wvModal','wvCancel','wvSave','wvName','wvPlat','wvCh','wvLink','wvDesc','wvChList','wvFile','wvDrop'].forEach(function (id) {
    if (!document.getElementById(id)) { var _st = document.createElement('div'); _st.id = id; _st.hidden = true; _st.style.display = 'none'; document.body.appendChild(_st); }
  });
  var modal = document.getElementById('wvModal');

  function setTab(name) {
    if (name === 'library') {
      if (document.body.classList.contains('watching')) closeWatch();
      document.dispatchEvent(new CustomEvent('hub:library'));
      return;
    }
    document.body.classList.remove('library');
    if (name === 'add') {
      if (document.body.classList.contains('watching')) closeWatch();
      if (window.__hubSetView) window.__hubSetView('addvideo');
      else location.hash = '#addvideo';
      setTimeout(function () { var n=document.getElementById('wvName'); if(n) n.focus(); }, 60);
      return;
    }
    H.state.filter = name;
    H.state.view = 'home';
    if (document.body.classList.contains('watching')) closeWatch();
    tabs.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    H.render();
    announce(name === 'all' ? 'الرئيسية: كل الفيديوهات' : (name === 'youtube' ? 'يوتيوب فقط' : 'تيك توك فقط'));
  }
  tabs.forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
  });
  document.addEventListener('hub:filter', function (e) { setTab(e.detail); });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-filter]') : null;
    if (!b) return;
    var box = b.parentNode;
    if (box) box.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.toggle('active', x === b); });
    setTab(b.getAttribute('data-filter'));
  });

  /* ---------- add video modal ---------- */
  function closeModal() {
    if (window.__hubSetView) window.__hubSetView('plib'); else location.hash = '#library';
  }
  var _wvC = document.getElementById('wvCancel'); if (_wvC) _wvC.onclick = closeModal;
  if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeModal();
  });

  var chList = document.getElementById('wvChList');
  if (chList && H && H.CHANNELS) {
    chList.innerHTML = H.CHANNELS.map(function (c) { return '<option value="' + esc(c.handle) + '">'; }).join('');
  }

  __el('wvSave').onclick = function () {
    var name = document.getElementById('wvName').value.trim();
    var plat = document.getElementById('wvPlat').value;
    var ch = document.getElementById('wvCh').value.trim();
    var link = document.getElementById('wvLink').value.trim();
    var desc = document.getElementById('wvDesc').value.trim();
    if (!name) { toast('اكتب عنوان الفيديو الأول'); return; }
    var isYt = /youtu\.?be/.test(link);
    var yid = isYt ? ytId({ url: link }) : null;
    var platform = (plat === 'تيك توك فقط') ? 'tiktok' : (isYt ? 'youtube' : 'tiktok');
    var d = db();
    var v = {
      id: 'local-' + Date.now(),
      platform: platform,
      account: (ch || 'محلي').replace(/^@/, ''),
      caption: name,
      description: desc,
      url: link,
      thumb: yid ? ('https://img.youtube.com/vi/' + yid + '/hqdefault.jpg') : null,
      views: null, likes: null, comments: null,
      postedISO: new Date().toISOString(),
      local: true
    };
    d.videos.push(v); save(d);
    if (H.state.feed && Array.isArray(H.state.feed.videos)) H.state.feed.videos.push(v);
    document.getElementById('wvName').value = '';
    document.getElementById('wvLink').value = '';
    document.getElementById('wvDesc').value = '';
    closeModal();
    H.render();
    toast('اتضاف محليًا على جهازك · لم يُنشر');
    announce('اتضاف الفيديو محليًا على جهازك ولم يُنشر');
  };

  /* deep link */
  (function deepLink() {
    var m = (location.hash || '').match(/^#w=(.+)$/);
    if (!m) return;
    var id = decodeURIComponent(m[1]);
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      if (findVideo(id)) { clearInterval(t); openWatch(id); return; }
      if (tries > 40) clearInterval(t);
    }, 250);
  })();
})();

;

(function () {
  var LIB_URL = 'library.json';
  var DUA_URL = 'dua.json';
  var FEED_URL = 'https://tiktok-data.surge.sh/data.json';
  var REQ_KEY = 'mouHub.publishReq.v1';
  var LIB_CHANNEL = 'عندك مشكلة؟ (@andakmoshkela)';
  var wrap = document.getElementById('lib');
  if (!wrap) return;

  var libData = null, libErr = null, libLoading = false;
  var duaData = null, duaErr = null, duaLoading = false;
  var feedMap = null;
  var locals = [], playUrl = null, playId = null, srvPlay = null;
  var openDays = { 1: true };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function mb(n) { return (typeof n === 'number' && n > 0) ? (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + ' م.ب' : '—'; }
  function toast(t) {
    var el = document.getElementById('wvToast');
    if (!el) return;
    el.textContent = t; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }
  function fmtDay(iso) {
    try { return new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }); } catch (e) { return '—'; }
  }
  function shortTitle(t) { return String(t || '').split('|')[0].trim() || String(t || ''); }
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }

  /* ---------- saved publish requests (this device only) ---------- */
  function reqs() { try { return JSON.parse(localStorage.getItem(REQ_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function setReq(id, obj) {
    var r = reqs(); r[id] = obj;
    try { localStorage.setItem(REQ_KEY, JSON.stringify(r)); } catch (e) {}
  }

  /* ---------- local file store (IndexedDB, this device only) ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('mouHubLib', 1);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'id' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbAll() {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var q = d.transaction('files', 'readonly').objectStore('files').getAll();
        q.onsuccess = function () { res(q.result || []); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }
  function idbPut(o) {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var q = d.transaction('files', 'readwrite').objectStore('files').put(o);
        q.onsuccess = function () { res(); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }
  function idbDel(id) {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var q = d.transaction('files', 'readwrite').objectStore('files').delete(id);
        q.onsuccess = function () { res(); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }

  /* ---------- rows ---------- */
  var FILM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m10 9.4 4.6 2.6-4.6 2.6z" fill="currentColor" stroke="none"/></svg>';
  var R = reqs();

  function reqButton(id) {
    var done = !!R[id];
    return '<button class="req" data-req="' + esc(id) + '">' + (done ? 'النص' : 'اطلب نشره') + '</button>';
  }

  function srvAbs(it) {
    var u = it.url || '';
    if (!u) return '';
    return u.indexOf('http') === 0 ? u : ('https://tiktok-numbers.surge.sh' + u);
  }
  function serverRow(it) {
    var posted = (it.posts || 0) > 0;
    var id = 'srv:' + (it.file || it.id);
    var sid = String(it.id || it.file || '');
    var open = (srvPlay === sid);
    var url = srvAbs(it);
    var meta = [];
    if (it.date) meta.push(fmtDay(it.date));
    if (it.duration) meta.push(it.duration);
    if (it.sizeBytes) meta.push(mb(it.sizeBytes));
    meta.push(it.file || '');
    return '<div class="lib-row">' +
      '<div class="lib-th">' + FILM + (it.thumb ? '<img src="https://tiktok-numbers.surge.sh' + esc(it.thumb) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '') + '</div>' +
      '<div class="lib-m"><div class="t">' + esc(it.title || it.name || it.file) + '</div>' +
      '<div class="s">' + meta.map(function (x) { return esc(x); }).join(' · ').replace(/[\w.-]+\.(mp4|mov|webm|jpg|png|webp)/g, function (m) { return '<span class="lib-ltr">' + m + '</span>'; }) +
      (posted ? '<br>' + it.posts + ' بوست في الفيد' : '<br>مفيش بوست مرتبط بيه في الفيد') + '</div>' +
      '</div>' +
      '<span class="lib-b ' + (posted ? 'done' : 'wait') + '">' + (posted ? 'اتنشر' : 'مستني') + '</span>' +
      '<div class="lib-act">' +
      (url ? '<button data-splay="' + esc(sid) + '">' + (open ? 'إخفاء' : 'تشغيل') + '</button>' : '') +
      (posted ? '' : reqButton(id)) + '</div>' +
      '</div>' +
      (open ? '<div class="lib-play"><video controls preload="none" src="' + esc(url) + '"></video></div>' : '');
  }

  function duaRow(it, day) {
    var id = 'dua:' + it.file;
    var link = '';
    if (feedMap && feedMap[it.title]) {
      var post = feedMap[it.title];
      link = '<br><a class="lib-link" href="' + esc(post.url) + '" target="_blank" rel="noopener">نفس العنوان منشور قبل كده على @enggrs ↗</a>';
    }
    return '<div class="lib-row">' +
      '<div class="lib-th">' + FILM + '</div>' +
      '<div class="lib-m"><div class="t">' + esc(shortTitle(it.title)) + '</div>' +
      '<div class="s"><span class="lib-ltr">' + esc(it.file) + '</span> · ' + esc(it.dur) + ' ث · <span class="lib-ltr">' + esc(it.channel) + '</span>' + link + '</div></div>' +
      '<span class="lib-b ' + (R[id] ? 'req' : 'wait') + '">' + (R[id] ? 'اتطلب' : 'مستني') + '</span>' +
      '<div class="lib-act">' + reqButton(id) + '</div>' +
      '</div>';
  }

  function localRow(f) {
    var open = (playId === f.id);
    return '<div class="lib-row" data-lid="' + esc(f.id) + '">' +
      '<div class="lib-th">' + FILM + '</div>' +
      '<div class="lib-m"><div class="t">' + esc(f.name) + '</div>' +
      '<div class="s">' + mb(f.size) + ' · اتضاف ' + fmtDay(f.at) + ' · على جهازك بس</div></div>' +
      '<div class="lib-act">' +
      '<button data-play="' + esc(f.id) + '">' + (open ? 'إخفاء' : 'تشغيل') + '</button>' +
      '<button class="del" data-del="' + esc(f.id) + '">حذف</button></div>' +
      '</div>' +
      (open ? '<div class="lib-play"><video controls preload="none" src="' + esc(playUrl || '') + '"></video></div>' : '');
  }

  function duaSection() {
    var head = '<div class="lib-sec"><h3>باكات الدعاء — 7 أيام<span class="n">' +
      (duaData ? duaData.days.reduce(function (a, d) { return a + d.items.length; }, 0) : 0) + '</span></h3>' +
      '<p class="lib-sub" style="margin:-4px 0 12px">الأسماء والحالة من ملف الباك اللي وصلني. مفيش بند اتنشر النهاردة، فكله "مستني". مفيش فيديو بيتحمّل أو بيتشغّل هنا.</p>';
    if (duaErr) return head + '<div class="lib-empty">مش قادرين نقرا ملف الباك (' + esc(duaErr) + ').</div></div>';
    if (duaLoading || !duaData) return head + '<div class="lib-empty">جاري تحميل الباك…</div></div>';
    var body = duaData.days.map(function (d) {
      var items = d.items;
      var chans = [];
      items.forEach(function (i) { if (chans.indexOf(i.channel) === -1) chans.push(i.channel); });
      var reqN = items.filter(function (i) { return R['dua:' + i.file]; }).length;
      return '<details class="lib-day"' + (openDays[d.day] ? ' open' : '') + ' data-day="' + d.day + '">' +
        '<summary><span>يوم ' + arNum(d.day) + '</span>' +
        '<span class="cn">' + items.length + ' بند</span>' +
        '<span class="ar"><span class="lib-ltr">' + esc(chans.join(' · ')) + '</span>' + (reqN ? ' · ' + reqN + ' طلب' : '') + '</span></summary>' +
        '<div class="inner">' + items.map(function (i) { return duaRow(i, d.day); }).join('') + '</div>' +
        '</details>';
    }).join('');
    return head + body + '</div>';
  }

  function render() {
    var items = (libData && libData.items) ? libData.items.filter(function (i) { return i.kind === 'video'; }) : [];
    var waiting = items.filter(function (i) { return !(i.posts > 0); });
    var done = items.filter(function (i) { return (i.posts || 0) > 0; });

    var html = '<div class="lib-top"><button class="wv-back" id="libBack">→ الرجوع إلى لوحة التحكم</button></div>' +
      '<h2 class="lib-h">المكتبة والرفع</h2>' +
      '<p class="lib-sub">كل حاجة هنا للعرض والطلب بس. الصفحة مش بتنشر بنفسها لأي منصة، ومفيش تشغيل تلقائي ولا تحميل لأي فيديو.</p>';

    html += duaSection();

    html += '<div class="lib-sec"><h3>مكتبة النشر على السيرفر<span class="n">' + items.length + '</span></h3>';
    if (libErr) {
      html += '<div class="lib-empty">مش قادرين نجيب مكتبة النشر دلوقتي (' + esc(libErr) + ').<br>مفيش أسماء معروضة لأننا مش بنخترع حاجة.</div>';
    } else if (libLoading || !libData) {
      html += '<div class="lib-empty">جاري تحميل مكتبة النشر…</div>';
    } else {
      html += '<h3 style="font-size:13px;color:var(--muted);margin:14px 0 8px">مستني للنشر (' + waiting.length + ')</h3>' +
        (waiting.length ? waiting.map(serverRow).join('') : '<div class="lib-empty">مفيش حاجة مستنية.</div>') +
        '<h3 style="font-size:13px;color:var(--muted);margin:18px 0 8px">اتنشر (' + done.length + ')</h3>' +
        (done.length ? done.map(serverRow).join('') : '<div class="lib-empty">مفيش بوستات مرتبطة بملفات المكتبة.</div>');
      if (libData.generatedAt) {
        html += '<p class="lib-sub" style="margin-top:12px">آخر تحديث لمكتبة النشر: ' + esc(fmtDay(libData.generatedAt)) + '</p>';
      }
    }
    html += '</div>';

    html += '<div class="lib-sec"><h3>مكتبتي على جهازك<span class="n">' + locals.length + '</span></h3>' +
      '<div class="lib-note"><b>الرفع هنا محلي بالكامل.</b> الملف بيتحفظ في متصفح جهازك بس — مش بيتبعت لأي سيرفر، ومش بينشر على يوتيوب ولا تيك توك ولا أي منصة. لو مسحت بيانات المتصفح أو فتحت من جهاز تاني، مش هتلاقيه.</div>' +
      '<div class="lib-up"><input type="file" id="libFile" accept="video/*,image/*" multiple hidden>' +
      '<button class="btn brand" id="libPick">⬆ رفع فيديو من الجهاز</button>' +
      '<span class="lib-hint">MP4 / MOV / WebM — بيتحفظ على جهازك</span></div>' +
      '<div id="libLocal">' + (locals.length
        ? locals.map(localRow).join('')
        : '<div class="lib-empty">مفيش ملفات مرفوعة على الجهاز ده لسه.<br>دوس "رفع فيديو من الجهاز" واختار ملف.</div>') + '</div></div>';

    wrap.innerHTML = html;

    __el('libBack').onclick = close;
    __el('libPick').onclick = function () { document.getElementById('libFile').click(); };
    __el('libFile').onchange = onPick;

    wrap.querySelectorAll('[data-req]').forEach(function (b) {
      b.onclick = function () { requestPublish(b.getAttribute('data-req')); };
    });
    wrap.querySelectorAll('[data-play]').forEach(function (b) {
      b.onclick = function () { togglePlay(b.getAttribute('data-play')); };
    });
    wrap.querySelectorAll('[data-splay]').forEach(function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-splay');
        srvPlay = (srvPlay === v) ? null : v;
        render();
      };
    });
    wrap.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () { remove(b.getAttribute('data-del')); };
    });
    wrap.querySelectorAll('.lib-day').forEach(function (el) {
      el.addEventListener('toggle', function () { openDays[el.getAttribute('data-day')] = el.open; });
    });
  }

  /* ---------- publish screen ---------- */
  var RO = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var PUB_ORIGIN_OK = (location.hostname === 'tiktok-numbers.surge.sh');
  var CHANS = [
    { id: 'enggrz', name: '@enggrz', sub: 'TikTok', platform: 'tiktok', av: 'EN', bg: 'linear-gradient(135deg,#f2b53c,#4facfe)', live: false },
    { id: 'mouhslah', name: '@mouhslah', sub: 'TikTok', platform: 'tiktok', av: 'MO', bg: 'linear-gradient(135deg,#ffd98a,#ffd98a)', live: false },
    { id: 'enggrs', name: '@enggrs', sub: 'YouTube', platform: 'youtube', av: 'EN', bg: '#ff0033', live: false, channelId: 'UCI3x0OaMS6ldInVmii7Uqag' },
    { id: 'andak', name: 'عندك مشكلة؟', sub: '@andakmoshkela · YouTube', platform: 'youtube', av: 'ع', bg: '#e11d48', live: true, channelId: 'UCtSdIZh4bWckBBs4FK0V63A' }
  ];
  var pubCh = null, pubLive = null, pubIds = {};
  var pubPriv = 'public';
  var PRIV_LABEL = { public: 'عام', unlisted: 'غير مدرج', private: 'خاص' };


  function findDua(file) {
    if (!duaData) return null;
    for (var k = 0; k < duaData.days.length; k++) {
      var d = duaData.days[k];
      for (var m = 0; m < d.items.length; m++) if (d.items[m].file === file) return { day: d.day, it: d.items[m] };
    }
    return null;
  }

  function currentItem() {
    var v = document.getElementById('pubFile');
    var id = v ? v.value : '';
    if (!id) return null;
    if (id.indexOf('dua:') === 0) {
      var hit = findDua(id.slice(4));
      if (!hit) return null;
      return { id: id, day: hit.day, it: hit.it, file: hit.it.file, title: hit.it.title,
               channel: hit.it.channel, desc: hit.it.desc || '', url: '' };
    }
    var file = id.slice(4);
    var it = ((libData && libData.items) || []).filter(function (x) { return (x.file || x.id) === file; })[0];
    if (!it) return null;
    var abs = it.url ? (it.url.indexOf('http') === 0 ? it.url : 'https://tiktok-numbers.surge.sh' + it.url) : '';
    var rawT = it.title || it.name || '';
    var cleanT = /^[A-Za-z0-9._\-]+$/.test(rawT) ? '' : rawT;
    return { id: id, day: 0, it: null, file: file, title: cleanT, channel: '', desc: it.description || '', url: abs };
  }

  function fillPubFiles(sel) {
    var v = document.getElementById('pubFile');
    var html = '';
    var srv = ((libData && libData.items) || []).filter(function (x) { return x.kind === 'video'; });
    if (srv.length) {
      html += '<optgroup label="مكتبة السيرفر (بتترفع من السيرفر)">';
      srv.forEach(function (i) {
        html += '<option value="srv:' + esc(i.file || i.id) + '">' + esc(i.name || i.file) + (i.url ? '' : ' — مش على السيرفر') + '</option>';
      });
      html += '</optgroup>';
    }
    if (duaData) {
      html += '<optgroup label="باكات الدعاء — ملفات مش على السيرفر">';
      duaData.days.forEach(function (d) {
        d.items.forEach(function (i) {
          html += '<option value="dua:' + esc(i.file) + '">يوم ' + arNum(d.day) + ' · بند ' + arNum(i.slot) + ' — ' + esc(shortTitle(i.title)) + '</option>';
        });
      });
      html += '</optgroup>';
    }
    v.innerHTML = html || '<option value="">مفيش ملفات متاحة</option>';
    if (sel) v.value = sel;
  }

  function probeStatus() {
    window.MOU_API_FETCH('/api/mine')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (j) {
      var items = (j && j.ok && j.items) || [];
      var byId = {};
      items.forEach(function (v) { if (v && v.channelId && !byId[v.channelId]) byId[v.channelId] = v; });
      var live = {}, ids = {};
      CHANS.forEach(function (c) {
        if (c.platform === 'youtube' && c.channelId && byId[c.channelId]) { live[c.id] = true; ids[c.id] = c.channelId; }
      });
      pubLive = live;
      pubIds = ids;
      paintChans(); paintStatus();
    }).catch(function () { });
  }

  function paintChans() {
    var box = document.getElementById('pubChs');
    if (!box) return;
    box.innerHTML = CHANS.map(function (c) {
      var live = !!(pubLive && pubLive[c.id]);
      var inner = '<span class="av" style="background:' + c.bg + '">' + esc(c.av) + '</span>' +
        '<span style="min-width:0"><span class="nm lib-ltr">' + esc(c.name) + '</span><span class="pl">' + esc(c.sub) + '</span></span>';
      if (live) {
        return '<button class="pub-ch' + (pubCh === c.id ? ' on' : '') + '" data-ch="' + c.id + '">' + inner +
          '<span class="st live">متصل</span></button>';
      }
      var why, href;
      if (c.platform === 'tiktok') {
        why = 'مفيش ربط API لتيك توك — ارفع من ستوديو تيك توك';
        href = 'https://www.tiktok.com/tiktokstudio/upload';
      } else {
        why = 'مش متصل — التوكن مش موجود، اربط القناة';
        href = RO + '/auth/start';
      }
      return '<a class="pub-ch" href="' + esc(href) + '" target="_blank" rel="noopener" style="text-decoration:none;color:inherit;cursor:pointer" title="' + esc(why) + '">' + inner +
        '<span class="st">' + esc(why) + '</span></a>';
    }).join('');
    box.querySelectorAll('[data-ch]').forEach(function (b) {
      b.onclick = function () { pubCh = b.getAttribute('data-ch'); paintChans(); paintStatus(); };
    });
  }

  function paintPriv() {
    var box = document.getElementById('pubPriv');
    if (!box) return;
    box.querySelectorAll('[data-p]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-p') === pubPriv);
      b.onclick = function () {
        pubPriv = b.getAttribute('data-p');
        paintPriv();
        paintStatus();
      };
    });
    var note = document.getElementById('pubPrivNote');
    if (!note) return;
    if (pubPriv === 'public') {
      note.className = 'pub-warn';
      note.textContent = 'الفيديو هينزل عام على يوتيوب — أي حد يقدر يلاقيه في البحث ويشوفه.';
    } else if (pubPriv === 'unlisted') {
      note.className = 'pub-warn safe';
      note.textContent = 'الفيديو هينزل غير مدرج — مش هيظهر في البحث، اللي عنده اللينك بس هو اللي يشوفه.';
    } else {
      note.className = 'pub-warn safe';
      note.textContent = 'الفيديو هينزل خاص — إنت بس اللي تقدر تشوفه.';
    }
  }

  function paintStatus() {
    var el = document.getElementById('pubStatus');
    var cur = currentItem();
    var live = !!(pubCh && pubLive && pubLive[pubCh]);
    var msg, cls = '';
    if (!pubCh) {
      msg = 'مفيش قناة متختارة — اختار قناة متصلة الأول عشان تقدر تنشر.';
      cls = ' warn';
    } else if (cur && !cur.url) {
      msg = 'الملف ده مش موجود على السيرفر (باكات الدعاء في ملفات شغل المساعد)، فمش ممكن يترفع من السيرفر. الزرار هيجهز طلب نشر بالاسم والقناة والوصف ويفتح تيليجرام.';
      cls = ' warn';
    } else if (!live) {
      msg = 'القناة دي مش مربوطة بـAPI. الزرار هيسجل الطلب ويعرض نص جاهز تنسخه.';
      cls = ' warn';
    } else {
      msg = 'النشر بيتم عن طريق API القناة. البوست ميتحسبش منشور غير لما الـAPI يأكد.';
    }
    el.className = 'pub-status' + cls;
    el.textContent = msg;
    var go = document.getElementById('pubGo');
    if (go) {
      var canGo = !!cur && !!cur.url && !!live;
      go.disabled = !canGo;
      go.textContent = canGo ? ('نشر الآن · ' + PRIV_LABEL[pubPriv]) : (!pubCh ? 'نشر (اختار قناة)' : 'نشر (القناة مش مربوطة)');
    }
  }

  var pubAutoT = null, pubAutoD = null;   /* آخر قيمة حطّها النظام — مش نص المستخدم */
  function fillPubDefaults(force) {
    var cur = currentItem();
    if (!cur) return;
    var map = { '@enggrs': 'enggrs', '@enggrz': 'enggrz', '@mouhslah': 'mouhslah' };
    var want = map[cur.channel] || (cur.url ? 'andak' : 'enggrs');
    pubCh = (pubLive && pubLive[want]) ? want : null;
    var tEl = document.getElementById('pubTitle'), dEl = document.getElementById('pubDesc');
    var tVal = (tEl.value || '').trim(), dVal = (dEl.value || '').trim();
    var tFree = force ? !tVal : (!tVal || (pubAutoT !== null && tVal === pubAutoT.trim()));
    var dFree = force ? !dVal : (!dVal || (pubAutoD !== null && dVal === pubAutoD.trim()));
    if (tFree) { tEl.value = cur.title || ''; pubAutoT = tEl.value; }
    if (dFree) { dEl.value = cur.desc || ''; pubAutoD = dEl.value; }
    updateCounts();
    autoGrow(document.getElementById('pubDesc'));
    paintChans();
    paintPriv();
    paintStatus();
  }

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(Math.max(el.scrollHeight + 2, 86), 460) + 'px';
  }

  function updateCounts() {
    var t = document.getElementById('pubTitle'), d = document.getElementById('pubDesc');
    autoGrow(d);
    document.getElementById('pubTitleCnt').textContent = t.value.length + '/100';
    document.getElementById('pubDescCnt').textContent = d.value.length + '/5000';
  }

  document.addEventListener('hub:publish', function (e) {
    var d = (e && e.detail) || {};
    if (!d.file) return;
    var tries = 0;
    (function open() {
      loadLib();
      if (!libData && tries++ < 24) { setTimeout(open, 250); return; }
      requestPublish('srv:' + d.file);
      if (d.ch) setTimeout(function () {
        var b = document.querySelector('#pubChs [data-ch="' + d.ch + '"]');
        if (b && !b.disabled) b.click();
      }, 800);
    })();
  });

  function requestPublish(id) {
    pubPriv = 'public';
    fillPubFiles(id || '');
    fillPubDefaults();
    probeStatus();
    var nb = document.querySelector('.h-nav [data-view="publish"], #hBottom [data-view="publish"]');
    if (nb) nb.click();
    else if (typeof setView === 'function') setView('publish');
    setTimeout(function () {
      autoGrow(document.getElementById('pubDesc'));
      document.getElementById('pubTitle').focus();
    }, 60);
  }

  function refreshPubPage() {
    var sel = document.getElementById('pubFile');
    fillPubFiles(sel ? sel.value : '');
    if (libData) fillPubDefaults();
    paintPriv(); paintStatus();
    loadLib();
    probeStatus();
    var n = 0;
    var iv = setInterval(function () {
      n++;
      if (libData) { clearInterval(iv); var s2 = document.getElementById('pubFile'); fillPubFiles(s2 ? s2.value : ''); fillPubDefaults(); }
      else if (n > 30) { clearInterval(iv); }
    }, 300);
  }
  document.addEventListener('hub:publish', refreshPubPage);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-view="publish"]') : null;
    if (!t) return;
    setTimeout(refreshPubPage, 80);
  });

  __el('pubFile').onchange = function () { fillPubDefaults(); };
  if ((location.hash || '').replace('#', '') === 'publish') setTimeout(refreshPubPage, 400);
  __el('pubTitle').oninput = updateCounts;
  __el('pubDesc').oninput = updateCounts;



  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); res(); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }

  function buildMessage(cur, chName, title, desc) {
    return 'طلب نشر\n' +
      'الفيديو: ' + title + '\n' +
      'الملف: ' + cur.file + (cur.it ? ' (يوم ' + cur.day + ' · بند ' + cur.it.slot + ')' : '') + '\n' +
      'القناة: ' + chName + '\n' +
      'الخصوصية: ' + (PRIV_LABEL[pubPriv] || pubPriv) + '\n' +
      'الوصف:\n' + desc;
  }

  function copyFallbackUI(st, text, prefix) {
    st.className = 'pub-status warn';
    st.innerHTML = esc(prefix) + '<br><button class="pub-copy2" style="margin-top:8px;height:34px;padding:0 14px;border-radius:9px;border:0;background:#0284c7;color:#e6ecf8;font-size:12.5px;font-weight:700">انسخ الطلب</button>';
    var b = st.querySelector('.pub-copy2');
    if (b) b.onclick = function () {
      copyText(text).then(function () { toast('الطلب اتنسخ — ابعتهولي في الشات'); })
        .catch(function () { toast('مش قادر أنسخ'); });
    };
  }

  function sendToTelegram(text) {
    var share = 'https://t.me/share/url?url=' + encodeURIComponent('https://mou-creator-hub.surge.sh') + '&text=' + encodeURIComponent(text);
    copyText(text).then(function () {
      toast('الطلب اتسجل — الرسالة في الكليبورد، وبنفتح تيليجرام');
      window.open(share, '_blank', 'noopener');
    }).catch(function () {
      toast('اتسجل الطلب — بس مش قادر أنسخ، بنفتح تيليجرام');
      window.open(share, '_blank', 'noopener');
    });
  }

  __el('pubGo').onclick = function () {
    var cur = currentItem();
    if (!cur) { toast('اختار ملف الأول'); return; }
    if (!pubCh) { toast('اختار قناة متصلة الأول'); var stx = document.getElementById('pubStatus'); if (stx) { stx.className = 'pub-status warn'; stx.textContent = 'مفيش قناة متختارة — مفيش حاجة هتتنشر.'; } return; }
    var title = document.getElementById('pubTitle').value.trim();
    var desc = document.getElementById('pubDesc').value.trim();
    if (!title) { toast('اكتب العنوان الأول'); document.getElementById('pubTitle').focus(); return; }
    if (!(pubLive && pubLive[pubCh])) {
      copyFallbackUI(document.getElementById('pubStatus'), buildMessage(cur, (CHANS.filter(function (x) { return x.id === pubCh; })[0] || {}).name || pubCh, title, desc), 'القناة دي مش مربوطة بالـAPI، فمش ممكن تنشر عليها من هنا. الطلب اتسجل على جهازك — انسخه وابعتهولي وأنا أنفذه على القناة الصح.');
      return;
    }
    var c = CHANS.filter(function (x) { return x.id === pubCh; })[0];
    var chName = c ? (c.name + (c.sub ? ' · ' + c.sub : '')) : pubCh;
    var text = buildMessage(cur, chName, title, desc);
    setReq(cur.id, { at: new Date().toISOString(), label: title, channel: chName, desc: desc, text: text });
    render();

    var st = document.getElementById('pubStatus');
    if (cur.url && pubLive && pubLive[pubCh]) {
      st.className = 'pub-status';
      st.textContent = 'بنرفع من السيرفر…';
      var MIRR = { 'up_1e66a802b4344c5a88527f0fa4642a60': 'ramadan-coming', 'up_aba5b17dbed8477aa8c937a7714256ce': 'three-rajab', 'up_4eb1abb51c6d4ff0b48f48ae274fc967': 'rajab-sin' };
      var mm = /\/media\/(up_[A-Za-z0-9]+)/.exec(cur.url || '');
      var srcUrl = cur.url;
      if (mm) {
        if (!MIRR[mm[1]]) { st.className = 'pub-status warn'; st.textContent = 'الملف ده على مكتبة السيرفر بس السيرفر حالياً مش قادر يقراه لنفسه، ولسه مفيش له نسخة على مصدر النشر. مفيش حاجة اتنشرت. ابعت الطلب للمساعد يجهزه.'; return; }
        srcUrl = 'https://tiktok-data.surge.sh/media/' + MIRR[mm[1]] + '.mp4';
      }
      window.MOU_TOKEN(true)
        .then(function (tok) {
          if (!tok) throw new Error('مفيش توكن جلسة');
          return fetch(RO + '/api/publish', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-mou-tv-session': tok },
            body: JSON.stringify({ libraryUrl: srcUrl, title: title, description: desc, privacyStatus: pubPriv, channelId: pubIds[pubCh] || undefined })
          }).then(function (r) { return r.json().then(function (j2) { return { status: r.status, body: j2 }; }); });
        })
        .then(function (res) {
          var b = res.body || {};
          if (b.state === 'published' && b.url) {
            st.className = 'pub-status ok';
            st.innerHTML = 'اتنشر فعلاً على ' + esc(b.channelTitle || 'القناة') +
              ' — videoId: ' + esc(b.videoId || '—') +
              ' — privacyStatus: ' + esc(b.privacyStatus || '—') +
              '<br><a href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc(b.url) + '</a>';
          } else if (b.reauth) {
            st.className = 'pub-status warn';
            st.textContent = 'التوكن باظ. القناة محتاجة توكن جديد قبل النشر.';
          } else {
            st.className = 'pub-status warn';
            st.textContent = 'الرفع ما نجحش: ' + (b.reason || ('HTTP ' + res.status)) + ' — مفيش حاجة اتنشرت.';
          }
        })
        .catch(function (err) {
          st.className = 'pub-status warn';
          copyFallbackUI(st, text, 'الرفع الحقيقي ما اشتغلش من الصفحة دي (' + ((err && err.message) || 'خطأ') + '). مفيش حاجة اتنشرت.');
        });
      return;
    }

    copyFallbackUI(st, text, 'القناة دي مش مربوطة بـAPI، أو الملف مش على السيرفر — فمفيش رفع حقيقي ممكن من هنا. الطلب اتسجل على جهازك: انسخه وابعتهولي وأنا أنفذ النشر من السيرفر.');
  };

  /* ---------- actions ---------- */
  function togglePlay(id) {
    if (playId === id) { if (playUrl) URL.revokeObjectURL(playUrl); playUrl = null; playId = null; render(); return; }
    var f = locals.filter(function (x) { return x.id === id; })[0];
    if (!f || !f.blob) { toast('الملف مش موجود على الجهاز'); return; }
    if (playUrl) URL.revokeObjectURL(playUrl);
    playUrl = URL.createObjectURL(f.blob);
    playId = id;
    render();
  }

  function remove(id) {
    idbDel(id).then(function () {
      if (playId === id) { if (playUrl) URL.revokeObjectURL(playUrl); playUrl = null; playId = null; }
      return refreshLocals();
    }).then(function () {
      render(); toast('اتمسح من جهازك');
    }).catch(function () { toast('مش قادر أمسح الملف'); });
  }

  function onPick(e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    var chain = Promise.resolve(), added = 0, failed = 0;
    files.forEach(function (f) {
      chain = chain.then(function () {
        return idbPut({ id: 'f' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), name: f.name, size: f.size, type: f.type, at: new Date().toISOString(), blob: f })
          .then(function () { added++; })
          .catch(function () { failed++; });
      });
    });
    chain.then(function () { return refreshLocals(); }).then(function () {
      render();
      if (added && !failed) toast('اتحفظ على جهازك · مش اتنشر');
      else if (added && failed) toast('اتحفظ ' + added + ' · ' + failed + ' ملف مش قادر يتحفظ (مساحة؟)');
      else toast('مش قادر أحفظ الملف على الجهاز — يمكن المساحة مش كفاية');
    });
  }

  function refreshLocals() {
    return idbAll().then(function (rows) {
      locals = (rows || []).sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });
    }).catch(function () { locals = []; });
  }

  /* ---------- data ---------- */
  function getJSON(url, tag) {
    return fetch(url + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  function loadLib() {
    if (libData || libLoading) return;
    libLoading = true; render();
    getJSON(LIB_URL)
      .then(function (d) { libData = d; libErr = null; })
      .catch(function (err) { libErr = (err && err.message) || 'خطأ في الشبكة'; })
      .then(function () { libLoading = false; render(); });
  }
  function loadDua() {
    if (duaData || duaLoading) return;
    duaLoading = true; render();
    getJSON(DUA_URL)
      .then(function (d) { duaData = d; duaErr = null; })
      .catch(function (err) { duaErr = (err && err.message) || 'خطأ في الشبكة'; })
      .then(function () { duaLoading = false; render(); });
  }
  function loadFeedMap() {
    if (feedMap) return;
    getJSON(FEED_URL).then(function (f) {
      var vids = (f && f.videos) || [];
      var byTitle = {}, dup = {};
      if (duaData) {
        duaData.days.forEach(function (d) { d.items.forEach(function (i) { byTitle[i.title] = (byTitle[i.title] || 0) + 1; }); });
      }
      var map = {};
      vids.forEach(function (v) {
        if (v.platform !== 'youtube') return;
        var cap = (v.caption || '').trim();
        if (!cap || byTitle[cap] !== 1) return;
        map[cap] = { url: v.url || '', posted: v.posted || '' };
      });
      feedMap = map;
      render();
    }).catch(function () { feedMap = {}; });
  }

  /* ---------- open / close ---------- */
  function open() {
    document.body.classList.remove('watching');
    document.body.classList.add('library');
    document.querySelectorAll('.wv-tabs button').forEach(function (b) {
      var on = b.getAttribute('data-tab') === 'library';
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    window.scrollTo(0, 0);
    playId = null;
    if (playUrl) { URL.revokeObjectURL(playUrl); playUrl = null; }
    render();
    refreshLocals().then(function () { render(); });
    loadLib();
    loadDua();
    loadFeedMap();
  }
  function close() {
    document.body.classList.remove('library');
    if (playUrl) { URL.revokeObjectURL(playUrl); playUrl = null; playId = null; }
    document.querySelectorAll('.wv-tabs button').forEach(function (b) {
      var on = b.getAttribute('data-tab') === 'all';
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    window.scrollTo(0, 0);
  }

  document.addEventListener('hub:library', open);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('library')) close();
  });
})();

;

(function () {
  'use strict';
  var WORKER = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var FEED = 'https://tiktok-data.surge.sh/data.json';
  var TT_STUDIO = 'tiktok.json';
  var TITLES = {overview:'الرئيسية',channels:'القنوات',content:'إدارة المحتوى',analytics:'التحليلات',calendar:'جدول النشر',top:'أفضل الفيديوهات',settings:'الإعدادات'};
  var state = {status:null, statusErr:null, feed:null, feedErr:null, mine:[], mineErr:null, pg:null, daily:null, dailyErr:null, view:'dashboard', filter:'all', q:'', pl:'all'};

  var lib = document.getElementById('lib');
  var host = document.getElementById('contentHost');
  if (lib && host) host.appendChild(lib);

  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(n){ return (typeof n === 'number' && isFinite(n)) ? n.toLocaleString('en-US') : '—'; }
  function setText(id, v){ var el = document.getElementById(id); if (el) el.textContent = v; }
  function $(id){ return document.getElementById(id) || window.__el(id); }

  /* ---------- views ---------- */
  var HIST = {skip: false};
  function pushView(v) {
    try {
      history.pushState({hub: v, pf: state.pf, vid: state.vid}, '', location.pathname + location.search + '#' + ((typeof PAGE_ROUTE !== 'undefined' && PAGE_ROUTE[v]) || v));
    } catch (e) {}
  }
  var PARENT={overview:'dashboard',daily:'dashboard',search:'dashboard',
    content:'plib',shorts:'plib',captions:'plib',addvideo:'plib',
    schedule:'publish',manage:'publish',
    
    channels:'accounts',platform:'analytics',page:'channels',vid:'analytics',video:'analytics',top:'analytics',
    words:'analytics',subs:'analytics',suggest:'analytics',similar:'analytics',
    report:'reports',backup:'settings'};
  var PAGE_LABEL={dashboard:'لوحة المعلومات',accounts:'الحسابات',plib:'مكتبة الميديا',
    content:'مركز الرفع',publish:'النشر',calendar:'التقويم',drafts:'المسودات',analytics:'التحليلات',
    comments:'التعليقات',automation:'الأتمتة',monitoring:'مراقبة السيرفر',team:'الفريق والصلاحيات',
    reports:'التقارير',report:'التقارير',office:'المكتب',models:'الموديلات',score:'التقييم',settings:'الإعدادات',more:'المزيد',overview:'لوحة المعلومات',channels:'القنوات'};
  var PAGE_ROUTE={overview:'dashboard',plib:'library',content:'upload',report:'reports'};
  function highlightPage(v){
    var pg = PAGE_LABEL[v] ? v : (PARENT[v]||'dashboard');
    if (pg === 'content') pg = 'library';
    if (pg === 'report') pg = 'reports';
    if (pg === 'plib') pg = 'library';
    var bs=document.querySelectorAll('[data-pg]');
    for(var i=0;i<bs.length;i++) bs[i].classList.toggle('active', bs[i].getAttribute('data-pg')===pg);
  }
  function paintSubbar(v){
    var sec=document.getElementById('hv-'+v); if(!sec) return;
    var old=sec.querySelector('.subbar'); if(old) old.parentNode.removeChild(old);
    var p=PARENT[v]; if(!p) return;
    var bar=document.createElement('div'); bar.className='subbar';
    var b=document.createElement('button'); b.type='button';
    b.textContent='رجوع إلى '+PAGE_LABEL[p];
    b.addEventListener('click', function(){ setView(p); });
    bar.appendChild(b);
    sec.insertBefore(bar, sec.firstChild);
  }
  function setView(v) {
    if(v==='facebook')v='overview';
    if(v==='home')v='overview';
    if(v==='library')v='plib';
    if(v==='upload')v='content';
    if(v==='reports')v='report';
    if(v==='dashboard'||v==='overview')v='dashboard';
    if(v==='more')v='more';
        var prev = state.view;
    state.view = v;
    var views = document.querySelectorAll('.h-view');
    for (var i = 0; i < views.length; i++) views[i].classList.toggle('on', views[i].id === 'hv-' + v);
    var btns = document.querySelectorAll('[data-view]');
    for (var j = 0; j < btns.length; j++) {
      if (btns[j].tagName === 'BUTTON') btns[j].classList.toggle('active', btns[j].getAttribute('data-view') === v);
    }
    if (v === 'content') {
      document.dispatchEvent(new CustomEvent('hub:library'));
    } else if (v === 'calendar') {
      document.dispatchEvent(new CustomEvent('hub:cal'));
    } else if (v === 'shorts') {
      document.dispatchEvent(new CustomEvent('hub:shorts'));
    } else if (v === 'backup') {
      document.dispatchEvent(new CustomEvent('hub:backup'));
    } else if (v === 'publish') {
      document.dispatchEvent(new CustomEvent('hub:publish'));
    } else if (v === 'plib') {
      renderPlib();
    } else if (v === 'daily') {
      renderDaily();
      if (!state.daily) loadDaily();
    } else if (v === 'platform') {
      renderPlatformView();
    } else if (v === 'page') {
      renderChannelPage();
    } else if (v === 'vid') {
      renderVideoPage();
    } else if (document.body.classList.contains('library')) {
      var all = document.querySelector('.wv-tabs button[data-tab="all"]');
      if (all) all.click(); else document.body.classList.remove('library');
    }
    highlightPage(v);
    paintSubbar(v);
    try { document.dispatchEvent(new CustomEvent('hub:page', { detail: { view: v } })); } catch (e) {}
    window.scrollTo(0, 0);
    if (!HIST.skip && prev !== v) pushView(v);
  }
  /* زر السهم وزرار الرجوع في الموبايل بيمشوا بنفس الطريق:
     فيديو → المنصة → الرئيسية، ومش بيخرجوا من اللوحة */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.vd-back') : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (history.state && history.state.hub) history.back();
    else setView(b.getAttribute('data-view') || 'overview');
  }, true);
  window.addEventListener('popstate', function (e) {
    var s = e.state || {};
    HIST.skip = true;
    if (s.pf) state.pf = s.pf;
    if (s.vid) state.vid = s.vid;
    setView(s.hub || 'overview');
    HIST.skip = false;
  });
  window.__hubSetView = setView;
  /* Shared Creator Hub sidebar: use local SPA panels when present, otherwise
     navigate to the page that owns the requested section. */
  var SIDEBAR_ROUTES = {
    dashboard: '/',
    library: '/library.html',
    publish: '/publish.html',
    calendar: '/calendar.html',
    drafts: '/drafts.html',
    comments: '/comments.html',
    monitoring: '/monitoring.html',
    analytics: '/social.html',
    reports: '/report.html'
  };
  function markCurrentSidebarPage() {
    var path = location.pathname;
    var active = {
      '/': 'dashboard',
      '/index.html': 'dashboard',
      '/library.html': 'library',
      '/publish.html': 'publish',
      '/calendar.html': 'calendar',
      '/drafts.html': 'drafts',
      '/comments.html': 'comments',
      '/monitoring.html': 'monitoring',
      '/social.html': 'analytics',
      '/report.html': 'reports'
    }[path];
    if (!active) return;
    var items = document.querySelectorAll('.navItem[data-pg]');
    for (var i = 0; i < items.length; i++) {
      var selected = items[i].getAttribute('data-pg') === active;
      items[i].classList.toggle('active', selected);
      if (selected) items[i].setAttribute('aria-current', 'page');
      else items[i].removeAttribute('aria-current');
    }
  }
  markCurrentSidebarPage();
  document.addEventListener('click', function (e) {
    var item = e.target && e.target.closest ? e.target.closest('.navItem[data-view]') : null;
    if (!item) return;
    var requested = item.getAttribute('data-view') || '';
    var internal = requested;
    if (internal === 'library') internal = 'plib';
    if (internal === 'reports') internal = 'report';
    var panel = document.getElementById('hv-' + internal);
    e.preventDefault();
    e.stopImmediatePropagation();
    if (panel) {
      setView(internal);
      return;
    }
    var destination = SIDEBAR_ROUTES[requested];
    if (!destination) return;
    var current = location.pathname;
    if (current === destination || (destination === '/' && (current === '/index.html' || current === '/dash.html'))) return;
    location.assign(destination);
  }, true);
  /* Sections with no panel and no route would be dead buttons: hide them. */
  (function hideUnavailableSections() {
    var dead = { accounts: 1, automation: 1, team: 1 };
    var items = document.querySelectorAll('.navItem[data-view]');
    for (var i = 0; i < items.length; i++) {
      var v = items[i].getAttribute('data-view') || '';
      if (!dead[v]) continue;
      items[i].style.display = 'none';
      items[i].setAttribute('aria-hidden', 'true');
    }
  })();
  var navBtns = document.querySelectorAll('[data-view]:not(.navItem)');
  for (var n = 0; n < navBtns.length; n++) {
    navBtns[n].addEventListener('click', function () { setView(this.getAttribute('data-view')); });
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== document.body && t.id !== 'lib') { t = t.parentNode; }
    if (!t || t.id !== 'lib') return;
    var el = e.target.closest ? e.target.closest('button, a') : null;
    if (el && el.textContent.indexOf('الرجوع') >= 0) setView('overview');
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('library')) setView('overview');
  });

  /* ---------- channels model ---------- */
  function connected() {
    var st = state.status, out = [];
    if (st && st.channels && st.channels.length) {
      st.channels.forEach(function (c) {
        out.push({platform:'youtube', title:c.title || 'قناة يوتيوب', handle:c.handle || '', id:c.id || '', status:'connected'});
      });
    } else if (st && st.connected) {
      out.push({platform:'youtube', title:st.channelTitle || 'قناة يوتيوب', handle:'', id:st.channelId || '', status:'connected'});
    }
    return out;
  }
  function dataOnly() {
    var out = [], linked = {}, feed = state.feed;
    connected().forEach(function (c) {
      var h = String(c.handle || '').replace(/^@/, '').toLowerCase();
      if (h) linked[h] = true;
      var t = String(c.title || '').replace(/^@/, '').toLowerCase();
      if (t) linked[t] = true;
    });
    if (!feed || !feed.videos) return out;
    var seen = {};
    feed.videos.forEach(function (v) {
      var acc = String(v.account || '').replace(/^@+/, '');
      if (!acc || linked[acc.toLowerCase()]) return;
      var key = v.platform + ':' + acc;
      if (seen[key]) { seen[key].videos++; seen[key].views += (v.views || 0); return; }
      seen[key] = {platform:v.platform, title:'@' + acc, handle:'@' + acc, id:'', status:'data', videos:1, views:(v.views || 0)};
      out.push(seen[key]);
    });
    return out;
  }
  function allChannels() {
    var conn = connected(), rest = dataOnly();
    var byId = {}, byHandle = {}, byTitle = {};
    conn.forEach(function (c) {
      if (c.id) byId[c.id] = 1;
      var h = String(c.handle || '').replace(/^@/, '').toLowerCase(); if (h) byHandle[h] = 1;
      var t = ytNorm(c.title); if (t) byTitle[t] = 1;
      var sn = ytSnapFor(c);
      if (sn) {
        if (sn.id) byId[sn.id] = 1;
        var sh = String(sn.handle || '').replace(/^@/, '').toLowerCase(); if (sh) byHandle[sh] = 1;
        var st = ytNorm(sn.title); if (st) byTitle[st] = 1;
      }
    });
    var seenH = {};
    return conn.concat(rest.filter(function (c) {
      if (c.id && byId[c.id]) return false;
      var h = String(c.handle || '').replace(/^@/, '').toLowerCase();
      if (h && byHandle[h]) return false;
      var t = ytNorm(c.title);
      if (t && byTitle[t]) return false;
      if (h) { if (seenH[h]) return false; seenH[h] = 1; }
      return true;
    }));
  }

  var PICO = {
    youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10.2 9.6 5 2.4-5 2.4z" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.8a5 5 0 0 1-1.2-3.3h-3v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.3a5.9 5.9 0 1 0 4.8 5.8V8.6a8 8 0 0 0 4.1 1.2V6.7a5 5 0 0 1-2.9-1z"/></svg>'
  };

  var YT_SNAP={t:0,map:{}};
  (function(){try{var raw=localStorage.getItem('ytSnap.v1');if(raw){var j=JSON.parse(raw);if(j&&j.t&&Date.now()-j.t<600000)YT_SNAP=j}}catch(e){}})();
  function ytNorm(x){ return String(x==null?'':x).replace(/[\u0640\u064B-\u0652]/g,'').replace(/\s+/g,' ').trim().toLowerCase(); }
  function ytSnapFor(c){
    var m=YT_SNAP.map||{}, k;
    if(c.id&&m[c.id]) return m[c.id];
    var h=String(c.handle||'').replace(/^@/,'').toLowerCase();
    if(h&&m['@'+h]) return m['@'+h];
    var t=ytNorm(c.title);
    if(t){ for(k in m){ if(m[k]&&ytNorm(m[k].title)===t) return m[k]; } }
    return null;
  }
  function ytSnapLoad(){
    if(YT_SNAP.t&&Date.now()-YT_SNAP.t<600000){ try{renderYtHome()}catch(e){} return; }
    window.MOU_API_FETCH('/api/channels')
      .then(function(r){return r.ok?r.json():null})
      .then(function(j){
        if(!j||!j.channels) return;
        var map={};
        (j.channels||[]).forEach(function(ch){ ch.stale=!!j.stale; if(ch.id)map[ch.id]=ch; if(ch.handle)map[String(ch.handle).toLowerCase()]=ch; });
        YT_SNAP={t:Date.now(),map:map};
        try{localStorage.setItem('ytSnap.v1',JSON.stringify(YT_SNAP))}catch(e){}
        try{renderYtHome()}catch(e){}
        try{renderChannelList()}catch(e){}
      }).catch(function(){});
  }
  function renderYtHome(){
    var box=document.getElementById('ytHomeList'), card=document.getElementById('ytHomeCard');
    if(!box||!card) return;
    var m=YT_SNAP.map||{}, seen={}, list=[];
    Object.keys(m).forEach(function(k){ var ch=m[k]; if(!ch||!ch.id||seen[ch.id]) return; seen[ch.id]=1; if(ch.subs==null&&ch.views==null) return; list.push(ch); });
    if(!list.length) return;
    card.style.display='';
    var pill=document.getElementById('ytHomePill'); if(pill) pill.textContent=list.length+' قناة';
    box.innerHTML=list.map(function(ch){
      var meta=num(ch.subs)+' مشترك · '+num(ch.views)+' مشاهدة · '+num(ch.videos)+' فيديو';
      var when='لايف';
      if(ch.asOf&&(ch.source==='snapshot'||ch.stale)){ var d=new Date(ch.at||ch.asOf); when='آخر تحديث '+(!isNaN(d.getTime())?d.toLocaleString('ar-EG',{hour:'numeric',minute:'2-digit',timeZone:'Africa/Cairo'}):String(ch.asOf)); }
      return '<div class="h-ch-row"><div class="h-pico yt">'+PICO.youtube+'</div><div class="tx"><b dir="auto">'+esc(ch.title||ch.handle||'قناة')+'</b><small dir="auto">'+esc((ch.handle?ch.handle+' · ':'')+meta+' · '+when)+'</small></div></div>';
    }).join('');
  }
  function accRefOf(c) {
    if (!c) return null;
    var i, h;
    if (c.platform === 'youtube') {
      var sn = ytSnapFor(c) || {};
      var cid = c.id || sn.id || '';
      h = String(c.handle || sn.handle || '').replace(/^@/, '').toLowerCase();
      var t = ytNorm(c.title || sn.title || '');
      for (i = 0; i < ACCOUNTS.yt.length; i++) {
        if (cid && ACCOUNTS.yt[i].chId === cid) return { key: 'yt', k: ACCOUNTS.yt[i].k };
        if (h && String(ACCOUNTS.yt[i].handle).replace(/^@/, '').toLowerCase() === h) return { key: 'yt', k: ACCOUNTS.yt[i].k };
        if (t && ytNorm(ACCOUNTS.yt[i].name) === t) return { key: 'yt', k: ACCOUNTS.yt[i].k };
      }
      return null;
    }
    h = String(c.account || c.handle || c.title || '').replace(/^@+/, '').toLowerCase();
    for (i = 0; i < ACCOUNTS.tt.length; i++) { if (ACCOUNTS.tt[i].k.toLowerCase() === h) return { key: 'tt', k: ACCOUNTS.tt[i].k }; }
    return null;
  }
  function chRow(c) {
    var sub = c.platform === 'youtube' ? 'YouTube' : 'TikTok';
    if (c.handle) sub = c.handle + ' · ' + sub;
    var sn = c.platform === 'youtube' ? ytSnapFor(c) : null;
    if (sn) {
      sub = (c.handle ? (c.handle + ' · ') : '') + num(sn.subs) + ' مشترك · ' + num(sn.views) + ' مشاهدة · ' + num(sn.videos) + ' فيديو';
      if (sn.asOf && (sn.source === 'snapshot' || sn.stale)) {
        var sd = new Date(sn.at || sn.asOf);
        var st = 'سابق';
        if (!isNaN(sd.getTime())) st = sd.toLocaleString('ar-EG', {hour:'numeric', minute:'2-digit', timeZone:'Africa/Cairo'});
        sub += ' · آخر تحديث ' + st;
      } else { sub += ' · لايف'; }
    }
    else if (c.status === 'connected') { if (c.id) sub += ' · ' + c.id; }
    else sub += ' · ' + num(c.videos) + ' فيديو · ' + num(c.views) + ' مشاهدة';
    var pill = c.status === 'connected' ? '<span class="h-pill ok">متصل</span>' : '<span class="h-pill data">بيانات فقط</span>';
    var ref = accRefOf(c);
    var open = ref ? ' data-page="' + ref.key + ':' + ref.k + '" role="button" tabindex="0" aria-label="افتح صفحة القناة"' : '';
    return '<div class="h-ch-row"' + open + '><div class="h-pico ' + (c.platform === 'youtube' ? 'yt' : 'tt') + '">' + PICO[c.platform] + '</div>'
      + '<div class="tx"><b>' + esc(c.title) + '</b><small dir="auto">' + esc(sub) + '</small></div>' + pill + '</div>';
  }

  /* ---------- videos ---------- */
  function videos() {
    return allVideos().sort(function (a, b) { return (b.views || 0) - (a.views || 0); });
  }
  /* كل الفيديوهات: فيد القنوات + فيديوهات يوتيوب الراجعة من الـAPI */
  function allVideos() {
    var out = ((state.feed && state.feed.videos) || []).slice(), seen = {};
    out.forEach(function (v) { seen[String(v.id)] = 1; });
    (ACCOUNTS.yt || []).forEach(function (a) {
      ytVideosOf(a.chId).forEach(function (v) {
        if (!seen[String(v.id)]) { seen[String(v.id)] = 1; out.push(v); }
      });
    });
    return out;
  }
  function isoDur(iso) {
    var m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
    if (!m) return '';
    var h = +m[1] || 0, mi = +m[2] || 0, se = +m[3] || 0;
    return (h ? h + ':' : '') + String(mi).padStart(h ? 2 : 1, '0') + ':' + String(se).padStart(2, '0');
  }
  function ytVideosOf(chId) {
    return (state.mine || []).filter(function (v) { return v.channelId === chId; }).map(function (v) {
      return {
        id: String(v.videoId), platform: 'youtube', account: '', caption: v.title || '',
        postedISO: v.publishedAt || '', duration: isoDur(v.duration),
        views: (typeof v.views === 'number' && isFinite(v.views)) ? v.views : null,
        likes: (typeof v.likes === 'number' && isFinite(v.likes)) ? v.likes : null,
        comments: (typeof v.comments === 'number' && isFinite(v.comments)) ? v.comments : null,
        thumb: v.thumb || null,
        embed: 'https://www.youtube.com/embed/' + encodeURIComponent(v.videoId)
      };
    });
  }
  function ttVideosOf(acct) {
    return videos().filter(function (v) {
      return v.platform === 'tiktok' && String(v.account || '').replace(/^@/, '') === acct;
    });
  }
  function accountVideos(key, acc) {
    if (key === 'yt') return ytVideosOf(acc.chId);
    if (key === 'tt') return ttVideosOf(acc.k);
    return [];
  }
  function accountFigure(key, acc) {
    var sn = key === 'yt' ? ytSnapFor({ id: acc.chId, handle: acc.handle, title: acc.name }) : null;
    if (sn && sn.views != null) return { n: num(sn.views), l: 'مشاهدة القناة' };
    var vids = accountVideos(key, acc);
    if (!vids.length) return { n: '—', l: 'مشاهدة' };
    var views = vids.reduce(function (a, v) { return a + (v.views || 0); }, 0);
    return { n: num(views), l: 'مشاهدة من فيديوهاتنا' };
  }
  function videoRow(v, i) {
    var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
    var cap = String(v.caption || '').trim();
    if (cap.length > 90) cap = cap.slice(0, 88) + '…';
    var meta = num(v.views) + ' مشاهدة';
    if (v.duration) meta += ' · ' + v.duration;
    meta += ' · ' + (v.platform === 'youtube' ? 'YouTube' : 'TikTok');
    return '<div class="h-top-row"><div class="h-thumb"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l12 7-12 7z"/></svg></div>'
      + '<div class="tx"><b dir="auto">' + esc(cap || 'بدون عنوان') + '</b><small>' + esc(meta) + '</small></div>'
      + (medal ? '<span class="h-medal">' + medal + '</span>' : '') + '</div>';
  }

  /* ---------- one video / one post page ---------- */
  function vdStat(label, val) {
    return '<div><b>' + (typeof val === 'number' && isFinite(val) ? num(val) : 'غير متاح') + '</b><span>' + label + '</span></div>';
  }
  function renderVideoPage() {
    var sel = state.vid;
    var player = $('vdPlayer'), stats = $('vdStats'), cm = $('vdComments'), title = $('vdTitle'), sub = $('vdSub');
    if (!player) return;
    var wn = $('vdWhen'); if (wn) wn.textContent = '';
    if (!sel) { player.innerHTML = ''; stats.innerHTML = ''; cm.innerHTML = ''; return; }
    var all = (state.feed && state.feed.videos) || [], v = null;
    for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(sel.id)) { v = all[i]; break; }
    if (!v) { player.innerHTML = '<div class="h-empty"><b>مفيش الفيديو ده في البيانات</b></div>'; stats.innerHTML = ''; cm.innerHTML = ''; return; }
    var plat = v.platform === 'youtube' ? 'YouTube' : 'TikTok';
    if (title) title.textContent = 'الفيديو';
    var pl = $('vdPlat'); if (pl) pl.textContent = plat;
    if (sub) sub.textContent = 'مشغّل ' + plat + ' جوه اللوحة';
    var src = '', cls = '';
    if (v.platform === 'youtube') {
      src = v.embed || ('https://www.youtube.com/embed/' + encodeURIComponent(v.id));
    } else {
      src = 'https://www.tiktok.com/embed/v2/' + encodeURIComponent(v.id);
      cls = ' vertical';
    }
    player.innerHTML = '<div class="vd-frame' + cls + '"><iframe src="' + esc(src) + '" title="' + esc(plat) + '" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>' +
      '<p class="vd-cap" dir="auto">' + esc(v.caption || 'بدون عنوان') + '</p>' +
      '<p class="sr-note" style="margin-top:0">لو الفيديو مش عام، المنصة هي اللي بتمنع التشغيل.</p>';
    var d = v.postedISO ? new Date(v.postedISO) : null;
    var when = (d && !isNaN(d.getTime())) ? d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }) : (v.posted || 'غير متاح');
    stats.innerHTML = '<div class="vd-grid">' + vdStat('مشاهدات', v.views) + vdStat('لايكات', v.likes) + vdStat('تعليقات', v.comments) +
      '<div><b dir="auto">' + esc(when) + '</b><span>تاريخ النشر</span></div></div>';
    var cs = v.topComments || [];
    cm.innerHTML = cs.length ? '<div class="sec-head" style="margin-bottom:6px"><h2>تعليقات</h2></div>' + cs.map(function (c) {
      var cd = c.published ? new Date(c.published) : null;
      var cw = (cd && !isNaN(cd.getTime())) ? cd.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) : '';
      return '<div class="vd-c"><b dir="auto">' + esc(c.author || '—') + '</b><p dir="auto">' + esc(c.text || '') + '</p><small>' +
        esc((typeof c.likes === 'number' ? c.likes + ' لايك' : 'لايكات غير متاح') + (cw ? ' · ' + cw : '')) + '</small></div>';
    }).join('') : '<p class="sr-note">مفيش تعليقات محفوظة للفيديو ده.</p>';
  }

  function renderHomeVideos() {
    var box = $('fvList'); if (!box) return;
    var all = allVideos();
    if (!all.length) {
      box.innerHTML = '<div class="h-empty"><b>مفيش فيديوهات في البيانات</b><span>ملف البيانات مش راجع فيديوهات دلوقتي.</span></div>';
      return;
    }
    var rows = all.sort(function (a, b) {
      var ta = a.postedISO ? Date.parse(a.postedISO) : 0, tb = b.postedISO ? Date.parse(b.postedISO) : 0;
      return tb - ta;
    }).slice(0, 6);
    var cnt = $('fvCount'); if (cnt) cnt.textContent = rows.length + ' فيديو';
    box.innerHTML = rows.map(pfVideoRow).join('');
  }
  function renderStats() {
    var st = state.status, f = state.feed, vids = videos();
    renderPlatforms();
    renderHomeVideos();
    setText('stVideos', f ? num(vids.length) : '—');
    setText('stVideosNote', f && f.updatedAt ? 'آخر تحديث ' + String(f.updatedAt).replace('T', ' ').slice(0, 16) : 'من بيانات القنوات');
    var views = null;
    if (vids.length) { views = 0; vids.forEach(function (v) { views += (v.views || 0); }); }
    setText('stViews', views == null ? '—' : num(views));
    setText('stViewsNote', st ? 'قنوات مربوطة: ' + connected().length : (state.statusErr ? 'تعذّر قراءة /status' : 'بيتحمّل…'));

    var top = $('hTop'), topAll = $('hTopAll');
    if (top) top.innerHTML = vids.length ? vids.slice(0, 3).map(videoRow).join('')
      : '<div class="h-empty"><b>مفيش فيديوهات في البيانات</b><span>ملف بيانات القنوات مش راجع فيديوهات دلوقتي.</span></div>';
    if (topAll) topAll.innerHTML = vids.length ? vids.map(videoRow).join('')
      : '<div class="h-empty"><b>مفيش فيديوهات في البيانات</b></div>';

    var mini = $('hChMini');
    if (mini) {
      var c = connected();
      mini.innerHTML = c.length ? c.map(chRow).join('')
        : '<div class="h-empty"><b>مفيش قناة مربوطة</b><span>اربط قناة من تبويب القنوات.</span></div>';
    }

    /* donut: real views split */
    var ytv = 0, ttv = 0, ytn = 0, ttn = 0;
    vids.forEach(function (v) {
      if (v.platform === 'youtube') { ytv += (v.views || 0); ytn++; } else { ttv += (v.views || 0); ttn++; }
    });
    var total = ytv + ttv;
    var pct = total ? Math.round((ytv / total) * 100) : null;
    var donut = $('hDonut');
    if (donut) {
      donut.style.background = (pct == null) ? 'conic-gradient(#26314c 0 100%)'
        : 'conic-gradient(#ef4444 0 ' + pct + '%, #f2b53c ' + pct + '% 100%)';
    }
    setText('hDonutPct', pct == null ? '—' : pct + '%');
    var leg = $('hDonutLegend');
    if (leg) leg.innerHTML =
      '<span><i style="background:#ef4444"></i>YouTube · ' + (f ? num(ytv) + ' مشاهدة · ' + ytn + ' فيديو' : '—') + '</span>'
      + '<span><i style="background:#f2b53c"></i>TikTok · ' + (f ? num(ttv) + ' مشاهدة · ' + ttn + ' فيديو' : '—') + '</span>';

    var ana = $('hAnaTotals');
    if (ana) ana.innerHTML = f ? (
      '<div class="h-kv"><span>إجمالي الفيديوهات</span><b>' + vids.length + '</b></div>'
      + '<div class="h-kv"><span>إجمالي المشاهدات</span><b>' + num(total) + '</b></div>'
      + '<div class="h-kv"><span>YouTube</span><b>' + ytn + ' فيديو · ' + num(ytv) + ' مشاهدة</b></div>'
      + '<div class="h-kv"><span>TikTok</span><b>' + ttn + ' فيديو · ' + num(ttv) + ' مشاهدة</b></div>'
      + '<div class="h-kv"><span>آخر تحديث للبيانات</span><b>' + esc(String(f.updatedAt || '').replace('T', ' ').slice(0, 16)) + '</b></div>'
    ) : '<div class="h-empty"><b>بيانات القنوات مش محمّلة</b></div>';

    var chCount = $('hChCount');
    if (chCount) chCount.textContent = allChannels().length + ' قناة';
    var allow = $('hAllowedCh');
    if (allow) {
      var cc = connected();
      allow.textContent = cc.length ? cc.map(function (x) { return x.title + (x.id ? ' — ' + x.id : ''); }).join(' | ') : '—';
    }
    renderChannelList();
    renderCalendar();
  }

  function renderChannelList() {
    var list = allChannels();
    var q = state.q.toLowerCase();
    var vis = list.filter(function (c) {
      if (state.filter !== 'all' && c.platform !== state.filter) return false;
      return !q || (c.title + ' ' + c.handle).toLowerCase().indexOf(q) >= 0;
    });
    var box = $('hChList');
    if (box) box.innerHTML = vis.length ? vis.map(chRow).join('')
      : '<div class="h-empty"><b>مفيش قنوات مطابقة</b><span>جرّب فلتر تاني أو اربط قناة.</span></div>';
    var chCount = $('hChCount');
    if (chCount) chCount.textContent = list.length + ' قناة';
    ytSnapLoad();
  }

  function renderCalendar() {
    var box = $('hCal'), mon = $('hCalMonth');
    if (!box) return;
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var names = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    if (mon) mon.textContent = names[m] + ' ' + y;
    var first = new Date(y, m, 1).getDay();
    var days = new Date(y, m + 1, 0).getDate();
    var dows = ['الأحد','الاتنين','التلات','الأربع','الخميس','الجمعة','السبت'];
    var html = dows.map(function (d) { return '<div class="dow">' + d.slice(0, 3) + '</div>'; }).join('');
    for (var i = 0; i < first; i++) html += '<div></div>';
    for (var d = 1; d <= days; d++) {
      var isToday = (d === now.getDate());
      html += '<div' + (isToday ? ' class="today"' : '') + '>' + d + '</div>';
    }
    box.innerHTML = html;
  }

  /* ---------- data ---------- */
  function loadStatus() {
    return fetch(WORKER + '/status', {cache:'no-store'}).then(function (r) { return r.json(); })
      .then(function (d) { state.status = d; state.statusErr = null; })
      .catch(function (e) { state.statusErr = (e && e.message) || 'network'; })
      .then(renderStats);
  }
  function ttDur(sec) {
    var s = Math.round(Number(sec) || 0);
    if (!s) return '';
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  /* TikTok Studio snapshot (tiktok.json) merged over the shared feed:
     same id wins with the fresher Studio numbers, new ids get added. */
  function mergeTikTok(tt) {
    if (!tt || !tt.items || !tt.items.length) return;
    if (!state.feed) state.feed = {videos: []};
    if (!Array.isArray(state.feed.videos)) state.feed.videos = [];
    var byId = {};
    state.feed.videos.forEach(function (v) { byId[String(v.id)] = v; });
    tt.items.forEach(function (it) {
      var id = String(it.id), acct = it.account || tt.account || '';
      var row = {
        id: id, platform: 'tiktok', account: acct, caption: it.caption || '',
        posted: it.posted || '', postedISO: it.postedISO || '',
        duration: ttDur(it.duration),
        views: (typeof it.views === 'number' && isFinite(it.views)) ? it.views : null,
        likes: (typeof it.likes === 'number' && isFinite(it.likes)) ? it.likes : null,
        comments: (typeof it.comments === 'number' && isFinite(it.comments)) ? it.comments : null,
        thumb: it.thumb || null,
        url: 'https://www.tiktok.com/@' + acct + '/video/' + id,
        embed: 'https://www.tiktok.com/embed/v2/' + id
      };
      var cur = byId[id];
      if (cur) {
        /* الفيد يعمل refresh كل ساعة، فأرقامه أحدث: نكمّل بس اللي ناقص (صورة، مدة، تاريخ) */
        ['thumb', 'duration', 'posted', 'postedISO', 'caption', 'account', 'url', 'embed'].forEach(function (k) {
          if ((cur[k] === null || cur[k] === undefined || cur[k] === '') && row[k]) cur[k] = row[k];
        });
      } else {
        state.feed.videos.push(row);
      }
    });
  }
  function loadFeed() {
    var feedJob = fetch(FEED, {cache:'no-store'}).then(function (r) { return r.json(); })
      .catch(function (e) { state.feedErr = (e && e.message) || 'network'; return null; });
    var ttJob = fetch(TT_STUDIO, {cache:'no-store'})
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.all([feedJob, ttJob]).then(function (res) {
      if (res[0]) { state.feed = res[0]; state.feedErr = null; }
      mergeTikTok(res[1]);
      renderStats();
    });
  }

  /* ---------- controls ---------- */
  var search = $('hChSearch');
  if (search) search.addEventListener('input', function () { state.q = this.value.trim(); renderChannelList(); });
  var topSearch = $('hSearch');
  if (topSearch) topSearch.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var qv = this.value.trim();
    var srQ = $('srQ'), srGo = $('srGo');
    if (qv && srQ && srGo) { setView('search'); srQ.value = qv; srGo.click(); return; }
    state.q = qv;
    var chSearch = $('hChSearch');
    if (chSearch) chSearch.value = state.q;
    renderChannelList();
    setView(state.q ? 'channels' : 'overview');
  });
  var pfRowEl = $('pfRow');
  if (pfRowEl) pfRowEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-pf]') : null;
    if (!b) return;
    var pfk = b.getAttribute('data-pf');
    if (pfk === 'yt' || pfk === 'tt') { state.pl = pfk; setView('plib'); return; }
    state.pf = pfk;
    setView('platform');
  });

  document.addEventListener('click', function (e) {
    var gb = e.target.closest ? e.target.closest('[data-page]') : null;
    if (gb) { var pv = String(gb.getAttribute('data-page')).split(':'); state.pg = {key: pv[0], k: pv[1]}; setView('page'); return; }
    var vb = e.target.closest ? e.target.closest('[data-vid]') : null;
    if (vb) { state.vid = { kind: 'video', id: vb.getAttribute('data-vid') }; setView('vid'); return; }
    var pb = e.target.closest ? e.target.closest('[data-post]') : null;
    if (pb) { state.vid = { kind: 'fb', index: Number(pb.getAttribute('data-post')) }; setView('vid'); }
  });

  var filters = $('hChFilters');
  if (filters) filters.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.filter = b.getAttribute('data-f');
    var kids = filters.querySelectorAll('button');
    for (var i = 0; i < kids.length; i++) kids[i].classList.toggle('on', kids[i] === b);
    renderChannelList();
  });
  var perf = $('hPerfTabs');
  if (perf) perf.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var kids = perf.querySelectorAll('button');
    for (var i = 0; i < kids.length; i++) kids[i].classList.toggle('on', kids[i] === b);
  });
  var connect = $('hConnectBtn');
  if (connect) connect.addEventListener('click', function () { window.open(WORKER + '/auth/start', '_blank', 'noopener'); });

  /* ---------- platform icons hero ---------- */
  var PF_ICONS = {
    yt: '<svg viewBox="0 0 24 24" fill="#e6ecf8"><path d="M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 002.4 7.2 26 26 0 002 12c0 1.6.1 3.2.4 4.8a2.5 2.5 0 001.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 001.8-1.8c.3-1.6.4-3.2.4-4.8s-.1-3.2-.4-4.8zM10 15.2V8.8L15.5 12 10 15.2z"/></svg>',
    tt: '<svg viewBox="0 0 24 24" fill="#e6ecf8"><path d="M16.5 3c.4 2.1 1.8 3.5 3.9 3.7v2.6c-1.4.1-2.8-.3-3.9-1.1v5.9c0 3.2-2.2 5.4-5.2 5.4A5.1 5.1 0 016 14.4c0-3 2.4-5.2 5.4-5v2.7c-.3-.1-.7-.2-1-.2-1.5 0-2.6 1.1-2.6 2.5 0 1.5 1.1 2.6 2.6 2.6 1.6 0 2.7-1.1 2.7-2.8V3h3.4z"/></svg>',
    fb: '<svg viewBox="0 0 24 24" fill="#e6ecf8"><path d="M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.6-1.5h1.6V4.3c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.2v1.9H7.6v3h2.7V21z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" fill="none" stroke="#e6ecf8" stroke-width="2" stroke-linecap="round"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.2" cy="6.8" r="1.1" fill="#e6ecf8" stroke="none"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="#e6ecf8"><path d="M18.9 3H21l-6.6 7.6L22 21h-6.1l-4.8-6.3L5.6 21H3.5l7.1-8.1L2 3h6.2l4.3 5.7L18.9 3zm-1 16h1.7L7.2 4.7H5.4L17.9 19z"/></svg>',
    tg: '<svg viewBox="0 0 24 24" fill="#e6ecf8"><path d="M21.9 4.3 18.9 19c-.2 1-.8 1.2-1.6.8l-4.5-3.3-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L7.4 12.9l-4.4-1.4c-1-.3-1-1 .2-1.4l17-6.6c.8-.3 1.5.2 1.7 1z"/></svg>'
  };
  /* الصفحات المربوطة على كل منصة */
  var ACCOUNTS = {
    yt: [
      {k:'enggrs', name:'MOuh salaH | محمد صلاح', handle:'@enggrs', chId:'UCI3x0OaMS6ldInVmii7Uqag'},
      {k:'andak', name:'عندك مشكلة؟', handle:'@andakmoshkela', chId:'UCtSdIZh4bWckBBs4FK0V63A'}
    ],
    tt: [
      {k:'enggrz', name:'@enggrz', handle:'حساب تيك توك'},
      {k:'mouhslah', name:'@mouhslah', handle:'حساب تيك توك'}
    ],
  };
  /* ---------- مكتبة كل منصة ---------- */
  var PL_LABEL = { yt: 'يوتيوب', tt: 'تيك توك' };
  var PL_CHAN = { yt: 'andak', tt: 'enggrz' };
  var PL_CACHE = null, PL_LOADING = false;
  function plibItems(cb) {
    if (PL_CACHE) { cb(PL_CACHE); return; }
    if (PL_LOADING) return;
    PL_LOADING = true;
    fetch('library.json?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        PL_CACHE = (Array.isArray(j) ? j : (j.items || [])).filter(function (x) { return x && x.url && (x.kind === 'video' || !x.kind); });
      })
      .catch(function () { PL_CACHE = []; })
      .then(function () { PL_LOADING = false; cb(PL_CACHE); });
  }
  /* تعليم كل فيديو بالمنصة اللي هيتنشر عليها — محفوظ على الجهاز */
  var TAG_KEY = 'mouhub.platforms.v1';
  var TAG_W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var TAGS = (function () { try { return JSON.parse(localStorage.getItem(TAG_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  var TAG_TOKEN = null;
  function tagToken(force) {
    if (window.MOU_TOKEN) return window.MOU_TOKEN(!!force);
    return Promise.resolve(TAG_TOKEN || '');
  }
  function tagNote(ok, txt) { var el = $('plSync'); if (!el) return; el.textContent = txt; el.setAttribute('data-on', ok ? '1' : '0'); }
  function tagsPush() {
    if (window.MOU_SAVE) { window.MOU_SAVE.queueAll(TAGS); return; }
    var body = JSON.stringify({ tags: TAGS });
    tagToken(true).then(function (t) {
      if (!t) return null;
      return fetch(TAG_W + '/api/tags', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-mou-tv-session': t }, body: body })
        .then(function (r) { return r.ok ? r.json() : null; });
    }).then(function (j) {
      if (j && j.ok) tagNote(true, 'التاجات محفوظة على حسابك — بتظهر على أي جهاز.');
      else tagNote(false, 'التاجات محفوظة على الجهاز ده بس دلوقتي — حفظها على السيرفر لسه مش متاح.');
    }).catch(function () { tagNote(false, 'التاجات محفوظة على الجهاز ده بس دلوقتي.'); });
  }
  function tagsLoad() {
    tagToken().then(function (t) {
      if (!t) return null;
      return fetch(TAG_W + '/api/tags', { cache: 'no-store', headers: { 'x-mou-tv-session': t } })
        .then(function (r) { return r.ok ? r.json() : null; });
    }).then(function (j) {
      var srv = (j && j.ok && j.tags && typeof j.tags === 'object') ? j.tags : null;
      if (!srv) { tagNote(false, 'التاجات محفوظة على الجهاز ده بس دلوقتي — حفظها على السيرفر لسه مش متاح.'); return; }
      if (!Object.keys(srv).length && Object.keys(TAGS).length) { tagsPush(); return; }
      TAGS = srv;
      try { localStorage.setItem(TAG_KEY, JSON.stringify(TAGS)); } catch (e) {}
      tagNote(true, 'التاجات محفوظة على حسابك — بتظهر على أي جهاز.');
      if ($('plList')) renderPlib();
      try { window.dispatchEvent(new CustomEvent('hub:tags')); } catch (e) {}
    }).catch(function () { tagNote(false, 'التاجات محفوظة على الجهاز ده بس دلوقتي.'); });
  }
  function tagsSave() { try { localStorage.setItem(TAG_KEY, JSON.stringify(TAGS)); } catch (e) {} tagsPush(); }
  if (window.MOU_SAVE) window.MOU_SAVE.on(function (st) {
    if (!$('plSync')) return;
    if (st === 'saved') tagNote(true, 'التاجات محفوظة على حسابك — بتظهر على أي جهاز.');
    else if (st === 'queued') tagNote(false, 'التاجات محفوظة على الجهاز ده دلوقتي — هتترفع لوحدها لما السيرفر يرجع.');
  });
  function tagsOf(f) { return (f && TAGS[f]) || []; }
  function tagToggle(f, p) {
    if (!f) return;
    var a = tagsOf(f).slice();
    var i = a.indexOf(p);
    if (i >= 0) a.splice(i, 1); else a.push(p);
    if (a.length) TAGS[f] = a; else delete TAGS[f];
    tagsSave();
  }
  window.MOU_TAGS = { of: tagsOf, toggle: tagToggle, all: function () { return TAGS; } };
  function tagChips(file) {
    var cur = tagsOf(file);
    var out = ['yt', 'tt'].map(function (p) {
      return '<button type="button" class="pl-tag' + (cur.indexOf(p) >= 0 ? ' on' : '') + '" data-tag-file="' + esc(file) + '" data-tag-p="' + p + '">' + (PL_LABEL[p] || p) + '</button>';
    }).join('');
    if (!cur.length) out += '<span class="pl-untag">مش محدد</span>';
    return '<div class="pl-tags">' + out + '</div>';
  }

  setTimeout(tagsLoad, 900);

  function mediaUrl(u){
    if(!u) return '';
    var s=String(u);
    if(/^https?:/i.test(s)) return s;
    return 'https://mou-tv-publisher.mhdslh95.workers.dev/media' + (s.charAt(0)==='/'?'':'/') + s;
  }
  function renderPlib() {
    var key = state.pl || 'yt';
    var t = $('plTitle'), sub = $('plSub'), list = $('plList'), tabs = $('plTabs');
    if (tabs) Array.prototype.forEach.call(tabs.querySelectorAll('[data-pl]'), function (b) { b.classList.toggle('on', b.getAttribute('data-pl') === key); });
    if (t) t.textContent = key === 'all' ? 'كل الفيديوهات' : ('مكتبة ' + (PL_LABEL[key] || ''));
    if (sub) sub.textContent = key === 'all'
      ? 'كل فيديوهات مكتبة السيرفر — علّم كل واحد بالمنصة اللي هيتنشر عليها.'
      : ('الفيديوهات المعلّمة لـ' + (PL_LABEL[key] || '') + ' بس.');
    if (!list) return;
    list.innerHTML = '<p class="pub-note" style="margin:0">بنجهّز المكتبة…</p>';
    plibItems(function (items) {
      if (!items.length) { list.innerHTML = '<p class="pub-note" style="margin:0">مفيش فيديوهات على السيرفر دلوقتي.</p>'; return; }
      var shown = key === 'all' ? items : items.filter(function (v) { return tagsOf(v.file || v.id).indexOf(key) >= 0; });
      if (!shown.length) {
        list.innerHTML = '<div class="pl-empty"><b>مفيش فيديوهات معلّمة لـ' + esc(PL_LABEL[key] || '') + ' لسه</b><span>افتح «الكل» وعلّم الفيديوهات بالمنصة.</span></div>';
        return;
      }
      list.innerHTML = shown.map(function (v) {
        var f = v.file || v.id;
        var meta = [];
        if (v.date) meta.push(v.date);
        if (v.duration) meta.push(v.duration);
        var play = mediaUrl(v.url);
        return '<div class="pl-card"><div class="fb-vid" style="cursor:default">' +
          '<a class="th" href="' + esc(play || '#') + '" target="_blank" rel="noopener" aria-label="شغّل الفيديو">' + (v.thumb ? '<img src="' + esc(mediaUrl(v.thumb)) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '') + '</a>' +
          '<div class="m"><a href="' + esc(play || '#') + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><b>' + esc(v.name || v.file) + '</b></a><small>' + esc(meta.join(' · ')) + '</small></div>' +
          (key === 'all' ? '' : '<button class="pl-go" type="button" data-pl-file="' + esc(f) + '">نشر</button>') +
          '</div>' + tagChips(f) + '</div>';
      }).join('');
    });
  }
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var ch = e.target.closest('#plChans');
    if (ch) { state.pf = (state.pl && state.pl !== 'all') ? state.pl : 'yt'; setView('platform'); return; }
    var tb = e.target.closest('[data-pl]');
    if (tb) { state.pl = tb.getAttribute('data-pl'); renderPlib(); return; }
    var tg = e.target.closest('[data-tag-file]');
    if (tg) { tagToggle(tg.getAttribute('data-tag-file'), tg.getAttribute('data-tag-p')); renderPlib(); return; }
    var b = e.target.closest('[data-pl-file]');
    if (!b) return;
    var file = b.getAttribute('data-pl-file');
    var key = state.pl || 'yt';
    document.dispatchEvent(new CustomEvent('hub:publish', { detail: { file: file, ch: PL_CHAN[key] } }));
  });

  function renderPlatforms() {
    var row = $('pfRow'); if (!row) return;
    var all = allVideos(), ytv = null, ttv = null;
    if (all.length) {
      ytv = 0; ttv = 0;
      all.forEach(function (v) { if (v.platform === 'youtube') ytv += (v.views || 0); else ttv += (v.views || 0); });
    }
    var items = [
      { k: 'yt', n: ytv == null ? '—' : num(ytv), l: 'مشاهدات', on: ytv != null },
      { k: 'tt', n: ttv == null ? '—' : num(ttv), l: 'مشاهدات', on: ttv != null },
      { k: 'ig', n: '—', l: 'مش مربوط', on: false },
      { k: 'x', n: '—', l: 'مش مربوط', on: false },
      { k: 'tg', n: '—', l: 'مش مربوط', on: false }
    ];
    row.innerHTML = items.map(function (it) {
      return '<button class="pf-item" type="button" data-pf="' + it.k + '" aria-label="' + esc(it.l) + '">' +
        '<span class="pf-num' + (it.on ? '' : ' dim') + '" dir="auto">' + esc(it.n) + '</span>' +
        '<span class="pf-ico ' + it.k + (it.on ? '' : ' off') + '">' + PF_ICONS[it.k] + '</span>' +
        '<span class="pf-pill">' + esc(it.l) + '</span></button>';
    }).join('');
  }

  /* ---------- one platform's own screen ---------- */
  function pfStat(label, val) {
    return '<span>' + label + ' <b>' + (typeof val === 'number' && isFinite(val) ? num(val) : 'غير متاح') + '</b></span>';
  }
  function pfThumb(url) {
    return '<span class="pfv-th">' + (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
      '<svg class="pfv-ph" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l12 7-12 7z"/></svg></span>';
  }
  function pfVideoRow(v) {
    var when = '';
    var d = v.postedISO ? new Date(v.postedISO) : null;
    if (d && !isNaN(d.getTime())) when = d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
    else if (v.posted) when = String(v.posted);
    var views = (typeof v.views === 'number' && isFinite(v.views)) ? num(v.views) + ' مشاهدة' : 'مشاهدات غير متاح';
    return '<button class="pfv" type="button" data-vid="' + esc(v.id) + '">' + pfThumb(v.thumb) +
      '<span class="pfv-tx"><b dir="auto">' + esc(String(v.caption || 'بدون عنوان').slice(0, 90)) + '</b>' +
      '<span class="pfv-meta"><span>' + esc(views) + '</span><span class="dot">·</span><span dir="auto">' + esc(when || 'تاريخ غير متاح') + '</span></span>' +
      '<span class="pfv-stats">' + pfStat('لايكات', v.likes) + pfStat('تعليقات', v.comments) + (v.duration ? '<span>' + esc(v.duration) + '</span>' : '') + '</span></span></button>';
  }
  var PF_NAMES = { yt: 'YouTube', tt: 'TikTok', ig: 'Instagram', x: 'X', tg: 'Telegram' };
  function pfEmpty(name) {
    return '<div class="h-empty"><b>مفيش بيانات ' + esc(name) + ' لسه</b><span>مش مربوطين بـ' + esc(name) +
      ' ومفيش عندنا أرقام حقيقية منه، فمش هنعرض صفحة فاضية ولا أرقام مخترعة.</span></div>';
  }
  /* ---------- pages list for one platform ---------- */
  function renderPlatformView() {
    var key = state.pf || 'yt';
    var title = $('pfTitle'), sub = $('pfSub'), cnt = $('pfCount'), list = $('pfList');
    if (!list) return;
    var name = PF_NAMES[key] || '';
    if (title) title.textContent = name;
    var accs = ACCOUNTS[key] || [];
    if (!accs.length) {
      if (sub) sub.textContent = 'مفيش صفحة مربوطة على ' + name;
      if (cnt) cnt.textContent = '—';
      list.innerHTML = pfEmpty(name);
      return;
    }
    if (sub) sub.textContent = 'اختار الصفحة اللي عايز تدخلها';
    if (cnt) cnt.textContent = accs.length + ' صفحة';
    list.innerHTML = accs.map(function (a) {
      var f = accountFigure(key, a);
      var vids = accountVideos(key, a);
      var meta = a.handle + (vids.length ? ' · ' + vids.length + ' فيديو' : '');
      return '<button class="pg-row" type="button" data-page="' + key + ':' + a.k + '" aria-label="' + esc(a.name) + '">' +
        '<span class="pg-ico ' + key + '">' + PF_ICONS[key] + '</span>' +
        '<span class="pg-tx"><b dir="auto">' + esc(a.name) + '</b><small dir="auto">' + esc(meta) + '</small></span>' +
        '<span class="pg-fig"><b dir="auto">' + esc(f.n) + '</b><span>' + esc(f.l) + '</span></span>' +
        '<svg class="pg-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>' +
        '</button>';
    }).join('');
  }

  /* ---------- one linked page on its own ---------- */
  function renderChannelPage() {
    var sel = state.pg;
    if (!sel) return;
    var key = sel.key, acc = null;
    (ACCOUNTS[key] || []).forEach(function (a) { if (a.k === sel.k) acc = a; });
    if (!acc) return;
    var t = $('pgTitle'), s = $('pgSub'), c = $('pgCount'), st = $('pgStats'), ls = $('pgList'), lsub = $('pgListSub');
    if (t) t.textContent = acc.name;
    if (s) s.textContent = (PF_NAMES[key] || '') + ' · ' + acc.handle;
    var vids = accountVideos(key, acc).slice().sort(function (a, b) { return String(b.postedISO || '').localeCompare(String(a.postedISO || '')); });
    var views = 0, likes = 0, cmts = 0;
    vids.forEach(function (v) { views += (v.views || 0); likes += (v.likes || 0); cmts += (v.comments || 0); });
    var sn = key === 'yt' ? ytSnapFor({ id: acc.chId, handle: acc.handle, title: acc.name }) : null;
    if (c) c.textContent = vids.length + ' فيديو عندنا';
    if (st) {
      st.innerHTML = '<div class="vd-grid">' + (sn
        ? vdStat('مشاهدات القناة', sn.views) + vdStat('مشتركين', sn.subs) + vdStat('فيديوهات القناة', sn.videos)
        : vdStat('مشاهدات فيديوهاتنا', vids.length ? views : null) + vdStat('لايكات فيديوهاتنا', vids.length ? likes : null) + vdStat('تعليقات فيديوهاتنا', vids.length ? cmts : null)) +
        '<div><b>' + vids.length + '</b><span>فيديو عندنا</span></div></div>';
    }
    if (lsub) lsub.textContent = vids.length ? 'الأحدث الأول' : '—';
    if (ls) ls.innerHTML = vids.length ? vids.map(pfVideoRow).join('')
      : '<div class="h-empty"><b>مفيش فيديوهات للصفحة دي</b><span>مفيش أرقام حقيقية راجعة من ' + esc(PF_NAMES[key] || '') + ' دلوقتي.</span></div>';
  }

  /* ---------- ملخص النهاردة: اللي اتنشر، الأرقام اللي اتحركت، والمستني ---------- */
  function dlNum(n){
    if(n===null||n===undefined||n==='') return '—';
    var x=Number(n); if(!isFinite(x)) return '—';
    return x.toLocaleString('en-US').replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[d] }).replace(/,/g, '٬');
  }
  function dlTime(iso){
    var d=new Date(iso); if(isNaN(d.getTime())) return '—';
    try{ return d.toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'}) }catch(e){ return '—' }
  }
  function dlDay(iso){
    var d=iso?new Date(iso):new Date(); if(isNaN(d.getTime())) d=new Date();
    try{ return d.toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long',timeZone:'Africa/Cairo'}) }catch(e){ return '—' }
  }
  function dlPlat(p){ return p==='tiktok'?'تيك توك':(p==='youtube'?'يوتيوب':(p||'—')) }
  function dlTrio(t){
    t=t||{};
    window.__dailyTotals=t;
    var td=window.__today||{};
    return '<div class="dl-k"><b>'+dlNum(t.views)+'</b><span>مشاهدات</span></div>'+
      '<div class="dl-k"><b>'+dlNum(t.likes)+'</b><span>لايكات</span></div>'+
      '<div class="dl-k"><b>'+dlNum(t.comments)+'</b><span>كومنتات</span></div>'+
      '<div class="dl-k"><b>'+dlNum(td.subs24h)+'</b><span>مشتركين جدد</span></div>'+
      '<div class="dl-k"><b>'+dlNum(td.pendingComments)+'</b><span>مستنية رد</span></div>'+
      '<div class="dl-k"><b dir="auto">'+String(window.__nextSch||'—')+'</b><span>أقرب مجدول</span></div>';
  }
  function loadDaily(){
    window.MOU_API_FETCH('/api/daily')
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) {
        state.daily = (j && j.ok) ? j : null;
        state.dailyErr = state.daily ? null : 'مش قادر أقرأ ملخص النهاردة.';
        renderDaily();
      })
      .catch(function (e) { state.daily = null; state.dailyErr = (e && e.message) || 'network'; renderDaily(); });
  }
  function renderDaily(){
    var d = state.daily;
    var topH = $('dlHomeTop'), top = $('dlTop');
    if(!d){
      var bad = '<div class="dl-k"><b>—</b><span>مشاهدات</span></div><div class="dl-k"><b>—</b><span>لايكات</span></div><div class="dl-k"><b>—</b><span>كومنتات</span></div>';
      if(topH) topH.innerHTML = bad;
      if(top) top.innerHTML = bad;
      var why = state.dailyErr || 'مش قادر أقرأ ملخص النهاردة.';
      if($('dlHomeLine')) $('dlHomeLine').textContent = why;
      if($('dlNote')) $('dlNote').textContent = why;
      if($('dlPub')) $('dlPub').innerHTML = '<p class="dl-empty">'+esc(why)+'</p>';
      if($('dlMoved')) $('dlMoved').innerHTML = '<p class="dl-empty">'+esc(why)+'</p>';
      if($('dlWait')) $('dlWait').innerHTML = '<p class="dl-empty">'+esc(why)+'</p>';
      return;
    }
    var t = d.totals || {};
    if(topH) topH.innerHTML = dlTrio(t);
    if(top) top.innerHTML = dlTrio(t);
    if($('dlDate')) $('dlDate').textContent = dlDay(d.date);

    var note = d.fresh
      ? 'بنقيس من '+dlTime(d.baseAt)+' لحد '+dlTime(d.at)+' · '+dlNum(t.tracked)+' فيديو متابع (يوتيوب وتيك توك) · الزيادة من أول النهار.'
      : 'القياس النهاردة لسه مابدأش — أول قراءة للـworker هتبدأ الأساس.';
    if($('dlNote')) $('dlNote').textContent = note;

    var pub = (d.published || []);
    if($('dlPubN')) $('dlPubN').textContent = pub.length ? (pub.length+' منشور') : 'مفيش';
    if($('dlPub')) $('dlPub').innerHTML = pub.length ? pub.map(function(p){
      return '<div class="dl-row"><div class="dl-t"><b dir="auto">'+esc(p.title||'بدون عنوان')+'</b>'+
        '<span>'+dlPlat(p.platform)+(p.ch?' · '+esc(p.ch):'')+' · '+dlTime(p.at)+(p.views!=null?' · '+dlNum(p.views)+' مشاهدة':'')+'</span></div>'+
        (p.url?'<a class="dl-go" href="'+esc(p.url)+'" target="_blank" rel="noopener">افتح</a>':'')+'</div>';
    }).join('') : '<p class="dl-empty">مفيش حاجة اتنشرت النهاردة لسه.</p>';

    var mv = (d.moved || []);
    var movedEmpty = d.fresh ? ('مفيش حركة أرقام من '+dlTime(d.baseAt)+' لحد دلوقتي — القراءة بتتحدث كل ٥ دقايق.') : 'القياس النهاردة لسه مابدأش.';
    if($('dlMovedSub')) $('dlMovedSub').textContent = 'أكبر زيادة في المشاهدات من أول النهار.';
    if($('dlMoved')) $('dlMoved').innerHTML = mv.length ? mv.map(function(m){
      var bits = [];
      if(m.deltaLikes) bits.push('+'+dlNum(m.deltaLikes)+' لايك');
      if(m.deltaComments) bits.push('+'+dlNum(m.deltaComments)+' كومنت');
      return '<div class="dl-row"><div class="dl-t"><b dir="auto">'+esc(m.title||'بدون عنوان')+'</b>'+
        '<span>'+dlPlat(m.platform)+(m.ch?' · '+esc(m.ch):'')+' · الإجمالي '+dlNum(m.views)+' مشاهدة'+(bits.length?' · '+bits.join(' · '):'')+'</span></div>'+
        '<span class="dl-n">+'+dlNum(m.deltaViews)+'</span>'+
        (m.url?'<a class="dl-go" href="'+esc(m.url)+'" target="_blank" rel="noopener">افتح</a>':'')+'</div>';
    }).join('') : '<p class="dl-empty">'+esc(movedEmpty)+'</p>';

    var w = d.waiting || {}, parts = [];
    if((w.scheduled||[]).length){
      parts.push('<p class="dl-h">مجدول ومستني معاده</p>'+w.scheduled.map(function(j){
        return '<div class="dl-row"><div class="dl-t"><b dir="auto">'+esc(j.title||'بدون عنوان')+'</b>'+
          '<span>'+dlTime(j.when)+' · '+esc(j.channelTitle||'')+'</span></div></div>';
      }).join(''));
    }
    if((w.failed||[]).length){
      parts.push('<p class="dl-h">فشل ومحتاج قرار</p>'+w.failed.map(function(j){
        return '<div class="dl-row"><div class="dl-t"><b dir="auto">'+esc(j.title||'بدون عنوان')+'</b>'+
          '<span>'+esc(j.error||'السبب مش واضح')+'</span></div></div>';
      }).join(''));
    }
    if((w.silent||[]).length){
      parts.push('<p class="dl-h">قنوات مافيهاش نشر النهاردة</p><div class="dl-chips">'+w.silent.map(function(c){
        return '<span class="dl-chip">'+esc(c)+'</span>';
      }).join('')+'</div>');
    }
    if((w.unposted||[]).length){
      parts.push('<p class="dl-h">فيديوهات في المكتبة لسه متنشرتش</p><div class="dl-chips">'+w.unposted.map(function(i){
        return '<span class="dl-chip">'+esc(i.name||'')+'</span>';
      }).join('')+'</div>');
    }
    if($('dlWait')) $('dlWait').innerHTML = parts.length ? parts.join('') : '<p class="dl-empty">مفيش حاجة مستنية منك.</p>';

    if($('dlHomeLine')){
      var line;
      if(pub.length){
        line = 'اتنشر النهاردة: '+esc(pub[0].title||'بدون عنوان')+(pub[0].ch?' على '+esc(pub[0].ch):'')+(pub.length>1?' وكمان '+dlNum(pub.length-1)+' تاني':'')+'.';
      } else if(mv.length){
        line = 'مفيش نشر لسه النهاردة · أكتر فيديو اتحرك: '+esc(mv[0].title||'بدون عنوان')+' (+'+dlNum(mv[0].deltaViews)+' مشاهدة).';
      } else {
        line = 'مفيش نشر ولا حركة أرقام من أول النهار لحد دلوقتي.';
      }
      var pend = (w.scheduled||[]).length + (w.failed||[]).length;
      if(pend) line += ' · مستني منك '+dlNum(pend)+' حاجة.';
      $('dlHomeLine').textContent = line;
    }
  }

  function loadMine() {
    window.MOU_API_FETCH('/api/mine')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { state.mine = (j && j.items) || []; state.mineErr = null; renderStats(); })
      .catch(function (e) { state.mine = []; state.mineErr = (e && e.message) || 'network'; renderStats(); });
  }

  renderStats();
  loadStatus(); loadFeed(); loadMine(); loadDaily();
  setInterval(loadDaily, 300000);
})();

;

/* Search page: one query, several providers, one normalized result shape.
   Every provider returns [{platform,id,title,thumb,channel,views,publishedAt,url,embeddable,source}]
   so a new source (e.g. a TikTok search API) only needs its own search() added below. */
(function () {
  'use strict';
  var WORKER = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var FEED = 'https://tiktok-data.surge.sh/data.json';
  var LIB = 'library.json'; // same-origin copy; tiktok-numbers.surge.sh sends no CORS headers

  var cache = {feed:null, lib:null, mine:null, session:null};
  var filter = 'all', chanFilter = 'all', dateFilter = 'all', items = [], query = '', loadedAll = false;

  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(n){ return (typeof n === 'number' && isFinite(n)) ? n.toLocaleString('en-US') : '—'; }
  function $(id){ return document.getElementById(id) || window.__el(id); }
  function dur(iso){ var m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso||''); if(!m) return '—';
    var h=+m[1]||0, mi=+m[2]||0, se=+m[3]||0;
    return (h?h+':':'') + String(mi).padStart(h?2:1,'0') + ':' + String(se).padStart(2,'0'); }
  function ago(s){ if(!s) return '—'; var d=new Date(s); if(isNaN(d)) return '—';
    var days=Math.floor((Date.now()-d.getTime())/86400000);
    if(days<1) return 'النهارده'; if(days===1) return 'امبارح';
    if(days<30) return 'من ' + days + ' يوم';
    return d.toLocaleDateString('ar-EG',{year:'numeric',month:'long',day:'numeric'}); }
  function getJSON(url){
    return fetch(url + (url.indexOf('?')>=0?'&':'?') + '_=' + Date.now(), {cache:'no-store'})
      .then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function workerGet(path){
    if (cache.session === null) {
      cache.session = getJSON(WORKER + '/api/session').then(function(j){ return (j && j.token) || ''; }).catch(function(){ return ''; });
    }
    return cache.session.then(function(tok){
      if (!tok) throw new Error('مفيش جلسة من الـWorker');
      return fetch(WORKER + path, {cache:'no-store', headers:{'x-mou-tv-session':tok}})
        .then(function(r){ return r.json().then(function(j){ if(!r.ok || !j || j.ok === false) throw new Error((j && j.reason) || ('HTTP ' + r.status)); return j; }); });
    });
  }

  /* ---------- providers ---------- */
  // Each: {id, label, badge, search(q) -> Promise<normalized[]>}
  var PROVIDERS = [
    {
      id: 'mine', label: 'محتواي', platforms: ['tiktok','library','youtube'],
      search: function (q) {
        var jobs = [];
        if (!cache.feed) jobs.push(getJSON(FEED).then(function(j){ cache.feed = j; }).catch(function(){ cache.feed = {videos:[]}; }));
        if (!cache.lib) jobs.push(getJSON(LIB).then(function(j){ cache.lib = j; }).catch(function(){ cache.lib = {items:[]}; }));
        return Promise.all(jobs).then(function () {
          var needle = q.toLowerCase(), out = [];
          ((cache.feed && cache.feed.videos) || []).forEach(function (v) {
            var hay = ((v.caption||'') + ' ' + (v.account||'') + ' ' + (v.platform||'')).toLowerCase();
            if (hay.indexOf(needle) < 0) return;
            out.push({platform:'tiktok', id:v.id, title:v.caption || 'فيديو تيك توك', thumb:null,
              channel: String(v.account || '—').replace(/^@+/, '@'), views: (typeof v.views === 'number' ? v.views : null),
              publishedAt: v.postedISO || null, duration: v.duration || null,
              url: v.url || '', embeddable:null, source:'feed'});
          });
          ((cache.lib && cache.lib.items) || []).forEach(function (x) {
            var hay = ((x.title||'') + ' ' + (x.name||'') + ' ' + (x.description||'')).toLowerCase();
            if (hay.indexOf(needle) < 0) return;
            out.push({platform:'library', id:x.id, title:x.title || x.name || 'فيديو المكتبة',
              thumb:x.thumb ? 'https://tiktok-numbers.surge.sh' + x.thumb : null,
              channel:'مكتبة السيرفر', views:null, publishedAt:null, duration:x.duration || null,
              url:'https://tiktok-numbers.surge.sh' + (x.url||''), embeddable:true, source:'library'});
          });
          return out;
        });
      }
    },
    {
      id: 'youtube', label: 'يوتيوب', platforms: ['youtube'],
      // Only the connected channel's own uploads (playlistItems via the Worker).
      search: function (q) {
        var mineJob = cache.mine ? Promise.resolve(cache.mine)
          : workerGet('/api/mine').then(function(j){ cache.mine = (j && j.items) || []; return cache.mine; })
              .catch(function(e){ PROVIDERS[1].lastError = (e && e.message) || 'فشل'; return []; });
        return mineJob.then(function (mine) {
          var lowq = q.toLowerCase(), out = [];
          (mine || []).forEach(function (m) {
            if (String(m.title||'').toLowerCase().indexOf(lowq) < 0) return;
            out.push({platform:'youtube', id:m.videoId, title:m.title || 'فيديو يوتيوب', thumb:m.thumb || null,
              channel:m.channelTitle || '—', views:null, publishedAt:m.publishedAt || null, duration:null,
              url:'https://youtu.be/' + m.videoId, embeddable:true, source:'mine'});
          });
          return out;
        });
      }
    }
    /* TikTok public search: no public search API exists. When a provider/tool is
       chosen, add it here as {id:'tiktok', label:'تيك توك', search(q){...}} returning the
       same normalized shape and it shows up automatically. */
  ];

  function searchAll(q) {
    return Promise.all(PROVIDERS.map(function (p) {
      return Promise.resolve()
        .then(function () { return p.search(q); })
        .catch(function () { return []; });
    })).then(function (groups) {
      var out = [], seen = {};
      groups.forEach(function (g) { (g || []).forEach(function (x) {
        var key = x.platform + ':' + x.id;
        if (seen[key]) return;
        seen[key] = true;
        out.push(x);
      }); });
      return out;
    });
  }

  /* ---------- render ---------- */
  var BADGE = {youtube:'YouTube', tiktok:'TikTok', library:'مكتبة'};
  var KINDC = {youtube:'yt', tiktok:'tt', library:'lb'};

  function metaLine(x) {
    var bits = [];
    if (x.channel) bits.push(x.channel);
    if (x.views != null) bits.push(num(x.views) + ' مشاهدة');
    if (x.duration && x.duration !== '—') bits.push(x.duration);
    if (x.publishedAt) bits.push(ago(x.publishedAt));
    return bits.join(' · ') || '—';
  }

  function render() {
    var box = $('srResults');
    var list = items.filter(function (x) {
      if (filter !== 'all' && x.platform !== filter) return false;
      if (chanFilter !== 'all' && String(x.channel || '') !== chanFilter) return false;
      if (dateFilter !== 'all') {
        if (!x.publishedAt) return false;
        var days = Math.floor((Date.now() - new Date(x.publishedAt).getTime()) / 86400000);
        if (!isFinite(days) || days > Number(dateFilter)) return false;
      }
      return true;
    });
    $('srCount').textContent = (query || loadedAll) ? (list.length + ' نتيجة') : '—';
    if (!list.length) { box.innerHTML = '<p class="sr-note" style="margin:0">' +
      (query ? 'مفيش نتايج لـ«' + esc(query) + '» بالفلتر ده.' : 'مفيش حاجة بالفلتر ده.') + '</p>'; return; }
    box.innerHTML = list.map(function (x) {
      var c = KINDC[x.platform] || 'lb';
      var svg = x.platform === 'library'
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l12 7-12 7z"/></svg>';
      var face = x.thumb
        ? '<img src="' + esc(x.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'">'
        : svg;
      return '<button class="sr-card" type="button" data-k="' + esc(x.platform + ':' + x.id) + '">' +
        '<span class="ic ' + c + '">' + face + '</span>' +
        '<span class="tx"><b>' + esc(x.title) + '</b><small>' + esc(metaLine(x)) + '</small></span>' +
        '<span class="sr-tag ' + c + '">' + (BADGE[x.platform] || x.platform) + '</span></button>';
    }).join('');
    var sel = $('srChSel');
    if (sel) {
      var names = {}, order = [];
      items.forEach(function (x) { var n = String(x.channel || '—'); if (!names[n]) { names[n] = 1; order.push(n); } });
      var want = order.map(function (n) { return '<option value="' + esc(n) + '"' + (n === chanFilter ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
      if (sel.getAttribute('data-sig') !== order.join('|')) {
        sel.innerHTML = '<option value="all">كل القنوات</option>' + want;
        sel.setAttribute('data-sig', order.join('|'));
      }
    }
    box.querySelectorAll('[data-k]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-k');
        play(items.filter(function (x) { return (x.platform + ':' + x.id) === k; })[0]);
      };
    });
  }

  function play(x) {
    if (!x) return;
    var panel = $('srPlayerPanel'), box = $('srPlayer'), html = '';
    if (x.platform === 'youtube') {
      if (x.embeddable === false) {
        html = '<div class="sr-bad">الفيديو ده صاحبه قافل التضمين، فمش بيتشغل جوه صفحات تانية. ' +
          '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">افتحه على يوتيوب</a></div>';
      } else {
        html = '<div class="sr-frame yt"><iframe src="https://www.youtube.com/embed/' + esc(x.id) +
          '?autoplay=1&rel=0&playsinline=1" title="' + esc(x.title) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
      }
    } else if (x.platform === 'tiktok') {
      var m = /\/video\/(\d+)/.exec(x.url || ''), vid = m ? m[1] : (/^\d+$/.test(String(x.id)) ? x.id : null);
      html = vid
        ? '<div class="sr-frame tt"><iframe src="https://www.tiktok.com/embed/v2/' + esc(vid) + '" title="' + esc(x.title) + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>'
        : '<div class="sr-bad">مش لاقي رقم الفيديو ده، فمش ممكن يتشغل جوه اللوحة. <a href="' + esc(x.url) + '" target="_blank" rel="noopener">افتحه على تيك توك</a></div>';
    } else {
      html = '<div class="sr-frame"><video controls playsinline preload="none" src="' + esc(x.url) + '"></video></div>';
    }
    html += '<div class="sr-meta"><span class="sr-tag ' + (KINDC[x.platform] || 'lb') + '">' + (BADGE[x.platform] || x.platform) + '</span>' +
      '<span>' + esc(x.title) + '</span>' +
      (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">افتح في الموقع الأصلي</a>' : '') + '</div>';
    panel.style.display = '';
    box.innerHTML = html;
    panel.scrollIntoView({behavior:'smooth', block:'start'});
    var v = box.querySelector('video');
    if (v) v.play().catch(function () {});
  }

  /* ---------- controls ---------- */
  function run(allowEmpty) {
    var q = ($('srQ').value || '').trim();
    if (!q && !allowEmpty) { $('srQ').focus(); return; }
    query = q;
    $('srGo').disabled = true; $('srGo').textContent = 'بنبحث...';
    searchAll(q).then(function (res) {
      items = res; loadedAll = true;
      $('srGo').disabled = false; $('srGo').textContent = 'بحث';
      var errs = [];
      PROVIDERS.forEach(function (p) { if (p.lastError) errs.push(p.label + ': ' + p.lastError); });
      var note = 'البحث في محتواك إنت بس: فيديوهات قنواتك على يوتيوب (من الـAPI) + فيديوهات تيك توك بتاعتك اللي عندنا + مكتبة السيرفر. مفيش بحث في المنصات كلها.';
      if (errs.length) note = 'فيديوهات يوتيوب مش جاية دلوقتي (' + errs.join(' · ') + '). النتايج اللي تحت من محتواك المحلي بس.';
      $('srNote').textContent = note;
      render();
    });
  }

  var go = $('srGo');
  if (go) go.addEventListener('click', function () { run(false); });
  var chSel = $('srChSel');
  if (chSel) chSel.addEventListener('change', function () { chanFilter = this.value; render(); });
  var dSel = $('srDateSel');
  if (dSel) dSel.addEventListener('change', function () { dateFilter = this.value; render(); });
  var q = $('srQ');
  if (q) q.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
  var chips = $('srChips');
  if (chips) chips.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    filter = b.getAttribute('data-f');
    chips.querySelectorAll('button').forEach(function (k) { k.classList.toggle('on', k === b); });
    render();
  });
  render();
  run(true); // library browse: everything we have, no query needed
})();

;

/* Best time to publish: real posted times + real views per channel.
   A channel under 5 videos is labelled thin data instead of a confident pick. */
(function () {
  'use strict';
  var WORKER = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var FEED = 'https://tiktok-data.surge.sh/data.json';
  var DAYS = ['الأحد','الاتنين','التلات','الأربع','الخميس','الجمعة','السبت'];
  var cache = {session:null};

  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function num(n){ return (typeof n==='number'&&isFinite(n)) ? n.toLocaleString('en-US') : '—'; }
  function $(id){ return document.getElementById(id) || window.__el(id); }
  function session(){
    if (!cache.session) cache.session = fetch(WORKER+'/api/session',{cache:'no-store'}).then(function(r){return r.json();})
      .then(function(j){return (j&&j.token)||'';}).catch(function(){return '';});
    return cache.session;
  }
  function hh(h){ var ap = h < 12 ? 'ص' : 'م'; var x = h % 12; if (!x) x = 12; return x + ' ' + ap; }
  function parts(iso){
    var d = new Date(iso); if (isNaN(d)) return null;
    var f = new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',weekday:'short',hour:'2-digit',hour12:false});
    var o = {}; f.formatToParts(d).forEach(function(p){ o[p.type]=p.value; });
    var wd = {Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[o.weekday];
    var h = Number(o.hour) % 24;
    if (wd == null || !isFinite(h)) return null;
    return {wd: wd, h: h};
  }
  function bestFor(name, vids) {
    var byHour = {}, byDay = {}, used = 0;
    vids.forEach(function (v) {
      if (v.views == null || !(v.views > 0)) return; // videos with no real views are not part of the sample
      var p = parts(v.publishedAt); if (!p) return;
      used++;
      (byHour[p.h] = byHour[p.h] || []).push(v.views);
      (byDay[p.wd] = byDay[p.wd] || []).push(v.views);
    });
    // 3-hour posting windows, ranked by real average views
    var wins = [];
    for (var st = 0; st < 24; st += 3) {
      var arr = [];
      vids.forEach(function (v) {
        if (v.views == null || !(v.views > 0)) return;
        var p = parts(v.publishedAt); if (!p) return;
        if (p.h >= st && p.h < st + 3) arr.push(v.views);
      });
      if (arr.length) {
        var sum = arr.reduce(function (a, b) { return a + b; }, 0);
        wins.push({ st: st, avg: sum / arr.length, n: arr.length });
      }
    }
    wins.sort(function (a, b) { return b.avg - a.avg; });
    function top(map) {
      var best = null;
      Object.keys(map).forEach(function (k) {
        var arr = map[k], avg = arr.reduce(function(a,b){return a+b;},0)/arr.length;
        if (!best || avg > best.avg) best = {k:+k, avg:avg, n:arr.length};
      });
      return best;
    }
    return {name:name, n:used, total:vids.length, hour:top(byHour), day:top(byDay), wins:wins.slice(0,3)};
  }
  function rowHtml(b) {
    if (!b.n) return '<div class="bt-row"><span class="nm">'+esc(b.name)+'</span><span class="vv">مفيش بيانات</span></div>';
    var low = b.n < 5;
    var thin = b.n < 3; // one or two videos is not a pattern: no recommendation at all
    var badge = thin ? '<span class="bt-badge low">بيانات غير كافية</span>' : (low ? '<span class="bt-badge low">البيانات قليلة</span>' : '<span class="bt-badge">عينة كفاية</span>');
    var counted = b.total && b.total !== b.n ? (b.n + ' من ' + b.total + ' ليها بيانات') : (b.n + ' فيديو');
    var CONF = function (n) { return n >= 5 ? 'ثقة قوية' : (n >= 3 ? 'ثقة متوسطة' : 'ثقة ضعيفة'); };
    var CLS = function (n) { return n >= 5 ? 'ok' : (n >= 3 ? 'mid' : 'low'); };
    var lines = '';
    if (thin) {
      lines = '<small class="bt-sub">بيانات غير كافية لترشيح وقت نشر: الفيديوهات اللي ليها مشاهدات أقل من ٣</small>';
    } else {
      lines = (b.wins || []).map(function (w) {
        var lab = (w.st < 10 ? '0' : '') + w.st + ':00–' + (((w.st + 3) % 24) < 10 ? '0' : '') + ((w.st + 3) % 24) + ':00';
        return '<small class="bt-sub"><span dir="ltr" style="display:inline-block">' + lab + '</span> · متوسط ' + num(Math.round(w.avg)) + ' · ' + w.n + ' فيديو' +
          ' <span class="bt-conf ' + CLS(w.n) + '">' + CONF(w.n) + '</span></small>';
      }).join('');
      if (!lines) lines = '<small class="bt-sub">مفيش نوافذ زمنية ليها بيانات</small>';
    }
    return '<div class="bt-row"><div style="flex:1;min-width:0"><span class="nm">'+esc(b.name)+'</span>' + lines + '</div>' +
      '<span class="vv">'+counted+'</span>'+badge+'</div>';
  }
  function load() {
    var wrap = $('btWrap'); if (!wrap) return;
    var feedJob = fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json();}).catch(function(){return null;});
    var mineJob = session().then(function(tok){
      if (!tok) return null;
      return fetch(WORKER+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':tok}})
        .then(function(r){return r.json();}).catch(function(){return null;});
    });
    Promise.all([feedJob, mineJob]).then(function (r) {
      var feed = r[0], mine = r[1], out = [], byAcc = {}, byCh = {};
      ((feed && feed.videos) || []).forEach(function (v) {
        var k = '@' + String(v.account||'—').replace(/^@+/, '');
        (byAcc[k] = byAcc[k] || []).push({publishedAt:v.postedISO, views:(typeof v.views==='number'?v.views:null)});
      });
      Object.keys(byAcc).forEach(function (k) { out.push(bestFor(k + ' · TikTok', byAcc[k])); });
      ((mine && mine.items) || []).forEach(function (v) {
        var k = (v.channelTitle || 'قناة يوتيوب') + ' · YouTube';
        (byCh[k] = byCh[k] || []).push({publishedAt:v.publishedAt, views:(typeof v.views==='number'?v.views:null)});
      });
      Object.keys(byCh).forEach(function (k) { out.push(bestFor(k, byCh[k])); });
      if (!out.length) { wrap.innerHTML = '<p class="sr-note" style="margin:0">مفيش بيانات كفاية لحساب أحسن وقت.</p>'; return; }
      wrap.innerHTML = out.map(rowHtml).join('') +
        '<p class="sr-note" style="margin:10px 0 0">الحساب من وقت النشر الحقيقي (بتوقيت القاهرة، نوافذ ٣ ساعات) ومشاهدات كل فيديو من الـAPI. المعيار واحد لكل القنوات: عدد الفيديوهات اللي ليها مشاهدات فعلية. أقل من 3 = «بيانات غير كافية» ومفيش ترشيح، من 3 لـ4 = «البيانات قليلة»، 5 أو أكتر = «عينة كفاية». والترشيح نفسه (ساعة أو يوم) بيتطلب 3 فيديوهات على الأقل في نفس الساعة/اليوم.</p>';
    });
  }
  var tries = 0;
  (function wait(){
    if ($('btWrap')) { load(); return; }
    if (tries++ > 60) return;
    setTimeout(wait, 250);
  })();
})();

;

(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var bell=document.getElementById('hBell'),badge=document.getElementById('hBellN'),
      pop=document.getElementById('hBellPop'),list=document.getElementById('hBellList'),at=document.getElementById('hBellAt');
  if(!bell||!pop) return;
  var bd=document.createElement('div'); bd.className='h-bell-backdrop'; document.body.appendChild(bd);
  function setOpen(v){ pop.classList.toggle('on',!!v); bd.classList.toggle('on',!!v); document.body.classList.toggle('ovl-lock',!!v); }
  function esc(v){return String(v==null?'—':v).replace(/[&<>"]/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]})}
  var KIND={rejected:'فيديو مرفوض أو فشل',quiet:'قناة ساكتة',record:'رقم مشاهدات جديد'};
  /* التنبيهات بتتخزن على الجهاز وبتفضل لحد ما هو يقفلها أو يمسحها — مفيش حاجة بتختفي بمؤقّت. */
  var NB_KEY='mouHub.notifs.v1';
  function nbLoad(){try{var a=JSON.parse(localStorage.getItem(NB_KEY)||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
  function nbSave(a){try{localStorage.setItem(NB_KEY,JSON.stringify(a.slice(0,200)))}catch(e){}}
  function nbId(x){return String((x.kind||'')+'|'+(x.channel||'')+'|'+(x.videoId||'')+'|'+(x.detail||'')).slice(0,180)}
  function nbTime(at){try{return new Date(at).toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return '—'}}
  /* تنبيه رقم المشاهدات بيظهر بس لو الفرق مهم: ٥٪+ و٥٠ مشاهدة على الأقل. لو مش قادر أقرأ الأرقام، بسيبها. */
  function nbWorth(x){
    if(!x||x.kind!=='record') return true;
    var m=String(x.detail||'').match(/([0-9]+)[^0-9]+([0-9]+)/);
    if(!m) return true;
    var now=Number(m[1]), prev=Number(m[2]);
    if(!isFinite(now)||!isFinite(prev)||prev<=0) return true;
    return (now-prev>=50)&&(now>=prev*1.05);
  }
  function nbSync(server){
    var items=nbLoad(), map={}; items.forEach(function(i){map[i.id]=i});
    var live={};
    (server||[]).forEach(function(x){
      var id=nbId(x); live[id]=1;
      if(!map[id]){
        if(!nbWorth(x)){ map[id]={id:id,state:'read',at:x.at||new Date().toISOString()}; return; }
        var it={id:id,kind:x.kind,channel:x.channel,title:x.title||'',videoId:x.videoId||'',detail:x.detail,url:x.url||'',at:x.at||new Date().toISOString(),state:'unread'}; items.push(it); map[id]=it; }
      else if(map[id].state==='resolved'){ map[id].state='unread'; map[id].at=x.at||map[id].at; }
    });
    items.forEach(function(i){ if(!live[i.id]&&i.state!=='resolved'&&i.kind!=='record') i.state='resolved'; });
    items.sort(function(a,b){return String(b.at).localeCompare(String(a.at))});
    nbSave(items); return items;
  }
  function nbCount(items){ return items.filter(function(i){return i.state==='unread'}).length }
  function nbPaint(items){
    var un=nbCount(items);
    badge.textContent=un; badge.style.display=un?'inline-flex':'none';
    if(!items.length){ list.innerHTML='<div class="h-bell-empty">مفيش تنبيهات جديدة. مفيش فيديو مرفوض، ولا قناة ساكتة أكتر من 7 أيام، ولا رقم مشاهدات اتكسر.</div>'; return; }
    /* أرقام المشاهدات بتتجمّع في تنبيه واحد — القراءة اليومية مش تنبيه */
    var recs=items.filter(function(i){return i.kind==='record'});
    var rest=items.filter(function(i){return i.kind!=='record'});
    var html='';
    if(recs.length){
      var gUn=recs.filter(function(i){return i.state==='unread'}).length;
      var ids=recs.map(function(i){return i.id}).join('|');
      var head=recs.length===1?'رقم مشاهدات اتحدث':(recs.length+' أرقام مشاهدات اتحدثت');
      var lines=recs.slice(0,8).map(function(i){
        return '<small class="h-bell-line">'+esc(i.channel||'—')+(i.title?' · '+esc(i.title):'')+' — '+esc(i.detail)+'</small>';
      }).join('');
      if(recs.length>8) lines+='<small class="h-bell-line">+'+(recs.length-8)+' كمان</small>';
      html+='<div class="h-bell-row'+(gUn?' unread':'')+'"><b>'+esc(head)+'</b>'
        +'<small class="h-bell-when">آخر تحديث '+nbTime(recs[0].at)+'</small>'+lines
        +(gUn?'<button class="h-bell-ok" type="button" data-nbok="'+esc(ids)+'">تم</button>':'')+'</div>';
    }
    html+=rest.map(function(i){
      var open=i.url?' href="'+esc(i.url)+'" target="_blank" rel="noopener"':'';
      var cls='h-bell-row'+(i.state==='unread'?' unread':'')+(i.state==='resolved'?' resolved':'');
      var tag=i.state==='resolved'?'<small class="h-bell-tag">اتحلّت</small>':(i.state==='read'?'<small class="h-bell-tag">اتقرأ</small>':'');
      var act=i.state==='unread'?'<button class="h-bell-ok" type="button" data-nbok="'+esc(i.id)+'">تم</button>':'';
      var head='<b>'+esc(i.channel||'—')+' · '+esc(KIND[i.kind]||i.kind)+'</b>';
      var what=i.title?'<small class="h-bell-title">'+esc(i.title)+'</small>':'';
      return '<div class="'+cls+'"><a'+open+'>'+head+what+'<small>'+esc(i.detail)+'</small><small class="h-bell-when">'+nbTime(i.at)+'</small></a>'+tag+act+'</div>';
    }).join('');
    list.innerHTML=html;
  }
  function nbAction(){
    list.addEventListener('click',function(e){
      var ok=e.target.closest?e.target.closest('[data-nbok]'):null;
      if(ok){ e.preventDefault(); e.stopPropagation();
        var ids=String(ok.getAttribute('data-nbok')||'').split('|'), items=nbLoad();
        items.forEach(function(i){ if(ids.indexOf(i.id)>=0) i.state='read' });
        nbSave(items); nbPaint(items); return; }
    });
    var all=document.getElementById('hBellReadAll'), clr=document.getElementById('hBellClear');
    if(all) all.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation();
      var items=nbLoad(); items.forEach(function(i){ if(i.state==='unread') i.state='read' }); nbSave(items); nbPaint(items); });
    if(clr) clr.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation();
      var items=nbLoad().filter(function(i){return i.state==='unread'}); nbSave(items); nbPaint(items); });
  }
  nbAction();
  function load(){
    nbPaint(nbLoad());
    fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) throw new Error('no session');
      return fetch(W+'/api/alerts?days=7',{cache:'no-store',credentials:'include',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()});
    }).then(function(a){
      var items=nbSync((a&&a.alerts)||[]);
      nbPaint(items);
      at.textContent=a&&a.checkedAt?('آخر فحص '+new Date(a.checkedAt).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})):'—';
    }).catch(function(){
      nbPaint(nbLoad());
      at.textContent='آخر فحص: تعذر الاتصال — اللي متسجل عندك لسه موجود';
    });
  }
  bell.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var open=!pop.classList.contains('on');setOpen(open);if(open)load();});
  var xBtn=document.getElementById('hBellX');
  if(xBtn) xBtn.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();setOpen(false)});
  bd.addEventListener('click',function(){setOpen(false)});
  /* التنبيهات بتفضل مفتوحة لحد ما يتقفلها بنفسه: مفيش إغلاق بالضغط برّه ولا بالتمرير ولا بمؤقّت. */
  var tY=null;
  pop.addEventListener('touchstart',function(e){tY=e.touches&&e.touches[0]?e.touches[0].clientY:null},{passive:true});
  pop.addEventListener('touchmove',function(e){
    if(tY==null||!e.touches||!e.touches[0])return;
    if(e.touches[0].clientY-tY>70){tY=null;setOpen(false)}
  },{passive:true});
  pop.addEventListener('touchend',function(){tY=null},{passive:true});
  load();
})();

;

/* Suggested title + caption per video, built only from his own titles/captions. */
(function () {
  'use strict';
  var WORKER='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json';
  var STOP={'في':1,'من':1,'على':1,'عن':1,'إلى':1,'الى':1,'بعد':1,'قبل':1,'مع':1,'هذا':1,'هذه':1,'التي':1,'الذي':1,'كل':1,'عند':1,'بين':1,'حتى':1,'كان':1,'ثم':1,'أو':1,'او':1};
  var data=null, busy=false;
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function fmtDate(d){ var p=String(d||'').split('-'); return p.length===3? (p[2]+'/'+p[1]+'/'+p[0]) : d; }
  function norm(x){return String(x||'').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[إأآا]/g,'ا').replace(/[ىي]/g,'ي').replace(/ة/g,'ه').replace(/[ؤئ]/g,'ء').toLowerCase()}
  function words(x){return norm(x).split(/[^0-9a-z\u0621-\u064A_]+/).filter(function(w){return w && w.length>2 && !STOP[w]})}
  function clean(t){
    var x=String(t||'');
    x=x.replace(/Recitation:[\s\S]*$/i,'');
    x=x.replace(/#\S+/g,' ');
    x=x.replace(/\s+/g,' ').trim();
    return x;
  }
  function tags(t){
    var out=[], m=String(t||'').match(/#[^\s#]+/g)||[];
    m.forEach(function(h){ if(out.indexOf(h)<0) out.push(h); });
    return out;
  }
  function splitGloss(t){
    var x=String(t||'');
    var i=x.indexOf('|');
    if(i<0) return {ar:x,en:''};
    return {ar:x.slice(0,i).trim(), en:x.slice(i+1).replace(/#\S+/g,'').replace(/\s+/g,' ').trim()};
  }
  function items(){
    var out=[];
    (data.feed||[]).forEach(function(v){
      out.push({platform:'tiktok',channel:'@'+String(v.account||'').replace(/^@/,''),title:String(v.caption||''),views:(typeof v.views==='number'?v.views:null),url:v.url,publishedAt:v.postedISO});
    });
    (data.mine||[]).forEach(function(v){
      out.push({platform:'youtube',channel:v.channelTitle||'',title:String(v.title||''),views:(typeof v.views==='number'?v.views:null),url:'https://youtu.be/'+v.videoId,publishedAt:v.publishedAt});
    });
    return out;
  }
  function tagStats(list){
    var map={};
    list.forEach(function(v){
      if(v.views==null) return;
      tags(v.title).forEach(function(h){
        var k=h.toLowerCase(); (map[k]=map[k]||{tag:h,views:[],n:0}); map[k].views.push(v.views); map[k].n++;
      });
    });
    var arr=Object.keys(map).map(function(k){
      var o=map[k], sum=o.views.reduce(function(a,b){return a+b},0);
      return {tag:o.tag, n:o.n, avg:sum/o.views.length};
    });
    arr.sort(function(a,b){ return (b.avg-a.avg) || (b.n-a.n); });
    return arr;
  }
  function topTags(stats,n){ return stats.slice(0,n); }
  function bestByWords(list, core, platform){
    var w=words(core); if(!w.length) return null;
    var best=null;
    list.forEach(function(v){
      if(v===null) return;
      var vw=words(v.title), hit=0;
      w.forEach(function(x){ if(vw.indexOf(x)>=0) hit++; });
      if(!hit) return;
      var score=hit*1000000 + (v.views==null?0:v.views);
      if(platform && v.platform!==platform) score+=100000000; // prefer the other platform
      if(!best || score>best.score) best={score:score, v:v, hit:hit};
    });
    return best;
  }
  function build(){
    var list=items().filter(function(v){return v.title && v.title.trim()});
    var stats=tagStats(list);
    var globals=topTags(stats,4).map(function(x){return x.tag});
    var cards=list.map(function(v){
      var core=clean(v.title);
      var gl=splitGloss(core);
      var has=v.title;
      var ownTags=tags(has);
      // topic match among his own other videos
      var partner=bestByWords(list.filter(function(o){return o!==v}), gl.ar, v.platform);
      var family=partner&&partner.hit>=1?partner.v:null;
      var famTags=family?tags(family.title):[];
      var useTags=[], tagSrc='own';
      var srcTags = ownTags.length? ownTags : famTags;
      if(!ownTags.length) tagSrc = famTags.length? 'family':'global';
      srcTags.forEach(function(h){ if(useTags.indexOf(h)<0 && useTags.length<4) useTags.push(h); });
      if(!useTags.length){
        // no tags of his own for this video: build tags from the video's own words, never from another topic
        tagSrc='words';
        words(gl.ar).slice(0,3).forEach(function(w){ useTags.push('#'+w); });
      }
      // arabic title
      var arTitle = gl.ar + (useTags.length?(' '+useTags.join(' ')):'');
      // english title
      var en='';
      if(gl.en) en=gl.en;
      else if(partner && splitGloss(clean(partner.v.title)).en) en=splitGloss(clean(partner.v.title)).en;
      // caption: his best-performing caption in the same family
      var capSrc=null;
      var wv=words(gl.ar), bestSrc=null;
      list.forEach(function(o){
        if(o===v || o.views==null) return;
        var ow=words(o.title), hit=0;
        wv.forEach(function(x){ if(ow.indexOf(x)>=0) hit++; });
        if(!hit) return;
        if(!bestSrc || o.views>bestSrc.views) bestSrc=o;
      });
      if(bestSrc && bestSrc.views > (v.views==null?-1:v.views)) capSrc=bestSrc;
      var caption = capSrc ? clean(capSrc.title) : gl.ar;
      if(caption.length>240) caption=caption.slice(0,240).trim()+'…';
      if(useTags.length) caption=caption+' '+useTags.join(' ');
      return {v:v, ar:arTitle, en:en, cap:caption, why:{
        tagSrc:tagSrc,
        tags:useTags.map(function(h){ var st=stats.filter(function(s){return s.tag.toLowerCase()===h.toLowerCase()})[0]; return st? (st.tag+' (متوسط '+num(Math.round(st.avg))+' على '+st.n+')') : h; }),
        family: family? {title:clean(family.title).slice(0,70), views:family.views, platform:family.platform} : null
      }};
    });
    cards.sort(function(a,b){ return ((b.v.views==null?-1:b.v.views) - (a.v.views==null?-1:a.v.views)); });
    return {cards:cards, stats:stats};
  }
  function render(){
    var host=document.getElementById('sgList'); if(!host) return;
    var q=norm(document.getElementById('sgQ').value||''), plat=document.getElementById('sgPlat').value;
    var out=[], shown=0;
    (data.cards||[]).forEach(function(c){
      if(plat && c.v.platform!==plat) return;
      if(q && norm(c.v.title+' '+c.v.channel).indexOf(q)<0) return;
      shown++;
      if(shown>60) return;
      var whyTag = c.why.tags.length? ((c.why.tagSrc==='own'?'هاشتاجات الفيديو نفسه من عندك: ':c.why.tagSrc==='family'?'هاشتاجات نفس الموضوع من فيديو تاني لك: ':'مفيش هاشتاجات سابقة للفيديو، دي من كلمات عنوانك: ')+c.why.tags.join(' · ')) : 'مفيش هاشتاجات عندك للفيديو ده';
      var whyFam = c.why.family? (' · الكابشن من: «'+esc(c.why.family.title)+'» — '+num(c.why.family.views)+' مشاهدة') : '';
      out.push('<div class="sg-card">'+
        '<div class="sg-head"><b>'+esc(clean(c.v.title).slice(0,90))+'</b><small>'+esc(c.v.platform==='youtube'?'YouTube':'TikTok')+' · '+esc(c.v.channel)+' · '+(c.v.views==null?'—':num(c.v.views)+' مشاهدة')+'</small></div>'+
        '<div class="sg-row"><div class="sg-rh"><span class="sg-lbl">عنوان عربي</span><button class="sg-cp" data-i="'+shown+'" data-k="ar">نسخ</button></div><p class="sg-txt">'+esc(c.ar)+'</p></div>'+
        '<div class="sg-row"><div class="sg-rh"><span class="sg-lbl">عنوان إنجليزي</span>'+(c.en?'<button class="sg-cp" data-i="'+shown+'" data-k="en">نسخ</button>':'')+'</div><p class="sg-txt en">'+(c.en?esc(c.en):'—')+'</p></div>'+
        '<div class="sg-row"><div class="sg-rh"><span class="sg-lbl">كابشن</span><button class="sg-cp" data-i="'+shown+'" data-k="cap">نسخ</button></div><p class="sg-txt">'+esc(c.cap)+'</p></div>'+
        '<div class="sg-why">'+esc(whyTag)+whyFam+(c.en?'':' · مفيش نسخة إنجليزية من كلامك للفيديو ده')+'</div>'+
      '</div>');
    });
    host.innerHTML = out.length? out.join('') : '<div class="sg-note">مفيش نتائج للفلتر ده.</div>';
    document.getElementById('sgNote').textContent = 'عدد الفيديوهات: '+shown+' من '+((data.cards||[]).length)+' · الهاشتاجات مرتبة بمتوسط مشاهداتك الحقيقي (مش عدد مرات الاستخدام). أقل من 5 فيديوهات = بيانات قليلة.';
    Array.prototype.forEach.call(host.querySelectorAll('.sg-cp'), function(b){
      b.addEventListener('click', function(){
        var c=(data.cards||[])[Number(b.getAttribute('data-i'))-1]; if(!c) return;
        var k=b.getAttribute('data-k'), txt = k==='ar'?c.ar : k==='en'?c.en : c.cap;
        var done=function(){ var old=b.textContent; b.textContent='اتنسخ'; setTimeout(function(){b.textContent=old},1200); };
        if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(txt).then(done, done); }
        else { var ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy')}catch(e){} document.body.removeChild(ta); done(); }
      });
    });
  }
  function load(){
    if(busy) return; busy=true;
    var note=document.getElementById('sgNote'); if(note) note.textContent='بنقرأ بياناتك من الـAPI…';
    var feedJob=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.videos)||[]}).catch(function(){return []});
    var mineJob=fetch(WORKER+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return [];
      return fetch(WORKER+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()}).then(function(a){return (a&&a.items)||[]});
    }).catch(function(){return []});
    Promise.all([feedJob,mineJob]).then(function(res){
      data=build.call(null, res[0], res[1]);
      render(); busy=false;
    }).catch(function(){ busy=false; if(note) note.textContent='تعذر قراءة البيانات.'; });
  }
  // build needs both sources: shim items() to use injected payload
  var _origItems=items;
  items=function(){ return _origItems(); };
  var _build=build;
  build=function(feed,mine){ data={feed:feed,mine:mine}; return _build(); };
  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-view="suggest"]'):null;
    if(t && !data) setTimeout(load, 30);
  });
  var q=document.getElementById('sgQ'), pl=document.getElementById('sgPlat');
  if(q) q.addEventListener('input', function(){ if(data) render(); });
  if(pl) pl.addEventListener('change', function(){ if(data) render(); });
})();

;

/* Monthly report from real data, printed to PDF by the browser. */
(function () {
  'use strict';
  var WORKER='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json';
  var MN=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var all=null, ready=false;
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function items(feed,mine){
    var out=[];
    (feed||[]).forEach(function(v){ out.push({platform:'tiktok',channel:'@'+String(v.account||'').replace(/^@/,''),title:String(v.caption||''),views:(typeof v.views==='number'?v.views:null),at:v.postedISO,url:v.url}); });
    (mine||[]).forEach(function(v){ out.push({platform:'youtube',channel:v.channelTitle||'',title:String(v.title||''),views:(typeof v.views==='number'?v.views:null),at:v.publishedAt,url:'https://youtu.be/'+v.videoId}); });
    return out.filter(function(v){return v.at});
  }
  function key(iso){ var d=new Date(iso); if(isNaN(d)) return null; return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'); }
  function label(k){ var p=k.split('-'); return MN[Number(p[1])-1]+' '+p[0]; }
  function render(k){
    var host=document.getElementById('rpBody'); if(!host) return;
    var rows=(all||[]).filter(function(v){return key(v.at)===k});
    var head='<div><h4 class="rp-h">تقرير شهر '+esc(label(k))+'</h4><p class="rp-sub">اتولّد '+esc(new Date().toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'short'}))+' · الأرقام من YouTube Data API وملف بيانات تيك توك، لحظة التوليد. المشاهدات تراكمية للفيديوهات اللي اتنشرت في الشهر ده.</p></div>';
    if(!rows.length){ host.innerHTML=head+'<p class="sr-note">مفيش فيديوهات منشورة في الشهر ده في بياناتنا، فمفيش أرقام أطلعها.</p>'; return; }
    var withV=rows.filter(function(v){return v.views!=null});
    var total=withV.reduce(function(a,b){return a+b.views},0);
    var avg=withV.length?Math.round(total/withV.length):null;
    var byCh={};
    rows.forEach(function(v){ var c=(v.platform==='youtube'?'YouTube · ':'TikTok · ')+v.channel; (byCh[c]=byCh[c]||[]).push(v); });
    var chRows=Object.keys(byCh).map(function(c){
      var a=byCh[c].filter(function(v){return v.views!=null});
      var t=a.reduce(function(x,y){return x+y.views},0);
      return {name:c, n:byCh[c].length, nv:a.length, total:t, avg:a.length?Math.round(t/a.length):null};
    }).sort(function(a,b){return b.total-a.total});
    var top=rows.slice().sort(function(a,b){return (b.views==null?-1:b.views)-(a.views==null?-1:a.views)}).slice(0,5);
    var h='';
    h+='<div class="rp-kpis">';
    h+='<div class="rp-kpi"><span>إجمالي المشاهدات</span><strong>'+num(total)+'</strong></div>';
    h+='<div class="rp-kpi"><span>عدد الفيديوهات</span><strong>'+num(rows.length)+'</strong></div>';
    h+='<div class="rp-kpi"><span>متوسط مشاهدات الفيديو</span><strong>'+(avg==null?'—':num(avg))+'</strong></div>';
    h+='<div class="rp-kpi"><span>فيديوهات ليها مشاهدات</span><strong>'+num(withV.length)+' من '+num(rows.length)+'</strong></div>';
    h+='</div>';
    h+='<div><h4 class="rp-h" style="font-size:12px;margin-bottom:6px">أعلى ٥ فيديوهات</h4><table class="rp-tbl"><thead><tr><th>الفيديو</th><th>القناة</th><th>مشاهدات</th></tr></thead><tbody>';
    top.forEach(function(v){ h+='<tr><td class="t">'+esc(String(v.title||'').slice(0,70))+'</td><td class="t">'+esc((v.platform==='youtube'?'YT':'TT')+' · '+v.channel)+'</td><td class="n">'+(v.views==null?'—':num(v.views))+'</td></tr>'; });
    h+='</tbody></table></div>';
    h+='<div><h4 class="rp-h" style="font-size:12px;margin-bottom:6px">مقارنة القنوات</h4><table class="rp-tbl"><thead><tr><th>القناة</th><th>فيديوهات</th><th>مشاهدات</th><th>متوسط</th></tr></thead><tbody>';
    chRows.forEach(function(c){ h+='<tr><td class="t">'+esc(c.name)+'</td><td class="n">'+num(c.n)+(c.nv!==c.n?(' ('+num(c.nv)+' ليها بيانات)'):'')+'</td><td class="n">'+num(c.total)+'</td><td class="n">'+(c.avg==null?'—':num(c.avg))+'</td></tr>'; });
    h+='</tbody></table></div>';
    host.innerHTML=head+h;
  }
  function fill(){
    var sel=document.getElementById('rpMonth'); if(!sel||!all) return;
    var keys={};
    all.forEach(function(v){ var k=key(v.at); if(k) keys[k]=1; });
    var list=Object.keys(keys).sort().reverse();
    if(!list.length){ sel.innerHTML='<option>مفيش بيانات</option>'; document.getElementById('rpBody').innerHTML='<p class="sr-note">مفيش بيانات منشورة عندنا لسه.</p>'; return; }
    sel.innerHTML=list.map(function(k){return '<option value="'+k+'">'+esc(label(k))+'</option>'}).join('');
    render(list[0]);
    sel.addEventListener('change', function(){ render(sel.value); });
  }
  var CKEY='hub.rp.data.v1';
  function load(){
    if(ready) return; ready=true;
    try{ var c=JSON.parse(localStorage.getItem(CKEY)||'null');
      if(c&&c.all&&c.at&&(Date.now()-c.at)<6*3600e3){ all=c.all; fill(); } }catch(e){}
    var f=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.videos)||[]}).catch(function(){return []});
    var m=fetch(WORKER+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return [];
      return fetch(WORKER+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()}).then(function(a){return (a&&a.items)||[]});
    }).catch(function(){return []});
    Promise.all([f,m]).then(function(res){ all=items(res[0],res[1]);
      try{ localStorage.setItem(CKEY, JSON.stringify({at:Date.now(), all:all})); }catch(e){}
      fill(); });
  }
  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-view="report"]'):null;
    if(t){ setTimeout(load, 30); setTimeout(function(){
      var host=document.getElementById('rpBody');
      if(host && host.querySelector('.sk')){
        host.innerHTML='<div><h4 class="rp-h">تقرير الشهر</h4><p class="sr-note">مش قادر أجيب بيانات التقرير دلوقتي. الأرقام بتيجي من يوتيوب وتيك توك مباشرة، ولو الاتصال اتقطع مفيش رقم أطلعه.</p><button class="h-add" type="button" id="rpRetry" style="margin-top:10px">حاول تاني</button></div>';
        var b=document.getElementById('rpRetry');
        if(b) b.addEventListener('click', function(){ ready=false; document.getElementById('rpBody').innerHTML='<p class="sr-note">بنحسب…</p>'; load(); });
      }
    }, 9000); }
  });
  /* أول ما صفحة التقارير تتفتح بنحمّل — والتقرير بيتبني من الكاش فورًا لو موجود */
  var openedAt=0;
  setInterval(function(){
    var v=document.getElementById('hv-report');
    if(!v||!v.classList.contains('on')) { openedAt=0; return; }
    if(!openedAt) openedAt=Date.now();
    load();
    var host=document.getElementById('rpBody');
    if(host && host.querySelector('.sk') && Date.now()-openedAt>9000){
      host.innerHTML='<div><h4 class="rp-h">تقرير الشهر</h4><p class="sr-note">مش قادر أجيب بيانات التقرير دلوقتي. الأرقام بتيجي من يوتيوب وتيك توك مباشرة، ولو الاتصال اتقطع مفيش رقم أطلعه.</p><button class="h-add" type="button" id="rpRetry" style="margin-top:10px">حاول تاني</button></div>';
      var b=document.getElementById('rpRetry');
      if(b) b.addEventListener('click', function(){ ready=false; openedAt=Date.now(); document.getElementById('rpBody').innerHTML='<p class="sr-note">بنحسب…</p>'; load(); });
    }
  }, 600);
  var pb=document.getElementById('rpPrint');
  if(pb) pb.addEventListener('click', function(){ window.print(); });
})();

;

/* Per-video page: real numbers + comparison with the channel average. */
(function () {
  'use strict';
  var WORKER='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json', LIB='library.json';
  var lib=null, feed=null, mine=null, loaded=false;
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function norm(x){return String(x||'').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[إأآا]/g,'ا').replace(/[ىي]/g,'ي').replace(/ة/g,'ه').replace(/#\S+/g,'').replace(/\s+/g,' ').trim().toLowerCase()}
  function load(){
    if(loaded) return Promise.resolve(); loaded=true;
    var a=fetch(LIB+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return Array.isArray(j)?j:(j.items||[])}).catch(function(){return []});
    var b=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.videos)||[]}).catch(function(){return []});
    var c=fetch(WORKER+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return [];
      return fetch(WORKER+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()}).then(function(o){return (o&&o.items)||[]});
    }).catch(function(){return []});
    return Promise.all([a,b,c]).then(function(res){ lib=res[0]; feed=res[1]; mine=res[2]; });
  }
  function findLib(file){
    var l=lib||[];
    for(var i=0;i<l.length;i++){ if(String(l[i].file||'')===String(file||'')) return l[i]; }
    for(var j=0;j<l.length;j++){ if(norm(l[j].title||l[j].name).indexOf(norm(file))>=0) return l[j]; }
    return null;
  }
  function published(it){
    var t=norm(it.title||it.name);
    var m=(mine||[]).filter(function(v){ var vt=norm(v.title); return vt && (vt===t || vt.indexOf(t)>=0 || t.indexOf(vt)>=0); })[0];
    if(m) return {kind:'youtube', v:m};
    var f=(feed||[]).filter(function(v){ var vt=norm(v.caption); return vt && (vt===t || vt.indexOf(t)>=0 || t.indexOf(vt)>=0); })[0];
    if(f) return {kind:'tiktok', v:f};
    return null;
  }
  function chanAvg(kind, v){
    var arr = kind==='youtube' ? (mine||[]).filter(function(x){return x.channelId===v.channelId}) : (feed||[]).filter(function(x){return x.account===v.account});
    var withV=arr.filter(function(x){return typeof x.views==='number'});
    if(!withV.length) return null;
    var sum=withV.reduce(function(a,b){return a+b.views},0);
    return {avg:sum/withV.length, n:withV.length, total:arr.length};
  }
  function render(file){
    var host=document.getElementById('vdBody'); if(!host) return;
    var it=findLib(file);
    if(!it){ host.innerHTML='<p class="sr-note">مفيش فيديو بالاسم ده في المكتبة.</p>'; return; }
    var pub=published(it);
    var h='';
    var cleanT=String(it.title||it.name||it.file||'—').replace(/\s*[—–-]\s*thumbnail\s*$/i,'').trim();
    h+='<p class="vd-title">'+esc(cleanT)+'</p>';
    var meta=[];
    if(it.dur||it.duration) meta.push('المدة '+(it.dur||it.duration)+' ث');
    if(it.file) meta.push(it.file);
    if(it.channel) meta.push(it.channel);
    h+='<p class="vd-sub">'+esc(meta.join(' · ')||'—')+'</p>';
    if(pub){
      var v=pub.v, isY=pub.kind==='youtube';
      var views=(typeof v.views==='number')?v.views:null;
      var likes=isY?(typeof v.likes==='number'?v.likes:null):null;
      var comments=isY?(typeof v.comments==='number'?v.comments:null):null;
      var eng=(views&&likes!=null)?(((likes+(comments||0))/views)*100):null;
      h+='<div class="vd-kpis">';
      h+='<div class="vd-kpi"><span>مشاهدات</span><strong>'+(views==null?'—':num(views))+'</strong></div>';
      h+='<div class="vd-kpi"><span>لايكات</span><strong>'+(likes==null?'—':num(likes))+'</strong></div>';
      h+='<div class="vd-kpi"><span>تعليقات</span><strong>'+(comments==null?'—':num(comments))+'</strong></div>';
      h+='<div class="vd-kpi"><span>نسبة التفاعل</span><strong>'+(eng==null?'—':(eng.toFixed(1)+'%'))+'</strong></div>';
      h+='</div>';
      var c=chanAvg(pub.kind, v);
      var cmp='';
      if(c && views!=null){
        var diff=views-c.avg;
        var pct=c.avg?Math.round((diff/c.avg)*100):null;
        cmp='متوسط قناته '+num(Math.round(c.avg))+' مشاهدة على '+c.n+' فيديو ('+c.total+' إجمالي). '+
          (views===0? 'الفيديو ده لسه من غير مشاهدات.' : (diff>=0? 'الفيديو ده أعلى من المتوسط بـ ':'الفيديو ده أقل من المتوسط بـ ')+
          (pct==null?'—':Math.abs(pct)+'%')+'.');
      } else if(c){ cmp='متوسط قناته '+num(Math.round(c.avg))+' على '+c.n+' فيديو، بس مشاهدات الفيديو ده مش متاحة.'; }
      else { cmp='مفيش أرقام كفاية لقناته عشان نحسب متوسط.'; }
      h+='<div class="vd-cmp">'+esc(cmp)+'<br>تاريخ النشر: '+esc(String(v.publishedAt||v.postedISO||v.posted||'—').slice(0,10))+' · القناة: '+esc(isY?(v.channelTitle||'—'):('@'+String(v.account||'')))+'</div>';
      h+='<div class="vd-acts">';
      if(v.url||v.videoId) h+='<a class="vd-btn" href="'+esc(v.url||('https://youtu.be/'+v.videoId))+'" target="_blank" rel="noopener">افتح الفيديو المنشور</a>';
      h+='</div>';
    } else {
      h+='<div class="vd-kpis">';
      h+='<div class="vd-kpi"><span>مشاهدات</span><strong>—</strong></div>';
      h+='<div class="vd-kpi"><span>لايكات</span><strong>—</strong></div>';
      h+='<div class="vd-kpi"><span>تعليقات</span><strong>—</strong></div>';
      h+='<div class="vd-kpi"><span>نسبة التفاعل</span><strong>—</strong></div>';
      h+='</div>';
      h+='<div class="vd-cmp">الفيديو ده مش منشور على قناة من قنواتك في البيانات اللي عندنا، فمفيش مشاهدات ولا لايكات ولا تعليقات. مش هحط أرقام من عندي.</div>';
    }
    // publish route
    var reqId='srv:'+(it.file||'');
    var canPublish=!!document.querySelector('[data-req="'+reqId.replace(/"/g,'')+'"]');
    h+='<div class="vd-acts" style="margin-top:10px">'+
      (canPublish? '<button class="vd-btn go" type="button" id="vdPub">انشر على يوتيوب</button>'
                 : '<button class="vd-btn" type="button" disabled>النشر مش متاح للفيديو ده</button>')+
      '</div>';
    if(!canPublish) h+='<p class="vd-sub" style="margin-top:8px">النشر من اللوحة بيشتغل على ملفات مكتبة السيرفر بس، والفيديو ده مش منها.</p>';
    host.innerHTML=h;
    var pb=document.getElementById('vdPub');
    if(pb) pb.addEventListener('click', function(){
      var b=document.querySelector('[data-req="'+reqId+'"]');
      if(b){ b.click(); } else { fpAlert('مفيش زرار نشر للفيديو ده في المكتبة.'); }
    });
  }
  function open(file){
    load().then(function(){
      var v=document.querySelector('[data-view="video"]'); 
      var views=document.querySelectorAll('.h-view');
      for(var i=0;i<views.length;i++) views[i].classList.toggle('on', views[i].id==='hv-video');
      render(file);
      window.scrollTo(0,0);
    });
  }
  document.addEventListener('click', function(e){
    var row=e.target.closest?e.target.closest('.lib-row'):null;
    if(!row) return;
    if(e.target.closest('button') || e.target.closest('a')) return;
    var sTxt=(row.querySelector('.lib-m .s')||{}).textContent||'';
    var m=sTxt.match(/[\w.\-]+\.(mp4|mov|webm|m4v|MP4|MOV)/);
    var file=m?m[0]:'';
    var title=(row.querySelector('.lib-m .t')||{}).textContent||'';
    load().then(function(){
      var target=file&&findLib(file);
      if(!target){
        var l=lib||[];
        for(var i=0;i<l.length;i++){ if(norm(l[i].title||l[i].name).indexOf(norm(title).slice(0,20))>=0){ target=l[i]; break; } }
      }
      var vv=document.querySelectorAll('.h-view');
      for(var j=0;j<vv.length;j++) vv[j].classList.toggle('on', vv[j].id==='hv-video');
      render(target?(target.file||target.title):(file||title));
      window.scrollTo(0,0);
    });
  });
  window.__openVideo=open;
})();

;

/* PWA: install as a mobile app. */
(function(){
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('/sw.js').catch(function(){});
    /* تسخين الكاش: صفحات التبويبات الخمسة + الأصول، عشان التنقل يبقى فوري من غير شبكة */
    var WARM=['/dash.html','/library.html','/publish.html','/analytics.html','/more.html','/assets/hub.css','/assets/hub.js','/fonts.css','/design.css'];
    function warm(){
      if(!window.caches) return;
      caches.keys().then(function(ks){
        var name=ks.filter(function(k){return k.indexOf('hub-shell-')===0}).sort().pop();
        if(!name) return;
        caches.open(name).then(function(c){
          WARM.forEach(function(u){
            c.match(u,{ignoreSearch:true}).then(function(hit){
              if(hit) return;
              fetch(u,{cache:'force-cache'}).then(function(r){ if(r&&r.ok) c.put(u,r.clone()); }).catch(function(){});
            });
          });
        });
      }).catch(function(){});
    }
    if('requestIdleCallback' in window) requestIdleCallback(warm,{timeout:2500}); else setTimeout(warm,1500);
  }
  var btn=document.getElementById('pwaInstall');
  var deferred=null;
  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault(); deferred=e;
    if(btn){ btn.style.display='inline-flex'; btn.disabled=false; }
  });
  window.addEventListener('appinstalled', function(){
    if(btn){ btn.textContent='اتثبتت ✓'; btn.disabled=true; }
  });
  if(btn) btn.addEventListener('click', function(){
    if(deferred){ deferred.prompt(); deferred=null; return; }
    var st=document.getElementById('pwaNote');
    if(st) st.textContent = (window.matchMedia('(display-mode: standalone)').matches)
      ? 'اللوحة شغالة كتطبيق مستقل دلوقتي.'
      : 'المتصفح ده مش بيعرض زرار التثبيت دلوقتي. على أندرويد: من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية». على آيفون: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».';
  });
})();

;

/* Words + hashtags from his own titles, ranked by real average views. */
(function(){
  'use strict';
  var WORKER='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json';
  var STOP={'في':1,'من':1,'على':1,'عن':1,'إلى':1,'الى':1,'بعد':1,'قبل':1,'مع':1,'هذا':1,'هذه':1,'التي':1,'الذي':1,'كل':1,'عند':1,'بين':1,'حتى':1,'كان':1,'ثم':1,'أو':1,'او':1,'shorts':1,'the':1,'and':1,'for':1,'upon':1,'when':1,'with':1,'while':1,'one':1,'someone':1,'via':1,'text':1,'from':1,'hisn':1,'muslim':1,'opendua':1,'org':1,'ihsan':1,'labs':1,'human':1,'development':1,'fund':1,'cc':1,'by':1,'recitation':1,'muhammad':1,'jumah':1};
  var loaded=false;
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function norm(x){return String(x||'').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[إأآا]/g,'ا').replace(/[ىي]/g,'ي').replace(/ة/g,'ه').toLowerCase()}
  function tags(t){return (String(t||'').match(/#[^\s#]+/g)||[])}
  function wordsOf(t){
    var clean=String(t||'').replace(/Recitation:[\s\S]*$/i,'').replace(/#\S+/g,' ');
    return norm(clean).split(/[^0-9a-z\u0621-\u064A_]+/).filter(function(w){return w && w.length>2 && !STOP[w]});
  }
  function rank(map){
    return Object.keys(map).map(function(k){ var o=map[k]; return {t:o.t,n:o.n,avg:o.sum/o.n}; })
      .sort(function(a,b){ return (b.avg-a.avg)||(b.n-a.n) });
  }
  function collect(videos){
    var tm={}, wm={};
    videos.forEach(function(v){
      if(typeof v.views!=='number') return;
      tags(v.title).forEach(function(h){
        var k=h.toLowerCase(); (tm[k]=tm[k]||{t:h,n:0,sum:0}); tm[k].n++; tm[k].sum+=v.views;
      });
      var seen={};
      wordsOf(v.title).forEach(function(w){
        if(seen[w]) return; seen[w]=1;
        (wm[w]=wm[w]||{t:w,n:0,sum:0}); wm[w].n++; wm[w].sum+=v.views;
      });
    });
    return {tags:rank(tm), words:rank(wm)};
  }
  function rows(arr, max){
    return arr.slice(0,max).map(function(x){
      var small=x.n<5;
      return '<div class="wd-row"><span class="wd-t">'+esc(x.t)+'</span>'+
        '<span class="wd-v">'+num(Math.round(x.avg))+'</span>'+
        '<span class="wd-n">'+x.n+' فيديو</span>'+
        (small?'<span class="wd-b">بيانات قليلة</span>':'<span class="wd-b ok">عينة كفاية</span>')+'</div>';
    }).join('');
  }
  function load(){
    if(loaded) return; loaded=true;
    var f=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return ((j&&j.videos)||[]).map(function(v){return {title:v.caption,views:v.views}})}).catch(function(){return []});
    var m=fetch(WORKER+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return [];
      return fetch(WORKER+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()}).then(function(o){return ((o&&o.items)||[]).map(function(v){return {title:v.title,views:v.views}})});
    }).catch(function(){return []});
    Promise.all([f,m]).then(function(res){
      var all=res[0].concat(res[1]);
      var r=collect(all);
      var withV=all.filter(function(v){return typeof v.views==='number'}).length;
      var host=document.getElementById('wdList');
      host.innerHTML='<p class="sr-note">من '+withV+' فيديو ليها مشاهدات ('+res[0].length+' تيك توك + '+res[1].length+' يوتيوب). المتوسط لكل كلمة/هاشتاج من مشاهدات الفيديوهات اللي فيها.</p>'+
        '<div class="wd-sec">هاشتاجات — الأعلى متوسط مشاهدات</div>'+rows(r.tags,25)+
        '<div class="wd-sec">كلمات من العناوين</div>'+rows(r.words,25);
    });
  }
  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-view="words"]'):null;
    if(t) setTimeout(load,30);
  });
})();

;

/* Ideas store (worker KV) + daily subscriber history. */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var ST={idea:'فكرة',written:'مكتوبة',filmed:'متصورة',published:'منشورة'};
  var ORDER=['idea','written','filmed','published'];
  var loaded={ideas:false,subs:false};
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function tok(){ return fetch(W+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}) }
  function api(path,opts){ return tok().then(function(t){ opts=opts||{}; opts.headers=Object.assign({},opts.headers||{},{'x-mou-tv-session':t}); if(opts.body) opts.headers['content-type']='application/json'; return fetch(W+path,opts).then(function(r){return r.json()}) }) }
  function renderIdeas(data){
    var host=document.getElementById('idList'); if(!host) return;
    var list=(data&&data.ideas)||[];
    document.getElementById('idNote').textContent = list.length? (list.length+' فكرة متخزنة في الـworker. اضغط الحالة عشان تغيّرها.') : 'مفيش أفكار لسه — اكتب فكرة فوق واضغط أضف.';
    if(!list.length){ host.innerHTML=''; return; }
    host.innerHTML=list.map(function(it){
      var chips=ORDER.map(function(k){ return '<button class="id-chip'+(it.status===k?' on':'')+'" data-id="'+esc(it.id)+'" data-st="'+k+'">'+ST[k]+'</button>' }).join('');
      return '<div class="id-card"><b>'+esc(it.title)+'</b>'+
        '<div class="id-meta">'+(it.date?('التاريخ المستهدف: '+esc(fmtDate(it.date))):'مفيش تاريخ مستهدف')+(it.channel?(' · '+esc(it.channel)):'')+'</div>'+
        '<div class="id-chips">'+chips+'</div>'+
        '<div class="id-acts"><button data-draft="'+esc(it.id)+'">حوّلها لمسودة نشر</button><button class="del" data-del="'+esc(it.id)+'">احذف</button></div></div>';
    }).join('');
    host.querySelectorAll('[data-st]').forEach(function(b){
      b.onclick=function(){ api('/api/ideas',{method:'POST',body:JSON.stringify({id:b.getAttribute('data-id'),status:b.getAttribute('data-st')})}).then(function(){ loaded.ideas=false; loadIdeas(); }).catch(function(){ document.getElementById('idNote').textContent='مش قادر أغيّر الحالة.'; }); };
    });
    host.querySelectorAll('[data-del]').forEach(function(b){
      b.onclick=function(){ if(!fpGate('تحذف الفكرة؟', b)) return; api('/api/ideas?id='+encodeURIComponent(b.getAttribute('data-del')),{method:'DELETE'}).then(function(){ loaded.ideas=false; loadIdeas(); }).catch(function(){ document.getElementById('idNote').textContent='مش قادر أحذف الفكرة.'; }); };
    });
    host.querySelectorAll('[data-draft]').forEach(function(b){
      b.onclick=function(){
        var it=list.filter(function(x){return x.id===b.getAttribute('data-draft')})[0]; if(!it) return;
        var req=document.querySelector('[data-req]');
        if(!req){ fpAlert('شاشة النشر مش متاحة دلوقتي. افتح إدارة المحتوى الأول.'); return; }
        req.click();
        setTimeout(function(){ var t=document.getElementById('pubTitle'); if(t){ t.value=it.title.slice(0,100); t.dispatchEvent(new Event('input')); } },300);
      };
    });
  }
  function loadIdeas(){ if(loaded.ideas) return; loaded.ideas=true; api('/api/ideas').then(renderIdeas).catch(function(){ document.getElementById('idNote').textContent='تعذر قراءة الأفكار.'; }); }
  function spark(rows){
    if(rows.length<2) return '';
    var vals=rows.map(function(r){return r.subs}), min=Math.min.apply(null,vals), max=Math.max.apply(null,vals);
    var span=(max-min)||1, w=100, h=100;
    var pts=vals.map(function(v,i){ return (i*(w/(vals.length-1))).toFixed(2)+','+(h-((v-min)/span)*h).toFixed(2) }).join(' ');
    return '<svg class="sb-spark" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="'+pts+'" fill="none" stroke="#ffd98a" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>';
  }
  function renderSubs(data){
    var host=document.getElementById('sbBody'); if(!host) return;
    var log=(data&&data.log)||[];
    var byCh={};
    log.forEach(function(r){ (byCh[r.ch]=byCh[r.ch]||[]).push(r); });
    var keys=Object.keys(byCh);
    if(!keys.length){ host.innerHTML='<p class="sr-note">مفيش قراءات مسجلة لسه.</p>'; document.getElementById('sbNote').textContent=''; return; }
    var first=log.map(function(r){return r.d}).sort()[0];
    document.getElementById('sbNote').textContent='التسجيل بدأ '+first+' · '+log.length+' قراءة · كل قراءة من YouTube API لحظة تسجيلها.';
    host.innerHTML=keys.map(function(ch){
      var rows=byCh[ch].sort(function(a,b){return a.d<b.d?-1:1});
      var last=rows[rows.length-1];
      var diff=rows.length>1? last.subs-rows[0].subs : null;
      return '<div class="sb-card"><div class="sb-h"><b>'+esc(last.name)+'</b><span>'+num(last.subs)+'</span></div>'+
        spark(rows)+
        '<div class="sb-f">'+(rows.length===1?'يوم واحد مسجل ('+esc(last.d)+') — الخط هيبان لما يبقى فيه أكتر من يوم.':'من '+esc(rows[0].d)+' لـ '+esc(last.d)+' · الفرق '+(diff>=0?'+':'')+num(diff)+' مشترك')+'</div></div>';
    }).join('');
  }
  function loadSubs(){ if(loaded.subs) return; loaded.subs=true; api('/api/subs').then(renderSubs).catch(function(){ document.getElementById('sbNote').textContent='تعذر قراءة سجل المشتركين.'; }); }
  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-view]'):null;
    if(!t) return;
    var v=t.getAttribute('data-view');
    if(v==='ideas') setTimeout(loadIdeas,30);
    if(v==='subs') setTimeout(loadSubs,30);
  });
  var add=document.getElementById('idAdd');
  if(add) add.addEventListener('click', function(){
    var t=document.getElementById('idTitle'), st=document.getElementById('idStatus'), d=document.getElementById('idDate');
    if(!t.value.trim()) return;
    var raw=(d.value||'').trim(), iso='';
    var m=raw.match(/^(\d{1,2})\s*[\/\-.\s]\s*(\d{1,2})\s*[\/\-.\s]\s*(\d{4})$/);
    if(m) iso=m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);
    api('/api/ideas',{method:'POST',body:JSON.stringify({title:t.value.trim(),status:st.value,date:iso})}).then(function(){ t.value=''; d.value=''; loaded.ideas=false; loadIdeas(); });
  });
  var now=document.getElementById('sbNow');
  if(now) now.addEventListener('click', function(){ now.disabled=true; api('/api/subs',{method:'POST'}).then(function(r){ renderSubs(r); now.disabled=false; }).catch(function(){ now.disabled=false; }); });
})();

;

/* Bottom navigation: 5 items max, everything else inside "المزيد". */
(function(){
  'use strict';
  var IC={
    home:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3.5" y="5" width="25" height="22" rx="7" fill="url(#tb-blue)"/><path d="M3.5 12C3.5 7.6 7.1 5 12 5h11.5c4.4 0 4.5 2.6 4.5 7H3.5z" fill="url(#tb-sheen)" opacity=".55"/><rect x="8" y="15" width="4" height="8" rx="2" fill="#08152b" opacity=".45"/><rect x="14" y="12" width="4" height="11" rx="2" fill="#e6ecf8" opacity=".95"/><rect x="20" y="17" width="4" height="6" rx="2" fill="#08152b" opacity=".38"/></svg>',
    lib:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="3.5" width="18" height="21" rx="5" fill="#e6ecf8" opacity=".16"/><rect x="4.5" y="7" width="18.5" height="21.5" rx="5.5" fill="url(#tb-cyan)"/><path d="M4.5 12.5C4.5 8.5 7.4 7 11 7h6.5c4.2 0 5.5 1.6 5.5 5.5z" fill="url(#tb-sheen)" opacity=".5"/><path d="M11.6 13.4v9.4l8.1-4.7z" fill="#e6ecf8" opacity=".95"/></svg>',
    pub:'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M28.6 3.4 3.2 13.9l10.3 3.4z" fill="url(#tb-amber)"/><path d="M28.6 3.4 13.5 17.3l2.6 11.3z" fill="url(#tb-amber)" opacity=".82"/><path d="M28.6 3.4 13.5 17.3l7.9 3.2z" fill="#e6ecf8" opacity=".35"/><path d="M13.5 17.3 3.2 13.9l10.3-3.1z" fill="#3a1a00" opacity=".18"/></svg>',
    chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    more:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="4" width="24" height="24" rx="8.5" fill="url(#tb-slate)"/><path d="M4 12.5C4 7.6 7.6 4 12.5 4h7C24.4 4 28 7.6 28 12.5z" fill="url(#tb-sheen)" opacity=".45"/><circle cx="12.2" cy="12.4" r="2.7" fill="#e6ecf8" opacity=".95"/><circle cx="19.8" cy="12.4" r="2.7" fill="#e6ecf8" opacity=".62"/><circle cx="12.2" cy="19.8" r="2.7" fill="#e6ecf8" opacity=".62"/><circle cx="19.8" cy="19.8" r="2.7" fill="#e6ecf8" opacity=".95"/></svg>',
    clap:'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.5 12.5h17.2l5.8-3.4v16.4a3 3 0 0 1-3 3H7.5a3 3 0 0 1-3-3z" fill="url(#tb-violet)"/><path d="M27.5 9.1 22.6 12H4.5V8.6a2.4 2.4 0 0 1 3.2-2.3L27.5 9.1z" fill="url(#tb-violet)" opacity=".85"/><path d="M4.5 8.6 8.9 6.1l3.2 3.1-4.4 2.5zM12.6 4.6l4.4-1.1 3.2 3.1-4.4 1.6z" fill="#0e2450" opacity=".45"/><circle cx="13" cy="20" r="4.4" fill="#0e2450" opacity=".45"/><circle cx="12" cy="18.8" r="1.5" fill="#e6ecf8" opacity=".6"/></svg>',
    fb:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.6-1.5h1.6V4.3c-.3 0-1.3-.1-2.4-.1-2.4 0-4.1 1.5-4.1 4.2v1.9H7.6v3h2.7V21z"/></svg>',
    search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
    star:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.8 6.2 20.8l1.1-6.4L2.6 9.8l6.5-.9z"/></svg>',
    robot:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="9" width="22" height="17" rx="6" fill="url(#tb-violet)"/><rect x="12.5" y="3.5" width="7" height="6" rx="2.4" fill="#e6ecf8" opacity=".9"/><circle cx="12" cy="17" r="2.4" fill="#e6ecf8"/><circle cx="20" cy="17" r="2.4" fill="#e6ecf8"/><rect x="11" y="22" width="10" height="2.2" rx="1.1" fill="#0e2450" opacity=".55"/></svg>',
    gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>'
  };
  var bar=document.getElementById('hBottom'); if(!bar||bar.querySelector('a')) return;
  var main=[['dashboard','الرئيسية',IC.home],['library','المكتبة',IC.lib],['publish','النشر',IC.pub],['analytics','التحليلات',IC.chart],['comments','التعليقات',IC.clap],['command','القيادة',IC.robot]];
  bar.innerHTML=main.map(function(m){ return '<button type="button" data-b="'+m[0]+'">'+m[2]+'<span>'+m[1]+'</span></button>' }).join('');
  setActive('dashboard');
  function go(view){
    if(view==='command'){ location.href='command.html'; return; }
    var t=document.querySelector('.h-nav [data-view="'+view+'"]')||document.querySelector('[data-view="'+view+'"]');
    if(t) t.click();
  }
  function setActive(k){
    bar.querySelectorAll('button').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-b')===k) });
  }
  bar.addEventListener('click', function(e){
    var b=e.target.closest('button'); if(!b) return;
    var k=b.getAttribute('data-b');
    go(k); setActive(k);
  });
  document.addEventListener('click', function(e){
    var t=e.target&&e.target.closest?e.target.closest('[data-pg]'):null;
    if(!t) return;
    var pg=t.getAttribute('data-pg');
    setActive(pg==='dashboard'?'dashboard':(pg==='plib'?'library':pg));
  });

})();

;

/* Monthly goals per channel: default = best month +20%, editable, saved in the worker. */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json';
  var started=false, DATA=null, GOALS={};
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function tok(){return fetch(W+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''})}
  function monthKey(iso){ var d=new Date(iso); if(isNaN(d)) return null; return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'); }
  function nowKey(){ var d=new Date(); return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'); }
  function group(list){
    var g={};
    list.forEach(function(v){
      if(typeof v.views!=='number' || !v.at) return;
      var m=monthKey(v.at); if(!m) return;
      g[v.key]=g[v.key]||{key:v.key,name:v.name,months:{}};
      var mm=g[v.key].months[m]=g[v.key].months[m]||{views:0,videos:0};
      mm.views+=v.views; mm.videos++;
    });
    return g;
  }
  function render(){
    var host=document.getElementById('goalList'); if(!host||!DATA) return;
    var cur=nowKey(), out=[];
    Object.keys(DATA).forEach(function(k){
      var c=DATA[k];
      var thisM=c.months[cur]||{views:0,videos:0};
      var best=null;
      Object.keys(c.months).forEach(function(m){ if(!best||c.months[m].views>best.views) best=c.months[m] });
      var defViews=best?Math.round(best.views*1.2):0, defVideos=best?Math.round(best.videos*1.2):0;
      var g=GOALS[k]||{};
      var goalViews=(g.views!=null?g.views:defViews), goalVideos=(g.videos!=null?g.videos:defVideos);
      var pct=goalViews?Math.min(100,Math.round(thisM.views/goalViews*100)):0;
      out.push('<div class="gl-card" data-k="'+esc(k)+'">'+
        '<div class="gl-h"><b>'+esc(c.name)+'</b><span>'+esc(cur)+'</span></div>'+
        '<div class="gl-bar"><div class="gl-fill" style="width:'+pct+'%"></div></div>'+
        '<div class="gl-nums"><span>مشاهدات الشهر <b>'+num(thisM.views)+'</b> من <b>'+num(goalViews)+'</b> ('+pct+'%)</span>'+
        '<span>فيديوهات <b>'+num(thisM.videos)+'</b> من <b>'+num(goalVideos)+'</b></span></div>'+
        '<div class="gl-edit"><input type="number" min="0" data-f="views" value="'+goalViews+'"><input type="number" min="0" data-f="videos" value="'+goalVideos+'"><button type="button" data-save="'+esc(k)+'">حفظ الهدف</button></div>'+
        '<div class="gl-default">'+(g.views!=null?'هدف محفوظ من عندك':'افتراضي: أفضل شهر ('+(best?(num(best.views)+' مشاهدة، '+best.videos+' فيديو'):'—')+') +٢٠٪')+'</div>'+
      '</div>');
    });
    host.innerHTML=out.join('')||'<p class="sr-note">مفيش قنوات ليها بيانات لسه.</p>';
    host.querySelectorAll('[data-save]').forEach(function(b){
      b.onclick=function(){
        var card=b.closest('.gl-card'), k=b.getAttribute('data-save');
        var views=Number(card.querySelector('[data-f="views"]').value)||0;
        var videos=Number(card.querySelector('[data-f="videos"]').value)||0;
        window.MOU_TOKEN(true).then(function(t){
          return fetch(W+'/api/goals',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify({channelId:k,views:views,videos:videos})}).then(function(r){return r.json()});
        }).then(function(r){ if(r&&r.goals){ GOALS=r.goals; render(); } });
      };
    });
  }
  function load(){
    if(started) return; started=true;
    var f=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return ((j&&j.videos)||[]).map(function(v){return {views:v.views,at:v.postedISO,key:'tt:'+v.account,name:'@'+String(v.account||'').replace(/^@/,'')+' · TikTok'}})}).catch(function(){return []});
    var m=fetch(W+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return {mine:[],goals:{}};
      var t=j.token;
      return Promise.all([
        fetch(W+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.json()}).then(function(o){return ((o&&o.items)||[]).map(function(v){return {views:v.views,at:v.publishedAt,key:v.channelId,name:(v.channelTitle||'YouTube')+' · YouTube'}})}).catch(function(){return []}),
        fetch(W+'/api/goals',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.json()}).then(function(o){return (o&&o.goals)||{}}).catch(function(){return {}})
      ]).then(function(a){ return {mine:a[0],goals:a[1]} });
    }).catch(function(){return {mine:[],goals:{}}});
    Promise.all([f,m]).then(function(res){
      GOALS=res[1].goals||{};
      DATA=Object.assign({}, group(res[0]), group(res[1].mine));
      render();
    });
  }
  document.addEventListener('click', function(e){
    if(e.target.closest && e.target.closest('[data-view="overview"]')) setTimeout(load,30);
  });
  setTimeout(load,400);
})();

;

/* Week vs last week per channel and per platform, from real publish dates. */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev', FEED='https://tiktok-data.surge.sh/data.json';
  var started=false;
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function num(n){return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—'}
  function fmt(n){ if(n==null) return '—'; var v=Math.round(n); return (v>0?'+':'')+v.toLocaleString('en-US') }
  function cls(n){ return n==null?'flat':(n>0?'up':(n<0?'down':'flat')) }
  function agg(list){
    var a={views:0,videos:0,likes:0,comments:0,hasEng:false};
    list.forEach(function(v){
      if(typeof v.views==='number') a.views+=v.views;
      a.videos++;
      if(typeof v.likes==='number'){ a.likes+=v.likes; a.hasEng=true; }
      if(typeof v.comments==='number'){ a.comments+=v.comments; }
    });
    a.eng = (a.hasEng && a.views>0) ? ((a.likes+a.comments)/a.views*100) : null;
    return a;
  }
  function bucket(list, fromDays, toDays){
    var now=Date.now(), out=[];
    list.forEach(function(v){
      var t=v.at?new Date(v.at).getTime():NaN; if(isNaN(t)) return;
      var days=(now-t)/86400000;
      if(days>=fromDays && days<toDays) out.push(v);
    });
    return out;
  }
  function row(name, cur, prev, note){
    var dv=cur.views-prev.views, de=(cur.eng!=null&&prev.eng!=null)?(cur.eng-prev.eng):null;
    return '<div class="wk-row"><b>'+esc(name)+'</b><span class="wk-d '+cls(dv)+'">'+fmt(dv)+'</span>'+
      '<div class="wk-sub"><span>مشاهدات: '+num(cur.views)+' مقابل '+num(prev.views)+'</span>'+
      '<span>فيديوهات: '+cur.videos+' مقابل '+prev.videos+'</span>'+
      '<span>تفاعل: '+(cur.eng==null?'—':cur.eng.toFixed(1)+'%')+' مقابل '+(prev.eng==null?'—':prev.eng.toFixed(1)+'%')+(de==null?'':' ('+fmt(de)+' نقطة)')+'</span>'+
      (note?'<span>'+esc(note)+'</span>':'')+'</div></div>';
  }
  function render(list){
    var host=document.getElementById('weekList'); if(!host) return;
    var curW=bucket(list,0,7), prevW=bucket(list,7,14);
    var chans={};
    list.forEach(function(v){ (chans[v.name]=chans[v.name]||[]).push(v) });
    var html='';
    html+=row('كل المنصات', agg(curW), agg(prevW), '');
    ['youtube','tiktok'].forEach(function(p){
      var f=list.filter(function(v){return v.platform===p});
      html+=row(p==='youtube'?'YouTube':'TikTok', agg(bucket(f,0,7)), agg(bucket(f,7,14)), p==='tiktok'?'تيك توك مفيش لايكات ولا تعليقات في بياناتنا':'' );
    });
    Object.keys(chans).forEach(function(n){
      html+=row(n, agg(bucket(chans[n],0,7)), agg(bucket(chans[n],7,14)), '');
    });
    host.innerHTML=html;
  }
  function load(){
    if(started) return; started=true;
    var f=fetch(FEED+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return ((j&&j.videos)||[]).map(function(v){return {platform:'tiktok',name:'@'+String(v.account||'').replace(/^@/,'')+' · TikTok',at:v.postedISO,views:v.views}})}).catch(function(){return []});
    var m=fetch(W+'/api/session',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(!j||!j.token) return [];
      return fetch(W+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':j.token}}).then(function(r){return r.json()}).then(function(o){return ((o&&o.items)||[]).map(function(v){return {platform:'youtube',name:(v.channelTitle||'YouTube')+' · YouTube',at:v.publishedAt,views:v.views,likes:v.likes,comments:v.comments}})});
    }).catch(function(){return []});
    Promise.all([f,m]).then(function(res){ render(res[0].concat(res[1])); });
  }
  setTimeout(load,600);
})();

;



/* Video management: real edits, delete with confirmation, thumbnail, comments, captions. */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var items=[], loaded=false, cur=null;
  function q(s){ return document.querySelector(s) }
  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]}) }
  function num(n){ return (typeof n==='number'&&isFinite(n))?n.toLocaleString('en-US'):'—' }
  function api(path,opt){
    opt=opt||{}; opt.credentials='include'; opt.cache='no-store';
    if(opt.body) opt.headers=Object.assign({'content-type':'application/json'},opt.headers||{});
    return fetch(W+path,opt).then(function(r){
      return r.json().catch(function(){return {}}).then(function(j){ j.__status=r.status; return j });
    }).catch(function(){ return {__status:0, reason:'مش قادر أوصل للسيرفر.'} });
  }
  function note(t){ var n=q('#mgNote'); if(n) n.textContent=t }

  function absUrl(u){return u?(u.indexOf('http')===0?u:'https://tiktok-numbers.surge.sh'+u):''}
  function renderList(){
    var host=q('#mgList'); if(!host) return;
    var term=(q('#mgQ').value||'').trim().toLowerCase();
    var ch=q('#mgCh').value;
    var list=items.filter(function(v){
      if(ch && v.channelId!==ch) return false;
      if(term && String(v.title||'').toLowerCase().indexOf(term)<0) return false;
      return true;
    });
    if(!list.length){ host.innerHTML='<p class="mg-note">مفيش فيديو مطابق.</p>'; return; }
    host.innerHTML=list.map(function(v){
      return '<button type="button" class="mg-row'+(cur&&cur.videoId===v.videoId?' on':'')+'" data-v="'+esc(v.videoId)+'">'+
        (v.thumb?'<img src="'+esc(absUrl(v.thumb))+'" alt="" loading="lazy">':'')+
        '<span class="m"><span class="t">'+esc(v.title||'—')+'</span>'+
        '<span class="s">'+esc(v.channelTitle||'')+' · '+num(v.views)+' مشاهدة</span></span></button>';
    }).join('');
    note(list.length+' فيديو من '+items.length+'. اختار واحد للتعديل.');
  }

  function chanOptions(){
    var sel=q('#mgCh'); if(!sel||sel.dataset.done) return;
    var seen={};
    items.forEach(function(v){ if(!seen[v.channelId]){ seen[v.channelId]=v.channelTitle||v.channelId } });
    Object.keys(seen).forEach(function(id){
      var o=document.createElement('option'); o.value=id; o.textContent=seen[id]; sel.appendChild(o);
    });
    sel.dataset.done='1';
  }

  function loadList(){
    if(loaded) return Promise.resolve();
    return api('/api/mine').then(function(j){
      if(!j || j.__status!==200 || !j.ok){ note('الجلسة انتهت أو الـworker رفض الطلب. سجّل دخول تاني.'); return; }
      items=(j.items||[]); loaded=true; chanOptions(); renderList();
    });
  }

  function field(lbl,id,val,type){
    return '<label><span class="mg-lbl">'+lbl+'</span>'+(type==='area'
      ? '<textarea id="'+id+'">'+esc(val)+'</textarea>'
      : '<input id="'+id+'" type="text" value="'+esc(val)+'">')+'</label>';
  }

  function open(videoId){
    var v=items.filter(function(x){return x.videoId===videoId})[0];
    if(!v) return;
    cur={videoId:v.videoId, channelId:v.channelId, title:v.title, thumb:v.thumb};
    renderList();
    var host=q('#mgEdit');
    host.innerHTML='<div class="mg-f"><p class="mg-note">بنقرأ بيانات الفيديو من يوتيوب…</p></div>';
    api('/api/video?videoId='+encodeURIComponent(v.videoId)+'&channelId='+encodeURIComponent(v.channelId)).then(function(j){
      if(j.__status!==200 || j.state!=='ok'){
        host.innerHTML='<div class="mg-f"><p class="mg-msg bad">'+esc(j.reason||'مش قادر أقرأ الفيديو.')+'</p></div>'; return;
      }
      if(j.channelId && cur) cur.channelId=j.channelId;
      j.channelId = (cur && cur.channelId) || j.channelId || '';
      var priv=j.privacyStatus||'private';
      var h='';
      h+='<div class="mg-f">';
      h+='<p class="mg-note" style="margin:0">'+esc(j.title||'')+' · '+num(j.views)+' مشاهدة · '+num(j.likes)+' لايك · '+num(j.comments)+' تعليق · '+(j.duration||'—')+'</p>';
      h+=field('العنوان — أقصى طول 100 حرف','mgTitle',j.title||'');
      h+=field('الوصف — أقصى طول 5000 حرف','mgDesc',j.description||'','area');
      h+=field('الوسوم مفصولة بفاصلة','mgTags',(j.tags||[]).join(', '));
      h+='<label><span class="mg-lbl">الخصوصية</span><select id="mgPriv">'+
         ['public','unlisted','private'].map(function(x){
           var ar=x==='public'?'عام':(x==='unlisted'?'غير مدرج':'خاص');
           return '<option value="'+x+'"'+(priv===x?' selected':'')+'>'+ar+'</option>';
         }).join('')+'</select></label>';
      h+='<button type="button" class="mg-btn" id="mgSave">حفظ التعديلات على يوتيوب</button>';
      h+='<p class="mg-msg" id="mgSaveMsg"></p>';
      h+='</div>';

      h+='<div class="mg-f"><span class="mg-lbl">المصغرة</span>';
      h+='<p class="mg-note" style="margin:0">لينك صورة من مكتبة مو تي في بس (نفس مسار النشر).</p>';
      h+='<input id="mgThumb" type="text" placeholder="https://tiktok-numbers.surge.sh/library/…jpg">';
      h+='<button type="button" class="mg-btn ghost" id="mgThumbGo">حفظ المصغرة</button>';
      h+='<p class="mg-msg" id="mgThumbMsg"></p></div>';

      h+='<div class="mg-f"><span class="mg-lbl">السبتايتل</span><div id="mgCaps"><p class="mg-note" style="margin:0">بنقرأ…</p></div><button type="button" class="mg-btn ghost" id="mgCapOpen" style="margin-top:8px">افتح سبتايتل الفيديو ده</button></div>';

      h+='<div class="mg-f"><span class="mg-lbl">التعليقات</span><div id="mgCm"><p class="mg-note" style="margin:0">بنقرأ…</p></div></div>';

      h+='<div class="mg-f"><span class="mg-lbl">حذف الفيديو</span>';
      h+='<p class="mg-note" style="margin:0">الحذف نهائي على يوتيوب. اكتب كلمة «حذف» في الخانة عشان الزرار يتفتح.</p>';
      h+='<input id="mgDelWord" type="text" placeholder="اكتب: حذف">';
      h+='<button type="button" class="mg-btn danger" id="mgDelGo" disabled>الحذف مقفول</button>';
      h+='<p class="mg-msg" id="mgDelMsg"></p></div>';

      host.innerHTML=h;
      wire(j);
      loadComments(j.videoId,j.channelId);
      window.__mgVideo={videoId:j.videoId,channelId:j.channelId,title:j.title};
      loadCaps(j.videoId,j.channelId);
    });
  }

  function wire(j){
    var save=q('#mgSave');
    if(save) save.addEventListener('click', function(){
      var msg=q('#mgSaveMsg'); msg.className='mg-msg'; msg.textContent='بنحفظ على يوتيوب…';
      save.disabled=true;
      var body={
        videoId:j.videoId, channelId:j.channelId,
        title:q('#mgTitle').value,
        description:q('#mgDesc').value,
        tags:(q('#mgTags').value||'').split(',').map(function(t){return t.trim()}).filter(Boolean),
        privacyStatus:q('#mgPriv').value
      };
      api('/api/video/update',{method:'POST',body:JSON.stringify(body)}).then(function(r){
        save.disabled=false;
        if(r.state==='ok'){
          msg.className='mg-msg ok';
          msg.textContent='اتحفظ على يوتيوب: العنوان والوصف والوسوم والخصوصية ('+(r.privacyStatus==='public'?'عام':r.privacyStatus==='unlisted'?'غير مدرج':'خاص')+').';
          var it=items.filter(function(x){return x.videoId===j.videoId})[0];
          if(it){ it.title=r.title; renderList(); }
        } else {
          msg.className='mg-msg bad';
          msg.textContent='يوتيوب رفض: '+((r.reason||'')||('كود '+(r.httpStatus||r.__status)));
        }
      });
    });

    var tg=q('#mgThumbGo');
    if(tg) tg.addEventListener('click', function(){
      var msg=q('#mgThumbMsg');
      if(tg.dataset.arm!=='1'){
        tg.dataset.arm='1'; tg.textContent='تأكيد رفع المصغرة';
        msg.className='mg-msg'; msg.textContent='دوس تاني عشان تتأكد إن المصغرة تتغير على يوتيوب.';
        return;
      }
      tg.dataset.arm=''; tg.textContent='حفظ المصغرة';
      msg.className='mg-msg'; msg.textContent='بنرفع المصغرة…';
      var url=(q('#mgThumb').value||'').trim();
      if(!url){ msg.className='mg-msg bad'; msg.textContent='حط لينك الصورة الأول.'; return; }
      tg.disabled=true;
      api('/api/thumbnail',{method:'POST',body:JSON.stringify({videoId:j.videoId, thumbnailUrl:url})}).then(function(r){
        tg.disabled=false;
        if(r.ok||r.state==='ok'){ msg.className='mg-msg ok'; msg.textContent='المصغرة اتحفظت على يوتيوب.'; }
        else { msg.className='mg-msg bad'; msg.textContent='يوتيوب رفض المصغرة: '+esc(r.reason||('كود '+r.__status)); }
      });
    });

    var dw=q('#mgDelWord'), dg=q('#mgDelGo');
    if(dw&&dg){
      dw.addEventListener('input', function(){ var okk=(dw.value||'').trim()==='حذف'; dg.disabled=!okk; dg.textContent=okk?'احذف الفيديو نهائي':'الحذف مقفول' });
      dg.addEventListener('click', function(){
        var msg=q('#mgDelMsg'); msg.className='mg-msg'; msg.textContent='بنحذف من يوتيوب…'; dg.disabled=true;
        api('/api/video/delete',{method:'POST',body:JSON.stringify({videoId:j.videoId,channelId:j.channelId,confirm:'DELETE'})}).then(function(r){
          if(r.state==='ok'){
            msg.className='mg-msg ok'; msg.textContent='الفيديو اتحذف من يوتيوب.';
            items=items.filter(function(x){return x.videoId!==j.videoId}); cur=null;
            renderList(); q('#mgEdit').innerHTML='';
          } else {
            msg.className='mg-msg bad'; msg.textContent='يوتيوب رفض الحذف: '+esc(r.reason||('كود '+r.__status)); dg.disabled=false;
          }
        });
      });
    }
  }

  function loadCaps(videoId,channelId){
    api('/api/captions?videoId='+encodeURIComponent(videoId)+'&channelId='+encodeURIComponent(channelId)).then(function(r){
      var host=q('#mgCaps'); if(!host) return;
      if(r.state!=='ok'){ host.innerHTML='<p class="mg-note" style="margin:0">'+esc(r.reason||'مش قادر أقرأ السبتايتل.')+'</p>'; return; }
      if(!r.count){ host.innerHTML='<p class="mg-note" style="margin:0">مفيش سبتايتل على الفيديو ده.</p>'; return; }
      host.innerHTML='<div class="mg-cm">'+r.tracks.map(function(t){
        var kind=t.trackKind==='asr'?'تلقائي':'مرفوع';
        return '<div class="mg-c"><span class="a">'+esc(t.language||'—')+' · '+kind+'</span>'+
               '<div class="x">'+esc(t.name||'بدون اسم')+' · '+(t.isDraft?'مسودة':'منشور')+' · '+esc(t.status||'—')+'</div></div>';
      }).join('')+'</div>';
    });
  }

  function loadComments(videoId,channelId){
    api('/api/comments?videoId='+encodeURIComponent(videoId)+'&channelId='+encodeURIComponent(channelId)).then(function(r){
      var host=q('#mgCm'); if(!host) return;
      if(r.state!=='ok'){ host.innerHTML='<p class="mg-note" style="margin:0">'+esc(r.reason||'مش قادر أقرأ التعليقات.')+'</p>'; return; }
      if(r.disabled){ host.innerHTML='<p class="mg-note" style="margin:0">التعليقات مقفولة على الفيديو ده.</p>'; return; }
      if(!r.count){ host.innerHTML='<p class="mg-note" style="margin:0">مفيش تعليقات على الفيديو ده.</p>'; return; }
      host.innerHTML='<div class="mg-cm">'+r.threads.map(function(t){
        var reps=(t.replies||[]).map(function(x){
          return '<div class="r">'+esc(x.author||'—')+': '+esc(x.text||'')+'</div>';
        }).join('');
        return '<div class="mg-c"><span class="a">'+esc(t.author||'—')+'</span>'+
          '<div class="x">'+esc(t.text||'')+'</div>'+
          (reps?'<div class="mg-note" style="margin:6px 0 0">الردود:</div>'+reps:'')+
          '<div style="display:grid;gap:6px;margin-top:8px"><input type="text" class="mg-rep" data-p="'+esc(t.commentId)+'" placeholder="اكتب رد (بيتنشر علنًا باسم القناة)"><button type="button" class="mg-btn ghost mg-rep-go" data-p="'+esc(t.commentId)+'">رد</button></div>'+
          '<p class="mg-msg" id="rp-'+esc(t.commentId)+'"></p></div>';
      }).join('')+'</div>';
    });
  }

  document.addEventListener('click', function(e){
    var row=e.target.closest?e.target.closest('.mg-row'):null;
    if(row){ open(row.getAttribute('data-v')); return; }
    var rb=e.target.closest?e.target.closest('.mg-rep-go'):null;
    if(rb){
      var pid=rb.getAttribute('data-p');
      var inp=document.querySelector('.mg-rep[data-p="'+pid+'"]');
      var msg=document.getElementById('rp-'+pid);
      var txt=(inp&&inp.value||'').trim();
      if(!txt){ if(msg){msg.className='mg-msg bad'; msg.textContent='الرد فاضي.';} return; }
      if(rb.dataset.arm!=='1'){
        rb.dataset.arm='1'; rb.textContent='تأكيد الرد';
        if(msg){msg.className='mg-msg'; msg.textContent='دوس تاني عشان الرد يتنشر علنًا باسم القناة.';}
        return;
      }
      rb.dataset.arm=''; rb.textContent='رد';
      rb.disabled=true;
      api('/api/comment/reply',{method:'POST',body:JSON.stringify({parentId:pid,text:txt,channelId:cur?cur.channelId:''})}).then(function(r){
        rb.disabled=false;
        if(r.state==='ok'){ if(msg){msg.className='mg-msg ok'; msg.textContent='الرد اتنشر على يوتيوب.';} inp.value=''; }
        else if(msg){ msg.className='mg-msg bad'; msg.textContent='يوتيوب رفض الرد: '+esc(r.reason||('كود '+r.__status)); }
      });
    }
  });

  var qi=q('#mgQ'); if(qi) qi.addEventListener('input', renderList);
  var cs=q('#mgCh'); if(cs) cs.addEventListener('change', renderList);

  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-view="manage"],[data-m="manage"]'):null;
    if(t){ loadList(); }
  });
  window.__manageOpen=function(id){ loadList().then(function(){ if(id) open(id); }); };
  setTimeout(function(){ if(document.getElementById('hv-manage')) loadList(); }, 1200);
})();

;

/* Scheduled publishing: queue in the worker, cron uploads at the chosen time. */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var filesLoaded=false, chLoaded=false, timer=null, FILEMAP={};
  function q(s){ return document.querySelector(s) }
  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]}) }
  function api(path,opt){
    opt=opt||{}; opt.credentials='include'; opt.cache='no-store';
    opt.headers=Object.assign({},opt.headers||{});
    if(opt.body) opt.headers['content-type']='application/json';
    return fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}).catch(function(){return ''}).then(function(tokApi){
      if(tokApi) opt.headers['x-mou-tv-session']=tokApi;
      return fetch(W+path,opt).then(function(r){ return r.json().catch(function(){return {}}).then(function(j){ j.__status=r.status; return j }) })
        .catch(function(){ return {__status:0, reason:'مش قادر أوصل للسيرفر.'} });
    });
  }
  function pad(n){ return (n<10?'0':'')+n }
  function fmtWhen(iso){
    var d=new Date(iso); if(isNaN(d.getTime())) return '—';
    return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()+' · '+pad(d.getHours())+':'+pad(d.getMinutes());
  }
  function statusChip(st){
    var m={scheduled:'مجدول',published:'اتنشر',failed:'فشل',canceled:'ملغي'};
    var cls={scheduled:'#ffd98a',published:'#4ade80',failed:'#f87171',canceled:'#5a6c8a'};
    return '<b style="color:'+(cls[st]||'#5a6c8a')+'">'+(m[st]||st)+'</b>';
  }
  function loadFiles(){
    if(filesLoaded) return Promise.resolve();
    var staticP=fetch('library.json',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      return ((j&&j.items)||[]).filter(function(x){ return x.kind==='video' }).map(function(i){
        var abs=i.url?(i.url.indexOf('http')===0?i.url:'https://tiktok-numbers.surge.sh'+i.url):'';
        return {url:abs,name:i.name||i.file,size:i.sizeBytes||null,dur:i.duration||null};
      });
    }).catch(function(){ return [] });
    var upP=api('/api/library').then(function(j){
      if(j.__status!==200||!j.ok) return [];
      return (j.items||[]).filter(function(i){ return !i.kind || i.kind==='video' }).map(function(i){ return {url:W+i.url,name:(i.name||i.file)+' (مرفوع)',size:i.sizeBytes||null,dur:null} });
    }).catch(function(){ return [] });
    return Promise.all([staticP,upP]).then(function(res){
      var sel=q('#scFile'); if(!sel) return;
      var all=res[1].concat(res[0]).filter(function(x){ return x.url });
      FILEMAP={}; all.forEach(function(x){ FILEMAP[x.url]=x });
      sel.innerHTML=all.map(function(i){
        return '<option value="'+esc(i.url)+'">'+esc(i.name)+'</option>';
      }).join('')||'<option value="">مفيش فيديو على السيرفر</option>';
      filesLoaded=true;
    });
  }
  function loadChannels(){
    if(chLoaded) return Promise.resolve();
    return api('/api/mine').then(function(j){
      if(j.__status!==200||!j.ok) return;
      var seen={}, order=[];
      (j.items||[]).forEach(function(v){ if(!seen[v.channelId]){ seen[v.channelId]=v.channelTitle||v.channelId; order.push(v.channelId) } });
      var sel=q('#scCh'); if(!sel) return;
      sel.innerHTML=order.map(function(id){ return '<option value="'+esc(id)+'">'+esc(seen[id])+'</option>' }).join('');
      chLoaded=true;
    });
  }
  function loadQueue(){
    var host=q('#scList'); if(!host) return;
    api('/api/schedule').then(function(j){
      if(j.__status!==200||!j.ok){ host.innerHTML='<p class="mg-note" style="margin:0">الجلسة انتهت. سجّل دخول تاني.</p>'; return; }
      if(!j.count){ host.innerHTML='<p class="mg-note" style="margin:0">الطابور فاضي.</p>'; return; }
      host.innerHTML=j.jobs.map(function(x){
        var canCancel=x.status==='scheduled';
        return '<div class="mg-c"><span class="a">'+esc(x.title||'')+'</span>'+
          '<div class="x">'+statusChip(x.status)+' · '+esc(fmtWhen(x.when))+' · '+esc(x.channelTitle||x.channelId||'')+'</div>'+
          (x.status==='published'&&x.url?'<div class="r">اتنشر: <a href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.url)+'</a></div>':'')+
          (x.status==='failed'&&x.error?'<div class="r">السبب: '+esc(x.error)+'</div>':'')+
          (canCancel?'<button type="button" class="mg-btn ghost mg-cancel" data-id="'+esc(x.id)+'" style="margin-top:8px">إلغاء قبل الميعاد</button>':'')+
          '</div>';
      }).join('');
    });
  }
  function parseWhen(){
    var d=(q('#scDate').value||'').trim(), t=(q('#scTime').value||'').trim();
    var m=d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!m) return {err:'التاريخ لازم يكون يوم/شهر/سنة'};
    var tm=t.match(/^(\d{1,2}):(\d{2})$/);
    if(!tm) return {err:'الوقت لازم يكون ساعة:دقيقة'};
    var day=+m[1], mon=+m[2], yr=+m[3], hh=+tm[1], mi=+tm[2];
    if(mon<1||mon>12||day<1||day>31||hh>23||mi>59) return {err:'تاريخ أو وقت غير صحيح'};
    var dt=new Date(yr,mon-1,day,hh,mi,0,0);
    if(isNaN(dt.getTime())) return {err:'تاريخ أو وقت غير صحيح'};
    if(dt.getTime()<Date.now()) return {err:'الوقت ده فات. اختار وقت جاي.'};
    return {iso:dt.toISOString(), local:dt};
  }
  function fmtMB(b){ return (b/1048576).toFixed(2)+' ميجا' }
  function checkAll(){
    var errs=[], warns=[], rows=[];
    var url=q('#scFile').value||'';
    var f=FILEMAP[url]||null;
    if(!url){ errs.push('مفيش فيديو مختار'); rows.push(['الفيديو','مختارش','bad']); }
    else rows.push(['الفيديو',(f&&f.name?f.name:url.split('/').pop())+(f&&f.size?' · '+fmtMB(f.size):'')+(f&&f.dur?' · '+f.dur:''),'ok']);
    if(f&&f.size&&f.size>24*1024*1024){ errs.push('حجم الملف أكبر من 24 ميجا'); }
    var t=(q('#scTitle').value||'').trim();
    if(!t) errs.push('العنوان فاضي'); else if(t.length>100) errs.push('العنوان أطول من 100 حرف');
    rows.push(['العنوان',t?(t.length+' من 100 حرف'):'فاضي',(t&&t.length<=100)?'ok':'bad']);
    var d=q('#scDesc').value||'';
    if(d.length>5000) errs.push('الوصف أطول من 5000 حرف');
    if(!d.trim()) warns.push('الوصف فاضي — الفيديو هينشر من غير وصف');
    rows.push(['الوصف',d.length+' من 5000 حرف',d.length<=5000?'ok':'bad']);
    var ch=q('#scCh').value||'';
    var chName=ch&&q('#scCh').selectedOptions[0]?q('#scCh').selectedOptions[0].textContent:'مختارش';
    if(!ch) errs.push('مفيش قناة مختارة');
    rows.push(['القناة',chName,ch?'ok':'bad']);
    var w=parseWhen();
    if(w.err) errs.push(w.err);
    rows.push(['الوقت',w.err?w.err:fmtWhen(w.iso),w.err?'bad':'ok']);
    var pr=q('#scPriv').selectedOptions[0]?q('#scPriv').selectedOptions[0].textContent:'—';
    rows.push(['الخصوصية',pr,'ok']);
    return {errs:errs,warns:warns,rows:rows};
  }
  function renderCheck(){
    var host=q('#scCheck'); if(!host) return;
    var r=checkAll();
    var h='<span class="mg-lbl">الفحص قبل النشر</span><div class="mg-cm">';
    h+=r.rows.map(function(x){
      var col=x[2]==='ok'?'#4ade80':(x[2]==='bad'?'#f87171':'#5a6c8a');
      return '<div style="display:flex;gap:10px;justify-content:space-between;font-size:11.5px;line-height:1.9"><span style="color:#5a6c8a">'+esc(x[0])+'</span><span style="color:'+col+'">'+esc(x[1])+'</span></div>';
    }).join('');
    h+='</div>';
    if(r.errs.length) h+='<p class="mg-msg bad">مش هينفع ينشر: '+esc(r.errs.join(' · '))+'</p>';
    else if(r.warns.length) h+='<p class="mg-msg" style="color:#fbbf24">'+esc(r.warns.join(' · '))+'</p>';
    else h+='<p class="mg-msg ok">الفحص تمام — كل الحقول مظبوطة.</p>';
    host.innerHTML=h;
  }
  function audioMime(f){
    var t=String(f&&f.type||'').toLowerCase(), n=String(f&&f.name||'').toLowerCase();
    if(/^audio\//.test(t)) return /aac|x-m4a/.test(t)?'audio/mp4':t;
    if(/\.mp3$/.test(n)) return 'audio/mpeg';
    if(/\.(m4a|aac)$/.test(n)) return 'audio/mp4';
    if(/\.wav$/.test(n)) return 'audio/wav';
    return '';
  }
  function fmtDur(sec){
    var s=Math.round(Number(sec)||0); if(!s) return '';
    var m=Math.floor(s/60), r=s%60; return m+':'+(r<10?'0':'')+r;
  }
  function probeDur(file){
    return new Promise(function(res){
      var u='', a=null;
      function done(v){ try{ if(u) URL.revokeObjectURL(u) }catch(e){} res(v) }
      try{
        u=URL.createObjectURL(file); a=document.createElement('audio'); a.preload='metadata';
        a.onloadedmetadata=function(){ done(a.duration||0) };
        a.onerror=function(){ done(0) };
        a.src=u;
      }catch(e){ done(0) }
    });
  }
  function doUpload(file){
    var msg=q('#scUpMsg'); msg.className='mg-msg';
    if(!file) return;
    var isVid=/^video\//.test(file.type||'');
    var aType=isVid?'':audioMime(file);
    if(!isVid && !aType){ msg.className='mg-msg bad'; msg.textContent='الملف مش فيديو ولا صوت.'; return; }
    if(file.size>24*1024*1024){ msg.className='mg-msg bad'; msg.textContent='الملف '+fmtMB(file.size)+' — أكبر من الحد 24 ميجا.'; return; }
    msg.textContent='بنرفع… 0%';
    fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}).catch(function(){return ''}).then(function(tokUp){
    var xhr=new XMLHttpRequest();
    xhr.open('POST', W+'/api/library/upload?name='+encodeURIComponent(file.name));
    xhr.withCredentials=true;
    if(tokUp) xhr.setRequestHeader('x-mou-tv-session', tokUp);
    xhr.setRequestHeader('content-type', isVid?(file.type||'video/mp4'):aType);
    xhr.upload.onprogress=function(e){ if(e.lengthComputable) msg.textContent='بنرفع… '+Math.round(e.loaded/e.total*100)+'%' };
    xhr.onload=function(){
      var j={}; try{ j=JSON.parse(xhr.responseText) }catch(e){}
      if(xhr.status===200 && j.state==='ok'){
        filesLoaded=false;
        if(!isVid){
          probeDur(file).then(function(sec){
            msg.className='mg-msg ok';
            msg.textContent='اترفع الصوت ('+fmtMB(j.sizeBytes||file.size)+(sec?(' · '+fmtDur(sec)):'')+') وظهر في تبويب المواد الصوتية في المكتبة.';
          });
          loadFiles().then(function(){ renderCheck(); });
        } else {
          msg.className='mg-msg ok'; msg.textContent='اترفع ('+fmtMB(j.sizeBytes||file.size)+') وظهر في القائمة.';
          loadFiles().then(function(){ var sel=q('#scFile'); if(sel && j.item) sel.value=W+j.item.url; renderCheck(); });
        }
      } else {
        msg.className='mg-msg bad'; msg.textContent=(j.reason||('فشل الرفع (كود '+xhr.status+')'));
      }
    };
    xhr.onerror=function(){ msg.className='mg-msg bad'; msg.textContent='الرفع فشل — مش قادر أوصل للسيرفر.' };
    xhr.send(file);
    });
  }
  function submit(){
    var msg=q('#scMsg'); msg.className='mg-msg';
    renderCheck();
    var chk=checkAll();
    if(chk.errs.length){ msg.className='mg-msg bad'; msg.textContent='الفحص مش تمام: '+chk.errs.join(' · '); return; }
    var url=q('#scFile').value, ch=q('#scCh').value, title=(q('#scTitle').value||'').trim();
    if(!url){ msg.className='mg-msg bad'; msg.textContent='اختار فيديو من مكتبة السيرفر.'; return; }
    if(!ch){ msg.className='mg-msg bad'; msg.textContent='اختار القناة.'; return; }
    if(!title){ msg.className='mg-msg bad'; msg.textContent='اكتب العنوان.'; return; }
    var w=parseWhen();
    if(w.err){ msg.className='mg-msg bad'; msg.textContent=w.err; return; }
    q('#scGo').disabled=true; msg.textContent='بنحفظ الجدولة…';
    api('/api/schedule',{method:'POST',body:JSON.stringify({
      libraryUrl:url, channelId:ch, title:title,
      description:q('#scDesc').value, privacyStatus:q('#scPriv').value, when:w.iso
    })}).then(function(r){
      q('#scGo').disabled=false;
      if(r.state==='ok'){
        msg.className='mg-msg ok';
        msg.textContent='اتجدول: '+fmtWhen(r.job.when)+' على '+esc(r.job.channelTitle||'')+'. الـworker بينشر لوحده في الميعاد.';
        loadQueue();
      } else {
        msg.className='mg-msg bad'; msg.textContent='مرفوض: '+esc(r.reason||('كود '+r.__status));
      }
    });
  }
  document.addEventListener('click', function(e){
    if(e.target && e.target.id==='scUpBtn'){ var fi=q('#scUpFile'); if(fi) fi.click(); return; }
    if(e.target && e.target.id==='scGo') submit();
    if(e.target && e.target.id==='scRefresh') loadQueue();
    var c=e.target.closest?e.target.closest('.mg-cancel'):null;
    if(c){
      c.disabled=true;
      api('/api/schedule/cancel',{method:'POST',body:JSON.stringify({id:c.getAttribute('data-id')})}).then(function(r){
        var msg=q('#scMsg'); msg.className='mg-msg';
        msg.textContent=(r.state==='ok')?'اتلغى قبل الميعاد.':('مش قادر ألغي: '+esc(r.reason||('كود '+r.__status)));
        loadQueue();
      });
    }
  });
  document.addEventListener('change', function(e){
    if(e.target && e.target.id==='scUpFile'){ doUpload(e.target.files && e.target.files[0]); return; }
    if(e.target && (e.target.id==='scFile'||e.target.id==='scCh'||e.target.id==='scPriv')) renderCheck();
  });
  document.addEventListener('input', function(e){
    if(e.target && ['scTitle','scDesc','scDate','scTime'].indexOf(e.target.id)>=0) renderCheck();
  });
  function boot(){
    if(!document.getElementById('hv-schedule')) return;
    loadFiles().then(renderCheck); loadChannels().then(renderCheck); loadQueue();
  }
  document.addEventListener('click', function(e){
    var t=e.target.closest?e.target.closest('[data-m="schedule"],[data-view="schedule"]'):null;
    if(t) boot();
  });
  setTimeout(function(){ if(timer) clearInterval(timer); timer=setInterval(function(){
    var v=document.querySelector('.h-view.on');
    if(v && v.id==='hv-schedule') loadQueue();
  }, 60000) }, 3000);
})();

;

(function(){
  'use strict';
  function q(id){return document.getElementById(id)}
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
  function mb(n){return ((n||0)/1048576).toFixed(1)+' ميجا'}
  function fmt(t){var m=Math.floor(t/60),s2=Math.floor(t%60);return m+':'+(s2<10?'0':'')+s2}
  var LIB='library.json', items=null, cur=null, A=0, B=0, rec=null, busy=false;
  var MEDIA='https://tiktok-numbers.surge.sh';
  function full(u){ if(!u) return ''; return /^https?:/i.test(u) ? u : MEDIA + (u.charAt(0)==='/'?'':'/') + u; }

  function lib(cb){
    if(items) return cb(items);
    fetch(LIB+'?_='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      items=(Array.isArray(j)?j:(j.items||[])).filter(function(x){return x&&x.url&&(x.kind==='video'||!x.kind)});
      cb(items);
    }).catch(function(){ cb([]); });
  }

  function renderShorts(){
    var host=q('shList'); if(!host) return;
    host.innerHTML='<p class="pub-note" style="margin:0">بنجهّز المكتبة…</p>';
    lib(function(list){
      if(!list.length){ host.innerHTML='<p class="pub-note" style="margin:0">مفيش فيديوهات في المكتبة.</p>'; return; }
      host.innerHTML=list.map(function(v,i){
        return '<div class="fb-vid" role="button" tabindex="0" data-sh="'+i+'"><div class="th">'+
          (v.thumb?'<img src="'+esc(full(v.thumb))+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+
          '</div><div class="m"><b>'+esc(v.name||v.file)+'</b><small>'+esc(v.duration||'')+(v.sizeBytes?' · '+mb(v.sizeBytes):'')+'</small></div>'+
          '<span class="pl-go" style="pointer-events:none">قص</span></div>';
      }).join('');
      Array.prototype.forEach.call(host.querySelectorAll('[data-sh]'),function(el){
        el.onclick=function(){ pickShorts(list[Number(el.getAttribute('data-sh'))]); };
      });
    });
  }

  function pickShorts(v){
    cur=v; A=0; B=0;
    var ed=q('shEdit'); if(!ed) return;
    ed.hidden=false;
    q('shName').textContent=v.name||v.file;
    q('shMeta').textContent='بيحمّل المقطع…';
    q('shRange').textContent='—';
    q('shStat').textContent='—';
    loadShortsSrc(v);
    try{ ed.scrollIntoView({block:'start'}); }catch(e){}
  }
  var shBlobUrl=null;
  function loadShortsSrc(v){
    var vid=q('shVid'); if(!vid) return;
    if(shBlobUrl){ try{ URL.revokeObjectURL(shBlobUrl) }catch(e){} shBlobUrl=null; }
    vid.removeAttribute('src'); try{ vid.load() }catch(e){}
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/media?u='+encodeURIComponent(full(v.url)),{cache:'no-store',headers:{'x-mou-tv-session':t}});
    }).then(function(r){
      if(!r.ok) throw new Error('HTTP '+r.status);
      return r.blob();
    }).then(function(b){
      if(!b||!b.size) throw new Error('ملف فاضي');
      shBlobUrl=URL.createObjectURL(b);
      vid.src=shBlobUrl;
      q('shMeta').textContent='جاهز — حدّد البداية والنهاية ('+(Math.round(b.size/104857.6)/10)+' م.ب)';
    }).catch(function(e){
      q('shMeta').textContent='مش قادر أحمّل المقطع: '+e.message;
    });
  }

  function range(){
    if(!cur) return;
    var d=Math.max(0,B-A);
    q('shRange').textContent=(B>A?fmt(A)+' → '+fmt(B)+' · '+d.toFixed(1)+' ث':'—');
  }

  async function cut(){
    if(!cur||busy) return;
    var vid=q('shVid'), st=q('shStat');
    if(!(B>A)){ st.textContent='حدّد البداية والنهاية الأول.'; return; }
    if(B-A>60.5){ st.textContent='أقصى طول للشورت ٦٠ ثانية — قصّر المقطع.'; return; }
    if(!vid.captureStream){ st.textContent='المتصفح ده مش بيدعم القص من الفيديو.'; return; }
    if(!window.MediaRecorder){ st.textContent='المتصفح ده مش بيدعم التسجيل.'; return; }
    busy=true;
    st.textContent='بنجهّز الفيديو…';
    vid.muted=false;
    try{ await vid.play(); }catch(e){}
    if(vid.readyState<1){
      await new Promise(function(res){
        var done=false;
        var t=setTimeout(function(){ if(!done){ done=true; res(); } },10000);
        vid.addEventListener('loadedmetadata',function h(){ if(done) return; done=true; clearTimeout(t); vid.removeEventListener('loadedmetadata',h); res(); });
      });
    }
    try{ vid.pause(); }catch(e){}
    if(vid.readyState<1){ busy=false; st.textContent='الفيديو مش عايز يحمّل — شغّله بنفسك مرة وبعدين اقصص.'; return; }
    var stream;
    try{ stream=vid.captureStream(); }catch(e){ busy=false; st.textContent=((e&&e.name==='SecurityError')?'الفيديو محفوظ على سيرفر تاني مش بيسمح للمتصفح يقراه، فالقص من المتصفح مش ممكن عليه دلوقتي.':'مش قادر أقرأ الفيديو للقص.'); return; }
    var mime='video/webm';
    if(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) mime='video/webm;codecs=vp9,opus';
    var chunks=[];
    st.textContent='بنقص… 0%';
    var done=new Promise(function(res){
      rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3000000});
      rec.ondataavailable=function(e){ if(e.data&&e.data.size) chunks.push(e.data); };
      rec.onstop=function(){ res(new Blob(chunks,{type:'video/webm'})); };
    });
    vid.muted=false;
    if(Math.abs(vid.currentTime-A)>0.08){
      await new Promise(function(res){ vid.onseeked=function(){vid.onseeked=null;res();}; vid.currentTime=A; });
    }
    rec.start(250);
    try{ await vid.play(); }catch(e){}
    var moved=false, t0=Date.now();
    await new Promise(function(res){
      (function tick(){
        var t=vid.currentTime;
        if(t>A+0.05) moved=true;
        st.textContent='بنقص… '+Math.min(100,Math.round(((t-A)/Math.max(0.1,B-A))*100))+'%';
        if(t>=B-0.03||vid.ended){ try{vid.pause();}catch(e){} try{rec.stop();}catch(e){} res(); return; }
        if(!moved && Date.now()-t0>6000){ try{vid.pause();}catch(e){} try{rec.stop();}catch(e){} res(); return; }
        requestAnimationFrame(tick);
      })();
    });
    var blob=await done;
    busy=false;
    if(!moved){ st.textContent='الفيديو مش اشتغل لوحده — دوس تشغيل في الفيديو وبعدين اقصص تاني.'; return; }
    if(!blob.size){ st.textContent='مطلعش ملف — جرّب تاني.'; return; }
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=String(cur.file||'clip').replace(/\.[a-z0-9]+$/i,'')+'-'+Math.round(A)+'s-'+Math.round(B)+'s.webm';
    document.body.appendChild(a); a.click(); a.remove();
    st.textContent='نزل المقطع ('+mb(blob.size)+') — webm جاهز للرفع.';
  }

  function renderBackup(){
    var host=q('bkList'), sum=q('bkSum'); if(!host) return;
    host.innerHTML='<p class="pub-note" style="margin:0">بنجهّز القايمة…</p>';
    lib(function(list){
      if(!list.length){ host.innerHTML='<p class="pub-note" style="margin:0">مفيش فيديوهات في المكتبة.</p>'; if(sum) sum.textContent='—'; return; }
      var total=list.reduce(function(a,v){return a+(v.sizeBytes||0)},0);
      if(sum) sum.textContent=list.length+' فيديو · '+mb(total)+' — نزّلهم وخليهم في مكان آمن.';
      host.innerHTML=list.map(function(v){
        return '<div class="fb-vid" style="cursor:default"><div class="th">'+
          (v.thumb?'<img src="'+esc(full(v.thumb))+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">':'')+
          '</div><div class="m"><b>'+esc(v.name||v.file)+'</b><small>'+esc(v.duration||'')+(v.sizeBytes?' · '+mb(v.sizeBytes):'')+'</small></div>'+
          '<a class="pl-go" href="'+esc(full(v.url))+'" download rel="noopener">تنزيل</a></div>';
      }).join('');
    });
  }

  var BACKUP_W='https://mou-tv-publisher.mhdslh95.workers.dev';
  function renderSrvBackup(){
    var host=q('bkSrv'); if(!host) return;
    host.innerHTML='<p class="pub-note" style="margin:0">بنقرأ النسخ…</p>';
    window.MOU_TOKEN(false).then(function(t){
      if(!t) throw new Error('no session');
      return fetch(BACKUP_W+'/api/backup/list',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.ok?r.json():null; });
    }).then(function(j){
      var dates=(j&&j.dates)||[];
      if(!dates.length){ host.innerHTML='<p class="pub-note" style="margin:0">مفيش نسخ على السيرفر لسه — دوس «اعمل نسخة دلوقتي».</p>'; return; }
      host.innerHTML=dates.slice(0,7).map(function(d){
        return '<div class="fb-vid" style="cursor:default"><div class="th"></div><div class="m"><b>'+esc(d)+'</b><small>نسخة بيانات</small></div>'+
          '<button class="pl-go" type="button" data-bkdl="'+esc(d)+'">تنزيل</button></div>';
      }).join('');
      Array.prototype.forEach.call(host.querySelectorAll('[data-bkdl]'),function(b){
        b.onclick=function(){ downloadBackup(b.getAttribute('data-bkdl')); };
      });
    }).catch(function(){ host.innerHTML='<p class="pub-note" style="margin:0">مش قادر أقرأ نسخ السيرفر.</p>'; });
  }

  function downloadBackup(date){
    var st=q('bkRunStat');
    window.MOU_TOKEN(false).then(function(t){
      if(!t) throw new Error('no session');
      return fetch(BACKUP_W+'/api/backup/list?date='+encodeURIComponent(date),{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.ok?r.json():null; });
    }).then(function(j){
      if(!j||!j.backup){ if(st) st.textContent='مش قادر أنزّل النسخة دي.'; return; }
      var blob=new Blob([JSON.stringify(j.backup,null,2)],{type:'application/json'});
      var a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='mou-backup-'+date+'.json';
      document.body.appendChild(a); a.click(); a.remove();
      if(st) st.textContent='نزلت نسخة '+date+'.';
    }).catch(function(){ if(st) st.textContent='مش قادر أنزّل النسخة دي.'; });
  }

  function runBackup(){
    var st=q('bkRunStat'), btn=q('bkRun');
    if(btn) btn.disabled=true;
    if(st) st.textContent='بنعمل نسخة…';
    window.MOU_TOKEN(true).then(function(t){
      if(!t) throw new Error('no session');
      return fetch(BACKUP_W+'/api/backup/run',{method:'POST',cache:'no-store',headers:{'x-mou-tv-session':t,'content-type':'application/json'},body:'{}'}).then(function(r){ return r.json(); });
    }).then(function(j){
      if(btn) btn.disabled=false;
      if(j&&j.ok){ if(st) st.textContent='اتعملت نسخة '+(j.day||'')+(j.kept?(' — عندك '+j.kept+' نسخة محفوظة'):'')+'.'; renderSrvBackup(); }
      else if(st) st.textContent='النسخة ما اتعملتش: '+String((j&&j.reason)||'حاول تاني');
    }).catch(function(){ if(btn) btn.disabled=false; if(st) st.textContent='مش قادر أعمل نسخة دلوقتي.'; });
  }

  function downloadAll(){
    lib(function(list){
      var i=0;
      (function next(){
        if(i>=list.length) return;
        var v=list[i++];
        var a=document.createElement('a');
        a.href=full(v.url); a.download=''; a.rel='noopener';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(next,900);
      })();
    });
  }

  /* ---------- تقويم الشهر ---------- */
  var CALW='https://mou-tv-publisher.mhdslh95.workers.dev';
  var CAL={y:new Date().getFullYear(), m:new Date().getMonth(), day:null, jobs:null, mine:null};
  function fmtHM(d){ try{ return d.toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'}) }catch(e){ return '' } }
  function calFetch(){
    return window.MOU_TOKEN(false).then(function(t){
      if(!t) return null;
      var a=fetch(CALW+'/api/schedule',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
      var b=fetch(CALW+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
      return Promise.all([a,b]).then(function(r){
        return {jobs:(r[0]&&r[0].jobs)||[], mine:(r[1]&&(r[1].items||r[1].videos))||[]};
      });
    });
  }
  function calEvents(){
    var ev=[];
    (CAL.jobs||[]).forEach(function(j){
      var d=new Date(j.when); if(isNaN(d.getTime())) return;
      ev.push({d:d,kind:(j.status==='published'?'pub':(j.status==='failed'?'fail':'sch')),title:j.title||'',time:fmtHM(d),id:j.id,status:j.status});
    });
    (CAL.mine||[]).forEach(function(v){
      var d=new Date(v.publishedAt||v.postedISO||v.at); if(isNaN(d.getTime())) return;
      ev.push({d:d,kind:'pub',title:v.title||v.name||'',time:fmtHM(d)});
    });
    return ev;
  }
  function renderCal(){
    var grid=q('calGrid'); if(!grid) return;
    var ev=calEvents(), first=new Date(CAL.y,CAL.m,1), startDow=first.getDay(), days=new Date(CAL.y,CAL.m+1,0).getDate(), today=new Date(), html='';
    ['أحد','اتنين','تلات','أربع','خميس','جمعة','سبت'].forEach(function(n){ html+='<div class="cal-dow">'+n+'</div>'; });
    for(var i=0;i<startDow;i++) html+='<div class="cal-day out"></div>';
    for(var d=1; d<=days; d++){
      var dayEv=ev.filter(function(e){ return e.d.getFullYear()===CAL.y&&e.d.getMonth()===CAL.m&&e.d.getDate()===d; });
      var isToday=(today.getFullYear()===CAL.y&&today.getMonth()===CAL.m&&today.getDate()===d);
      var dots=dayEv.slice(0,4).map(function(e){ return '<i class="cal-dot '+e.kind+'"></i>'; }).join('');
      html+='<div class="cal-day'+(isToday?' today':'')+'" data-cald="'+d+'"><b>'+d+'</b><div class="cal-dots">'+dots+'</div></div>';
    }
    grid.innerHTML=html;
    var tt=q('calTitle');
    if(tt){ var md=new Date(CAL.y,CAL.m,1); try{ tt.textContent='تقويم '+md.toLocaleDateString('ar-EG',{month:'long',year:'numeric'}); }catch(e){ tt.textContent='تقويم النشر'; } }
    Array.prototype.forEach.call(grid.querySelectorAll('[data-cald]'),function(el){
      el.onclick=function(){ calPickDay(Number(el.getAttribute('data-cald'))); };
    });
    if(CAL.day) calPickDay(CAL.day);
  }
  function calPickDay(d){
    CAL.day=d;
    var ev=calEvents().filter(function(e){ return e.d.getFullYear()===CAL.y&&e.d.getMonth()===CAL.m&&e.d.getDate()===d; });
    var t=q('calDayTitle'), dt=new Date(CAL.y,CAL.m,d);
    if(t){ try{ t.textContent=dt.toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'}); }catch(e){ t.textContent='يوم '+d; } }
    var host=q('calDayList'); if(!host) return;
    if(!ev.length){ host.innerHTML='<p class="pub-note" style="margin:0">مفيش حاجة في اليوم ده.</p>'; }
    else {
      ev.sort(function(a,b){ return a.d-b.d; });
      host.innerHTML=ev.map(function(e){
        return '<div class="fb-vid" style="cursor:default"><div class="th"></div><div class="m"><b>'+esc(e.title)+'</b><small>'+esc(e.time)+' · '+(e.kind==='pub'?'اتنشر':(e.kind==='fail'?'فشل':'مجدول'))+'</small></div>'+
          (e.kind==='sch'?'<button class="pl-go" type="button" data-calpost="'+esc(e.id)+'">تأجيل</button>':'')+'</div>';
      }).join('');
      Array.prototype.forEach.call(host.querySelectorAll('[data-calpost]'),function(b){
        b.onclick=function(){ calMove(b.getAttribute('data-calpost')); };
      });
    }
    Array.prototype.forEach.call(q('calGrid').querySelectorAll('[data-cald]'),function(el){
      el.classList.toggle('on',Number(el.getAttribute('data-cald'))===d);
    });
  }
  function calMove(id){
    var v=window.prompt('الميعاد الجديد (سنة-شهر-يوم ساعة:دقيقة)\nمثال: 2026-12-09 18:30');
    if(!v) return;
    var m=v.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/);
    if(!m){ window.alert('الصيغة مش مظبوطة. مثال: 2026-12-09 18:30'); return; }
    var d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]));
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/schedule/update',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify({id:id,at:d.toISOString()})})
        .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j}; }); });
    }).then(function(r){
      if(r.s===200&&r.j&&(r.j.ok||r.j.state==='ok')){ calRefresh(); }
      else if(r.s===404){ window.alert('التأجيل محتاج راوت /api/schedule/update في الوركر — لسه مش موجود.'); }
      else { window.alert('مش قادر أأجل: '+((r.j&&(r.j.reason||r.j.error))||('HTTP '+r.s))); }
    }).catch(function(){ window.alert('مش قادر أوصل للسيرفر.'); });
  }
  function calRefresh(){
    calFetch().then(function(r){ if(r){ CAL.jobs=r.jobs; CAL.mine=r.mine; } renderCal(); });
  }
  document.addEventListener('hub:cal', function(){ renderCal(); calRefresh(); });
  document.addEventListener('click', function(e){
    if(!e.target||!e.target.closest) return;
    if(e.target.closest('#calPrev')){ CAL.m--; if(CAL.m<0){CAL.m=11;CAL.y--;} CAL.day=null; renderCal(); return; }
    if(e.target.closest('#calNext')){ CAL.m++; if(CAL.m>11){CAL.m=0;CAL.y++;} CAL.day=null; renderCal(); return; }
  });

  /* أقرب فيديو مجدول على كارت النهاردة */
  function applyTodayVals(){
    var obs=window.__tilesObs;
    if(obs) obs.disconnect();
    ['dlHomeTop','dlTop'].forEach(function(id){
      var host=document.getElementById(id); if(!host) return;
      var ks=host.querySelectorAll('.dl-k'); if(ks.length<6) return;
      var td=window.__today||{};
      var v3=ks[3].querySelector('b'), v4=ks[4].querySelector('b'), v5=ks[5].querySelector('b');
      var a=fmtN(td.subs24h), b=fmtN(td.pendingComments), c=String(window.__nextSch||'—');
      if(v3&&v3.textContent!==a) v3.textContent=a;
      if(v4&&v4.textContent!==b) v4.textContent=b;
      if(v5&&v5.textContent!==c) v5.textContent=c;
    });
    if(obs){ ['dlHomeTop','dlTop'].forEach(function(id){ var h=document.getElementById(id); if(h) obs.observe(h,{childList:true,subtree:true}); }); }
  }
  function watchTiles(){
    if(window.__tilesObs) return;
    try{
      window.__tilesObs=new MutationObserver(function(){ applyTodayVals(); });
      ['dlHomeTop','dlTop'].forEach(function(id){
        var h=document.getElementById(id); if(h) window.__tilesObs.observe(h,{childList:true,subtree:true});
      });
    }catch(e){}
  }
  function fmtN(n){
    if(n===null||n===undefined||n==='') return '—';
    var x=Number(n); if(!isFinite(x)) return '—';
    return x.toLocaleString('en-US').replace(/[0-9]/g,function(d){ return '٠١٢٣٤٥٦٧٨٩'[d] }).replace(/,/g,'٬');
  }
  function repaintTops(){
    applyTodayVals(); watchTiles();
  }
  function burst(){
    repaintTops(); setTimeout(repaintTops,800); setTimeout(repaintTops,2500);
  }
  function homeNextScheduled(){
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/schedule',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.ok?r.json():null; });
    }).then(function(j){
      var jobs=((j&&j.jobs)||[]).filter(function(x){ return x.status==='scheduled'; }).sort(function(a,b){ return new Date(a.when)-new Date(b.when); });
      var next=jobs[0];
      window.__nextSch=next?fmtHM(new Date(next.when)):'—';
      burst();
    }).catch(function(){});
  }
  function loadToday(){
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/today',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.ok?r.json():null; });
    }).then(function(j){
      if(j&&j.ok){ window.__today={subs24h:(j.subs24h==null?null:j.subs24h),pendingComments:(j.pendingComments==null?null:j.pendingComments)}; }
      burst();
    }).catch(function(){});
  }
  setTimeout(function(){ homeNextScheduled(); loadToday(); }, 1800);

  /* ---------- سبتايتل ---------- */
  var CAP={id:null,lang:'ar',name:'',source:'',videoId:null,cues:[]};
  function capT(x){
    var m=Math.floor(x/60), sec=Math.floor(x%60), ms=Math.round((x-Math.floor(x))*1000);
    if(ms===1000){ ms=0; sec++; }
    return (m<10?'0':'')+m+':'+(sec<10?'0':'')+sec+'.'+('00'+ms).slice(-3);
  }
  function capSrtText(){
    return CAP.cues.map(function(c,i){ return (i+1)+'\n'+capT(c.start)+' --> '+capT(c.end)+'\n'+(c.text||'')+'\n' }).join('\n');
  }
  function capVttText(){
    return 'WEBVTT\n\n'+CAP.cues.map(function(c){ return capT(c.start)+' --> '+capT(c.end)+'\n'+(c.text||'')+'\n' }).join('\n');
  }
  function capMsg(txt,kind){
    var m=document.getElementById('capMsg'); if(!m) return;
    m.className='mg-msg'+(kind==='ok'?' ok':(kind==='bad'?' bad':''));
    m.textContent=txt||'';
  }
  function capDraw(){
    var host=document.getElementById('capRows'); if(!host) return;
    var cnt=document.getElementById('capCount'); if(cnt) cnt.textContent=CAP.cues.length?fmtN(CAP.cues.length):'—';
    if(!CAP.cues.length){ host.innerHTML='<p class="mg-note" style="margin:0">مفيش سبتايتل محمّل. اختار فيديو من القايمة فوق أو ولّد واحد.</p>'; return; }
    host.innerHTML=CAP.cues.map(function(c,i){
      return '<div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:6px">'+
        '<span style="flex:0 0 auto;font-size:11px;opacity:.7;padding-top:9px;direction:ltr">'+capT(c.start)+'</span>'+
        '<input data-cue="'+i+'" value="'+alEsc(c.text)+'" style="flex:1 1 auto;min-width:0;height:38px;border-radius:10px;background:#0f172a;color:#e2e8f0;border:1px solid rgba(148,163,184,.25);font-family:inherit;font-size:12.5px;padding:0 10px">'+
      '</div>';
    }).join('');
    Array.prototype.forEach.call(host.querySelectorAll('[data-cue]'),function(inp){
      inp.addEventListener('input',function(){ var i=Number(inp.getAttribute('data-cue')); if(CAP.cues[i]) CAP.cues[i].text=inp.value });
    });
  }
  function capPlayer(){
    var host=document.getElementById('capPlayer'); if(!host) return;
    if(CAP.videoId){ host.innerHTML='<div style="position:relative;padding-top:56.25%;border-radius:12px;overflow:hidden;background:#040b1c"><iframe src="https://www.youtube.com/embed/'+encodeURIComponent(CAP.videoId)+'" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="accelerometer;autoplay;encrypted-media;picture-in-picture" allowfullscreen></iframe></div>'; }
    else if(CAP.source){ host.innerHTML='<video controls preload="metadata" src="'+alEsc(CAP.source)+'" style="width:100%;border-radius:12px;background:#040b1c;display:block"></video>'; }
    else { host.innerHTML=''; }
  }
  function capApply(j){
    CAP.id=j.id||CAP.id; CAP.name=j.name||CAP.name; CAP.source=j.source||CAP.source;
    Array.prototype.forEach.call(document.querySelectorAll('#capLangs [data-lang]'),function(b){ b.classList.toggle('on',b.getAttribute('data-lang')===CAP.lang) });
    CAP.cues=(j.cues||[]).map(function(c){ return {start:Number(c.start)||0,end:Number(c.end)||0,text:c.text||''} });
    capPlayer(); capDraw();
  }
  function capIndex(){
    var sel=document.getElementById('capPick'); if(!sel) return;
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/captions/stored',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.json() });
    }).then(function(j){
      var items=(j&&j.items)||[];
      if(!items.length){ sel.innerHTML='<option value="">مفيش سبتايتل متخزن لسه</option>'; return; }
      sel.innerHTML='<option value="">اختار فيديو متخزن…</option>'+items.map(function(it){
        return '<option value="'+alEsc(it.id)+'" data-langs="'+alEsc((it.langs||[]).join(','))+'">'+alEsc(it.name||it.id)+' · '+(it.langs||[]).join('/')+'</option>';
      }).join('');
    }).catch(function(){ sel.innerHTML='<option value="">مش قادر أقرأ الفهرس</option>' });
  }
  function capLoad(id,lang){
    if(!id) return;
    CAP.lang=lang||CAP.lang;
    capMsg('بنقرأ السبتايتل…');
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/captions/stored?id='+encodeURIComponent(id)+'&lang='+encodeURIComponent(lang||CAP.lang),{cache:'no-store',headers:{'x-mou-tv-session':t}})
        .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j} }) });
    }).then(function(r){
      if(r.j&&r.j.ok){ capApply(r.j); capMsg('اتقرأ '+fmtN(CAP.cues.length)+' سطر'+(r.j.model?(' · موديل '+r.j.model):''),'ok'); }
      else capMsg('مفيش سبتايتل '+(lang==='en'?'إنجليزي':'عربي')+' متخزن للفيديو ده — '+(r.j&&(r.j.reason||r.j.error)||('HTTP '+r.s)),'bad');
    }).catch(function(){ capMsg('مش قادر أقرأ السبتايتل دلوقتي.','bad') });
  }
  function capPost(path,body,label){
    capMsg('بنشتغل… ده ممكن ياخد شوية.');
    var b1=document.getElementById('capGen'), b2=document.getElementById('capTr');
    if(b1) b1.disabled=true; if(b2) b2.disabled=true;
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+path,{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify(body)})
        .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j} }) });
    }).then(function(r){
      var j=r.j||{};
      if(j.ok||j.state==='ok'){
        if(j.cues&&j.cues.length) capApply(j);
        else if(j.id) capLoad(j.id,j.lang||CAP.lang);
        capMsg(label+' خلص'+(j.ms?(' في '+Math.round(j.ms/1000)+' ثانية'):'')+'. راجع السطور قبل أي نشر.','ok');
      } else {
        capMsg('مش قادر: '+(j.reason||j.error||('HTTP '+r.s)),'bad');
      }
    }).catch(function(){ capMsg('مش قادر أوصل للسيرفر.','bad') })
      .then(function(){ if(b1) b1.disabled=false; if(b2) b2.disabled=false });
  }
  function capSave(){
    if(!CAP.cues.length){ capMsg('مفيش سطور تحفظها.','bad'); return; }
    var id=CAP.id||CAP.videoId;
    if(!id){ capMsg('مفيش فيديو محدد.','bad'); return; }
    var box=document.getElementById('capReTr');
    var reTr=!!(box&&box.checked);
    var btn=document.getElementById('capSave'); if(btn){ btn.disabled=true; btn.textContent='بنحفظ…'; }
    capMsg('بنحفظ التعديلات…');
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/captions/stored',{method:'PUT',cache:'no-store',headers:{'content-type':'application/json','x-mou-tv-session':t},
        body:JSON.stringify({id:id,lang:CAP.lang,cues:CAP.cues.map(function(c){ return {start:c.start,end:c.end,text:c.text} }),retranslate:reTr})})
        .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j} }) });
    }).then(function(r){
      var j=r.j||{};
      if(j.ok||j.state==='ok'||j.edited){
        CAP.id=id;
        var tr=(j.translated&&(j.translated.cues||[]).length)?j.translated.cues.length:0;
        capMsg('التعديل اتحفظ على السيرفر ('+fmtN(CAP.cues.length)+' سطر)'+(reTr?(tr?(' — والترجمة الإنجليزي اتولّدت من المعدّل ('+fmtN(tr)+' سطر)'):' — وطلب تحديث الترجمة اتبعت'):'.'),'ok');
      } else {
        capMsg('مش قادر أحفظ: '+(j.reason||j.error||('HTTP '+r.s)),'bad');
      }
    }).catch(function(){ capMsg('مش قادر أوصل للسيرفر للحفظ.','bad') })
      .then(function(){ if(btn){ btn.disabled=false; btn.textContent='حفظ التعديلات على السيرفر' } });
  }
  function capDl(kind){
    if(!CAP.cues.length){ capMsg('مفيش سطور تنزّل.','bad'); return; }
    var txt=kind==='vtt'?capVttText():capSrtText();
    var blob=new Blob([txt],{type:kind==='vtt'?'text/vtt':'application/x-subrip'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='subtitle-'+(CAP.id||'video')+'-'+CAP.lang+'.'+kind;
    document.body.appendChild(a); a.click(); a.remove();
    capMsg('نزّل ملف '+kind.toUpperCase()+' بـ'+fmtN(CAP.cues.length)+' سطر — التعديلات اللي عملتها داخلة في الملف.','ok');
  }
  (function(){
    var sel=document.getElementById('capPick');
    if(sel) sel.addEventListener('change',function(){
      var o=sel.options[sel.selectedIndex];
      CAP.videoId=null;
      var langs=(o&&o.getAttribute('data-langs')||'ar').split(',');
      var lang=langs.indexOf(CAP.lang)>=0?CAP.lang:langs[0];
      Array.prototype.forEach.call(document.querySelectorAll('#capLangs [data-lang]'),function(b){ b.classList.toggle('on',b.getAttribute('data-lang')===lang) });
      CAP.lang=lang;
      capLoad(sel.value,lang);
    });
    var langs=document.getElementById('capLangs');
    if(langs) langs.addEventListener('click',function(e){
      var b=e.target.closest?e.target.closest('[data-lang]'):null; if(!b) return;
      var want=b.getAttribute('data-lang');
      CAP.lang=want;
      Array.prototype.forEach.call(langs.querySelectorAll('[data-lang]'),function(x){ x.classList.toggle('on',x.getAttribute('data-lang')===want) });
      if(CAP.id) capLoad(CAP.id,want);
    });
    var g=document.getElementById('capGen');
    if(g) g.addEventListener('click',function(){
      var target=CAP.videoId||CAP.id;
      if(!target){ capMsg('اختار فيديو من القايمة الأول (أو افتح الفيديو من إدارة المحتوى).','bad'); return; }
      capPost('/api/captions/generate',{videoId:target},'التوليد');
    });
    var tr=document.getElementById('capTr');
    if(tr) tr.addEventListener('click',function(){
      var target=CAP.videoId||CAP.id;
      if(!target){ capMsg('اختار فيديو الأول.','bad'); return; }
      capPost('/api/captions/translate',CAP.videoId?{videoId:target,to:'en'}:{id:target,to:'en'},'الترجمة');
    });
    var sv=document.getElementById('capSave'); if(sv) sv.addEventListener('click',capSave);
    var srt=document.getElementById('capSrt'); if(srt) srt.addEventListener('click',function(){ capDl('srt') });
    var vtt=document.getElementById('capVtt'); if(vtt) vtt.addEventListener('click',function(){ capDl('vtt') });
    document.addEventListener('click',function(e){
      var t=e.target&&e.target.closest?e.target.closest('[data-view="captions"]'):null;
      if(!t) return;
      setTimeout(function(){ capIndex(); if(!CAP.cues.length&&!CAP.id) capDraw(); },80);
    },true);
    document.addEventListener('hub:captions', function(){ capIndex() });
    document.addEventListener('click', function(e){
      var btn=e.target&&e.target.closest?e.target.closest('#mgCapOpen'):null;
      if(!btn) return;
      var v=window.__mgVideo||{};
      CAP.videoId=v.videoId||null; CAP.id=null; CAP.name=v.title||''; CAP.source=''; CAP.cues=[]; CAP.lang='ar';
      var nav=document.querySelector('[data-view="captions"]'); if(nav) nav.click();
      setTimeout(function(){ capPlayer(); capDraw(); capIndex(); if(CAP.videoId) capLoad(CAP.videoId,CAP.lang); capMsg(CAP.videoId?('الفيديو: '+CAP.name):'اختار فيديو من القايمة.'); },150);
    });
  })();

  /* ---------- قنوات شبهه ---------- */
  var SIM_KEY='mouhub.similar.v1', simBusy=false;
  function simSaved(){
    try{ var raw=localStorage.getItem(SIM_KEY); if(!raw) return null; var o=JSON.parse(raw); return (o&&o.data)?o:null }catch(e){ return null }
  }
  function simStore(j){ try{ localStorage.setItem(SIM_KEY, JSON.stringify({at:Date.now(), data:j})) }catch(e){} }
  function simWhen(ms){
    var m=Math.round((Date.now()-ms)/60000);
    if(m<1) return 'دلوقتي';
    if(m<60) return 'من '+fmtN(m)+' دقيقة';
    var h=Math.round(m/60);
    if(h<24) return 'من '+fmtN(h)+' ساعة';
    return 'من '+fmtN(Math.round(h/24))+' يوم';
  }
  function simCard(c){
    var lv=c.lastVideo||{};
    var when=lv.publishedAt?new Date(lv.publishedAt):null;
    var whenTxt=when&&!isNaN(when.getTime())?(' · '+when.toLocaleDateString('ar-EG',{day:'numeric',month:'long',timeZone:'Africa/Cairo'})):'';
    return '<div class="fb-vid" style="cursor:default;align-items:flex-start">'+
      '<div class="m" style="flex:1 1 auto;min-width:0">'+
        '<b style="display:block;white-space:normal;line-height:1.45">'+alEsc(c.title||c.handle||'قناة')+'</b>'+
        '<small style="display:block">'+(c.handle?('@'+alEsc(String(c.handle).replace(/^@/,''))+' · '):'')+fmtN(c.subs)+' مشترك · '+fmtN(c.videos)+' فيديو</small>'+
        (lv.title?('<small style="display:block;white-space:normal;line-height:1.45">آخر فيديو: '+alEsc(lv.title)+whenTxt+'</small>'):'')+
        (c.matchedOn?('<small style="display:block;opacity:.75">لاقيته على: '+alEsc(c.matchedOn)+'</small>'):'')+
      '</div>'+
      (c.url?('<a class="pl-go" href="'+alEsc(c.url)+'" target="_blank" rel="noopener" style="flex:0 0 auto">افتح</a>'):'')+
    '</div>';
  }
  function simDraw(j, note, pill){
    var host=document.getElementById('simList'); if(!host) return;
    if(j&&j.channels&&j.channels.length) window.__simLast=j;
    var rows=((j&&j.channels)||[]).slice();
    var sel=document.getElementById('simSort');
    var dir=(sel&&sel.value)||'desc';
    rows.sort(function(a,b){ return dir==='asc' ? (Number(a.subs)||0)-(Number(b.subs)||0) : (Number(b.subs)||0)-(Number(a.subs)||0) });
    var cnt=document.getElementById('simCount'); if(cnt) cnt.textContent=pill!=null?pill:fmtN(rows.length);
    var nt=document.getElementById('simNote'); if(nt) nt.innerHTML=note||'';
    host.innerHTML=rows.length?rows.map(simCard).join(''):'';
  }
  function simFilterLine(j){
    var el=document.getElementById('simFilter'); if(!el) return;
    var f=j&&j.filter;
    if(!f){ el.style.display='none'; el.textContent=''; return; }
    var mn=(f.minSubs!=null?f.minSubs:null), mx=(f.maxSubs!=null?f.maxSubs:null);
    var parts=[];
    if(mn!=null) parts.push('الأصغر من '+fmtN(mn));
    if(mx!=null) parts.push('الأكبر من '+fmtN(mx));
    var txt='مستبعد القنوات '+(parts.length?parts.join(' و'):'برا نطاق الحجم');
    if(f.before!=null&&f.after!=null) txt+=' — من '+fmtN(f.before)+' لـ '+fmtN(f.after)+' قناة';
    if(f.applied===false) txt='فلتر الحجم متوقف دلوقتي';
    el.textContent=txt;
    el.style.display='block';
  }
  function simFetch(force){
    if(simBusy) return; simBusy=true;
    var btn=document.getElementById('simRefresh'); if(btn) btn.disabled=true;
    var nt=document.getElementById('simNote'); if(nt) nt.textContent='بنقرأ…';
    var fl=document.getElementById('simFilter'); if(fl){ fl.style.display='none'; fl.textContent='' }
    var qEl=document.getElementById('simQ');
    var q=((qEl&&qEl.value)||window.__simQ||'').trim();
    window.__simQ=q;
    try{ if(q) localStorage.setItem('mouhub.similar.q',q); else localStorage.removeItem('mouhub.similar.q') }catch(e){}
    var qs='';
    if(q) qs+=(qs?'&':'?')+'q='+encodeURIComponent(q);
    if(force) qs+=(qs?'&':'?')+'refresh=1';
    window.MOU_TOKEN(true).then(function(t){
      return fetch(CALW+'/api/similar'+qs,{cache:'no-store',headers:{'x-mou-tv-session':t}})
        .then(function(r){ return r.json().then(function(j){ return {s:r.status,j:j} }) });
    }).then(function(r){
      var j=r.j||{};
      if(j.ok===true && j.channels){
        simStore(j);
        var kw=(j.keywords||[]).slice(0,6).join(' · ');
        simFilterLine(j);
        simDraw(j,'قنوات لاقيتها من: '+alEsc(kw||'—')+(q?(' · كلماتك: '+alEsc(q)):'')+(j.cached?(' · نتيجة محفوظة '+simWhen(Date.now()-(Number(j.cacheAgeMinutes)||0)*60000)):''), null);
      } else {
        var why=j.reason||('HTTP '+r.s);
        var saved=simSaved();
        if(saved && saved.data && saved.data.channels && saved.data.channels.length){
          simDraw(saved.data, '<span style="color:#fca5a5">'+alEsc(why)+'</span><br>باعرض آخر نتيجة محفوظة '+alEsc(simWhen(saved.at))+' — '+fmtN(saved.data.channels.length)+' قناة.', null);
        } else {
          simDraw({channels:[]}, '<span style="color:#fca5a5">'+alEsc(why)+'</span><br>مفيش نتيجة محفوظة لسه — جرّب تحديث بعد ما الكوته يتجدد.', '—');
        }
      }
    }).catch(function(){
      var saved=simSaved();
      if(saved&&saved.data&&saved.data.channels) simDraw(saved.data,'مش قادر أوصل للسيرفر — باعرض آخر نتيجة محفوظة '+alEsc(simWhen(saved.at))+'.', null);
      else simDraw({channels:[]},'مش قادر أوصل للسيرفر دلوقتي.','—');
    }).then(function(){ simBusy=false; var b=document.getElementById('simRefresh'); if(b) b.disabled=false; });
  }
  (function(){
    var b=document.getElementById('simRefresh'); if(b) b.addEventListener('click',function(){ simFetch(true) });
    var qEl=document.getElementById('simQ');
    try{ var savedQ=localStorage.getItem('mouhub.similar.q'); if(qEl&&savedQ){ qEl.value=savedQ; window.__simQ=savedQ } }catch(e){}
    var qGo=document.getElementById('simQGo');
    if(qGo) qGo.addEventListener('click',function(){ window.__simLoaded=true; simFetch(false) });
    if(qEl) qEl.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); window.__simLoaded=true; simFetch(false) } });
    var sel=document.getElementById('simSort'); if(sel) sel.addEventListener('change',function(){
      var saved=simSaved();
      var src=(window.__simLast&&window.__simLast.channels&&window.__simLast.channels.length)?window.__simLast:((saved&&saved.data)||{channels:[]});
      simDraw(src, (document.getElementById('simNote')||{}).innerHTML, null);
    });
    document.addEventListener('hub:similar', function(){ if(!window.__simLoaded){ window.__simLoaded=true; simFetch(false) } });
    document.addEventListener('click', function(e){
      var t=e.target&&e.target.closest?e.target.closest('[data-view="similar"]'):null;
      if(!t) return;
      setTimeout(function(){ if(!window.__simLoaded){ window.__simLoaded=true; simFetch(false) } },60);
    });
  })();

  /* ---------- تنبيهات ذكية ---------- */
  function alEsc(x){ return String(x==null?'':x).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c] }) }
  function alGet(p,t){ return fetch(CALW+p,{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){ return r.ok?r.json():null }).catch(function(){ return null }) }
  function alRow(kind,text,view){
    var col=kind==='red'?'#ef4444':(kind==='green'?'#22c55e':'#3b82f6');
    var bg=kind==='red'?'rgba(239,68,68,.08)':(kind==='green'?'rgba(34,197,94,.08)':'rgba(59,130,246,.07)');
    var bd=kind==='red'?'rgba(239,68,68,.28)':(kind==='green'?'rgba(34,197,94,.28)':'rgba(59,130,246,.22)');
    return '<button type="button" '+(view?'data-view="'+view+'"':'')+' style="display:flex;gap:10px;align-items:flex-start;width:100%;text-align:right;background:'+bg+';border:1px solid '+bd+';border-radius:12px;padding:10px 12px;margin-bottom:8px;color:inherit;font:inherit;cursor:'+(view?'pointer':'default')+'">'+
      '<i style="width:8px;height:8px;border-radius:50%;background:'+col+';flex:0 0 auto;margin-top:6px"></i><span style="font-size:13px;line-height:1.55">'+alEsc(text)+'</span></button>';
  }
  function loadAlerts(){
    var host=document.getElementById('alList'); if(!host) return;
    window.MOU_TOKEN(true).then(function(t){
      return Promise.all([alGet('/api/alerts',t),alGet('/api/today',t),alGet('/api/ideas',t),alGet('/api/schedule',t),alGet('/api/mine',t)]);
    }).then(function(r){
      var srv=(r[0]&&r[0].alerts)||[], today=r[1]||{}, ideas=(r[2]&&r[2].ideas)||[], jobs=(r[3]&&r[3].jobs)||[], mine=(r[4]&&r[4].items)||[];
      var rows=[];
      srv.forEach(function(a){
        var txt=a.text||a.message||a.title||a.reason||a.kind||'تنبيه';
        rows.push(alRow((a.level==='danger'||a.level==='high'||a.level==='warn')?'red':'blue', txt, a.view||null));
      });
      if(today.pendingComments>0) rows.push(alRow('blue', fmtN(today.pendingComments)+' تعليق مستني رد — افتح إدارة الفيديو ورد', 'content'));
      var filmed=ideas.filter(function(x){ return x.status==='filmed' });
      if(filmed.length) rows.push(alRow('blue', fmtN(filmed.length)+' فكرة متصورة مستنية نشر — أولها: '+filmed[0].title, 'ideas'));
      var soon=jobs.filter(function(j){ return j.status==='scheduled' && new Date(j.when).getTime()>Date.now() });
      soon.sort(function(x,y){ return new Date(x.when)-new Date(y.when) });
      if(soon.length) rows.push(alRow('green', fmtN(soon.length)+' فيديو مجدول قدام — أقربهم '+fmtHM(new Date(soon[0].when)), 'calendar'));
      var byCh={};
      mine.forEach(function(v){ if(!v.publishedAt) return; (byCh[v.channelId]=byCh[v.channelId]||[]).push(v) });
      var weak=[];
      Object.keys(byCh).forEach(function(cid){
        var arr=byCh[cid].filter(function(v){ return (Date.now()-new Date(v.publishedAt).getTime())>7*864e5 });
        if(arr.length<4) return;
        var vs=arr.map(function(v){ return Number(v.views)||0 }).sort(function(x,y){ return x-y });
        var med=vs[Math.floor(vs.length/2)];
        if(med<50) return;
        arr.forEach(function(v){ if((Number(v.views)||0)<med*0.2) weak.push({v:v,med:med}) });
      });
      weak.sort(function(x,y){ return (Number(x.v.views)||0)-(Number(y.v.views)||0) });
      weak.slice(0,3).forEach(function(w){ rows.push(alRow('red','فيديو واقف: '+w.v.title+' — '+fmtN(w.v.views||0)+' مشاهدة مقابل متوسط '+fmtN(w.med), null)) });
      var cnt=document.getElementById('alCount'); if(cnt) cnt.textContent=fmtN(rows.length);
      var sub=document.getElementById('alSub'); if(sub) sub.textContent=srv.length?'من السيرفر + محسوبة من بياناتك':'محسوبة من بياناتك الحقيقية';
      host.innerHTML=rows.length?rows.join(''):'<p class="mg-note" style="margin:0">مفيش تنبيهات دلوقتي — كل حاجة ماشية.</p>';
    }).catch(function(){ host.innerHTML='<p class="mg-note" style="margin:0">مش قادر أقرأ التنبيهات دلوقتي.</p>' });
  }

  /* ---------- بحث شامل ---------- */
  var uniCache=null, uniAt=0;
  function uniLoad(){
    if(uniCache && Date.now()-uniAt<60000) return Promise.resolve(uniCache);
    return window.MOU_TOKEN(true).then(function(t){
      return Promise.all([alGet('/api/mine',t),alGet('/api/ideas',t),alGet('/api/schedule',t),alGet('/api/tags',t),
        fetch('library.json',{cache:'no-store'}).then(function(r){ return r.json() }).catch(function(){ return null })]);
    }).then(function(r){
      var libRaw=r[4]||{}, lib=libRaw.videos||libRaw.items||(Array.isArray(libRaw)?libRaw:[]);
      uniCache={mine:(r[0]&&r[0].items)||[], ideas:(r[1]&&r[1].ideas)||[], jobs:(r[2]&&r[2].jobs)||[], tags:(r[3]&&r[3].tags)||{}, lib:lib};
      uniAt=Date.now(); return uniCache;
    });
  }
  function usRow(text,view,href){
    var base='display:block;width:100%;text-align:right;background:rgba(148,163,184,.10);border:1px solid rgba(148,163,184,.22);border-radius:11px;padding:9px 12px;margin-bottom:7px;color:inherit;font:inherit;font-size:13px;line-height:1.5;text-decoration:none;cursor:pointer';
    if(href) return '<a href="'+alEsc(href)+'" target="_blank" rel="noopener" style="'+base+'">'+alEsc(text)+'</a>';
    return '<button type="button" data-view="'+alEsc(view)+'" style="'+base+'">'+alEsc(text)+'</button>';
  }
  function uniSearch(){
    var q=document.getElementById('usQ'), host=document.getElementById('usResults'), cnt=document.getElementById('usCount');
    if(!host) return;
    var term=String((q&&q.value)||'').trim().toLowerCase();
    if(term.length<2){ host.innerHTML='<p class="sr-note" style="margin:0">اكتب حرفين على الأقل. التعليقات بتتبحث جوه صفحة الفيديو نفسه.</p>'; if(cnt) cnt.textContent='—'; return; }
    host.innerHTML='<p class="sr-note" style="margin:0">بيدوّر…</p>';
    uniLoad().then(function(d){
      var hit=function(x){ return String(x==null?'':x).toLowerCase().indexOf(term)>=0 };
      var out=[], n=0;
      var vids=d.mine.filter(function(v){ return hit(v.title)||hit(v.channelTitle) });
      if(vids.length){ out.push('<p class="sr-note" style="margin:0 0 6px">فيديوهات ('+vids.length+')</p>'); vids.slice(0,5).forEach(function(v){ n++; out.push(usRow(v.title+' · '+v.channelTitle+' · '+fmtN(v.views||0)+' مشاهدة', null, 'https://www.youtube.com/watch?v='+encodeURIComponent(v.videoId))) }); }
      var libs=d.lib.filter(function(v){ return hit(v.name)||hit(v.file)||hit(v.title) });
      if(libs.length){ out.push('<p class="sr-note" style="margin:8px 0 6px">مكتبة السيرفر ('+libs.length+')</p>'); libs.slice(0,4).forEach(function(v){ n++; out.push(usRow(String(v.name||v.file||'فيديو').replace(/[\|\u2014-]\s*thumbnail.*$/i,'').trim()+' — افتحه في قص الشورتات', 'shorts')) }); }
      var ics=d.ideas.filter(function(x){ return hit(x.title)||hit(x.note) });
      if(ics.length){ out.push('<p class="sr-note" style="margin:8px 0 6px">أفكار ('+ics.length+')</p>'); ics.slice(0,5).forEach(function(x){ n++; out.push(usRow(x.title+' · '+(x.status||''), 'ideas')) }); }
      var jbs=d.jobs.filter(function(j){ return hit(j.title) });
      if(jbs.length){ out.push('<p class="sr-note" style="margin:8px 0 6px">جدول النشر ('+jbs.length+')</p>'); jbs.slice(0,4).forEach(function(j){ n++; out.push(usRow(j.title+' · '+(j.status==='published'?'اتنشر':(j.status==='failed'?'فشل':'مجدول')), 'calendar')) }); }
      var tagNames={};
      Object.keys(d.tags||{}).forEach(function(k){ (d.tags[k]||[]).forEach(function(t){ tagNames[t]=(tagNames[t]||0)+1 }) });
      var tgs=Object.keys(tagNames).filter(hit);
      if(tgs.length){ out.push('<p class="sr-note" style="margin:8px 0 6px">وسوم ('+tgs.length+')</p>'); tgs.slice(0,6).forEach(function(t){ n++; out.push(usRow('#'+t+' · '+fmtN(tagNames[t])+' فيديو', 'content')) }); }
      if(cnt) cnt.textContent=fmtN(vids.length+libs.length+ics.length+jbs.length+tgs.length);
      host.innerHTML=n?out.join(''):'<p class="mg-note" style="margin:0">مفيش نتائج لـ «'+alEsc(term)+'» في الفيديوهات ولا الأفكار ولا الجدول ولا الوسوم.</p>';
    }).catch(function(){ host.innerHTML='<p class="mg-note" style="margin:0">مش قادر أدوّر دلوقتي.</p>' });
  }
  (function(){
    var q=document.getElementById('usQ');
    if(q){ var tmr=null; q.addEventListener('input',function(){ clearTimeout(tmr); tmr=setTimeout(uniSearch,350) }); }
  })();
  setTimeout(loadAlerts, 2200);
  document.addEventListener('hub:overview', function(){ loadAlerts(); });
  document.addEventListener('hub:search', function(){ uniSearch(); });


  document.addEventListener('hub:shorts', renderShorts);
  document.addEventListener('hub:backup', function(){ renderSrvBackup(); renderBackup(); });
  document.addEventListener('click', function(e){
    if(!e.target||!e.target.closest) return;
    if(e.target.closest('#shSetA')){ var v=q('shVid'); if(v){ A=v.currentTime; range(); } return; }
    if(e.target.closest('#shSetB')){ var v2=q('shVid'); if(v2){ B=v2.currentTime; range(); } return; }
    if(e.target.closest('#shGo')){ var v3=q('shVid'); if(v3){ try{ v3.play(); }catch(x){} } cut(); return; }
    if(e.target.closest('#shClose')){ var ed=q('shEdit'); if(ed) ed.hidden=true; return; }
    if(e.target.closest('#bkAll')){ downloadAll(); return; }
    if(e.target.closest('#bkRun')){ runBackup(); return; }
  });
  if(q('shList')) renderShorts();
  if(q('bkList')) renderBackup();
  if(q('bkSrv')) renderSrvBackup();
})();

;

/* تجميع الحفظ على السيرفر: تعديل واحد كل ٣ ثواني سكون، وبحد أقصى كتابة كل ١٠ ثواني،
   وطابور في المتصفح لو الحصة مقفولة — مفيش تعديل بيضيع. */
(function () {
  'use strict';
  var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var QKEY = 'mouhub.pending.v1';
  var DEBOUNCE = 3000, MIN_GAP = 10000, MAX_BACKOFF = 300000;
  var pending = {}, serverTags = null, inflight = false, timer = null, retry = null;
  var backoff = 30000, lastFlush = 0, lastState = 'idle', subs = [];
  try { var q0 = JSON.parse(localStorage.getItem(QKEY) || '{}'); if (q0 && typeof q0 === 'object') pending = q0; } catch (e) {}
  function writeQ() { try { localStorage.setItem(QKEY, JSON.stringify(pending)); } catch (e) {} }
  function setState(s) { lastState = s; for (var i = 0; i < subs.length; i++) { try { subs[i](s); } catch (e) {} } }
  function has() { return Object.keys(pending).length > 0; }
  function schedule() {
    if (timer) clearTimeout(timer);
    var gap = Math.max(0, MIN_GAP - (Date.now() - lastFlush));
    timer = setTimeout(function () { timer = null; flush(); }, Math.max(DEBOUNCE, gap));
  }
  function token() {
    if (window.MOU_TOKEN) return window.MOU_TOKEN(false);
    return fetch(W + '/api/session', { cache: 'no-store', credentials: 'include' })
      .then(function (r) { return r.json(); }).then(function (j) { return (j && j.token) || ''; }).catch(function () { return ''; });
  }
  function armRetry() {
    if (retry) return;
    retry = setTimeout(function () { retry = null; backoff = Math.min(MAX_BACKOFF, backoff * 2); flush(); }, backoff);
  }
  function flush() {
    if (inflight) return Promise.resolve(false);
    if (!has()) return Promise.resolve(true);
    inflight = true; setState('saving');
    var sent = {};
    Object.keys(pending).forEach(function (k) { sent[k] = pending[k]; });
    return token().then(function (t) {
      if (!t) throw new Error('nosession');
      var head = { 'x-mou-tv-session': t };
      var base = serverTags ? Promise.resolve(serverTags)
        : fetch(W + '/api/tags?t=' + Date.now(), { cache: 'no-store', headers: head })
            .then(function (r) { return r.json(); })
            .then(function (j) { return (j && j.tags && typeof j.tags === 'object') ? j.tags : {}; });
      return base.then(function (tags) {
        var out = {};
        Object.keys(tags || {}).forEach(function (k) { out[k] = tags[k]; });
        if (sent.__all) {
          var all = null;
          try { all = JSON.parse(sent.__all); } catch (e) { all = null; }
          if (all && typeof all === 'object') Object.keys(all).forEach(function (k) { if (k !== '__montage') out[k] = all[k]; });
        }
        Object.keys(sent).forEach(function (k) { if (k !== '__all') out[k] = [sent[k]]; });
        return fetch(W + '/api/tags', {
          method: 'POST', cache: 'no-store',
          headers: { 'content-type': 'application/json', 'x-mou-tv-session': t },
          body: JSON.stringify({ tags: out })
        }).then(function (r) {
          return r.json().then(function (j) { return { ok: r.ok && j && j.ok, status: r.status }; })
            .catch(function () { return { ok: false, status: r.status }; });
        }).then(function (res) {
          if (!res.ok) throw new Error('save' + res.status);
          serverTags = out;
          Object.keys(sent).forEach(function (k) { if (pending[k] === sent[k]) delete pending[k]; });
          writeQ(); backoff = 30000; lastFlush = Date.now();
          setState(has() ? 'pending' : 'saved');
          return true;
        });
      });
    }).catch(function () { setState('queued'); armRetry(); return false; })
      .then(function (v) { inflight = false; return v; });
  }
  function queue(key, val) { pending[key] = val; writeQ(); setState('pending'); schedule(); }
  function queueAll(obj) {
    var copy = {};
    Object.keys(obj || {}).forEach(function (k) { if (k !== '__montage') copy[k] = obj[k]; });
    pending.__all = JSON.stringify(copy);
    writeQ(); setState('pending'); schedule();
  }
  window.addEventListener('online', function () { if (has()) { backoff = 30000; if (retry) { clearTimeout(retry); retry = null; } flush(); } });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && has()) flush(); });
  window.MOU_SAVE = {
    queue: queue, queueAll: queueAll, flush: flush, has: has, state: function () { return lastState; },
    pending: function () { return pending; },
    on: function (fn) { subs.push(fn); try { fn(lastState); } catch (e) {} }
  };
  if (has()) { setState('pending'); schedule(); }
})();

;

/* صفحة المونتاج: فيديوهات الرفع + تشيك ليست المكونات + ملاحظات تايم كود + النسخ + الطالب والموعد + مكتبة الأصول
   التخزين على السيرفر في مفتاح واحد محجوز جوه مخزن الوسوم في الوركر (__montage). */
(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var TK='__montage';
  var COMPS=[['script','سكربت'],['vo','تعليق صوتي'],['scenes','مشاهد'],['music','موسيقى وصوت'],['edit','مونتاج'],['exit','إخراج'],['ready','جاهز للنشر']];
  var SEED={'up_550ad79ea8214fe582864818b0fa333c':'مشهد الأوضة — مومو'};
  var ST={v:1,items:{},assets:[]};
  var VIDS=null,FILTER='all',BLOBS={},timer=null,booted=false,needSave=false;
  function el(id){return document.getElementById(id)}
  function ar(n){return String(n).replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'[+d]})}
  function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function tok(){return fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}).catch(function(){return ''})}
  function mb(b){if(!b)return '—';return (Math.round(b/100000)/10).toFixed(1)+' م.ب'}
  function dstr(iso){try{return new Date(iso).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'})}catch(e){return '—'}}
  function mmss(s){s=Math.max(0,Math.floor(+s||0));return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2)}
  function msg(t,ok){
    var ms=document.querySelectorAll('[data-mtmsg]');
    for(var i=0;i<ms.length;i++){ms[i].className='mg-msg '+(ok?'ok':'bad');ms[i].textContent=t}
  }
  function seedItem(it,key){if(!it.name){it.name=SEED[key]||''}if(!it.comps)it.comps={};COMPS.forEach(function(c){if(!it.comps[c[0]])it.comps[c[0]]={d:0,n:''};if(it.comps[c[0]].d==null)it.comps[c[0]].d=0;if(it.comps[c[0]].n==null)it.comps[c[0]].n=''});if(!it.tc)it.tc=[];if(!it.vers)it.vers=[];if(!it.sources)it.sources=[];if(!it.exports)it.exports={};if(!it.pub)it.pub={};if(!it.timer)it.timer={total:0,startedAt:null};return it}
  function doneCount(it){var n=0;COMPS.forEach(function(c){if(it.comps&&it.comps[c[0]]&&it.comps[c[0]].d)n++});return n}
  function stageOf(it){
    var d=function(k){return it.comps&&it.comps[k]&&it.comps[k].d?1:0};
    var n=doneCount(it);
    if(n===7)return {name:'جاهز للنشر',cls:'ready',n:n};
    if(d('exit'))return {name:'إخراج',cls:'exit',n:n};
    if(d('edit'))return {name:'مونتاج',cls:'edit',n:n};
    return {name:'إنتاج',cls:'prod',n:n};
  }
  function stageSync(it){
    var st=stageOf(it);
    if(it.stage!==st.name){it.stage=st.name;it.since=new Date().toISOString();needSave=true}
    return st;
  }
  var ICO={
    clap:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18v11H3z"/><path d="M3 9l3-4h4l-3 4M10 9l3-4h4l-3 4"/></svg>',
    cut:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><path d="M8 7.6 20 17M8 16.4 20 7"/></svg>',
    gate:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h14v17"/><path d="M9 12h6"/></svg>',
    rocket:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15c-1 3 0 4 0 4s1 0 4-1"/><path d="M14 4c4 1 6 3 6 6 0 4-6 9-6 9l-3-3s5-6 9-6"/><circle cx="15" cy="9" r="1.4"/></svg>',
    check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9 17.5 20 6.5"/></svg>',
    play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
    dl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4 20h16"/></svg>',
    trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    tc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 2"/></svg>',
    vers:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h11a4 4 0 0 1 4 4v6"/><path d="m16 14 3 3 3-3"/><path d="M8 4v6"/></svg>',
    clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13"/><path d="m13 6 6 6-6 6"/></svg>',
    user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.2"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    link:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 13a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.3"/><path d="M14 11a4 4 0 0 0-5.7 0L6 13.3a4 4 0 0 0 5.7 5.7L13 17.7"/></svg>'
  };
  var STAGE_ICO={ 'إنتاج':ICO.clap, 'مونتاج':ICO.cut, 'إخراج':ICO.gate, 'جاهز للنشر':ICO.rocket };

  var LSK='mouhub.montage.v1', LIBK='mouhub.lib.v1';
  function localSave(){
    try{ localStorage.setItem(LSK, JSON.stringify(ST)); localStorage.setItem(LIBK, JSON.stringify(VIDS||[])); }catch(e){}
  }
  function save(){
    localSave();
    if(window.MOU_SAVE){ window.MOU_SAVE.queue(TK, JSON.stringify(ST)); return; }
    if(timer)clearTimeout(timer);
    timer=setTimeout(push,450);
  }
  function push(){
    timer=null;
    if(window.MOU_SAVE) return window.MOU_SAVE.flush();
    return Promise.resolve(false);
  }
  function paintSave(st){
    var el=document.getElementById('mtSaveState');
    if(!el) return;
    var map={idle:['محفوظ','ok'],pending:['هيتحفظ بعد لحظة…','wait'],saving:['بيتحفظ…','wait'],saved:['محفوظ على السيرفر ✓','ok'],queued:['محفوظ على الجهاز — السيرفر مقفول للحصة، هيترفع لوحده','warn']};
    var m=map[st]||map.idle;
    el.textContent=m[0]; el.setAttribute('data-st',m[1]);
  }
  if(window.MOU_SAVE) window.MOU_SAVE.on(paintSave);
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest?e.target.closest('#mtSaveNow'):null;
    if(!b) return;
    e.preventDefault();
    if(window.MOU_SAVE) window.MOU_SAVE.flush();
  });
  window.MOU_MT={
    st:function(){return ST;},
    vids:function(){return (VIDS||[]).concat(drafts());},
    save:save,
    paintRail:paintRail,
    refresh:function(){render();renderStage();renderStageBar();}
  };

  var loading=null;
  function readCache(){
    try{
      var st=JSON.parse(localStorage.getItem(LSK)||'null');
      var lib=JSON.parse(localStorage.getItem(LIBK)||'null');
      if(!st||!st.items||!lib) return null;
      return {st:st,vids:lib};
    }catch(e){ return null; }
  }
  function loadAll(){
    if(loading)return loading;
    var cs=readCache();
    if(cs&&!booted){
      ST=cs.st; if(!ST.assets)ST.assets=[]; VIDS=cs.vids||[]; booted=true;
      render();renderAssets();renderStage();renderStageBar();
    }
    loading=tok().then(function(t){
      var h={'x-mou-tv-session':t};
      return Promise.all([
        fetch(W+'/api/library',{cache:'no-store',headers:h}).then(function(r){return r.json()}).catch(function(){return null}),
        fetch(W+'/api/tags?t='+Date.now(),{cache:'no-store',headers:h}).then(function(r){return r.json()}).catch(function(){return null})
      ]);
    }).then(function(res){
      var lib=res[0],tg=res[1];
      var items=(lib&&lib.items)||[];
      VIDS=items.filter(function(i){return i&&i.kind==='video'&&(i.sizeBytes||0)>1024&&i.url});
      var tags=(tg&&tg.tags)||{};
      var raw=tags[TK];
      var parsed=null;
      try{parsed=JSON.parse((raw&&raw[0])||'{}')}catch(e){parsed=null}
      var srv=(parsed&&typeof parsed==='object')?parsed:{v:1,items:{},assets:[]};
      if(!srv.items)srv.items={};
      if(!srv.assets)srv.assets=[];
      VIDS.forEach(function(v){srv.items[v.id]=seedItem(srv.items[v.id]||{},v.id)});
      var smallIds={};
      Object.keys(srv.items).forEach(function(k){var sm2=srv.items[k]&&srv.items[k].small;if(sm2){if(sm2.p360&&sm2.p360.id)smallIds[sm2.p360.id]=1;if(sm2.p720&&sm2.p720.id)smallIds[sm2.p720.id]=1}});
      VIDS=VIDS.filter(function(v){return !smallIds[v.id]});
      var keepLocal=!!(window.MOU_SAVE&&window.MOU_SAVE.has());
      if(keepLocal&&ST&&ST.items){
        VIDS.forEach(function(v){ if(!ST.items[v.id]) ST.items[v.id]=srv.items[v.id]; });
        if(!ST.assets) ST.assets=[];
      }else{
        ST=srv;
      }
      localSave();
      booted=true;loading=null;
      render();renderAssets();renderStage();renderStageBar();
      if(keepLocal&&window.MOU_SAVE) window.MOU_SAVE.flush();
    }).catch(function(){
      loading=null;
      if(booted){ msg('مش قادر أزامن مع السيرفر دلوقتي — بتشوف آخر نسخة محفوظة على الجهاز.',false); return; }
      var host=el('mtList');if(host)host.innerHTML='<p class="mt-empty">مش قادر أقرأ الفيديوهات — جرّب تحديث الصفحة.</p>';
    });
  }

  function mediaUrl(v){return W+(v&&v.url?v.url:'')}
  function human(b){if(!b)return '—';return (Math.round(b/100000)/10).toFixed(1)+' م.ب'}
  function idb(){
    return new Promise(function(res,rej){
      if(!window.indexedDB)return rej(new Error('المتصفح مش بيدعم التخزين أوفلاين'));
      var rq=indexedDB.open('mou-montage',1);
      rq.onupgradeneeded=function(){var db=rq.result;if(!db.objectStoreNames.contains('videos'))db.createObjectStore('videos',{keyPath:'key'})};
      rq.onsuccess=function(){res(rq.result)};
      rq.onerror=function(){rej(rq.error||new Error('مش قادر أفتح التخزين على الجهاز'))};
    });
  }
  function idbGet(key){
    return idb().then(function(db){return new Promise(function(res,rej){
      var tx=db.transaction('videos','readonly'),rq=tx.objectStore('videos').get(key);
      rq.onsuccess=function(){res(rq.result||null)};rq.onerror=function(){rej(rq.error||new Error('قراءة فشلت'))};
    })});
  }
  function idbPut(rec){
    return idb().then(function(db){return new Promise(function(res,rej){
      var tx=db.transaction('videos','readwrite');tx.objectStore('videos').put(rec);
      tx.oncomplete=function(){res(true)};tx.onerror=function(){rej(tx.error||new Error('حفظ فشل'))};
    })});
  }
  function idbDel(key){
    return idb().then(function(db){return new Promise(function(res,rej){
      var tx=db.transaction('videos','readwrite');tx.objectStore('videos').delete(key);
      tx.oncomplete=function(){res(true)};tx.onerror=function(){rej(tx.error||new Error('مسح فشل'))};
    })});
  }
  function withRetry(fn,tries){
    tries=tries||2;
    return fn().catch(function(err){
      if(tries<=1||!err||!err.network)throw err;
      return new Promise(function(r){setTimeout(r,900)}).then(function(){return withRetry(fn,tries-1)});
    });
  }
  function deleteAssetOnce(id){
    return tok().then(function(t){
      return fetch(W+'/api/library/upload?id='+encodeURIComponent(id),{method:'DELETE',cache:'no-store',headers:{'x-mou-tv-session':t}})
        .catch(function(){var e=new Error('network');e.network=true;throw e})
        .then(function(r){
          return r.text().then(function(txt){
            var o={};try{o=JSON.parse(txt)}catch(e){}
            if(r.ok&&o&&o.ok)return o;
            var e2=new Error((o&&o.reason)||('كود '+r.status));
            e2.server=true;e2.status=r.status;throw e2;
          });
        });
    });
  }
  function uploadAssetOnce(f,t){
    return new Promise(function(resolve,reject){
      var xhr=new XMLHttpRequest();
      xhr.open('POST',W+'/api/library/upload?name='+encodeURIComponent(f.name));
      xhr.withCredentials=true;
      xhr.setRequestHeader('x-mou-tv-session',t);
      xhr.setRequestHeader('content-type',f.type||'application/octet-stream');
      xhr.upload.onprogress=function(ev){if(ev.lengthComputable)msg('بنرفع الأصل… '+Math.round(ev.loaded/ev.total*100)+'%',true)};
      xhr.onload=function(){
        var j={};try{j=JSON.parse(xhr.responseText)}catch(err){}
        if(xhr.status===200&&j.state==='ok'&&j.item)return resolve(j);
        var e=new Error((j&&j.reason)||('كود '+xhr.status));e.server=true;e.status=xhr.status;reject(e);
      };
      xhr.onerror=function(){var e=new Error('network');e.network=true;reject(e)};
      xhr.ontimeout=function(){var e=new Error('timeout');e.network=true;reject(e)};
      xhr.send(f);
    });
  }
  var OFFMAP={},offLoaded=false;
  function idbAll(){
    return idb().then(function(db){return new Promise(function(res){
      var tx=db.transaction('videos','readonly'),rq=tx.objectStore('videos').getAll();
      rq.onsuccess=function(){res(rq.result||[])};rq.onerror=function(){res([])};
    })}).catch(function(){return []});
  }
  function refreshOff(){
    return idbAll().then(function(rows){
      OFFMAP={};
      rows.forEach(function(r){if(r&&r.key)OFFMAP[r.key]={at:r.at,size:r.size,variant:r.variant||'360'}});
      render();
    });
  }
  function saveOffline(key,v,variant){
    var it0=ST.items[key]||{},sm0=it0.small||{};
    var pick=(variant==='720'&&sm0.p720)?sm0.p720:(sm0.p360||null);
    var useUrl=pick?pick.url:v.url;
    var usedVariant=pick?(variant==='720'?'720':'360'):'orig';
    var btn=document.querySelector('[data-act=offline][data-key="'+key+'"][data-v="'+(variant==='720'?'720':'360')+'"]');
    if(btn){btn.disabled=true;btn.textContent='بنزّل…'}
    return tok().then(function(t){
      return fetch(W+useUrl,{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){
        if(!r.ok)throw new Error('السيرفر رجّع كود '+r.status);
        return r.blob();
      });
    }).then(function(bb){
      if(!bb||!bb.size)throw new Error('ملف فاضي');
      return idbPut({key:mediaUrl(v),blob:bb,size:bb.size,variant:usedVariant,at:new Date().toISOString()}).then(function(){return bb.size});
    }).then(function(size){
      var it=ST.items[key];var rec={at:new Date().toISOString(),size:size,variant:usedVariant};
      if(it){it.offline=rec;save()}
      OFFMAP[mediaUrl(v)]=rec;
      render();msg('الفيديو اتحفظ على الجهاز ('+human(size)+(usedVariant==='720'?' · 720p':' · 360p')+') — هيشتغل من غير نت ✓',true);
    }).catch(function(err){
      var reason=(err&&err.message)||'خطأ';
      if(navigator.storage&&navigator.storage.estimate){
        navigator.storage.estimate().then(function(e){
          var free=Math.max(0,(e.quota||0)-(e.usage||0));
          msg('مش قادر أحفظ الفيديو أوفلاين: '+reason+'. المساحة الفاضية على الجهاز: '+human(free)+'.',false);
        }).catch(function(){msg('مش قادر أحفظ الفيديو أوفلاين: '+reason+'.',false)});
      } else msg('مش قادر أحفظ الفيديو أوفلاين: '+reason+'.',false);
      render();
    });
  }
  function dropOffline(key,v){
    idbDel(mediaUrl(v)).then(function(){
      delete OFFMAP[mediaUrl(v)];
      var it=ST.items[key];if(it){delete it.offline;save()}render();msg('النسخة المحفوظة اتمسحت.',true);
    }).catch(function(){msg('مش قادر أمسح النسخة المحفوظة.',false)});
  }
  function loadVideo(key){
    var v=VIDS.filter(function(x){return x.id===key})[0];
    if(!v)return Promise.reject(new Error('الفيديو مش موجود'));
    return idbGet(mediaUrl(v)).then(function(rec){
      if(rec&&rec.blob&&rec.blob.size)return rec.blob;
      return tok().then(function(t){
        return fetch(mediaUrl(v),{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){
          if(!r.ok)throw new Error('السيرفر رجّع كود '+r.status);
          return r.blob();
        });
      });
    });
  }

  var EXP=[['yt','16:9 يوتيوب'],['shorts','9:16 شورتس وتيك توك'],['fb','1:1 مربع']];
  function fmtDur(total,startedAt){
    var sec=(+total||0)+(startedAt?Math.max(0,(Date.now()-new Date(startedAt).getTime())/1000):0);
    sec=Math.floor(sec);var hh=Math.floor(sec/3600),mm=Math.floor((sec%3600)/60),ss=sec%60;
    return (hh?hh+':'+('0'+mm).slice(-2):mm)+':'+('0'+ss).slice(-2);
  }
  function smallIdSet(){
    var m={};
    Object.keys(ST.items||{}).forEach(function(k){var sm=ST.items[k]&&ST.items[k].small;if(sm){if(sm.p360&&sm.p360.id)m[sm.p360.id]=1;if(sm.p720&&sm.p720.id)m[sm.p720.id]=1}});
    return m;
  }
  function drafts(){
    var out=[];
    Object.keys(ST.items||{}).forEach(function(k){
      var it=ST.items[k];
      if(it&&it.draft)out.push({id:k,name:it.name||'فيديو جديد',sizeBytes:0,uploadedAt:it.since||new Date().toISOString(),draft:1});
    });
    return out;
  }
  function active(){
    var sm=smallIdSet();
    return (VIDS||[]).filter(function(v){return !sm[v.id]&&!(ST.archived||[]).some(function(a){return a.key===v.id})}).concat(drafts());
  }
  function renderArchive(){
    var host=el('mtArchive');if(!host)return;
    var A=ST.archived||[];
    if(el('mtcArch'))el('mtcArch').textContent=ar(A.length);
    if(!A.length){host.innerHTML='<p class="mg-note" style="margin:8px 0 0">مفيش فيديوهات في الأرشيف لسه.</p>';return}
    host.innerHTML=A.map(function(a,i){
      return '<div class="mt-asset"><span class="mt-akind">منشور</span><span class="mt-aname" title="'+esc(a.name)+'">'+esc(a.name)+' · '+esc(dstr(a.at))+'</span>'+
        (a.link?'<a class="mt-x" href="'+esc(a.link)+'" target="_blank" rel="noopener" title="افتح لينك النشر">'+ICO.link+'النشر</a>':'')+
        '<button type="button" class="mt-x" data-act="unarch" data-i="'+i+'" title="رجّع الفيديو للشغل">رجّع</button></div>';
    }).join('');
  }
  function renderAvg(){
    var p=el('mtAvg');if(!p)return;
    var A=active(),n=0,sum=0;
    A.forEach(function(v){var t=ST.items[v.id];if(t&&t.timer&&t.timer.total>0){n++;sum+=t.timer.total}});
    p.textContent=n?('متوسط وقت المونتاج: '+fmtDur(Math.round(sum/n),null)+' على '+ar(n)+' فيديو'):'مفيش وقت مونتاج متسجل لسه — شغّل العدّاد جوه أي فيديو.';
  }
  setInterval(function(){
    var cds=document.querySelectorAll('[data-cd]');
    for(var ci=0;ci<cds.length;ci++){
      var at=cds[ci].getAttribute('data-cd'),dd=new Date(at);
      if(isNaN(dd.getTime()))continue;
      var ms=dd.getTime()-Date.now();
      if(ms>0){
        if(cds[ci].getAttribute('data-late')==='1'){cds[ci].className='mt-sched';cds[ci].removeAttribute('data-late');cds[ci].innerHTML=ICO.clock+esc(PLATN.yt)+' · '+esc(fmtSched(dd))+' · <b>'+esc(cdText(ms))+'</b>';continue}
        var bb=cds[ci].querySelector('b');if(bb)bb.textContent=cdText(ms);
      }else if(cds[ci].getAttribute('data-late')!=='1'){
        cds[ci].className='mt-sched late';cds[ci].setAttribute('data-late','1');
        cds[ci].innerHTML=ICO.clock+'فات موعده · '+esc(fmtSched(dd));
      }
    }
    renderReminders();
  },30000);
  setInterval(function(){
    var els=document.querySelectorAll('[data-timer]');
    for(var i=0;i<els.length;i++){
      var k=els[i].getAttribute('data-timer'),it=ST.items[k];
      if(it&&it.timer)els[i].textContent=fmtDur(it.timer.total,it.timer.startedAt);
    }
  },1000);

  var STAGES=[
    {id:'prod', view:'mtprod', name:'إنتاج', cls:'prod', ico:'clap', list:'mtListProd', comps:['script','vo','scenes','music'], next:'مونتاج'},
    {id:'edit', view:'mtedit', name:'مونتاج', cls:'edit', ico:'cut', list:'mtListEdit', comps:['edit'], next:'إخراج'},
    {id:'exit', view:'mtexit', name:'إخراج', cls:'exit', ico:'gate', list:'mtListExit', comps:['exit'], next:'جاهز للنشر'},
    {id:'ready', view:'mtready', name:'جاهز للنشر', cls:'ready', ico:'rocket', list:'mtListReady', comps:['ready'], next:null}
  ];
  function stOf(it){
    if(it.st==null||isNaN(it.st)){
      var d=function(k){return it.comps&&it.comps[k]&&it.comps[k].d?1:0};
      it.st=d('ready')?3:(d('exit')?2:(d('edit')?1:0));
    }
    it.st=Math.max(0,Math.min(3,it.st|0));
    return it.st;
  }
  function stageDoneN(it,si){
    var n=0;STAGES[si].comps.forEach(function(c){if(it.comps[c]&&it.comps[c].d)n++});return n;
  }
  function compRows(v,it,ids){
    var h='<div class="mt-rows">';
    ids.forEach(function(id){
      var label=id;COMPS.forEach(function(x){if(x[0]===id)label=x[1]});
      var o=it.comps[id]||{d:0,n:''};
      h+='<div class="mt-row"><button type="button" class="mt-chk'+(o.d?' on':'')+'" data-act="tog" data-key="'+esc(v.id)+'" data-c="'+id+'" aria-pressed="'+(o.d?'true':'false')+'" title="علّم «'+esc(label)+'» كمكتمل أو ناقص">'+ICO.check+'</button>';
      h+='<span class="mt-lbl">'+esc(label)+'</span>';
      h+='<input class="mt-note" data-act="note" data-key="'+esc(v.id)+'" data-c="'+id+'" value="'+esc(o.n||'')+'" placeholder="ملاحظة (اختياري)" aria-label="ملاحظة على '+esc(label)+'"></div>';
    });
    return h+'</div>';
  }
  function secSources(v,it){
    var srcBad=(it.sources||[]).filter(function(x){return !x.url||!x.license}).length;
    var h='<details class="mt-sec"><summary>'+ICO.link+'المصادر والحقوق ('+ar((it.sources||[]).length)+')'+(srcBad?' <span class="mt-warn" title="فيه أصول من غير لينك أو ترخيص">'+ar(srcBad)+' مش موثق</span>':'')+'</summary><div>';
    if(!(it.sources||[]).length)h+='<p class="mg-note" style="margin:6px 0">مفيش مصادر متسجلة — سجّل كل مقطع وموسيقى بلينك وترخيص.</p>';
    (it.sources||[]).forEach(function(x,i){
      h+='<div class="mt-tcrow"><span class="mt-tctxt"><b>'+esc(x.name||'مصدر')+'</b>'+(x.url?' · <a class="mt-lnk" href="'+esc(x.url)+'" target="_blank" rel="noopener">اللينك</a>':' · <span class="mt-bad">من غير لينك</span>')+(x.license?' · '+esc(x.license):' · <span class="mt-bad">من غير ترخيص</span>')+'</span><button type="button" class="mt-x" data-act="srcdel" data-key="'+esc(v.id)+'" data-i="'+i+'" title="امسح المصدر من السجل">'+ICO.trash+'مسح</button></div>';
    });
    h+='<div class="mt-add"><input class="mt-in" data-srcn="'+esc(v.id)+'" placeholder="اسم المقطع أو الموسيقى"><input class="mt-in" data-srcu="'+esc(v.id)+'" placeholder="لينك المصدر"><input class="mt-in" data-srcl="'+esc(v.id)+'" placeholder="الترخيص (CC0 / مشترى / ملكي)"><button type="button" class="mt-btn ghost" data-act="srcadd" data-key="'+esc(v.id)+'" title="أضف مصدر بحقوقه">'+ICO.plus+'أضف مصدر</button></div></div></details>';
    return h;
  }
  function secExports(v,it){
    var h='<details class="mt-sec" open><summary>'+ICO.vers+'مقاسات التصدير</summary><div>';
    [['yt','16:9 يوتيوب'],['shorts','9:16 شورتس وتيك توك'],['fb','1:1 مربع']].forEach(function(e){
      var on=it.exports&&it.exports[e[0]]?1:0;
      h+='<div class="mt-row"><button type="button" class="mt-chk'+(on?' on':'')+'" data-act="exp" data-key="'+esc(v.id)+'" data-p="'+e[0]+'" aria-pressed="'+(on?'true':'false')+'" title="علّم مقاس '+esc(e[1])+' كجاهز">'+ICO.check+'</button><span class="mt-lbl" style="min-width:auto">'+esc(e[1])+'</span></div>';
    });
    h+='</div></details>';
    return h;
  }
  function secPublish(v,it){
    var pb=it.pub||{},pn=[pb.title,pb.desc,pb.tags,pb.thumb].filter(function(x){return x&&String(x).trim()}).length;
    var h='<details class="mt-sec" open><summary>'+ICO.clap+'تجهيز النشر ('+ar(pn)+' من ٤)</summary><div>';
    h+='<div class="mt-add"><input class="mt-in" data-pub="title" data-key="'+esc(v.id)+'" value="'+esc(pb.title||'')+'" placeholder="العنوان"><input class="mt-in" data-pub="thumb" data-key="'+esc(v.id)+'" value="'+esc(pb.thumb||'')+'" placeholder="لينك الصورة المصغرة"></div>';
    h+='<div class="mt-add"><textarea class="mt-in" style="height:64px;padding:7px 8px" data-pub="desc" data-key="'+esc(v.id)+'" placeholder="الوصف">'+esc(pb.desc||'')+'</textarea></div>';
    h+='<div class="mt-add"><input class="mt-in" data-pub="tags" data-key="'+esc(v.id)+'" value="'+esc(pb.tags||'')+'" placeholder="تاجات مفصولة بفاصلة"></div>';
    h+='</div></details>';
    return h;
  }
  function secTimer(v,it){
    var tm=it.timer||{total:0,startedAt:null};
    return '<div class="mt-sec"><div class="mt-acts"><button type="button" class="mt-btn '+(tm.startedAt?'danger':'ghost')+'" data-act="'+(tm.startedAt?'tstop':'tstart')+'" data-key="'+esc(v.id)+'" title="'+(tm.startedAt?'وقّف عدّاد المونتاج وسجّل الوقت':'ابدأ عدّاد وقت المونتاج')+'">'+(tm.startedAt?'وقّف العدّاد':'ابدأ العدّاد')+'</button><span class="mt-pct" data-timer="'+esc(v.id)+'">'+fmtDur(tm.total,tm.startedAt)+'</span></div></div>';
  }
  function secTc(v,it){
    var h='<details class="mt-sec" open><summary>'+ICO.tc+'ملاحظات التايم كود ('+ar(it.tc.length)+')</summary><div>';
    if(!it.tc.length)h+='<p class="mg-note" style="margin:6px 0">مفيش ملاحظات لسه.</p>';
    it.tc.forEach(function(t,i){
      h+='<div class="mt-tcrow"><button type="button" class="mt-tc" data-act="seek" data-key="'+esc(v.id)+'" data-t="'+esc(t.t)+'" title="شغّل الفيديو من الثانية دي">'+mmss(t.t)+'</button><span class="mt-tctxt">'+esc(t.n)+'</span><button type="button" class="mt-x" data-act="tcdel" data-key="'+esc(v.id)+'" data-i="'+i+'" title="امسح الملاحظة">'+ICO.trash+'مسح</button></div>';
    });
    h+='<div class="mt-add"><input class="mt-in" data-tct="'+esc(v.id)+'" inputmode="decimal" placeholder="الثانية (فاضية = وقت الفيديو)" aria-label="الثانية"><input class="mt-in" data-tcn="'+esc(v.id)+'" placeholder="الملاحظة" aria-label="نص الملاحظة"><button type="button" class="mt-btn ghost" data-act="tcadd" data-key="'+esc(v.id)+'" title="أضف ملاحظة على التايم كود">'+ICO.plus+'أضف</button></div>';
    h+='</div></details>';
    return h;
  }
  function secVers(v,it){
    var h='<details class="mt-sec"><summary>'+ICO.vers+'النسخ ('+ar(it.vers.length)+')</summary><div>';
    if(!it.vers.length)h+='<p class="mg-note" style="margin:6px 0">مفيش نسخ متسجلة لسه.</p>';
    it.vers.forEach(function(x,i){
      h+='<div class="mt-tcrow"><span class="mt-akind">'+esc(x.n)+'</span><span class="mt-tctxt">'+esc(x.by||'مو')+' · '+esc(dstr(x.at))+'</span><button type="button" class="mt-x" data-act="vdel" data-key="'+esc(v.id)+'" data-i="'+i+'" title="امسح النسخة من السجل">'+ICO.trash+'مسح</button></div>';
    });
    h+='<div class="mt-add"><select class="mt-in" data-vsel="'+esc(v.id)+'" aria-label="نوع النسخة"><option>نسخة أولى</option><option>تعديلات</option><option>نهائية</option></select><button type="button" class="mt-btn ghost" data-act="vadd" data-key="'+esc(v.id)+'" title="سجّل نسخة جديدة بالاسم والتاريخ">'+ICO.plus+'أضف نسخة</button></div>';
    h+='</div></details>';
    return h;
  }
  function secReq(v,it){
    return '<div class="mt-sec"><div class="mt-req"><label>'+ICO.user+'<span>مين طالب الفيديو</span><input class="mt-in" data-f="who" data-key="'+esc(v.id)+'" value="'+esc(it.who||'')+'" placeholder="مثال: مومو" aria-label="مين طالب الفيديو"></label><label><span>الموعد المطلوب</span><input class="mt-in" type="date" data-f="due" data-key="'+esc(v.id)+'" value="'+esc(it.due||'')+'" aria-label="الموعد المطلوب"></label></div></div>';
  }
  function secArchive(v,it){
    return '<div class="mt-sec"><div class="mt-add"><input class="mt-in" data-arclink="'+esc(v.id)+'" placeholder="لينك النشر بعد ما ينشر"><button type="button" class="mt-btn ghost" data-act="arch" data-key="'+esc(v.id)+'" title="انقل الفيديو للأرشيف بعد النشر">انقل للأرشيف</button></div></div>';
  }
  function videoActs(v,it){
    var sm=it.small||{};
    var off=it.offline||OFFMAP[mediaUrl(v)]||null;
    var h='<div class="mt-acts">';
    h+='<button type="button" class="mt-btn" data-act="play" data-key="'+esc(v.id)+'" title="حمّل الفيديو وشغّله هنا">'+ICO.play+'تشغيل الفيديو</button>';
    h+='<button type="button" class="mt-btn ghost" data-act="dl" data-key="'+esc(v.id)+'" title="نزّل ملف الفيديو على جهازك">'+ICO.dl+'تنزيل الملف</button>';
    h+='<button type="button" class="mt-btn ghost" data-act="offline" data-v="360" data-key="'+esc(v.id)+'" title="نزّل نسخة 360p (أصغر حاجة) وتشتغل من غير نت">'+ICO.dl+'أوفلاين · '+esc(human(sm.p360?sm.p360.size:v.sizeBytes))+'</button>';
    if(sm.p720)h+='<button type="button" class="mt-btn ghost" data-act="offline" data-v="720" data-key="'+esc(v.id)+'" title="نزّل نسخة 720p الأوضح">'+ICO.dl+'720p أوضح · '+esc(human(sm.p720.size))+'</button>';
    if(off)h+='<button type="button" class="mt-btn ghost" data-act=offdrop data-key="'+esc(v.id)+'" title="امسح النسخة المحفوظة من الجهاز">'+ICO.trash+'امسح الأوفلاين</button>';
    h+='</div>';
    if(off)h+='<div class="mt-off" title="محفوظ على الجهاز من '+esc(dstr(off.at||''))+'">'+ICO.check+'متاح أوفلاين · '+esc(human(off.size))+(off.variant==='720'?' (720p)':' (360p)')+'</div>';
    return h;
  }
  function playBox(v,it){
    return '<div class="mt-play"><video controls playsinline preload="none" data-vid="'+esc(v.id)+'"></video>'+videoActs(v,it)+'</div>';
  }
  function stageCounters(it,si){
    var h='<div class="mt-stages">';
    STAGES.forEach(function(sg,i){
      var dn=stageDoneN(it,i);
      h+='<span class="mt-stg'+(i===si?' on':'')+'" title="'+esc(sg.name)+' — '+ar(dn)+' من '+ar(sg.comps.length)+'">'+esc(sg.name)+' <b>'+ar(dn)+'/'+ar(sg.comps.length)+'</b></span>';
    });
    return h+'</div>';
  }
  var ARMED={};
  function vidOf2(key){return VIDS.filter(function(x){return x.id===key})[0]}
  var PLATN={yt:'يوتيوب'};
  var CHANS=null;
  function loadChans(){
    if(CHANS)return Promise.resolve(CHANS);
    return tok().then(function(t){
      return fetch(W+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.json()});
    }).then(function(j){
      var seen={},out=[];
      ((j&&j.items)||[]).forEach(function(x){if(x&&x.channelId&&!seen[x.channelId]){seen[x.channelId]=1;out.push({id:x.channelId,title:x.channelTitle||x.channelId})}});
      CHANS=out;return out;
    }).catch(function(){CHANS=[];return CHANS});
  }
  function cairoParts(d){
    var f=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    var o={};f.formatToParts(d).forEach(function(x){if(x.type!=='literal')o[x.type]=x.value});return o;
  }
  function cairoToDate(ds,ts){
    var y=+ds.slice(0,4),mo=+ds.slice(5,7),da=+ds.slice(8,10),hh=+ts.slice(0,2),mi=+ts.slice(3,5);
    var target=Date.UTC(y,mo-1,da,hh,mi),guess=target;
    for(var i=0;i<3;i++){
      var p=cairoParts(new Date(guess));
      var cur=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
      var diff=target-cur;
      if(!diff)break;
      guess+=diff;
    }
    return new Date(guess);
  }
  function fmtSched(d){
    try{return new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hour12:true}).format(d)}
    catch(e){return d.toISOString().slice(0,16)}
  }
  function schedAt(it){
    if(!it||!it.sched||!it.sched.at)return null;
    var d=new Date(it.sched.at);return isNaN(d.getTime())?null:d;
  }
  function plu(n,one,two,many){return n===1?one:(n===2?two:(n>=3&&n<=10?many:one))}
  function cdText(ms){
    var m=Math.round(ms/60000);
    if(m<1)return 'أقل من دقيقة';
    if(m<60)return 'فاضل '+ar(m)+' '+plu(m,'دقيقة','دقيقتين','دقايق');
    var h=Math.round(m/60);
    if(h<24)return 'فاضل '+ar(h)+' '+plu(h,'ساعة','ساعتين','ساعات');
    var d=Math.round(h/24);
    return 'فاضل '+ar(d)+' '+plu(d,'يوم','يومين','أيام');
  }
  function schedChip(it){
    var d=schedAt(it);if(!d)return '';
    var ms=d.getTime()-Date.now(),plat=(PLATN[it.sched.platform]||PLATN.yt);
    if(ms<=0)return '<span class="mt-sched late" data-cd="'+esc(d.toISOString())+'" data-late="1">'+ICO.clock+'فات موعده · '+esc(fmtSched(d))+' · '+esc(plat)+'</span>';
    return '<span class="mt-sched" data-cd="'+esc(d.toISOString())+'">'+ICO.clock+esc(plat)+' · '+esc(fmtSched(d))+' · <b>'+esc(cdText(ms))+'</b></span>';
  }
  function secSched(v,it){
    var s=it.sched||{},d=schedAt(it),p=d?cairoParts(d):null;
    var h='<div class="mt-sec"><div class="mg-lbl" style="margin-bottom:6px">موعد النشر</div>';
    h+='<div class="mt-add"><input class="mt-in" type="date" data-sched="date" data-key="'+esc(v.id)+'" value="'+esc(p?(p.year+'-'+p.month+'-'+p.day):'')+'" aria-label="تاريخ النشر">';
    h+='<input class="mt-in" type="time" data-sched="time" data-key="'+esc(v.id)+'" value="'+esc(p?(p.hour+':'+p.minute):'')+'" aria-label="ساعة النشر (بتوقيت القاهرة)">';
    h+='<select class="mt-in" data-sched="platform" data-key="'+esc(v.id)+'" aria-label="المنصة"><option value="yt" selected>يوتيوب</option></select></div>';
    if(CHANS&&CHANS.length>1){
      h+='<div class="mt-add"><select class="mt-in" data-sched="channel" data-key="'+esc(v.id)+'" aria-label="القناة">';
      CHANS.forEach(function(c){h+='<option value="'+esc(c.id)+'"'+((s.channelId||CHANS[0].id)===c.id?' selected':'')+'>'+esc(c.title)+'</option>'});
      h+='</select></div>';
    }
    if(d)h+='<div class="mt-schedrow">'+schedChip(it)+'</div>';
    h+='<div class="mt-add"><button type="button" class="mt-btn" data-act="schedgo" data-key="'+esc(v.id)+'" title="جدول النشر على يوتيوب">'+ICO.clock+'جدول النشر</button></div>';
    h+='<p class="mg-note" style="margin:6px 0 0">الجدولة بتاعة الوركر — الفيديو هيتنشر لوحده في الميعاد.</p>';
    h+='</div>';
    return h;
  }
  /* أداء بعد النشر: بنقرأ فيديوهات القناة من السيرفر ونطابقها بعنوان النشر */
  var MINE=null,MINE_AT=0,MINE_BUSY=false,MINE_TRIED=false;
  function loadMine(cb){
    if(MINE&&Date.now()-MINE_AT<300000){if(cb)cb();return}
    if(MINE_BUSY)return;
    MINE_BUSY=true;
    tok().then(function(t){return fetch(W+'/api/mine',{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.ok?r.json():null}).catch(function(){return null})}).then(function(j){
      MINE_BUSY=false;MINE=(j&&(j.items||j.videos))||[];MINE_AT=Date.now();if(cb)cb();
    }).catch(function(){MINE_BUSY=false;if(cb)cb()});
  }
  function nrmT(s){return String(s==null?'':s).replace(/[\u064B-\u0652\u0640]/g,'').replace(/[\u0625\u0623\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/[^\u0600-\u06FF0-9A-Za-z ]/g,' ').replace(/\s+/g,' ').trim().toLowerCase()}
  function matchMine(it){
    if(!MINE||!MINE.length)return null;
    var want=nrmT((it.pub&&it.pub.title)||it.name||'');if(!want)return null;
    var best=null,bs=0;
    MINE.forEach(function(m){
      var have=nrmT(m.title||'');if(!have)return;
      if(have===want){if(bs<1){bs=1;best=m}return}
      if(have.indexOf(want)>=0||want.indexOf(have)>=0){if(bs<0.9){bs=0.9;best=m}return}
      var a=want.split(' '),b=have.split(' '),hit=0;
      a.forEach(function(w){if(w.length>2&&b.indexOf(w)>=0)hit++});
      var sc=a.length?hit/a.length:0;
      if(sc>=0.6&&sc>bs){bs=sc;best=m}
    });
    return bs>=0.6?best:null;
  }
  function renderReminders(){ /* اتشالت */ }
  function scheduleJob(v,it,when){
    var ch=(it.sched&&it.sched.channelId)||(CHANS&&CHANS[0]?CHANS[0].id:'');
    if(!ch)return Promise.reject(new Error('مفيش قناة يوتيوب متصلة'));
    return tok().then(function(t){
      return fetch(W+'/api/schedule',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify({
        libraryUrl:mediaUrl(v),channelId:ch,title:(it.pub&&it.pub.title)||it.name||'',description:(it.pub&&it.pub.desc)||'',privacyStatus:'public',when:when.toISOString()
      })}).then(function(r){return r.json().then(function(j){j.__status=r.status;return j})});
    });
  }

  function card(v){
    var it=ST.items[v.id]||seedItem({},v.id);
    var si=stOf(it),S=STAGES[si];
    var n=doneCount(it),total=COMPS.length;
    var days=it.since?Math.floor((Date.now()-new Date(it.since).getTime())/86400000):0;
    var stale=(si<3&&days>=3);
    if(!offLoaded){offLoaded=true;idbAll().then(function(rows){rows.forEach(function(r){if(r&&r.key)OFFMAP[r.key]={at:r.at,size:r.size,variant:r.variant||'360'}});if(rows.length)renderAll()})}
    var h='<article class="mt-card" data-key="'+esc(v.id)+'">';
    h+='<div class="mt-h"><div><h4 class="mt-name">'+esc(it.name||v.title||v.file)+'</h4>';
    h+='<div class="mt-meta">'+esc(mb(v.sizeBytes))+' · '+esc(dstr(v.uploadedAt))+'</div>';
    if(stale)h+='<div class="mt-stale" title="الفيديو واقف في نفس المرحلة من '+ar(days)+' يوم">واقف '+ar(days)+' يوم في «'+esc(S.name)+'»</div>';
    h+='</div><span class="mt-chip '+S.cls+'" title="المرحلة الحالية: '+esc(S.name)+'">'+(STAGE_ICO[S.name]||'')+esc(S.name)+'</span></div>';
    h+=stageCounters(it,si);
    var sc0=schedChip(it);if(sc0)h+='<div class="mt-schedrow">'+sc0+'</div>';
    var pm=matchMine(it),pf=it.perf||{};
    var pv=pm?(pm.videoId||pm.id||''):'';
    h+='<div class="mt-perf">'+
      (pm?'<span>من يوتيوب: <b>'+ar(pm.views||0)+'</b> مشاهدة · <b>'+ar(pm.likes||0)+'</b> لايك</span>'+(pv?'<a href="https://www.youtube.com/watch?v='+esc(pv)+'" target="_blank" rel="noopener">شوف الفيديو</a>':''):'<span>أداء بعد النشر (إنت اللي بتكتبه)</span>')+
      '<label style="display:flex;align-items:center;gap:5px">مشاهدات<input class="mt-in sm" type="number" min="0" inputmode="numeric" data-perf="v" data-key="'+esc(v.id)+'" value="'+esc(pf.v==null?'':pf.v)+'" aria-label="مشاهدات"></label>'+
      '<label style="display:flex;align-items:center;gap:5px">لايكات<input class="mt-in sm" type="number" min="0" inputmode="numeric" data-perf="l" data-key="'+esc(v.id)+'" value="'+esc(pf.l==null?'':pf.l)+'" aria-label="لايكات"></label>'+
      (pf.at?'<span>آخر تحديث '+esc(new Date(pf.at).toLocaleDateString('ar-EG'))+'</span>':'')+
    '</div>';
    h+='<div class="mt-prog"><div class="mt-bar" title="'+ar(n)+' من '+ar(total)+' مكونات خلصت"><i style="width:'+Math.round(n/total*100)+'%"></i></div><span class="mt-pct">'+ar(n)+' من '+ar(total)+'</span></div>';
    h+=v.draft?'<div class="mt-perf"><span>فيديو جديد — لسه مفيش ملف مرفوع. اكتب السكربت وكمّل المراحل، وارفع الملف لما تجهز.</span></div>':playBox(v,it);
    h+='<div class="mt-sec"><button type="button" class="mt-btn" data-act="openstage" data-key="'+esc(v.id)+'" title="افتح صفحة مرحلة «'+esc(S.name)+'»">افتح صفحة المرحلة · '+esc(S.name)+' '+ICO.arrow+'</button></div>';
    h+='</article>';
    return h;
  }
  function stageCard(v){
    var it=ST.items[v.id]||seedItem({},v.id);
    var si=stOf(it),S=STAGES[si];
    var dn=stageDoneN(it,si),tot=S.comps.length;
    var h='<article class="mt-card" data-key="'+esc(v.id)+'">';
    h+='<div class="mt-h"><div><h4 class="mt-name">'+esc(it.name||v.title||v.file)+'</h4>';
    h+='<div class="mt-meta">'+esc(mb(v.sizeBytes))+' · '+esc(dstr(v.uploadedAt))+'</div></div>';
    h+='<span class="mt-chip '+S.cls+'" title="المرحلة: '+esc(S.name)+'">'+(STAGE_ICO[S.name]||'')+esc(S.name)+'</span></div>';
    h+='<div class="mt-prog"><div class="mt-bar" title="'+ar(dn)+' من '+ar(tot)+' في مرحلة '+esc(S.name)+'"><i style="width:'+Math.round(dn/tot*100)+'%"></i></div><span class="mt-pct">'+ar(dn)+' من '+ar(tot)+'</span></div>';
    h+=playBox(v,it);
    h+=compRows(v,it,S.comps);
    if(S.id==='prod'){h+=secSources(v,it);h+=secReq(v,it)}
    if(S.id==='edit'){h+=secTimer(v,it);h+=secTc(v,it);h+=secVers(v,it)}
    if(S.id==='exit'){h+=secTc(v,it)}
    if(S.id==='ready'){h+=secPublish(v,it);h+=secSched(v,it);h+=secExports(v,it);h+=secArchive(v,it)}
    if(S.next)h+='<div class="mt-sec"><div class="mt-acts"><button type="button" class="mt-btn" data-act="adv" data-key="'+esc(v.id)+'" title="علّم مكونات المرحلة كمكتملة وانقل الفيديو لمرحلة «'+esc(S.next)+'»">'+ICO.check+'خلّص المرحلة → '+esc(S.next)+'</button></div></div>';
    h+='</article>';
    return h;
  }
  function renderStage(){
    if(!VIDS)return;
    var all=active(),byStage=[[],[],[],[]];
    all.forEach(function(v){var it=ST.items[v.id];if(it)byStage[stOf(it)].push(v)});
    STAGES.forEach(function(S,si){
      var host=el(S.list);if(!host)return;
      var list=byStage[si];
      if(list.length){host.innerHTML=list.map(stageCard).join('');return}
      var h='<p class="mt-empty">مفيش فيديو في مرحلة «'+esc(S.name)+'» دلوقتي.</p>';
      var other='';
      STAGES.forEach(function(sg,i){if(i!==si&&byStage[i].length)other+='<button type="button" class="mt-f" data-act="openstage2" data-si="'+i+'" title="افتح صفحة '+esc(sg.name)+' — '+ar(byStage[i].length)+' فيديو">'+esc(sg.name)+' <span class="mt-fc">'+ar(byStage[i].length)+'</span></button>'});
      if(other)h+='<div class="mt-filters" style="margin-top:10px">'+other+'</div>';
      host.innerHTML=h;
    });
  }
  function renderStageBar(){
    var host=el('mtStageBar');if(!host||!VIDS)return;
    var A=active(),h='';
    STAGES.forEach(function(S,si){
      var c=A.filter(function(v){var it=ST.items[v.id];return it&&stOf(it)===si}).length;
      h+='<button type="button" class="mt-f" data-act="openstage2" data-si="'+si+'" title="افتح صفحة '+esc(S.name)+' — '+ar(c)+' فيديو">'+esc(S.name)+' <span class="mt-fc">'+ar(c)+'</span></button>';
    });
    host.innerHTML=h;
  }
  /* ------- شريط المراحل + زرار المرحلة اللي بعدها ------- */
  var RAIL=[['montage','اللوحة',''],['mtprod','١ إنتاج','prod'],['mtvo','٢ تعليق صوتي','vo'],['mtscene','٣ مشاهد','scenes'],['mtmusic','٤ موسيقى','music'],['mtedit','٥ مونتاج','edit'],['mtexit','٦ إخراج','exit'],['mtready','٧ جاهز للنشر','ready']];
  var STAGE_COMPS={prod:['script','vo','scenes','music'],edit:['edit'],exit:['exit'],ready:['ready']};
  function pkOf(k){try{var o=JSON.parse(localStorage.getItem('mouhub.pick.v1')||'{}');return o[k]||''}catch(e){return ''}}
  function railItem(k){
    var id=pkOf(k||'prod');if(id&&ST.items[id])return ST.items[id];
    var a=active();if(!a.length)return null;
    var id2=pkOf('prod');if(id2&&ST.items[id2])return ST.items[id2];
    return ST.items[a[0].id]||null;
  }
  function buildRails(){
    for(var i=0;i<MT_VIEWS.length;i++){
      var vid=MT_VIEWS[i],hv=document.getElementById(vid);if(!hv)continue;
      if(!hv.querySelector('.mt-rail')){
        var d=document.createElement('div');d.className='mt-rail';d.id='mtRail-'+vid;
        var f=hv.firstElementChild;while(f&&f.tagName==='STYLE')f=f.nextElementSibling;
        if(f)hv.insertBefore(d,f);else hv.appendChild(d);
      }
      var fk=vid.replace(/^hv-/,'');
      if(fk!=='montage'&&!document.getElementById('mtFoot-'+fk)){
        var ft=document.createElement('div');ft.className='mt-navfoot';ft.id='mtFoot-'+fk;hv.appendChild(ft);
      }
    }
  }
  var CVIEW={script:'mtprod',vo:'mtvo',scenes:'mtscene',music:'mtmusic',edit:'mtedit',exit:'mtexit',ready:'mtready'};
  var CORD=['script','vo','scenes','music','edit','exit','ready'];
  var CNAME={script:'١ إنتاج — اكتب السكربت',vo:'٢ تعليق صوتي',scenes:'٣ مشاهد',music:'٤ موسيقى وصوت',edit:'٥ مونتاج',exit:'٦ إخراج',ready:'٧ جاهز للنشر'};
  var CHELP={
    script:'اكتب السكربت هنا (فيه قوالب جاهزة)، وبعدها ارفع التعليق الصوتي والمشاهد والموسيقى من صفحاتهم.',
    vo:'ارفع التعليق الصوتي أو سجّله من الميكروفون، وقارن مدته بمدة السكربت.',
    scenes:'ارفع صور أو مقاطع المشاهد، رتّبها، وحدّد مدة كل مشهد.',
    music:'ارفع الموسيقى أو حط لينك، وسجّل الترخيص ومستوى الصوت.',
    edit:'اعمل المونتاج بره ونزّل الفيديو، وبعد ما تخلص علّم المونتاج هنا.',
    exit:'راجع الفيديو، سجّل الملاحظات على التايم كود، واعتمده.',
    ready:'جهّز العنوان والوصف والتاجات، علّم الشيك ليست، وبعدها جدول النشر.'
  };
  function nextComp(it){
    for(var i=0;i<CORD.length;i++){var c=CORD[i];if(!(it.comps&&it.comps[c]&&it.comps[c].d))return c}
    return 'ready';
  }
  function renderStart(){
    var h=el('mtStart');if(!h)return;
    var it=railItem('prod');
    if(!it){
      h.innerHTML='<div class="k">ابدأ من هنا</div><h4>مفيش فيديو شغال</h4>'+
        '<p>اكتب اسم الفيديو واضغط «فيديو جديد» — هتفتح على السكربت على طول، ومش لازم ترفع الفيديو الأول.</p>'+
        '<input class="st-in" id="mtNewName" placeholder="اسم الفيديو الجديد" aria-label="اسم الفيديو الجديد" style="margin-bottom:8px">'+
        '<button type="button" class="new" data-mtnew="1">+ فيديو جديد</button>';
      return;
    }
    var c=nextComp(it),idx=CORD.indexOf(c)+1;
    h.innerHTML='<div class="k">ابدأ من هنا</div>'+
      '<div class="step">المرحلة '+ar(idx)+' من '+ar(7)+' · '+esc(it.name||'')+'</div>'+
      '<h4>'+esc(CNAME[c])+'</h4>'+
      '<p>'+esc(CHELP[c])+'</p>'+
      '<button type="button" class="go" data-mtgo="'+CVIEW[c]+'">افتح المرحلة '+ar(idx)+' ←</button>'+
      '<input class="st-in" id="mtNewName" placeholder="اسم فيديو جديد" aria-label="اسم فيديو جديد" style="margin-top:8px">'+
      '<button type="button" class="sub" data-mtnew="1">+ فيديو جديد</button>';
  }
  function paintRail(){
   try{
    buildRails();
    var it=railItem('prod');
    for(var j=0;j<RAIL.length;j++){
      var r=document.getElementById('mtRail-'+MT_VIEWS[j]);
      if(!r)continue;
      var posTxt=(j===0)?'كل الفيديوهات':('المرحلة '+ar(j)+' من '+ar(7)+' · '+String(RAIL[j][1]).replace(/^[٠-٩]+\s*/,''));
      var chips=RAIL.map(function(s2,x){
        var cls=x===j?'on':'';
        if(!cls&&s2[2]&&it&&STAGE_COMPS[s2[2]]){
          var ok=STAGE_COMPS[s2[2]].every(function(c){return it.comps&&it.comps[c]&&it.comps[c].d});
          if(ok)cls='done';
        }
        return '<button type="button" class="'+cls+'" data-mtgo="'+s2[0]+'">'+(cls==='done'?'✓ ':'')+s2[1]+'</button>';
      }).join('');
      r.innerHTML='<p class="mt-pos">'+esc(posTxt)+'</p>'+chips;
    }
    for(var m=1;m<RAIL.length;m++){
      var ft2=document.getElementById('mtFoot-'+RAIL[m][0]);if(!ft2)continue;
      var nx=RAIL[m+1]||['montage','اللوحة',''];
      var lbl=(m+1<RAIL.length)?('خلصت، المرحلة اللي بعدها: '+nx[1]):'خلصت — ارجع للوحة المونتاج';
      var miss=[],cmp=STAGE_COMPS[RAIL[m][2]]||[],it2=railItem(RAIL[m][2]);
      if(it2)cmp.forEach(function(c){if(!(it2.comps&&it2.comps[c]&&it2.comps[c].d))miss.push((COMPS.filter(function(x){return x[0]===c})[0]||[c,c])[1])});
      ft2.innerHTML='<button type="button" class="mt-next" data-mtgo="'+nx[0]+'">'+esc(lbl)+' ←</button>'+
        '<button type="button" class="mt-prev" data-mtgo="'+RAIL[m-1][0]+'">→ المرحلة اللي قبلها: '+esc(RAIL[m-1][1])+'</button>'+
        (miss.length?'<p class="mt-navhint">فاضل في المرحلة دي: '+esc(miss.join('، '))+'</p>':'');
    }
   }catch(err){try{console.error('paintRail: '+((err&&err.message)||err))}catch(e2){}}
  }
  function renderAll(){render();renderStage();renderStageBar();renderReminders();paintRail()}

  function updateCard(key){renderAll()}

  function render(){
    var host=el('mtList');if(!host||!VIDS)return;
    var A=active();
    var counts={all:A.length,need:0,ready:0};
    A.forEach(function(v){var it=ST.items[v.id];var n=it?doneCount(it):0;if(n===COMPS.length)counts.ready++;else counts.need++});
    if(el('mtcAll'))el('mtcAll').textContent=ar(counts.all);
    if(el('mtcNeed'))el('mtcNeed').textContent=ar(counts.need);
    if(el('mtcReady'))el('mtcReady').textContent=ar(counts.ready);
    var list=A.filter(function(v){
      if(FILTER==='all')return true;
      var it=ST.items[v.id];var n=it?doneCount(it):0;
      return FILTER==='ready'?n===COMPS.length:n<COMPS.length;
    });
    if(!list.length){host.innerHTML='<p class="mt-empty">مفيش فيديو في الفلتر ده.</p>'}
    else host.innerHTML=list.map(card).join('');
    renderStageBar();renderReminders();
    renderArchive();renderAvg();renderStart();
    if(!MINE_TRIED&&!MINE){MINE_TRIED=true;loadMine(function(){render()})}
    if(needSave){needSave=false;save()}
  }

  function renderAssets(){
    var host=el('mtAssets');if(!host)return;
    var A=ST.assets||[];
    if(el('mtcAssets'))el('mtcAssets').textContent=ar(A.length);
    if(!A.length){host.innerHTML='<p class="mg-note" style="margin:8px 0 0">مفيش أصول لسه — ارفع صورة أو فيديو أو صوت من جهازك.</p>';return}
    var bad=A.filter(function(a){return !a.license}).length;
    host.innerHTML=(bad?'<p class="mt-stale" style="margin:8px 0 0" title="فيه أصول من غير ترخيص">'+ar(bad)+' أصل مش موثق (من غير ترخيص)</p>':'')+A.map(function(a,i){
      var kind=a.kind||'ملف';
      var media='';
      if(kind==='صورة')media='<img class="mt-thumb" data-asrc="'+i+'" alt="" title="معاينة الصورة">';
      else if(kind==='صوت')media='<audio class="mt-aud" controls preload="none" data-asrc="'+i+'" title="اسمع الأصل"></audio>';
      return '<div class="mt-asset">'+media+'<span class="mt-akind">'+esc(kind)+'</span><span class="mt-aname" title="'+esc(a.name)+'">'+esc(a.name)+(a.license?' · '+esc(a.license):' · <span class="mt-bad">من غير ترخيص</span>')+'</span>'+
        (a.url?'<button type="button" class="mt-x" data-act="acopy" data-i="'+i+'" title="انسخ رابط الأصل">'+ICO.link+'الرابط</button>':'')+
        '<button type="button" class="mt-x" data-act="adel" data-i="'+i+'" title="امسح الأصل من المكتبة">'+ICO.trash+'مسح</button></div>';
    }).join('');
    A.forEach(function(a,i){
      if(!a.url)return;
      var kind=a.kind||'';
      if(kind!=='صورة'&&kind!=='صوت')return;
      var node=host.querySelector('[data-asrc="'+i+'"]');if(!node)return;
      tok().then(function(t){return fetch(W+a.url,{cache:'no-store',headers:{'x-mou-tv-session':t}})}).then(function(r){return r.ok?r.blob():null}).then(function(b){
        if(!b)return;var u=URL.createObjectURL(b);
        if(node.tagName==='IMG'){node.src=u}else{node.src=u}
      }).catch(function(){});
    });
  }

  function blobFor(key,url){
    if(BLOBS[key])return Promise.resolve(BLOBS[key]);
    return tok().then(function(t){
      return fetch(W+url,{cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){
        if(!r.ok)throw new Error('HTTP '+r.status);
        return r.blob();
      }).then(function(b){
        if(!b||!b.size)throw new Error('ملف فاضي');
        BLOBS[key]=URL.createObjectURL(b);
        return BLOBS[key];
      });
    });
  }
  function vidOf(key){
    var all=document.querySelectorAll('video[data-vid="'+key+'"]'),first=null;
    for(var i=0;i<all.length;i++){if(all[i].offsetParent!==null)return all[i];if(!first)first=all[i]}
    return first;
  }

  function onClick(e){
    var t=e.target.closest?e.target.closest('[data-act],[data-mtf]'):null;
    if(!t)return;
    var f=t.getAttribute('data-mtf');
    if(f){FILTER=f;document.querySelectorAll('[data-mtf]').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-mtf')===f)});render();return}
    var act=t.getAttribute('data-act'),key=t.getAttribute('data-key'),it=key?ST.items[key]:null;
    if(act==='schedgo'){
      if(!it)return;
      var sd2=schedAt(it);
      if(!sd2){msg('حدد التاريخ والساعة الأول.',false);return}
      if(!ARMED[key]){
        ARMED[key]=1;renderAll();
        msg('متأكد؟ اضغط «جدول النشر» تاني عشان نجدول «'+(it.name||'')+'» على يوتيوب يوم '+fmtSched(sd2)+' بتوقيت القاهرة.',true);
        return;
      }
      delete ARMED[key];
      var btn=t;btn.disabled=true;
      loadChans().then(function(){
        return scheduleJob(vidOf2(key),it,sd2);
      }).then(function(j){
        btn.disabled=false;
        if(j&&(j.state==='ok'||j.ok)){
          it.sched.jobId=(j.job&&j.job.id)||null;it.sched.status='scheduled';save();renderAll();
          msg('اتجدول على يوتيوب ✓ '+fmtSched(sd2)+' — الوركر هينشر لوحده في الميعاد.',true);
        }else{
          msg('الجدولة اترفضت: '+((j&&j.reason)||('كود '+(j&&j.__status))),false);
        }
      }).catch(function(err){btn.disabled=false;msg('مش قادر أجدول: '+((err&&err.message)||'خطأ'),false)});
      return;
    }
    if(act==='openstage'){if(it)setView(STAGES[stOf(it)].view);return}
    if(act==='openstage2'){setView(STAGES[+t.getAttribute('data-si')].view);return}
    if(act==='adv'){
      if(!it)return;
      var si2=stOf(it),S2=STAGES[si2];
      S2.comps.forEach(function(c){if(it.comps[c])it.comps[c].d=1});
      if(si2<3){it.st=si2+1;it.since=new Date().toISOString();save();renderAll();msg('اتنقل لمرحلة «'+STAGES[si2+1].name+'» ✓',true)}
      else{save();renderAll();msg('المرحلة خلصت ✓',true)}
      return;
    }
    if(act==='play'){
      var v=vidOf(key);if(!v)return;
      if(v.getAttribute('data-loaded')==='1'){v.play();return}
      t.disabled=true;
      loadVideo(key).then(function(bb){
        if(!bb||!bb.size)throw new Error('ملف فاضي');
        BLOBS[key]=URL.createObjectURL(bb);
        v.src=BLOBS[key];v.setAttribute('data-loaded','1');v.play();t.textContent='إعادة التشغيل';
      }).catch(function(err){msg('مش قادر أحمّل الفيديو ('+(err&&err.message||'خطأ')+') — لو حابب يشتغل من غير نت، اضغط «نزّل للاستخدام أوفلاين».',false)}).then(function(){t.disabled=false});
      return;
    }
    if(act==='dl'){
      var itm=VIDS.filter(function(x){return x.id===key})[0];if(!itm)return;
      t.disabled=true;
      loadVideo(key).then(function(bb){
        var u=URL.createObjectURL(bb);
        var a=document.createElement('a');a.href=u;a.download=(it&&it.name?it.name:itm.file||'video')+'.mp4';document.body.appendChild(a);a.click();a.remove();
      }).catch(function(err){msg('مش قادر أنزّل الملف ('+(err&&err.message||'خطأ')+').',false)}).then(function(){t.disabled=false});
      return;
    }
    if(act==='acopy'){
      var a2=ST.assets[+t.getAttribute('data-i')];if(!a2)return;
      var full=a2.url&&a2.url.indexOf('http')===0?a2.url:W+a2.url;
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(full).then(function(){msg('الرابط اتنسخ ✓',true)}).catch(function(){msg(full,true)})}else{msg(full,true)}
      return;
    }
    if(act==='adel'){
      var ai=+t.getAttribute('data-i'),aa=ST.assets[ai];if(!aa)return;
      var drop=function(){ST.assets.splice(ai,1);save();renderAssets();msg('الأصل اتمسح ✓',true)};
      if(!aa.id){drop();return}
      withRetry(function(){return deleteAssetOnce(aa.id)}).then(function(){drop()}).catch(function(err){
        msg(err&&err.server?(err.message||'مسح الأصل فشل على السيرفر.'):'مسح الأصل فشل — مش قادر أوصل للسيرفر.',false);
      });
      return;
    }
    if(!it)return;
    if(act==='tog'){
      var c=t.getAttribute('data-c');
      var turningOn=!it.comps[c].d;
      if(c==='ready'&&turningOn&&!(it.comps.script.d&&it.comps.vo.d&&it.comps.scenes.d)){msg('مش هينفع «جاهز للنشر» قبل السكربت والتعليق الصوتي والمشاهد.',false);return}
      it.comps[c].d=it.comps[c].d?0:1;
      save();updateCard(key);return;
    }
    if(act==='tcadd'){
      var ti=document.querySelector('[data-tct="'+key+'"]'),ni=document.querySelector('[data-tcn="'+key+'"]');
      var note=ni?ni.value.trim():'';if(!note){msg('اكتب الملاحظة الأول.',false);return}
      var tv=ti&&ti.value.trim()!==''?parseFloat(ti.value):null;
      if(tv==null){var vv=vidOf(key);tv=(vv&&isFinite(vv.currentTime))?vv.currentTime:0}
      if(!isFinite(tv)||tv<0)tv=0;
      it.tc.push({t:Math.round(tv*10)/10,n:note});it.tc.sort(function(a,b){return a.t-b.t});
      if(ti)ti.value='';if(ni)ni.value='';
      save();render();msg('الملاحظة اتسجلت عند '+mmss(tv)+' ✓',true);return;
    }
    if(act==='seek'){
      var v2=vidOf(key),sec=parseFloat(t.getAttribute('data-t'))||0;
      if(!v2)return;
      var go=function(){v2.currentTime=sec;v2.play()};
      if(v2.getAttribute('data-loaded')==='1'){go();return}
      loadVideo(key).then(function(bb){BLOBS[key]=URL.createObjectURL(bb);v2.src=BLOBS[key];v2.setAttribute('data-loaded','1');go()}).catch(function(){msg('مش قادر أحمّل الفيديو — نزّله للاستخدام أوفلاين الأول.',false)});
      return;
    }
    if(act==='tcdel'){it.tc.splice(+t.getAttribute('data-i'),1);save();render();return}
    if(act==='vadd'){
      var sel=document.querySelector('[data-vsel="'+key+'"]');
      it.vers.push({n:sel?sel.value:'نسخة أولى',by:'مو',at:new Date().toISOString()});
      save();render();msg('النسخة اتسجلت ✓',true);return;
    }
    if(act==='vdel'){it.vers.splice(+t.getAttribute('data-i'),1);save();render();return}

  }

  function onChange(e){
    var t=e.target;if(!t||!t.getAttribute)return;
    var act=t.getAttribute('data-act');
    if(act==='note'){
      var key=t.getAttribute('data-key'),c=t.getAttribute('data-c'),it=ST.items[key];if(!it)return;
      it.comps[c].n=t.value.trim();save();return;
    }
    var sd=t.getAttribute('data-sched');
    if(sd){
      var ks=t.getAttribute('data-key'),is=ST.items[ks];if(!is)return;
      is.sched=is.sched||{};
      if(sd==='platform'){is.sched.platform=t.value;save();renderAll();return}
      if(sd==='channel'){is.sched.channelId=t.value;save();return}
      var dv=(document.querySelector('[data-sched="date"][data-key="'+ks+'"]')||{}).value||'';
      var tv=(document.querySelector('[data-sched="time"][data-key="'+ks+'"]')||{}).value||'';
      if(!dv||!tv){msg('حدد التاريخ والساعة كاملين.',false);return}
      var dd=cairoToDate(dv,tv);
      if(isNaN(dd.getTime())){msg('التاريخ مش مفهوم.',false);return}
      is.sched.at=dd.toISOString();save();renderAll();
      msg('الموعد اتسجل: '+fmtSched(dd)+' (القاهرة)',true);
      return;
    }
    var f=t.getAttribute('data-f');
    if(f){
      var k2=t.getAttribute('data-key'),i2=ST.items[k2];if(!i2)return;
      i2[f]=t.value;save();
      if(f==='who'||f==='due')msg('اتحفظ ✓',true);
      return;
    }
  }

  var MT_VIEWS=['hv-montage','hv-mtprod','hv-mtvo','hv-mtscene','hv-mtmusic','hv-mtedit','hv-mtexit','hv-mtready'];
  function mtIn(e){
    for(var i=0;i<MT_VIEWS.length;i++){var n=el(MT_VIEWS[i]);if(n&&n.contains(e.target))return true}
    return false;
  }
  document.addEventListener('click',function(e){if(mtIn(e))onClick(e)});
  document.addEventListener('change',function(e){if(mtIn(e))onChange(e)});

  document.addEventListener('click',function(e){
    if(!mtIn(e))return;
    var t=e.target.closest?e.target.closest('[data-act]'):null;if(!t)return;
    var act=t.getAttribute('data-act'),key=t.getAttribute('data-key'),it=key?ST.items[key]:null;
    if(act==='srcadd'){
      if(!it)return;
      var n=(document.querySelector('[data-srcn="'+key+'"]')||{}).value||'';
      var u=(document.querySelector('[data-srcu="'+key+'"]')||{}).value||'';
      var l=(document.querySelector('[data-srcl="'+key+'"]')||{}).value||'';
      if(!n.trim()&&!u.trim()){msg('اكتب اسم المصدر أو لينكه الأول.',false);return}
      it.sources.push({name:n.trim()||u.trim(),url:u.trim(),license:l.trim()});
      save();renderAll();msg('المصدر اتضاف ✓',true);return;
    }
    if(act==='srcdel'){if(!it)return;it.sources.splice(+t.getAttribute('data-i'),1);save();renderAll();return}
    if(act==='exp'){if(!it)return;var pp=t.getAttribute('data-p');it.exports[pp]=it.exports[pp]?0:1;save();renderAll();return}
    if(act==='offline'){var vv=VIDS.filter(function(x){return x.id===key})[0];if(vv)saveOffline(key,vv,t.getAttribute('data-v')||'360');return}
    if(act==='offdrop'){var vv2=VIDS.filter(function(x){return x.id===key})[0];if(vv2)dropOffline(key,vv2);return}
    if(act==='tstart'){if(!it)return;it.timer.startedAt=new Date().toISOString();save();renderAll();msg('العدّاد شغال ✓',true);return}
    if(act==='tstop'){
      if(!it)return;
      if(it.timer.startedAt){it.timer.total=(it.timer.total||0)+Math.max(0,Math.round((Date.now()-new Date(it.timer.startedAt).getTime())/1000));it.timer.startedAt=null}
      save();renderAll();msg('العدّاد وقف — الوقت اتسجل ✓',true);return;
    }
    if(act==='arch'){
      if(!it)return;
      var link=(document.querySelector('[data-arclink="'+key+'"]')||{}).value||'';
      if(!link.trim()){msg('حط لينك النشر الأول عشان ينتقل للأرشيف.',false);return}
      ST.archived=ST.archived||[];
      ST.archived.push({key:key,name:it.name||key,link:link.trim(),at:new Date().toISOString()});
      save();renderAll();msg('الفيديو انتقل للأرشيف ✓',true);return;
    }
    if(act==='unarch'){(ST.archived||[]).splice(+t.getAttribute('data-i'),1);save();renderAll();msg('رجع للشغل ✓',true);return}
  });
  function pubSave(e){
    if(!mtIn(e))return;
    var f=e.target.getAttribute&&e.target.getAttribute('data-pub');if(!f)return;
    var key=e.target.getAttribute('data-key'),it=ST.items[key];if(!it)return;
    it.pub=it.pub||{};it.pub[f]=e.target.value;save();
  }
  document.addEventListener('input',function(e){
    var p=e.target&&e.target.getAttribute&&e.target.getAttribute('data-perf');
    if(p){
      var kk=e.target.getAttribute('data-key'),itp=ST.items[kk];
      if(itp){itp.perf=itp.perf||{};itp.perf[p]=e.target.value===''?null:(+e.target.value||0);itp.perf.at=Date.now();save();}
      return;
    }
    if(e.target&&e.target.getAttribute&&e.target.getAttribute('data-pub'))pubSave(e);
  });
  document.addEventListener('change',function(e){if(e.target&&e.target.getAttribute&&e.target.getAttribute('data-pub'))pubSave(e)});

  document.addEventListener('hub:montage',function(){if(!booted){loadAll().then(function(){refreshOff()})}else{refreshOff()}});
  document.addEventListener('hub:mtstage',function(){
    var go=function(){refreshOff();renderStage()};
    if(!booted){loadAll().then(go)}else{go()}
    loadChans().then(function(){renderStage()});
  });

  /* لينك مباشر للصفحة: /#montage يفتح المونتاج على طول */
  function openHash(){
    var h=(location.hash||'').replace(/^#/,'');
    if(!h)return;
    var b=document.querySelector('.navItem[data-view="'+h+'"]')||document.querySelector('[data-view="'+h+'"]');
    if(b)b.click();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',openHash);else setTimeout(openHash,60);
  setTimeout(function(){
    for(var i=0;i<MT_VIEWS.length;i++){var hv=el(MT_VIEWS[i]);if(hv&&hv.classList.contains('on')&&!booted){loadAll();break}}
  },900);
  window.addEventListener('hashchange',openHash);

  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest?e.target.closest('#mtAssetAdd,#mtAssetUp'):null;
    if(!t)return;
    if(t.id==='mtAssetAdd'){
      var nm=(el('mtAssetName')||{}).value||'',url=(el('mtAssetUrl')||{}).value||'';
      url=url.trim();
      if(!url){msg('حط رابط الأصل الأول.',false);return}
      if(!/^https?:\/\//i.test(url)){msg('الرابط لازم يبدأ بـ http.',false);return}
      var kind=/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url)?'صورة':(/\.(mp3|wav|m4a|aac|ogg)(\?|$)/i.test(url)?'صوت':(/\.(mp4|mov|webm)(\?|$)/i.test(url)?'فيديو':'رابط'));
      var lic2=((el('mtAssetLic')||{}).value||'').trim();
      ST.assets.push({name:nm.trim()||url.split('/').pop()||'أصل',kind:kind,url:url,license:lic2,at:new Date().toISOString()});
      if(el('mtAssetName'))el('mtAssetName').value='';if(el('mtAssetUrl'))el('mtAssetUrl').value='';
      save();renderAssets();msg('الأصل اتضاف ✓',true);return;
    }
    if(t.id==='mtAssetUp'){var fi=el('mtAssetFile');if(fi)fi.click();return}
  });
  document.addEventListener('change',function(e){
    if(!e.target||e.target.id!=='mtAssetFile')return;
    var f=e.target.files&&e.target.files[0];if(!f)return;
    var nm=((el('mtAssetName')||{}).value||'').trim()||f.name.replace(/\.[^.]+$/,'');
    var lic=((el('mtAssetLic')||{}).value||'').trim();
    msg('بنرفع الأصل… 0%',true);
    tok().then(function(t){
      return withRetry(function(){return uploadAssetOnce(f,t)});
    }).then(function(j){
      var km={video:'فيديو',image:'صورة',audio:'صوت'};
      ST.assets.push({id:j.item.id,name:nm,kind:km[j.item.kind]||'ملف',url:j.item.url,size:j.sizeBytes,license:lic,at:new Date().toISOString()});
      save();renderAssets();msg('الأصل اترفع ✓',true);
    }).catch(function(err){
      msg(err&&err.server?(err.message||'الرفع فشل.'):'الرفع فشل — مش قادر أوصل للسيرفر.',false);
    });
    e.target.value='';
  });
})();

;

/* أدوات المراحل: كل صفحة فيها أدواتها بس — سكربت، تعليق صوتي، مشاهد، موسيقى، اعتماد الإخراج.
   كل أداة بتعدّل الفيديو المختار وبتسجّل من خلال نفس طابور الحفظ المتجمّع. */
(function () {
  'use strict';
  var PICKK = 'mouhub.pick.v1', LIBK = 'mouhub.scripts.v1';
  var PICK = {}; try { PICK = JSON.parse(localStorage.getItem(PICKK) || '{}') || {}; } catch (e) { PICK = {}; }
  function pickSave() { try { localStorage.setItem(PICKK, JSON.stringify(PICK)); } catch (e) {} }
  function mt() { return window.MOU_MT || null; }
  function items() { var m = mt(); var s2 = m && m.st(); return (s2 && s2.items) || {}; }
  function vids() { var m = mt(); return (m && m.vids()) || []; }
  function cur(k) { var v = vids(); if (!v.length) return null; for (var i = 0; i < v.length; i++) if (v[i].id === PICK[k]) return v[i]; return v[0]; }
  function itemFor(k) {
    var v = cur(k); if (!v) return null;
    var all = items();
    if (!all[v.id]) {
      all[v.id] = { id: v.id, name: v.name || v.file || v.id, comps: {}, tc: [], vers: [], sources: [], exports: {}, pub: {}, timer: { total: 0, startedAt: null }, tools: {} };
    }
    return all[v.id];
  }
  function T(it) { if (!it) return {}; if (!it.tools) it.tools = {}; return it.tools; }
  function save() { var m = mt(); if (!m) return; try { autoComps(); } catch (e) {} try { refreshStrips(); } catch (e2) {} m.save(); }
  function autoComps() {
    var its = items();
    Object.keys(its).forEach(function (k) {
      var it = its[k]; if (!it) return;
      it.comps = it.comps || {};
      var set = function (c, on) { if (!it.comps[c]) it.comps[c] = { d: 0, n: '' }; if (on && !it.comps[c].d) it.comps[c].d = 1; };
      var t = it.tools || {};
      if (t.script && String(t.script.text || '').trim().length > 10) set('script', 1);
      if (t.vo && (t.vo.dur > 0 || t.vo.name)) set('vo', 1);
      if (t.scenes && t.scenes.length) set('scenes', 1);
      if (t.music && (t.music.name || t.music.url)) set('music', 1);
      if (t.exit && t.exit.approved) set('exit', 1);
    });
  }
  var PCOMPS = { prod: ['script'], vo: ['vo'], scenes: ['scenes'], music: ['music'], edit: ['edit'], exit: ['exit'], ready: ['ready'] };
  var PNAME = { script: 'السكربت', vo: 'التعليق الصوتي', scenes: 'المشاهد', music: 'الموسيقى', edit: 'المونتاج', exit: 'الاعتماد', ready: 'تجهيز النشر' };
  function stageStrip(k, h) {
    var it = itemFor(k); if (!it) return;
    var need = PCOMPS[k] || [], miss = [];
    need.forEach(function (c) { if (!(it.comps && it.comps[c] && it.comps[c].d)) miss.push(PNAME[c] || c); });
    var inner = miss.length
      ? '<div class="st-h" style="margin:0"><b>ناقص في المرحلة دي</b><span class="st-count st-warn">' + esc(miss.join('، ')) + '</span></div><p class="st-meta" style="margin:6px 0 0">كمّل اللي تحت وهيتعلّم لوحده، والمرحلة دي هتبان خالصة في شريط المراحل.</p>'
      : '<div class="st-h" style="margin:0"><b>المرحلة دي خالصة ✓</b><span class="st-count st-ok">' + esc(need.map(function (c) { return PNAME[c] || c; }).join('، ')) + '</span></div>';
    var ex = document.getElementById('stStrip-' + k);
    if (ex) { ex.innerHTML = inner; return; }
    var d = document.createElement('div');
    d.className = 'st-card'; d.id = 'stStrip-' + k; d.style.margin = '0 0 12px';
    d.innerHTML = inner;
    h.insertBefore(d, h.firstChild);
  }
  function refreshStrips() {
    Object.keys(PCOMPS).forEach(function (k) { var hh = host(k); if (hh) stageStrip(k, hh); });
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function mmss(s) { s = Math.max(0, Math.floor(+s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function words(t) { var a = String(t || '').trim().split(/\s+/).filter(Boolean); return a.length; }
  function estSec(t) { return Math.round(words(t) / 150 * 60); }
  function host(k) { return document.getElementById('stTools-' + k); }
  function note(k, txt, ok) {
    var h = host(k); if (!h) return;
    var p = h.querySelector('.st-msg');
    if (!p) { p = document.createElement('p'); p.className = 'st-msg st-meta'; h.appendChild(p); }
    p.textContent = txt; p.className = 'st-msg st-meta ' + (ok ? 'st-ok' : 'st-warn');
  }

  /* ---- تخزين الملفات الكبيرة (صوت/صور/مقاطع) في المتصفح ---- */
  var DB = null;
  function db() {
    return new Promise(function (res, rej) {
      if (DB) return res(DB);
      var r = indexedDB.open('mou-media', 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('media')) d.createObjectStore('media'); };
      r.onsuccess = function () { DB = r.result; res(DB); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function putB(k, b) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('media', 'readwrite'); t.objectStore('media').put(b, k); t.oncomplete = function () { res(1); }; t.onerror = function () { rej(t.error); }; }); }); }
  function getB(k) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('media', 'readonly'); var q = t.objectStore('media').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { rej(q.error); }; }); }); }
  function delB(k) { return db().then(function (d) { return new Promise(function (res) { var t = d.transaction('media', 'readwrite'); t.objectStore('media').delete(k); t.oncomplete = function () { res(1); }; t.onerror = function () { res(0); }; }); }); }
  function blobUrl(k) { return getB(k).then(function (b) { return b ? URL.createObjectURL(b) : ''; }); }
  function mediaDur(blob) {
    return new Promise(function (res) {
      try {
        var u = URL.createObjectURL(blob);
        if ((blob.type || '').indexOf('video') === 0) {
          var v = document.createElement('video'); v.preload = 'metadata';
          v.onloadedmetadata = function () { res(v.duration || 0); URL.revokeObjectURL(u); };
          v.onerror = function () { res(0); }; v.src = u; return;
        }
        var a = document.createElement('audio'); a.preload = 'metadata';
        a.onloadedmetadata = function () { res(a.duration || 0); URL.revokeObjectURL(u); };
        a.onerror = function () { res(0); }; a.src = u;
      } catch (e) { res(0); }
    });
  }

  function pickerHTML(k) {
    var v = vids();
    if (!v.length) return '<p class="st-meta">مفيش فيديوهات على السيرفر دلوقتي.</p>';
    var c = cur(k);
    var o = v.map(function (x) {
      var nm = x.name || x.file || x.id;
      var stn = (items()[x.id] || {}).name || '';
      if (stn && /[\u0600-\u06FF]/.test(stn) && !/[\u0600-\u06FF]/.test(nm)) nm = stn;
      return '<option value="' + esc(x.id) + '"' + (c && x.id === c.id ? ' selected' : '') + '>' + esc(nm) + '</option>';
    }).join('');
    return '<select class="st-pick" data-st="pick" data-k="' + k + '">' + o + '</select>';
  }

  /* ================= ١ إنتاج: محرر السكربت ================= */
  function renderProd(h) {
    var it = itemFor('prod');
    if (!it) { h.innerHTML = pickerHTML('prod'); return; }
    var t = T(it), sc = t.script || (t.script = { text: '', pts: [] });
    var w = words(sc.text), d = estSec(sc.text);
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('prod') +
        '<div class="st-h"><b>محرر السكربت</b><span class="st-meta" style="margin:0"><span id="stProdCnt">' + ar(w) + ' كلمة · ~' + mmss(d) + ' قراءة</span></span></div>' +
        '<textarea class="st-ta" data-st="script" placeholder="اكتب السكربت هنا…">' + esc(sc.text) + '</textarea>' +
        '<div class="st-row" style="margin-top:8px">' +
          '<button class="st-btn pri" data-st="copy">انسخ السكربت</button>' +
          '<button class="st-btn" data-st="point">أضف نقطة</button>' +
          '<button class="st-btn" data-st="savelib">احفظ في المكتبة</button>' +
          '<button class="st-btn" data-st="lib">مكتبة السكربتات</button>' +
          '<button class="st-btn" data-st="import">استيراد ملف</button>' +
        '</div>' +
        '<div class="st-h" style="margin:12px 0 6px"><b>قوالب جاهزة</b></div>' +
        '<div class="st-row">' +
          '<button class="st-btn" data-st="tpl1">مشكلة وتصحيح بمصدر</button>' +
          '<button class="st-btn" data-st="tpl2">فيديو تعليمي خطوات</button>' +
          '<button class="st-btn" data-st="tpl3">شورت ٣٠ ثانية</button>' +
        '</div>' +
        '<div id="stLibBox" hidden></div>' +
        '<input type="file" id="stImpFile" accept=".txt,.md,text/plain" hidden>' +
        '<p class="st-meta">المدة بتتحسب على ١٥٠ كلمة في الدقيقة.</p>' +
      '</div>' +
      '<div class="st-card">' +
        '<div class="st-h"><b>مصادر الفيديو</b><span class="st-meta" style="margin:0" id="stSrcCnt">' + ar((T(it).sources || []).length) + ' مصدر</span></div>' +
        '<div class="st-row"><input class="st-in" data-st="srct" placeholder="عنوان المصدر"><input class="st-in" data-st="srcu" placeholder="اللينك"></div>' +
        '<div class="st-row"><select class="st-pick" data-st="srck" style="flex:1"><option>حديث</option><option>فتوى</option><option>كتاب</option><option>خبر</option><option>بحث</option><option>أخرى</option></select><input class="st-in" data-st="srcn" placeholder="ملاحظة على المصدر"></div>' +
        '<div class="st-row"><button class="st-btn pri" data-st="srcadd">أضف مصدر</button><button class="st-btn" data-st="srccopy">انسخ المصادر للوصف</button></div>' +
        '<div class="st-list">' + ((T(it).sources || []).length ? (T(it).sources || []).map(function (x, i) {
          return '<div class="st-li"><div class="m"><b>' + esc(x.t || '') + '</b><small class="st-meta" style="margin:0">' + esc(x.k || '') + (x.n ? (' · ' + esc(x.n)) : '') + (x.u ? (' · ' + esc(x.u)) : '') + '</small></div><button class="st-x" data-st="srcdel" data-i="' + i + '">✕</button></div>';
        }).join('') : '<p class="st-meta">مفيش مصادر مضافة.</p>') + '</div>' +
      '</div>';
  }
  function libList() {
    var box = document.getElementById('stLibBox'); if (!box) return;
    var lib = []; try { lib = JSON.parse(localStorage.getItem(LIBK) || '[]') || []; } catch (e) { lib = []; }
    if (!lib.length) { box.innerHTML = '<p class="st-meta">مكتبة السكربتات فاضية — اكتب سكربت واحفظه.</p>'; box.hidden = false; return; }
    box.innerHTML = '<div class="st-list">' + lib.map(function (x, i) {
      return '<div class="st-li"><div class="m"><b>' + esc(x.name) + '</b><small class="st-meta" style="margin:0">' + ar(words(x.text)) + ' كلمة · ' + esc(x.at || '') + '</small></div>' +
        '<button class="st-btn" data-st="libuse" data-i="' + i + '">استخدم</button>' +
        '<button class="st-x" data-st="libdel" data-i="' + i + '">✕</button></div>';
    }).join('') + '</div>';
    box.hidden = false;
  }

  /* ================= ٢ تعليق صوتي ================= */
  function renderVo(h) {
    var it = itemFor('vo');
    if (!it) { h.innerHTML = pickerHTML('vo'); return; }
    var t = T(it), v = t.vo || (t.vo = { name: '', dur: 0, segs: [] });
    if (!v.segs) v.segs = [];
    var est = estSec((t.script || {}).text || '');
    var cmp = '';
    if (v.dur && est) {
      var diff = Math.round(v.dur - est);
      cmp = diff > 0 ? ('أطول من السكربت بـ' + mmss(Math.abs(diff))) : (diff < 0 ? ('أقصر من السكربت بـ' + mmss(Math.abs(diff))) : 'مطابق لمدة السكربت');
    }
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('vo') +
        '<div class="st-h"><b>التعليق الصوتي</b></div>' +
        '<div class="st-row">' +
          '<button class="st-btn pri" data-st="voup">ارفع ملف صوت</button>' +
          '<button class="st-btn" data-st="vorec" id="stVoRec">سجّل من الميكروفون</button>' +
          '<button class="st-btn" data-st="vodel">امسح الملف</button>' +
        '</div>' +
        '<input type="file" id="stVoFile" accept="audio/*" hidden>' +
        '<p class="st-meta">' + (v.name ? ('الملف: <b>' + esc(v.name) + '</b> · المدة ' + mmss(v.dur)) : 'مفيش تعليق مرفوع لسه.') + '</p>' +
        '<audio id="stVoAudio" controls style="width:100%;margin-top:6px" hidden></audio>' +
        '<p class="st-meta">' + (est ? ('مدة السكربت التقديرية <b>' + mmss(est) + '</b>') : 'لسه مفيش سكربت في صفحة الإنتاج.') + (cmp ? (' · ' + cmp) : '') + '</p>' +
        '<div class="st-h" style="margin:12px 0 6px"><b>ملاحظة لكل مقطع</b></div>' +
        '<div class="st-row"><input class="st-in sm" data-st="vot" placeholder="0:00"><input class="st-in" data-st="von" placeholder="ملاحظة على المقطع"><button class="st-btn" data-st="voseg">أضف</button></div>' +
        '<div class="st-list">' + (v.segs.length ? v.segs.map(function (g, i) {
          return '<div class="st-li"><div class="m"><b>' + esc(g.t || '0:00') + '</b><small class="st-meta" style="margin:0">' + esc(g.n) + '</small></div><button class="st-x" data-st="vosegdel" data-i="' + i + '">✕</button></div>';
        }).join('') : '<p class="st-meta">مفيش ملاحظات مقاطع بعد.</p>') + '</div>' +
      '</div>';
    blobUrl(it.id + '|vo').then(function (u) { var a = document.getElementById('stVoAudio'); if (a && u) { a.src = u; a.hidden = false; } });
  }
  var REC = null, RECCH = [];
  function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { note('vo', 'المتصفح مش بيسمح بالتسجيل المباشر هنا.', false); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      RECCH = [stream];
      var mr = new MediaRecorder(stream); REC = mr;
      var parts = [];
      mr.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
      mr.onstop = function () {
        stream.getTracks().forEach(function (tr) { tr.stop(); });
        var blob = new Blob(parts, { type: mr.mimeType || 'audio/webm' });
        var it = itemFor('vo'); if (!it) return;
        putB(it.id + '|vo', blob).then(function () { return mediaDur(blob); }).then(function (d) {
          var t = T(it), v = t.vo || (t.vo = { name: '', dur: 0, segs: [] });
          v.name = 'تسجيل مباشر ' + new Date().toLocaleTimeString('ar-EG'); v.dur = Math.round(d || 0);
          save(); renderVo(host('vo')); note('vo', 'التسجيل اتحفظ على الجهاز ✓', true);
        });
      };
      mr.start(); note('vo', 'بنسجل… دوس «وقف التسجيل» لما تخلص.', true);
      var b = document.getElementById('stVoRec'); if (b) { b.textContent = 'وقف التسجيل'; b.setAttribute('data-st', 'vorecstop'); }
    }).catch(function () { note('vo', 'الميكروفون مش متاح — ارفع ملف بدل التسجيل.', false); });
  }
  function stopRec() { try { if (REC && REC.state !== 'inactive') REC.stop(); } catch (e) {} REC = null; }

  /* ================= ٣ مشاهد ================= */
  function renderScenes(h) {
    var it = itemFor('scenes');
    if (!it) { h.innerHTML = pickerHTML('scenes'); return; }
    var t = T(it), arr = t.scenes || (t.scenes = []);
    var total = arr.reduce(function (a, x) { return a + (+x.dur || 0); }, 0);
    var voDur = ((t.vo || {}).dur) || 0;
    var est2 = estSec((t.script || {}).text || '');
    var finalDur = total + voDur;
    var diff2 = est2 ? Math.round((finalDur - est2) / est2 * 100) : 0;
    var gapSec = Math.abs(finalDur - est2);
    var warn = (est2 && gapSec >= Math.max(10, Math.round(est2 * 0.2))) ? ('<p class="st-meta st-warn">تنبيه: الفيديو النهائي ' + (finalDur > est2 ? 'أطول' : 'أقصر') + ' من مدة السكربت بـ' + mmss(gapSec) + ' — راجع السكربت أو قص.</p>') : '';
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('scenes') +
        '<div class="st-h"><b>المشاهد</b><span class="st-meta" style="margin:0">' + ar(arr.length) + ' مشهد · ' + mmss(total) + '</span></div>' +
        '<p class="st-meta">مدة الفيديو النهائية: <b>' + mmss(finalDur) + '</b> (مشاهد ' + mmss(total) + ' + صوت ' + mmss(voDur) + ') · مدة السكربت التقديرية <b>' + (est2 ? mmss(est2) : '—') + '</b></p>' + warn +
        '<div class="st-row"><button class="st-btn pri" data-st="scup">ارفع صور ومقاطع</button></div>' +
        '<input type="file" id="stScFile" accept="image/*,video/*" multiple hidden>' +
        '<div class="st-list" id="stScList">' + (arr.length ? arr.map(function (x, i) {
          return '<div class="st-li" data-sc="' + i + '">' +
            '<img class="st-thumb" data-thumb="' + esc(x.k) + '" alt="">' +
            '<div class="m"><b>' + esc(x.name || ('مشهد ' + ar(i + 1))) + '</b>' +
              '<div class="st-row" style="margin:0"><input class="st-in sm" data-st="scdur" data-i="' + i + '" value="' + (+x.dur || 0) + '" placeholder="ثانية"><input class="st-in" data-st="scnote" data-i="' + i + '" value="' + esc(x.note || '') + '" placeholder="تعليق على المشهد"></div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:4px"><button class="st-x" data-st="scup2" data-i="' + i + '">↑</button><button class="st-x" data-st="scdn" data-i="' + i + '">↓</button><button class="st-x" data-st="scdel" data-i="' + i + '">✕</button></div>' +
          '</div>';
        }).join('') : '<p class="st-meta">مفيش مشاهد بعد — ارفع صور أو مقاطع.</p>') + '</div>' +
      '</div>';
    arr.forEach(function (x) { blobUrl(x.k).then(function (u) { var im = h.querySelector('[data-thumb="' + x.k + '"]'); if (im && u) im.src = u; }); });
  }

  /* ================= ٤ موسيقى وصوت ================= */
  function renderMusic(h) {
    var it = itemFor('music');
    if (!it) { h.innerHTML = pickerHTML('music'); return; }
    var t = T(it), m = t.music || (t.music = { name: '', url: '', lic: '', level: 40 });
    var LIC = ['', 'YouTube Audio Library', 'Epidemic Sound', 'مرخّص من صاحب العمل', 'مجاني بدون حقوق', 'مش محتاج'];
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('music') +
        '<div class="st-h"><b>الموسيقى والصوت</b></div>' +
        '<div class="st-row"><button class="st-btn pri" data-st="mup">ارفع ملف موسيقى</button><button class="st-btn" data-st="mdel">امسح</button></div>' +
        '<input type="file" id="stMuFile" accept="audio/*" hidden>' +
        '<p class="st-meta">' + (m.name ? ('الملف: <b>' + esc(m.name) + '</b>') : 'مفيش ملف مرفوع.') + '</p>' +
        '<audio id="stMuAudio" controls style="width:100%;margin:6px 0" hidden></audio>' +
        '<div class="st-h" style="margin:10px 0 6px"><b>أو لينك موسيقى</b></div>' +
        '<input class="st-in" data-st="murl" value="' + esc(m.url || '') + '" placeholder="https://…">' +
        '<div class="st-h" style="margin:12px 0 6px"><b>الترخيص</b></div>' +
        '<select class="st-pick" data-st="mlic">' + LIC.map(function (x) { return '<option value="' + esc(x) + '"' + (x === (m.lic || '') ? ' selected' : '') + '>' + (x || 'اختار الترخيص') + '</option>'; }).join('') + '</select>' +
        '<div class="st-h" style="margin:12px 0 6px"><b>مستوى الصوت المطلوب</b></div>' +
        '<input type="range" min="0" max="100" step="5" value="' + (+m.level || 40) + '" data-st="mlevel" style="width:100%">' +
        '<p class="st-meta">المستوى: <b id="stMuLvl">' + ar(+m.level || 40) + '٪</b> — الموسيقى تحت الصوت، والكلام واضح.</p>' +
      '</div>';
    blobUrl(it.id + '|music').then(function (u) { var a = document.getElementById('stMuAudio'); if (a && u) { a.src = u; a.hidden = false; } });
  }

  /* ================= ٦ إخراج: مراجعة واعتماد ================= */
  function renderExit(h) {
    var it = itemFor('exit');
    if (!it) { h.innerHTML = pickerHTML('exit'); return; }
    var t = T(it), x = t.exit || (t.exit = { reviews: [], approved: 0, at: '' });
    if (!x.reviews) x.reviews = [];
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('exit') +
        '<div class="st-h"><b>ملاحظات المراجعة</b><span class="st-meta" style="margin:0">' + ar(x.reviews.filter(function (r) { return r.ok; }).length) + '/' + ar(x.reviews.length) + ' اتظبط</span></div>' +
        '<div class="st-row"><input class="st-in sm" data-st="ext" placeholder="0:00"><input class="st-in" data-st="exn" placeholder="ملاحظة على التايم كود"><button class="st-btn" data-st="exadd">أضف</button></div>' +
        '<div class="st-list">' + (x.reviews.length ? x.reviews.map(function (r, i) {
          return '<div class="st-li"><div class="m"><b>' + esc(r.t || '0:00') + '</b><small class="st-meta" style="margin:0">' + esc(r.n) + '</small></div>' +
            '<button class="st-btn" data-st="exok" data-i="' + i + '">' + (r.ok ? '✓ اتظبط' : 'علّمه') + '</button>' +
            '<button class="st-x" data-st="exdel" data-i="' + i + '">✕</button></div>';
        }).join('') : '<p class="st-meta">مفيش ملاحظات مراجعة.</p>') + '</div>' +
        '<div class="st-row" style="margin-top:12px">' +
          (x.approved
            ? '<button class="st-btn" data-st="exunapprove">إلغاء الاعتماد</button>'
            : '<button class="st-btn pri" data-st="exapprove">اعتماد نهائي</button>') +
        '</div>' +
        '<p class="st-meta ' + (x.approved ? 'st-ok' : '') + '">' + (x.approved ? ('معتمد نهائيًا' + (x.at ? ' في ' + esc(x.at) : '')) : 'لسه محتاج اعتماد قبل صفحة «جاهز للنشر».') + '</p>' +
      '</div>';
  }

  function renderReady(h) {
    var it = itemFor('ready');
    if (!it) { h.innerHTML = pickerHTML('ready'); return; }
    var t = T(it);
    var ck = t.check || (t.check = { yt: {}, st: {}, fb: {} });
    if (!ck.yt) ck.yt = {}; if (!ck.st) ck.st = {}; if (!ck.fb) ck.fb = {};
    var DEF = {
      yt: [['title', 'عنوان'], ['desc', 'وصف'], ['tags', 'تاجات'], ['thumb', 'صورة مصغرة'], ['end', 'شاشة نهاية']],
      st: [['size', 'مقاس ٩:١٦'], ['hook', 'هاشتاج'], ['cover', 'غلاف']],
      fb: [['cap', 'كابشن'], ['size', 'مقاس ١:١']]
    };
    function block(k, title) {
      var list = DEF[k], done = list.filter(function (x) { return ck[k][x[0]]; }).length;
      return '<div class="st-h" style="margin:12px 0 6px"><b>' + title + '</b><span class="st-count"><b>' + ar(done) + '/' + ar(list.length) + '</b> جاهز</span></div>' +
        list.map(function (x) {
          return '<button class="st-chk' + (ck[k][x[0]] ? ' on' : '') + '" data-st="ck" data-k="' + k + '" data-f="' + x[0] + '"><i>' + (ck[k][x[0]] ? '✓' : '') + '</i>' + x[1] + '</button>';
        }).join('');
    }
    var pub = it.pub || {}, sc2 = it.sched || {};
    h.innerHTML =
      '<div class="st-card">' + pickerHTML('ready') +
        '<div class="st-h"><b>شيك ليست النشر</b></div>' +
        block('yt', 'يوتيوب') + block('st', 'شورتس وتيك توك') +
      '</div>' +
      '<div class="st-card">' + limBlock(pub) + '</div>' +
      '<div class="st-card">' +
        '<div class="st-h"><b>حزمة الفيديو</b></div>' +
        '<div class="st-row"><button class="st-btn pri" data-st="exp">جهّز الحزمة</button><button class="st-btn" data-st="expdl">نزّل ملف</button><button class="st-btn" data-st="expcp">انسخ</button></div>' +
        '<textarea class="st-export" id="stExpBox" readonly placeholder="اضغط «جهّز الحزمة» وهتلاقي السكربت والوصف والتاجات والمصادر والموعد وملاحظات الإخراج في مكان واحد."></textarea>' +
      '</div>';
  }
  function pkgText(it) {
    var t = T(it), sc = t.script || {}, src = t.sources || [], x = t.exit || {}, pub = it.pub || {}, sch = it.sched || {};
    var L = [];
    L.push('# ' + (pub.title || it.name || 'فيديو'));
    L.push('');
    L.push('## السكربت');
    L.push(sc.text || '—');
    L.push('');
    L.push('## الوصف');
    L.push(pub.desc || '—');
    L.push('');
    L.push('## التاجات');
    L.push((t.check && t.check.yt && t.check.yt.tags) ? '✓ جاهزة' : '—');
    L.push('');
    L.push('## المصادر');
    L.push(src.length ? src.map(function (s2, i2) { return ar(i2 + 1) + ') ' + (s2.t || '') + (s2.u ? (' — ' + s2.u) : '') + (s2.k ? (' (' + s2.k + ')') : ''); }).join('\n') : '—');
    L.push('');
    L.push('## الموعد');
    L.push(sch.at ? ('يوتيوب' + ' — ' + new Date(sch.at).toLocaleString('ar-EG')) : '—');
    L.push('');
    L.push('## ملاحظات الإخراج');
    L.push((x.reviews || []).length ? (x.reviews || []).map(function (r) { return '- ' + (r.t || '0:00') + ' — ' + (r.n || '') + (r.ok ? ' ✓' : ''); }).join('\n') : '—');
    L.push('');
    L.push('## مدة الفيديو');
    var sTot = (t.scenes || []).reduce(function (a, y) { return a + (+y.dur || 0); }, 0), vTot = ((t.vo || {}).dur) || 0;
    L.push('مشاهد ' + mmss(sTot) + ' + صوت ' + mmss(vTot) + ' = ' + mmss(sTot + vTot) + ' · السكربت التقديري ' + mmss(estSec(sc.text || '')));
    return L.join('\n');
  }
  /* ============ لوحة المونتاج: ستوري بورد، خطة اليوم، توقع الخلاص، تعارض المواعيد ============ */
  var COMPNAMES = { script: 'سكربت', vo: 'تعليق صوتي', scenes: 'مشاهد', music: 'موسيقى وصوت', edit: 'مونتاج', exit: 'إخراج', ready: 'جاهز للنشر' };
  var VIEWOF = { script: 'mtprod', vo: 'mtvo', scenes: 'mtscene', music: 'mtmusic', edit: 'mtedit', exit: 'mtexit', ready: 'mtready' };
  function segsOf(text) {
    var t = String(text || '').replace(/\r/g, '').trim();
    if (!t) return [];
    var lines = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (lines.length > 1) return lines;
    var out = [], cur = '';
    t.split(/\s+/).forEach(function (w) {
      cur += (cur ? ' ' : '') + w;
      if (/[.!؟]$/.test(w) && words(cur) >= 6) { out.push(cur); cur = ''; }
    });
    if (cur) out.push(cur);
    return out.length ? out : [t];
  }
  function dstr2(d) {
    var wd = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
    var mo = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var hh = d.getHours(), mm = d.getMinutes(), h12 = hh % 12 || 12;
    return wd[d.getDay()] + ' ' + ar(d.getDate()) + ' ' + mo[d.getMonth()] + ' · ' + ar(h12) + ':' + ('0' + ar(mm)).slice(-2) + (hh < 12 ? ' ص' : ' م');
  }
  function renderHub(h) {
    var vs = vids(), out = '', it = itemFor('hub'), t = it ? T(it) : null;
    /* ١ ستوري بورد */
    var bd = '';
    if (!it) bd = '<p class="st-meta">مفيش فيديوهات على السيرفر دلوقتي.</p>';
    else {
      var sc = t.script || {}, scenes = t.scenes || [], vo = (t.vo || {}).segs || [];
      var segs = segsOf(sc.text || '');
      var board = t.board || (t.board = {});
      if (!segs.length) bd = '<p class="st-meta">لسه مفيش سكربت — اكتبه في صفحة «١ إنتاج» وهيوصل هنا لوحده.</p>';
      else {
        var lsc = 0, lvo = 0;
        var rows = segs.map(function (sg, i) {
          var r = board[i] || {};
          if (r.sc != null && scenes[r.sc]) lsc++;
          if (r.vo != null && vo[r.vo]) lvo++;
          var so = '<option value="">مشهد؟</option>' + scenes.map(function (x, j) { return '<option value="' + j + '"' + (r.sc === j ? ' selected' : '') + '>مشهد ' + ar(j + 1) + ' · ' + mmss(x.dur || 0) + '</option>'; }).join('');
          var vv = '<option value="">صوت؟</option>' + vo.map(function (x, j) { return '<option value="' + j + '"' + (r.vo === j ? ' selected' : '') + '>صوت ' + ar(j + 1) + ' · ' + mmss(x.dur || 0) + '</option>'; }).join('');
          var extra = [];
          if (r.sc != null && scenes[r.sc]) extra.push('مشهد ' + ar(r.sc + 1) + ' · ' + mmss(scenes[r.sc].dur || 0));
          if (r.vo != null && vo[r.vo]) extra.push('صوت ' + ar(r.vo + 1) + ' · ' + mmss(vo[r.vo].dur || 0));
          return '<div class="mt-bd-row"><div class="t">' + ar(i + 1) + '. ' + esc(String(sg).slice(0, 110)) + '</div>' +
            '<div class="mt-bd-sel"><select data-st="bd" data-i="' + i + '" data-f="sc">' + so + '</select><select data-st="bd" data-i="' + i + '" data-f="vo">' + vv + '</select></div>' +
            (extra.length ? '<div class="st-meta" style="margin:6px 0 0">' + esc(extra.join(' · ')) + '</div>' : '') + '</div>';
        }).join('');
        bd = '<div class="st-h"><b>ستوري بورد</b><span class="st-count"><b>' + ar(segs.length) + '</b> مقطع · <b>' + ar(lsc) + '</b> بمشهد · <b>' + ar(lvo) + '</b> بصوت</span></div>' +
          '<div class="st-row"><button class="st-btn pri" data-st="bdauto">وزّع تلقائي</button><button class="st-btn" data-st="bdclear">امسح الربط</button></div>' + rows;
      }
    }
    out += '<div class="st-card">' + pickerHTML('hub') + bd + '</div>';

    /* ٢ خطة اليوم */
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var t1 = new Date(t0.getTime() + 86400000);
    var t2 = new Date(t0.getTime() + 2 * 86400000);
    var plan = [];
    vs.forEach(function (x) {
      var i2 = items()[x.id] || {}, nm = i2.name || x.name || x.file || x.id;
      var due = i2.due ? new Date(String(i2.due) + 'T23:59:00') : null;
      var sch = i2.sched && i2.sched.at ? new Date(i2.sched.at) : null;
      var missK = [], missN = [];
      ['script', 'vo', 'scenes', 'music', 'edit', 'exit', 'ready'].forEach(function (c) {
        if (!(i2.comps && i2.comps[c] && i2.comps[c].d)) { missK.push(c); missN.push(COMPNAMES[c]); }
      });
      var rev = ((i2.tools || {}).exit || {}).reviews || [];
      var openRev = rev.filter(function (r2) { return !r2.ok; }).length;
      if (due && due >= t0 && due < t1) plan.push({ n: nm, w: 'آخر ميعاد النهاردة' + (missN.length ? ' · فاضل: ' + missN.slice(0, 3).join('، ') : ''), v: missK.length ? VIEWOF[missK[0]] : 'mtready', k: x.id });
      if (sch && sch >= t0 && sch < t1) plan.push({ n: nm, w: 'مجدول النهاردة ' + ar(sch.getHours() % 12 || 12) + ':' + ('0' + ar(sch.getMinutes())).slice(-2) + (sch.getHours() < 12 ? ' ص' : ' م'), v: 'mtready', k: x.id });
      if (!missN.length) plan.push({ n: nm, w: 'جاهز للنشر ومستني', v: 'mtready', k: x.id });
      if (openRev) plan.push({ n: nm, w: 'فيه ' + ar(openRev) + ' ملاحظة مراجعة مفتوحة', v: 'mtexit', k: x.id });
      if (!missN.length && !openRev && !(due && due >= t0 && due < t1)) return;
      if (due && due >= t1 && due < t2 && missN.length) plan.push({ n: nm, w: 'الميعاد بكرة · فاضل: ' + missN.slice(0, 3).join('، '), v: VIEWOF[missK[0]], k: x.id });
    });
    var planH = plan.length ? plan.map(function (p2) {
      return '<div class="mt-hub-li"><div class="n"><b>' + esc(p2.n) + '</b><span>' + esc(p2.w) + '</span></div><button class="mt-hub-go" data-st="hubgo" data-view="' + p2.v + '" data-key="' + esc(p2.k) + '">افتح</button></div>';
    }).join('') : '<p class="st-meta">مفيش حاجة مطلوبة النهاردة — كله ماشي.</p>';
    out += '<div class="st-card"><div class="st-h"><b>خطة اليوم</b><span class="st-count"><b>' + ar(plan.length) + '</b> مهمة</span></div>' + planH + '</div>';

    /* ٣ توقع موعد الخلاص */
    var tot = 0, cnt = 0;
    vs.forEach(function (x) { var i3 = items()[x.id] || {}; if (i3.timer && i3.timer.total > 0) { cnt++; tot += i3.timer.total; } });
    var per = cnt ? Math.max(600, Math.round(tot / cnt / 4)) : 2700;
    var estH = vs.length ? vs.map(function (x) {
      var i4 = items()[x.id] || {}, nm = i4.name || x.name || x.file || x.id, c = i4.comps || {};
      var doneAll = c.ready && c.ready.d;
      var idx = doneAll ? 4 : (c.exit && c.exit.d) ? 3 : (c.edit && c.edit.d) ? 2 : 1;
      var rem = 5 - idx;
      var when = new Date(Date.now() + rem * per * 1000);
      var late = i4.due ? new Date(String(i4.due) + 'T23:59:00') : null;
      var txt = doneAll ? 'جاهز للنشر — المفروض ينشر في أقرب موعد' : ('فاضل ' + ar(rem) + ' مرحلة · متوقع يخلص ' + dstr2(when));
      if (!doneAll && late && when > late) txt += ' · بعد الموعد المطلوب';
      return '<div class="mt-hub-li"><div class="n"><b>' + esc(nm) + '</b><span' + (!doneAll && late && when > late ? ' class="st-warn"' : '') + '>' + esc(txt) + '</span></div></div>';
    }).join('') : '<p class="st-meta">مفيش فيديوهات.</p>';
    out += '<div class="st-card"><div class="st-h"><b>توقع موعد الخلاص</b><span class="st-count">' + (cnt ? 'على متوسط ' + mmss(per) + ' للمرحلة' : 'افتراضي ' + mmss(per) + ' للمرحلة') + '</span></div>' + estH + '</div>';

    /* ٤ تعارض المواعيد */
    var schL = [];
    vs.forEach(function (x) {
      var i5 = items()[x.id] || {}, d5 = i5.sched && i5.sched.at ? new Date(i5.sched.at) : null;
      if (d5 && !isNaN(d5)) schL.push({ n: i5.name || x.name || x.file || x.id, d: d5 });
    });
    schL.sort(function (a, b) { return a.d - b.d; });
    var conf = [];
    for (var i6 = 0; i6 < schL.length - 1; i6++) {
      var gap = schL[i6 + 1].d - schL[i6].d;
      if (gap < 24 * 3600000) conf.push({ a: schL[i6], b: schL[i6 + 1], gap: gap });
    }
    var confH = conf.length ? conf.map(function (c2) {
      var hrs = Math.max(1, Math.round(c2.gap / 3600000));
      return '<div class="mt-hub-li"><div class="n"><b>«' + esc(c2.a.n) + '» و«' + esc(c2.b.n) + '»</b><span class="st-warn">بينهم ' + ar(hrs) + ' ساعة بس — الفيديوهين قريبين من بعض</span></div></div>';
    }).join('') : '<p class="st-meta">' + (schL.length ? 'مفيش تعارض في المواعيد.' : 'مفيش فيديو مجدول لسه — التعارض بيظهر أول ما تجدول اتنين قريبين.') + '</p>';
    out += '<div class="st-card"><div class="st-h"><b>تنبيه تعارض المواعيد</b><span class="st-count"><b>' + ar(conf.length) + '</b> تعارض</span></div>' + confH + '</div>';

    h.innerHTML = out;
  }
  function limBlock(pub) {
    var title = String(pub.title || ''), desc = String(pub.desc || ''), tags = String(pub.tags || '');
    var hash = (desc + ' ' + tags + ' ' + title).match(/#[\u0600-\u06FFA-Za-z0-9_]+/g) || [];
    var rows = [['عنوان يوتيوب', title.length, 100], ['وصف يوتيوب', desc.length, 5000], ['تاجات يوتيوب', tags.length, 500], ['هاشتاجات الشورتس', hash.length, 5]];
    var ok = rows.filter(function (r) { return r[1] <= r[2]; }).length;
    return '<div class="st-h"><b>حدود المنصات</b><span class="st-count"><b>' + ar(ok) + '/' + ar(rows.length) + '</b> تمام</span></div>' +
      rows.map(function (r) {
        var over = r[1] > r[2];
        return '<div class="mt-hub-li"><div class="n"><b>' + r[0] + '</b><span' + (over ? ' class="st-warn"' : '') + '>' + ar(r[1]) + ' من ' + ar(r[2]) + (over ? ' — قلّل ' + ar(r[1] - r[2]) : '') + '</span></div></div>';
      }).join('') +
      (ok < rows.length ? '<p class="st-meta st-warn">فيه حاجة عدّت الحد — ظبّطها قبل النشر.</p>' : '');
  }
  function renderEdit(h) {
    var it = itemFor('edit');
    if (!it) { h.innerHTML = pickerHTML('edit'); return; }
    var t = T(it), sc = t.script || {}, vo = t.vo || {}, scenes = t.scenes || [], mu = t.music || {}, x = t.exit || {};
    var words2 = words(sc.text || ''), voDur = +vo.dur || 0;
    var scTot = scenes.reduce(function (a, y) { return a + (+y.dur || 0); }, 0);
    var openRev = (x.reviews || []).filter(function (r) { return !r.ok; }).length;
    var row = function (label, val, view) {
      return '<div class="mt-hub-li"><div class="n"><b>' + label + '</b><span>' + esc(val || 'لسه فاضي') + '</span></div>' +
        '<button class="mt-hub-go" data-st="hubgo" data-view="' + view + '" data-key="' + esc(it.id) + '">افتح</button></div>';
    };
    h.innerHTML = '<div class="st-card">' + pickerHTML('edit') +
      '<div class="st-h"><b>اللي جاهز للفيديو ده</b><span class="st-count">كل اللي عملته في المراحل التانية بيوصلك هنا</span></div>' +
      row('السكربت', words2 ? (ar(words2) + ' كلمة · ~' + mmss(estSec(sc.text || '')) + ' قراءة') : '', 'mtprod') +
      row('التعليق الصوتي', voDur ? ((vo.name || 'تسجيل') + ' · ' + mmss(voDur)) : '', 'mtvo') +
      row('المشاهد', scenes.length ? (ar(scenes.length) + ' مشهد · ' + mmss(scTot)) : '', 'mtscene') +
      row('الموسيقى', (mu.name || mu.url) ? ((mu.name || mu.url) + (mu.lic ? ' · ' + mu.lic : '')) : '', 'mtmusic') +
      row('ملاحظات الإخراج', openRev ? (ar(openRev) + ' ملاحظة مفتوحة') : ((x.reviews || []).length ? 'كله اتظبط' : ''), 'mtexit') +
      '<p class="st-meta" style="margin:8px 0 0">المدة الكلية للمشاهد ' + mmss(scTot) + ' + الصوت ' + mmss(voDur) + ' = ' + mmss(scTot + voDur) + '.</p>' +
      '</div>';
  }
  var RENDER = { prod: renderProd, vo: renderVo, scenes: renderScenes, music: renderMusic, exit: renderExit, ready: renderReady, hub: renderHub, edit: renderEdit };
  function render(k) { var h = host(k); if (!h) return; try { RENDER[k](h); } catch (e) {} try { if (PCOMPS[k]) stageStrip(k, h); } catch (e2) {} }
  function renderAll() { Object.keys(RENDER).forEach(render); }
  document.addEventListener('mou:pick', function (e) {
    var id = e.detail && e.detail.id; if (!id) return;
    ['prod', 'vo', 'scenes', 'music', 'edit', 'exit', 'ready', 'hub'].forEach(function (k) { PICK[k] = id; });
    pickSave(); renderAll();
  });

  /* ---------- الأحداث ---------- */
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var st2 = t.getAttribute('data-st'); if (!st2) return;
    if (st2 === 'script') {
      var it = itemFor('prod'); if (!it) return;
      var sc = T(it).script || (T(it).script = { text: '', pts: [] });
      sc.text = t.value; save();
      var c = document.getElementById('stProdCnt');
      if (c) c.textContent = ar(words(sc.text)) + ' كلمة · ~' + mmss(estSec(sc.text)) + ' قراءة';
      return;
    }
    if (st2 === 'murl') { var i2 = itemFor('music'); if (i2) { T(i2).music.url = t.value.trim(); save(); } return; }
    if (st2 === 'mlevel') { var i3 = itemFor('music'); if (i3) { T(i3).music.level = +t.value; var l = document.getElementById('stMuLvl'); if (l) l.textContent = ar(+t.value) + '٪'; save(); } return; }
    if (st2 === 'scdur' || st2 === 'scnote') {
      var i4 = itemFor('scenes'); if (!i4) return;
      var arr = T(i4).scenes || []; var k = +t.getAttribute('data-i'); if (!arr[k]) return;
      if (st2 === 'scdur') arr[k].dur = +t.value || 0; else arr[k].note = t.value;
      save();
      if (st2 === 'scdur') { var hh = host('scenes'); if (hh) { var tot = arr.reduce(function (a, x) { return a + (+x.dur || 0); }, 0); var sp = hh.querySelector('.st-h .st-meta'); if (sp) sp.textContent = ar(arr.length) + ' مشهد · ' + mmss(tot); } }
      return;
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var st2 = t.getAttribute('data-st');
    if (st2 === 'pick') { PICK[t.getAttribute('data-k')] = t.value; pickSave(); renderAll(); return; }
    if (st2 === 'bd') {
      var ib = itemFor('hub'); if (!ib) return;
      var tb = T(ib), bd2 = tb.board || (tb.board = {});
      var ri = +t.getAttribute('data-i'), rowb = bd2[ri] || (bd2[ri] = {});
      rowb[t.getAttribute('data-f')] = t.value === '' ? null : +t.value;
      save(); renderHub(host('hub')); return;
    }
    if (st2 === 'mlic') { var i5 = itemFor('music'); if (i5) { T(i5).music.lic = t.value; save(); note('music', 'الترخيص اتسجل ✓', true); } return; }
    if (t.id === 'stImpFile' && t.files && t.files[0]) {
      var f = t.files[0]; var rd = new FileReader();
      rd.onload = function () { var it6 = itemFor('prod'); if (!it6) return; var sc6 = T(it6).script || (T(it6).script = { text: '', pts: [] }); sc6.text = String(rd.result || ''); save(); renderProd(host('prod')); note('prod', 'السكربت اتستورد ✓', true); };
      rd.readAsText(f); return;
    }
    if (t.id === 'stVoFile' && t.files && t.files[0]) {
      var it7 = itemFor('vo'); if (!it7) return; var f7 = t.files[0];
      putB(it7.id + '|vo', f7).then(function () { return mediaDur(f7); }).then(function (d) {
        var v7 = T(it7).vo || (T(it7).vo = { name: '', dur: 0, segs: [] });
        v7.name = f7.name; v7.dur = Math.round(d || 0); save(); renderVo(host('vo')); note('vo', 'الصوت اتحفظ على الجهاز ✓', true);
      }); return;
    }
    if (t.id === 'stMuFile' && t.files && t.files[0]) {
      var it8 = itemFor('music'); if (!it8) return; var f8 = t.files[0];
      putB(it8.id + '|music', f8).then(function () { var m8 = T(it8).music || (T(it8).music = { name: '', url: '', lic: '', level: 40 }); m8.name = f8.name; save(); renderMusic(host('music')); note('music', 'الموسيقى اتحفظت على الجهاز ✓', true); }); return;
    }
    if (t.id === 'stScFile' && t.files && t.files.length) {
      var it9 = itemFor('scenes'); if (!it9) return;
      var arr9 = T(it9).scenes || (T(it9).scenes = []);
      var files = Array.prototype.slice.call(t.files);
      var done = 0;
      files.forEach(function (f9, n9) {
        var k9 = it9.id + '|sc|' + Date.now() + '_' + n9;
        putB(k9, f9).then(function () { return mediaDur(f9); }).then(function (d9) {
          arr9.push({ k: k9, name: f9.name, dur: Math.round(d9 || 0), note: '' });
          done++; if (done === files.length) { save(); renderScenes(host('scenes')); note('scenes', 'اتضاف ' + ar(done) + ' مشهد ✓', true); }
        });
      });
      return;
    }
  });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-st]') : null;
    if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT' || b.tagName === 'TEXTAREA') return;
    var a = b.getAttribute('data-st'), i = +b.getAttribute('data-i');
    var it, t, sc;
    if (a === 'copy') {
      it = itemFor('prod'); if (!it) return;
      var txt = (T(it).script || {}).text || '';
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { note('prod', 'السكربت اتنسخ ✓', true); }).catch(function () { note('prod', 'منسخشش — حدّد النص وانسخه.', false); });
      return;
    }
    if (a === 'tpl1' || a === 'tpl2' || a === 'tpl3') {
      it = itemFor('prod'); if (!it) return; sc = T(it).script || (T(it).script = { text: '', pts: [] });
      var TPL = {
        tpl1: 'المشكلة:\n\n\nاللي الناس فاكراه:\n\n\nالتصحيح:\n\n\nالمصدر:\n\n\nالخلاصة:\n',
        tpl2: 'المقدمة:\n\n\nالخطوة ١:\n\nالخطوة ٢:\n\nالخطوة ٣:\n\n\nنصيحة سريعة:\n\n\nالخاتمة:\n',
        tpl3: 'الخطاف (٣ ثواني):\n\n\nالجوهر (٢٠ ثانية):\n• \n• \n\n\nالخاتمة (٧ ثواني):\n'
      };
      if (sc.text.trim() && !window.confirm('فيه كلام في المحرر — أستبدله بالقالب؟')) return;
      sc.text = TPL[a];
      save(); renderProd(host('prod')); note('prod', 'القالب اتحط في المحرر ✓', true); return;
    }
    if (a === 'point') {
      it = itemFor('prod'); if (!it) return; sc = T(it).script || (T(it).script = { text: '', pts: [] });
      sc.text = (sc.text ? sc.text.replace(/\s+$/, '') + '\n' : '') + '• ';
      save(); renderProd(host('prod')); return;
    }
    if (a === 'savelib') {
      it = itemFor('prod'); if (!it) return; sc = T(it).script || {};
      var nm = window.prompt('اسم السكربت في المكتبة:', (it.name || 'سكربت') + ' ' + new Date().toLocaleDateString('ar-EG'));
      if (!nm) return;
      var lib = []; try { lib = JSON.parse(localStorage.getItem(LIBK) || '[]') || []; } catch (e) { lib = []; }
      lib.unshift({ name: nm, text: sc.text || '', at: new Date().toLocaleDateString('ar-EG') });
      try { localStorage.setItem(LIBK, JSON.stringify(lib.slice(0, 40))); } catch (e) {}
      note('prod', 'اتحفظ في المكتبة ✓', true); libList(); return;
    }
    if (a === 'lib') { libList(); return; }
    if (a === 'bdauto') {
      it = itemFor('hub'); if (!it) return;
      var ta = T(it), sa = ta.script || {}, sca = ta.scenes || [], voa = (ta.vo || {}).segs || [];
      var segsA = segsOf(sa.text || ''), bda = {};
      segsA.forEach(function (sg2, i7) { bda[i7] = { sc: i7 < sca.length ? i7 : null, vo: i7 < voa.length ? i7 : null }; });
      ta.board = bda; save(); renderHub(host('hub')); note('hub', 'الستوري بورد اتوزّع ✓', true); return;
    }
    if (a === 'bdclear') { it = itemFor('hub'); if (!it) return; T(it).board = {}; save(); renderHub(host('hub')); return; }
    if (a === 'hubgo') {
      var vg = b.getAttribute('data-view'), kg = b.getAttribute('data-key');
      var kmap = { mtprod: 'prod', mtvo: 'vo', mtscene: 'scenes', mtmusic: 'music', mtexit: 'exit', mtready: 'ready' };
      if (kmap[vg] && kg) { PICK[kmap[vg]] = kg; pickSave(); }
      var bt2 = document.querySelector('.navItem[data-view="' + vg + '"]') || document.querySelector('[data-view="' + vg + '"]');
      if (bt2) bt2.click();
      return;
    }
    if (a === 'srcadd') {
      it = itemFor('prod'); if (!it) return;
      var h4 = host('prod');
      var t4 = h4.querySelector('[data-st="srct"]'), u4 = h4.querySelector('[data-st="srcu"]'), k4 = h4.querySelector('[data-st="srck"]'), n4 = h4.querySelector('[data-st="srcn"]');
      if (!t4.value.trim()) { note('prod', 'اكتب عنوان المصدر الأول.', false); return; }
      var arr4 = T(it).sources || (T(it).sources = []);
      arr4.push({ t: t4.value.trim(), u: u4.value.trim(), k: k4.value, n: n4.value.trim() });
      save(); renderProd(host('prod')); note('prod', 'المصدر اتضاف ✓', true); return;
    }
    if (a === 'srcdel') {
      it = itemFor('prod'); if (!it) return; var arr5 = T(it).sources || [];
      arr5.splice(i, 1); save(); renderProd(host('prod')); return;
    }
    if (a === 'srccopy') {
      it = itemFor('prod'); if (!it) return;
      var arr6 = T(it).sources || [];
      if (!arr6.length) { note('prod', 'مفيش مصادر تنسخها.', false); return; }
      var txt6 = 'المصادر:\n' + arr6.map(function (x, i6) { return ar(i6 + 1) + ') ' + (x.t || '') + (x.u ? (' — ' + x.u) : '') + (x.k ? (' (' + x.k + ')') : '') + (x.n ? ('\n   ' + x.n) : ''); }).join('\n');
      if (navigator.clipboard) navigator.clipboard.writeText(txt6).then(function () { note('prod', 'المصادر اتنسخت جاهزة للوصف ✓', true); }).catch(function () { note('prod', 'منسخشش — جرّب تاني.', false); });
      return;
    }
    if (a === 'libuse') {
      var lib2 = []; try { lib2 = JSON.parse(localStorage.getItem(LIBK) || '[]') || []; } catch (e) {}
      it = itemFor('prod'); if (!it || !lib2[i]) return;
      sc = T(it).script || (T(it).script = { text: '', pts: [] }); sc.text = lib2[i].text || '';
      save(); renderProd(host('prod')); note('prod', 'السكربت اتحمّل من المكتبة ✓', true); return;
    }
    if (a === 'libdel') {
      var lib3 = []; try { lib3 = JSON.parse(localStorage.getItem(LIBK) || '[]') || []; } catch (e) {}
      lib3.splice(i, 1); try { localStorage.setItem(LIBK, JSON.stringify(lib3)); } catch (e) {}
      libList(); return;
    }
    if (a === 'import') { var f = document.getElementById('stImpFile'); if (f) f.click(); return; }
    if (a === 'voup') { var f2 = document.getElementById('stVoFile'); if (f2) f2.click(); return; }
    if (a === 'vorec') { startRec(); return; }
    if (a === 'vorecstop') { stopRec(); return; }
    if (a === 'vodel') {
      it = itemFor('vo'); if (!it) return; delB(it.id + '|vo'); T(it).vo = { name: '', dur: 0, segs: [] }; save(); renderVo(host('vo')); note('vo', 'الملف اتمسح.', true); return;
    }
    if (a === 'voseg') {
      it = itemFor('vo'); if (!it) return;
      var h2 = host('vo'); var ti = h2.querySelector('[data-st="vot"]'), nn = h2.querySelector('[data-st="von"]');
      if (!nn.value.trim()) { note('vo', 'اكتب الملاحظة الأول.', false); return; }
      var v2 = T(it).vo || (T(it).vo = { name: '', dur: 0, segs: [] });
      v2.segs.push({ t: (ti.value || '0:00').trim(), n: nn.value.trim() }); save(); renderVo(host('vo')); return;
    }
    if (a === 'vosegdel') { it = itemFor('vo'); if (!it) return; var v3 = T(it).vo; if (v3 && v3.segs) v3.segs.splice(i, 1); save(); renderVo(host('vo')); return; }
    if (a === 'scup') { var f3 = document.getElementById('stScFile'); if (f3) f3.click(); return; }
    if (a === 'scup2' || a === 'scdn') {
      it = itemFor('scenes'); if (!it) return; var arr2 = T(it).scenes || [];
      var j2 = a === 'scup2' ? i - 1 : i + 1;
      if (j2 < 0 || j2 >= arr2.length) return;
      var tmp = arr2[i]; arr2[i] = arr2[j2]; arr2[j2] = tmp; save(); renderScenes(host('scenes')); return;
    }
    if (a === 'scdel') {
      it = itemFor('scenes'); if (!it) return; var arr3 = T(it).scenes || [];
      if (arr3[i]) delB(arr3[i].k); arr3.splice(i, 1); save(); renderScenes(host('scenes')); return;
    }
    if (a === 'mup') { var f4 = document.getElementById('stMuFile'); if (f4) f4.click(); return; }
    if (a === 'mdel') { it = itemFor('music'); if (!it) return; delB(it.id + '|music'); T(it).music = { name: '', url: '', lic: '', level: 40 }; save(); renderMusic(host('music')); return; }
    if (a === 'exadd') {
      it = itemFor('exit'); if (!it) return;
      var h3 = host('exit'); var tt = h3.querySelector('[data-st="ext"]'), n3 = h3.querySelector('[data-st="exn"]');
      if (!n3.value.trim()) { note('exit', 'اكتب الملاحظة الأول.', false); return; }
      var x3 = T(it).exit || (T(it).exit = { reviews: [], approved: 0, at: '' });
      x3.reviews.push({ t: (tt.value || '0:00').trim(), n: n3.value.trim(), ok: 0 }); save(); renderExit(host('exit')); return;
    }
    if (a === 'exok') { it = itemFor('exit'); if (!it) return; var x4 = T(it).exit; if (x4 && x4.reviews[i]) x4.reviews[i].ok = x4.reviews[i].ok ? 0 : 1; save(); renderExit(host('exit')); return; }
    if (a === 'exdel') { it = itemFor('exit'); if (!it) return; var x5 = T(it).exit; if (x5) x5.reviews.splice(i, 1); save(); renderExit(host('exit')); return; }
    if (a === 'exapprove') {
      it = itemFor('exit'); if (!it) return;
      var x6 = T(it).exit || (T(it).exit = { reviews: [], approved: 0, at: '' });
      x6.approved = 1; x6.at = new Date().toLocaleString('ar-EG');
      if (it.comps && it.comps.exit) it.comps.exit.d = 1;
      save(); renderExit(host('exit')); note('exit', 'اتعتمد نهائيًا ✓', true); return;
    }
    if (a === 'ck') {
      it = itemFor('ready'); if (!it) return;
      var kk = b.getAttribute('data-k'), ff = b.getAttribute('data-f');
      var ck2 = T(it).check || (T(it).check = { yt: {}, st: {}, fb: {} });
      if (!ck2[kk]) ck2[kk] = {};
      ck2[kk][ff] = ck2[kk][ff] ? 0 : 1;
      save(); renderReady(host('ready')); return;
    }
    if (a === 'exp' || a === 'expdl' || a === 'expcp') {
      it = itemFor('ready'); if (!it) return;
      var txt9 = pkgText(it);
      var box = document.getElementById('stExpBox'); if (box) box.value = txt9;
      if (a === 'expcp') {
        if (navigator.clipboard) navigator.clipboard.writeText(txt9).then(function () { note('ready', 'الحزمة اتنسخت ✓', true); }).catch(function () { note('ready', 'منسخشش — حدّد النص وانسخه.', false); });
      }
      if (a === 'expdl') {
        try {
          var blob9 = new Blob([txt9], { type: 'text/markdown;charset=utf-8' });
          var url9 = URL.createObjectURL(blob9);
          var a9 = document.createElement('a');
          a9.href = url9; a9.download = ((it.pub && it.pub.title) || it.name || 'video') + '.md';
          document.body.appendChild(a9); a9.click(); a9.remove();
          setTimeout(function () { URL.revokeObjectURL(url9); }, 3000);
          note('ready', 'الملف اتنزل ✓', true);
        } catch (e) { note('ready', 'التنزيل مش متاح هنا.', false); }
      }
      if (a === 'exp') note('ready', 'الحزمة اتجهزت تحت ✓', true);
      return;
    }
    if (a === 'exunapprove') {
      it = itemFor('exit'); if (!it) return; var x7 = T(it).exit; if (x7) { x7.approved = 0; x7.at = ''; } save(); renderExit(host('exit')); return;
    }
  });

  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('[data-view]')) setTimeout(renderAll, 120);
  });
  window.addEventListener('hashchange', function () { setTimeout(renderAll, 150); });
  setTimeout(renderAll, 1200);
  setTimeout(renderAll, 3500);
  window.MOU_STAGE_TOOLS = { render: render, renderAll: renderAll };
})();

;

/* لوحة المعلومات + الحسابات + مراقبة السيرفر — بيانات حقيقية من الوركر، ومفيش أرقام وهمية */
(function(){
  'use strict';
  var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var CACHE = {};
  function esc(x){ return String(x==null?'':x).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
  function num(n){ if(n==null || n==='' || isNaN(Number(n))) return '—'; return Number(n).toLocaleString('en-US'); }
  function tok(){
    try { return window.MOU_TOKEN ? Promise.resolve(window.MOU_TOKEN(false)) : Promise.resolve(''); }
    catch(e){ return Promise.resolve(''); }
  }
  function api(path){
    if (CACHE[path] !== undefined) return Promise.resolve(CACHE[path]);
    return tok().then(function(t){
      var hdr = {}; if (t) hdr['x-mou-tv-session'] = t;
      return fetch(W + path, { cache:'no-store', headers: hdr })
        .then(function(r){ return r.ok ? r.json() : null; })
        .catch(function(){ return null; });
    }).then(function(j){ CACHE[path] = j; return j; });
  }
  function cairo(iso){
    if (!iso) return '—';
    var d = new Date(iso); if (isNaN(d.getTime())) return '—';
    try { return d.toLocaleString('ar-EG', { timeZone:'Africa/Cairo', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }); }
    catch(e){ return d.toISOString().slice(0,16).replace('T',' '); }
  }
  function kv(label, value, sub){
    return '<div class="pgCard" style="cursor:default"><span class="pgI"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span>' +
      '<span style="min-width:0"><b>' + esc(value) + '</b><small>' + esc(label) + (sub ? ' · ' + esc(sub) : '') + '</small></span></div>';
  }
  function libCount(cb){
    fetch('library.json?_=' + Date.now(), { cache:'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(j){
        var items = (j && j.items) || [];
        var vids = items.filter(function(x){ var u = String(x.url || ''); return /\.mp4$/i.test(u) || u.indexOf('/media/') >= 0; });
        cb(vids.length, items.length);
      }).catch(function(){ cb(null, null); });
  }

  /* ---------- لوحة المعلومات ---------- */
  function renderDash(){
    var cards = document.getElementById('dbCards');
    var chBox = document.getElementById('dbChannels');
    var scBox = document.getElementById('dbSchedule');
    var up = document.getElementById('dbUpdated');
    if (!cards) return;
    cards.innerHTML = '<div class="h-empty"><b>بنجيب الأرقام…</b></div>';
    Promise.all([api('/api/channels'), api('/api/schedule')]).then(function(res){
      var ch = (res[0] && res[0].channels) || null;
      var jobs = (res[1] && res[1].jobs) || null;
      libCount(function(nVids){
        var subs = null, views = null, vids = null;
        if (ch && ch.length) {
          subs = ch.reduce(function(s,c){ return s + (Number(c.subs) || 0); }, 0);
          views = ch.reduce(function(s,c){ return s + (Number(c.views) || 0); }, 0);
          vids = ch.reduce(function(s,c){ return s + (Number(c.videos) || 0); }, 0);
        }
        var scheduled = jobs ? jobs.filter(function(j){ return j.status === 'scheduled'; }) : null;
        var pubs = jobs ? jobs.filter(function(j){ return j.status === 'published'; })
          .sort(function(a,b){ return String(b.finishedAt||'').localeCompare(String(a.finishedAt||'')); }) : null;
        var last = pubs && pubs[0];
        cards.innerHTML =
          kv('قنوات متصلة', ch ? ch.length + ' قناة' : 'مفيش بيانات')
          + kv('إجمالي المشتركين', ch ? num(subs) : 'مفيش بيانات')
          + kv('إجمالي المشاهدات', ch ? num(views) : 'مفيش بيانات')
          + kv('فيديوهات على القنوات', ch ? num(vids) : 'مفيش بيانات')
          + kv('فيديوهات في المكتبة', nVids == null ? 'مفيش بيانات' : num(nVids))
          + kv('مجدول دلوقتي', scheduled ? num(scheduled.length) + ' وظيفة' : 'مفيش بيانات')
          + kv('آخر نشر', last ? (last.channelTitle || '—') : (pubs ? 'مفيش نشر مسجل' : 'مفيش بيانات'), last ? cairo(last.finishedAt) : '')
          + kv('آخر تحديث', cairo(new Date().toISOString()));
        if (up) up.textContent = cairo(new Date().toISOString());

        if (chBox) {
          if (!ch) chBox.innerHTML = '<div class="h-empty"><b>مفيش بيانات قنوات</b><span>الـAPI مش راجع أرقام دلوقتي — جرّب تحديث الصفحة.</span></div>';
          else if (!ch.length) chBox.innerHTML = '<div class="h-empty"><b>مفيش قناة متصلة</b><span>اربط قناة من صفحة الحسابات.</span></div>';
          else chBox.innerHTML = ch.map(function(c){
            return '<div class="pgCard" style="cursor:default;margin-bottom:8px"><span class="pgI" style="background:rgba(242,181,60,.16);color:#f2b53c">' + esc(String(c.title||'?').slice(0,1)) + '</span>' +
              '<span style="min-width:0"><b>' + esc(c.title || '—') + (c.handle ? ' · ' + esc(c.handle) : '') + '</b>' +
              '<small>' + num(c.subs) + ' مشترك · ' + num(c.views) + ' مشاهدة · ' + num(c.videos) + ' فيديو</small></span></div>';
          }).join('');
        }
        if (scBox) {
          if (!jobs) { scBox.innerHTML = '<div class="h-empty"><b>مفيش بيانات جدولة</b></div>'; return; }
          var next = scheduled.slice().sort(function(a,b){ return String(a.when).localeCompare(String(b.when)); }).slice(0,4);
          var html = '';
          if (next.length) {
            html += '<div class="h-subhead">جاي</div>' + next.map(function(j){
              return '<div class="pgCard" style="cursor:default;margin-bottom:8px"><span class="pgI" style="background:rgba(255,217,138,.16);color:#ffd98a">' + esc(cairo(j.when)) + '</span>' +
                '<span style="min-width:0"><b>' + esc(j.title || '—') + '</b><small>' + esc(j.channelTitle || '—') + ' · ' + esc(j.privacyStatus || '') + '</small></span></div>';
            }).join('');
          } else {
            html += '<div class="h-empty"><b>مفيش حاجة مجدولة</b><span>الجدولة فاضية دلوقتي.</span></div>';
          }
          if (pubs && pubs.length) {
            html += '<div class="h-subhead">آخر اللي اتنشر</div>' + pubs.slice(0,3).map(function(j){
              return '<div class="pgCard" style="cursor:default;margin-bottom:8px"><span class="pgI" style="background:rgba(34,197,94,.16);color:#4ade80">✓</span>' +
                '<span style="min-width:0"><b>' + esc(j.title || '—') + '</b><small>' + esc(j.channelTitle || '—') + ' · ' + esc(cairo(j.finishedAt)) + (j.url ? ' · <a href="' + esc(j.url) + '" target="_blank" rel="noopener" style="color:#ffd98a">افتح</a>' : '') + '</small></span></div>';
            }).join('');
          }
          scBox.innerHTML = html;
        }
      });
    });
  }

  /* ---------- الحسابات ---------- */
  var EXTRA_ACCOUNTS = [
    { name:'EN@enggrz', sub:'TikTok', platform:'tiktok', why:'مفيش ربط API لتيك توك — ارفع من ستوديو تيك توك', href:'https://www.tiktok.com/tiktokstudio/upload', av:'EN', bg:'#f2b53c' },
    { name:'MO@mouhslah', sub:'TikTok', platform:'tiktok', why:'مفيش ربط API لتيك توك — ارفع من ستوديو تيك توك', href:'https://www.tiktok.com/tiktokstudio/upload', av:'MO', bg:'#ffd98a' },
    { name:'@mouhsalah95', sub:'Facebook', platform:'facebook', why:'النشر يدوي — سجّل طلب من صفحة النشر والتنفيذ من المتصفح', href:'https://www.facebook.com/', av:'f', bg:'#1877f2' }
  ];
  function renderAcc(){
    var box = document.getElementById('acList');
    if (!box) return;
    box.innerHTML = '<div class="h-empty"><b>بنجيب الحسابات…</b></div>';
    api('/api/channels').then(function(j){
      var ch = (j && j.channels) || null;
      var html = '';
      if (!ch) html += '<div class="h-empty"><b>مفيش بيانات من الـAPI</b><span>مش قادر أقرأ الحسابات دلوقتي.</span></div>';
      else if (!ch.length) html += '<div class="h-empty"><b>مفيش قناة يوتيوب متصلة</b><span>اضغط «ربط قناة يوتيوب» فوق.</span></div>';
      else html += ch.map(function(c){
        return '<div class="pgCard" style="cursor:default;align-items:flex-start"><span class="pgI" style="background:rgba(239,68,68,.16);color:#f87171">' + esc(String(c.title||'?').slice(0,1)) + '</span>' +
          '<span style="min-width:0;flex:1"><b>' + esc(c.title || '—') + '</b>' +
          '<small>' + (c.handle ? esc(c.handle) + ' · ' : '') + 'YouTube</small>' +
          '<small>' + num(c.subs) + ' مشترك · ' + num(c.views) + ' مشاهدة · ' + num(c.videos) + ' فيديو</small>' +
          '<small style="margin-top:6px"><span style="color:#4ade80">متصل</span> · <a href="https://www.youtube.com/channel/' + esc(c.id) + '" target="_blank" rel="noopener" style="color:#ffd98a">افتح القناة</a></small></span></div>';
      }).join('');
      html += EXTRA_ACCOUNTS.map(function(a){
        return '<div class="pgCard" style="cursor:default;align-items:flex-start"><span class="pgI" style="background:' + a.bg + '22;color:' + a.bg + '">' + esc(a.av) + '</span>' +
          '<span style="min-width:0;flex:1"><b>' + esc(a.name) + '</b><small>' + esc(a.sub) + '</small>' +
          '<small style="margin-top:6px"><span style="color:#f59e0b">مش متصل</span> · ' + esc(a.why) + '</small>' +
          '<small style="margin-top:4px"><a href="' + esc(a.href) + '" target="_blank" rel="noopener" style="color:#ffd98a">' + (a.platform === 'tiktok' ? 'افتح ستوديو تيك توك' : 'افتح فيسبوك') + '</a></small></span></div>';
      }).join('');
      box.innerHTML = html;
    });
  }

  /* ---------- مراقبة السيرفر ---------- */
  function renderMon(){
    var cards = document.getElementById('mnCards');
    var beat = document.getElementById('mnBeat');
    var at = document.getElementById('mnAt');
    if (!cards) return;
    cards.innerHTML = '<div class="h-empty"><b>بنقرأ حالة السيرفر…</b></div>';
    Promise.all([api('/api/watch/last'), api('/status'), api('/api/schedule')]).then(function(res){
      var last = (res[0] && res[0].last) || null;
      var st = res[1];
      var jobs = (res[2] && res[2].jobs) || null;
      var sched = jobs ? jobs.filter(function(j){ return j.status === 'scheduled'; }).length : null;
      var ageMin = last && last.at ? Math.round((Date.now() - new Date(last.at).getTime()) / 60000) : null;
      cards.innerHTML =
        kv('حالة الوركر', st && st.connected ? 'متصل' : 'مش متصل')
        + kv('الكرون', last ? (last.ok ? 'شغال' : 'فيه خطأ') : 'مفيش نبضة')
        + kv('آخر نبضة', last ? cairo(last.at) : '—', ageMin == null ? '' : 'منذ ' + ageMin + ' دقيقة')
        + kv('وظايف مجدولة', sched == null ? 'مفيش بيانات' : num(sched));
      if (at) at.textContent = last ? cairo(last.at) : '—';
      if (beat) {
        if (!last) { beat.innerHTML = '<div class="h-empty"><b>مفيش نبضة كرون</b><span>الكرون مابيكتبش نبضة دلوقتي.</span></div>'; return; }
        var sc = last.schedule || {};
        beat.innerHTML = '<div class="pgCard" style="cursor:default"><span class="pgI"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>' +
          '<span style="min-width:0"><b>' + esc(cairo(last.at)) + '</b><small>cron ' + esc(last.cron || '—') + ' · فحص ' + num(sc.checked || 0) + ' وظيفة · نشر ' + num(sc.published || 0) + '</small></span></div>';
      }
    });
  }

  function post(path, body){
    return tok().then(function(t){
      var hdr = { 'content-type':'application/json' }; if (t) hdr['x-mou-tv-session'] = t;
      return fetch(W + path, { method:'POST', cache:'no-store', headers: hdr, body: JSON.stringify(body || {}) })
        .then(function(r){ return r.json().catch(function(){ return {}; }); })
        .catch(function(e){ return { state:'failed', reason:String(e && e.message || e) }; });
    });
  }
  function renderCalJobs(){
    var box = document.getElementById('calJobs');
    var cnt = document.getElementById('calJobsCount');
    if (!box) return;
    api('/api/schedule').then(function(j){
      var jobs = (j && j.jobs) || null;
      if (!jobs) { box.innerHTML = '<div class="h-empty"><b>مفيش بيانات جدولة</b></div>'; if (cnt) cnt.textContent = '—'; return; }
      var sched = jobs.filter(function(x){ return x.status === 'scheduled'; })
        .sort(function(a,b){ return String(a.when).localeCompare(String(b.when)); });
      if (cnt) cnt.textContent = sched.length + ' مجدول';
      if (!sched.length) { box.innerHTML = '<div class="h-empty"><b>مفيش حاجة مجدولة</b><span>كل الوظايف خلصت أو اتلغت.</span></div>'; return; }
      box.innerHTML = sched.map(function(x){
        return '<div class="pgCard" style="cursor:default;align-items:center;flex-wrap:wrap;gap:8px">' +
          '<span class="pgI" style="width:auto;padding:0 10px;font-size:12px">' + esc(cairo(x.when)) + '</span>' +
          '<span style="min-width:0;flex:1"><b>' + esc(x.title || '—') + '</b><small>' + esc(x.channelTitle || '—') + ' · ' + esc(x.privacyStatus || '') + ' · ' + esc(x.id) + '</small></span>' +
          '<span style="display:flex;gap:8px"><button class="miniBtn" type="button" data-sched-postpone="' + esc(x.id) + '">تأجيل ساعة</button>' +
          '<button class="miniBtn warn" type="button" data-sched-cancel="' + esc(x.id) + '">إلغاء</button></span></div>';
      }).join('');
    });
  }
  function renderDrafts(){
    var box = document.getElementById('drList');
    if (!box) return;
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem('mouHub.drafts.v3') || '{}'); } catch(e) { raw = null; }
    var keys = raw ? Object.keys(raw) : [];
    var total = 0;
    var html = '';
    keys.forEach(function(k){
      var list = Array.isArray(raw[k]) ? raw[k] : [];
      list.forEach(function(txt){
        total++;
        html += '<div class="pgCard" style="cursor:default;align-items:flex-start;margin-bottom:8px"><span class="pgI"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16"/><path d="M14.5 5.5 18 9 9 18H5.5v-3.5z"/></svg></span>' +
          '<span style="min-width:0"><b style="white-space:normal">' + esc(String(txt).slice(0,160)) + '</b><small>' + esc(k) + '</small></span></div>';
      });
    });
    if (!total) { box.innerHTML = '<div class="h-empty"><b>مفيش مسودات محفوظة على المتصفح ده</b><span>أي مسودة بتتحفظ من صفحة النشر بتظهر هنا.</span></div>'; return; }
    box.innerHTML = '<div class="h-subhead">' + total + ' مسودة</div>' + html;
  }
  document.addEventListener('click', function(e){
    var c = e.target && e.target.closest ? e.target.closest('[data-sched-cancel]') : null;
    if (c) {
      var id = c.getAttribute('data-sched-cancel');
      if (!fpGate('متأكد إنك تلغي الجوب ده؟ مش هيتنشر.', c)) return;
      c.disabled = true;
      post('/api/schedule/cancel', { id: id }).then(function(r){
        delete CACHE['/api/schedule'];
        if (r && r.state === 'ok') renderCalJobs();
        else { c.disabled = false; window.alert((r && r.reason) || 'مش قادر ألغي الجوب.'); }
      });
      return;
    }
    var p = e.target && e.target.closest ? e.target.closest('[data-sched-postpone]') : null;
    if (p) {
      var pid = p.getAttribute('data-sched-postpone');
      api('/api/schedule').then(function(j){
        var job = ((j && j.jobs) || []).filter(function(x){ return x.id === pid; })[0];
        if (!job) return;
        var t = new Date(job.when).getTime();
        var next = new Date(Math.max(Date.now() + 300000, t + 3600000)).toISOString();
        p.disabled = true;
        return post('/api/schedule/update', { id: pid, at: next }).then(function(r){
          delete CACHE['/api/schedule'];
          if (r && r.state === 'ok') renderCalJobs();
          else { p.disabled = false; window.alert((r && r.reason) || 'مش قادر أأجل الجوب.'); }
        });
      });
    }
  });
  document.addEventListener('hub:page', function(e){
    var v = e.detail && e.detail.view;
    if (v === 'dashboard') renderDash();
    else if (v === 'accounts') renderAcc();
    else if (v === 'monitoring') renderMon();
    else if (v === 'calendar') renderCalJobs();
    else if (v === 'drafts') renderDrafts();
  });
  if (location.hash === '#dashboard') setTimeout(renderDash, 400);
})();

;

/* ===== Pass 3: التعليقات + الأتمتة + الفريق — بيانات حقيقية من الوركر ===== */
(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var AR=function(n){return (n==null||isNaN(n))?'—':Number(n).toLocaleString('ar-EG')};
  var DT=function(s){try{return new Date(s).toLocaleDateString('ar-EG',{day:'numeric',month:'short',year:'numeric'})}catch(e){return '—'}};
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
  var tok=null;
  function token(){ if(tok) return Promise.resolve(tok);
    return fetch(W+'/api/session',{credentials:'include',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){tok=j&&j.token||'';return tok}).catch(function(){return ''}); }
  function api(path){ return token().then(function(t){
    return fetch(W+path,{credentials:'include',cache:'no-store',headers:{'x-mou-tv-session':t}}).then(function(r){return r.json()});
  }); }
  var mineCache=null;
  function mine(){ if(mineCache) return Promise.resolve(mineCache);
    return api('/api/mine').then(function(j){ mineCache=(j&&j.items)||[]; return mineCache }).catch(function(){ mineCache=[]; return mineCache }); }

  /* ---------- التعليقات ---------- */
  var cmReady=false;
  function cmFill(){
    var sel=document.getElementById('cmVid'); if(!sel) return;
    if(sel.options.length) return;
    mine().then(function(items){
      if(!items.length){ sel.innerHTML='<option value="">مفيش فيديوهات مسحوبة</option>'; return; }
      var byCh={};
      items.forEach(function(v){ (byCh[v.channelId]=byCh[v.channelId]||[]).push(v) });
      var out='';
      Object.keys(byCh).forEach(function(ch){
        var name = ch==='UCI3x0OaMS6ldInVmii7Uqag' ? '@enggrs' : (ch==='UCtSdIZh4bWckBBs4FK0V63A' ? '@andakmoshkela' : ch);
        out+='<optgroup label="'+esc(name)+'">';
        byCh[ch].sort(function(a,b){return String(b.publishedAt||'').localeCompare(String(a.publishedAt||''))}).forEach(function(v){
          out+='<option value="'+esc(v.videoId||v.id)+'" data-ch="'+esc(ch)+'">'+esc((v.title||'').slice(0,70))+'</option>';
        });
        out+='</optgroup>';
      });
      sel.innerHTML=out;
    });
  }
  function cmRender(j){
    var host=document.getElementById('cmList'), pill=document.getElementById('cmPill');
    if(!host) return;
    if(!j||j.state!=='ok'){ pill.textContent='—'; host.innerHTML='<div class="h-empty"><b>مقدرتش أقرأ التعليقات</b><span>'+esc((j&&j.reason)||'رد غير متوقع من السيرفر')+'</span></div>'; return; }
    if(j.disabled){ pill.textContent='التعليقات مقفولة'; host.innerHTML='<div class="h-empty"><b>التعليقات مقفولة على الفيديو ده</b><span>يوتيوب رجّع إن التعليقات مش مفعّلة عليه.</span></div>'; return; }
    pill.textContent=AR(j.count||0)+' تعليق';
    var th=j.threads||[];
    if(!th.length){ host.innerHTML='<div class="h-empty"><b>مفيش تعليقات على الفيديو ده</b><span>يوتيوب رجّع صفر تعليقات.</span></div>'; return; }
    host.innerHTML=th.map(function(t){
      var rp=(t.replies||[]).map(function(r){
        return '<div style="border-inline-start:2px solid rgba(148,163,184,.28);padding:6px 10px;margin-top:6px"><b style="font-size:11.5px">'+esc(r.author||'')+'</b><div style="font-size:12px;color:#c7d0de;line-height:1.9">'+esc(r.text)+'</div></div>';
      }).join('');
      return '<article class="st-card"><div class="st-h"><b>'+esc(t.author||'—')+'</b><span class="sub" style="font-size:10.5px;color:var(--muted)">'+DT(t.publishedAt)+' · '+AR(t.likes)+' لايك</span></div>'
        +'<div style="font-size:12.5px;line-height:1.95;color:#e8eef8">'+esc(t.text)+'</div>'+rp+'</article>';
    }).join('');
  }
  function cmLoad(){
    var sel=document.getElementById('cmVid'), host=document.getElementById('cmList');
    if(!sel||!host) return;
    var vid=sel.value, ch=(sel.selectedOptions&&sel.selectedOptions[0])?sel.selectedOptions[0].getAttribute('data-ch'):'';
    if(!vid){ host.innerHTML='<div class="h-empty"><b>اختار فيديو الأول</b><span>القايمة بتتبني من الفيديوهات المسحوبة من يوتيوب.</span></div>'; return; }
    document.getElementById('cmPill').textContent='بنقرأ…';
    host.innerHTML='<p class="sub" style="color:var(--muted)">بنقرأ التعليقات…</p>';
    api('/api/comments?videoId='+encodeURIComponent(vid)+(ch?'&channelId='+encodeURIComponent(ch):'')).then(cmRender).catch(function(e){
      host.innerHTML='<div class="h-empty"><b>مقدرتش أقرأ التعليقات</b><span>'+esc(e&&e.message||'خطأ في الشبكة')+'</span></div>';
    });
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('#cmLoad'); if(b){ cmLoad(); return; }
    var pg=e.target.closest&&e.target.closest('[data-pg="comments"],[data-view="comments"]');
    if(pg){ cmFill(); }
  });
  document.addEventListener('change',function(e){ if(e.target&&e.target.id==='cmVid') cmLoad(); });

  /* ---------- الأتمتة ---------- */
  function auRender(w,s,q){
    var host=document.getElementById('auList'), pill=document.getElementById('auPill'); if(!host) return;
    var core=(w&&w.last)?w.last:(w||null);
    var watch=(w&&w.watchLast)?w.watchLast:core;
    var last=(core&&core.at)?new Date(core.at):null;
    var rows=[];
    rows.push({t:'معالج الجدولة — كل دقيقة', d:'بيقرأ الجدول وينشر أي حاجة وقتها جه', v:last?('آخر تشغيل '+last.toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})):'مفيش تشغيل مسجل', ok:!!(core&&core.ok)});
    rows.push({t:'مسح النشر اليومي', d:'كرون يومي الساعة '+new Date(Date.UTC(2026,0,1,21,0)).toLocaleTimeString('ar-EG',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'})+' بتوقيت القاهرة', v:(core&&core.ok)?'مفعّل على السيرفر':'مش متأكد', ok:!!(core&&core.ok)});
    var jobs=(s&&(s.jobs||s.items))||[];
    var sched=jobs.filter(function(j){return (j.status||'')==='scheduled'}).length;
    rows.push({t:'المجدول المستني', d:'وظايف لسه ما اتنشرتش', v:AR(sched)+' وظيفة', ok:true});
    var qn=(q&&(q.count!=null?q.count:(q.items||[]).length))||0;
    rows.push({t:'طابور التنبيهات', d:'تنبيهات مستنية إقرار', v:AR(qn)+' تنبيه', ok:true});
    if(core&&core.schedule) rows.push({t:'آخر دورة نشر', d:'اللي اتفحص واتنشر في آخر نبضة', v:'اتفحص '+AR(core.schedule.checked||0)+' · اتنشر '+AR(core.schedule.published||0), ok:true});
    if(watch) rows.push({t:'مراقبة القنوات', d:'قنوات بتتفحص في كل نبضة', v:AR(watch.channels||0)+' قناة · أخطاء '+AR((watch.errors||[]).length)+' · طابور '+AR(watch.queued||0), ok:!(watch.errors&&watch.errors.length)});
    pill.textContent=(core&&core.ok)?'شغال':'مش متأكد';
    host.innerHTML=rows.map(function(r){
      return '<div class="st-card"><div class="st-h"><b>'+esc(r.t)+'</b><span class="h-pill" style="font-size:10px;'+(r.ok?'':'color:#fca5a5')+'">'+(r.ok?'شغال':'—')+'</span></div><div class="sub" style="font-size:11px;color:var(--muted);line-height:1.8">'+esc(r.d)+'</div><div style="font-size:12px;color:#c7d0de;margin-top:6px">'+esc(r.v)+'</div></div>';
    }).join('');
  }
  var auDone=false;
  function auLoad(){
    if(auDone) return; auDone=true;
    Promise.all([api('/api/watch/last').catch(function(){return null}), api('/api/schedule').catch(function(){return null}), api('/api/alerts/queue').catch(function(){return null})])
      .then(function(a){ auRender(a[0],a[1],a[2]); }).catch(function(){ auDone=false; });
  }

  /* ---------- الفريق ---------- */
  var tmDone=false;
  function tmLoad(){
    if(tmDone) return; tmDone=true;
    Promise.all([api('/api/channels').catch(function(){return null}), api('/api/schedule').catch(function(){return null})]).then(function(a){
      var host=document.getElementById('tmList'), pill=document.getElementById('tmPill'); if(!host) return;
      var chs=(a[0]&&a[0].channels)||[];
      var jobs=(a[1]&&(a[1].jobs||a[1].items))||[];
      var sched=jobs.filter(function(j){return (j.status||'')==='scheduled'}).length;
      pill.textContent='مستخدم واحد';
      host.innerHTML='<div class="st-card"><div class="st-h"><b>محمد صلاح</b><span class="h-pill">مالك</span></div><div class="sub" style="font-size:11px;color:var(--muted);line-height:1.9">كل الصلاحيات: النشر، الجدولة، المكتبة، الإعدادات. الدخول بكود واحد للوحة.</div></div>'
        +'<div class="st-card"><div class="st-h"><b>القنوات المربوطة</b><span class="h-pill">'+AR(chs.length)+'</span></div>'
        +(chs.length?chs.map(function(c){return '<div class="sub" style="font-size:11.5px;color:#c7d0de;line-height:2">'+esc(c.title||'')+' · '+esc(c.handle||'')+'</div>'}).join(''):'<div class="sub" style="font-size:11.5px;color:var(--muted)">مفيش قنوات مربوطة</div>')
        +'</div>'
        +'<div class="st-card"><div class="st-h"><b>الوظايف المسندة</b><span class="h-pill">'+AR(sched)+'</span></div><div class="sub" style="font-size:11px;color:var(--muted);line-height:1.9">'+AR(sched)+' وظيفة مجدولة على الحساب.</div></div>';
    }).catch(function(){ tmDone=false; });
  }

  function onRoute(){
    var h=(location.hash||'').replace('#','');
    if(h==='comments') cmFill();
    if(h==='automation') auLoad();
    if(h==='team') tmLoad();
  }
  window.addEventListener('hashchange',onRoute);
  document.addEventListener('click',function(e){
    var pg=e.target.closest&&e.target.closest('[data-pg]'); if(!pg) return;
    var k=pg.getAttribute('data-pg');
    if(k==='automation') auLoad();
    if(k==='team') tmLoad();
    if(k==='comments') cmFill();
  });
  if(document.readyState!=='loading') setTimeout(onRoute,600); else document.addEventListener('DOMContentLoaded',function(){setTimeout(onRoute,600)});
})();

;

/* ===== لوحة تحكم القنوات الموحدة — بناء على الموك أب، بيانات حقيقية من الوركر ===== */
(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var T=null;
  function tok(){
    if(T) return Promise.resolve(T);
    return fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){T=j&&j.token||null;return T});
  }
  function api(p){
    return tok().then(function(t){
      return fetch(W+p,{cache:'no-store',credentials:'include',headers:t?{'x-mou-tv-session':t}:{}})
        .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json() });
    });
  }
  function fmt(n){ if(n==null||isNaN(n)) return '—'; return Number(n).toLocaleString('en-US'); }
  function pct(n){ if(n==null||isNaN(n)) return null; return (n>0?'+':'')+ (Math.round(n*10)/10) + '%'; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}); }
  function dAr(iso){ try{ return new Date(iso).toLocaleDateString('ar-EG',{day:'numeric',month:'short'}); }catch(e){ return '—'; } }
  function nowAr(){ try{ return new Date().toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }

  var S={period:30, plat:'all', month:'all', data:null, err:null, loading:false};

  function icon(kind){
    if(kind==='youtube') return '<span class="pi yt"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8M10 15.2V8.8l5.2 3.2z"/></svg></span>';
    if(kind==='tiktok') return '<span class="pi tt"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M16.5 3c.4 2.1 1.6 3.4 3.7 3.6v2.6c-1.4.1-2.7-.3-3.9-1.1v5.6c0 3.3-2.3 5.6-5.4 5.6A5.3 5.3 0 0 1 5.4 14c0-3.1 2.4-5.4 5.6-5.3v2.7c-.4-.1-.8-.2-1.2-.2-1.4 0-2.4 1-2.4 2.4 0 1.5 1 2.5 2.4 2.5 1.5 0 2.5-1 2.5-2.6V3z"/></svg></span>';
    if(kind==='facebook') return '<span class="pi fb"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M13.5 21v-7h2.4l.4-2.9h-2.8V9.3c0-.8.2-1.4 1.4-1.4h1.5V5.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.1V14h2.4v7z"/></svg></span>';
    return '<span class="pi all"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/></svg></span>';
  }

  function load(){
    S.loading=true; paintCards();
    var ttf=fetch('https://tiktok-data.surge.sh/data.json',{cache:'no-store'}).then(function(r){return r.json()}).catch(function(){return null});
    var tasks=[api('/api/channels'),api('/api/subs'),api('/api/mine'),api('/api/fb/stats'),ttf];
    return Promise.all(tasks.map(function(p){return p.catch(function(e){return {__err:(e&&e.message)||'network'}})}))
      .then(function(r){
        var ch=r[0], subs=r[1], mine=r[2], fb=r[3], tf=r[4];
        var d={channels:[],history:[],videos:[],fb:null,tiktok:null,errors:{}};
        if(ch && ch.__err) d.errors.channels=ch.__err; else if(ch && Array.isArray(ch.channels)) d.channels=ch.channels;
        if(subs && subs.__err) d.errors.subs=subs.__err; else if(subs && Array.isArray(subs.log)) d.history=subs.log;
        if(mine && mine.__err) d.errors.mine=mine.__err; else if(mine && Array.isArray(mine.items)) d.videos=mine.items;
        if(fb && fb.__err) d.errors.fb=fb.__err; else if(fb && fb.pageId) d.fb=fb;
        var ttv=(tf&&Array.isArray(tf.videos))?tf.videos.filter(function(v){return v.platform==='tiktok'}):[];
        if(ttv.length){
          var tsum=0, tacc={};
          ttv.forEach(function(v){ tsum+=Number(v.views)||0; if(v.account) tacc[v.account]=1; });
          d.tiktok={connected:false,ok:true,views:tsum,videos:ttv.length,accounts:Object.keys(tacc).length,
            why:'مفيش ربط API لتيك توك — الأرقام من فيد الاستوديو (tiktok-data).'};
        } else {
          d.tiktok={connected:false,ok:false,why:'مفيش ربط API لتيك توك — والأرقام مش متاحة دلوقتي.'};
        }
        S.data=d; S.loading=false; S.err=null; paintAll();
      })
      .catch(function(e){ S.loading=false; S.err=(e&&e.message)||'network'; paintAll(); });
  }

  function ytTotals(){
    var d=S.data||{channels:[]};
    var views=0, subs=0, videos=0;
    (d.channels||[]).forEach(function(c){ views+=Number(c.views)||0; subs+=Number(c.subs)||0; videos+=Number(c.videos)||0; });
    return {views:views,subs:subs,videos:videos,n:(d.channels||[]).length};
  }
  function periodStart(){
    var t=new Date(); t.setHours(0,0,0,0); t.setDate(t.getDate()-S.period); return t;
  }
  function chanDelta(chId){
    var log=(S.data&&S.data.history)||[];
    var rows=log.filter(function(r){return r.ch===chId}).sort(function(a,b){return String(a.d).localeCompare(String(b.d))});
    if(!rows.length) return null;
    var start=periodStart();
    var inPeriod=rows.filter(function(r){ try{ return new Date(r.d+'T00:00:00') >= start; }catch(e){ return false } });
    if(inPeriod.length<2) return null;
    var a=inPeriod[0], b=inPeriod[inPeriod.length-1];
    var dv=(Number(b.views)||0)-(Number(a.views)||0);
    var ds=(Number(b.subs)||0)-(Number(a.subs)||0);
    var base=Number(a.views)||0;
    return {from:a.d,to:b.d,dv:dv,ds:ds,pct:base? (dv/base*100) : null,base:base};
  }
  function deltaChip(dl){
    if(!dl) return '<span class="nd-delta flat">مفيش فترة سابقة</span>';
    var p=pct(dl.pct);
    return '<span class="nd-delta'+(dl.dv>0?'':' flat')+'">'+(p||'—')+' <span style="opacity:.75">· '+fmt(dl.dv)+' مشاهدة</span></span>';
  }

  function ytDelta(){
    var chs=(S.data&&S.data.channels)||[], dv=0, base=0, n=0;
    chs.forEach(function(c){ var d=chanDelta(c.id); if(d){ dv+=d.dv; base+=Number(d.base)||0; n++; } });
    if(!n) return null;
    return {dv:dv, pct: base? (dv/base*100) : null};
  }
  function cellYT(){
    var yt=ytTotals(), dl=ytDelta();
    var names=(S.data.channels||[]).map(function(c){ return '<span class="nd-src"><span>'+esc(c.handle||c.title||'قناة')+'</span><b dir="ltr">'+fmt(c.views)+'</b></span>'; }).join('');
    return '<div class="nd-cell c-yt">'
      +'<div class="nd-ch">'+icon('youtube')+'<div class="nm"><b>إجمالي المشاهدات</b><small>يوتيوب · '+fmt(yt.n)+' قناة</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(yt.views)+'</b><span>مشاهدة</span></div>'
      +deltaChip(dl)
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(yt.subs)+'</b><span>مشترك</span></div><div><b dir="ltr">'+fmt(yt.videos)+'</b><span>فيديو</span></div></div>'
      +(names?'<div class="nd-srcs">'+names+'</div>':'')
      +'</div>';
  }
  function cellTT(){
    var t=S.data.tiktok||{};
    if(!t.ok){
      return '<div class="nd-cell c-tt">'
        +'<div class="nd-ch">'+icon('tiktok')+'<div class="nm"><b>مشاهدات تيك توك</b><small>مش متوصل</small></div></div>'
        +'<div class="nd-big"><b style="font-size:18px">غير متاح</b></div>'
        +'<div class="nd-off">'+esc(t.why||'مفيش أرقام متاحة.')+'</div>'
        +'</div>';
    }
    return '<div class="nd-cell c-tt">'
      +'<div class="nd-ch">'+icon('tiktok')+'<div class="nm"><b>مشاهدات تيك توك</b><small>'+fmt(t.accounts)+' حساب · '+fmt(t.videos)+' فيديو</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(t.views)+'</b><span>مشاهدة</span></div>'
      +'<span class="nd-delta flat">مفيش قراءة سابقة</span>'
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(t.videos)+'</b><span>فيديو</span></div><div><b>—</b><span>مشتركين غير متاح</span></div></div>'
      +'<div class="nd-off">'+esc(t.why)+'</div>'
      +'</div>';
  }
  function cellFB(){
    var fb=S.data.fb;
    if(!fb){
      return '<div class="nd-cell c-fb"><div class="nd-ch">'+icon('facebook')+'<div class="nm"><b>فيسبوك</b><small>مش مقروء</small></div></div>'
        +'<div class="nd-big"><b style="font-size:18px">مفيش قراءة</b></div>'
        +'<div class="nd-off">مقدرتش أقرأ صفحة فيسبوك دلوقتي'+(S.data.errors.fb?(' — '+esc(S.data.errors.fb)):'')+'.</div></div>';
    }
    return '<div class="nd-cell c-fb">'
      +'<div class="nd-ch">'+icon('facebook')+'<div class="nm"><b>'+esc(fb.pageName||'صفحة فيسبوك')+'</b><small>صفحة فيسبوك</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(fb.followers)+'</b><span>متابع</span></div>'
      +'<span class="nd-delta flat">مفيش قراءة سابقة</span>'
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(fb.views)+'</b><span>مشاهدة (page_media_view)</span></div><div><b>—</b><span>فيديوهات مش مقروءة</span></div></div>'
      +'</div>';
  }
  function cellTotal(){
    var yt=ytTotals(), fb=S.data.fb, t=S.data.tiktok||{};
    var views=yt.views+(fb?Number(fb.views)||0:0)+(t.ok?Number(t.views)||0:0);
    var people=yt.subs+(fb?Number(fb.followers)||0:0);
    var srcs='يوتيوب'+(fb?' + فيسبوك':'')+(t.ok?' + تيك توك':' — تيك توك مش متوصل');
    return '<div class="nd-cell total">'
      +'<div class="nd-ch">'+icon('all')+'<div class="nm"><b>الإجمالي</b><small>'+srcs+'</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(views)+'</b><span>مشاهدة</span></div>'
      +'<span class="nd-delta flat">المقارنة مش متاحة لإجمالي مختلط</span>'
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(people)+'</b><span>مشترك + متابع</span></div><div><b dir="ltr">'+fmt(yt.videos)+'</b><span>فيديو على يوتيوب</span></div></div>'
      +'</div>';
  }

  function paintCards(){
    var host=document.getElementById('ndCards'); if(!host) return;
    if(S.loading){ host.innerHTML='<div class="nd-cell"><div class="nd-note">بنقرأ الأرقام…</div></div>'; return; }
    if(!S.data){ host.innerHTML='<div class="nd-cell"><div class="nd-note">مفيش بيانات.</div></div>'; return; }
    var p=S.plat;
    if(p==='tiktok'){ host.innerHTML=cellTT()+cellTotal(); return; }
    if(p==='facebook'){ host.innerHTML=cellFB()+cellTotal(); return; }
    if(p==='youtube'){ host.innerHTML=cellYT()+cellTotal(); return; }
    host.innerHTML=cellYT()+cellFB()+cellTT()+cellTotal();
  }

  function months(){
    var log=(S.data&&S.data.history)||[], m={};
    log.forEach(function(r){ var k=String(r.d).slice(0,7); m[k]=1; });
    return Object.keys(m).sort();
  }
  function series(){
    var log=((S.data&&S.data.history)||[]).slice();
    if(S.month!=='all') log=log.filter(function(r){ return String(r.d).slice(0,7)===S.month; });
    var dates={};
    log.forEach(function(r){ dates[r.d]=1 });
    var ds=Object.keys(dates).sort();
    var byCh={};
    log.forEach(function(r){ (byCh[r.ch]=byCh[r.ch]||{})[r.d]=Number(r.views)||0 });
    return {dates:ds,byCh:byCh};
  }
  function paintLine(){
    var host=document.getElementById('ndLine'); if(!host) return;
    var s=series(), d=S.data;
    if(!s.dates.length || !(d.channels||[]).length){
      host.innerHTML='<div class="nd-empty"><b>مفيش سلسلة زمنية</b><span>الوركر بيحفظ قراءة واحدة في اليوم لكل قناة. لسه مفيش قراءتين في الفترة دي.</span></div>';
      return;
    }
    var Wd=Math.max(280, Math.round(host.clientWidth||520)), H=200, padL=52, padR=16, padT=16, padB=26;
    var vals=[];
    (d.channels||[]).forEach(function(c){ Object.keys(s.byCh[c.id]||{}).forEach(function(k){ vals.push(s.byCh[c.id][k]) }) });
    var min=Math.min.apply(null,vals), max=Math.max.apply(null,vals);
    if(min===max){ min=Math.max(0,min-1); max=max+1; }
    var span0=(max-min)||1; min=Math.max(0,min-span0*0.10); max=max+span0*0.10;
    var x=function(i){ return padL + (s.dates.length===1?0:(i*(Wd-padL-padR)/(s.dates.length-1))) };
    var y=function(v){ return padT + (1-(v-min)/(max-min))*(H-padT-padB) };
    var colors=['#ff5a5f','#f59e0b','#f2b53c','#4a9dff'];
    var svg='<svg class="nd-line" viewBox="0 0 '+Wd+' '+H+'" role="img" aria-label="المشاهدات التراكمية">';
    for(var g=0; g<4; g++){
      var gy=padT+(g*(H-padT-padB)/3);
      var gv=Math.round(max-(g*(max-min)/3));
      svg+='<line x1="'+padL+'" y1="'+gy.toFixed(1)+'" x2="'+(Wd-padR)+'" y2="'+gy.toFixed(1)+'" stroke="#1b2540" stroke-width="1"/>';
      svg+='<text x="'+(padL-6)+'" y="'+(gy+3.5).toFixed(1)+'" fill="#7d8aa5" font-size="10" text-anchor="end">'+fmt(gv)+'</text>';
    }
    s.dates.forEach(function(dt,i){
      var lx = Math.min(Wd-padR-24, Math.max(padL+4, x(i)));
      svg+='<text x="'+lx.toFixed(1)+'" y="'+(H-8)+'" fill="#7d8aa5" font-size="10" text-anchor="middle">'+esc(dAr(dt))+'</text>';
    });
    var legend='';
    (d.channels||[]).forEach(function(c,ci){
      var pts=[], col=colors[ci%colors.length];
      s.dates.forEach(function(dt,i){ if(s.byCh[c.id] && s.byCh[c.id][dt]!=null) pts.push([x(i),y(s.byCh[c.id][dt])]); });
      if(!pts.length) return;
      svg+='<polyline fill="none" stroke="'+col+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="'+pts.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' ')+'"/>';
      pts.forEach(function(p){ svg+='<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="2.6" fill="'+col+'"/>' });
      legend+='<span><i style="background:'+col+'"></i>'+esc(c.title||c.handle||'قناة')+'</span>';
    });
    svg+='</svg>';
    host.innerHTML=svg;
    var lg=document.getElementById('ndLegend'); if(lg) lg.innerHTML=legend||'<span class="nd-muted">مفيش سلسلة</span>';
  }
  function paintDonut(){
    var host=document.getElementById('ndDonut'), leg=document.getElementById('ndDonutLegend');
    if(!host||!leg) return;
    var yt=ytTotals().views, fb=S.data.fb?Number(S.data.fb.views)||0:0, t=S.data.tiktok||{};
    var tt=t.ok?Number(t.views)||0:0;
    var tot=yt+fb+tt;
    if(!tot){ host.style.background='conic-gradient(#26314c 0 100%)'; host.innerHTML='<span><b>—</b>مفيش أرقام</span>'; leg.innerHTML='<div><span>مفيش مشاهدات مقروءة</span></div>'; return; }
    var p1=Math.round(yt/tot*100), p2=tt?Math.round(tt/tot*100):0, p3=Math.max(0,100-p1-p2);
    var g='#ff5a5f 0 '+p1+'%', cur=p1;
    if(tt){ g+=', #f2b53c '+cur+'% '+(cur+p2)+'%'; cur+=p2; }
    g+=', #4a9dff '+cur+'% 100%';
    host.style.background='conic-gradient('+g+')';
    host.innerHTML='<span><b dir="ltr">'+p1+'%</b>يوتيوب</span>';
    leg.innerHTML='<div><span><i style="background:#ff5a5f"></i>يوتيوب</span><b dir="ltr">'+fmt(yt)+' · '+p1+'%</b></div>'
      +(tt
        ? '<div><span><i style="background:#f2b53c"></i>تيك توك</span><b dir="ltr">'+fmt(tt)+' · '+p2+'%</b></div>'
        : '<div><span><i style="background:#f2b53c;opacity:.35"></i>تيك توك</span><span>غير متاح</span></div>')
      +'<div><span><i style="background:#4a9dff"></i>فيسبوك</span><b dir="ltr">'+fmt(fb)+' · '+p3+'%</b></div>';
  }
  function paintBars(){
    var host=document.getElementById('ndBars'); if(!host) return;
    host.innerHTML='<div class="nd-empty"><b>مفيش بيانات ديموغرافيا</b><span>الأعمار والجنس بتيجي من YouTube Analytics، ومش مربوط بالوركر. مبنحطش أرقام تقديرية مكانها.</span></div>';
  }
  function paintTable(){
    var host=document.getElementById('ndTableBody'); if(!host) return;
    var d=S.data, rows=[];
    if(S.plat==='tiktok'){
      host.innerHTML='<div class="nd-empty"><b>تيك توك مش متوصل</b><span>مفيش أرقام فيديوهات تيك توك على السيرفر.</span></div>'; return;
    }
    if(S.plat==='facebook'){
      host.innerHTML='<div class="nd-empty"><b>مفيش فيديوهات فيسبوك في البيانات</b><span>الصفحة مربوطة وبترجع متابعين ومشاهدات، لكن مفيش قايمة فيديوهات من الـAPI.</span></div>'; return;
    }
    rows=(d.videos||[]).slice().sort(function(a,b){ return (Number(b.views)||0)-(Number(a.views)||0) }).slice(0,8);
    if(!rows.length){ host.innerHTML='<div class="nd-empty"><b>مفيش فيديوهات مقروءة</b><span>الوركر مش راجع فيديوهات دلوقتي.</span></div>'; return; }
    host.innerHTML=rows.map(function(v){
      var views=Number(v.views)||0, eng=(Number(v.likes)||0)+(Number(v.comments)||0);
      var er=views? (eng/views*100) : null;
      return '<div class="nd-tr">'
        +'<div class="c-th"><img class="nd-thumb" loading="lazy" src="'+esc(v.thumb||'')+'" alt=""></div>'
        +'<div class="c-tt nd-tt"><b>'+esc(v.title||'—')+'</b><small>'+esc(v.channelTitle||'يوتيوب')+' · '+esc(dAr(v.publishedAt))+'</small></div>'
        +'<div class="c-plat"><span class="nd-badge">يوتيوب</span></div>'
        +'<div class="c-views nd-num" dir="ltr">'+fmt(views)+'</div>'
        +'<div class="c-watch nd-muted">غير متاح</div>'
        +'<div class="c-eng nd-num" dir="ltr">'+(er==null?'—':(Math.round(er*10)/10)+'%')+'</div>'
        +'<div class="c-meta"><span class="m">'+fmt(views)+' مشاهدة</span><span class="m">تفاعل '+(er==null?'—':(Math.round(er*10)/10)+'%')+'</span><span class="m nd-muted">وقت المشاهدة غير متاح</span></div>'
        +'</div>';
    }).join('');
  }
  function paintFoot(){
    var el=document.getElementById('ndFoot'); if(!el) return;
    var bits=['الأرقام من الوركر مباشرة: /api/channels و/api/subs و/api/mine و/api/fb/stats'];
    bits.push('آخر قراءة: '+nowAr());
    var log=(S.data&&S.data.history)||[];
    if(log.length){
      var ds=log.map(function(r){return r.d}).sort();
      bits.push('سلسلة المشاهدات من '+dAr(ds[0])+' لـ'+dAr(ds[ds.length-1])+' ('+ds.length+' قراءة محفوظة)');
    }
    if(S.data && S.data.errors && Object.keys(S.data.errors).length){
      bits.push('فيه قراءة فشلت: '+Object.keys(S.data.errors).map(function(k){return k+' ('+S.data.errors[k]+')'}).join('، '));
    }
    el.textContent=bits.join(' · ');
  }
  function paintAll(){ paintCards(); paintLine(); paintDonut(); paintBars(); paintTable(); paintFoot(); }

  function boot(){
    if(!document.getElementById('ndCards')) return;
    var per=document.getElementById('ndPeriod'), plat=document.getElementById('ndPlat');
    if(per) per.addEventListener('change',function(){ S.period=Number(per.value)||30; paintAll(); });
    if(plat) plat.addEventListener('change',function(){ S.plat=plat.value||'all'; syncChips(); paintAll(); });
    Array.prototype.forEach.call(document.querySelectorAll('#hv-dashboard .nd-chip'),function(b){
      b.addEventListener('click',function(){
        S.plat=b.getAttribute('data-p')||'all';
        if(plat) plat.value=S.plat;
        syncChips(); paintAll();
      });
    });
    window.addEventListener('resize',function(){ if(document.getElementById('hv-dashboard').classList.contains('on')) paintLine(); });
    var mo=document.getElementById('ndMonth');
    if(mo) mo.addEventListener('change',function(){ S.month=mo.value; paintLine(); });
    load().then(function(){
      var m=months();
      if(mo){
        mo.innerHTML='<option value="all">كل الشهور</option>'+m.map(function(k){
          var lbl=k; try{ lbl=new Date(k+'-01T00:00:00').toLocaleDateString('ar-EG',{month:'long',year:'numeric'}); }catch(e){}
          return '<option value="'+k+'">'+lbl+'</option>';
        }).join('');
      }
    });
  }
  function syncChips(){
    Array.prototype.forEach.call(document.querySelectorAll('#hv-dashboard .nd-chip'),function(b){
      b.classList.toggle('on', (b.getAttribute('data-p')||'all')===S.plat);
    });
  }
  function setMode(){
    var on=document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on');
    document.body.classList.toggle('nd-dash', !!on);
  }
  document.addEventListener('hub:page',function(e){
    setMode();
    var v=e.detail&&e.detail.view;
    if(v==='dashboard'){ boot(); if(!S.data) load().then(paintAll); }
  });
  if(document.readyState!=='loading') setTimeout(function(){ setMode(); if(document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on')) boot(); },300);
  else document.addEventListener('DOMContentLoaded',function(){ setTimeout(function(){ setMode(); if(document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on')) boot(); },300); });
})();


;

/* الداشبورد والملخص صفحة واحدة: ارتفاع الـiframe بييجي من جوه الصفحة نفسها (postMessage)،
   ومفيش مؤقّت بيعدّل الطول وإنت بتسكرول — عشان السكرول يبقى ناعم ومفيش قفزات. */
(function(){
  var f=document.getElementById('ndFrame'); if(!f) return;
  function setH(h){ h=Number(h)||0; if(h<300) return; if(Math.abs(h-f.offsetHeight)>4) f.style.height=h+'px'; }
  function measure(){ try{ var d=f.contentDocument; if(!d||!d.documentElement) return;
    setH(Math.max(d.documentElement.scrollHeight||0, d.body?d.body.scrollHeight:0)); }catch(e){} }
  f.addEventListener('load',function(){ measure(); setTimeout(measure,800); setTimeout(measure,2500); });
  window.addEventListener('message',function(e){ if(e.origin===location.origin&&e.data&&e.data.ndH) setH(e.data.ndH); });
  window.addEventListener('resize',function(){ setTimeout(measure,250); });
})();

;

/* «أداء القنوات» مخفي لحد ما يبقى فيه سلسلة يومية حقيقية متصلة (٧ أيام على الأقل).
   أول ما القراءات اليومية تتجمع، البلوك بيظهر لوحده — محدش محتاج يفتكره. */
(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var panel=document.getElementById('hPerfPanel'); if(!panel) return;
  function dayKey(x){ return String(x||'').slice(0,10); }
  function render(by, days){
    var host=document.getElementById('hPerfBars'); if(!host) return;
    var max=0; days.forEach(function(d){ if(by[d]>max) max=by[d]; });
    host.innerHTML=days.map(function(d){
      var v=by[d]||0, h=max?Math.max(3,Math.round(v/max*100)):3;
      return '<div class="hb"><span>'+v.toLocaleString('en-US')+'</span><i style="height:'+h+'%"></i><b>'+d.slice(5)+'</b></div>';
    }).join('');
    var pill=document.getElementById('hPerfPill'); if(pill) pill.textContent=days.length+' يوم';
    panel.style.display='';
  }
  function tok(){ return fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){ return r.json(); }).then(function(x){ return (x&&x.token)||''; }).catch(function(){ return ''; }); }
  tok().then(function(t){
    return fetch(W+'/api/subs',{cache:'no-store',credentials:'include',headers:t?{'x-mou-tv-session':t}:{}}).then(function(r){ return r.ok?r.json():null; });
  }).then(function(j){
    var log=(j&&(j.log||j.items))||[], by={};
    log.forEach(function(r){ var k=dayKey(r&&r.d); if(!k) return; by[k]=(by[k]||0)+(Number(r.views)||0); });
    var days=Object.keys(by).sort();
    if(days.length<7) return;
    var run=1,best=1;
    for(var i=1;i<days.length;i++){
      var gap=(new Date(days[i])-new Date(days[i-1]))/86400000;
      run=(gap===1)?run+1:1;
      if(run>best) best=run;
    }
    if(best<7) return;                       /* قراءات متفرقة، مش سلسلة */
    var tail=days.slice(-14);
    /* لازم يكون فيه ٧ أيام متصلة في آخر السلسلة نفسها */
    if(tail.length<7) return;
    var consec=1; for(var k=tail.length-1;k>0;k--){ if((new Date(tail[k])-new Date(tail[k-1]))/86400000===1) consec++; else break; }
    if(consec<7) return;
    render(by, tail);
  }).catch(function(){});
})();

;

/* حارس التحديث: لو الملفات المكاشّة قديمة، نمسحها ونعمل reload مرة واحدة — محدش يفضل على نسخة قديمة. */
(function(){
  var BUILD='v228';
  if(sessionStorage.getItem('hub.upd')==='1'){ sessionStorage.removeItem('hub.upd'); return; }
  fetch('/sw.js?_='+Date.now(),{cache:'no-store'}).then(function(r){ return r.text(); }).then(function(t){
    var m=/hub-shell-(v\d+)/.exec(t||'');
    if(!m||m[1]===BUILD) return;
    sessionStorage.setItem('hub.upd','1');
    (window.caches?caches.keys():Promise.resolve([])).then(function(ks){
      return Promise.all(ks.map(function(k){ return caches.delete(k); }));
    }).then(function(){ location.reload(); });
  }).catch(function(){});
})();

;

(function(){
  var meta=null;
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function mergeSrv(){ var s2=document.getElementById('pubFile'); if(!s2||!meta) return Promise.resolve(0);
    var tk=(window.MOU_TOKEN?window.MOU_TOKEN(false):Promise.resolve(''))||Promise.resolve('');
    return Promise.resolve(tk).then(function(t){return fetch(RO2+'/api/library',{cache:'no-store',headers:t?{'x-mou-tv-session':t}:{}})}).then(function(r){return r.ok?r.json():null}).then(function(j){
      var have={}; [].forEach.call(s2.options,function(o){have[String(o.value).replace(/^srv:/,'')]=1});
      var add=0; ((j&&j.items)||[]).forEach(function(i){ if(i.kind!=='video') return; var k=String(i.id||i.file); if(have[k]||have[String(i.file)]||meta[k]) return;
        var o=document.createElement('option'); o.value='srv:'+k; o.textContent=i.title||i.name||i.file||k; s2.appendChild(o); meta[k]=i; have[k]=1; add++ });
      return add }).catch(function(){return 0}) }
  function loadMeta(){ if(meta) return Promise.resolve(meta);
    return fetch('library.json',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){meta={};(j.items||[]).forEach(function(i){meta[i.file||i.id]=i});return meta}).catch(function(){meta={};return meta}) }
  var VID='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 4.5 2.5L10 14.5z"/></svg>';
  var CK='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
  var ov,sel,btn,cur='',jobs=null,flt='all',ttq=null;
  var MIRR2={'ramadan-coming':'up_1e66a802b4344c5a88527f0fa4642a60','three-rajab':'up_aba5b17dbed8477aa8c937a7714256ce','rajab-sin':'up_4eb1abb51c6d4ff0b48f48ae274fc967'};
  var RO2='https://mou-tv-publisher.mhdslh95.workers.dev';
  function jobKey(u){u=String(u||'');var m=/\/media\/(up_[A-Za-z0-9]+)/.exec(u);if(m)return m[1];m=/tiktok-data\.surge\.sh\/media\/([\w-]+)\.mp4/.exec(u);if(m)return MIRR2[m[1]]||null;m=/\/library\/([^\/?#]+)$/.exec(u);return m?m[1]:null}
  function cairo(iso){try{return new Date(iso).toLocaleString('ar-EG',{timeZone:'Africa/Cairo',weekday:'long',day:'numeric',month:'numeric',hour:'numeric',minute:'2-digit'})}catch(e){return iso}}
  function cairoD(iso){try{return new Date(iso).toLocaleDateString('ar-EG',{timeZone:'Africa/Cairo',day:'numeric',month:'numeric'})}catch(e){return iso}}
  function loadJobs(){ if(jobs) return Promise.resolve(jobs);
    var tk=(window.MOU_TOKEN?window.MOU_TOKEN(false):Promise.resolve(''))||Promise.resolve('');
    return Promise.resolve(tk).then(function(t){return fetch(RO2+'/api/schedule',{cache:'no-store',headers:t?{'x-mou-tv-session':t}:{}})}).then(function(r){return r.ok?r.json():null}).then(function(j){jobs=(j&&j.jobs)?j.jobs:false;return jobs}).catch(function(){jobs=false;return jobs}) }
  function loadTT(){ ttq=null; var tk=(window.MOU_TOKEN?window.MOU_TOKEN(false):Promise.resolve(''))||Promise.resolve('');
    return Promise.resolve(tk).then(function(t){return fetch(RO2+'/api/tt',{cache:'no-store',headers:t?{'x-mou-tv-session':t}:{}})}).then(function(r){return r.ok?r.json():null}).then(function(j){ttq=(j&&j.items)?j.items:[];return ttq}).catch(function(){ttq=[];return ttq}) }
  window.fpTTBadges=function(key){ if(!ttq) return ''; return ttq.filter(function(x){return jobKey(x.libraryUrl)===key}).map(function(x){
    var w=x.when?(' · '+cairo(x.when)):'';
    var pl=(String(x.platform||'tiktok')==='facebook')?'فيسبوك':'تيك توك';
    var an=(String(x.account||'')==='fb:page')?'صفحة @mouhsalah95':(String(x.account||'')==='fb:personal')?'الحساب الشخصي':x.account;
    if(x.status==='done') return '<span class="fp-b pub">'+pl+' اتنشر · '+esc(an)+(x.url?' · <a style="color:inherit" href="'+esc(x.url)+'" target="_blank" rel="noopener">الرابط</a>':'')+'</span>';
    if(x.status==='failed') return '<span class="fp-b bad">'+pl+' فشل · '+esc(an)+(x.reason?' · '+esc(x.reason):'')+'</span>';
    if(x.status==='canceled') return '<span class="fp-b can">'+pl+' ملغي · '+esc(an)+'</span>';
    return '<span class="fp-b sch">'+pl+' '+(x.mode==='schedule'?'مجدول (مستني التنفيذ)':'مطلوب (مستني التنفيذ)')+' · '+esc(an)+w+'</span>'}).join('') };
  function statusOf(key){ if(jobs===false) return {unk:true,f:''}; var by={};
    jobs.forEach(function(j){ if(jobKey(j.libraryUrl)!==key) return; var ch=j.channelTitle||'قناة',rk={published:3,scheduled:2,failed:1,canceled:0}[j.status]; if(rk==null) return; var c=by[ch]; if(!c||rk>c.rk||(rk===c.rk&&String(j.when)>String(c.j.when))) by[ch]={rk:rk,j:j}; });
    var out=[],f='new'; Object.keys(by).forEach(function(ch){var j=by[ch].j;
      if(j.status==='published'){out.push('<span class="fp-b pub">اتنشر · '+esc(ch)+' · '+esc(cairoD(j.finishedAt||j.when))+'</span>');f=f==='sch'?'both':(f==='both'?f:'pub')}
      else if(j.status==='scheduled'){out.push('<span class="fp-b sch">مجدول · '+esc(ch)+' · '+esc(cairo(j.when))+'</span>');f=f==='pub'?'both':(f==='both'?f:'sch')}
      else if(j.status==='failed'){out.push('<span class="fp-b bad">فشل · '+esc(ch)+'</span>')}
      else out.push('<span class="fp-b can">ملغي · '+esc(ch)+'</span>') });
    var tb=window.fpTTBadges(key); if(tb){out.push(tb); if(f==='new') f='sch'}
    if(!out.length) out.push('<span class="fp-b new">لسه ما اتنشرش (مفيش نشر ولا جدولة على اللوحة)</span>');
    return {html:out.join(''),f:f} }
  function init(){
    sel=document.getElementById('pubFile'); if(!sel||sel.getAttribute('data-fp')) return; sel.setAttribute('data-fp','1');
    sel.classList.add('fp-hid');
    btn=document.createElement('button'); btn.type='button'; btn.className='fp-btn';
    sel.parentNode.insertBefore(btn,sel);
    ov=document.createElement('div'); ov.className='fp-ov';
    ov.innerHTML='<div class="fp-sheet" role="dialog" aria-label="اختيار الفيديو"><div class="fp-hd"><h3>اختار الفيديو</h3><input class="fp-q" type="search" placeholder="ابحث بالعنوان"><div class="fp-fl"><button type="button" data-f="all" class="on">الكل</button><button type="button" data-f="new">لسه ما اتنشرش</button><button type="button" data-f="sch">مجدول</button><button type="button" data-f="pub">اتنشر</button></div></div><div class="fp-list"></div><div class="fp-ft"><button type="button" class="fp-no">إلغاء</button><button type="button" class="fp-ok">اختار</button></div></div>';
    document.body.appendChild(ov);
    btn.onclick=open;
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    ov.querySelector('.fp-no').onclick=close;
    ov.querySelector('.fp-ok').onclick=function(){ if(cur&&cur!==sel.value){sel.value=cur;sel.dispatchEvent(new Event('change',{bubbles:true}))} close(); paint() };
    ov.querySelector('.fp-q').oninput=draw;
    [].forEach.call(ov.querySelectorAll('.fp-fl button'),function(b){b.onclick=function(){flt=b.getAttribute('data-f');[].forEach.call(ov.querySelectorAll('.fp-fl button'),function(x){x.classList.toggle('on',x===b)});draw()}});
    sel.addEventListener('change',paint);
    new MutationObserver(paint).observe(sel,{childList:true});
    paint();
  }
  function paint(){ if(!btn)return; var o=sel.options[sel.selectedIndex];
    btn.innerHTML='<span class="fp-th" style="width:40px;height:32px;border-radius:8px">'+VID.replace(/26/g,'18')+'</span><span class="fp-t">'+esc(o?o.text:'اختار الفيديو')+'</span><span class="fp-chev">▾</span>'; }
  function open(){ cur=sel.value; Promise.all([loadMeta().then(mergeSrv),loadJobs(),loadTT()]).then(function(){ ov.classList.add('on'); document.body.style.overflow='hidden'; ov.querySelector('.fp-q').value=''; draw(); var s=ov.querySelector('.fp-card.sel'); if(s) s.scrollIntoView({block:'center'}); }) }
  function close(){ ov.classList.remove('on'); document.body.style.overflow='' }
  function draw(){
    var q=(ov.querySelector('.fp-q').value||'').trim().toLowerCase(), h='';
    [].forEach.call(sel.options,function(o){ if(!o.value) return; if(q&&o.text.toLowerCase().indexOf(q)<0) return;
      var key=o.value.replace(/^(srv|dua):/,''), m=meta[key]||{}, parts=[], st=/^dua:/.test(o.value)?{html:'<span class="fp-b unk">مش معروف</span>',f:'unk'}:(statusOf(key)||{html:'',f:''});
      if(flt==='new'&&st.f!=='new') return; if(flt==='sch'&&st.f!=='sch'&&st.f!=='both') return; if(flt==='pub'&&st.f!=='pub'&&st.f!=='both') return;
      if(st.unk) st={html:'<span class="fp-b unk">مش معروف (مقدرتش أقرا الجدولة)</span>',f:'unk'};
      if(m.duration) parts.push('⏱ '+esc(m.duration)); if(m.date) parts.push(esc(m.date)); if(o.parentNode&&o.parentNode.label&&/دعاء/.test(o.parentNode.label)) parts.push('باكات الدعاء');
      if(/مش على السيرفر/.test(o.text)) parts.push('مش على السيرفر');
      h+='<div class="fp-card'+(o.value===cur?' sel':'')+'" data-v="'+esc(o.value)+'"><div class="fp-th">'+VID+'</div><div class="fp-in"><div class="fp-nm">'+esc(o.text.replace(/ — مش على السيرفر$/,''))+'</div><div class="fp-mt">'+(parts.join(' · ')||'—')+'</div><div class="fp-bd">'+st.html+'</div></div><div class="fp-ck">'+CK+'</div></div>'; });
    var L=ov.querySelector('.fp-list'); L.innerHTML=h||'<div class="fp-empty">مفيش فيديو بالاسم ده</div>';
    [].forEach.call(L.querySelectorAll('.fp-card'),function(c){c.onclick=function(){cur=c.getAttribute('data-v');draw()}});
  }
  var t=setInterval(function(){ if(document.getElementById('pubFile')){ init(); if(sel&&sel.getAttribute('data-fp')) clearInterval(t) } },400);
})();

;

(function(){
  function show(msg,okTxt,noTxt,danger,cb){
    var o=document.createElement('div');o.className='fd-ov';
    var b=document.createElement('div');b.className='fd-box';b.setAttribute('role','alertdialog');
    var p=document.createElement('p');p.className='fd-msg';p.textContent=msg;b.appendChild(p);
    var r=document.createElement('div');r.className='fd-row';
    function done(v){o.remove();if(v&&cb)cb()}
    if(noTxt){var n=document.createElement('button');n.type='button';n.className='fd-no';n.textContent=noTxt;n.onclick=function(){done(false)};r.appendChild(n)}
    var k=document.createElement('button');k.type='button';k.className='fd-ok'+(danger?' danger':'');k.textContent=okTxt;k.onclick=function(){done(true)};r.appendChild(k);
    b.appendChild(r);o.appendChild(b);o.addEventListener('click',function(e){if(e.target===o)done(false)});document.body.appendChild(o);k.focus();
  }
  window.fpAlert=function(msg){show(msg,'تمام','',false)};
  window.fpGate=function(msg,el){
    if(el&&el.__fdok){el.__fdok=false;return true}
    show(msg,'أيوه، كمّل','إلغاء',true,function(){if(el){el.__fdok=true;el.click();setTimeout(function(){el.__fdok=false},300)}});
    return false;
  };
})();

;

(function(){
  var RO3='https://mou-tv-publisher.mhdslh95.workers.dev', plat='tiktok', acc='@mouhslah', ov, armed=0, picking=0;
  var MIRR3={'up_1e66a802b4344c5a88527f0fa4642a60':'ramadan-coming','up_aba5b17dbed8477aa8c937a7714256ce':'three-rajab','up_4eb1abb51c6d4ff0b48f48ae274fc967':'rajab-sin'};
  var CH={
    tiktok:[{a:'@mouhslah',t:'@mouhslah'},{a:'@enggrs',t:'@enggrs'}],
    facebook:[{a:'fb:page',t:'صفحة @mouhsalah95'},{a:'fb:page:b',t:'صفحة «عندك مشكلة؟»'},{a:'fb:personal',t:'الحساب الشخصي'}]
  };
  function toUrl(v){ var k=String(v||'').replace(/^srv:/,''); if(MIRR3[k]) return 'https://tiktok-data.surge.sh/media/'+MIRR3[k]+'.mp4'; if(/^up_/.test(k)) return RO3+'/media/'+k; if(/\.mp4$/.test(k)) return 'https://tiktok-numbers.surge.sh/library/'+k; return ''; }
  function el(id){ return ov.querySelector('#'+id) }
  function isPage(){ return plat==='facebook' && (acc==='fb:page'||acc==='fb:page:b') }
  function curVideo(){ var s=document.getElementById('pubFile'), o=s&&s.options[s.selectedIndex]; return {url:toUrl(s&&s.value), name:o?o.text:'اختار الفيديو'} }
  function paintVid(){ var v=curVideo(); el('ttVidName').textContent=v.name; el('ttVid').setAttribute('data-ok', v.url?'1':'') }
  function btns(){
    el('ttOk').style.display = isPage() ? 'none' : '';
    el('ttPub').style.display = isPage() ? '' : 'none';
    el('ttSched').style.display = isPage() ? '' : 'none';
    el('ttNote').textContent = isPage()
      ? 'الصفحة بتتنشر بالـAPI من الهب. مفيش حاجة بتتنشر غير لما تضغط الزرار وتأكد تاني. حد ميتا ٣٠ ريلز في ٢٤ ساعة.'
      : plat==='facebook'
        ? 'الحساب الشخصي بيتنشر يدوي: الطلب بيتسجل هنا والتنفيذ من المتصفح بأمر مو الصريح لكل طلب.'
        : 'ده بيسجل طلب بس. التنفيذ بيتم من استوديو تيك توك بعد موافقتك، والحالة بتبان في اختيار الفيديو.';
  }
  function setPlat(p){
    plat=p; acc=CH[p][0].a;
    el('ttHd').textContent = p==='facebook' ? 'نشر على فيسبوك' : 'طلب نشر على تيك توك';
    var c=el('ttAcc'); c.innerHTML='';
    CH[p].forEach(function(x){ var b=document.createElement('button'); b.type='button'; b.textContent=x.t; if(x.a===acc) b.className='on';
      b.onclick=function(){ acc=x.a; [].forEach.call(c.querySelectorAll('button'),function(y){y.classList.toggle('on',y===b)}); btns() }; c.appendChild(b) });
    btns();
  }
  function init(){
    var go=document.getElementById('pubGo'); if(!go||go.getAttribute('data-tt')) return; go.setAttribute('data-tt','1');
    var b=document.createElement('button'); b.type='button'; b.className='tt-open'; b.textContent='طلب نشر / جدولة على تيك توك'; go.parentNode.insertBefore(b,go.nextSibling);
    var f=document.createElement('button'); f.type='button'; f.className='tt-open fb'; f.textContent='نشر / جدولة على فيسبوك'; b.parentNode.insertBefore(f,b.nextSibling);
    ov=document.createElement('div'); ov.className='fp-ov';
    ov.innerHTML='<div class="fp-sheet" role="dialog"><div class="fp-hd"><h3 id="ttHd">نشر</h3></div><div class="fp-list" style="display:block"><p class="tt-msg" id="ttNote"></p><div class="tt-acc" id="ttAcc"></div>'
      +'<div class="tt-fld"><span>الفيديو</span><button type="button" class="tt-pick" id="ttVid"><span id="ttVidName">اختار الفيديو</span><i>▾</i></button></div>'
      +'<div class="tt-fld">الكابشن<textarea id="ttCap" maxlength="2200"></textarea></div>'
      +'<div class="tt-fld"><span>الجدولة (اختياري)</span><div class="tt-2"><label>اليوم<input id="ttDate" type="date"></label><label>الساعة<input id="ttTime" type="time"></label></div><span class="tt-hint">سيبه فاضي لو عايزه فوراً — التوقيت بتوقيت القاهرة</span></div>'
      +'<p class="tt-msg" id="ttMsg"></p></div><div class="fp-ft"><button type="button" class="fp-no">إلغاء</button><button type="button" class="fp-ok" id="ttOk">سجّل الطلب</button><button type="button" class="fp-ok" id="ttPub" style="display:none">انشر دلوقتي</button><button type="button" class="fp-ok" id="ttSched" style="display:none">جدول</button></div></div>';
    document.body.appendChild(ov);
    b.onclick=function(){open('tiktok')}; f.onclick=function(){open('facebook')};
    ov.addEventListener('click',function(e){if(e.target===ov)close()});
    ov.querySelector('.fp-no').onclick=close;
    el('ttVid').onclick=pickVideo;
    el('ttOk').onclick=submitRequest;
    el('ttPub').onclick=function(){ arm(this, function(){ publishPage(false) }) };
    el('ttSched').onclick=function(){ arm(this, function(){ publishPage(true) }) };
  }
  function pickVideo(){
    var pb=document.querySelector('.fp-btn'); if(!pb) return;
    picking=1; ov.classList.remove('on'); document.body.style.overflow='';
    pb.click();
    var t0=Date.now(), opened=0;
    function back(){
      picking=0; paintVid();
      var m=el('ttMsg'); m.className='tt-msg'; m.textContent = curVideo().url ? '' : 'الملف ده مالوش رابط على المكتبة.';
      ov.classList.add('on'); document.body.style.overflow='hidden';
    }
    var iv=setInterval(function(){
      var pOn=!!document.querySelector('.fp-ov.on .fp-list');
      if(!opened){ if(pOn) opened=1; else if(Date.now()-t0>5000){ clearInterval(iv); back() } return }
      if(!pOn){ clearInterval(iv); back() }
    },200);
  }
  function arm(btn, fn){
    if (armed > Date.now()) { armed = 0; btn.textContent = btn.getAttribute('data-t') || btn.textContent; fn(); return }
    armed = Date.now() + 7000; btn.setAttribute('data-t', btn.textContent); btn.textContent = 'متأكد؟ اضغط تاني';
    setTimeout(function(){ if (armed && Date.now() >= armed) { armed = 0; btn.textContent = btn.getAttribute('data-t') } }, 7100);
  }
  function open(p){ setPlat(p); armed=0; var v=curVideo(); el('ttVidName').textContent=v.name; el('ttVid').setAttribute('data-ok', v.url?'1':'');
    var t=(document.getElementById('pubTitle')||{}).value||'', d=(document.getElementById('pubDesc')||{}).value||''; el('ttCap').value=(d||t);
    el('ttDate').value=''; el('ttTime').value='';
    var m=el('ttMsg'); m.className='tt-msg'; m.textContent = v.url ? '' : 'الملف ده مالوش رابط على المكتبة، مش ممكن يتعمل له طلب.';
    ov.classList.add('on'); document.body.style.overflow='hidden' }
  function close(){ ov.classList.remove('on'); document.body.style.overflow=''; armed=0 }
  function whenIso(){ var d=el('ttDate').value, t=el('ttTime').value; if(!d && !t) return {iso:''};
    if(!d || !t) return {err:'اختار اليوم والساعة مع بعض، أو سيبهم فاضيين للنشر الفوري.'};
    var x=new Date(d+'T'+t+':00+02:00'); if(isNaN(x.getTime())) return {err:'التاريخ أو الساعة مش صح.'};
    return {iso:x.toISOString(), ms:x.getTime()} }
  function vals(){ var v=curVideo(); if(!v.url) return {err:'اختار فيديو من المكتبة الأول.'};
    var cap=el('ttCap').value.trim(); if(!cap) return {err:'اكتب الكابشن الأول.'};
    var w=whenIso(); if(w.err) return {err:w.err};
    return {url:v.url, cap:cap, iso:w.iso, ms:w.ms, title:(document.getElementById('pubTitle')||{}).value||''} }
  function tok(){ var t=(window.MOU_TOKEN?window.MOU_TOKEN(true):Promise.resolve(''))||Promise.resolve(''); return Promise.resolve(t).then(function(x){ if(!x) throw new Error('مفيش توكن جلسة'); return x }) }
  function submitRequest(){ var v=vals(), m=el('ttMsg'); if(v.err){ m.className='tt-msg err'; m.textContent=v.err; return }
    m.className='tt-msg'; m.textContent='بنسجّل الطلب…';
    tok().then(function(t){ return fetch(RO3+'/api/tt',{method:'POST',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify({platform:plat,account:acc,libraryUrl:v.url,caption:v.cap,title:v.title,when:v.iso})}) })
      .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})})
      .then(function(x){ if(x.ok&&x.j.ok){ m.className='tt-msg ok'; m.textContent='اتسجل الطلب ('+acc+'). لسه مانتنشرش، مستني التنفيذ بأمرك.' } else { m.className='tt-msg err'; m.textContent='الطلب ما اتسجلش: '+((x.j&&x.j.reason)||'خطأ')+'. مفيش حاجة اتنشرت.' } })
      .catch(function(e){ m.className='tt-msg err'; m.textContent='الطلب ما اتسجلش: '+((e&&e.message)||'خطأ في الشبكة')+'. مفيش حاجة اتنشرت.' }) }
  function publishPage(sched){ var v=vals(), m=el('ttMsg'); if(v.err){ m.className='tt-msg err'; m.textContent=v.err; return }
    if(sched && !v.iso){ m.className='tt-msg err'; m.textContent='اختار اليوم والساعة الأول عشان تجدول.'; return }
    if(sched && v.ms && v.ms < Date.now()+60000){ m.className='tt-msg err'; m.textContent='وقت الجدولة لازم يكون بعد دقيقة على الأقل.'; return }
    var iso = sched ? v.iso : '';
    var isB = acc==='fb:page:b';
    var ep = isB ? '/api/fb-b/reel' : '/api/fb/reel';
    var who = isB ? 'صفحة «عندك مشكلة؟»' : 'صفحة @mouhsalah95';
    m.className='tt-msg'; m.textContent= iso ? ('بنجدول على '+who+'…') : ('بننشر على '+who+'…');
    tok().then(function(t){ return fetch(RO3+ep,{method:'POST',headers:{'content-type':'application/json','x-mou-tv-session':t},body:JSON.stringify({libraryUrl:v.url,caption:v.cap,title:v.title,when:iso})}) })
      .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})})
      .then(function(x){
        if(x.ok&&x.j.ok){ m.className='tt-msg ok';
          m.innerHTML = (x.j.state==='scheduled' ? 'اتجدول على الصفحة. ' : 'اتنشر على الصفحة. ') + (x.j.url ? '<a href="'+x.j.url+'" target="_blank" rel="noopener">الرابط</a>' : '');
        } else { m.className='tt-msg err'; m.textContent='ما حصلش: '+((x.j&&x.j.reason)||'خطأ')+'. مفيش حاجة اتنشرت.' } })
      .catch(function(e){ m.className='tt-msg err'; m.textContent='ما حصلش: '+((e&&e.message)||'خطأ في الشبكة')+'. مفيش حاجة اتنشرت.' }) }
  var t=setInterval(function(){ if(document.getElementById('pubGo')){ init(); if(document.getElementById('pubGo').getAttribute('data-tt')) clearInterval(t) } },400);
})();

;

/* ===== المكتب: غرفة isometric بـ SVG خفيف، كل مكتب شغلة حقيقية من اللوحة ===== */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var S=30, C=0.866, WALL=2.5;
  function P(x,y,z){ return [(x-y)*C*S, (x+y)*0.5*S - z*S]; }
  function pts(a){ return a.map(function(p){ var q=P(p[0],p[1],p[2]); return q[0].toFixed(1)+','+q[1].toFixed(1); }).join(' '); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function ar(n){ return (typeof n==='number'&&isFinite(n))?n.toLocaleString('ar-EG'):'—'; }
  function tok(){ return fetch(W+'/api/session',{credentials:'include',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}).catch(function(){return ''}); }
  function api(p){ return tok().then(function(t){ return fetch(W+p,{credentials:'include',cache:'no-store',headers:t?{'x-mou-tv-session':t}:{}}).then(function(r){return r.json()}).catch(function(){return null}); }); }

  var DESKS=[
    {k:'script',  short:'السكريبت', name:'السكريبت',           view:'drafts',    accent:'#ffd98a', shirt:'#ffd98a', skin:'#f0c9a4', unit:'مسودة', n:null, st:'wait'},
    {k:'ideas',   short:'الأفكار',  name:'الأفكار',            view:'ideas',     accent:'#fbbf24', shirt:'#d97706', skin:'#e8b98e', unit:'فكرة',  n:null, st:'wait'},
    {k:'publish', short:'النشر',    name:'النشر والجدولة',     view:'publish',   accent:'#3b82f6', shirt:'#2563eb', skin:'#c98f63', unit:'مجدول', n:null, st:'wait'},
    {k:'channels',short:'القنوات',  name:'القنوات والإحصائيات',view:'analytics', accent:'#ef4444', shirt:'#dc2626', skin:'#f2d0b0', unit:'فيديو', n:null, st:'wait'},
    {k:'library', short:'المكتبة',  name:'المكتبة والتصميم',   view:'plib',      accent:'#105a64', shirt:'#105a64', skin:'#b8784f', unit:'ملف',   n:null, st:'wait'},
    {k:'follow',  short:'المتابعة', name:'المتابعة',           view:'comments',  accent:'#ec4899', shirt:'#db2777', skin:'#e0ab7d', unit:'تنبيه', n:null, st:'wait'},
    {k:'ai-grok',   short:'جروك',   name:'جروك',   view:'models', kind:'ai',  accent:'#9aa9c7', shirt:'#1c3158', skin:'#e6c3a1', unit:'موديل', n:null, st:'off'},
    {k:'ai-gemini', short:'جيميناي',name:'جيميناي',view:'models', kind:'ai',  accent:'#4285f4', shirt:'#1a73e8', skin:'#f2d0b0', unit:'موديل', n:null, st:'off'},
    {k:'ai-openai', short:'شات جي بي تي', name:'شات جي بي تي', view:'models', kind:'ai', accent:'#105a64', shirt:'#105a64', skin:'#c98f63', unit:'موديل', n:null, st:'off'},
    {k:'ai-claude', short:'كلود',   name:'كلود',   view:'models', kind:'ai',  accent:'#d97757', shirt:'#b45309', skin:'#f0c9a4', unit:'موديل', n:null, st:'off'},
    {k:'muse',      short:'ميوس',   name:'ميوس',   view:'models', kind:'ext', accent:'#ffd98a', shirt:'#c9971f', skin:'#e8b98e', unit:'موقع',  n:null, st:'site'},
    {k:'flo',       short:'فلو',    name:'فلو',    view:'models', kind:'ext', accent:'#105a64', shirt:'#105a64', skin:'#b8784f', unit:'موقع',  n:null, st:'site'}
  ];
  var COLX=[0.5,3.1,5.7], ROWY=[1.0,3.6];
  DESKS.forEach(function(d,i){ d.grp = i<6 ? 'work' : 'models'; d.tasks=[]; });
  function layout(){
    var c={work:0,models:0};
    DESKS.forEach(function(d){ var j=c[d.grp]++; d.gx=COLX[j%3]; d.gy=ROWY[Math.floor(j/3)]; });
  }
  layout();
  var GROUP='work';

  function cairoDay(dt){ try { return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(dt); } catch(e){ return new Date(dt).toISOString().slice(0,10); } }
  function planStore(){ try{ return JSON.parse(localStorage.getItem('mouHub.tasks.v1')||'{}'); }catch(e){ return {}; } }
  function tKey(){ return cairoDay(new Date()); }
  function isChk(id){ var a=planStore(), k=tKey(); return !!(a[k] && a[k][id]); }
  function toggleChk(id){ var a=planStore(), k=tKey(); a[k]=a[k]||{}; if(a[k][id]) delete a[k][id]; else a[k][id]={at:new Date().toISOString()}; try{ localStorage.setItem('mouHub.tasks.v1', JSON.stringify(a)); }catch(e){} }

  function poly(a,fill,extra){ return '<polygon points="'+pts(a)+'" fill="'+fill+'"'+(extra||'')+'/>'; }
  function box(x,y,w,d,h,top,left,right){
    return poly([[x,y,h],[x+w,y,h],[x+w,y+d,h],[x,y+d,h]],top,' class="of-top"')
      + poly([[x,y+d,h],[x+w,y+d,h],[x+w,y+d,0],[x,y+d,0]],left)
      + poly([[x+w,y,h],[x+w,y+d,h],[x+w,y+d,0],[x+w,y,0]],right);
  }
  function wallRect(x1,y1,x2,y2,z1,z2,fill,extra){
    return poly([[x1,y1,z1],[x2,y2,z1],[x2,y2,z2],[x1,y1,z2]],fill,extra);
  }
    /* ===== مشهد الصف الجانبي: عمال روبوت (أبيض + حلقة زرقاء) ===== */
  var RB={};
  function rbDefs(){
    return '<defs>'
    +'<linearGradient id="rbWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1626"/><stop offset=".62" stop-color="#122036"/><stop offset="1" stop-color="#0a1526"/></linearGradient>'
    +'<radialGradient id="rbKey" cx=".74" cy="-.05" r=".95"><stop offset="0" stop-color="#bfe6ff" stop-opacity=".26"/><stop offset=".45" stop-color="#5aa8dd" stop-opacity=".08"/><stop offset="1" stop-color="#0a1526" stop-opacity="0"/></radialGradient>'
    +'<linearGradient id="rbFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#182a42"/><stop offset=".3" stop-color="#101d30"/><stop offset="1" stop-color="#070d17"/></linearGradient>'
    +'<linearGradient id="rbBody" x1=".1" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#e6ecf8"/><stop offset=".42" stop-color="#e4ecf8"/><stop offset="1" stop-color="#93a5bd"/></linearGradient>'
    +'<linearGradient id="rbHead" x1=".15" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#e6ecf8"/><stop offset=".55" stop-color="#e8f0fb"/><stop offset="1" stop-color="#a9b8cd"/></linearGradient>'
    +'<linearGradient id="rbDesk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6faff"/><stop offset=".22" stop-color="#ccd7e7"/><stop offset="1" stop-color="#5a6c8a"/></linearGradient>'
    +'<linearGradient id="rbScr" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#f2b53c"/><stop offset=".45" stop-color="#3aa5e4"/><stop offset="1" stop-color="#0d456e"/></linearGradient>'
    +'<radialGradient id="rbRing"><stop offset=".34" stop-color="#e6ecf8" stop-opacity=".98"/><stop offset=".52" stop-color="#f2b53c" stop-opacity=".95"/><stop offset=".8" stop-color="#2aa6ef" stop-opacity=".5"/><stop offset="1" stop-color="#2aa6ef" stop-opacity="0"/></radialGradient>'
    +'<linearGradient id="rbRefl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd4ff" stop-opacity=".17"/><stop offset="1" stop-color="#8fd4ff" stop-opacity="0"/></linearGradient>'
    +'</defs>';
  }
  function rbRoom(){
    var o='';
    o+='<rect x="0" y="0" width="390" height="262" fill="url(#rbFloor)"/>';
    o+='<rect x="0" y="0" width="390" height="172" fill="url(#rbWall)"/>';
    o+='<rect x="0" y="0" width="390" height="172" fill="url(#rbKey)"/>';
    // خط الأفق + شريط إضاءة
    o+='<rect x="0" y="170" width="390" height="2" fill="#7fd2ff" opacity=".22"/>';
    o+='<rect x="0" y="172" width="390" height="26" fill="#0d1a2b" opacity=".55"/>';
    // خطوط الأرضية باتجاه نقطة التلاشي
    for(var i=0;i<9;i++){ var x0=-40+i*58; o+='<line x1="'+x0+'" y1="262" x2="195" y2="172" stroke="rgba(150,195,255,.07)" stroke-width="1"/>'; }
    // انعكاس أرضي لامع
    o+='<rect x="0" y="196" width="390" height="66" fill="url(#rbRefl)" opacity=".5"/>';
    return o;
  }
  var LASTSTEP = 0;
  function rbDesk(d, idx, cx, baseY, s){
    var sr = LAST ? scoreDesk(d, LAST) : null;
    var col = sr ? scoreColor(sr.score) : '#5b6a82';
    var work = d.st==='work', ac = d.accent||'#3b82f6';
    var o='<g class="of-desk" data-desk="'+idx+'" data-view="'+d.view+'" transform="translate('+cx.toFixed(1)+','+baseY.toFixed(1)+') scale('+s.toFixed(3)+')">';
    o+='<title>'+esc(d.name)+'</title>';
    // كرسي
    o+='<rect x="12" y="-104" width="10" height="54" rx="5" fill="#16233a" stroke="rgba(150,190,255,.14)"/>';
    o+='<rect x="-2" y="-30" width="26" height="6" rx="3" fill="#16233a"/>';
    var dl = (-(idx*0.75)%4.6).toFixed(2), dlh = (-(idx*0.75+0.9)%7.5).toFixed(2), dlb = (-(idx*1.13)%6.2).toFixed(2);
    o+='<g class="of-bot" style="animation-delay:'+dl+'s">';
    // جسم الروبوت
    o+='<rect x="-10" y="-98" width="28" height="36" rx="13" fill="url(#rbBody)"/>';
    o+='<rect x="-13" y="-97" width="8" height="12" rx="4" fill="#cdd9ea"/>';
    o+='<rect x="-1" y="-86" width="9" height="9" rx="2" fill="#2aa6ef" opacity=".6"/>';
    o+='<rect x="1" y="-104" width="9" height="9" rx="3.5" fill="#bcc9dd"/>';
    o+='<g class="of-head" style="animation-delay:'+dlh+'s">';
    // رأس
    o+='<rect x="-9" y="-128" width="27" height="25" rx="12.5" fill="url(#rbHead)"/>';
    o+='<path d="M-9 -116 a12.5 12.5 0 0 0 12 13 l0 -13z" fill="#c6d3e6" opacity=".5"/>';
    o+='<ellipse class="of-eye" style="animation-delay:'+dlb+'s" cx="-3" cy="-117" rx="2.7" ry="1.8" fill="#123049" opacity=".85"/>';
    // الحلقة الزرقاء المضيئة
    o+='<circle cx="10" cy="-116" r="12" fill="url(#rbRing)" opacity="'+(work?'.95':'.72')+'"/>';
    o+='<circle class="of-ring" cx="10" cy="-116" r="4.6" fill="#e6ecf8" opacity=".96"/>';
    o+='<circle cx="10" cy="-116" r="8" fill="none" stroke="#f2b53c" stroke-width="1.7" opacity=".95"/>';
    o+='</g>';
    // دراعات على اللابتوب
    o+='<path d="M-7 -86 q-11 6 -17 19" stroke="url(#rbBody)" stroke-width="6.5" stroke-linecap="round" fill="none"/>';
    o+='<path d="M1 -82 q-9 9 -15 15" stroke="#d3deee" stroke-width="5.5" stroke-linecap="round" fill="none" opacity=".92"/>';
    o+='</g>';
    // المكتب
    o+='<rect x="-30" y="-58" width="60" height="8" rx="3" fill="url(#rbDesk)"/>';
    o+='<rect x="-28" y="-50" width="56" height="28" rx="4" fill="#101c2e" stroke="rgba(150,195,255,.18)"/>';
    o+='<rect x="-28" y="-50" width="56" height="3" rx="1.5" fill="'+ac+'" opacity=".8"/>';
    o+='<rect x="-26" y="-22" width="5" height="22" rx="2" fill="#16233a"/>';
    o+='<rect x="20" y="-22" width="5" height="22" rx="2" fill="#16233a"/>';
    // لابتوب
    o+='<path d="M-32 -60 l24 0 l-3 7 l-24 0 z" fill="#e9f0fc"/>';
    o+='<g transform="rotate(-9 -24 -60)"><rect x="-35" y="-88" width="23" height="28" rx="2.5" fill="#0b1829" stroke="#2b4560" stroke-width=".8"/><rect class="of-screen" x="-33" y="-86" width="19" height="24" rx="1.5" fill="url(#rbScr)" opacity="'+(work?'.95':'.62')+'"/></g>';
    o+='<ellipse cx="-24" cy="-42" rx="30" ry="10" fill="#5ec8ff" opacity=".13"/>';
    o+='</g>';
    // انعكاس تحت المكتب
    o+='<ellipse cx="'+cx.toFixed(1)+'" cy="'+(baseY+2).toFixed(1)+'" rx="'+(34*s).toFixed(1)+'" ry="6" fill="#040b1c" opacity=".35"/>';
    o+='<rect x="'+(cx-22*s).toFixed(1)+'" y="'+(baseY+2).toFixed(1)+'" width="'+(44*s).toFixed(1)+'" height="34" fill="url(#rbRefl)" opacity=".45"/>';
    // رقم المكتب — الحجم بيتصغّر مع زحمة المكاتب عشان مايتلخبطش مع اللي جنبه
    var step = (typeof LASTSTEP==='number' && LASTSTEP>0) ? LASTSTEP : 60;
    var row = idx%2;
    var br = Math.max(5.6, Math.min(7.2, step*0.16));
    var bx = cx - 21*s, by = baseY - 54*s;
    o+='<g><circle cx="'+bx.toFixed(1)+'" cy="'+by.toFixed(1)+'" r="'+br.toFixed(1)+'" fill="#0d1a2c" stroke="'+col+'" stroke-width="1.1" stroke-opacity=".85"/><text x="'+bx.toFixed(1)+'" y="'+(by+br*0.42).toFixed(1)+'" text-anchor="middle" font-size="'+(br*1.25).toFixed(1)+'" font-weight="800" fill="#cfe0f5" font-family="inherit">'+ar(idx+1)+'</text></g>';
    // الدرجة تحت المكتب — عرضها محسوب من المسافة بين المكاتب، وصفّين متبادلين عشان مايتصادموش
    var pw=Math.max(20, Math.min(46, step-3)), ph=Math.max(15, Math.min(21, pw*0.46));
    var py=baseY+6+row*(ph+3);
    o+='<g class="of-score"><rect x="'+(cx-pw/2).toFixed(1)+'" y="'+py.toFixed(1)+'" width="'+pw.toFixed(1)+'" height="'+ph.toFixed(1)+'" rx="'+(ph/2).toFixed(1)+'" fill="#08121f" stroke="'+col+'" stroke-opacity=".6" stroke-width="1.2"/>';
    o+='<text x="'+cx.toFixed(1)+'" y="'+(py+ph*0.72).toFixed(1)+'" text-anchor="middle" font-size="'+Math.max(9,Math.min(15,pw*0.33)).toFixed(1)+'" font-weight="900" fill="'+col+'" font-family="inherit">'+(sr?ar(sr.score):'—')+'</text></g>';
    return o;
  }

  function render(){
    var vis=[], gi=0;
    DESKS.forEach(function(d,i){ if(d.grp===GROUP){ vis.push({d:d,i:i,g:gi}); gi++; } });
    var n=vis.length;
    var svg='<svg viewBox="0 0 390 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="مكتب الشغل" preserveAspectRatio="xMidYMid meet">';
    svg+=rbDefs()+rbRoom();
    var step = n>1 ? (330/(n-1)) : 0;
    LASTSTEP = step;
    vis.forEach(function(v,j){
      var sc = n>1 ? (0.70 + 0.30*(j/(n-1))) : 1;
      var cx = 30 + step*j;
      var by = 212 - (n-1-j)*3.4;
      svg+=rbDesk(v.d, j, cx, by, sc);
    });
    svg+='</svg>';
    var host=document.getElementById('ofScene'); if(!host) return;
    host.innerHTML=svg;
    var leg=document.getElementById('ofLegend');
    if(leg){ leg.innerHTML=vis.map(function(v){ var d=v.d, i=v.g;
      var c = d.st==='work'?'#22c55e':(d.st==='done'?'#f2b53c':(d.st==='off'?'#5b6a82':(d.st==='site'?'#f2b53c':'#f59e0b')));
      var w = d.st==='work'?'شغال':(d.st==='done'?'خلص':(d.st==='off'?'محتاج مفتاح':(d.st==='site'?'موقع بحساب':'مستني')));
      var tk2=d.tasks||[], dn2=0; for(var q=0;q<tk2.length;q++){ if(tk2[q].s==='done') dn2++; }
      var cnt = tk2.length ? (' · مهام '+ar(dn2)+'/'+ar(tk2.length)) : '';
      var num = d.n==null ? '' : (' · '+ar(d.n)+' '+esc(d.unit));
      return '<button type="button" class="of-leg of-legb" data-desk="'+v.i+'" data-view="'+d.view+'"><b>'+(i+1)+'</b><i style="background:'+c+'"></i>'+esc(d.short)+num+' · '+w+cnt+'</button>';
    }).join(''); }
    var workN=vis.filter(function(v){return v.d.st==='work'}).length;
    var readyN=vis.filter(function(v){return v.d.st==='work'||v.d.st==='site'}).length;
    var pill=document.getElementById('ofPill'); if(pill) pill.textContent = GROUP==='models' ? (ar(readyN)+' جاهز من '+ar(vis.length)) : (ar(workN)+' شغال من '+ar(vis.length));
    var tabs=document.querySelectorAll('#ofTabs .of-tab');
    for(var ti2=0;ti2<tabs.length;ti2++){ tabs[ti2].classList.toggle('on', tabs[ti2].getAttribute('data-grp')===GROUP); }
  }
  var loaded=false, loading=false;
  function draftsN(){ try{ var raw=JSON.parse(localStorage.getItem('mouHub.drafts.v3')||'{}'); return Object.keys(raw||{}).length; }catch(e){ return 0; } }
  var LAST=null;
  function buildTasks(D){
    var T={}, today=D.today;
    function mk(k,arr){ T[k]=arr; }
    var drafts=D.drafts, ideasN=D.ideas, libN=D.lib, mineN=D.mine, alN=D.al;
    var man=function(id,label,who,ev){ return {id:id,t:label,s:isChk(id)?'done':'open',manual:true,who:isChk(id)?who:'لسه محدش شيّك',ev:ev||'مهمة خطة يومية — بتتشيّك بإيدك',at:isChk(id)?(planStore()[tKey()]||{})[id].at:null}; };
    // السكريبت
    mk('script',[
      {t: drafts>0 ? 'راجع المسودات المحفوظة' : 'مفيش مسودات محتاجة مراجعة', s: drafts>0?'open':'done', ev: drafts>0 ? (ar(drafts)+' مسودة على المتصفح لسه محتاجة مراجعة') : 'المخزن فاضي (٠ مسودة)', who:'المتصفح (مخزن المسودات)'},
      man('script-plan','اكتب سكريبت لفيديو جديد','أنت','خطة يومية')
    ]);
    // الأفكار
    mk('ideas',[
      {t: ideasN>0 ? 'اقرا الأفكار المخزنة' : 'مفيش أفكار مستنية', s: ideasN>0?'open':'done', ev: ideasN>0 ? (ar(ideasN)+' فكرة في المخزن مستنية تتحول لفيديو') : 'المخزن فاضي', who:'السيرفر (مخزن الأفكار)'},
      man('ideas-plan','اقترح ٣ أفكار جديدة','أنت','خطة يومية')
    ]);
    // النشر
    mk('publish',[
      {t:'فيديوهات النهاردة اتنشرت', s: (today.pub>0?'done':(today.sch>0?'open':'done')), ev: 'مجدول النهاردة: '+ar(today.sch)+' · اتنشر: '+ar(today.pub), who:'يوتيوب (جدول النشر)'},
      {t:'جدولة فيديو للنهاردة', s: today.sch>0?'done':'open', ev: today.sch>0 ? ('فيه '+ar(today.sch)+' مجدول النهاردة') : 'مفيش أي فيديو مجدول النهاردة', who:'السيرفر (جدول النشر)'}
    ]);
    // القنوات
    mk('channels',[
      {t:'فيديوهات القناة متسجلة', s: mineN>0?'done':'open', ev: ar(mineN)+' فيديو متسجل من يوتيوب', who:'يوتيوب (API)'},
      man('channels-plan','راجع أرقام آخر فيديو','أنت','خطة يومية')
    ]);
    // المكتبة
    mk('library',[
      {t:'ملفات المكتبة متسجلة', s: libN>0?'done':'open', ev: ar(libN)+' ملف في المكتبة', who:'السيرفر (المكتبة)'},
      man('library-plan','ارفع ملف جديد للمكتبة','أنت','خطة يومية')
    ]);
    // المتابعة
    mk('follow',[
      {t:'طابور التنبيهات فاضي', s: alN>0?'open':'done', ev: alN>0 ? (ar(alN)+' تنبيه مستني') : 'الطابور فاضي (٠)', who:'السيرفر (طابور التنبيهات)'},
      man('follow-plan','رد على تعليق واحد على الأقل','أنت','خطة يومية')
    ]);
    // الموديلات
    var AI=[['ai-grok','جروك','grok'],['ai-gemini','جيميناي','gemini'],['ai-openai','شات جي بي تي','openai'],['ai-claude','كلود','claude']];
    AI.forEach(function(a){
      var st=D.ai&&D.ai[a[2]]; var ready=!!(st&&st.ready);
      mk(a[0],[
        {t:a[1]+' جاهز على موقعه', s:'done', ev:'موقع بحساب — الدخول في المتصفح'+(ready?'، وكمان مفتاح على السيرفر':''), who:'مو (حساب '+a[1]+')'},
        man(a[0]+'-plan','اشتغل على '+a[1]+' النهاردة','أنت','خطة يومية')
      ]);
    });
    mk('muse',[
      {t:'موس جاهز على muse.ai', s:'done', ev:'موقع بحساب — الدخول في المتصفح', who:'مو (حساب ميتا)'},
      man('muse-plan','اشتغل على فيديو على موس','أنت','خطة يومية')
    ]);
    mk('flo',[
      {t:'جوجل فلو جاهز', s:'done', ev:'flow.google.com — بحساب جوجل', who:'مو (حساب جوجل)'},
      man('flo-plan','اشتغل على خلفية على فلو','أنت','خطة يومية')
    ]);
    return T;
  }
  function applyTasks(D){
    var T=buildTasks(D);
    DESKS.forEach(function(d){
      d.tasks = T[d.k] || [];
      var done=d.tasks.filter(function(x){return x.s==='done'}).length;
      if(d.kind==='ai'){ var r=(LAST&&LAST.ai&&LAST.ai[d.k.replace('ai-','')]&&LAST.ai[d.k.replace('ai-','')].ready); d.st = r ? 'work' : 'site'; }
      else if(d.kind==='ext'){ d.st='site'; }
      else if(d.kind!=='ai'){ d.st = done>0 ? 'work' : 'wait'; }
    });
  }
  var loadingAt=0, tries=0;
  function scoresStore(){ try{ return JSON.parse(localStorage.getItem('mouHub.scores.v1')||'{}'); }catch(e){ return {}; } }
  function saveScores(o){ try{ localStorage.setItem('mouHub.scores.v1', JSON.stringify(o)); }catch(e){} }
  function scoreDesk(d, D){
    var tk=d.tasks||[]; if(!tk.length) return null;
    var wsum=0, wdone=0, why=[];
    tk.forEach(function(t){ var w=t.manual?1:2; wsum+=w; if(t.s==='done') wdone+=w; });
    var base = wsum ? Math.round(100*wdone/wsum) : 0;
    why.push('مهام خلصت '+ar(tk.filter(function(t){return t.s==='done'}).length)+' من '+ar(tk.length)+' (وزن الدليل أقوى من مهمة الخطة) = '+ar(base));
    var pen=0;
    if(d.k==='publish'){
      if(D.failed){ var f=20*D.failed; pen+=f; why.push('نشر فشل: '+ar(D.failed)+' (−'+ar(f)+')'); }
      if(D.late){ var l=15*D.late; pen+=l; why.push('مجدول فات معاده: '+ar(D.late)+' (−'+ar(l)+')'); }
      if(D.redo){ var r=10*D.redo; pen+=r; why.push('اتلغى واتعمل تاني: '+ar(D.redo)+' (−'+ar(r)+')'); }
    }
    if(d.k==='follow' && D.al>0){ pen+=10; why.push('تنبيهات مستنية رد: '+ar(D.al)+' (−١٠)'); }
    if(d.k==='script' && D.drafts>0){ pen+=5; why.push('مسودات واقفة: '+ar(D.drafts)+' (−٥)'); }
    var sc = Math.max(0, Math.min(100, base-pen));
    if(!why.length) why.push('مفيش دليل سلبي النهاردة');
    return {score:sc, base:base, pen:pen, why:why, done:tk.filter(function(t){return t.s==='done'}).length, total:tk.length};
  }
  function scoreColor(v){ return v>=80 ? '#22c55e' : (v>=60 ? '#f59e0b' : '#ef4444'); }
  function persistScores(){
    var all=scoresStore(), k=tKey(), day={};
    DESKS.forEach(function(d){ var r=scoreDesk(d, LAST||{}); if(r) day[d.k]={s:r.score, b:r.base, p:r.pen, w:r.why}; });
    all[k]=day; saveScores(all);
    return all;
  }
  function last7(all, key){
    var out=[], now=new Date();
    for(var i=6;i>=0;i--){ var dt=new Date(now.getTime()-i*86400000), kk=cairoDay(dt);
      var v = all[kk] && all[kk][key] ? all[kk][key].s : null; out.push({d:kk, v:v}); }
    return out;
  }
  function renderDashScore(){
    var card=document.getElementById('dashScoreCard'); if(!card) return;
    var rows=DESKS.map(function(d){ return {d:d, r:scoreDesk(d, LAST||{})}; }).filter(function(x){ return x.r; });
    if(!rows.length) return;
    rows.sort(function(a,b){ return b.r.score-a.r.score; });
    var avg=Math.round(rows.reduce(function(a,x){return a+x.r.score},0)/rows.length);
    var setT=function(id,v){ var el=document.getElementById(id); if(el) el.textContent=v; };
    setT('dsAvg', ar(avg));
    setT('dsTop', rows[0].d.short+' '+ar(rows[0].r.score));
    setT('dsLow', rows[rows.length-1].d.short+' '+ar(rows[rows.length-1].r.score));
    setT('dsN', ar(rows.length)+' من ١٢');
    var strip=document.getElementById('dsStrip');
    if(strip){
      var byDesk={}; rows.forEach(function(x){ byDesk[x.d.k]=x; });
      strip.innerHTML = DESKS.map(function(d){
        var x=byDesk[d.k];
        var sc = x ? x.r.score : null;
        var c = sc==null ? '#5b6a82' : scoreColor(sc);
        return '<b title="'+esc(d.name)+'"><i style="background:'+c+'"></i>'+esc(d.short)+' <em style="color:'+c+'">'+(sc==null?'—':ar(sc))+'</em></b>';
      }).join('');
    }
  }
  function renderScorePage(){
    var host=document.getElementById('scoreList'); if(!host) return;
    var all=persistScores(), k=tKey(), day=all[k]||{};
    var rows=DESKS.map(function(d){ return {d:d, r:scoreDesk(d, LAST||{})}; }).filter(function(x){ return x.r; });
    rows.sort(function(a,b){ return b.r.score-a.r.score; });
    var avg = rows.length ? Math.round(rows.reduce(function(a,x){return a+x.r.score},0)/rows.length) : 0;
    var pill=document.getElementById('scPill'); if(pill) pill.textContent='متوسط النهاردة '+ar(avg)+' من ١٠٠';
    host.innerHTML = rows.map(function(x){
      var d=x.d, r=x.r, c=scoreColor(r.score), tr=last7(all, d.k);
      var bars = tr.map(function(t,i){ var h = t.v==null?3:Math.max(3, Math.round(t.v*0.26)); return '<i class="'+(i===6?'today':'')+'" style="height:'+h+'px;background:'+(t.v==null?'#1b2b45':c)+';opacity:'+(t.v==null?'.5':(i===6?'1':'.55'))+'" title="'+t.d+': '+(t.v==null?'—':t.v)+'"></i>'; }).join('');
      return '<div class="scRow"><div class="scTop"><span class="scNm">'+esc(d.name)+'</span><span class="scNum" style="color:'+c+'">'+ar(r.score)+'</span></div>'
        + '<div class="scBar"><i style="width:'+r.score+'%;background:'+c+'"></i></div>'
        + '<div class="scWhy">'+r.why.map(function(w){return esc(w)}).join(' · ')+'</div>'
        + '<div class="scTrend">'+bars+'</div></div>';
    }).join('') || '<p class="pub-note" style="margin:0">مفيش مهام النهاردة، فمفيش تقييم.</p>';
    var note=document.getElementById('ofScoreNote');
    if(note) note.textContent='متوسط النهاردة '+ar(avg)+' من ١٠٠ على '+ar(rows.length)+' مكتب';
  }
  document.addEventListener('hub:page', function(e){ if(e && e.detail && e.detail.view==='score'){ if(!loaded) load(); renderScorePage(); } });
  function load(){
    if(loaded) return;
    if(loading && (Date.now()-loadingAt)<9000) return;
    loading=true; loadingAt=Date.now(); render();
    Promise.all([api('/api/schedule'),api('/api/ideas'),api('/api/library'),api('/api/mine'),api('/api/alerts/queue'),api('/api/ai/status')]).then(function(r){
      var sch=r[0], ideas=r[1], lib=r[2], mine=r[3], al=r[4], ais=r[5];
      var now=Date.now(), jobs=(sch&&sch.jobs)||[];
      var up=jobs.filter(function(j){ return j.status==='scheduled' && j.when && new Date(j.when).getTime()>now; }).length;
      var pubd=jobs.filter(function(j){ return j.status==='published'; }).length;
      var tdy=cairoDay(new Date());
      var todayJobs=jobs.filter(function(j){ return j.when && cairoDay(new Date(j.when))===tdy && (j.status==='scheduled'||j.status==='published'); });
      var todayPub=todayJobs.filter(function(j){ return j.status==='published'; }).length;
      var set=function(k,n){ DESKS.forEach(function(d){ if(d.k===k){ d.n=n; } }); };
      var n1=draftsN(); set('script', n1);
      var n2=(ideas&&ideas.count)||0; set('ideas', n2);
      set('publish', up);
      var n4=(mine&&mine.count)||0; set('channels', n4);
      var n5=(lib&&lib.count)||0; set('library', n5);
      var n6=(al&&al.count)||0; set('follow', n6);
      var failedN=jobs.filter(function(j){ return j.status==='failed'||j.status==='error'; }).length;
      var lateN=jobs.filter(function(j){ return j.status==='scheduled' && j.when && new Date(j.when).getTime()<now; }).length;
      var titles={}; jobs.forEach(function(j){ if(j.title && j.status!=='canceled') titles[j.title]=1; });
      var redoN=jobs.filter(function(j){ return j.status==='canceled' && j.when && cairoDay(new Date(j.when))===tdy && j.title && titles[j.title]; }).length;
      LAST={drafts:n1, ideas:n2, lib:n5, mine:n4, al:n6, ai:(ais&&ais.providers)||{}, today:{sch:todayJobs.length, pub:todayPub}, failed:failedN, late:lateN, redo:redoN};
      applyTasks(LAST);
      persistScores();
      renderScorePage();
      renderDashScore();
      loaded=true; loading=false; render();
      var note=document.getElementById('ofNote');
      if(note) note.textContent='المهام بتتحسب من بيانات حقيقية: مسودات المتصفح ('+ar(n1)+') · أفكار ('+ar(n2)+') · مجدول النهاردة ('+ar(todayJobs.length)+' منهم اتنشر '+ar(todayPub)+') · فيديوهات يوتيوب ('+ar(n4)+') · ملفات المكتبة ('+ar(n5)+') · تنبيهات ('+ar(n6)+') · مفاتيح الموديلات ('+ar(Object.keys(LAST.ai).filter(function(k){return LAST.ai[k]&&LAST.ai[k].ready}).length)+' من ٤). المهمة اللي ملهاش دليل بتفضل مفتوحة لحد ما تتشيّك بإيدك.';
    }).catch(function(){ loading=false; loaded=false; tries++; render(); if(tries<4) setTimeout(load, 1500*tries); });
  }
  document.addEventListener('hub:page', function(e){ if(e && e.detail && e.detail.view==='office') load(); });
  window.addEventListener('hashchange', function(){ if((location.hash||'').replace('#','')==='office') load(); });
  setTimeout(function(){ if(!loaded) load(); }, 1200);
  function openDesk(i){
    var d=DESKS[i]; if(!d) return;
    var sh=document.getElementById('ofSheet'), ti=document.getElementById('ofShTitle'), sub=document.getElementById('ofShSub'), list=document.getElementById('ofShList'), warn=document.getElementById('ofShWarn');
    if(!sh||!list) return;
    var tk=d.tasks||[], dn=tk.filter(function(x){return x.s==='done'}).length;
    ti.textContent=d.name+' — مهام النهاردة';
    var dstr; try{ dstr=new Date().toLocaleDateString('ar-EG',{day:'2-digit',month:'2-digit',year:'numeric'}); }catch(e){ dstr=cairoDay(new Date()); }
    sub.textContent='خلص '+ar(dn)+' من '+ar(tk.length)+' · '+dstr+' (القاهرة)';
    var sr2 = LAST ? scoreDesk(d, LAST) : null;
    var scBlock = sr2 ? ('<div class="of-shScore"><b style="color:'+scoreColor(sr2.score)+'">'+ar(sr2.score)+'</b><span>درجة النهاردة من ١٠٠<br>'+sr2.why.map(function(w){return esc(w)}).join(' · ')+'</span></div>') : '';
    list.innerHTML=scBlock+tk.map(function(x,ix){
      var col = x.s==='done'?'#22c55e':(x.s==='key'?'#5b6a82':'#f59e0b');
      var lbl = x.s==='done'?'خلصت':(x.s==='key'?'مستنية مفتاح':'لسه');
      var tag = '<span class="of-shTag" style="color:'+col+';border-color:'+col+'55;background:'+col+'1a">'+lbl+'</span>';
      var chk = x.manual ? '<button type="button" class="of-shChk'+(x.s==='done'?' on':'')+'" data-chk="'+esc(x.id)+'" data-deskidx="'+i+'" aria-label="شيّك">'+(x.s==='done'?'✓':'')+'</button>' : '';
      var who = x.at ? (' · '+String(x.at).slice(0,10)) : '';
      return '<div class="of-shRow"><i class="of-shDot" style="background:'+col+'"></i><div class="of-shTxt"><b>'+esc(x.t)+'</b><small>'+esc(x.ev||'')+' · الدليل: '+esc(x.who||'—')+who+'</small></div>'+tag+chk+'</div>';
    }).join('') || '<p class="of-shSub" style="margin:0">مفيش مهام.</p>';
    warn.textContent = d.kind==='ai' ? 'الموديل ده بيشتغل على موقعه بحسابك — مفيش مفتاح مطلوب.' : '';
    sh.classList.add('on');
    sh.setAttribute('data-deskidx', String(i));
    var openBtn=document.getElementById('ofShOpen');
    if(openBtn){ openBtn.setAttribute('data-view', d.view); openBtn.textContent = d.kind==='ai'||d.kind==='ext' ? 'افتح صفحة الموديلات' : 'افتح صفحة '+d.short; }
  }
  document.addEventListener('click', function(e){
    var t=e.target;
    if(!t || !t.closest) return;
    if(t.closest('#ofShClose')){ var sh0=document.getElementById('ofSheet'); if(sh0) sh0.classList.remove('on'); return; }
    if(t.closest('#ofSheet') && !t.closest('#ofShOpen') && !t.closest('[data-chk]')) return;
    var chk=t.closest('[data-chk]');
    if(chk){
      toggleChk(chk.getAttribute('data-chk'));
      if(LAST){ applyTasks(LAST); render(); }
      openDesk(parseInt(chk.getAttribute('data-deskidx'),10)||0);
      return;
    }
    var openB=t.closest('#ofShOpen');
    if(openB){ var vv=openB.getAttribute('data-view'); var sh2=document.getElementById('ofSheet'); if(sh2) sh2.classList.remove('on'); if(vv && window.__hubSetView) window.__hubSetView(vv); return; }
    var tab=t.closest('[data-grp]');
    if(tab){ var g=tab.getAttribute('data-grp'); if(g && g!==GROUP){ GROUP=g; render(); } return; }
    var desk=t.closest('.of-desk,.of-legb');
    if(!desk) return;
    var di=parseInt(desk.getAttribute('data-desk'),10);
    if(!isNaN(di)){ openDesk(di); return; }
    var v=desk.getAttribute('data-view');
    if(v && window.__hubSetView) window.__hubSetView(v);
  });
  var host=document.getElementById('hv-office');
  if(host && host.classList.contains('on')) load();
  if((location.hash||'').replace('#','')==='office') load();
})();

;

/* ===== الموديلات: الحالة من السيرفر، والمفاتيح بتتحفظ في KV ومش بترجع للمتصفح ===== */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var MODELS=[
    {k:'grok',   nm:'جروك',          vd:'grok.com · xAI',      ac:'#9aa9c7', kind:'ext',
     ds:'بيتفتح على grok.com بحسابك. الدخول في المتصفح مش هنا، ومفيش مفتاح مطلوب.'},
    {k:'gemini', nm:'جيميناي',        vd:'gemini.google.com · Google', ac:'#4285f4', kind:'ext',
     ds:'بيتفتح على gemini.google.com بحساب جوجل بتاعك. مفيش مفتاح مطلوب.'},
    {k:'openai', nm:'شات جي بي تي',   vd:'chatgpt.com · OpenAI', ac:'#105a64', kind:'ext',
     ds:'بيتفتح على chatgpt.com بحسابك. مفيش مفتاح مطلوب.'},
    {k:'claude', nm:'كلود',          vd:'claude.ai · Anthropic', ac:'#d97757', kind:'ext',
     ds:'بيتفتح على claude.ai بحسابك. مفيش مفتاح مطلوب.'},
    {k:'muse',   nm:'ميوس',          vd:'muse.ai · Meta',        ac:'#ffd98a', kind:'ext',
     ds:'موس من ميتا. بيتفتح على muse.ai بحسابك، والدخول في المتصفح مش هنا. مفيش مفتاح.'},
    {k:'flo',    nm:'فلو',           vd:'flow.google.com · Google',        ac:'#105a64', kind:'ext',
     ds:'جوجل فلو. بيتفتح على flow.google.com بحساب جوجل بتاعك، والدخول في المتصفح مش هنا. مفيش مفتاح.'}
  ];
  var EXT_LINK={grok:'https://grok.com/',gemini:'https://gemini.google.com/',openai:'https://chatgpt.com/',claude:'https://claude.ai/',muse:'https://muse.ai/',flo:'https://flow.google.com/'};
  var STATE={}, busy=false;
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function tok(){ return fetch(W+'/api/session',{credentials:'include',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return (j&&j.token)||''}).catch(function(){return ''}); }
  function api(p,opt){ opt=opt||{}; return tok().then(function(t){ opt.credentials='include'; opt.cache='no-store'; opt.headers=Object.assign({},opt.headers||{},{'x-mou-tv-session':t}); if(opt.body) opt.headers['content-type']='application/json'; return fetch(W+p,opt).then(function(r){ return r.json().catch(function(){return null}); }).catch(function(){ return null; }); }); }

  function chip(m){
    if(m.kind==='ext'){ if(STATE[m.k] && STATE[m.k].ready) return '<span class="aiChip ok">متاح بمفتاح</span>'; return '<span class="aiChip ext">موقع بحساب</span>'; }
    var st=STATE[m.k];
    if(!st) return '<span class="aiChip wait">—</span>';
    return st.ready ? '<span class="aiChip ok">متاح</span>' : '<span class="aiChip need">محتاج مفتاح</span>';
  }
  function card(m){
    var acts='';
    acts = EXT_LINK[m.k]
      ? '<a class="aiBtn" href="'+esc(EXT_LINK[m.k])+'" target="_blank" rel="noopener">افتح الموقع ↗</a>'
      : '<button class="aiBtn ghost" type="button" disabled>مستني اللينك من مو</button>';
    if(STATE[m.k] && STATE[m.k].ready){
      acts += '<button class="aiBtn ghost" type="button" data-ask="'+m.k+'">اسأل من هنا</button>';
    }
    var keyrow = '';
    return '<div class="aiCard" style="--aic:'+m.ac+'" data-m="'+m.k+'">'
      + '<div class="aiTop"><span class="aiIc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/><circle cx="12" cy="12" r="3.2"/></svg></span>'
      + '<div><div class="aiNm">'+esc(m.nm)+'</div><div class="aiVd">'+esc(m.vd)+'</div></div>'+chip(m)+'</div>'
      + '<div class="aiDs">'+esc(m.ds)+'</div><div class="aiHelper">الشغل من هنا بيتبعت للمساعد</div><div class="aiActs">'+acts+'</div>'+keyrow+'</div>';
  }
  function render(){
    var host=document.getElementById('aiGrid'); if(!host) return;
    host.innerHTML=MODELS.map(card).join('');
    var ready=Object.keys(STATE||{}).filter(function(k){ return STATE[k] && STATE[k].ready; });
    var pick=document.getElementById('aiPick');
    if(pick){
      pick.innerHTML = ready.length
        ? ready.map(function(k){ var m=MODELS.filter(function(x){return x.k===k})[0]; return '<option value="'+k+'">'+esc(m?m.nm:k)+'</option>'; }).join('')
        : '<option value="">مفيش مفتاح على السيرفر</option>';
      pick.disabled = !ready.length;
    }
    var send=document.getElementById('aiSend'); if(send) send.disabled = !ready.length;
    var note=document.getElementById('aiNote');
    if(note){
      var nReady=ready.length;
      note.textContent = nReady
        ? ('مفاتيح على السيرفر: '+nReady+' من ٤ — الأسئلة بتشتغل من هنا على اللي عنده مفتاح. الباقي بيتفتح على موقعه.')
        : 'الستة كلهم مواقع بحساب: بيتفتحوا في تاب جديد بحسابك، ومفيش أي بيانات دخول محفوظة هنا. مفيش مفاتيح مطلوبة.';
    }
  }
/* patch-models-free.js  —  hub index.html / تبويب «الموديلات»
 *
 * إيه اللي بيعمله:
 *  1) يقرأ الحالة الحقيقية من السيرفر: /api/cc/models (المحطات الست) و /api/ai/status (المفاتيح).
 *  2) يعيد رسم كروت الموديلات بحيث كل كارت يقول: شغال مجانًا ولا لأ، وعلى أي موديل، والاحتياطي.
 *  3) يعلّم كلود وميوس «غير متاح على المجاني» بدل ما يبانوا زي الشغالين.
 *  4) يصلّح باج في render(): قائمة «اسأل من هنا» كانت بتعدّ kind==='api' بس،
 *     فكانت بتقول «مفيش مفتاح على السيرفر» وتقفل زر الإرسال رغم إن gemini جاهز على السيرفر.
 *
 * فين يتحط:
 *  داخل IIFE تبويب الموديلات في index.html، وبالتحديد في آخر loadStatus():
 *      function loadStatus(){ return api('/api/ai/status').then(function(j){
 *          if(j && j.ok && j.providers){ STATE=j.providers; }
 *          render();
 *          return window.applyFreeWiring();   // <-- السطر المضاف
 *      }); }
 *  وكمان بعد `window.applyFreeWiring = async function(){ ... };` (الكود اللي تحت).
 *  ملاحظة: الكود تحت بيجيب /api/cc/models بنفسه، فمش محتاج تعديل في الـworker.
 */
window.applyFreeWiring = async function(){
  const W='https://mou-tv-publisher.mhdslh95.workers.dev';
  let cc=null, ai=null;
  try{
    const s=await fetch(W+'/api/session',{credentials:'include',cache:'no-store'}).then(r=>r.json());
    const h={'x-mou-tv-session':(s&&s.token)||''};
    cc=await fetch(W+'/api/cc/models',{credentials:'include',cache:'no-store',headers:h}).then(r=>r.json());
    ai=await fetch(W+'/api/ai/status',{credentials:'include',cache:'no-store',headers:h}).then(r=>r.json());
  }catch(e){}
  const P=(ai&&ai.providers)||{};
  const gm=(P.gemini&&P.gemini.model)||'gemini-3.5-flash-lite';
  const orm=(P.openrouter&&P.openrouter.model)||'recursive/flint-v1.1:free';
  const gmOk=!!(P.gemini&&P.gemini.ready), orOk=!!(P.openrouter&&P.openrouter.ready);
  const st=(cc&&cc.stations)||{};
  const nSt=Object.keys(st).length;
  const cards=[
    {k:'gemini', nm:'جيميناي', vd:'gemini.google.com · Google', ac:'#4285f4', chip:gmOk?'شغال مجانًا':'محتاج مفتاح', cls:gmOk?'ok':'need',
     ds:'الموديل: '+gm+' · المفتاح على السيرفر. الاحتياطي: '+orm+(orOk?' (جاهز)':' (مش جاهز)')+'.'},
    {k:'openai', nm:'شات جي بي تي', vd:'chatgpt.com · OpenAI', ac:'#105a64', chip:'شغال مجانًا', cls:'ok',
     ds:'الويب بحسابك على خطة Free: نص + توليد صور. مفيش API مجاني على OpenAI.'},
    {k:'grok', nm:'جروك', vd:'grok.com · xAI', ac:'#9aa9c7', chip:'شغال مجانًا · نص', cls:'ok',
     ds:'الشات شغال على الخطة المجانية. الصور مش في الخطة (Upgrade)، والـAPI بيبدأ من ٥$.'},
    {k:'flo', nm:'فلو', vd:'flow.google.com · Google', ac:'#105a64', chip:'شغال مجانًا', cls:'ok',
     ds:'بيفتح بحساب جوجل بتاعك، ومشاريعك القديمة موجودة جواه.'},
    {k:'claude', nm:'كلود', vd:'claude.ai · Anthropic', ac:'#d97757', chip:'غير متاح على المجاني', cls:'need',
     ds:'كونسول Anthropic بيرفض أي خطوة قبل شحن ٥$ ببطاقة. مو قرر مجاني بس، فالمحطة مقفولة عن قصد.'},
    {k:'muse', nm:'ميوس', vd:'muse.ai · Meta', ac:'#ffd98a', chip:'غير متاح على المجاني', cls:'need',
     ds:'محتاج دخول يدوي من مو، ومش بيرجّع صور في المتصفح. مقفول لحد ما يقرر.'}
  ];
  const link={gemini:'https://gemini.google.com/',openai:'https://chatgpt.com/',grok:'https://grok.com/',flo:'https://flow.google.com/',claude:'https://claude.ai/',muse:'https://muse.ai/'};
  const html=cards.map(c=>'<div class="aiCard" style="--aic:'+c.ac+'" data-m="'+c.k+'">'
    +'<div class="aiTop"><span class="aiIc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/><circle cx="12" cy="12" r="3.2"/></svg></span>'
    +'<div><div class="aiNm">'+c.nm+'</div><div class="aiVd">'+c.vd+'</div></div><span class="aiChip '+c.cls+'">'+c.chip+'</span></div>'
    +'<div class="aiDs">'+c.ds+'</div><div class="aiActs"><a class="aiBtn" href="'+link[c.k]+'" target="_blank" rel="noopener">افتح الموقع ↗</a></div></div>').join('');
  const host=document.getElementById('aiGrid');
  if(host){ host.innerHTML='<p class="aiMsg good" style="margin:0 0 10px">المحطات الست ('+nSt+') شغالة على '+gm+(gmOk?' — جاهزة':'')+'، والاحتياطي '+orm+(orOk?' جاهز':' مش جاهز')+'.</p>'+html; }
  const note=document.getElementById('aiNote');
  if(note){ note.textContent='المجاني بس: جيميناي (API على السيرفر) + شات جي بي تي (نص وصور) + جروك (نص) + فلو، والاحتياطي OpenRouter مجاني. كلود وميوس مقفولين لأنهم محتاجين فلوس أو دخول.'; }

  const pick=document.getElementById('aiPick');
  const readyProv=[];
  if(gmOk) readyProv.push(['gemini','جيميناي · '+gm]);
  if(orOk) readyProv.push(['openrouter','OpenRouter · '+orm]);
  if(pick){
    pick.innerHTML = readyProv.length ? readyProv.map(p=>'<option value="'+p[0]+'">'+p[1]+'</option>').join('') : '<option value="">مفيش مفتاح على السيرفر</option>';
    pick.disabled = !readyProv.length;
  }
  const sendBtn=document.getElementById('aiSend'); if(sendBtn) sendBtn.disabled = !readyProv.length;
  return 'ok stations='+nSt+' picker='+readyProv.length;
};

  function loadStatus(){
    return api('/api/ai/status').then(function(j){
      if(j && j.ok && j.providers){ STATE=j.providers; }
      render();
      return (window.applyFreeWiring ? window.applyFreeWiring() : Promise.resolve());
    });
  }
  document.addEventListener('hub:page', function(e){ if(e && e.detail && e.detail.view==='models') loadStatus(); });
  document.addEventListener('click', function(e){
    var t=e.target; if(!t || !t.closest) return;
    var kb=t.closest('[data-key]');
    if(kb){ var k=kb.getAttribute('data-key'); var row=document.getElementById('aik-'+k); if(row) row.classList.add('on'); var inp=document.getElementById('aii-'+k); if(inp) setTimeout(function(){inp.focus()},30); return; }
    var cb=t.closest('[data-cancel]');
    if(cb){ var k2=cb.getAttribute('data-cancel'); var r2=document.getElementById('aik-'+k2); if(r2) r2.classList.remove('on'); var i2=document.getElementById('aii-'+k2); if(i2) i2.value=''; var m2=document.getElementById('aim-'+k2); if(m2){m2.textContent='';m2.className='aiMsg';} return; }
    var db=t.closest('[data-del]');
    if(db){
      var k5=db.getAttribute('data-del');
      db.disabled=true;
      api('/api/ai/key?provider='+encodeURIComponent(k5),{method:'DELETE'}).then(function(j){
        db.disabled=false;
        if(j && j.ok){ loadStatus(); }
      });
      return;
    }
    var sb=t.closest('[data-save]');
    if(sb){
      var k3=sb.getAttribute('data-save');
      var inp3=document.getElementById('aii-'+k3);
      var msg=document.getElementById('aim-'+k3);
      var key=inp3 ? inp3.value.trim() : '';
      if(!key){ if(msg){ msg.className='aiMsg err'; msg.textContent='المفتاح فاضي.'; } return; }
      if(msg){ msg.className='aiMsg'; msg.textContent='بيتحفظ…'; }
      sb.disabled=true;
      api('/api/ai/key',{method:'POST',body:JSON.stringify({provider:k3,key:key})}).then(function(j){
        sb.disabled=false;
        if(j && j.ok){
          if(inp3) inp3.value='';
          var r3=document.getElementById('aik-'+k3); if(r3) r3.classList.remove('on');
          return loadStatus().then(function(){ var m4=document.getElementById('aim-'+k3); if(m4){ m4.className='aiMsg good'; m4.textContent='اتحفظ على السيرفر.'; } });
        }
        if(msg){ msg.className='aiMsg err'; msg.textContent=(j && (j.reason||j.error)) || 'مقدرتش أحفظ المفتاح.'; }
      });
      return;
    }
    var ab=t.closest('[data-ask]');
    if(ab){ var k4=ab.getAttribute('data-ask'); var pick2=document.getElementById('aiPick'); if(pick2){ pick2.value=k4; } var ta=document.getElementById('aiPrompt'); if(ta){ ta.scrollIntoView({behavior:'smooth',block:'center'}); setTimeout(function(){ta.focus()},250); } return; }
    if(t.id==='aiCopy'){
      var txt=document.getElementById('aiOutTxt'); if(!txt) return;
      try{ navigator.clipboard.writeText(txt.textContent||''); t.textContent='اتنسخ'; setTimeout(function(){t.textContent='نسخ الرد'},1400); }catch(err){}
      return;
    }
    if(t.id==='aiSend'){ sendAsk(); }
  });
  function sendAsk(){
    if(busy) return;
    var pick=document.getElementById('aiPick'), ta=document.getElementById('aiPrompt'), msg=document.getElementById('aiAskMsg'), out=document.getElementById('aiOut'), outTxt=document.getElementById('aiOutTxt'), who=document.getElementById('aiOutWho');
    var prov=pick ? pick.value : '';
    var prompt=ta ? ta.value.trim() : '';
    if(!prov){ if(msg) msg.textContent='مفيش موديل بمفتاح.'; return; }
    if(!prompt){ if(msg) msg.textContent='اكتب السؤال الأول.'; return; }
    busy=true; if(msg){ msg.className='aiMsg'; msg.textContent='بيبعت…'; }
    var btn=document.getElementById('aiSend'); if(btn) btn.disabled=true;
    api('/api/ai',{method:'POST',body:JSON.stringify({provider:prov,prompt:prompt})}).then(function(j){
      busy=false; if(btn) btn.disabled=false;
      if(j && j.ok){
        if(msg){ msg.className='aiMsg good'; msg.textContent=''; }
        if(out){ out.classList.add('on'); }
        if(who){ who.textContent=(j.model||prov)+' · '+(j.provider||prov); }
        if(outTxt){ outTxt.textContent=j.text||''; }
      } else {
        if(msg){ msg.className='aiMsg err'; msg.textContent=(j && (j.reason||j.error)) || 'الطلب فشل.'; }
      }
    });
  }
  render();
  if((location.hash||'').replace('#','')==='models') loadStatus();
})();
