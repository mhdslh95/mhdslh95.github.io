/* harden.js - session hygiene + HTML escaping helpers.
   Loaded last on every page.
   1) The session token never touches JavaScript-readable storage: writes and reads of the
      legacy 'mvTok' key are blocked and any stored copy is removed.
   2) Every request goes out with credentials:'include' and the legacy x-mou-tv-session
      header is stripped, so the httpOnly session cookie is the only credential.
   3) window.mvEsc(text) escapes HTML; window.mvSafe(el, text) writes outside text as text
      instead of markup. Renderers showing comments, titles or any outside text should use
      mvSafe instead of innerHTML. */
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
})();
