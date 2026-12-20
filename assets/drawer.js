/* قائمة «المزيد» الجانبية: تفتح لما الصفحة تحمّل، وتقفل بـ X أو بالضغط برّه أو Esc. */
(function () {
  'use strict';
  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('scrim');
  var closeBtn = document.getElementById('closeDrawer');
  if (!drawer || !scrim) return;

  function open() {
    scrim.classList.add('on');
    drawer.classList.add('on');
    document.documentElement.style.overflow = 'hidden';
    var first = drawer.querySelector('.drow');
    if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }

  function close() {
    scrim.classList.remove('on');
    drawer.classList.remove('on');
    document.documentElement.style.overflow = '';
    var ref = document.referrer || '';
    var fromSite = ref.indexOf(location.origin) === 0;
    setTimeout(function () {
      if (fromSite && history.length > 1) history.back();
      else location.href = 'index.html';
    }, 170);
  }

  requestAnimationFrame(open);
  scrim.addEventListener('click', close);
  if (closeBtn) closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });
})();
