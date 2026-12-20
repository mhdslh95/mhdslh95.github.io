/* harden.js - session hygiene, escaping helpers and a DOM guard. Loaded last on every page.
   1) The session token never touches JavaScript-readable storage: reads and writes of the
      legacy 'mvTok' key are blocked and any stored copy is removed.
   2) The session credential stays out of JavaScript-readable storage: the worker API's
      x-mou-tv-session token is fetched from /api/session and kept in memory by
      assets/platform-data.js and hub.js, and this file neither reads nor writes it.
      Same-origin and worker requests carry the httpOnly session cookie.
   3) window.mvEsc(text) escapes HTML; window.mvSafe(el, text) writes outside text as text.
   4) DOM guard: any node inserted after load loses event-handler attributes and
      javascript:/data:text/html URLs, and inline <script>, <iframe>, <object> and <embed>
      nodes are removed. Outside text can never become live code even if a renderer still
      uses innerHTML. This app attaches handlers with addEventListener, so stripping on*
      attributes breaks nothing. */
(function () {
  'use strict';
  var TOKEN_KEY = 'mvTok';
  try {
    var rawSet = window.Storage && window.Storage.prototype.setItem;
    var rawGet = window.Storage && window.Storage.prototype.getItem;
    if (rawSet) {
      window.Storage.prototype.setItem = function (k, v) {
        if (String(k) === TOKEN_KEY) return;
        return rawSet.call(this, k, v);
      };
    }
    if (rawGet) {
      window.Storage.prototype.getItem = function (k) {
        if (String(k) === TOKEN_KEY) return null;
        return rawGet.call(this, k);
      };
    }
  } catch (e) {}
  try { window.localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  try { window.sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
  try {
    var rawFetch = window.fetch;
    if (rawFetch) {
      window.fetch = function (input, init) {
        init = init || {};
        var _url = typeof input === 'string' ? input : (input && input.url) || '';
        if (!init.credentials) {
          /* Only same-origin and worker calls need the session cookie. Forcing
             credentials on a third-party origin makes the browser reject any
             response that answers with Access-Control-Allow-Origin: * (the
             TikTok feed does), so those requests stay uncredentialed. */
          var _sameOrigin = false;
          try { _sameOrigin = new URL(_url, location.href).origin === location.origin; } catch (e) {}
          init.credentials = (_sameOrigin || _url.indexOf('mou-tv-publisher') >= 0) ? 'include' : 'same-origin';
        }
        var h = init.headers;
        if (h) {
          try {
            if (typeof Headers !== 'undefined' && h instanceof Headers) {
              /* keep */
            } else if (Array.isArray(h)) {
              init.headers = h.filter(function (p) {
                return true;
              });
            } else {
              var o = {};
              for (var k in h) {
                o[k] = h[k];
              }
              init.headers = o;
            }
          } catch (e) {}
        }
      var _m = String(init.method || (input && input.method) || 'GET').toUpperCase();
      if (_m !== 'GET') { try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('mvc:') === 0) sessionStorage.removeItem(k); }); } catch (e) {} }
      var _cacheable = _m === 'GET' && _url.indexOf('/api/') >= 0;
      var _ck = 'mvc:' + _url;
      if (_cacheable) {
        var _hit = null;
        try { _hit = JSON.parse(sessionStorage.getItem(_ck) || 'null'); } catch (e) {}
        if (_hit && (Date.now() - _hit.t) < 45000) {
          return Promise.resolve(new Response(_hit.body, { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
      }
      var _p = rawFetch.call(this, input, init);
      if (_cacheable) {
        _p = _p.then(function (res) {
          try {
            if (res && res.ok) {
              return res.clone().text().then(function (txt) { try { sessionStorage.setItem(_ck, JSON.stringify({ t: Date.now(), body: txt })); } catch (e) {} return res; });
            }
          } catch (e) {}
          return res;
        });
      }
      return _p.then(function (res) { try { if (res && res.status === 401 && _url.indexOf('/api/') >= 0 && _url.indexOf('/api/login') < 0 && _url.indexOf('/api/session') < 0 && window.mvShowGate) { window.mvShowGate(); } } catch (e) {} return res; }, function (err) { try { if (_url.indexOf('/api/') >= 0 && _url.indexOf('/api/login') < 0 && window.mvShowGate) { window.mvShowGate(); } } catch (e) {} throw err; });
      };
    }
  } catch (e) {}
  var MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
  window.mvEsc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"'`]/g, function (c) { return MAP[c]; });
  };
  window.mvSafe = function (el, v) {
    if (!el) return el;
    el.textContent = String(v == null ? '' : v);
    return el;
  };
  var URL_ATTRS = { href: 1, src: 1, 'xlink:href': 1, action: 1, formaction: 1 };
  var DROP_TAGS = { IFRAME: 1, OBJECT: 1, EMBED: 1 };
  function scrub(el) {
    if (!el || el.nodeType !== 1) return;
    if (DROP_TAGS[el.tagName]) {
      /* استثناء واحد مقصود: مشغّل الفيديو في صفحة المشاهدة (#player) —
         الـiframe بتاعه هو الوظيفة الأساسية للصفحة، ومصدره ثابت على منصات معروفة. */
      var host = el.parentNode && el.parentNode.closest ? el.parentNode.closest('#player') : null;
      var srcAttr = String(el.getAttribute('src') || '');
      var okHost = host && /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|tiktok\.com|facebook\.com)\//i.test(srcAttr);
      if (!okHost) {
        if (el.parentNode) el.parentNode.removeChild(el);
        return;
      }
    }
    if (el.tagName === 'SCRIPT' && !el.getAttribute('src')) {
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    var attrs = el.attributes;
    if (attrs && attrs.length) {
      for (var i = attrs.length - 1; i >= 0; i--) {
        var name = String(attrs[i].name).toLowerCase();
        var val = String(attrs[i].value || '');
        if (name.indexOf('on') === 0) { el.removeAttribute(attrs[i].name); continue; }
        if (URL_ATTRS[name] && /^\s*(javascript|vbscript|data:text\/html)/i.test(val)) {
          el.removeAttribute(attrs[i].name);
        }
      }
    }
    var kids = el.children;
    for (var j = 0; kids && j < kids.length; j++) scrub(kids[j]);
  }
  window.mvScrub = scrub;

  /* 5) نظام أيقونات موحّد + شريط تبويبات واحد ثابت أسفل كل صفحة.
     أيقونات Lucide بس (خط 1.75، بدون إيموجي): التبويبات 18px، السايدبار 20px،
     الأزرار 16px، كروت الإحصائيات 22–24px. */
  try {
    var ICONS = {
      home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
      groupA: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
      groupB: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.1 9.3a3 3 0 0 1 5.8.9c0 2-3 2.4-3 3.6"/><path d="M12 17h.01"/>',
      publish: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
      more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
      library: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>'
    };
    var TABS = [
      { key: 'home', href: '/', label: '\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629' },
      { key: 'groupA', href: '/group-a.html', label: '\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629 \u0623' },
      { key: 'groupB', href: '/group-b.html', label: '\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629 \u0628' },
      { key: 'publish', href: '/publish.html', label: '\u0627\u0644\u0646\u0634\u0631' },
      { key: 'more', href: '/more.html', label: '\u0627\u0644\u0645\u0632\u064a\u062f' },
      { key: 'library', href: '/library.html', label: '\u0627\u0644\u0645\u0643\u062a\u0628\u0629' }
    ];
    var ic = function (key, size, cls) {
      return '<svg class="mv-ic' + (cls ? ' ' + cls : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" ' +
        'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false">' + (ICONS[key] || ICONS.more) + '</svg>';
    };
    try { window.mvIcon = ic; } catch (e) {}

    var css = [
      ':root{--mv-t:180ms;--mv-ease:cubic-bezier(.4,0,.2,1)}',
      '#mvTabBar{position:fixed;left:0;right:0;bottom:0;display:flex;align-items:stretch;gap:2px;',
      '  height:66px;background:rgba(6,17,43,.97);border-top:1px solid rgba(74,155,255,.22);z-index:99998;',
      '  padding:0 4px;box-shadow:0 -6px 18px rgba(0,0,0,.35);font-family:var(--font-body,Cairo,system-ui,sans-serif);',
      '  overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior-x:contain}',
      '#mvTabBar::-webkit-scrollbar{display:none}',
      '.mv-tab{position:relative;flex:1 0 auto;min-width:58px;display:flex;flex-direction:column;align-items:center;',
      '  justify-content:center;gap:3px;text-decoration:none;font-size:10.5px;font-weight:600;color:#8FA3BF;',
      '  padding:6px 4px 8px;border-radius:12px;line-height:1;transition:color var(--mv-t) var(--mv-ease),background var(--mv-t) var(--mv-ease),transform var(--mv-t) var(--mv-ease)}',
      '.mv-tab .mv-ic{transition:transform var(--mv-t) var(--mv-ease),opacity var(--mv-t) var(--mv-ease)}',
      '.mv-tab:hover{color:#C9D7EE;background:rgba(74,155,255,.08)}',
      '.mv-tab:active{transform:scale(.96)}',
      '.mv-tab:focus-visible{outline:2px solid rgba(74,155,255,.8);outline-offset:-2px}',
      '.mv-tab[aria-current="page"]{color:#4A9BFF;background:rgba(74,155,255,.14)}',
      '.mv-tab[aria-current="page"]::before{content:"";position:absolute;top:0;left:50%;transform:translateX(-50%);',
      '  width:22px;height:2px;border-radius:0 0 2px 2px;background:#4A9BFF}',
      '.mv-tab[aria-disabled="true"]{opacity:.45;pointer-events:none}',
      '.mv-nav-link{display:flex;align-items:center;gap:11px;padding:11px 12px;border-radius:11px;color:#b9c2d6;',
      '  text-decoration:none;font-size:12.5px;transition:background var(--mv-t) var(--mv-ease),color var(--mv-t) var(--mv-ease)}',
      '.mv-nav-link .mv-ic{flex:0 0 20px}',
      '.mv-nav-link:hover{background:rgba(74,155,255,.10);color:#E4ECFA}',
      '.mv-nav-link:active{background:rgba(74,155,255,.16)}',
      '.mv-nav-link:focus-visible{outline:2px solid rgba(74,155,255,.7);outline-offset:-2px}',
      '.mv-nav-link[aria-current="page"]{color:#4A9BFF;background:rgba(74,155,255,.14);box-shadow:inset -3px 0 0 #4A9BFF}',
      '.mv-nav-link[aria-disabled="true"]{opacity:.45;pointer-events:none}',
      '@media (prefers-reduced-motion: reduce){.mv-tab,.mv-tab .mv-ic,.mv-nav-link{transition:none}.mv-tab:active{transform:none}}'
    ].join('\n');
    var styleEl = document.getElementById('mvIconSystem');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'mvIconSystem';
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = css;

    var here = location.pathname.replace(/\/index\.html$/, '/');
    if (here === '') here = '/';
    var isOn = function (href) {
      return href === here || (href !== '/' && here.indexOf(href.replace('.html', '')) === 0);
    };

    var buildBar = function () {
      var old = document.getElementById('hBottom') || document.querySelector('.h-bottom');
      if (old) old.style.display = 'none';
      if (document.getElementById('mvTabBar')) return;
      var nav = document.createElement('nav');
      nav.id = 'mvTabBar';
      nav.setAttribute('aria-label', '\u0627\u0644\u062a\u0646\u0642\u0644 \u0627\u0644\u0633\u0631\u064a\u0639');
      for (var i = 0; i < TABS.length; i++) {
        var t = TABS[i];
        var a = document.createElement('a');
        a.href = t.href;
        a.className = 'mv-tab';
        a.title = t.label;
        a.setAttribute('aria-label', t.label);
        if (isOn(t.href)) a.setAttribute('aria-current', 'page');
        a.innerHTML = ic(t.key, 18) + '<span>' + t.label + '</span>';
        nav.appendChild(a);
      }
      document.body.appendChild(nav);
      document.body.style.paddingBottom = '82px';
    };
    var syncGate = function () {
      var g = document.getElementById('gate');
      var nav = document.getElementById('mvTabBar');
      if (!nav) return;
      var hidden = g && getComputedStyle(g).display !== 'none' && String(g.className).indexOf('off') < 0;
      nav.style.display = hidden ? 'none' : 'flex';
    };
    var bootBar = function () { buildBar(); syncGate(); setTimeout(syncGate, 400); setTimeout(syncGate, 1500); };
    if (document.body) bootBar(); else document.addEventListener('DOMContentLoaded', bootBar);
  } catch (e) {}

  /* 5b) توحيد مقاسات الأيقونات جوه العناصر الموجودة:
     تاب بار 18 · أزرار 16 · كروت إحصائيات 22–24، وstroke بين 1.7 و2.
     مفيش تغيير في التخطيط ولا الألوان — بس المقاس والسُمك. */
  try {
    var iconCss = [
      'button,a.chip,.ln,.add,.ecard,.libitem{transition:background 180ms cubic-bezier(.4,0,.2,1),color 180ms cubic-bezier(.4,0,.2,1),border-color 180ms cubic-bezier(.4,0,.2,1),transform 180ms cubic-bezier(.4,0,.2,1)}',
      'button:disabled,[aria-disabled="true"]{opacity:.45;cursor:not-allowed;pointer-events:none}',
      'button:not(:disabled):active,a.chip:active,.ln:active{transform:scale(.985)}',
      '@media (prefers-reduced-motion: reduce){button,a.chip,.ln,.add,.ecard,.libitem{transition:none}button:not(:disabled):active,a.chip:active,.ln:active{transform:none}}'
    ].join('\n');
    var st2 = document.getElementById('mvIconSizes');
    if (!st2) { st2 = document.createElement('style'); st2.id = 'mvIconSizes'; (document.head || document.documentElement).appendChild(st2); }
    st2.textContent = iconCss;

    var isLine = function (svg) {
      if (svg.getAttribute('viewBox') !== '0 0 24 24') return false;
      var st = svg.getAttribute('stroke') || '';
      if (st !== 'currentColor') return false;
      var filled = svg.querySelector('path[fill]:not([fill="none"]),circle[fill]:not([fill="none"]),rect[fill]:not([fill="none"])');
      return !filled;
    };
    var setSize = function (svg, n) {
      if (svg.getAttribute('width') !== String(n)) svg.setAttribute('width', n);
      if (svg.getAttribute('height') !== String(n)) svg.setAttribute('height', n);
      var sw = parseFloat(svg.getAttribute('stroke-width') || '1.75');
      if (!(sw >= 1.7 && sw <= 2)) svg.setAttribute('stroke-width', '1.75');
    };
    var normalizeIcons = function () {
      var svgs = document.querySelectorAll('svg');
      for (var i = 0; i < svgs.length; i++) {
        var svg = svgs[i];
        if (svg.closest('#mvTabBar')) { setSize(svg, 18); continue; }
        if (svg.closest('.mp-stat,.statcard,.kpi')) { setSize(svg, 22); continue; }
        if (svg.closest('button,a,[role="button"]')) { if (isLine(svg)) setSize(svg, 16); continue; }
      }
    };
    var run = function () { try { normalizeIcons(); } catch (e) {} };
    if (document.body) { run(); setTimeout(run, 300); setTimeout(run, 1200); }
    else document.addEventListener('DOMContentLoaded', function () { run(); setTimeout(run, 300); setTimeout(run, 1200); });
    try {
      var mo2 = new MutationObserver(function () { run(); });
      mo2.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(function () { mo2.disconnect(); }, 6000);
    } catch (e) {}
  } catch (e) {}

  /* 6) shared sidebar. Pages carry <nav class="h-nav" id="mvNav"></nav> instead of a copy of
     the 14-item menu; this fills it at parse time. It must run BEFORE assets/hub.js, because
     hub.js binds its click handlers to these items when it parses (it does not delegate). */
  try {
    var NAV_ITEMS = (typeof TABS !== 'undefined' && TABS) ? TABS : [
      { key: 'home', href: '/', label: '\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629' },
      { key: 'groupA', href: '/group-a.html', label: '\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629 \u0623' },
      { key: 'groupB', href: '/group-b.html', label: '\u0627\u0644\u0645\u062c\u0645\u0648\u0639\u0629 \u0628' },
      { key: 'publish', href: '/publish.html', label: '\u0627\u0644\u0646\u0634\u0631' },
      { key: 'more', href: '/more.html', label: '\u0627\u0644\u0645\u0632\u064a\u062f' },
      { key: 'library', href: '/library.html', label: '\u0627\u0644\u0645\u0643\u062a\u0628\u0629' }
    ];
    var navIcon = (typeof ic === 'function') ? ic : function () { return ''; };
    var navHere = location.pathname.replace(/\/index\.html$/, '/');
    if (navHere === '') navHere = '/';
    var NAV_HTML = NAV_ITEMS.map(function (t) {
      var on = t.href === navHere || (t.href !== '/' && navHere.indexOf(t.href.replace('.html', '')) === 0);
      return '<a class="mv-nav-link" href="' + t.href + '" title="' + t.label + '" aria-label="' + t.label + '"' +
        (on ? ' aria-current="page"' : '') + '>' + navIcon(t.key, 20) + '<span>' + t.label + '</span></a>';
    }).join('');
    var fillNav = function () {
      var n = document.getElementById('mvNav');
      if (n) { if (!n.firstChild) n.innerHTML = NAV_HTML; return; }
      if (fillNav.t < 400) { fillNav.t++; setTimeout(fillNav, 0); }
    };
    fillNav.t = 0;
    fillNav();
    try { window.mvFillNav = fillNav; } catch (e) {}
    /* every page's sidebar shows the same five destinations, even the old pages that still
       carry a copy of the 14-item menu in their markup */
    try {
      var syncSide = function () {
        var navs = document.querySelectorAll('.h-nav');
        for (var i = 0; i < navs.length; i++) {
          if (navs[i].getAttribute('data-mvnav') === '1') continue;
          navs[i].setAttribute('data-mvnav', '1');
          navs[i].innerHTML = NAV_HTML;
        }
      };
      if (document.body) syncSide(); else document.addEventListener('DOMContentLoaded', syncSide);
      setTimeout(syncSide, 400);
    } catch (e) {}
  } catch (e) {}
  try {
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) scrub(added[j]);
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
})();


/* 7) instant navigation: drop the boot splash and prefetch the five tabs */
(function () {
  try { var s = document.getElementById('hSplash'); if (s && s.parentNode) s.parentNode.removeChild(s); } catch (e) {}
  try {
    var P = ['/', '/group-a.html', '/group-b.html', '/publish.html', '/more.html', '/library.html'];
    for (var i = 0; i < P.length; i++) {
      if (document.querySelector('link[rel="prefetch"][href="' + P[i] + '"]')) continue;
      var l = document.createElement('link');
      l.rel = 'prefetch'; l.href = P[i];
      document.head.appendChild(l);
    }
  } catch (e) {}
})();


/* 8) clear empty state instead of a blank content area */
(function () {
  var tries = 0;
  function chk() {
    var w = document.getElementById('postsWrap');
    if (!w) { if (tries++ < 20) return setTimeout(chk, 250); return; }
    var has = (w.innerText || '').trim().length > 0 || w.querySelector('img,video,article,li,svg');
    var m = document.getElementById('mvEmpty');
    if (has) { if (m && m.parentNode) m.parentNode.removeChild(m); return; }
    if (!m) {
      m = document.createElement('div');
      m.id = 'mvEmpty';
      m.style.cssText = 'margin:16px 0;padding:22px 16px;border:1px dashed rgba(74,155,255,.35);border-radius:12px;background:rgba(74,155,255,.06);color:#9aa9c7;text-align:center;font-size:14px;line-height:1.9';
      m.innerHTML = '<div style="font-size:16px;color:#e6ecf8;font-weight:600;margin-bottom:6px">\u0645\u0641\u064a\u0634 \u0645\u062d\u062a\u0648\u0649 \u0647\u0646\u0627 \u062f\u0644\u0648\u0642\u062a\u064a</div>\u062c\u0631\u0651\u0628 \u062a\u063a\u064a\u0651\u0631 \u0627\u0644\u0641\u062a\u0631\u0629 \u0623\u0648 \u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0646 \u0641\u0648\u0642\u060c \u0623\u0648 \u0627\u0636\u063a\u0637 \u00ab\u0625\u0636\u0627\u0641\u0629 \u0641\u064a\u062f\u064a\u0648\u00bb \u062a\u0628\u062f\u0623.';
      if (w.parentNode) w.parentNode.insertBefore(m, w.nextSibling); else w.appendChild(m);
    }
    if (tries++ < 60) setTimeout(chk, 500);
  }
  chk();
})();


/* 9) compatibility: pages used to ship their own bottom bar; keep an inert placeholder
      so any script (including a stale cached one) that queries #hBottom cannot throw */
(function () {
  try {
    if (document.getElementById('hBottom')) return;
    var ph = document.createElement('nav');
    ph.id = 'hBottom';
    ph.className = 'h-bottom';
    ph.setAttribute('aria-hidden', 'true');
    ph.style.cssText = 'display:none!important;visibility:hidden!important';
    var host = document.body || document.documentElement;
    host.appendChild(ph);
  } catch (e) {}
})();


/* 10) compatibility: some pages never shipped the shell controls hub.js wires up.
      Give them inert, hidden stand-ins so hub.js cannot throw and the page still loads data. */
(function () {
  try {
    var need = [
      ['menuBtn', 'button'], ['searchForm', 'form'], ['searchInput', 'input'],
      ['hTop', 'div'], ['gate', 'div']
    ];
    var host = null;
    for (var i = 0; i < need.length; i++) {
      var id = need[i][0];
      if (document.getElementById(id)) continue;
      if (!host) {
        host = document.createElement('div');
        host.id = 'mvCompat';
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText = 'display:none!important;position:absolute;width:0;height:0;overflow:hidden';
        (document.body || document.documentElement).appendChild(host);
      }
      var n = document.createElement(need[i][1]);
      n.id = id;
      if (id === 'gate') n.className = 'off';
      if (id === 'searchForm') n.setAttribute('role', 'search');
      host.appendChild(n);
    }
  } catch (e) {}
})();


/* 11) TEMPORARY: service worker disabled while we debug stale-cache issues.
      Registration is neutralised and any existing registration is removed. */
(function () {
  try {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register = function () {
      return Promise.reject(new Error('service worker disabled temporarily'));
    };
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      for (var i = 0; i < rs.length; i++) { rs[i].unregister(); }
    }).catch(function () {});
    if (window.caches && caches.keys) {
      caches.keys().then(function (ks) {
        for (var i = 0; i < ks.length; i++) { caches.delete(ks[i]); }
      }).catch(function () {});
    }
  } catch (e) {}
})();


