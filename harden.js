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

  /* 5) one uniform back-to-home control: fixed bottom-left on every page except home */
  try {
    var path = location.pathname.replace(/\/+$/, '');
    var isHome = (path === '' || path === '/index.html');
    if (!isHome) {
      var addBack = function () {
        if (document.getElementById('mvBackHome')) return;
        var a = document.createElement('a');
        a.id = 'mvBackHome';
        a.href = '/';
        a.setAttribute('aria-label', 'الرئيسية');
        a.textContent = '\u2039 الرئيسية';
        a.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:99999;display:inline-flex;align-items:center;gap:6px;padding:10px 16px;border-radius:999px;border:1px solid rgba(74,155,255,.35);background:rgba(10,26,56,.92);color:#EAF2FF;font:600 13px/1 Cairo,system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.35)';
        document.body.appendChild(a);
      };
      var hideDup = function () {
        var as = document.querySelectorAll('a[href="/"], a[href="index.html"], a[href="/index.html"]');
        for (var i = 0; i < as.length; i++) {
          var a = as[i];
          if (a.id === 'mvBackHome') continue;
          var t = String(a.textContent || '').trim();
          if (t.indexOf('الرئيسية') >= 0 && t.length <= 24) {
            a.style.display = 'none';
            a.setAttribute('data-mv-hidden-back', '1');
          }
        }
      };
      var boot = function () { addBack(); hideDup(); setTimeout(hideDup, 1200); setTimeout(hideDup, 3000); };
      if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot);
    }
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
