/* صفحة مشاهدة واحدة لكل أنواع المحتوى: يوتيوب · تيك توك · فيسبوك · ملف من المكتبة.
   كل رقم من مصدره، واللي مش راجع بيتكتب «غير متاح» — الصفحة ما بتقعش لو البيانات ناقصة. */
(function () {
  'use strict';
  var NA = 'غير متاح';
  var q = new URLSearchParams(location.search);
  var platform = String(q.get('platform') || '').toLowerCase();
  var id = q.get('id') || '';
  var src = q.get('src') || '';
  var fbUrl = q.get('url') || '';
  var titleHint = q.get('title') || '';

  function $(i) { return document.getElementById(i); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function num(v) { return (v == null || v === '' || isNaN(Number(v))) ? NA : Number(v).toLocaleString('en-US'); }
  function dateOf(iso) {
    if (!iso) return NA;
    var d = new Date(iso);
    if (isNaN(d.getTime())) return NA;
    try {
      return d.toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return String(iso).slice(0, 16).replace('T', ' '); }
  }
  function platName(p) {
    return ({ youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', file: 'ملف من المكتبة' })[p] || (p || NA);
  }

  function player(html) {
    var box = $('player');
    if (box) box.innerHTML = html;
  }
  function fail(msg) {
    var box = $('player');
    if (box) box.innerHTML = '<div class="empty">' + esc(msg) + '</div>';
  }

  function render(d) {
    d = d || {};
    var head = $('wHead');
    if (head) head.textContent = d.title || titleHint || 'مشاهدة';
    var sub = $('wSub');
    if (sub) sub.textContent = platName(platform) + (d.channel ? ' · ' + d.channel : '');
    document.title = (d.title || titleHint || 'مشاهدة') + ' — لوحة مو';

    var rows = [
      ['المنصة', platName(platform)],
      ['الحساب / القناة', d.channel || NA],
      ['التاريخ', dateOf(d.at)]
    ];
    var chips = window.StatChips ? window.StatChips.html({ views: d.views, likes: d.likes, comments: d.comments }) : '';
    var open = d.open ? '<a class="wopen" href="' + esc(d.open) + '" target="_blank" rel="noopener">افتح على ' + esc(platName(platform)) + ' ↗</a>' : '';
    var box = $('wMeta');
    if (box) {
      box.innerHTML = '<div class="wtitle">' + esc(d.title || titleHint || 'بدون عنوان') + '</div>' +
        rows.map(function (r) { return '<div class="wrow"><span>' + r[0] + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('') +
        chips + open;
    }
  }

  function ytAvailable(vid, cb) {
    var img = new Image();
    img.onload = function () { cb(!(img.naturalWidth <= 120)); };
    img.onerror = function () { cb(false); };
    img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
  }

  function showYoutube() {
    if (!id) { fail('الفيديو مش محدد.'); render({}); return; }
    player('<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(id) + '?rel=0&playsinline=1" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy" title="YouTube"></iframe>');
    render({ title: titleHint, open: 'https://youtu.be/' + id });
    ytAvailable(id, function (ok) {
      if (ok) return;
      fail('الفيديو ده غير متاح على يوتيوب — غالبًا اتشال أو خاص.');
    });
    if (!window.PlatformData) return;
    window.PlatformData.load().then(function (snap) {
      var items = (snap && snap.posts) || [];
      var hit = null;
      for (var i = 0; i < items.length; i++) { if (String(items[i].videoId) === id) { hit = items[i]; break; } }
      render({
        title: hit ? hit.title : titleHint,
        channel: hit ? (hit.channelTitle || NA) : NA,
        at: hit ? hit.publishedAt : null,
        views: hit ? hit.views : null,
        likes: hit ? hit.likes : null,
        comments: hit ? hit.comments : null,
        open: 'https://youtu.be/' + id
      });
    }).catch(function () {});
  }

  function showTiktok() {
    if (!id) { fail('الفيديو مش محدد.'); render({}); return; }
    player('<iframe src="https://www.tiktok.com/embed/v2/' + encodeURIComponent(id) + '" allow="encrypted-media;" allowfullscreen loading="lazy" title="TikTok"></iframe>');
    render({ title: titleHint });
    if (!window.PlatformData) return;
    window.PlatformData.loadTikTokFeed().then(function (feed) {
      var vs = (feed && feed.videos) || [];
      var hit = null;
      for (var i = 0; i < vs.length; i++) { if (String(vs[i].id) === id) { hit = vs[i]; break; } }
      var handle = hit ? String(hit.account || '') : '';
      var mk = 'tiktok.com/@';
      if (hit) {
        var u = String(hit.url || '');
        var at = u.indexOf(mk);
        if (at >= 0) handle = '@' + u.slice(at + mk.length).split('/')[0].split('?')[0];
      }
      render({
        title: hit ? (hit.caption || titleHint) : titleHint,
        channel: handle || NA,
        at: hit ? hit.postedISO : null,
        views: hit ? hit.views : null,
        likes: hit ? hit.likes : null,
        comments: hit ? hit.comments : null,
        open: hit ? hit.url : ''
      });
    }).catch(function () {});
  }

  function showFacebook() {
    var url = fbUrl || '';
    if (!url) { fail('رابط المنشور مش موجود.'); render({}); return; }
    player('<iframe src="https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(url) + '&show_text=false&width=560" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen loading="lazy" title="Facebook"></iframe>');
    render({ title: titleHint, open: url });
    if (!window.PlatformData) return;
    window.PlatformData.load().then(function (snap) {
      var items = (snap && snap.tiktokQueue) || [];
      var hit = null;
      for (var i = 0; i < items.length; i++) {
        if (String(items[i].platform) !== 'facebook') continue;
        var u = items[i].url ? ('https://www.facebook.com' + items[i].url) : '';
        if ((id && String(items[i].id) === id) || (u && u === url)) { hit = items[i]; break; }
      }
      render({
        title: hit ? (hit.title || titleHint) : titleHint,
        channel: hit ? (hit.account === 'fb:page:b' ? 'صفحة «عندك مشكلة؟»' : (hit.account === 'fb:page' ? 'الصفحة الدينية' : (hit.account || NA))) : NA,
        at: hit ? (hit.createdAt || hit.updatedAt) : null,
        views: null, likes: null, comments: null,
        open: url
      });
    }).catch(function () {});
  }

  function showFile() {
    if (!src) { fail('ملف الفيديو مش موجود.'); render({}); return; }
    player('<video src="' + esc(src) + '" controls playsinline preload="metadata"></video>');
    render({ title: titleHint || 'فيديو من المكتبة', channel: 'المكتبة', at: null, open: src });
  }

  try {
    if (platform === 'youtube') showYoutube();
    else if (platform === 'tiktok') showTiktok();
    else if (platform === 'facebook') showFacebook();
    else if (platform === 'file') showFile();
    else { fail('نوع المحتوى غير معروف.'); render({}); }
  } catch (e) {
    fail('حصلت مشكلة في تحميل الفيديو.');
    var er = $('err');
    if (er) { er.textContent = 'حصلت مشكلة في تحميل الفيديو: ' + e.message; er.style.display = 'block'; }
  }
})();
