/* Public page access: no interactive passcode screen or redirect.
   Sensitive API operations remain protected by server-side session/role checks. */
(function () {
  'use strict';
  function removeGate() {
    var gate = document.getElementById('gate');
    if (gate) gate.remove();
    document.documentElement.classList.remove('gated', 'locked');
    if (document.body) document.body.classList.remove('gated', 'locked');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', removeGate, { once: true });
  } else {
    removeGate();
  }
  window.addEventListener('pageshow', removeGate);
})();