/* 12) warm the shared endpoints once per session so tab switches are instant */
(function () {
  try {
    if (sessionStorage.getItem('mvWarm') === '1') return;
    var W = 'https://mou-tv-publisher.mhdslh95.workers.dev';
    var EPS = ['/api/channels', '/api/mine', '/api/daily', '/api/alerts?days=7', '/api/offices', '/api/today'];
    var go = function () {
      sessionStorage.setItem('mvWarm', '1');
      for (var i = 0; i < EPS.length; i++) {
        (function (p) {
          try { fetch(W + p, { credentials: 'include' }).catch(function () {}); } catch (e) {}
        })(EPS[i]);
      }
    };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 });
    else setTimeout(go, 1800);
  } catch (e) {}
})();


/* 13) Public pages stay open: API 401/403 responses must never create a passcode UI.
      Sensitive operations remain protected by server-side authorization. */
(function () {
  window.mvShowGate = function () {};
})();


/* 14) comments page: say what the empty area is waiting for, instead of a blank panel */
(function () {
  try {
    var tries = 0;
    function chk() {
      var bs = document.querySelectorAll('button'), btn = null;
      for (var i = 0; i < bs.length; i++) { if (/\u0627\u0644\u062a\u0639\u0644\u064a\u0642\u0627\u062a/.test(bs[i].innerText || '')) { btn = bs[i]; break; } }
      if (!btn) { if (tries++ < 20) return setTimeout(chk, 250); return; }
      if (document.getElementById('mvCmHint')) return;
      var card = btn.closest('.card,section') || btn.parentElement;
      var d = document.createElement('div');
      d.id = 'mvCmHint';
      d.style.cssText = 'margin:14px 0 0;padding:14px 16px;border:1px dashed rgba(74,155,255,.35);border-radius:12px;background:rgba(74,155,255,.06);color:#9aa9c7;font-size:13px;line-height:1.9;text-align:center';
      d.textContent = '\u0627\u062e\u062a\u0627\u0631 \u0641\u064a\u062f\u064a\u0648 \u0645\u0646 \u0641\u0648\u0642 \u0648\u0627\u0636\u063a\u0637 \u00ab\u0627\u0644\u062a\u0639\u0644\u064a\u0642\u0627\u062a\u00bb \u0639\u0634\u0627\u0646 \u062a\u0638\u0647\u0631 \u062a\u0639\u0644\u064a\u0642\u0627\u062a\u0647. \u0645\u0641\u064a\u0634 \u062d\u0627\u062c\u0629 \u0646\u0627\u0642\u0635\u0629 \u2014 \u0627\u0644\u0635\u0641\u062d\u0629 \u0645\u0633\u062a\u0646\u064a\u0629 \u0627\u062e\u062a\u064a\u0627\u0631\u0643.';
      if (card && card.parentNode) card.parentNode.insertBefore(d, card.nextSibling); else document.body.appendChild(d);
      btn.addEventListener('click', function () { var h = document.getElementById('mvCmHint'); if (h && h.parentNode) h.parentNode.removeChild(h); });
    }
    function mvCmStart() { try { if ((document.body.getAttribute('data-page') || '') !== 'comments') return; } catch (e) {} chk(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mvCmStart); else mvCmStart();
  } catch (e) {}
})();

/* 9) خط عربي مقروء على كل الصفحات (الخط القديم كان بيرجع لخط نسخ تقليدي على الموبايل) */
(function () {
  try {
    var css = 'body,button,input,select,textarea,h2,h3,h4,h5,p,span,a,b,small,div,li,td,th,label,summary{' +
      'font-family:"IBM Plex Sans Arabic","Cairo",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif !important}' +
      /* خط الثلث للعناوين الكبيرة بس: أصغر من ١٨px بيبقى صعب يتقري */
      'h1,h2,h3,h4,h5{font-family:"Alexandria","IBM Plex Sans Arabic",system-ui,sans-serif !important;font-weight:700 !important;line-height:1.5 !important;letter-spacing:0 !important}' +
      'h2,h3,h4,h5{font-weight:600 !important}' +
      '.kpi b,.cnt b,.mp-hero .n,.scard b,.srow b,.wrow b,.statcard b,#mvPlat .mp-hero .n{font-family:"Inter","IBM Plex Sans Arabic",system-ui,sans-serif !important;font-variant-numeric:tabular-nums lining-nums !important;letter-spacing:0 !important}' +
      'html{-webkit-text-size-adjust:100%}' +
      'body{font-synthesis:none;letter-spacing:0;font-variant-numeric:tabular-nums lining-nums}' +
      'h1,h2,h3,h4,h5,span,a,b,button,.navItem,#mvTabBar{letter-spacing:0}' +
      '#mvTabBar a{line-height:1.35 !important;padding:7px 2px !important;overflow:visible !important}' +
      '#mvTabBar span{line-height:1.35 !important;font-size:10.5px !important;overflow:visible !important;display:block}' +
      '@media(max-width:600px){body{font-size:15px;line-height:1.7}' +
      '.h-nav span,.navItem span{font-size:13px}}';
    var st = document.createElement('style');
    st.id = 'mvFont';
    st.appendChild(document.createTextNode(css));
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}
})();
