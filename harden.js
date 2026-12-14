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
              h.delete('x-mou-tv-session');
            } else if (Array.isArray(h)) {
              init.headers = h.filter(function (p) {
                return String(p[0]).toLowerCase() !== 'x-mou-tv-session';
              });
            } else {
              var o = {};
              for (var k in h) {
                if (String(k).toLowerCase() !== 'x-mou-tv-session') o[k] = h[k];
              }
              init.headers = o;
            }
          } catch (e) {}
        }
        return rawFetch.call(this, input, init);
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
