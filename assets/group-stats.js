/* إحصائيات كل مجموعة من نفس الـAPI اللي الصفحة بتقرأ منه.
   مفيش رقم بيتكتب هنا: أي حاجة الـAPI مش بيرجّعها بتظهر «غير متاح». */
(function () {
  'use strict';
  var G = {
    a: { yt: 'UCI3x0OaMS6ldInVmii7Uqag', tt: ['mouhslah'], fb: true, fbPath: '/api/fb/stats', fbLabel: 'صفحة المجموعة الدينية' },
    b: { yt: 'UCtSdIZh4bWckBBs4FK0V63A', tt: ['enggrz'], fb: true, fbPath: '/api/fb-b/stats', fbLabel: 'صفحة «عندك مشكلة؟»' }
  };
  var key = (window.GROUP_KEY === 'b' ||
    (document.body && document.body.getAttribute('data-group')) === 'b' ||
    /group-b\.html/i.test(location.pathname)) ? 'b' : 'a';
  var cfg = G[key];
  var NA = 'غير متاح';
  /* أرقام تيك توك الرسمية من TikTok Display API عن طريق الوركر. */
  var TT_STATS = 'https://tt-stats.mhdslh95.workers.dev/stats';

  function $(id) { return document.getElementById(id); }
  function num(v) { return (v == null || isNaN(Number(v))) ? NA : Number(v).toLocaleString('en-US'); }
  function card(title, cls, rows, sub, foot) {
    var out = '<div class="statcard"><div class="sh"><span class="badge ' + cls + '">' + title + '</span></div>';
    if (sub) out += '<div class="ssub">' + sub + '</div>';
    rows.forEach(function (r) { out += '<div class="srow"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; });
    if (foot) out += '<div class="ssub" style="margin:8px 0 0">' + foot + '</div>';
    return out + '</div>';
  }
  function clock(iso) {
    if (!iso) return '';
    var dt = new Date(iso);
    if (isNaN(dt.getTime())) return '';
    try {
      return dt.toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return String(iso).slice(0, 16).replace('T', ' '); }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function last7(items, dateKey) {
    var now = Date.now(), from = now - 7 * 864e5, n = 0, v = 0, best = null;
    (items || []).forEach(function (it) {
      var t = Date.parse(it[dateKey] || '') || 0;
      if (t >= from && t <= now + 864e5) {
        n++; v += Number(it.views) || 0;
        if (!best || (Number(it.views) || 0) > (Number(best.views) || 0)) best = it;
      }
    });
    return { n: n, v: v, best: best };
  }

  function paint(d, feed, fbb, ttStats) {
    var box = $('statsBox');
    if (!box) return;
    d = d || {};
    var chans = d.channels || [];
    var ch = null;
    for (var i = 0; i < chans.length; i++) { if (String(chans[i].id) === cfg.yt) { ch = chans[i]; break; } }

    var html = card('YouTube', 'yt', [
      ['مشتركين', num(ch ? ch.subs : null)],
      ['مشاهدات', num(ch ? ch.views : null)],
      ['فيديوهات', num(ch ? ch.videos : null)]
    ], ch ? esc((ch.title || '') + (ch.handle ? ' · ' + ch.handle : '')) : '');

    var vids = (feed && feed.videos) || [];
    var mine = vids.filter(function (v) {
      var acc = String(v.account || '').replace(/^@/, '').toLowerCase();
      return String(v.platform) === 'tiktok' && cfg.tt.indexOf(acc) >= 0;
    });
    /* هاندل تيك توك الحقيقي من رابط الفيديو نفسه (tiktok.com/@handle)،
       لأن مفتاح الحساب في الفيد مختصر مش دايمًا نفس الهاندل. */
    var ttHandle = '';
    for (var vi = 0; vi < mine.length && !ttHandle; vi++) {
      var u = String(mine[vi].url || '');
      var MARK = 'tiktok.com/@';
      var at = u.indexOf(MARK);
      if (at >= 0) {
        var h = u.slice(at + MARK.length).split('/')[0].split('?')[0];
        if (h) ttHandle = '@' + h;
      }
    }
    if (!ttHandle) ttHandle = '@' + cfg.tt[0];
    var tv = 0, tl = 0, tvAny = false, tlAny = false;
    mine.forEach(function (v) {
      if (v.views != null && isFinite(Number(v.views))) { tv += Number(v.views); tvAny = true; }
      if (v.likes != null && isFinite(Number(v.likes))) { tl += Number(v.likes); tlAny = true; }
    });

    var accs = (ttStats && ttStats.accounts) ? ttStats.accounts : null;
    var ttA = accs ? accs.a : null;
    var ttB = accs ? accs.b : null;
    if (key === 'a') {
      /* المجموعة أ: أرقام تيك توك الرسمية من الوركر (TikTok Display API). */
      var handleA = '@' + ((ttA && ttA.username) ? ttA.username : 'mouhsalah95');
      html += card('TikTok', 'tt', [
        ['متابعين', num(ttA ? ttA.followers : null)],
        ['فيديوهات في الفيد', num(ttA ? ttA.videos : null)],
        ['مشاهدات الفيد', num(ttA ? ttA.views : null)],
        ['لايكات الفيد', num(ttA ? ttA.likes : null)]
      ], esc(handleA) + ' · TikTok API', ttA && ttA.updated_at ? 'آخر تحديث: ' + esc(clock(ttA.updated_at)) : '');
    } else {
      /* المجموعة ب: لسه على الفيد لحد ما الحساب يتحدد. */
      var connB = '@' + ((ttB && ttB.username) ? ttB.username : 'enggrs');
      html += card('TikTok', 'tt', [
        ['متابعين', NA],
        ['فيديوهات في الفيد', mine.length ? num(mine.length) : NA],
        ['مشاهدات الفيد', tvAny ? num(tv) : NA],
        ['لايكات الفيد', tlAny ? num(tl) : NA]
      ], esc(ttHandle) + ' · فيد TikTok', 'الحساب المتوصل: ' + esc(connB));
    }

    if (cfg.fb) {
      var f = (cfg.fbPath === '/api/fb/stats') ? (d.facebookStats || null) : fbb;
      var okPage = f && f.ok !== false;
      html += card('Facebook', 'fb', [
        ['متابعين', num(okPage ? f.followers : null)],
        ['مشاهدات', num(okPage ? f.views : null)],
        ['تفاعل', num(okPage ? f.engagement : null)]
      ], okPage ? esc(f.pageName || cfg.fbLabel) : cfg.fbLabel);
    }
    box.innerHTML = html;

    var ytPosts = (d.posts || []).filter(function (p) { return String(p.channelId) === cfg.yt; });
    var wy = last7(ytPosts, 'publishedAt');
    var wt = last7(mine, 'postedISO');
    var wb = $('weekBox');
    if (wb) {
      wb.innerHTML =
        '<div class="wrow"><span>YouTube</span><b>' + num(wy.n) + ' فيديو · ' + num(wy.v) + ' مشاهدة</b></div>' +
        '<div class="wrow"><span>TikTok</span><b>' + num(wt.n) + ' فيديو · ' + num(wt.v) + ' مشاهدة</b></div>' +
        '<p class="libnote">دي مشاهدات الفيديوهات اللي نزلت في آخر ٧ أيام، مش مشاهدات آخر ٧ أيام لوحدها.</p>';
    }
    var at = $('statsAt');
    if (at) at.textContent = 'آخر تحديث: ' + String(d.fetchedAt || '').slice(0, 16).replace('T', ' ');
  }

  function boot() {
    if (!window.PlatformData) {
      var box = $('statsBox');
      if (box) box.innerHTML = '<div class="empty">الأرقام مش متاحة دلوقتي.</div>';
      return;
    }
    var ttP = fetch(TT_STATS + '?_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    var extra = (cfg.fbPath && cfg.fbPath !== '/api/fb/stats')
      ? window.PlatformData.request(cfg.fbPath).then(function (r) { return r.json(); }).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([
      window.PlatformData.load({ refresh: true }).catch(function () { return null; }),
      window.PlatformData.loadTikTokFeed().catch(function () { return null; }),
      extra,
      ttP
    ]).then(function (r) { paint(r[0], r[1], r[2], r[3]); }).catch(function () {
      var b = $('statsBox');
      if (b) b.innerHTML = '<div class="empty">مقدرتش أجيب الأرقام دلوقتي.</div>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
