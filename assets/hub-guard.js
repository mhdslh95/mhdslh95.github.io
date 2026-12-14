/* hub-guard.js - keeps the session out of JavaScript-readable storage.
   Loaded after assets/hub.js on every page that uses the hub shell.
   1) Blocks writes of the session token to localStorage and clears any old copy.
   2) Strips the legacy x-mou-tv-session header and sends every request with
      credentials:'include', so the httpOnly cookie is the only credential. */
(function () {
  'use strict';
  try {
    var rawSet = window.Storage && window.Storage.prototype.setItem;
    if (rawSet) {
      window.Storage.prototype.setItem = function (k, v) {
        if (String(k) === 'mvTok') return;
        return rawSet.call(this, k, v);
      };
    }
  } catch (e) {}
  try { window.localStorage.removeItem('mvTok'); } catch (e) {}
  try {
    var rawFetch = window.fetch;
    window.fetch = function (input, init) {
      init = init || {};
      init.credentials = init.credentials || 'include';
      var h = init.headers;
      if (h) {
        try {
          if (typeof Headers !== 'undefined' && h instanceof Headers) {
            h.delete('x-mou-tv-session');
          } else if (Array.isArray(h)) {
            init.headers = h.filter(function (p) { return String(p[0]).toLowerCase() !== 'x-mou-tv-session'; });
          } else {
            var o = {};
            for (var k in h) { if (String(k).toLowerCase() !== 'x-mou-tv-session') o[k] = h[k]; }
            init.headers = o;
          }
        } catch (e) {}
      }
      return rawFetch.call(this, input, init);
    };
  } catch (e) {}
})();
