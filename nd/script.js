/* ===== لوحة تحكم القنوات الموحدة — بناء على الموك أب، بيانات حقيقية من الوركر ===== */
(function(){
  var W='https://mou-tv-publisher.mhdslh95.workers.dev';
  var T=null;
  function tok(){
    if(T) return Promise.resolve(T);
    return fetch(W+'/api/session',{cache:'no-store',credentials:'include'}).then(function(r){return r.json()}).then(function(j){T=j&&j.token||null;return T});
  }
  function api(p){
    return tok().then(function(t){
      return fetch(W+p,{cache:'no-store',credentials:'include',headers:t?{'x-mou-tv-session':t}:{}})
        .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json() });
    });
  }
  function fmt(n){ if(n==null||isNaN(n)) return '—'; return Number(n).toLocaleString('en-US'); }
  function pct(n){ if(n==null||isNaN(n)) return null; return (n>0?'+':'')+ (Math.round(n*10)/10) + '%'; }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}); }
  function dAr(iso){ try{ return new Date(iso).toLocaleDateString('ar-EG',{day:'numeric',month:'short'}); }catch(e){ return '—'; } }
  function nowAr(){ try{ return new Date().toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }

  var S={period:30, plat:'all', month:'all', data:null, err:null, loading:false};

  function icon(kind){
    if(kind==='youtube') return '<span class="pi yt"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.8 4.7 12 4.7 12 4.7s-5.8 0-7.6.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.8.5 7.6.5 7.6.5s5.8 0 7.6-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8M10 15.2V8.8l5.2 3.2z"/></svg></span>';
    if(kind==='tiktok') return '<span class="pi tt"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M16.5 3c.4 2.1 1.6 3.4 3.7 3.6v2.6c-1.4.1-2.7-.3-3.9-1.1v5.6c0 3.3-2.3 5.6-5.4 5.6A5.3 5.3 0 0 1 5.4 14c0-3.1 2.4-5.4 5.6-5.3v2.7c-.4-.1-.8-.2-1.2-.2-1.4 0-2.4 1-2.4 2.4 0 1.5 1 2.5 2.4 2.5 1.5 0 2.5-1 2.5-2.6V3z"/></svg></span>';
    if(kind==='facebook') return '<span class="pi fb"><svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M13.5 21v-7h2.4l.4-2.9h-2.8V9.3c0-.8.2-1.4 1.4-1.4h1.5V5.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.1V14h2.4v7z"/></svg></span>';
    return '<span class="pi all"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/></svg></span>';
  }

  function load(){
    S.loading=true; paintCards();
    var tasks=[api('/api/channels'),api('/api/subs'),api('/api/mine'),api('/api/fb/stats')];
    return Promise.all(tasks.map(function(p){return p.catch(function(e){return {__err:(e&&e.message)||'network'}})}))
      .then(function(r){
        var ch=r[0], subs=r[1], mine=r[2], fb=r[3];
        var d={channels:[],history:[],videos:[],fb:null,tiktok:null,errors:{}};
        if(ch && ch.__err) d.errors.channels=ch.__err; else if(ch && Array.isArray(ch.channels)) d.channels=ch.channels;
        if(subs && subs.__err) d.errors.subs=subs.__err; else if(subs && Array.isArray(subs.log)) d.history=subs.log;
        if(mine && mine.__err) d.errors.mine=mine.__err; else if(mine && Array.isArray(mine.items)) d.videos=mine.items;
        if(fb && fb.__err) d.errors.fb=fb.__err; else if(fb && fb.pageId) d.fb=fb;
        d.tiktok={connected:false,why:'مفيش ربط API لتيك توك — الأرقام بتتقرأ من الاستوديو نفسه.'};
        S.data=d; S.loading=false; S.err=null; paintAll();
      })
      .catch(function(e){ S.loading=false; S.err=(e&&e.message)||'network'; paintAll(); });
  }

  function ytTotals(){
    var d=S.data||{channels:[]};
    var views=0, subs=0, videos=0;
    (d.channels||[]).forEach(function(c){ views+=Number(c.views)||0; subs+=Number(c.subs)||0; videos+=Number(c.videos)||0; });
    return {views:views,subs:subs,videos:videos,n:(d.channels||[]).length};
  }
  function periodStart(){
    var t=new Date(); t.setHours(0,0,0,0); t.setDate(t.getDate()-S.period); return t;
  }
  function chanDelta(chId){
    var log=(S.data&&S.data.history)||[];
    var rows=log.filter(function(r){return r.ch===chId}).sort(function(a,b){return String(a.d).localeCompare(String(b.d))});
    if(!rows.length) return null;
    var start=periodStart();
    var inPeriod=rows.filter(function(r){ try{ return new Date(r.d+'T00:00:00') >= start; }catch(e){ return false } });
    if(inPeriod.length<2) return null;
    var a=inPeriod[0], b=inPeriod[inPeriod.length-1];
    var dv=(Number(b.views)||0)-(Number(a.views)||0);
    var ds=(Number(b.subs)||0)-(Number(a.subs)||0);
    var base=Number(a.views)||0;
    return {from:a.d,to:b.d,dv:dv,ds:ds,pct:base? (dv/base*100) : null};
  }
  function deltaChip(dl){
    if(!dl) return '<span class="nd-delta flat">مفيش فترة سابقة</span>';
    var p=pct(dl.pct);
    return '<span class="nd-delta'+(dl.dv>0?'':' flat')+'">'+(p||'—')+' <span style="opacity:.75">· '+fmt(dl.dv)+' مشاهدة</span></span>';
  }

  function cellYT(c){
    var dl=chanDelta(c.id);
    return '<div class="nd-cell">'
      +'<div class="nd-ch">'+icon('youtube')+'<div class="nm"><b>'+esc(c.title||'قناة يوتيوب')+'</b><small>'+esc(c.handle||'يوتيوب')+'</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(c.views)+'</b><span>مشاهدة</span></div>'
      +deltaChip(dl)
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(c.subs)+'</b><span>مشترك</span></div><div><b dir="ltr">'+fmt(c.videos)+'</b><span>فيديو</span></div></div>'
      +'</div>';
  }
  function cellTT(){
    return '<div class="nd-cell">'
      +'<div class="nd-ch">'+icon('tiktok')+'<div class="nm"><b>تيك توك · @mouhslah</b><small>مش متوصل</small></div></div>'
      +'<div class="nd-big"><b style="font-size:18px">مش متوصل</b></div>'
      +'<div class="nd-off">'+esc(S.data.tiktok.why)+'</div>'
      +'</div>';
  }
  function cellFB(){
    var fb=S.data.fb;
    if(!fb){
      return '<div class="nd-cell"><div class="nd-ch">'+icon('facebook')+'<div class="nm"><b>فيسبوك</b><small>مش مقروء</small></div></div>'
        +'<div class="nd-big"><b style="font-size:18px">مفيش قراءة</b></div>'
        +'<div class="nd-off">مقدرتش أقرأ صفحة فيسبوك دلوقتي'+(S.data.errors.fb?(' — '+esc(S.data.errors.fb)):'')+'.</div></div>';
    }
    return '<div class="nd-cell">'
      +'<div class="nd-ch">'+icon('facebook')+'<div class="nm"><b>'+esc(fb.pageName||'صفحة فيسبوك')+'</b><small>صفحة فيسبوك</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(fb.followers)+'</b><span>متابع</span></div>'
      +'<span class="nd-delta flat">مفيش قراءة سابقة</span>'
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(fb.views)+'</b><span>مشاهدة (page_media_view)</span></div><div><b>—</b><span>فيديوهات مش مقروءة</span></div></div>'
      +'</div>';
  }
  function cellTotal(){
    var yt=ytTotals(), fb=S.data.fb;
    var views=yt.views+(fb?Number(fb.views)||0:0);
    var people=yt.subs+(fb?Number(fb.followers)||0:0);
    return '<div class="nd-cell total">'
      +'<div class="nd-ch">'+icon('all')+'<div class="nm"><b>الإجمالي · كل المنصات المتصلة</b><small>يوتيوب'+(fb?' + فيسبوك':'')+' — تيك توك مش متوصل</small></div></div>'
      +'<div class="nd-big"><b dir="ltr">'+fmt(views)+'</b><span>مشاهدة</span></div>'
      +'<span class="nd-delta flat">المقارنة مش متاحة لإجمالي مختلط</span>'
      +'<div class="nd-sub2"><div><b dir="ltr">'+fmt(people)+'</b><span>مشترك + متابع</span></div><div><b dir="ltr">'+fmt(yt.videos)+'</b><span>فيديو على يوتيوب</span></div></div>'
      +'</div>';
  }

  function paintCards(){
    var host=document.getElementById('ndCards'); if(!host) return;
    if(S.loading){ host.innerHTML='<div class="nd-cell"><div class="nd-note">بنقرأ الأرقام…</div></div>'; return; }
    if(!S.data){ host.innerHTML='<div class="nd-cell"><div class="nd-note">مفيش بيانات.</div></div>'; return; }
    var p=S.plat, html='';
    if(p==='tiktok'){ host.innerHTML=cellTT(); return; }
    if(p==='facebook'){ host.innerHTML=cellFB()+cellTotal(); return; }
    if(p==='youtube'){ (S.data.channels||[]).forEach(function(c){ html+=cellYT(c); }); host.innerHTML=html+cellTotal(); return; }
    (S.data.channels||[]).forEach(function(c){ html+=cellYT(c); });
    host.innerHTML=html+cellTT()+cellFB()+cellTotal();
  }

  function months(){
    var log=(S.data&&S.data.history)||[], m={};
    log.forEach(function(r){ var k=String(r.d).slice(0,7); m[k]=1; });
    return Object.keys(m).sort();
  }
  function series(){
    var log=((S.data&&S.data.history)||[]).slice();
    if(S.month!=='all') log=log.filter(function(r){ return String(r.d).slice(0,7)===S.month; });
    var dates={};
    log.forEach(function(r){ dates[r.d]=1 });
    var ds=Object.keys(dates).sort();
    var byCh={};
    log.forEach(function(r){ (byCh[r.ch]=byCh[r.ch]||{})[r.d]=Number(r.views)||0 });
    return {dates:ds,byCh:byCh};
  }
  function paintLine(){
    var host=document.getElementById('ndLine'); if(!host) return;
    var s=series(), d=S.data;
    if(!s.dates.length || !(d.channels||[]).length){
      host.innerHTML='<div class="nd-empty"><b>مفيش سلسلة زمنية</b><span>الوركر بيحفظ قراءة واحدة في اليوم لكل قناة. لسه مفيش قراءتين في الفترة دي.</span></div>';
      return;
    }
    var Wd=560,H=210,padL=42,padR=10,padT=12,padB=26;
    var vals=[];
    (d.channels||[]).forEach(function(c){ Object.keys(s.byCh[c.id]||{}).forEach(function(k){ vals.push(s.byCh[c.id][k]) }) });
    var min=Math.min.apply(null,vals), max=Math.max.apply(null,vals);
    if(min===max){ min=Math.max(0,min-1); max=max+1; }
    var x=function(i){ return padL + (s.dates.length===1?0:(i*(Wd-padL-padR)/(s.dates.length-1))) };
    var y=function(v){ return padT + (1-(v-min)/(max-min))*(H-padT-padB) };
    var colors=['#ff5a5f','#f59e0b','#22d3ee','#4a9dff'];
    var svg='<svg class="nd-line" viewBox="0 0 '+Wd+' '+H+'" role="img" aria-label="المشاهدات التراكمية">';
    for(var g=0; g<4; g++){
      var gy=padT+(g*(H-padT-padB)/3);
      var gv=Math.round(max-(g*(max-min)/3));
      svg+='<line x1="'+padL+'" y1="'+gy.toFixed(1)+'" x2="'+(Wd-padR)+'" y2="'+gy.toFixed(1)+'" stroke="#1b2540" stroke-width="1"/>';
      svg+='<text x="'+(padL-6)+'" y="'+(gy+3.5).toFixed(1)+'" fill="#7d8aa5" font-size="9" text-anchor="end">'+fmt(gv)+'</text>';
    }
    s.dates.forEach(function(dt,i){
      svg+='<text x="'+x(i).toFixed(1)+'" y="'+(H-8)+'" fill="#7d8aa5" font-size="9" text-anchor="middle">'+esc(dAr(dt))+'</text>';
    });
    var legend='';
    (d.channels||[]).forEach(function(c,ci){
      var pts=[], col=colors[ci%colors.length];
      s.dates.forEach(function(dt,i){ if(s.byCh[c.id] && s.byCh[c.id][dt]!=null) pts.push([x(i),y(s.byCh[c.id][dt])]); });
      if(!pts.length) return;
      svg+='<polyline fill="none" stroke="'+col+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="'+pts.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' ')+'"/>';
      pts.forEach(function(p){ svg+='<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="2.6" fill="'+col+'"/>' });
      legend+='<span><i style="background:'+col+'"></i>'+esc(c.title||c.handle||'قناة')+'</span>';
    });
    svg+='</svg>';
    host.innerHTML=svg;
    var lg=document.getElementById('ndLegend'); if(lg) lg.innerHTML=legend||'<span class="nd-muted">مفيش سلسلة</span>';
  }
  function paintDonut(){
    var host=document.getElementById('ndDonut'), leg=document.getElementById('ndDonutLegend');
    if(!host||!leg) return;
    var yt=ytTotals().views, fb=S.data.fb?Number(S.data.fb.views)||0:0;
    var tot=yt+fb;
    if(!tot){ host.style.background='conic-gradient(#26314c 0 100%)'; host.innerHTML='<span><b>—</b>مفيش أرقام</span>'; leg.innerHTML='<div><span>مفيش مشاهدات مقروءة</span></div>'; return; }
    var p=Math.round(yt/tot*100);
    host.style.background='conic-gradient(#ff5a5f 0 '+p+'%, #4a9dff '+p+'% 100%)';
    host.innerHTML='<span><b dir="ltr">'+p+'%</b>يوتيوب</span>';
    leg.innerHTML='<div><span><i style="background:#ff5a5f"></i>يوتيوب</span><b dir="ltr">'+fmt(yt)+'</b></div>'
      +'<div><span><i style="background:#4a9dff"></i>فيسبوك</span><b dir="ltr">'+fmt(fb)+'</b></div>'
      +'<div><span><i style="background:#22d3ee;opacity:.35"></i>تيك توك</span><span>مش متوصل</span></div>';
  }
  function paintBars(){
    var host=document.getElementById('ndBars'); if(!host) return;
    host.innerHTML='<div class="nd-empty"><b>مفيش بيانات ديموغرافيا</b><span>الأعمار والجنس بتيجي من YouTube Analytics، ومش مربوط بالوركر. مبنحطش أرقام تقديرية مكانها.</span></div>';
  }
  function paintTable(){
    var host=document.getElementById('ndTableBody'); if(!host) return;
    var d=S.data, rows=[];
    if(S.plat==='tiktok'){
      host.innerHTML='<div class="nd-empty"><b>تيك توك مش متوصل</b><span>مفيش أرقام فيديوهات تيك توك على السيرفر.</span></div>'; return;
    }
    if(S.plat==='facebook'){
      host.innerHTML='<div class="nd-empty"><b>مفيش فيديوهات فيسبوك في البيانات</b><span>الصفحة مربوطة وبترجع متابعين ومشاهدات، لكن مفيش قايمة فيديوهات من الـAPI.</span></div>'; return;
    }
    rows=(d.videos||[]).slice().sort(function(a,b){ return (Number(b.views)||0)-(Number(a.views)||0) }).slice(0,8);
    if(!rows.length){ host.innerHTML='<div class="nd-empty"><b>مفيش فيديوهات مقروءة</b><span>الوركر مش راجع فيديوهات دلوقتي.</span></div>'; return; }
    host.innerHTML=rows.map(function(v){
      var views=Number(v.views)||0, eng=(Number(v.likes)||0)+(Number(v.comments)||0);
      var er=views? (eng/views*100) : null;
      return '<div class="nd-tr">'
        +'<div class="c-th"><img class="nd-thumb" loading="lazy" src="'+esc(v.thumb||'')+'" alt=""></div>'
        +'<div class="c-tt nd-tt"><b>'+esc(v.title||'—')+'</b><small>'+esc(v.channelTitle||'يوتيوب')+' · '+esc(dAr(v.publishedAt))+'</small></div>'
        +'<div class="c-plat"><span class="nd-badge">يوتيوب</span></div>'
        +'<div class="c-views nd-num" dir="ltr">'+fmt(views)+'</div>'
        +'<div class="c-watch nd-muted">غير متاح</div>'
        +'<div class="c-eng nd-num" dir="ltr">'+(er==null?'—':(Math.round(er*10)/10)+'%')+'</div>'
        +'<div class="c-meta"><span class="m">'+fmt(views)+' مشاهدة</span><span class="m">تفاعل '+(er==null?'—':(Math.round(er*10)/10)+'%')+'</span><span class="m nd-muted">وقت المشاهدة غير متاح</span></div>'
        +'</div>';
    }).join('');
  }
  function paintFoot(){
    var el=document.getElementById('ndFoot'); if(!el) return;
    var bits=['الأرقام من الوركر مباشرة: /api/channels و/api/subs و/api/mine و/api/fb/stats'];
    bits.push('آخر قراءة: '+nowAr());
    var log=(S.data&&S.data.history)||[];
    if(log.length){
      var ds=log.map(function(r){return r.d}).sort();
      bits.push('سلسلة المشاهدات من '+dAr(ds[0])+' لـ'+dAr(ds[ds.length-1])+' ('+ds.length+' قراءة محفوظة)');
    }
    if(S.data && S.data.errors && Object.keys(S.data.errors).length){
      bits.push('فيه قراءة فشلت: '+Object.keys(S.data.errors).map(function(k){return k+' ('+S.data.errors[k]+')'}).join('، '));
    }
    el.textContent=bits.join(' · ');
  }
  function paintAll(){ paintCards(); paintLine(); paintDonut(); paintBars(); paintTable(); paintFoot(); }

  function boot(){
    if(!document.getElementById('ndCards')) return;
    var per=document.getElementById('ndPeriod'), plat=document.getElementById('ndPlat');
    if(per) per.addEventListener('change',function(){ S.period=Number(per.value)||30; paintAll(); });
    if(plat) plat.addEventListener('change',function(){ S.plat=plat.value||'all'; syncChips(); paintAll(); });
    Array.prototype.forEach.call(document.querySelectorAll('#hv-dashboard .nd-chip'),function(b){
      b.addEventListener('click',function(){
        S.plat=b.getAttribute('data-p')||'all';
        if(plat) plat.value=S.plat;
        syncChips(); paintAll();
      });
    });
    var mo=document.getElementById('ndMonth');
    if(mo) mo.addEventListener('change',function(){ S.month=mo.value; paintLine(); });
    load().then(function(){
      var m=months();
      if(mo){
        mo.innerHTML='<option value="all">كل الشهور</option>'+m.map(function(k){
          var lbl=k; try{ lbl=new Date(k+'-01T00:00:00').toLocaleDateString('ar-EG',{month:'long',year:'numeric'}); }catch(e){}
          return '<option value="'+k+'">'+lbl+'</option>';
        }).join('');
      }
    });
  }
  function syncChips(){
    Array.prototype.forEach.call(document.querySelectorAll('#hv-dashboard .nd-chip'),function(b){
      b.classList.toggle('on', (b.getAttribute('data-p')||'all')===S.plat);
    });
  }
  function setMode(){
    var on=document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on');
    document.body.classList.toggle('nd-dash', !!on);
  }
  document.addEventListener('hub:page',function(e){
    setMode();
    var v=e.detail&&e.detail.view;
    if(v==='dashboard'){ boot(); if(!S.data) load().then(paintAll); }
  });
  if(document.readyState!=='loading') setTimeout(function(){ setMode(); if(document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on')) boot(); },300);
  else document.addEventListener('DOMContentLoaded',function(){ setTimeout(function(){ setMode(); if(document.getElementById('hv-dashboard') && document.getElementById('hv-dashboard').classList.contains('on')) boot(); },300); });
})();
