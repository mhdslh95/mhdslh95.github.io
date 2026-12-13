/* shared dashboard gate: checks the worker session, posts the passcode, keeps it on the device */
/* passcode gate: nothing on the dashboard is readable without a signed session cookie */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var gate=document.getElementById('gate'), form=document.getElementById('gateForm');
  var inp=document.getElementById('gatePass'), btn=document.getElementById('gateGo'), msg=document.getElementById('gateMsg');
  if(!gate||!form) return;
  function show(t){ if(t!=null) msg.textContent=t; gate.classList.remove('off'); }
  function hide(){ gate.classList.add('off'); }
  fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){
    if(r.status===200){ hide(); } else { show(''); }
  }).catch(function(){ show('مش قادر أوصل للسيرفر.'); });
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var v=(inp.value||'').trim();
    if(!v){ msg.textContent='اكتب الكود الأول.'; return; }
    btn.disabled=true; msg.textContent='بنراجع الكود…';
    fetch(W+'/api/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({pass:v})}).then(function(r){
      btn.disabled=false;
      if(r.ok){
        r.json().then(function(j){ try { if(j && j.token) localStorage.setItem('mvTok', JSON.stringify({t:j.token, e:j.expiresAt||0})); } catch(e){} })
         .then(function(){ msg.textContent=''; inp.value=''; location.reload(); })
         .catch(function(){ msg.textContent=''; inp.value=''; location.reload(); });
        return;
      }
      if(r.status===429){ msg.textContent='محاولات كتير. استنى دقيقة وجرب تاني.'; return; }
      if(r.status===503){ msg.textContent='السيرفر مفيهوش كود دخول متسجل.'; return; }
      msg.textContent='الكود غلط.';
    }).catch(function(){ btn.disabled=false; msg.textContent='مش قادر أوصل للسيرفر.'; });
  });
  document.addEventListener('click', function(e){
    if(e.target && e.target.closest && e.target.closest('#gateOut')){
      fetch(W+'/api/logout',{method:'POST',credentials:'include'}).then(function(){ location.reload(); }).catch(function(){ location.reload(); });
    }
  });
})();

;
