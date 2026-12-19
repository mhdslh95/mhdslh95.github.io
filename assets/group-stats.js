/* إحصائيات كل مجموعة من نفس الـAPI اللي الصفحة بتقرأ منه.
   مفيش رقم بيتكتب هنا: أي حاجة الـAPI مش بيرجّعها بتظهر «غير متاح». */
(function () {
  'use strict';
  var G = {
    a: { yt: 'UCI3x0OaMS6ldInVmii7Uqag', tt: ['mouhslah'], fb: true },
    b: { yt: 'UCtSdIZh4bWckBBs4FK0V63A', tt: ['enggrz'], fb: false }
  };
  var key = (window.GROUP_KEY === 'b') ? 'b' : 'a';
  var cfg = G[key];
  var NA = 'غير متاح';

  function $(id) { return document.getElementById(id); }
  function num(v) { return (v == null || isNaN(Number(v))) ? NA : Number(v).toLocaleString('en-US'); }
  function card(title, cls, rows) {
    var out = '<div class="statcard"><div class="sh"><span class="badge ' + cls + '">' + title + '</span></div>';
    rows.forEach(function (r) { out += '<div class="srow"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; });
    return out + '</div>';
  }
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

  function paint(d, feed) {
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
    ]);

    var vids = (feed && feed.videos) || [];
    var mine = vids.filter(function (v) {
      var acc = String(v.account || '').replace(/^@/, '').toLowerCase();
      return String(v.platform) === 'tiktok' && cfg.tt.indexOf(acc) >= 0;
    });
    var tv = 0;
    mine.forEach(function (v) { tv += Number(v.views) || 0; });

    html += card('TikTok', 'tt', [
      ['متابعين', NA],
      ['فيديوهات في الفيد', mine.length ? num(mine.length) : NA],
      ['مشاهدات الفيد', mine.length ? num(tv) : NA]
    ]);

    if (cfg.fb) {
      var f = d.facebookStats || null;
      html += card('Facebook', 'fb', [
        ['متابعين', num(f ? f.followers : null)],
        ['مشاهدات', num(f ? f.views : null)],
        ['تفاعل', num(f ? f.engagement : null)]
      ]);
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
    Promise.all([
      window.PlatformData.load({ refresh: true }).catch(function () { return null; }),
      window.PlatformData.loadTikTokFeed().catch(function () { return null; })
    ]).then(function (r) { paint(r[0], r[1]); }).catch(function () {
      var b = $('statsBox');
      if (b) b.innerHTML = '<div class="empty">مقدرتش أجيب الأرقام دلوقتي.</div>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
