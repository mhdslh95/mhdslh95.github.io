/* shared dashboard gate: one session for the whole site */
/* the home page shows the passcode gate; every other page sends you back to it */
(function(){
  'use strict';
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  function boot(){
    var path=(location.pathname||'/');
    var home=(path==='/'||/\/index\.html$/i.test(path));
    var gate=document.getElementById('gate'), form=document.getElementById('gateForm');
    var inp=document.getElementById('gatePass'), btn=document.getElementById('gateGo'), msg=document.getElementById('gateMsg');
    function tok(){
      try{ var j=JSON.parse(localStorage.getItem('mvTok')||'null');
        if(!j||!j.t) return null;
        if(j.e && j.e>0 && j.e*1000 < Date.now()){ localStorage.removeItem('mvTok'); return null; }
        return j.t;
      }catch(e){ return null; }
    }
    function toHome(){
      if(home) return;
      location.replace('/index.html?next='+encodeURIComponent(location.pathname+location.search));
    }
    function signedIn(){ if(gate) gate.classList.add('off'); }
    function needCode(t){
      if(!gate){ toHome(); return; }
      if(msg) msg.textContent=(t||'');
      gate.classList.remove('off');
      if(inp) setTimeout(function(){ try{ inp.focus(); }catch(e){} },80);
    }
    var t0=tok();
    if(t0){
      signedIn();
      fetch(W+'/api/session',{cache:'no-store',credentials:'include',headers:{'x-mou-tv-session':t0}}).then(function(r){
        if(r.status===200) return;
        try{ localStorage.removeItem('mvTok'); }catch(e){}
        if(home){ needCode('الجلسة انتهت. اكتب الكود تاني.'); } else { toHome(); }
      }).catch(function(){});
    } else {
      if(home){ needCode(''); } else { toHome(); }
    }
    if(!form) return;
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var v=(inp.value||'').trim();
      if(!v){ if(msg) msg.textContent='اكتب الكود الأول.'; return; }
      btn.disabled=true; if(msg) msg.textContent='بنراجع الكود…';
      fetch(W+'/api/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({pass:v})}).then(function(r){
        btn.disabled=false;
        if(r.ok){
          r.json().then(function(j){
            try{ if(j&&j.token) localStorage.setItem('mvTok',JSON.stringify({t:j.token,e:j.expiresAt||0})); }catch(e){}
          }).then(function(){
            if(msg) msg.textContent=''; inp.value='';
            var qs=new URLSearchParams(location.search), nx=qs.get('next');
            if(nx && nx.charAt(0)==='/' && nx.indexOf('//')!==0){ location.replace(nx); } else { location.reload(); }
          }).catch(function(){ location.reload(); });
          return;
        }
        if(r.status===429){ if(msg) msg.textContent='محاولات كتير. استنى دقيقة وجرب تاني.'; return; }
        if(r.status===503){ if(msg) msg.textContent='السيرفر مفيهوش كود دخول متسجل.'; return; }
        if(msg) msg.textContent='الكود غلط.';
      }).catch(function(){ btn.disabled=false; if(msg) msg.textContent='مش قادر أوصل للسيرفر.'; });
    });
    document.addEventListener('click', function(e){
      if(e.target && e.target.closest && e.target.closest('#gateOut')){
        try{ localStorage.removeItem('mvTok'); }catch(err){}
        fetch(W+'/api/logout',{method:'POST',credentials:'include'}).then(function(){ location.replace('/index.html'); }).catch(function(){ location.replace('/index.html'); });
      }
    });
  }
  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded',boot); } else { boot(); }
})();
