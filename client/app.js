'use strict';
/* ================= أدوات ================= */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* الوقت: نعتمد ساعة الخادم. ?t=... للاختبار المحلي فقط (يتجاهله الخادم الحقيقي) */
const _fx=(()=>{try{const t=new URLSearchParams(location.search).get('t');return t?Date.parse(t):null}catch(e){return null}})();
const _t0=Date.now();let SKEW=0;
const now=()=>_fx!=null?_fx+(Date.now()-_t0):Date.now()+SKEW;
const fmtDay=(k,o)=>new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{timeZone:'UTC',...o}).format(new Date(k+'T00:00:00Z'));
const fmtTime=ms=>new Intl.DateTimeFormat('ar-SA-u-nu-latn',{timeZone:'Asia/Riyadh',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(ms));
const longDay=k=>fmtDay(k,{weekday:'long',day:'numeric',month:'long'});
const hrs=h=>h==1?'ساعة':h==2?'ساعتان':h<=10?h+' ساعات':h+' ساعة';
const mns=m=>m==1?'دقيقة':m==2?'دقيقتان':m<=10?m+' دقائق':m+' دقيقة';
const fmtMin=m=>{m=Math.round(m);if(m<=0)return '0 دقيقة';const h=Math.floor(m/60),r=m%60;if(h&&r===30)return hrs(h)+' ونصف';const a=[];if(h)a.push(hrs(h));if(r)a.push(mns(r));return a.join(' و ')};
const dys=n=>n==1?'يوم':n==2?'يومان':n<=10?n+' أيام':n+' يومًا';
const LV=['الأول','الثاني','الثالث'],ST=['الأولى','الثانية','الثالثة'];
const DOW_AR=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const DOW_SH=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
const DOW_1=['ح','ن','ث','ر','خ','ج','س'];
const stageName=(l,s)=>`المستوى ${LV[l-1]}، المرحلة ${ST[s-1]}`;
const GOALS=[15,30,45,60,75,90,105,120,150,180,210,240,300,360,420,480,540,600,720];
/* ================= البيانات من الخادم ================= */
let D=null,E=null;
const all=()=>E.all(),active=()=>E.active(),stu=id=>E.stu(id),isRest=k=>E.isRest(k),rec=(s,k)=>E.rec(s,k),status=(s,k,t)=>E.status(s,k,t),calc=(s,t)=>E.calc(s,t),sumPts=(c,a,b)=>E.sumPts(c,a,b),stageAt=(s,k)=>E.stageAt(s,k);
const MYID=()=>D.students[0].id;
const stageLabel=(sid,k)=>{const q=stageAt(sid,k);return stageName(q.l,q.s)};
const restName=k=>E.isHoliday(k)?'إجازة':'يوم استدراك';
const STAT={ok:{t:'أنجز',g:'✓',c:'ok'},ex:{t:'لم ينجز بعذر',g:'ع',c:'ex'},no:{t:'لم ينجز بلا عذر',g:'✕',c:'no'},miss:{t:'لم يسجّل',g:'–',c:'miss'},open:{t:'لم يسجّل بعد',g:'…',c:'open'},rest:{t:'استدراك',g:'س',c:'rest'},future:{t:'',g:'',c:'fut'},na:{t:'',g:'',c:'na'}};
const stText=(st,k)=>st==='rest'?restName(k):STAT[st].t;
function building(l,s,size){
  const pos=(l-1)*3+(s-1);let h='';
  for(let lv=3;lv>=1;lv--){h+='<div class="fl">';for(let st=1;st<=3;st++){const i=(lv-1)*3+st-1;h+=`<i class="${i<pos?'d':i===pos?'c':''}"></i>`}h+='</div>'}
  return `<div class="bld ${size||''}" role="img" aria-label="${stageName(l,s)}">${h}</div>`;
}
class ApiErr extends Error{constructor(s,m){super(m);this.status=s}}
async function api(method,path,body){
  const h={'Content-Type':'application/json'};if(_fx!=null)h['X-Test-Now']=String(now());
  let r;
  try{r=await fetch(path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin'})}
  catch(e){throw new ApiErr(0,'تعذّر الاتصال بالإنترنت. حاول مرة أخرى.')}
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok){
    if(r.status===401&&path!=='/api/login'){D=null;E=null;renderLogin(V.boot?'':'انتهت الجلسة. سجّل الدخول من جديد.')}
    throw new ApiErr(r.status,(j&&j.error)||'حدث خطأ. حاول مرة أخرى.');
  }
  return j;
}
async function load(){const d=await api('GET','/api/state');D=d;E=makeEngine(d);SKEW=d.now-Date.now();return d}
/* ينفّذ إجراءً على الخادم ثم يحدّث اللقطة ويعيد الرسم */
async function act(method,path,body,okMsg,errId){
  try{const r=await api(method,path,body);await load();if(V.tab)renderView();if(okMsg)toast(okMsg);return r}
  catch(e){if(e.status===401)return null;if(errId&&$('#'+errId))$('#'+errId).textContent=e.message;else toast(e.message);return null}
}

/* ================= العرض ================= */
const V={boot:true,tab:'today',editing:false,lb:'week',cdel:null,open:{},h:{mode:'day',day:-1,wk:0},d:{sid:null,preset:30,from:'',to:''}};
const toast=m=>{const t=$('#toast');t.firstElementChild.textContent=m;t.classList.add('on');clearTimeout(t.h);t.h=setTimeout(()=>t.classList.remove('on'),2600)};
const openModal=h=>{$('#dbody').innerHTML=h;const d=$('#dlg');if(!d.open)d.showModal()};
const legend=()=>['ok','ex','no','miss','rest'].map(x=>`<span class="lg"><i class="dot ${x}"></i>${STAT[x].t}</span>`).join('');

function renderLogin(msg){
  let b='';
  for(let lv=3;lv>=1;lv--){b+='<div>';for(let s=1;s<=3;s++){const i=(lv-1)*3+s-1;b+=`<i style="--d:${i*80}ms"></i>`}b+='</div>'}
  $('#app').innerHTML=`<main class="login">
    <div class="bricks" aria-hidden="true">${b}</div>
    <h1>بناء</h1>
    <p class="muted">سجّل حضورك كل يوم، وابنِ مستواك مرحلةً بعد مرحلة.</p>
    <form id="lf" class="card" novalidate>
      <label for="code" style="font-weight:700">رمز الدخول</label>
      <input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" dir="ltr" placeholder="XXXX-XXXX" aria-describedby="le">
      <p class="err" id="le" role="alert">${esc(msg||'')}</p>
      <button class="btn pri" type="submit">دخول</button>
      <p class="muted sm">الرمز من 8 حروف وأرقام، يعطيك إياه المشرف.</p>
      <p class="sm" style="text-align:center"><a href="/demo">جرّب النسخة التجريبية</a> (بيانات وهمية)</p>
    </form></main>`;
}
async function doLogin(raw){
  const le=$('#le'),btn=$('#lf button');btn.disabled=true;
  try{await api('POST','/api/login',{code:raw});await load();V.boot=false;V.tab=D.role==='mentor'?'home':'today';renderApp()}
  catch(e){le.textContent=e.message;btn.disabled=false}
}
const ICON={today:'<path d="M4 7h16M4 7v12h16V7M8 3v4M16 3v4M8 12h3v3H8z"/>',lb:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',me:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',home:'<path d="M3 12l9-8 9 8M5 10v10h14V10"/>',stu:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',mgr:'<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>'};
function renderApp(){
  if(!D)return renderLogin();
  const isM=D.role==='mentor';
  const tabs=isM?[['home','نظرة سريعة'],['stu','متابعة طالب'],['mgr','الإدارة']]:[['today','اليوم'],['lb','الأوائل'],['me','سجلي']];
  if(!tabs.some(t=>t[0]===V.tab))V.tab=tabs[0][0];
  $('#app').innerHTML=`<header class="top"><div class="bar wrap"><span class="logo"><i></i>بناء</span><span class="who">${isM?'المشرف':esc(D.students[0].name)}</span><button class="lnk" data-act="out">خروج</button></div></header>
  <nav class="tabs" aria-label="الأقسام">${tabs.map(t=>`<button data-act="tab" data-tab="${t[0]}" ${t[0]===V.tab?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[t[0]]}</svg><span>${t[1]}</span></button>`).join('')}</nav>
  <main class="wrap" id="view"></main>`;
  renderView();
}
function renderView(){
  const f={today:viewToday,lb:viewLB,me:viewMe,home:viewHome,stu:viewStu,mgr:viewMgr}[V.tab];
  $('#view').innerHTML=f();
  if(V.tab==='today')syncForm();
}

/* ---------- الطالب: اليوم ---------- */
function countdownText(today){
  const end=dayEnd(today),m=Math.max(0,Math.floor((end-now())/6e4));
  return `ينتهي تسجيل هذا اليوم عند ${fmtTime(end)}، ويتبقى ${fmtMin(m)}`;
}
/* بطاقات المواد الإضافية لليوم */
function itemCards(sid,k){
  return E.itemsOn(k).map(x=>{
    const a=E.answer(sid,x.id);
    return `<div class="card item stack"><div><span class="tag">مادة إضافية من المشرف</span><h3>${esc(x.title)}</h3></div>
      <fieldset class="seg"><legend>هل تم متابعة المادة المرسلة من قبل المشرف؟</legend>
        <button type="button" class="segb ${a===1?'on':''}" data-act="ans" data-id="${x.id}" data-yes="1" aria-pressed="${a===1}">نعم، تابعتها</button>
        <button type="button" class="segb ${a===0?'on':''}" data-act="ans" data-id="${x.id}" data-yes="0" aria-pressed="${a===0}">لا، لم أتابعها</button></fieldset>
      <p class="muted sm">${a===1?'أحسنت، حصلت على '+EXTRA_PTS+' نقاط إضافية.':'متابعتها تمنحك '+EXTRA_PTS+' نقاط إضافية، ولا علاقة لها بالسلسلة.'} الإجابة متاحة حتى نهاية اليوم.</p></div>`;
  }).join('');
}
function viewToday(){
  const sid=MYID(),s=stu(sid),t=now(),today=dayKey(t),c=civil(t);
  const inGrace=today!==c,rest=isRest(today),r=rec(sid,today),pos=stageAt(sid,today),cc=calc(sid,today);
  const wk=sumPts(cc,weekStart(today),today),mo=sumPts(cc,today.slice(0,7)+'-01',today);
  let body;
  if(rest){
    body=`<div class="card rest-card"><h3>اليوم ${restName(today)}</h3><p class="muted">لا يوجد تسجيل اليوم، ولا يؤثر على سلسلتك. استغلّه في استدراك ما فاتك.</p></div>`;
  }else{
    const goalCard=`<div class="card goal"><div><span class="muted sm">إنجازي اليومي</span><strong>${fmtMin(s.goal)}</strong></div><p class="muted sm">يحدّده المشرف. لتغييره تواصل معه.</p></div>`;
    let form;
    if(r&&!V.editing){
      const st=status(sid,today,today),o=STAT[st];
      form=`<div class="card sumcard"><div class="row" style="justify-content:space-between"><h3>سجّلت حضورك اليوم</h3><span class="chip ${o.c}">${o.t}</span></div>
        <dl>${r.minutes?`<dt>الوقت</dt><dd>${fmtMin(r.minutes)} من ${fmtMin(r.goal)}</dd>`:''}<dt>وقت التسجيل</dt><dd>${fmtTime(r.at)}</dd>
        ${r.excuseType?`<dt>السبب</dt><dd>${r.excuseType==='excuse'?esc(r.excuse):'بدون عذر'}</dd>`:''}</dl>
        <div><button class="btn sec" data-act="edit">تعديل التسجيل</button></div></div>`;
    }else{
      const p=r?{mode:r.minutes>=r.goal?'done':'not',h:Math.floor(r.minutes/60),m:r.minutes%60,ex:r.excuseType,txt:r.excuse}
               :{mode:null,h:Math.floor(s.goal/60),m:s.goal%60,ex:null,txt:''};
      form=formHTML(p,!!r);
    }
    body=goalCard+form;
  }
  let nextTxt='';
  if(!rest){
    const st=status(sid,today,today);
    if(st==='open'){
      const e=earlyPts(today,t),sb=Math.min(cc.cur,STREAK_MAX),x=e+sb;
      nextTxt=`سجّل الآن تحصل على <b>${KIND_PTS.ok+x}</b> نقطة إن أنجزت، و${KIND_PTS.no+x} إن لم تنجز.${e?` منها ${e} للتبكير، وتقل كلما تأخرت.`:''}`;
    }else{
      const pp=cc.parts[today];
      if(pp)nextTxt=`نقاط اليوم <b>${cc.pts[today]}</b>: ${pp.base} للتسجيل، و${pp.early} للتبكير، و${pp.streak} للسلسلة${pp.extra?`، و${pp.extra} للمادة الإضافية`:''}.`;
    }
  }
  return `<div class="stack"><div><h2>السلام عليكم يا ${esc(s.name)}</h2>
    <p class="muted">${inGrace?'تسجّل الآن ليوم ':''}${longDay(today)}</p>
    ${rest?'':`<p class="muted sm" id="cd">${countdownText(today)}</p>`}</div>
    ${inGrace&&!rest?`<div class="banner">هذه المهلة لمن نسي أن يسجّل أمس، وتنتهي عند ${fmtTime(cutoff(c))}.</div>`:''}
    ${notesForStudent(sid)}
    ${itemCards(sid,today)}
    ${body}
    <div class="card stack"><div class="pts"><div><b>${cc.cur}</b><span>أيام السلسلة</span></div><div><b>${wk}</b><span>نقاط الأسبوع</span></div><div><b>${mo}</b><span>نقاط الشهر</span></div></div>
      ${nextTxt?`<p class="muted sm">${nextTxt}</p>`:''}</div>
    <div class="card bldcard">${building(pos.l,pos.s,'l')}<div><b>${stageName(pos.l,pos.s)}</b><p class="muted sm">يحدّثه المشرف عندما تنهي مرحلتك.</p></div></div></div>`;
}
/* ملاحظات المشرف كما يراها الطالب: آخر ملاحظة، والباقي في نافذة */
function notesForStudent(sid){
  const N=(D.notes&&D.notes[sid])||[];if(!N.length)return '';
  const n=N[0];
  return `<div class="card note stack"><div class="row" style="justify-content:space-between"><span class="tag">ملاحظة من المشرف</span><small class="muted">${fmtStamp(n.at)}</small></div>
    <p>${esc(n.text)}</p>${N.length>1?`<div><button class="lnk" data-act="allnotes">كل الملاحظات (${N.length})</button></div>`:''}</div>`;
}
const notesModal=sid=>`<h3>ملاحظات المشرف</h3><ul class="notes" style="margin-top:12px">${((D.notes&&D.notes[sid])||[]).map(n=>`<li><p>${esc(n.text)}</p><small class="muted">${fmtStamp(n.at)}</small></li>`).join('')}</ul>`;
function formHTML(p,editing){
  return `<form id="cf" class="card" novalidate>
    <h3>${editing?'تعديل التسجيل':'تسجيل الحضور'}</h3>
    ${editing?'<p class="muted sm">تنبيه: نقاط التبكير تُحسب على وقت آخر تعديل.</p>':''}
    <fieldset class="seg"><legend>هل أنجزت إنجازك اليومي؟</legend>
      <label><input type="radio" name="mode" value="done" ${p.mode==='done'?'checked':''}><span>أنجزت</span></label>
      <label><input type="radio" name="mode" value="not" ${p.mode==='not'?'checked':''}><span>لم أنجز</span></label></fieldset>
    <fieldset class="time" id="tf" hidden><legend>الوقت الذي أنجزته اليوم</legend>
      <label for="fh">ساعات<input id="fh" name="h" type="number" min="0" max="16" inputmode="numeric" value="${p.h}"></label>
      <label for="fm">دقائق<input id="fm" name="m" type="number" min="0" max="59" inputmode="numeric" value="${p.m}"></label></fieldset>
    <div id="verdict" class="verdict" role="status" hidden></div>
    <fieldset id="why" class="why" hidden><legend>سبب عدم الإنجاز</legend>
      <div class="opts"><label class="opt"><input type="radio" name="ex" value="none" ${p.ex==='none'?'checked':''}><span>بدون عذر</span></label>
      <label class="opt"><input type="radio" name="ex" value="excuse" ${p.ex==='excuse'?'checked':''}><span>لدي عذر</span></label></div>
      <textarea id="ftxt" name="txt" rows="2" maxlength="200" placeholder="اكتب عذرك" aria-label="العذر" hidden>${esc(p.txt)}</textarea>
      <p class="muted sm">السبب يصل إلى المشرف. تسجيلك يحفظ سلسلتك، ونقاطه أقل من الإنجاز.</p></fieldset>
    <p class="err" id="fe" role="alert"></p>
    <div class="row"><button class="btn pri" type="submit">${editing?'حفظ التعديل':'تسجيل'}</button>${editing?'<button class="btn sec" type="button" data-act="cancel">إلغاء</button>':''}</div></form>`;
}
function formMinutes(f){return f.mode.value==='not'?0:(parseInt(f.h.value)||0)*60+(parseInt(f.m.value)||0)}
function syncForm(){
  const f=$('#cf');if(!f)return;
  const g=stu(MYID()).goal,mode=f.mode.value,min=formMinutes(f),ok=mode==='done'&&min>=g;
  $('#tf').hidden=mode!=='done';
  const vd=$('#verdict');
  if(!mode){vd.hidden=true;$('#why').hidden=true;return}
  let v;
  if(ok)v=`<b>سيُحسب إنجازًا.</b> وقتك ${fmtMin(min)} وإنجازك اليومي ${fmtMin(g)}.`;
  else if(mode==='done')v=`<b>لن يُحسب إنجازًا.</b> وقتك ${fmtMin(min)} أقل من إنجازك اليومي ${fmtMin(g)}. اذكر السبب.`;
  else v=`اذكر السبب. سيُحسب حضورك وتستمر سلسلتك.`;
  vd.hidden=false;vd.innerHTML=v;vd.className='verdict '+(ok?'ok':mode==='done'?'no':'info');
  $('#why').hidden=ok;
  f.txt.hidden=f.ex.value!=='excuse';
}
async function submitForm(f){
  const s=stu(MYID()),k=dayKey(now()),mode=f.mode.value,min=formMinutes(f),ok=mode==='done'&&min>=s.goal;
  const err=m=>{$('#fe').textContent=m;return false};
  if(isRest(k))return err('اليوم '+restName(k)+' ولا يوجد تسجيل.');
  if(!mode)return err('اختر: أنجزت، أو لم أنجز.');
  if(min>16*60)return err('الوقت أكبر من 16 ساعة. راجع الساعات والدقائق.');
  let exT=null,exX='';
  if(!ok){
    exT=f.ex.value;
    if(!exT)return err('اختر: بدون عذر، أو لدي عذر.');
    if(exT==='excuse'){exX=f.txt.value.trim();if(!exX)return err('اكتب عذرك في الخانة.')}
  }
  const b=f.querySelector('button[type=submit]');b.disabled=true;
  const was=V.editing;V.editing=false;
  const r=await act('POST','/api/checkin',{minutes:min,excuseType:exT,excuse:exX},'تم التسجيل','fe');
  if(!r){V.editing=was;b.disabled=false}
}

/* ---------- الطالب: الأوائل ---------- */
function viewLB(){
  const today=dayKey(now()),p=V.lb,L=D.lb[p],top=L.top,me=L.me;
  const lo=periodLo(p,today);
  const title=p==='week'?'أوائل الأسبوع':'أوائل شهر '+fmtDay(lo,{month:'long'});
  const list=top.length?`<ol class="lb">${top.map(r=>`<li class="${r.me?'me':''}"><span class="rk">${r.rank}</span><div class="nm">${esc(r.name)}<small>سلسلة ${dys(r.cur)}</small></div><span class="pt">${r.p}<small>نقطة</small></span></li>`).join('')}</ol>`:'<p class="muted">لا توجد نقاط في هذه الفترة بعد. كن أول من يسجّل.</p>';
  let mine='';
  if(me&&!top.some(r=>r.me)){
    mine=me.p>0?`<div class="card"><b>ترتيبك: ${me.rank} من ${me.total}</b><p class="muted sm">نقاطك ${me.p}، وسلسلتك ${dys(me.cur)}. سجّل مبكرًا كل يوم لتصعد.</p></div>`
               :`<div class="card"><b>لم تحصل على نقاط في هذه الفترة بعد</b><p class="muted sm">سجّل حضورك اليوم لتبدأ.</p></div>`;
  }
  return `<div class="stack"><div><h2>${title}</h2><p class="muted sm">الترتيب بالنقاط، ويعتمد على الالتزام بالتسجيل اليومي والتبكير فيه.</p></div>
    <div class="ctl" role="group"><button class="btn sec sm" data-act="lb" data-p="week" aria-pressed="${p==='week'}">الأسبوع</button><button class="btn sec sm" data-act="lb" data-p="month" aria-pressed="${p==='month'}">الشهر</button></div>
    ${list}${mine}${howPoints()}</div>`;
}
const howPoints=()=>`<details class="card how"><summary>كيف تُحسب النقاط؟</summary>
  <p>العبرة بالتحضير: سجّل كل يوم، أنجزت أو لم تنجز.</p>
  <ul><li><span>أنجزت إنجازك اليومي</span><b>${KIND_PTS.ok}</b></li><li><span>لم تنجز (بعذر أو بدونه)</span><b>${KIND_PTS.no}</b></li>
  <li><span>التبكير: قبل 12 ظهرًا</span><b>+${EARLY[0].p}</b></li><li><span>قبل 6 مساءً</span><b>+${EARLY[1].p}</b></li><li><span>قبل منتصف الليل</span><b>+${EARLY[2].p}</b></li>
  <li><span>السلسلة: كل يوم متتالٍ يزيد نقطة</span><b>حتى +${STREAK_MAX}</b></li><li><span>متابعة مادة إضافية من المشرف</span><b>+${EXTRA_PTS}</b></li></ul>
  <p>يُحسب التبكير بوقت آخر تسجيل، فإن عدّلت تسجيلك تُحسب النقاط على وقت التعديل.</p>
  <p>من لم يسجّل يومًا لا يحصل على نقاط وتنقطع سلسلته. يوم الاستدراك والإجازات لا تقطع السلسلة ولا تزيدها.</p></details>`;

/* ---------- الطالب: سجلي ---------- */
function viewMe(){
  const sid=MYID(),today=dayKey(now()),cc=calc(sid,today);
  const ws=weekStart(today),start=addDays(ws,-28);
  let cells='';
  for(let i=0;i<35;i++){
    const k=addDays(start,i),st=status(sid,k,today);
    if(k>today||st==='na'){cells+='<span class="e"></span>';continue}
    const o=STAT[st];
    cells+=`<button class="${o.c} ${k===today?'tdy':''}" data-act="mycell" data-day="${k}" aria-label="${longDay(k)}: ${stText(st,k)}"><b>${fmtDay(k,{day:'numeric'})}</b><small>${cc.pts[k]?cc.pts[k]:o.g}</small></button>`;
  }
  const bd=[7,14,30].map(n=>`<span class="badge ${cc.best>=n?'on':''}">${n} يومًا متتاليًا</span>`).join('');
  return `<div class="stack"><div><h2>سجلي</h2><p class="muted sm">آخر 5 أسابيع. الرقم في كل يوم هو نقاطه، واضغط على اليوم للتفاصيل.</p></div>
    <div class="card stack"><div class="pts"><div><b>${cc.cur}</b><span>السلسلة الحالية</span></div><div><b>${cc.best}</b><span>أطول سلسلة</span></div><div><b>${cc.total}</b><span>مجموع النقاط</span></div></div>
      <div class="badges" aria-label="الشارات">${bd}</div></div>
    <div class="card"><div class="cal">${DOW_SH.map(d=>`<span class="h">${d}</span>`).join('')}${cells}</div><div class="legend">${legend()}</div></div>
    ${howPoints()}</div>`;
}

/* ---------- المشرف: نظرة سريعة ---------- */
const ORDER=['miss','no','ex','ok'];
const GROUP_T={miss:'لم يسجّلوا',no:'لم ينجزوا بلا عذر',ex:'لم ينجزوا بعذر',ok:'أنجزوا',open:'لم يسجّلوا بعد'};
function sum4(c,unit){
  return `<div class="card sum4">${ORDER.slice().reverse().map(x=>`<div class="s ${x}"><b>${c[x]||0}</b><span>${GROUP_T[x]}${unit||''}</span></div>`).join('')}</div>`;
}
function navBar(label,prevOk,nextOk){
  return `<div class="nav"><button class="btn sec sm" data-act="hnav" data-d="-1" ${prevOk?'':'disabled'} aria-label="السابق">→ السابق</button><b>${label}</b><button class="btn sec sm" data-act="hnav" data-d="1" ${nextOk?'':'disabled'} aria-label="التالي">التالي ←</button></div>`;
}
function itemLine(k,L){
  return E.itemsOn(k).map(x=>{const n=L.filter(s=>E.answer(s.id,x.id)===1).length;return `<div class="card itemline"><span class="tag">مادة إضافية</span><b>${esc(x.title)}</b><span class="muted">تابعها ${n} من ${L.length}</span></div>`}).join('');
}
function viewHome(){
  const today=dayKey(now()),L=active(),H=V.h;
  const mode=`<div class="ctl" role="group"><button class="btn sec" data-act="hmode" data-m="day" aria-pressed="${H.mode==='day'}">يوم</button><button class="btn sec" data-act="hmode" data-m="week" aria-pressed="${H.mode==='week'}">أسبوع</button></div>`;
  if(!L.length)return `<div class="stack"><h2>نظرة سريعة</h2><p class="muted">لا يوجد طلاب. أضف طلابًا من قسم الإدارة.</p></div>`;
  let out='';
  if(H.mode==='day'){
    const k=addDays(today,H.day),lbl=H.day===0?'اليوم':H.day===-1?'أمس':'';
    out+=navBar(`${lbl?lbl+'، ':''}${longDay(k)}`,true,H.day<0);
    if(isRest(k)){out+=`<div class="card rest-card"><h3>${restName(k)}</h3><p class="muted">لا تسجيل في هذا اليوم.</p></div>`+itemLine(k,L);return wrapHome(mode,out)}
    const groups={};L.forEach(s=>{const st=status(s.id,k,today);if(st==='na')return;(groups[st]||(groups[st]=[])).push(s)});
    const c={};for(const x in groups)c[x]=groups[x].length;
    out+=sum4(c)+itemLine(k,L);
    const items=E.itemsOn(k);
    out+=[...ORDER,'open'].filter(x=>groups[x]).map(x=>`<section class="grp ${x}"><h3><i class="dot ${x}"></i>${GROUP_T[x]} <span class="muted">(${groups[x].length})</span></h3>
      <ul class="plist">${groups[x].sort((a,b)=>a.name.localeCompare(b.name,'ar')).map(s=>{
        const r=rec(s.id,k);let det='';
        if(r&&x==='ok')det=fmtMin(r.minutes);
        else if(r&&x==='ex')det=esc(r.excuse);
        else if(r&&x==='no')det=r.minutes?fmtMin(r.minutes)+' من '+fmtMin(r.goal):'';
        if(r)det+=(det?' · ':'')+'سجّل '+fmtTime(r.at);
        const it=items.map(i=>{const a=E.answer(s.id,i.id);return `<span class="mini ${a===1?'y':'n'}">${a===1?'تابع المادة':'لم يتابع المادة'}</span>`}).join('');
        return `<li><button data-act="open" data-sid="${s.id}"><span class="nm">${esc(s.name)}</span><span class="det">${det}</span>${it}</button></li>`}).join('')}</ul></section>`).join('');
  }else{
    const lo=addDays(weekStart(today),7*H.wk),days=[...Array(7)].map((_,i)=>addDays(lo,i));
    out+=navBar(H.wk===0?'هذا الأسبوع':`من ${fmtDay(lo,{day:'numeric',month:'long'})} إلى ${fmtDay(days[6],{day:'numeric',month:'long'})}`,true,H.wk<0);
    const tot={};
    const rows=L.map(s=>{
      const c={ok:0,ex:0,no:0,miss:0},sts=days.map(k=>{const st=status(s.id,k,today);if(c[st]!=null)c[st]++;return st});
      for(const x in c)tot[x]=(tot[x]||0)+c[x];
      return{s,c,sts};
    }).sort((a,b)=>b.c.miss-a.c.miss||b.c.no-a.c.no||b.c.ex-a.c.ex||a.s.name.localeCompare(b.s.name,'ar'));
    out+=sum4(tot,' (أيام)');
    out+=`<div class="card wk"><div class="wrow hd"><span class="nm"></span><span class="dots">${days.map(k=>`<i title="${DOW_AR[dow(k)]}">${DOW_1[dow(k)]}</i>`).join('')}</span></div>
      ${rows.map(r=>`<button class="wrow" data-act="open" data-sid="${r.s.id}"><span class="nm">${esc(r.s.name)}<small>${ORDER.slice().reverse().filter(x=>r.c[x]).map(x=>`<em class="${x}">${STAT[x].t} ${r.c[x]}</em>`).join(' · ')||'—'}</small></span>
        <span class="dots">${r.sts.map((st,i)=>`<i class="dot ${STAT[st].c}" title="${DOW_AR[dow(days[i])]}: ${stText(st,days[i])}"></i>`).join('')}</span></button>`).join('')}</div>`;
  }
  return wrapHome(mode,out);
}
const wrapHome=(mode,out)=>`<div class="stack"><div class="row" style="justify-content:space-between"><h2>نظرة سريعة</h2>${mode}</div>${out}<div class="legend">${legend()}</div></div>`;

/* ---------- المشرف: متابعة طالب ---------- */
function rangeOf(){
  const today=dayKey(now());let from,to=today;
  const p=V.d.preset;
  if(p==='month')from=today.slice(0,7)+'-01';
  else if(p==='custom'){from=V.d.from||addDays(today,-29);to=V.d.to||today}
  else from=addDays(today,-(p-1));
  if(to>today)to=today;
  if(from>to)from=to;
  return{from,to};
}
function daysOf(sid,from,to){
  const today=dayKey(now()),s=stu(sid),lo=from<s.since?s.since:from,out=[];
  const c=calc(sid,today);
  for(let k=lo;k<=to;k=addDays(k,1)){const st=status(sid,k,today);if(st==='na'||st==='future')continue;out.push({k,st,r:rec(sid,k),p:c.pts[k]})}
  return out;
}
function statsOf(days){
  let ok=0,ex=0,no=0,miss=0,tot=0,best=0,cur=0,pts=0;
  days.forEach(d=>{
    if(d.st==='ok'){ok++;cur++}else if(d.st==='ex'){ex++;cur++}else if(d.st==='no'){no++;cur++}else if(d.st==='miss'){miss++;cur=0}
    best=Math.max(best,cur);
    if(d.r)tot+=d.r.minutes;
    pts+=d.p||0;
  });
  return{ok,ex,no,miss,tot,best,pts};
}
function chartSVG(days){
  const n=days.length;if(!n)return '';
  const step=Math.min(28,(Math.max(320,n*10+60)-60)/n),bw=Math.max(3,step-Math.min(4,step*.3));
  const W=Math.round(n*step+64),H=Math.round(Math.max(190,W*.5)),fs=Math.max(10,W/34);
  const padT=12,padB=fs*3.4,padR=Math.max(46,fs*3.4),plotH=H-padT-padB;
  const maxM=Math.max(60,...days.map(d=>Math.max(d.r?d.r.minutes:0,d.r?d.r.goal:0)));
  const stepH=maxM>480?120:maxM>240?60:30,top=Math.ceil(maxM/stepH)*stepH;
  const y=m=>padT+plotH-(m/top)*plotH;
  let g='',b='',x='';
  for(let m=0;m<=top;m+=stepH*(top/stepH>6?2:1)){
    g+=`<line x1="0" x2="${W-padR}" y1="${y(m)}" y2="${y(m)}" stroke="var(--line)" stroke-width="1"/><text x="${W-padR+6}" y="${y(m)+fs*.35}" font-size="${fs}" fill="var(--mute)">${m%60===0?m/60+' س':m+' د'}</text>`;
  }
  const lab=n<=31?2:n<=62?5:7;
  days.forEach((d,i)=>{
    const xr=W-padR-(i+1)*step+(step-bw)/2;
    const col={ok:'var(--ok)',ex:'var(--ex)',no:'var(--no)'}[d.st];
    if(d.r&&col){const h=Math.max(2,(d.r.minutes/top)*plotH);b+=`<rect x="${xr}" y="${padT+plotH-h}" width="${bw}" height="${h}" rx="1.5" fill="${col}"><title>${fmtDay(d.k,{day:'numeric',month:'long'})}: ${fmtMin(d.r.minutes)}</title></rect>`;
      b+=`<line x1="${xr-1}" x2="${xr+bw+1}" y1="${y(d.r.goal)}" y2="${y(d.r.goal)}" stroke="var(--ink)" stroke-width="1.5"/>`}
    else if(d.st==='miss')b+=`<rect x="${xr}" y="${padT+plotH-3}" width="${bw}" height="3" fill="var(--miss)"/>`;
    else if(d.st==='rest')b+=`<rect x="${xr}" y="${padT+plotH-2}" width="${bw}" height="2" fill="var(--line)"/>`;
    if(i%lab===0||d.k.endsWith('-01'))x+=`<text x="${xr+bw/2}" y="${padT+plotH+fs*1.3}" font-size="${fs}" text-anchor="middle" fill="var(--mute)">${fmtDay(d.k,{day:'numeric'})}</text>`;
    if(d.k.endsWith('-01')||i===0)x+=`<text x="${Math.min(xr+bw/2,W-padR-fs*1.8)}" y="${padT+plotH+fs*2.6}" font-size="${fs*.9}" text-anchor="middle" fill="var(--mute)">${fmtDay(d.k,{month:'long'})}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="direction:ltr" role="img" aria-label="الوقت المنجز كل يوم، والخط الداكن يمثل الإنجاز اليومي">${g}${b}${x}</svg>`;
}
const fmtStamp=ms=>new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{timeZone:'Asia/Riyadh',day:'numeric',month:'long',year:'numeric'}).format(new Date(ms));
function notesCard(sid){
  const N=(D.notes&&D.notes[sid])||[];
  return `<div class="card stack"><h3>ملاحظات المشرف</h3><p class="muted sm">تظهر للطالب في صفحته «اليوم».</p>
    <form id="nf" class="stack" data-sid="${sid}" novalidate><textarea id="nt" rows="3" maxlength="600" placeholder="اكتب ملاحظة عن ${esc(stu(sid).name)}" aria-label="الملاحظة"></textarea>
    <p class="err" id="ne" role="alert"></p><div><button class="btn pri" type="submit">حفظ الملاحظة</button></div></form>
    ${N.length?`<ul class="notes">${N.map(n=>`<li><p>${esc(n.text)}</p><div class="row"><small class="muted">${fmtStamp(n.at)}</small><button class="lnk dngl" data-act="delnote" data-id="${n.id}">${V.cdel==='n'+n.id?'تأكيد الحذف':'حذف'}</button></div></li>`).join('')}</ul>`:'<p class="muted sm">لا توجد ملاحظات بعد.</p>'}</div>`;
}
function viewStu(){
  const L=active();if(!L.length)return '<p class="muted">لا يوجد طلاب. أضف طلابًا من قسم الإدارة.</p>';
  if(!V.d.sid||!L.some(s=>s.id===V.d.sid))V.d.sid=L[0].id;
  const sid=V.d.sid,s=stu(sid),today=dayKey(now()),{from,to}=rangeOf(),days=daysOf(sid,from,to),st=statsOf(days),p=stageAt(sid,today),cc=calc(sid,today);
  const pre=(v,l)=>`<button class="btn sec sm" data-act="preset" data-v="${v}" aria-pressed="${String(V.d.preset)===String(v)}">${l}</button>`;
  const tile=(b,l,c)=>`<div class="tile ${c||''}"><b>${b}</b><span>${l}</span></div>`;
  const rows=[...days].reverse().map(d=>{const o=STAT[d.st];return `<tr><td>${longDay(d.k)}</td><td><span class="chip ${o.c}">${stText(d.st,d.k)}</span></td><td>${d.r?fmtMin(d.r.minutes)+' من '+fmtMin(d.r.goal):'—'}</td><td>${d.r?fmtTime(d.r.at):'—'}</td><td>${d.r?(d.r.excuseType==='excuse'?esc(d.r.excuse):d.r.excuseType==='none'?'بدون عذر':''):''}</td><td>${d.p||0}</td></tr>`}).join('');
  const changes=[];let prev=null;
  days.forEach(d=>{const q=stageAt(sid,d.k);if(prev&&(prev.l!==q.l||prev.s!==q.s))changes.push(`<li><span>${stageName(q.l,q.s)}</span><small>${fmtDay(d.k,{day:'numeric',month:'long'})}</small></li>`);prev=q});
  return `<div class="stack"><div><h2>متابعة طالب</h2></div>
    <div class="card stack">
      <label class="fld" for="ssel">الطالب<select id="ssel">${L.map(x=>`<option value="${x.id}" ${x.id===sid?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
      <div class="ctl">${pre(7,'7 أيام')}${pre(30,'30 يومًا')}${pre(60,'60 يومًا')}${pre('month','هذا الشهر')}</div>
      <form id="rf" class="rng" novalidate><label class="fld" for="rfrom">من تاريخ<input id="rfrom" type="date" value="${from}" max="${today}"></label>
        <label class="fld" for="rto">إلى تاريخ<input id="rto" type="date" value="${to}" max="${today}"></label>
        <button class="btn sec" type="submit">عرض الفترة</button></form>
      <p class="err" id="re" role="alert"></p></div>
    <div class="card bldcard">${building(p.l,p.s,'l')}<div style="flex:1"><h3>${esc(s.name)}</h3><p class="muted sm">${stageName(p.l,p.s)}<br>إنجازه اليومي ${fmtMin(s.goal)} · سلسلته الآن ${dys(cc.cur)}</p></div><button class="btn sec sm" data-act="editstu" data-sid="${sid}">تعديل</button></div>
    ${days.length?`<div class="card tiles">${tile(st.ok,'أنجز','ok')}${tile(st.ex,'لم ينجز بعذر','ex')}${tile(st.no,'لم ينجز بلا عذر','no')}${tile(st.miss,'لم يسجّل','miss')}${tile(st.pts,'النقاط')}${tile(st.best,'أطول سلسلة (أيام)')}${tile(fmtMin(st.tot),'إجمالي الوقت')}</div>
    ${notesCard(sid)}
    <div class="card"><h3>الوقت كل يوم</h3><p class="muted sm">الأعمدة هي الوقت المسجّل، والخط الداكن هو الإنجاز اليومي، والأقدم إلى اليمين.</p><div class="chartbox">${chartSVG(days)}</div><div class="legend">${legend()}</div></div>
    ${changes.length?`<div class="card"><h3>الانتقال بين المراحل</h3><ul class="chg">${changes.join('')}</ul></div>`:''}
    <div class="row"><button class="btn sec" data-act="csv">تصدير الفترة (CSV)</button></div>
    <div class="tw"><table class="dt"><thead><tr><th>التاريخ</th><th>الحالة</th><th>الوقت</th><th>وقت التسجيل</th><th>السبب</th><th>النقاط</th></tr></thead><tbody>${rows}</tbody></table></div>`
    :`<p class="muted">لا توجد أيام في هذه الفترة قبل انضمام الطالب.</p>${notesCard(sid)}`}</div>`;
}
function csvCell(v){return '"'+String(v??'').replace(/"/g,'""')+'"'}
function buildCSV(sid,from,to){
  const days=daysOf(sid,from,to);
  const head=['التاريخ','اليوم','الحالة','الوقت بالدقائق','الإنجاز اليومي بالدقائق','وقت التسجيل','المستوى','المرحلة','السبب','النقاط'];
  const lines=days.map(d=>[d.k,DOW_AR[dow(d.k)],stText(d.st,d.k),d.r?d.r.minutes:'',d.r?d.r.goal:'',d.r?fmtTime(d.r.at):'',d.st==='rest'?'':LV[stageAt(sid,d.k).l-1],d.st==='rest'?'':ST[stageAt(sid,d.k).s-1],d.r?(d.r.excuseType==='excuse'?d.r.excuse:d.r.excuseType==='none'?'بدون عذر':''):'',d.p||0].map(csvCell).join(','));
  return [head.map(csvCell).join(','),...lines].join('\r\n');
}
function downloadCSV(name,text){
  const b=new Blob(['﻿'+text],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
}

/* ---------- المشرف: الإدارة ---------- */
function goalSelect(id,v){
  const opts=GOALS.includes(v)?GOALS:[...GOALS,v].sort((a,b)=>a-b);
  return `<select id="${id}" name="goal">${opts.map(m=>`<option value="${m}" ${m===v?'selected':''}>${fmtMin(m)}</option>`).join('')}</select>`;
}
function studentCard(s,today){
  const q=stageAt(s.id,today),id=s.id;
  return `<details class="scard" data-sid="${id}" ${V.open[id]?'open':''}><summary><span class="nm">${esc(s.name)}</span><span class="meta">${fmtMin(s.goal)} يوميًا · ${stageName(q.l,q.s)}</span></summary>
    <form class="planf stack" data-sid="${id}" novalidate>
      <div class="pgrid">
        <label class="fld" for="pn-${id}">الاسم<input id="pn-${id}" name="name" type="text" maxlength="30" value="${esc(s.name)}"></label>
        <label class="fld" for="pg-${id}">الإنجاز اليومي${goalSelect('pg-'+id,s.goal)}</label>
        <label class="fld" for="pl-${id}">المستوى<select id="pl-${id}" name="level">${LV.map((v,i)=>`<option value="${i+1}" ${i+1===q.l?'selected':''}>${v}</option>`).join('')}</select></label>
        <label class="fld" for="ps-${id}">المرحلة<select id="ps-${id}" name="stage">${ST.map((v,i)=>`<option value="${i+1}" ${i+1===q.s?'selected':''}>${v}</option>`).join('')}</select></label>
      </div>
      <p class="err" id="pe-${id}" role="alert"></p>
      <div class="row"><button class="btn pri" type="submit">حفظ</button><span class="sp"></span><button type="button" class="btn sec sm" data-act="newcode" data-sid="${id}">رمز دخول جديد</button><button type="button" class="btn sec sm" data-act="arch" data-sid="${id}">${V.cdel==='a'+id?'تأكيد الأرشفة':'أرشفة'}</button></div>
      <p class="muted sm">تغيير الإنجاز أو المرحلة يسري من اليوم، ولا يغيّر الأيام السابقة.</p>
    </form></details>`;
}
function viewMgr(){
  const byName=(a,b)=>a.name.localeCompare(b.name,'ar');
  const today=dayKey(now()),A=all().filter(s=>!s.archived).sort(byName),R=all().filter(s=>s.archived).sort(byName);
  const arows=R.map(s=>`<li><span>${esc(s.name)}</span><div class="row"><button class="btn sec sm" data-act="restore" data-sid="${s.id}">استعادة</button><button class="btn sm dng" data-act="delperm" data-sid="${s.id}">${V.cdel===s.id?'تأكيد الحذف النهائي':'حذف نهائي'}</button></div></li>`).join('');
  const xr=[...D.cfg.extra].sort().filter(k=>k>=addDays(today,-30)).map(k=>`<li><span>${fmtDay(k,{weekday:'long',day:'numeric',month:'long'})}</span><button data-act="delrest" data-day="${k}" aria-label="إزالة الإجازة">✕</button></li>`).join('');
  const IT=[...(D.items||[])].filter(x=>x.day>=addDays(today,-14)).sort((a,b)=>a.day<b.day?1:-1);
  const items=IT.map(x=>{const n=A.filter(s=>E.answer(s.id,x.id)===1).length;return `<li><div><b>${esc(x.title)}</b><small class="muted">${longDay(x.day)}${x.day<=today?` · تابعها ${n} من ${A.length}`:' · قادمة'}</small></div><button class="lnk dngl" data-act="delitem" data-id="${x.id}">${V.cdel==='i'+x.id?'تأكيد الحذف':'حذف'}</button></li>`}).join('');
  const nextWed=addDays(today,((3-dow(today))+7)%7);
  return `<div class="stack"><div><h2>الإدارة</h2></div>
    <section class="card stack"><div><h3>الطلاب (${A.length})</h3><p class="muted sm">اضغط على اسم الطالب لتعديل إنجازه اليومي ومستواه ومرحلته معًا.</p></div>
      ${A.length?`<div class="slist">${A.map(s=>studentCard(s,today)).join('')}</div>`:'<p class="muted">لا يوجد طلاب بعد. أضف أول طالب من الأسفل.</p>'}</section>
    <section class="card stack"><div><h3>مادة إضافية</h3><p class="muted sm">مادة إلزامية تحدد يومها، فيظهر للطلاب في ذلك اليوم سؤال: «هل تم متابعة المادة المرسلة من قبل المشرف؟». من يجيب بنعم يحصل على ${EXTRA_PTS} نقاط، ولا علاقة لها بالسلسلة.</p></div>
      <form id="itf" class="pgrid" novalidate><label class="fld" for="itn">اسم المادة<input id="itn" type="text" maxlength="80" placeholder="مثال: درس الأربعاء"></label>
        <label class="fld" for="itd">يومها<input id="itd" type="date" min="${today}" value="${nextWed}"></label>
        <button class="btn pri" type="submit">إضافة المادة</button></form><p class="err" id="ite" role="alert"></p>
      ${items?`<ul class="ilist">${items}</ul>`:''}</section>
    <section class="card stack"><div><h3>يوم الاستدراك والإجازات</h3><p class="muted sm">في هذه الأيام لا يوجد تسجيل، ولا تنقطع السلسلة ولا تزيد.</p></div>
      <label class="fld" for="rd">يوم الاستدراك الأسبوعي<select id="rd">${DOW_AR.map((d,i)=>`<option value="${i}" ${i===E.restDow(today)?'selected':''}>${d}</option>`).join('')}</select></label>
      <div class="stack" style="gap:8px"><b>أيام إجازة</b><p class="muted sm">مثل العيد أو أيام الاختبارات.</p>
        ${xr?`<ul class="xl">${xr}</ul>`:''}
        <form id="xf" class="addrow" novalidate><input id="xd" type="date" aria-label="تاريخ الإجازة"><button class="btn sec" type="submit">إضافة يوم إجازة</button></form></div></section>
    <section class="card stack"><div><h3>إضافة طالب</h3><p class="muted sm">اكتب الاسم فقط، ثم عدّل إنجازه ومستواه من قائمة الطلاب. يظهر رمز الدخول مرة واحدة، فانسخه وأعطه للطالب.</p></div>
      <form id="af" class="addrow" novalidate><input id="an" type="text" placeholder="اسم الطالب" maxlength="30" aria-label="اسم الطالب"><button class="btn pri" type="submit">إضافة</button></form>
      <p class="err" id="ae" role="alert"></p></section>
    ${R.length?`<section class="card stack"><div><h3>المؤرشفون (${R.length})</h3><p class="muted sm">لا يظهرون في القوائم ولا يستطيعون الدخول، وسجلهم محفوظ.</p></div><ul class="alist">${arows}</ul></section>`:''}</div>`;
}

/* ---------- نوافذ التفاصيل ---------- */
function dayDetail(sid,k){
  const today=dayKey(now()),s=stu(sid),st=status(sid,k,today),r=rec(sid,k),c=calc(sid,today),pp=c.parts[k];
  const its=E.itemsOn(k).map(x=>`<dt>${esc(x.title)}</dt><dd>${E.answer(sid,x.id)===1?'تابعها':'لم يتابعها'}</dd>`).join('');
  return `<h3>${esc(s.name)}</h3><p class="muted">${longDay(k)}</p>
    <p style="margin:10px 0"><span class="chip ${STAT[st].c}">${stText(st,k)}</span></p>
    ${r?`<dl>${r.minutes?`<dt>الوقت</dt><dd>${fmtMin(r.minutes)} من ${fmtMin(r.goal)}</dd>`:''}<dt>وقت التسجيل</dt><dd>${fmtTime(r.at)}</dd>${r.excuseType?`<dt>السبب</dt><dd>${r.excuseType==='excuse'?esc(r.excuse):'بدون عذر'}</dd>`:''}${its}</dl>`
    :st==='miss'?'<p>لم يسجّل في هذا اليوم، فلا نقاط وانقطعت السلسلة.</p>':st==='rest'?`<p>${restName(k)}، لا تسجيل فيه ولا يؤثر على السلسلة.</p>${its?`<dl>${its}</dl>`:''}`:'<p>لم يسجّل بعد، والتسجيل مفتوح حتى نهاية اليوم.</p>'}
    ${pp?`<div class="ptsbox"><b>النقاط: ${c.pts[k]}</b><span>${pp.base?`تسجيل ${pp.base}`:''}${pp.early?` · تبكير ${pp.early}`:''}${pp.streak?` · سلسلة ${pp.streak}`:''}${pp.extra?` · مادة إضافية ${pp.extra}`:''}</span></div>`:''}`;
}

/* ================= الأحداث ================= */
const codeModal=(name,code,title)=>{
  const g=code.slice(0,4)+'-'+code.slice(4);
  openModal(`<h3>${title}</h3><p class="muted sm">رمز ${esc(name)}. يظهر مرة واحدة فقط، فانسخه الآن وأعطه للطالب.</p>
    <p class="codebox" dir="ltr" id="cval">${g}</p><div class="row"><button class="btn pri" data-act="copy" data-v="${g}">نسخ الرمز</button></div>`);
};
/* زر يحتاج ضغطتين للتأكيد */
const twoStep=key=>{if(V.cdel!==key){V.cdel=key;renderView();return false}V.cdel=null;return true};
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');
  if(!t){if(e.target===$('#dlg'))$('#dlg').close();return}
  const a=t.dataset.act,sid=t.dataset.sid;
  if(a!=='delperm'&&a!=='arch'&&a!=='delitem'&&a!=='delnote'&&V.cdel){V.cdel=null}
  if(a==='tab'){V.tab=t.dataset.tab;V.editing=false;V.cdel=null;renderApp()}
  else if(a==='out'){try{await api('POST','/api/logout',{})}catch(e){}D=null;E=null;renderLogin()}
  else if(a==='edit'){V.editing=true;renderView()}
  else if(a==='cancel'){V.editing=false;renderView()}
  else if(a==='ans'){await act('POST','/api/items/'+t.dataset.id+'/answer',{yes:t.dataset.yes==='1'},t.dataset.yes==='1'?'تم، أحسنت':'تم التسجيل')}
  else if(a==='lb'){V.lb=t.dataset.p;renderView()}
  else if(a==='mycell'){openModal(dayDetail(MYID(),t.dataset.day))}
  else if(a==='allnotes'){openModal(notesModal(MYID()))}
  else if(a==='hmode'){V.h.mode=t.dataset.m;renderView()}
  else if(a==='hnav'){const d=+t.dataset.d;if(V.h.mode==='day')V.h.day=Math.min(0,V.h.day+d);else V.h.wk=Math.min(0,V.h.wk+d);renderView()}
  else if(a==='open'){V.d.sid=sid;V.tab='stu';renderApp();scrollTo(0,0)}
  else if(a==='editstu'){V.open={[sid]:true};V.tab='mgr';renderApp();const el=document.querySelector(`.scard[data-sid="${sid}"]`);if(el)el.scrollIntoView({block:'center'})}
  else if(a==='preset'){V.d.preset=t.dataset.v==='month'?'month':+t.dataset.v;renderView()}
  else if(a==='csv'){const {from,to}=rangeOf(),s=stu(V.d.sid);downloadCSV(`binaa-${s.name}-${from}-${to}.csv`,buildCSV(V.d.sid,from,to))}
  else if(a==='close'){$('#dlg').close()}
  else if(a==='copy'){
    try{await navigator.clipboard.writeText(t.dataset.v);toast('تم النسخ')}
    catch(e){const r=document.createRange();r.selectNodeContents($('#cval'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('حدّد الرمز وانسخه')}
  }
  else if(a==='newcode'){const r=await act('POST','/api/students/'+sid+'/code',{});if(r)codeModal(stu(sid).name,r.code,'رمز دخول جديد')}
  else if(a==='arch'){if(twoStep('a'+sid)){delete V.open[sid];await act('POST','/api/students/'+sid+'/archive',{},'تمت الأرشفة')}}
  else if(a==='restore'){await act('POST','/api/students/'+sid+'/restore',{},'تمت الاستعادة')}
  else if(a==='delperm'){if(twoStep(sid))await act('DELETE','/api/students/'+sid,undefined,'تم الحذف النهائي')}
  else if(a==='delitem'){if(twoStep('i'+t.dataset.id))await act('DELETE','/api/items/'+t.dataset.id,undefined,'تم حذف المادة')}
  else if(a==='delnote'){if(twoStep('n'+t.dataset.id))await act('DELETE','/api/notes/'+t.dataset.id,undefined,'تم حذف الملاحظة')}
  else if(a==='delrest'){await act('DELETE','/api/holidays/'+t.dataset.day,undefined)}
});
/* تذكّر بطاقات الطلاب المفتوحة في الإدارة */
document.addEventListener('toggle',e=>{const d=e.target;if(d.classList&&d.classList.contains('scard')){if(d.open)V.open[d.dataset.sid]=true;else delete V.open[d.dataset.sid]}},true);
document.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;
  if(f.id==='lf')doLogin($('#code').value);
  else if(f.id==='cf')submitForm(f);
  else if(f.classList.contains('planf')){
    const sid=f.dataset.sid,el=n=>f.elements.namedItem(n),name=el('name').value.trim();
    if(!name){$('#pe-'+sid).textContent='اكتب اسم الطالب.';return}
    await act('POST','/api/students/'+sid+'/plan',{name,goal:+el('goal').value,level:+el('level').value,stage:+el('stage').value},'تم حفظ بيانات '+name,'pe-'+sid);
  }
  else if(f.id==='af'){
    const n=$('#an').value.trim();
    if(!n){$('#ae').textContent='اكتب اسم الطالب.';return}
    const r=await act('POST','/api/students',{name:n},null,'ae');if(r){V.open={[r.id]:true};renderView();codeModal(n,r.code,'تمت إضافة الطالب')}
  }
  else if(f.id==='itf'){
    const n=$('#itn').value.trim(),d=$('#itd').value;
    if(!n){$('#ite').textContent='اكتب اسم المادة.';return}
    if(!d){$('#ite').textContent='اختر يوم المادة.';return}
    await act('POST','/api/items',{title:n,day:d},'تمت إضافة المادة','ite');
  }
  else if(f.id==='nf'){
    const txt=$('#nt').value.trim();if(!txt){$('#ne').textContent='اكتب الملاحظة أولًا.';return}
    await act('POST','/api/students/'+f.dataset.sid+'/notes',{text:txt},'تم حفظ الملاحظة','ne');
  }
  else if(f.id==='xf'){
    const d=$('#xd').value;if(!d)return;
    await act('POST','/api/holidays',{day:d},'تمت إضافة الإجازة');
  }
  else if(f.id==='rf'){
    const a=$('#rfrom').value,b=$('#rto').value,today=dayKey(now());
    if(!a||!b){$('#re').textContent='اختر تاريخ البداية والنهاية.';return}
    if(a>b){$('#re').textContent='تاريخ البداية بعد تاريخ النهاية. بدّلهما.';return}
    if(diffDays(b,a)>365){$('#re').textContent='الفترة أطول من سنة. اختر فترة أقصر.';return}
    V.d.preset='custom';V.d.from=a;V.d.to=b>today?today:b;renderView();
  }
});
document.addEventListener('input',e=>{if(e.target.form&&e.target.form.id==='cf')syncForm()});
document.addEventListener('change',async e=>{
  const f=e.target.form;
  if(e.target.id==='ssel'){V.d.sid=e.target.value;renderView();return}
  if(e.target.id==='rd'){await act('POST','/api/rest',{dow:+e.target.value},'يوم الاستدراك: '+DOW_AR[+e.target.value]);return}
  if(!f||f.id!=='cf')return;
  if(e.target.name==='mode'&&e.target.value==='done'&&!(parseInt(f.h.value)||parseInt(f.m.value))){
    const g=stu(MYID()).goal;f.h.value=Math.floor(g/60);f.m.value=g%60;
  }
  syncForm();
});

/* العدّ التنازلي، وإعادة الرسم عند تغيّر اليوم، وتحديث البيانات من الخادم في الشاشات التي ليس فيها نموذج */
let _dk=null;
const busy=()=>$('#dlg').open||(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))||V.editing;
setInterval(()=>{
  if(!D)return;
  const k=dayKey(now());
  if(_dk&&k!==_dk&&!busy()){_dk=k;V.editing=false;load().then(renderApp).catch(()=>{})}
  _dk=_dk||k;
  const cd=$('#cd');if(cd)cd.textContent=countdownText(dayKey(now()));
},30000);
setInterval(()=>{
  if(!D||document.hidden||busy()||!['home','lb','me'].includes(V.tab))return;
  load().then(renderView).catch(()=>{});
},90000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&D&&!busy()&&['home','lb','me'].includes(V.tab))load().then(renderView).catch(()=>{})});

(async()=>{
  try{await load();V.boot=false;V.tab=D.role==='mentor'?'home':'today';_dk=dayKey(now());renderApp()}
  catch(e){V.boot=false;if(e.status===401||!D)renderLogin(e.status===0?e.message:'')}
})();
