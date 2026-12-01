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
const hrs=h=>h==1?'ساعة':h==2?'ساعتان':h<=10?h+' ساعات':h+' ساعة';
const mns=m=>m==1?'دقيقة':m==2?'دقيقتان':m<=10?m+' دقائق':m+' دقيقة';
const fmtMin=m=>{m=Math.round(m);if(m<=0)return '0 دقيقة';const h=Math.floor(m/60),r=m%60,a=[];if(h)a.push(hrs(h));if(r)a.push(mns(r));return a.join(' و ')};
const dys=n=>n==1?'يوم':n==2?'يومان':n<=10?n+' أيام':n+' يومًا';
const LV=['الأول','الثاني','الثالث'],ST=['الأولى','الثانية','الثالثة'];
const DOW_AR=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const DOW_SH=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
const stageName=(l,s)=>`المستوى ${LV[l-1]}، المرحلة ${ST[s-1]}`;
const digits=s=>String(s).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g,'');
/* ================= البيانات من الخادم ================= */
let D=null,E=null;
const all=()=>E.all(),active=()=>E.active(),stu=id=>E.stu(id),isRest=k=>E.isRest(k),rec=(s,k)=>E.rec(s,k),status=(s,k,t)=>E.status(s,k,t),calc=(s,t)=>E.calc(s,t),sumPts=(c,a,b)=>E.sumPts(c,a,b),stageAt=(s,k)=>E.stageAt(s,k),missRun=(s,t)=>E.missRun(s,t);
const curPos=(sid,today)=>stageAt(sid,today);
const MYID=()=>D.students[0].id;
const stageLabel=(sid,k)=>{const q=stageAt(sid,k);return stageName(q.l,q.s)};
const STAT={ok:{t:'أنجز',g:'✓',c:'ok'},ex:{t:'لم ينجز (بعذر)',g:'ع',c:'ex'},no:{t:'لم ينجز (بلا عذر)',g:'✕',c:'no'},miss:{t:'لم يسجّل',g:'–',c:'miss'},open:{t:'لم يسجّل بعد',g:'…',c:'open'},rest:{t:'راحة',g:'ر',c:'rest'},future:{t:'',g:'',c:'fut'},na:{t:'',g:'',c:'na'}};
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
const V={boot:true,tab:'today',editing:false,lb:'week',sort:'attn',cdel:null,d:{sid:null,preset:30,from:'',to:''}};
const toast=m=>{const t=$('#toast');t.firstElementChild.textContent=m;t.classList.add('on');clearTimeout(t.h);t.h=setTimeout(()=>t.classList.remove('on'),2600)};
const openModal=h=>{$('#dbody').innerHTML=h;const d=$('#dlg');if(!d.open)d.showModal()};
const legend=()=>['ok','ex','no','miss','rest'].map(x=>`<span class="chip ${x}">${STAT[x].g} ${STAT[x].t}</span>`).join('');

