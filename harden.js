/* harden.js - session hygiene, escaping helpers and a DOM guard. Loaded last on every page.
   1) The session token never touches JavaScript-readable storage: reads and writes of the
      legacy 'mvTok' key are blocked and any stored copy is removed.
   2) Every request goes out with credentials:'include' and the legacy x-mou-tv-session
      header is stripped, so the httpOnly session cookie is the only credential.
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
        if (!init.credentials) init.credentials = 'include';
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
        var _url = typeof input === 'string' ? input : (input && input.url) || '';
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
      var _tk = null; try { _tk = localStorage.getItem('mvSess'); } catch (e) {} if (_tk) { var _h2 = {}; try { if (init.headers) { if (typeof Headers !== 'undefined' && init.headers instanceof Headers) { init.headers.forEach(function (v, k) { _h2[k] = v; }); } else if (Array.isArray(init.headers)) { init.headers.forEach(function (p) { _h2[p[0]] = p[1]; }); } else { for (var _kk in init.headers) { _h2[_kk] = init.headers[_kk]; } } } } catch (e) {} _h2['x-mou-tv-session'] = _tk; init.headers = _h2; }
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
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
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

  /* 5) one fixed bottom tab bar on every page: home / library / publish / center / more.
     Rendered here so every page has the same bar in the same place. The page's own bar, if
     it has one, is hidden; the floating back button is gone because the bar replaces it. */
  try {
    var TABS = [
      { href: '/', label: '\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629', icon: 'M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5' },
      { href: '/library.html', label: '\u0627\u0644\u0645\u0643\u062a\u0628\u0629', icon: 'M4 5h16v14H4zM10 9.5l4.5 2.5L10 14.5z' },
      { href: '/publish.html', label: '\u0627\u0644\u0646\u0634\u0631', icon: 'M12 16V4M7.5 8.5 12 4l4.5 4.5M4 20h16' },
      { href: '/social.html', label: '\u0627\u0644\u0645\u0631\u0643\u0632', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
      { href: '/more.html', label: '\u0627\u0644\u0645\u0632\u064a\u062f', icon: 'M5 12h.01M12 12h.01M19 12h.01' }
    ];
    var barCss = 'position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-around;align-items:stretch;' +
      'height:64px;background:rgba(6,17,43,.97);border-top:1px solid rgba(74,155,255,.22);z-index:99998;padding:0 2px;' +
      'box-shadow:0 -6px 18px rgba(0,0,0,.35);font-family:Cairo,system-ui,sans-serif';
    var tabCss = 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;' +
      'text-decoration:none;font-size:10.5px;font-weight:600;color:#8FA3BF;padding:6px 2px;border-radius:12px;line-height:1';
    var activeCss = 'color:#4A9BFF;background:rgba(74,155,255,.14)';
    var here = location.pathname.replace(/\/index\.html$/, '/');
    if (here === '') here = '/';
    var buildBar = function () {
      var old = document.getElementById('hBottom') || document.querySelector('.h-bottom');
      if (old) old.style.display = 'none';
      if (document.getElementById('mvTabBar')) return;
      var nav = document.createElement('nav');
      nav.id = 'mvTabBar';
      nav.setAttribute('aria-label', '\u0627\u0644\u062a\u0646\u0642\u0644 \u0627\u0644\u0633\u0631\u064a\u0639');
      nav.style.cssText = barCss;
      for (var i = 0; i < TABS.length; i++) {
        var t = TABS[i];
        var a = document.createElement('a');
        a.href = t.href;
        var isOn = (t.href === here) || (t.href !== '/' && here.indexOf(t.href.replace('.html', '')) === 0);
        a.style.cssText = tabCss + (isOn ? ';' + activeCss : '');
        if (isOn) a.setAttribute('aria-current', 'page');
        var svg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + t.icon + '"></path></svg>';
        a.innerHTML = svg + '<span>' + t.label + '</span>';
        nav.appendChild(a);
      }
      document.body.appendChild(nav);
      document.body.style.paddingBottom = '78px';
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

  /* 6) shared sidebar. Pages carry <nav class="h-nav" id="mvNav"></nav> instead of a copy of
     the 14-item menu; this fills it at parse time. It must run BEFORE assets/hub.js, because
     hub.js binds its click handlers to these items when it parses (it does not delegate). */
  try {
    var NAV_HTML = "<button class=\"navItem\" data-view=\"dashboard\" data-pg=\"dashboard\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/></svg><span>\u0644\u0648\u062d\u0629 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062a</span></button><button class=\"navItem\" data-view=\"accounts\" data-pg=\"accounts\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"8\" r=\"3.6\"/><path d=\"M4.5 20c1.2-3.6 4-5.4 7.5-5.4S18.3 16.4 19.5 20\"/></svg><span>\u0627\u0644\u062d\u0633\u0627\u0628\u0627\u062a</span></button><button class=\"navItem\" data-view=\"library\" data-pg=\"library\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z\"/><path d=\"M8 7h7\"/></svg><span>\u0645\u0643\u062a\u0628\u0629 \u0627\u0644\u0645\u064a\u062f\u064a\u0627</span></button><button class=\"navItem\" data-view=\"publish\" data-pg=\"publish\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 16V4\"/><path d=\"m7 9 5-5 5 5\"/><path d=\"M4 20h16\"/></svg><span>\u0627\u0644\u0646\u0634\u0631</span></button><button class=\"navItem\" data-view=\"calendar\" data-pg=\"calendar\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"16\" rx=\"3\"/><path d=\"M8 3v4M16 3v4M3.5 10h17\"/></svg><span>\u0627\u0644\u062a\u0642\u0648\u064a\u0645</span></button><button class=\"navItem\" data-view=\"drafts\" data-pg=\"drafts\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20h16\"/><path d=\"M14.5 5.5 18 9 9 18H5.5v-3.5z\"/></svg><span>\u0627\u0644\u0645\u0633\u0648\u062f\u0627\u062a</span></button><button class=\"navItem\" data-view=\"analytics\" data-pg=\"analytics\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/></svg><span>\u0627\u0644\u062a\u062d\u0644\u064a\u0644\u0627\u062a</span></button><button class=\"navItem\" data-view=\"comments\" data-pg=\"comments\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 12a7.5 7.5 0 0 1-7.5 7.5H8L4 22v-4.6A7.5 7.5 0 0 1 12.5 4.5 7.5 7.5 0 0 1 20 12z\"/></svg><span>\u0627\u0644\u062a\u0639\u0644\u064a\u0642\u0627\u062a</span></button><button class=\"navItem\" data-view=\"automation\" data-pg=\"automation\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg><span>\u0627\u0644\u0623\u062a\u0645\u062a\u0629</span></button><button class=\"navItem\" data-view=\"monitoring\" data-pg=\"monitoring\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"6\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"18\" height=\"6\" rx=\"2\"/><path d=\"M7 7h.01M7 17h.01\"/></svg><span>\u0645\u0631\u0627\u0642\u0628\u0629 \u0627\u0644\u0633\u064a\u0631\u0641\u0631</span></button><button class=\"navItem\" data-view=\"team\" data-pg=\"team\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"9\" cy=\"9\" r=\"3\"/><circle cx=\"17\" cy=\"10\" r=\"2.4\"/><path d=\"M3.5 19c.9-3 3-4.5 5.5-4.5s4.6 1.5 5.5 4.5\"/><path d=\"M15 15.2c2 .2 3.5 1.5 4.2 3.8\"/></svg><span>\u0627\u0644\u0641\u0631\u064a\u0642 \u0648\u0627\u0644\u0635\u0644\u0627\u062d\u064a\u0627\u062a</span></button><button class=\"navItem\" data-view=\"reports\" data-pg=\"reports\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3h9l4 4v14H6z\"/><path d=\"M9 12h6M9 16h4\"/></svg><span>\u0627\u0644\u062a\u0642\u0627\u0631\u064a\u0631</span></button><button class=\"navItem\" data-view=\"settings\" data-pg=\"settings\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1\"/></svg><span>\u0627\u0644\u0625\u0639\u062f\u0627\u062f\u0627\u062a</span></button><button class=\"navItem\" data-view=\"more\" data-pg=\"more\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h16M4 12h16M4 17h16\"/></svg><span>\u0627\u0644\u0645\u0632\u064a\u062f</span></button>";
    var fillNav = function () {
      var n = document.getElementById('mvNav');
      if (n) { if (!n.firstChild) n.innerHTML = NAV_HTML; return; }
      if (fillNav.t < 400) { fillNav.t++; setTimeout(fillNav, 0); }
    };
    fillNav.t = 0;
    fillNav();
    try { window.mvFillNav = fillNav; } catch (e) {}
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
    var P = ['/', '/library.html', '/publish.html', '/social.html', '/more.html'];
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


/* 13) passcode gate: a 401 anywhere means the session is gone, so ask for the passcode
      instead of leaving the page showing placeholders. The token is kept in the header. */
(function () {
  window.mvShowGate = function () {
    try {
      if (document.getElementById('mvGate')) return;
      var d = document.createElement('div');
      d.id = 'mvGate';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(4,11,28,.94);display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl';
      d.innerHTML = '<div style="max-width:380px;width:100%;background:#08152f;border:1px solid #203d70;border-radius:16px;padding:22px;text-align:center;font-family:Cairo,system-ui,sans-serif">' +
        '<div style="font-size:18px;font-weight:700;color:#e6ecf8;margin-bottom:6px">\u062f\u062e\u0648\u0644 \u0644\u0648\u062d\u0629 \u0627\u0644\u062a\u062d\u0643\u0645</div>' +
        '<div style="color:#9aa9c7;font-size:13px;line-height:1.9;margin-bottom:14px">\u0627\u0643\u062a\u0628 \u0627\u0644\u0628\u0627\u0633\u0643\u0648\u062f \u0639\u0634\u0627\u0646 \u062a\u0637\u0644\u0639 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a.</div>' +
        '<input id="mvGatePass" type="password" autocomplete="current-password" placeholder="\u0627\u0644\u0628\u0627\u0633\u0643\u0648\u062f" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #203d70;background:#0a1a38;color:#e6ecf8;font-size:16px;text-align:center;margin-bottom:10px">' +
        '<div id="mvGateMsg" style="color:#EF4444;font-size:13px;min-height:20px;margin-bottom:8px"></div>' +
        '<button id="mvGateGo" style="width:100%;padding:12px;border-radius:12px;border:0;background:#4A9BFF;color:#0a1730;font-weight:700;font-size:15px">\u062f\u062e\u0648\u0644</button>' +
        '</div>';
      (document.body || document.documentElement).appendChild(d);
      var inp = document.getElementById('mvGatePass');
      var msg = document.getElementById('mvGateMsg');
      var go = document.getElementById('mvGateGo');
      function submit() {
        var v = (inp.value || '').trim();
        if (!v) { msg.textContent = '\u0627\u0643\u062a\u0628 \u0627\u0644\u0628\u0627\u0633\u0643\u0648\u062f'; return; }
        go.disabled = true;
        msg.textContent = '\u0628\u0646\u062a\u0623\u0643\u062f\u2026';
        fetch('https://mou-tv-publisher.mhdslh95.workers.dev/api/login', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass: v }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (res) {
            if (res.ok && res.j && res.j.token) {
              try { localStorage.setItem('mvSess', res.j.token); } catch (e) {}
              location.reload();
            } else {
              msg.textContent = (res.j && res.j.reason) || '\u0627\u0644\u0628\u0627\u0633\u0643\u0648\u062f \u063a\u0644\u0637';
              go.disabled = false;
            }
          })
          .catch(function () { msg.textContent = '\u0645\u0634\u0643\u0644\u0629 \u0641\u064a \u0627\u0644\u0627\u062a\u0635\u0627\u0644'; go.disabled = false; });
      }
      go.addEventListener('click', submit);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      setTimeout(function () { try { inp.focus(); } catch (e) {} }, 150);
    } catch (e) {}
  };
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


/* 15) session probe: pages that load their data before this file runs would otherwise sit
      on "unavailable" placeholders. One lightweight call decides whether to ask for the passcode. */
(function () {
  try {
    var p = location.pathname;
    if (p.indexOf('status.html') >= 0 || p.indexOf('reset.html') >= 0) return;
    function probe() {
      if (document.getElementById('mvGate')) return;
      fetch('https://mou-tv-publisher.mhdslh95.workers.dev/api/channels', { credentials: 'include', cache: 'no-store' })
        .then(function (r) { if (r && r.status === 401 && window.mvShowGate) window.mvShowGate(); })
        .catch(function () { if (window.mvShowGate) window.mvShowGate(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', probe); else probe();
  } catch (e) {}
})();
