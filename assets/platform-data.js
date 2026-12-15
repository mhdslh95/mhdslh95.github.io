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

  function loadTikTokFeed() {
    return fetch(FEED + '?_=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('TikTok feed HTTP ' + r.status);
      return r.json();
    });
  }

  root.PlatformData = {
    workerUrl: WORKER,
    load: load,
    loadTikTokFeed: loadTikTokFeed,
    invalidate: function () { cached = null; cachedAt = 0; pending = null; },
    isAvailable: function (snapshot, key) {
      return !!(snapshot && snapshot.availability && snapshot.availability[key]);
    }
  };
})(window);
