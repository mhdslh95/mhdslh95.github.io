/* Legacy passcode gate disabled globally. Protected server APIs keep their own authorization. */
(function () {
  'use strict';
  function removePasscodeUI() {
    document.querySelectorAll('#gate, #gateForm, .gate-overlay, [data-passcode-gate]').forEach(function (el) {
      el.remove();
    });
    document.documentElement.classList.remove('gate-open');
    if (document.body) document.body.classList.remove('gate-open');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', removePasscodeUI, { once: true });
  } else {
    removePasscodeUI();
  }
  window.addEventListener('pageshow', removePasscodeUI);
})();
/* Release marker: this global gate removal is intended for GitHub Pages and Render. */
