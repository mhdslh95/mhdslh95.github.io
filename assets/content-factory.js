(function(){
'use strict';
if(location.hostname==='mhdslh95.github.io'){location.replace('https://ai-robot-social-command-center-tts2.onrender.com/content-factory');return;}
var state={data:null,filter:'all'};
var $=function(id){return document.getElementById(id);};
var esc=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var fmt=function(v){return Number(v||0).toLocaleString('en-US');};
var api=function(path,opts){opts=opts||{};opts.credentials='same-origin';opts.headers=Object.assign({'Content-Type':'application/json'},opts.headers||{});return fetch('/api/content-factory'+path,opts).then(function(r){return r.json().then(function(x){if(!r.ok)throw new Error(x.error||('HTTP '+r.status));return x;});});};
function setTab(name){document.querySelectorAll('.cf-tabs button').forEach(function(b){b.classList.toggle('on',b.dataset.tab===name);});document.querySelectorAll('.cf-panel').forEach(function(p){p.classList.toggle('on',p.id==='tab-'+name);});}
function statusLabel(s){return ({idea:'فكرة',script:'سكريبت',production:'قيد الإنتاج',ready:'جاهز',scheduled:'مجدول',published:'منشور',failed:'متعثر',archived:'أرشيف'})[s]||s;}
function render(){
var d=state.data;if(!d)return;
var inv=d.inventory||{},q=d.queue||{},counts=q.counts||{};
$('cfKpis').innerHTML=[['مخزون المحتوى',inv.total],['جاهز للنشر',inv.ready],['قيد الإنتاج',inv.production],['منشور',inv.published]].map(function(x){return '<div class="cf-kpi"><b>'+fmt(x[1])+'</b><span>'+x[0]+'</span></div>';}).join('');
['A','B'].forEach(function(g){var rows=d.assets.filter(function(x){return x.group===g;});var target=(d.settings.reserveTargetPerGroup||21);var ready=rows.filter(function(x){return x.state==='ready';}).length;$('cfGroup'+g).innerHTML=[['جاهز',ready],['أفكار',rows.filter(function(x){return x.state==='idea';}).length],['المستهدف',target]].map(function(x){return '<div class="cf-mini"><b>'+fmt(x[1])+'</b><span>'+x[0]+'</span></div>';}).join('');});
$('cfQueueState').textContent=q.available?'متصل بمحرك الإنتاج':'محرك الإنتاج غير متاح';
$('cfQueueSummary').innerHTML=q.available?Object.keys(counts).map(function(k){return '<span class="cf-queue-pill">'+esc(({queued:'في الانتظار',claimed:'قيد التنفيذ',done:'مكتمل',failed:'فشل'})[k]||k)+' <b>'+fmt(counts[k])+'</b></span>';}).join(''):'<div class="cf-empty">بيانات طابور الإنتاج غير متاحة حالياً.</div>';
$('cfJobs').innerHTML=q.available&&q.jobs.length?q.jobs.map(function(j){return '<div class="cf-asset"><div><b>'+esc(j.kind)+' · '+esc(j.id)+'</b><small>'+esc(j.status)+' · '+esc(j.created_at||'')+(j.error?' · '+esc(j.error):'')+'</small></div>'+ '<span class="cf-tag">'+fmt(j.attempts)+' محاولات</span></div>';}).join(''):'<div class="cf-empty">لا توجد مهام ظاهرة أو أن الطابور غير متاح.</div>';
renderInventory();renderSchedule();renderAgent();
$('cfUpdated').textContent='آخر تحديث: '+new Date(d.generatedAt).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'});
$('cfConnection').innerHTML='<span class="dot"></span> متصل';
}
function renderInventory(){
var list=state.data.assets.filter(function(x){return state.filter==='all'||x.group===state.filter;});
$('cfInventory').innerHTML=list.length?list.map(function(x){return '<div class="cf-asset"><div><b>'+esc(x.title)+'</b><small>المجموعة '+esc(x.group)+' · '+statusLabel(x.state)+(x.platform?' · '+esc(x.platform):'')+(x.notes?' · '+esc(x.notes):'')+'</small></div><select data-asset="'+esc(x.id)+'" aria-label="حالة المحتوى"><option value="idea">فكرة</option><option value="script">سكريبت</option><option value="production">قيد الإنتاج</option><option value="ready">جاهز</option><option value="scheduled">مجدول</option><option value="published">منشور</option><option value="failed">متعثر</option><option value="archived">أرشيف</option></select></div>';}).join(''):'<div class="cf-empty">لا توجد عناصر في هذا المخزون بعد. أضف أول عنصر أو اربط إدخال المصنع.</div>';
list.forEach(function(x){var el=document.querySelector('[data-asset="'+x.id+'"]');if(el)el.value=x.state;});
document.querySelectorAll('[data-asset]').forEach(function(el){el.addEventListener('change',function(){api('/assets/'+encodeURIComponent(this.dataset.asset),{method:'PATCH',body:JSON.stringify({state:this.value})}).then(load).catch(showError);});});
}
function renderSchedule(){
var s=state.data.settings,groups=[['A','المجموعة الدينية'],['B','عندك مشكلة؟']],platforms=[['facebook','Facebook'],['tiktok','TikTok'],['youtube','YouTube']],html='';
groups.forEach(function(g){html+='<h4 style="font-size:12px;margin:14px 0 6px">'+g[1]+'</h4>';html+='<label style="display:block;font-size:10px;color:var(--mut);margin:8px 0">عدد القصص يومياً<input class="cf-time" type="number" min="0" max="20" data-stories="'+g[0]+'" value="'+esc((s.dailyStoriesPerGroup&&s.dailyStoriesPerGroup[g[0]])||0)+'"></label>';platforms.forEach(function(p){var times=(s.schedules[g[0]]&&s.schedules[g[0]][p[0]])||[];html+='<label style="display:block;font-size:10px;color:var(--mut);margin:8px 0">'+p[1]+'<input class="cf-time" data-schedule="'+g[0]+'|'+p[0]+'" value="'+esc(times.join(', '))+'" placeholder="12:30, 18:00, 21:00"></label>';});});
$('cfSchedule').innerHTML=html;
}
function renderAgent(){
var a=state.data.agent,badge=$('cfAgentBadge');
if(!a){badge.textContent=state.data.capabilities.agentControl?'بانتظار أول اتصال':'التوكن غير مضبوط';badge.className='cf-status';$('cfAgentDetails').textContent='لم تصل نبضة تشغيل من إنستنيكت حتى الآن.';return;}
var age=Date.now()-Date.parse(a.at||0),live=age>=0&&age<5*60*1000;badge.textContent=live?'متصل الآن':'آخر اتصال قديم';badge.className='cf-status'+(live?' live':'');$('cfAgentDetails').textContent='الحالة: '+(a.state||'غير محددة')+' · المهمة: '+(a.task||'لا توجد مهمة')+' · آخر نبضة: '+new Date(a.at).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'})+(a.note?' · '+a.note:'');
}
function load(){api('/overview').then(function(d){state.data=d;render();}).catch(function(e){$('cfConnection').textContent='تعذر الاتصال';$('cfKpis').innerHTML='<div class="cf-empty">تعذر تحميل البيانات: '+esc(e.message)+'<br>سجّل دخول المالك ثم أعد المحاولة.</div>';});}
function showError(e){alert(e.message||'تعذر تنفيذ العملية.');}
document.querySelectorAll('.cf-tabs button').forEach(function(b){b.addEventListener('click',function(){setTab(b.dataset.tab);});});
$('cfRefresh').addEventListener('click',load);
$('cfAddToggle').addEventListener('click',function(){$('cfAddForm').hidden=!$('cfAddForm').hidden;});
$('cfAddCancel').addEventListener('click',function(){$('cfAddForm').hidden=true;});
$('cfAddForm').addEventListener('submit',function(e){e.preventDefault();var f=new FormData(this),body={};f.forEach(function(v,k){body[k]=v;});api('/assets',{method:'POST',body:JSON.stringify(body)}).then(function(){$('cfAddForm').reset();$('cfAddForm').hidden=true;load();}).catch(showError);});
document.querySelectorAll('[data-filter]').forEach(function(b){b.addEventListener('click',function(){state.filter=this.dataset.filter;document.querySelectorAll('[data-filter]').forEach(function(x){x.classList.toggle('on',x===b);});renderInventory();});});
$('cfSaveSchedule').addEventListener('click',function(){
var settings=JSON.parse(JSON.stringify(state.data.settings));
document.querySelectorAll('[data-schedule]').forEach(function(el){var parts=el.dataset.schedule.split('|'),times=el.value.split(',').map(function(x){return x.trim();}).filter(Boolean);settings.schedules[parts[0]][parts[1]]=times;});
document.querySelectorAll('[data-stories]').forEach(function(el){var count=Number(el.value);settings.dailyStoriesPerGroup[el.dataset.stories]=Number.isInteger(count)?Math.max(0,Math.min(20,count)):0;});
api('/settings',{method:'PUT',body:JSON.stringify(settings)}).then(function(){ $('cfSaveState').textContent='تم حفظ خطة المواعيد';load();}).catch(showError);
});
load();
setInterval(load,60000);
})();