function renderLogin(msg){
  let b='';
  for(let lv=3;lv>=1;lv--){b+='<div>';for(let s=1;s<=3;s++){const i=(lv-1)*3+s-1;b+=`<i style="--d:${i*80}ms"></i>`}b+='</div>'}
  $('#app').innerHTML=`<main class="login">
    <div class="bricks" aria-hidden="true">${b}</div>
    <h1>بناء</h1>
    <p class="muted">سجّل إنجازك كل يوم، وابنِ مستواك مرحلةً بعد مرحلة.</p>
    <form id="lf" class="card" novalidate>
      <label for="code" style="font-weight:700">رمز الدخول</label>
      <input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" dir="ltr" style="text-align:center;letter-spacing:.15em;text-transform:uppercase" placeholder="XXXX-XXXX" aria-describedby="le">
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
function renderApp(){
  if(!D)return renderLogin();
  const isM=D.role==='mentor';
  const tabs=isM?[['home','نظرة سريعة'],['stu','متابعة طالب'],['mgr','الإدارة']]:[['today','اليوم'],['lb','الأوائل'],['me','سجلي']];
  if(!tabs.some(t=>t[0]===V.tab))V.tab=tabs[0][0];
  $('#app').innerHTML=`<header class="top"><div class="bar wrap"><span class="logo"><i></i>بناء</span><span class="muted">${isM?'المشرف':esc(D.students[0].name)}</span><button class="lnk" data-act="out">خروج</button></div></header>
  <nav class="tabs" aria-label="الأقسام">${tabs.map(t=>`<button data-act="tab" data-tab="${t[0]}" ${t[0]===V.tab?'aria-current="page"':''}>${t[1]}</button>`).join('')}</nav>
  <main class="wrap" id="view" style="padding-top:20px"></main>`;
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
  return `ينتهي تسجيل هذا اليوم عند ${fmtTime(end)}، بعد ساعتين من أذان الفجر، ويتبقى ${fmtMin(m)}`;
}
function viewToday(){
  const sid=MYID(),s=stu(sid),t=now(),today=dayKey(t),c=civil(t);
  const inGrace=today!==c,rest=isRest(today),r=rec(sid,today),pos=curPos(sid,today),cc=calc(sid,today);
  const wk=sumPts(cc,weekStart(today),today),mo=sumPts(cc,today.slice(0,7)+'-01',today);
  let body;
  if(rest){
    body=`<div class="card rest-card"><h3>اليوم راحة</h3><p class="muted">لا يوجد تسجيل اليوم، ولن يؤثر على سلسلتك. وإن أردت أن تذاكر فهو بينك وبين نفسك.</p></div>`;
  }else{
    const goalCard=`<div class="card goal"><div><span class="muted sm">إنجازي اليومي</span><strong>${fmtMin(s.goal)}</strong><span class="muted sm">هذا هو الحد الأدنى، ويمكنك أن تزيد عليه.</span></div><button class="btn sec" data-act="goal">تعديل</button></div>`;
    let form;
    if(r&&!V.editing){
      const st=status(sid,today,today),o=STAT[st];
      form=`<div class="card sumcard"><h3>سجّلت اليوم</h3><p><span class="chip ${o.c}">${o.t}</span></p>
        <dl><dt>الوقت</dt><dd>${fmtMin(r.minutes)} من ${fmtMin(r.goal)}</dd><dt>موضعك</dt><dd>${stageName(r.level,r.stage)}</dd>
        ${r.excuseType?`<dt>السبب</dt><dd>${r.excuseType==='excuse'?esc(r.excuse):'بدون عذر'}</dd>`:''}</dl>
        <div><button class="btn sec" data-act="edit">تعديل التسجيل</button></div></div>`;
    }else{
      const p=r?{mode:r.minutes>=r.goal?'done':'not',pos,h:Math.floor(r.minutes/60),m:r.minutes%60,ex:r.excuseType,txt:r.excuse}
               :{mode:'done',pos,h:Math.floor(s.goal/60),m:s.goal%60,ex:null,txt:''};
      form=formHTML(p);
    }
    body=goalCard+form;
  }
  let nextTxt='';
  if(!rest){
    const st=status(sid,today,today);
    if(st==='open')nextTxt=`إنجاز اليوم يمنحك ${BASE+Math.min(cc.cur,BONUS_MAX)} نقطة، وتُضاف إليها نقطة لكل نصف ساعة تسجّلها (حتى ${TIME_MAX} نقاط).`;
    else if(st==='ok')nextTxt=`نقاط اليوم: ${cc.pts[today]}`;
    else nextTxt='لم تحصل على نقاط اليوم، وبدأت السلسلة من جديد.';
  }
  return `<div class="stack"><div><h2>السلام عليكم يا ${esc(s.name)}</h2>
    <p class="muted">${inGrace?'تسجّل الآن ليوم ':''}${fmtDay(today,{weekday:'long',day:'numeric',month:'long'})}</p>
    ${rest?'':`<p class="muted sm" id="cd">${countdownText(today)}</p>`}</div>
    ${inGrace&&!rest?`<div class="banner">هذه المهلة لمن نسي أن يسجّل إنجاز أمس، وتنتهي عند ${fmtTime(cutoff(c))}. دراستك بعد الفجر تُسجّلها بعد انتهاء المهلة ليومك الجديد.</div>`:''}
    ${body}
    <div class="card stack"><div class="pts"><div><b>${cc.cur}</b><span>أيام السلسلة</span></div><div><b>${wk}</b><span>نقاط الأسبوع</span></div><div><b>${mo}</b><span>نقاط الشهر</span></div></div>
      ${nextTxt?`<p class="muted sm">${nextTxt}</p>`:''}</div>
    <div class="card" style="display:flex;gap:16px;align-items:center">${building(pos.l,pos.s,'l')}<div><b>${stageName(pos.l,pos.s)}</b><p class="muted sm">موضعك في الخطة. يحدّثه المشرف عندما تنهي مرحلتك.</p></div></div></div>`;
}
function formHTML(p){
  const seg=(name,vals,sel,label)=>`<fieldset class="seg"><legend>${label}</legend>${vals.map((v,i)=>`<label><input type="radio" name="${name}" value="${i+1}" ${sel==i+1?'checked':''}><span>${v}</span></label>`).join('')}</fieldset>`;
  return `<form id="cf" class="card" novalidate>
    <h3>تسجيل الإنجاز</h3>
    <fieldset class="seg"><legend>هل أنجزت إنجازك اليومي؟</legend>
      <label><input type="radio" name="mode" value="done" ${p.mode==='done'?'checked':''}><span>أنجزت</span></label>
      <label><input type="radio" name="mode" value="not" ${p.mode==='not'?'checked':''}><span>لم أنجز</span></label></fieldset>
    <p class="muted sm">موضعك الحالي: <b style="color:var(--ink)">${stageName(p.pos.l,p.pos.s)}</b>. يحدّده المشرف عندما تنهي مرحلتك.</p>
    <fieldset class="time"><legend>الوقت الذي أنجزته اليوم</legend>
      <label for="fh">ساعات<input id="fh" name="h" type="number" min="0" max="16" inputmode="numeric" value="${p.h}"></label>
      <label for="fm">دقائق<input id="fm" name="m" type="number" min="0" max="59" inputmode="numeric" value="${p.m}"></label></fieldset>
    <div id="verdict" class="verdict" role="status"></div>
    <fieldset id="why" class="why" hidden><legend>سبب عدم الإنجاز</legend>
      <div class="opts"><label class="opt"><input type="radio" name="ex" value="none" ${p.ex==='none'?'checked':''}><span>بدون عذر</span></label>
      <label class="opt"><input type="radio" name="ex" value="excuse" ${p.ex==='excuse'?'checked':''}><span>لدي عذر</span></label></div>
      <textarea id="ftxt" name="txt" rows="2" maxlength="200" placeholder="اكتب عذرك" aria-label="العذر" hidden>${esc(p.txt)}</textarea>
      <p class="muted sm">العذر يصل إلى المشرف، لكنه لا يحفظ السلسلة.</p></fieldset>
    <p class="err" id="fe" role="alert"></p>
    <button class="btn pri" type="submit">تسجيل</button></form>`;
}
function formMinutes(f){return (parseInt(f.h.value)||0)*60+(parseInt(f.m.value)||0)}
function syncForm(){
  const f=$('#cf');if(!f)return;
  const g=stu(MYID()).goal,min=formMinutes(f),ok=min>=g,mode=f.mode.value;
  let v;
  if(ok)v=`<b>سيُحسب إنجازًا.</b> وقتك ${fmtMin(min)} وإنجازك اليومي ${fmtMin(g)}.`;
  else if(mode==='done')v=`<b>لن يُحسب إنجازًا.</b> وقتك ${fmtMin(min)} أقل من إنجازك اليومي ${fmtMin(g)}. اذكر السبب، وستبدأ السلسلة من جديد.`;
  else v=`<b>لم تنجز اليوم.</b> اذكر السبب، وستبدأ السلسلة من جديد.`;
  const vd=$('#verdict');vd.innerHTML=v;vd.className='verdict '+(ok?'ok':'no');
  $('#why').hidden=ok;
  f.txt.hidden=f.ex.value!=='excuse';
}
async function submitForm(f){
  const s=stu(MYID()),k=dayKey(now()),min=formMinutes(f),ok=min>=s.goal;
  const err=m=>{$('#fe').textContent=m;return false};
  if(isRest(k))return err('اليوم راحة ولا يوجد تسجيل.');
  if(min>16*60)return err('الوقت أكبر من 16 ساعة. راجع الساعات والدقائق.');
  let exT=null,exX='';
  if(!ok){
    exT=f.ex.value;
    if(!exT)return err('اختر: بدون عذر، أو لدي عذر.');
    if(exT==='excuse'){exX=f.txt.value.trim();if(!exX)return err('اكتب عذرك في الخانة.')}
  }
  const b=f.querySelector('button[type=submit]');b.disabled=true;
  V.editing=false;
  const r=await act('POST','/api/checkin',{minutes:min,excuseType:exT,excuse:exX},'تم التسجيل','fe');
  if(!r){V.editing=true;b.disabled=false}
}

/* ---------- الطالب: الأوائل ---------- */
function viewLB(){
  const today=dayKey(now()),p=V.lb,L=D.lb[p],top=L.top,me=L.me;
  const lo=periodLo(p,today);
  const title=p==='week'?'أوائل الأسبوع':'أوائل شهر '+fmtDay(lo,{month:'long'});
  const list=top.length?`<ol class="lb">${top.map(r=>`<li class="${r.me?'me':''}"><span class="rk">${r.rank}</span><div class="nm">${esc(r.name)}<small>سلسلة ${dys(r.cur)}</small></div><span class="pt">${r.p}<small>نقطة</small></span></li>`).join('')}</ol>`:'<p class="muted">لا توجد نقاط في هذه الفترة بعد. كن أول من يسجّل إنجازًا.</p>';
  let mine='';
  if(me&&!top.some(r=>r.me)){
    mine=me.p>0?`<div class="card"><b>ترتيبك: ${me.rank} من ${me.total}</b><p class="muted sm">نقاطك ${me.p}، وسلسلتك ${dys(me.cur)}. سجّل كل يوم لتصعد.</p></div>`
               :`<div class="card"><b>لم تحصل على نقاط في هذه الفترة بعد</b><p class="muted sm">أنجز إنجازك اليومي وسجّله لتبدأ.</p></div>`;
  }
  return `<div class="stack"><div><h2>${title}</h2><p class="muted sm">الترتيب بالنقاط، ويعتمد على الالتزام اليومي وليس على مستواك أو مرحلتك.</p></div>
    <div class="ctl"><button class="btn sec sm" data-act="lb" data-p="week" aria-pressed="${p==='week'}">الأسبوع</button><button class="btn sec sm" data-act="lb" data-p="month" aria-pressed="${p==='month'}">الشهر</button></div>
    ${list}${mine}${howPoints()}</div>`;
}
const howPoints=()=>`<details class="card"><summary>كيف تُحسب النقاط؟</summary>
  <p>كل يوم إنجاز يعطيك ${BASE} نقاط.</p>
  <p>مع كل يوم متتالٍ تزيد نقطة إضافية حتى ${BASE+BONUS_MAX} نقطة في اليوم الرابع عشر، ثم تثبت.</p>
  <p>تُضاف نقطة لكل نصف ساعة تسجّلها، بحد أقصى ${TIME_MAX} نقاط في اليوم.</p>
  <p>إذا لم تنجز، بعذر أو بدونه، تبدأ السلسلة من جديد. يوم الراحة لا يكسر السلسلة ولا يزيدها.</p></details>`;

/* ---------- الطالب: سجلي ---------- */
function viewMe(){
  const sid=MYID(),today=dayKey(now()),cc=calc(sid,today);
  const ws=weekStart(today),start=addDays(ws,-28);
  let cells='';
  for(let i=0;i<35;i++){
    const k=addDays(start,i),st=status(sid,k,today);
    if(k>today||st==='na'){cells+='<span class="e"></span>';continue}
    const o=STAT[st],lbl=st==='rest'?'راحة':o.g;
    cells+=`<button class="${o.c} ${k===today?'tdy':''}" data-act="mycell" data-day="${k}" aria-label="${fmtDay(k,{weekday:'long',day:'numeric',month:'long'})}: ${o.t}"><b>${fmtDay(k,{day:'numeric'})}</b><small>${lbl}</small></button>`;
  }
  const bd=[7,14,30].map(n=>`<span class="badge ${cc.best>=n?'on':''}">${n} يومًا متتاليًا</span>`).join('');
  return `<div class="stack"><div><h2>سجلي</h2><p class="muted sm">آخر 5 أسابيع، وكل ما يظهر هنا خاص بك وحدك.</p></div>
    <div class="card stack"><div class="pts"><div><b>${cc.cur}</b><span>السلسلة الحالية</span></div><div><b>${cc.best}</b><span>أطول سلسلة</span></div><div><b>${cc.total}</b><span>مجموع النقاط</span></div></div>
      <div class="badges" aria-label="الشارات">${bd}</div></div>
    <div class="card"><div class="cal">${DOW_SH.map(d=>`<span class="h">${d}</span>`).join('')}${cells}</div><div class="legend">${legend()}</div></div>
    ${howPoints()}</div>`;
}

/* ---------- المشرف: نظرة سريعة ---------- */
function viewHome(){
  const today=dayKey(now()),L=active(),lo=addDays(today,-29);
  const data=L.map(s=>{
    const days=[];let req=0,ok=0;
    for(let k=lo;k<=today;k=addDays(k,1)){const st=status(s.id,k,today);days.push(st);if(REQ.includes(st)){req++;if(st==='ok')ok++}}
    const c=calc(s.id,today),run=missRun(s.id,today);
    return{s,days,req,ok,rate:req?Math.round(ok/req*100):null,cur:c.cur,run,flag:run>=2,today:status(s.id,today,today)};
  });
  const rated=data.filter(d=>d.rate!=null);
  const avg=rated.length?Math.round(rated.reduce((a,d)=>a+d.rate,0)/rated.length):null;
  const restToday=isRest(today),rec_=data.filter(d=>d.today!=='open'&&d.today!=='rest').length,okT=data.filter(d=>d.today==='ok').length,flags=data.filter(d=>d.flag).length;
  const sorters={attn:(a,b)=>(b.flag-a.flag)||((a.rate??101)-(b.rate??101)),rate:(a,b)=>(b.rate??-1)-(a.rate??-1),name:(a,b)=>a.s.name.localeCompare(b.s.name,'ar'),streak:(a,b)=>b.cur-a.cur};
  data.sort(sorters[V.sort]);
  const cards=data.map(d=>{
    const o=STAT[d.today];
    return `<button class="sc ${d.flag?'flag':''}" data-act="open" data-sid="${d.s.id}" aria-label="تفاصيل ${esc(d.s.name)}">
      <div class="hd"><b>${esc(d.s.name)}</b><span class="rate">${d.rate==null?'—':d.rate+'%'}</span></div>
      <div class="strip" role="img" aria-label="آخر 30 يومًا">${d.days.map(st=>`<i class="${STAT[st].c}"></i>`).join('')}</div>
      <div class="ft"><span>سلسلة ${dys(d.cur)}</span><span>${d.flag?`بلا إنجاز ${dys(d.run)} متتالية`:`اليوم: ${o.t||'—'}`}</span></div></button>`;
  }).join('');
  const sortBtn=(k,l)=>`<button class="btn sec sm" data-act="sort" data-k="${k}" aria-pressed="${V.sort===k}">${l}</button>`;
  return `<div class="stack"><div><h2>نظرة سريعة</h2><p class="muted">${fmtDay(today,{weekday:'long',day:'numeric',month:'long'})}. الشريط يمثل آخر 30 يومًا، الأقدم إلى اليمين.</p></div>
    <div class="card tiles">
      <div class="tile"><b>${restToday?'راحة':rec_+' من '+L.length}</b><span>${restToday?'اليوم':'سجّلوا اليوم'}</span></div>
      <div class="tile"><b>${restToday?'—':okT}</b><span>أنجزوا اليوم</span></div>
      <div class="tile"><b>${avg==null?'—':avg+'%'}</b><span>متوسط الإنجاز (30 يومًا)</span></div>
      <div class="tile"><b>${flags}</b><span>يحتاجون متابعة</span></div></div>
    <div class="ctl"><span class="muted sm">رتّب حسب</span>${sortBtn('attn','الأحوج للمتابعة')}${sortBtn('rate','الأعلى إنجازًا')}${sortBtn('streak','الأطول سلسلة')}${sortBtn('name','الاسم')}</div>
    ${L.length?`<div class="grid">${cards}</div>`:'<p class="muted">لا يوجد طلاب. أضف طلابًا من قسم الإدارة.</p>'}
    <div class="legend">${legend()}</div></div>`;
}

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
  let req=0,ok=0,ex=0,no=0,miss=0,tot=0,reg=0,best=0,cur=0,pts=0;
  days.forEach(d=>{
    if(REQ.includes(d.st)){req++}
    if(d.st==='ok'){ok++;cur++;best=Math.max(best,cur)}else if(d.st==='ex'){ex++;cur=0}else if(d.st==='no'){no++;cur=0}else if(d.st==='miss'){miss++;cur=0}
    if(d.r){tot+=d.r.minutes;reg++}
    pts+=d.p||0;
  });
  return{req,ok,ex,no,miss,tot,reg,best,pts,rate:req?Math.round(ok/req*100):null,avg:reg?tot/reg:0};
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
  return `<svg viewBox="0 0 ${W} ${H}" style="direction:ltr" role="img" aria-label="الوقت المنجز كل يوم، والخط الأسود يمثل الإنجاز اليومي">${g}${b}${x}</svg>`;
}
function viewStu(){
  const L=active();if(!L.length)return '<p class="muted">لا يوجد طلاب. أضف طلابًا من قسم الإدارة.</p>';
  if(!V.d.sid||!L.some(s=>s.id===V.d.sid))V.d.sid=L[0].id;
  const sid=V.d.sid,s=stu(sid),today=dayKey(now()),{from,to}=rangeOf(),days=daysOf(sid,from,to),st=statsOf(days),p=curPos(sid,today);
  const pre=(v,l)=>`<button class="btn sec sm" data-act="preset" data-v="${v}" aria-pressed="${String(V.d.preset)===String(v)}">${l}</button>`;
  const tile=(b,l)=>`<div class="tile"><b>${b}</b><span>${l}</span></div>`;
  const rows=[...days].reverse().map(d=>{const o=STAT[d.st];return `<tr><td>${fmtDay(d.k,{weekday:'long',day:'numeric',month:'long'})}</td><td><span class="chip ${o.c}">${o.t}</span></td><td>${d.r?fmtMin(d.r.minutes)+' من '+fmtMin(d.r.goal):'—'}</td><td>${d.st==='rest'?'—':stageLabel(sid,d.k)}</td><td>${d.r?(d.r.excuseType==='excuse'?esc(d.r.excuse):d.r.excuseType==='none'?'بدون عذر':''):''}</td><td>${d.p||0}</td></tr>`}).join('');
  const changes=[];let prev=null;
  days.forEach(d=>{const q=stageAt(sid,d.k);if(prev&&(prev.l!==q.l||prev.s!==q.s))changes.push(`<li><span>${stageName(q.l,q.s)}</span><small>${fmtDay(d.k,{day:'numeric',month:'long'})}</small></li>`);prev=q});
  return `<div class="stack"><div><h2>متابعة طالب</h2><p class="muted sm">اختر الطالب والفترة.</p></div>
    <div class="card stack">
      <div class="rng"><label class="fld" for="ssel">الطالب<select id="ssel">${L.map(x=>`<option value="${x.id}" ${x.id===sid?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label></div>
      <div class="ctl">${pre(7,'7 أيام')}${pre(30,'30 يومًا')}${pre(60,'60 يومًا')}${pre('month','هذا الشهر')}</div>
      <form id="rf" class="rng" novalidate><label class="fld" for="rfrom">من تاريخ<input id="rfrom" type="date" value="${from}" max="${today}"></label>
        <label class="fld" for="rto">إلى تاريخ<input id="rto" type="date" value="${to}" max="${today}"></label>
        <button class="btn sec" type="submit">عرض الفترة</button></form>
      <p class="err" id="re" role="alert"></p></div>
    <div class="card" style="display:flex;gap:16px;align-items:center">${building(p.l,p.s,'l')}<div><h3>${esc(s.name)}</h3><p class="muted sm">${stageName(p.l,p.s)}<br>إنجازه اليومي ${fmtMin(s.goal)}<br>الفترة: من ${fmtDay(from,{day:'numeric',month:'long'})} إلى ${fmtDay(to,{day:'numeric',month:'long'})}</p></div></div>
    <form id="stf" class="card stack" data-sid="${sid}" novalidate><h3>تحديد المستوى والمرحلة</h3><p class="muted sm">عندما ينهي الطالب مرحلته، حدّد موضعه الجديد. يسري من اليوم ولا يغيّر الأيام السابقة.</p>
      <div class="rng"><label class="fld" for="stl">المستوى<select id="stl">${LV.map((v,i)=>`<option value="${i+1}" ${i+1===p.l?'selected':''}>${v}</option>`).join('')}</select></label>
      <label class="fld" for="sts">المرحلة<select id="sts">${ST.map((v,i)=>`<option value="${i+1}" ${i+1===p.s?'selected':''}>${v}</option>`).join('')}</select></label>
      <button class="btn pri" type="submit">حفظ</button></div></form>
    ${days.length?`<div class="card tiles">${tile(st.rate==null?'—':st.rate+'%','نسبة الإنجاز')}${tile(st.ok+' من '+st.req,'أيام الإنجاز')}${tile(st.no,'بلا عذر')}${tile(st.ex,'بعذر')}${tile(st.miss,'لم يسجّل')}${tile(fmtMin(st.tot),'إجمالي الوقت')}${tile(fmtMin(st.avg),'متوسط يوم التسجيل')}${tile(dys(st.best),'أطول سلسلة')}${tile(st.pts,'النقاط')}</div>
    <div class="card"><h3>الوقت كل يوم</h3><p class="muted sm">الأعمدة هي الوقت المسجّل، والخط الأسود هو الإنجاز اليومي، والأقدم إلى اليمين.</p><div class="chartbox">${chartSVG(days)}</div><div class="legend">${legend()}</div></div>
    ${changes.length?`<div class="card"><h3>الانتقال بين المراحل</h3><ul style="list-style:none;padding:0;margin:8px 0 0;display:grid;gap:4px">${changes.map(c=>c.replace('<li>','<li style="display:flex;justify-content:space-between;gap:8px">')).join('')}</ul></div>`:''}
    <div class="row"><button class="btn sec" data-act="csv">تصدير الفترة (CSV)</button></div>
    <div class="tw"><table class="dt"><thead><tr><th>التاريخ</th><th>الحالة</th><th>الوقت</th><th>الموضع</th><th>السبب</th><th>النقاط</th></tr></thead><tbody>${rows}</tbody></table></div>`
    :'<p class="muted">لا توجد أيام في هذه الفترة قبل انضمام الطالب.</p>'}</div>`;
}
function csvCell(v){return '"'+String(v??'').replace(/"/g,'""')+'"'}
function buildCSV(sid,from,to){
  const days=daysOf(sid,from,to);
  const head=['التاريخ','اليوم','الحالة','الوقت بالدقائق','الإنجاز اليومي بالدقائق','المستوى','المرحلة','السبب','النقاط'];
  const lines=days.map(d=>[d.k,DOW_AR[dow(d.k)],STAT[d.st].t,d.r?d.r.minutes:'',d.r?d.r.goal:'',d.st==='rest'?'':LV[stageAt(sid,d.k).l-1],d.st==='rest'?'':ST[stageAt(sid,d.k).s-1],d.r?(d.r.excuseType==='excuse'?d.r.excuse:d.r.excuseType==='none'?'بدون عذر':''):'',d.p||0].map(csvCell).join(','));
  return [head.map(csvCell).join(','),...lines].join('\r\n');
}
function downloadCSV(name,text){
  const b=new Blob(['﻿'+text],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);
}

/* ---------- المشرف: الإدارة ---------- */
function currentRestDow(){let d=6;for(const r of D.cfg.rest)d=r.dow;return d}
function viewMgr(){
  const A=all().filter(s=>!s.archived),R=all().filter(s=>s.archived);
  const rows=A.map(s=>`<tr><td>${esc(s.name)}</td><td>${fmtMin(s.goal)}</td><td>${stageLabel(s.id,dayKey(now()))}</td><td><div class="row"><button class="btn sec sm" data-act="newcode" data-sid="${s.id}">رمز جديد</button><button class="btn sec sm" data-act="arch" data-sid="${s.id}">أرشفة</button></div></td></tr>`).join('');
  const arows=R.map(s=>`<tr><td>${esc(s.name)}</td><td><div class="row"><button class="btn sec sm" data-act="restore" data-sid="${s.id}">استعادة</button><button class="btn sm dng" data-act="delperm" data-sid="${s.id}">${V.cdel===s.id?'تأكيد الحذف النهائي':'حذف نهائي'}</button></div></td></tr>`).join('');
  const xr=[...D.cfg.extra].sort().map(k=>`<li><span>${fmtDay(k,{weekday:'long',day:'numeric',month:'long'})}</span><button data-act="delrest" data-day="${k}" aria-label="إزالة الإجازة">✕</button></li>`).join('');
  return `<div class="stack"><div><h2>الإدارة</h2></div>
    <div class="card mgr stack"><h3>الطلاب</h3>
      <div class="tw" style="border:0"><table><thead><tr><th>الاسم</th><th>إنجازه اليومي</th><th>موضعه</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <form id="af" class="addrow" novalidate><label class="fld" for="an" style="flex:2;min-width:140px">اسم الطالب<input id="an" type="text" placeholder="مثال: عبدالله" maxlength="30"></label><label class="fld" for="ag" style="flex:1;min-width:120px">إنجازه اليومي (بالدقائق)<input id="ag" type="number" min="${D.cfg.minGoal}" max="720" value="60" inputmode="numeric"></label><button class="btn pri" type="submit" style="align-self:end">إضافة طالب</button></form>
      <p class="muted sm">الإنجاز اليومي هو أقل وقت يلتزم به الطالب كل يوم: 60 تعني ساعة، و90 ساعة ونصف. أما المستوى والمرحلة فيبدآن من الأول ويحدّدهما المشرف لاحقًا من «متابعة طالب». عند الإضافة أو «رمز جديد» يظهر الرمز مرة واحدة فقط، فانسخه وأعطه للطالب.</p><p class="err" id="ae" role="alert"></p></div>
    <div class="card stack"><h3>الإعدادات</h3>
      <label class="fld" for="rd">يوم الراحة الأسبوعي<select id="rd">${DOW_AR.map((d,i)=>`<option value="${i}" ${i===currentRestDow()?'selected':''}>${d}</option>`).join('')}</select></label>
      <p class="muted sm">لا يوجد تسجيل في يوم الراحة، ولا يكسر السلسلة ولا يزيدها. التغيير يسري من اليوم ولا يغيّر الأيام السابقة.</p>
      <form id="mf" class="addrow" novalidate><label class="fld" for="mg" style="flex:1">الحد الأدنى للإنجاز اليومي (بالدقائق)<input id="mg" type="number" min="15" max="180" value="${D.cfg.minGoal}"></label><button class="btn sec" type="submit" style="align-self:end">حفظ</button></form>
      <div class="stack"><b>أيام إجازة استثنائية</b>
        ${xr?`<ul class="xl">${xr}</ul>`:'<p class="muted sm">لا توجد. أضف يومًا مثل العيد أو فترة الاختبارات.</p>'}
        <form id="xf" class="addrow" novalidate><input id="xd" type="date" aria-label="تاريخ الإجازة" style="flex:1;min-width:150px"><button class="btn sec" type="submit">إضافة يوم إجازة</button></form></div></div>
    ${R.length?`<div class="card mgr stack"><h3>المؤرشفون</h3><p class="muted sm">لا يظهرون في القوائم ولا يستطيعون الدخول، وسجلهم محفوظ.</p><div class="tw" style="border:0"><table><thead><tr><th>الاسم</th><th></th></tr></thead><tbody>${arows}</tbody></table></div></div>`:''}</div>`;
}

/* ---------- نوافذ التفاصيل ---------- */
function dayDetail(sid,k,withPts){
  const today=dayKey(now()),s=stu(sid),st=status(sid,k,today),r=rec(sid,k),o=STAT[st],c=calc(sid,today),pp=c.parts[k];
  return `<h3>${esc(s.name)}</h3><p class="muted">${fmtDay(k,{weekday:'long',day:'numeric',month:'long'})}</p>
    <p style="margin:10px 0"><span class="chip ${o.c}">${o.t}</span></p>
    ${r?`<dl><dt>الوقت</dt><dd>${fmtMin(r.minutes)} من ${fmtMin(r.goal)}</dd><dt>الموضع</dt><dd>${stageName(r.level,r.stage)}</dd>${r.excuseType?`<dt>السبب</dt><dd>${r.excuseType==='excuse'?esc(r.excuse):'بدون عذر'}</dd>`:''}${withPts&&pp?`<dt>النقاط</dt><dd>${pp.base+pp.bonus+pp.time}: ${pp.base} أساسية، ${pp.bonus} للسلسلة، ${pp.time} للوقت</dd>`:''}</dl>`
    :st==='miss'?'<p>لم يسجّل في هذا اليوم، ويُحسب بلا إنجاز.</p>':st==='rest'?'<p>يوم راحة، لا تسجيل فيه ولا يؤثر على السلسلة.</p>':'<p>لم يسجّل بعد، والتسجيل مفتوح حتى نهاية اليوم.</p>'}`;
}
function goalModal(){
  const s=stu(MYID()),today=dayKey(now()),last=s.goalAt,wait=last?7-diffDays(today,last):0;
  return `<form id="gf" class="stack" novalidate><h3>إنجازي اليومي</h3><p class="muted sm">الحد الأدنى الذي تلتزم به كل يوم، ولا يقل عن ${fmtMin(D.cfg.minGoal)}. يمكنك تغييره مرة كل أسبوع، والتغيير يسري على تسجيلاتك القادمة.</p>
    ${wait>0?`<p class="banner">تغيّر هدفك مؤخرًا. يمكنك تغييره بعد ${dys(wait)}.</p>`:''}
    <fieldset class="time"><legend>الوقت</legend><label for="gh">ساعات<input id="gh" name="h" type="number" min="0" max="12" inputmode="numeric" value="${Math.floor(s.goal/60)}"></label>
    <label for="gm">دقائق<input id="gm" name="m" type="number" min="0" max="59" inputmode="numeric" value="${s.goal%60}"></label></fieldset>
    <p class="err" id="ge" role="alert"></p><div><button class="btn pri" type="submit" ${wait>0?'disabled':''}>حفظ</button></div></form>`;
}

/* ================= الأحداث ================= */
const codeModal=(name,code,title)=>{
  const g=code.slice(0,4)+'-'+code.slice(4);
  openModal(`<h3>${title}</h3><p class="muted sm">رمز ${esc(name)}. يظهر مرة واحدة فقط، فانسخه الآن وأعطه للطالب.</p>
    <p class="codebox" dir="ltr" id="cval">${g}</p><div class="row"><button class="btn pri" data-act="copy" data-v="${g}">نسخ الرمز</button></div>`);
};
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');
  if(!t){if(e.target===$('#dlg'))$('#dlg').close();return}
  const a=t.dataset.act,sid=t.dataset.sid;
  if(a==='tab'){V.tab=t.dataset.tab;V.editing=false;V.cdel=null;renderApp()}
  else if(a==='out'){try{await api('POST','/api/logout',{})}catch(e){}D=null;E=null;renderLogin()}
  else if(a==='edit'){V.editing=true;renderView()}
  else if(a==='goal'){openModal(goalModal())}
  else if(a==='lb'){V.lb=t.dataset.p;renderView()}
  else if(a==='mycell'){openModal(dayDetail(MYID(),t.dataset.day,true))}
  else if(a==='sort'){V.sort=t.dataset.k;renderView()}
  else if(a==='open'){V.d.sid=sid;V.tab='stu';renderApp()}
  else if(a==='preset'){V.d.preset=t.dataset.v==='month'?'month':+t.dataset.v;renderView()}
  else if(a==='csv'){const {from,to}=rangeOf(),s=stu(V.d.sid);downloadCSV(`binaa-${s.name}-${from}-${to}.csv`,buildCSV(V.d.sid,from,to))}
  else if(a==='close'){$('#dlg').close()}
  else if(a==='copy'){
    try{await navigator.clipboard.writeText(t.dataset.v);toast('تم النسخ')}
    catch(e){const r=document.createRange();r.selectNodeContents($('#cval'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('حدّد الرمز وانسخه')}
  }
  else if(a==='newcode'){const r=await act('POST','/api/students/'+sid+'/code',{});if(r)codeModal(stu(sid).name,r.code,'رمز جديد')}
  else if(a==='arch'){await act('POST','/api/students/'+sid+'/archive',{},'تمت الأرشفة')}
  else if(a==='restore'){await act('POST','/api/students/'+sid+'/restore',{},'تمت الاستعادة')}
  else if(a==='delperm'){
    if(V.cdel!==sid){V.cdel=sid;renderView();return}
    V.cdel=null;await act('DELETE','/api/students/'+sid,undefined,'تم الحذف النهائي');
  }
  else if(a==='delrest'){await act('DELETE','/api/holidays/'+t.dataset.day,undefined)}
});
document.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target;
  if(f.id==='lf')doLogin($('#code').value);
  else if(f.id==='cf')submitForm(f);
  else if(f.id==='gf'){
    const sid=MYID(),today=dayKey(now()),m=(parseInt(f.h.value)||0)*60+(parseInt(f.m.value)||0),last=stu(sid).goalAt;
    if(last&&diffDays(today,last)<7){$('#ge').textContent='يمكنك تغيير إنجازك مرة كل أسبوع.';return}
    if(m<D.cfg.minGoal){$('#ge').textContent='الحد الأدنى '+fmtMin(D.cfg.minGoal)+'.';return}
    if(m>12*60){$('#ge').textContent='الحد الأعلى 12 ساعة.';return}
    const r=await act('POST','/api/goal',{minutes:m},'تم الحفظ','ge');if(r)$('#dlg').close();
  }
  else if(f.id==='af'){
    const n=$('#an').value.trim(),g=parseInt($('#ag').value)||0;
    if(!n){$('#ae').textContent='اكتب اسم الطالب.';return}
    if(g<D.cfg.minGoal||g>720){$('#ae').textContent='الإنجاز اليومي بين '+D.cfg.minGoal+' و720 دقيقة.';return}
    const r=await act('POST','/api/students',{name:n,goal:g},null,'ae');if(r)codeModal(n,r.code,'تمت إضافة الطالب');
  }
  else if(f.id==='stf'){
    const sid=f.dataset.sid,l=+$('#stl').value,s=+$('#sts').value;
    await act('POST','/api/students/'+sid+'/stage',{level:l,stage:s},'تم تحديث موضع '+stu(sid).name);
  }
  else if(f.id==='mf'){
    const m=parseInt($('#mg').value)||0;if(m<15||m>180){toast('الحد الأدنى بين 15 و180 دقيقة');return}
    await act('POST','/api/settings',{minGoal:m},'تم الحفظ');
  }
  else if(f.id==='xf'){
    const d=$('#xd').value;if(!d)return;
    await act('POST','/api/holidays',{day:d},'تمت الإضافة');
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
  if(e.target.id==='rd'){await act('POST','/api/rest',{dow:+e.target.value},'يوم الراحة: '+DOW_AR[+e.target.value]);return}
  if(!f||f.id!=='cf')return;
  if(e.target.name==='mode'){
    const g=stu(MYID()).goal,v=e.target.value==='done'?g:0;
    f.h.value=Math.floor(v/60);f.m.value=v%60;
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
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&D&&!busy()&&V.tab!=='today'&&V.tab!=='mgr'&&V.tab!=='stu')load().then(renderView).catch(()=>{})});

(async()=>{
  try{await load();V.boot=false;V.tab=D.role==='mentor'?'home':'today';_dk=dayKey(now());renderApp()}
  catch(e){V.boot=false;if(e.status===401||!D)renderLogin(e.status===0?e.message:'')}
})();
