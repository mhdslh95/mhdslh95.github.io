/* Shared social-platform data source.
 * All social dashboards should consume this snapshot instead of making
 * independent requests or embedding fallback metrics.
 */
(function (root) {
  'use strict';
  var WORKER = 'https://mou-tv-publisher.mhdslh95.workers.dev';
  var FEED = 'https://tiktok-data.surge.sh/data.json';
  var CACHE_MS = 20000;
  var pending = null;
  var cached = null;
  var cachedAt = 0;
  var session = null;
  var sessionAt = 0;
  var feedCache = null;
  var feedAt = 0;
  var feedPending = null;

  function request(path, token) {
    var headers = {};
    if (token) headers['x-mou-tv-session'] = token;
    return fetch(WORKER + path, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: headers
    }).then(function (response) {
      if (!response.ok) throw new Error('Platform API ' + path + ': HTTP ' + response.status);
      return response.json();
    });
  }

  function getSession(force) {
    if (!force && session && Date.now() - sessionAt < 7 * 60 * 1000) {
      return Promise.resolve(session);
    }
    return request('/api/session').then(function (data) {
      if (!data || !data.token) throw new Error('NO_PLATFORM_SESSION');
      session = data;
      sessionAt = Date.now();
      return data;
    });
  }

  function settledValue(result, key, fallback) {
    return result.status === 'fulfilled' && result.value != null
      ? result.value[key] != null ? result.value[key] : result.value
      : fallback;
  }

  function load(options) {
    options = options || {};
    if (!options.refresh && cached && Date.now() - cachedAt < CACHE_MS) {
      return Promise.resolve(cached);
    }
    if (pending) return pending;

    pending = getSession(!!options.refresh).then(function (auth) {
      var token = auth.token;
      var paths = [
        '/api/channels',
        '/api/mine',
        '/api/alerts/queue',
        '/api/schedule',
        '/api/fb/status',
        '/api/fb/stats',
        '/api/tt'
      ];
      return Promise.all(paths.map(function (path) {
        return request(path, token).then(function (data) {
          return { status: 'fulfilled', value: data };
        }).catch(function (error) {
          return { status: 'rejected', reason: error };
        });
      }));
    }).then(function (results) {
      var snapshot = {
        source: 'mou-tv-publisher',
        fetchedAt: new Date().toISOString(),
        sessionAvailable: true,
        channels: settledValue(results[0], 'channels', []),
        posts: settledValue(results[1], 'items', []),
        alerts: (function () {
          var value = results[2].status === 'fulfilled' ? results[2].value : null;
          return value ? (value.alerts || value.queue || value.items || value) : [];
        })(),
        schedule: settledValue(results[3], 'jobs', []),
        facebookStatus: results[4].status === 'fulfilled' ? results[4].value : null,
        facebookStats: results[5].status === 'fulfilled' ? results[5].value : null,
        tiktokQueue: settledValue(results[6], 'items', []),
        availability: {
          channels: results[0].status === 'fulfilled',
          posts: results[1].status === 'fulfilled',
          alerts: results[2].status === 'fulfilled',
          schedule: results[3].status === 'fulfilled',
          facebookStatus: results[4].status === 'fulfilled',
          facebookStats: results[5].status === 'fulfilled',
          tiktokQueue: results[6].status === 'fulfilled'
        }
      };
      cached = snapshot;
      cachedAt = Date.now();
      return snapshot;
    }).finally(function () {
      pending = null;
    });
    return pending;
  }

  function loadTikTokFeed(options) {
    options = options || {};
    if (!options.refresh && feedCache && Date.now() - feedAt < CACHE_MS) {
      return Promise.resolve(feedCache);
    }
    if (feedPending) return feedPending;
    feedPending = fetch(FEED + '?_=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('TikTok feed HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      feedCache = data;
      feedAt = Date.now();
      return data;
    }).finally(function () { feedPending = null; });
    return feedPending;
  }

  /* Short-lived same-browser GET cache: one data snapshot across every
     page using this adapter. Mutations are never cached. */
  (function installReadCache() {
    if (root.__platformFetchCacheInstalled || !root.fetch) return;
    root.__platformFetchCacheInstalled = true;
    var nativeFetch = root.fetch.bind(root);
    var entries = new Map();
    root.fetch = function (input, init) {
      init = init || {};
      var rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
      var method = String(init.method || (input && input.method) || 'GET').toUpperCase();
      var isWorker = rawUrl.indexOf(WORKER) === 0;
      var isFeed = rawUrl.indexOf(FEED) === 0;
      if (method !== 'GET' || (!isWorker && !isFeed)) {
        return nativeFetch(input, init);
      }
      var headers;
      try {
        headers = new Headers((init.headers) || (input && input.headers) || {});
      } catch (e) { headers = { get: function () { return ''; } }; }
      var token = headers.get ? (headers.get('x-mou-tv-session') || '') : '';
      var normalized = rawUrl.replace(/([?&])_=[^&]*/g, '$1').replace(/[?&]$/, '');
      var key = method + ' ' + normalized + ' ' + token;
      var ttl = isFeed ? CACHE_MS : (rawUrl.indexOf('/api/session') >= 0 ? 30000 : 8000);
      var hit = entries.get(key);
      if (hit && Date.now() - hit.at < ttl) return hit.promise.then(function (response) { return response.clone(); });
      var promise = nativeFetch(input, init).then(function (response) {
        if (!response.ok) { entries.delete(key); return response; }
        var copy = response.clone();
        entries.set(key, { at: Date.now(), promise: Promise.resolve(copy) });
        if (entries.size > 100) entries.delete(entries.keys().next().value);
        return response;
      }).catch(function (error) { entries.delete(key); throw error; });
      entries.set(key, { at: Date.now(), promise: promise.then(function (response) { return response.clone(); }) });
      return promise;
    };
  })();

  root.PlatformData = {
    workerUrl: WORKER,
    load: load,
    loadTikTokFeed: loadTikTokFeed,
    request: function (path, options) {
      options = options || {};
      var method = String(options.method || 'GET').toUpperCase();
      if (method !== 'GET') return fetch(WORKER + path, Object.assign({ credentials: 'include', cache: 'no-store' }, options));
      return getSession(false).then(function (auth) {
        var headers = Object.assign({}, options.headers || {});
        if (!headers['x-mou-tv-session']) headers['x-mou-tv-session'] = auth.token;
        return fetch(WORKER + path, Object.assign({ credentials: 'include', cache: 'no-store' }, options, { headers: headers }));
      });
    },
    invalidate: function () { cached = null; cachedAt = 0; pending = null; feedCache = null; feedAt = 0; feedPending = null; },
    isAvailable: function (snapshot, key) {
      return !!(snapshot && snapshot.availability && snapshot.availability[key]);
    }
  };
})(window);
