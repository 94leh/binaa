/* ============ النسخة التجريبية (/demo) ============
   خادم وهمي داخل المتصفح: نفس واجهة الموقع الحقيقي (app.js) لكن طلبات /api/* تُجاب هنا
   ببيانات وهمية محفوظة في localStorage على جهاز الزائر فقط. لا تسجيل دخول: اختيار مشرف أو طالب.
   build.py يضع الجزء الأول قبل app.js والجزء بعد العلامة بعده. */
const DEMO_KEY='binaa-demo-v3',DEMO_SESS='binaa-demo-sess';
let DDB=null;
const dLoad=()=>{try{DDB=JSON.parse(localStorage.getItem(DEMO_KEY))}catch(e){DDB=null}if(!DDB||!DDB.v){DDB=dSeed()}return DDB};
const dSave=()=>{try{localStorage.setItem(DEMO_KEY,JSON.stringify(DDB))}catch(e){}};
const dSess=()=>{try{return JSON.parse(localStorage.getItem(DEMO_SESS))}catch(e){return null}};
const dSetSess=s=>{try{s?localStorage.setItem(DEMO_SESS,JSON.stringify(s)):localStorage.removeItem(DEMO_SESS)}catch(e){}};
const dHex=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(x=>x.toString(16).padStart(2,'0')).join('');
const dCode=()=>{const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let s='';for(const x of crypto.getRandomValues(new Uint8Array(8)))s+=A[x%31];return s};
function dSeed(){
  const t=Date.now(),today=dayKey(t),start=addDays(today,-20);
  const names=['عبدالله','محمد','فيصل','تركي','سلمان','عمر','يوسف','خالد','ناصر','فهد','سعود','بندر'];
  const goals=[60,90,60,120,60,45,90,60,60,120,90,60];
  const stg=[[1,2],[2,1],[1,1],[3,1],[1,3],[1,1],[2,2],[1,2],[2,3],[2,1],[1,1],[1,2]];
  /* يوم الاستدراك السبت، إلا إذا كان اليوم سبتًا فنجعله الجمعة حتى يمكن تجربة التسجيل الآن */
  const restD=dow(today)===6?5:6;
  const db={v:1,cfg:{rest:[{from:'0000-00-00',dow:restD}],extra:[]},students:[],checkins:{},stages:{},items:[],answers:{},notes:{}};
  let seed=11;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
  const isRestK=k=>dow(k)===restD;
  names.forEach((n,i)=>{
    const id=dHex();db.students.push({id,name:n,goal:goals[i],since:start,archived:false});
    db.stages[id]=[{from:start,l:1,s:1}];if(stg[i][0]!==1||stg[i][1]!==1)db.stages[id].push({from:addDays(start,7),l:stg[i][0],s:stg[i][1]});
    db.checkins[id]={};
    for(let k=start;k<=today;k=addDays(k,1)){
      if(isRestK(k))continue;
      const reliab=1-i*0.04;if(rnd()>reliab+0.04)continue;
      const late=i<4?8:15,hh=7+Math.floor(rnd()*late),mm=Math.floor(rnd()*60);
      const at=Date.parse(`${k}T${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}:00+03:00`);
      if(k===today&&(at>t||rnd()<0.4))continue;
      const y=rnd(),g=goals[i],q=db.stages[id].filter(x=>x.from<=k).pop();
      let r;
      if(y<0.72)r={minutes:g+Math.floor(rnd()*4)*15,excuseType:null,excuse:''};
      else if(y<0.86)r={minutes:Math.floor(g/3),excuseType:'excuse',excuse:['مرض','ظرف عائلي','سفر','دوام متأخر'][Math.floor(rnd()*4)]};
      else r={minutes:0,excuseType:'none',excuse:''};
      db.checkins[id][k]={...r,goal:g,level:q.l,stage:q.s,at};
    }
  });
  const ids=db.students.map(s=>s.id);
  const lastWed=addDays(today,-((dow(today)-3+7)%7||7));
  const it1={id:dHex(),day:lastWed,title:'درس الأربعاء: أحكام النون الساكنة'};
  const it2={id:dHex(),day:today,title:'مقطع مراجعة أرسله المشرف في المجموعة'};
  const it3={id:dHex(),day:addDays(today,((3-dow(today))+7)%7||7),title:'درس الأربعاء القادم'};
  db.items.push(it1,it2,it3);
  ids.forEach((id,i)=>{db.answers[id]={};if(i<10)db.answers[id][it1.id]=i===6?0:1;if(i<3)db.answers[id][it2.id]=1});
  db.notes[ids[0]]=[{id:dHex(),text:'أنهيت المرحلة الأولى، بإذن الله ننتقل للثانية الأسبوع القادم.',at:t-864e5},{id:dHex(),text:'ما شاء الله التزامك ممتاز هذا الأسبوع، حاول تسجّل بدري أكثر.',at:t-2*864e5}];
  db.notes[ids[11]]=[{id:dHex(),text:'تكرر عدم التسجيل، نحتاج نجلس سوا.',at:t-864e5}];
  DDB=db;dSave();return db;
}
const dRes=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
class DErr extends Error{constructor(m,s=400){super(m);this.s=s}}
const dBad=(m,s)=>{throw new DErr(m,s)};
const dInt=(v,lo,hi,m)=>{const n=typeof v==='string'&&/^\d+$/.test(v)?+v:v;if(!Number.isInteger(n)||n<lo||n>hi)dBad(m);return n};
const dName=v=>{const n=String(v??'').trim();if(!n||n.length>30)dBad('اكتب اسم الطالب (حتى 30 حرفًا).');return n};
const dGoal=v=>dInt(v,5,720,'الإنجاز اليومي بين 5 دقائق و12 ساعة.');
const dEng=()=>makeEngine(DDB);
function dLb(E,today,sid){
  const out={};
  for(const p of ['week','month']){
    const rows=E.board(p,today),top=rows.filter(r=>r.p>0).slice(0,5),me=rows.find(r=>r.s.id===sid);
    out[p]={top:top.map(r=>({name:r.s.name,p:r.p,cur:r.cur,rank:r.rank,me:r.s.id===sid})),me:me?{rank:me.rank,p:me.p,cur:me.cur,total:rows.length}:null};
  }
  return out;
}
function dState(s,t){
  const today=dayKey(t),E=dEng();
  if(s.role==='mentor')return{role:'mentor',now:t,today,cfg:DDB.cfg,students:DDB.students,checkins:DDB.checkins,stages:DDB.stages,items:DDB.items,answers:DDB.answers,notes:DDB.notes};
  const me=DDB.students.find(x=>x.id===s.sid);
  return{role:'student',now:t,today,cfg:DDB.cfg,students:[me],checkins:{[me.id]:DDB.checkins[me.id]||{}},stages:{[me.id]:DDB.stages[me.id]||[]},
    items:DDB.items.filter(x=>x.day>=me.since),answers:{[me.id]:DDB.answers[me.id]||{}},notes:{[me.id]:DDB.notes[me.id]||[]},lb:dLb(E,today,me.id)};
}
function dApi(method,path,b){
  dLoad();const t=now(),today=dayKey(t);let m;
  if(method==='POST'&&path==='/api/login'){
    const c=String(b.code||'');
    if(c==='M'){dSetSess({role:'mentor'});return{ok:true,role:'mentor'}}
    const s=DDB.students.find(x=>c==='S:'+x.id&&!x.archived);if(!s)dBad('اختر طالبًا.',401);
    dSetSess({role:'student',sid:s.id});return{ok:true,role:'student'};
  }
  if(method==='POST'&&path==='/api/logout'){dSetSess(null);return{ok:true}}
  const s=dSess();
  if(!s||(s.role==='student'&&!DDB.students.some(x=>x.id===s.sid&&!x.archived))){dSetSess(null);dBad('اختر طريقة الدخول.',401)}
  if(method==='GET'&&path==='/api/state')return dState(s,t);
  const E=dEng();
  if(s.role==='student'){
    if(method==='POST'&&path==='/api/checkin'){
      const st=E.stu(s.sid);
      if(E.isRest(today))dBad('اليوم '+(E.isHoliday(today)?'إجازة':'يوم استدراك')+' ولا يوجد تسجيل.');
      const minutes=dInt(b.minutes,0,960,'الوقت يجب أن يكون بين 0 و16 ساعة.');
      let et=null,ex='';
      if(minutes<st.goal){et=b.excuseType;if(et!=='none'&&et!=='excuse')dBad('اختر: بدون عذر، أو لدي عذر.');if(et==='excuse'){ex=String(b.excuse??'').trim().slice(0,200);if(!ex)dBad('اكتب عذرك في الخانة.')}}
      const q=E.stageAt(s.sid,today);
      (DDB.checkins[s.sid]||(DDB.checkins[s.sid]={}))[today]={minutes,goal:st.goal,level:q.l,stage:q.s,excuseType:et,excuse:ex,at:t};
      dSave();return{ok:true};
    }
    if(method==='POST'&&(m=path.match(/^\/api\/items\/([0-9a-f]{12})\/answer$/))){
      const x=DDB.items.find(i=>i.id===m[1]);if(!x)dBad('المادة غير موجودة.',404);
      if(x.day!==today)dBad(x.day>today?'لم يحن موعد هذه المادة بعد.':'انتهى وقت الإجابة على هذه المادة.');
      (DDB.answers[s.sid]||(DDB.answers[s.sid]={}))[x.id]=b.yes?1:0;dSave();return{ok:true};
    }
    dBad('غير مسموح.',403);
  }
  /* المشرف */
  if(method==='POST'&&path==='/api/students'){
    const name=dName(b.name),id=dHex();
    DDB.students.push({id,name,goal:60,since:today,archived:false});DDB.stages[id]=[{from:today,l:1,s:1}];dSave();
    return{ok:true,id,code:dCode()};
  }
  if(method==='POST'&&path==='/api/items'){
    const title=String(b.title??'').trim();if(!title||title.length>80)dBad('اكتب اسم المادة (حتى 80 حرفًا).');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(b.day||'')||b.day<today)dBad('اختر تاريخًا من اليوم فصاعدًا.');
    const id=dHex();DDB.items.push({id,day:b.day,title});DDB.items.sort((a,c)=>a.day<c.day?-1:1);dSave();return{ok:true,id};
  }
  if(method==='DELETE'&&(m=path.match(/^\/api\/items\/([0-9a-f]{12})$/))){DDB.items=DDB.items.filter(x=>x.id!==m[1]);for(const k in DDB.answers)delete DDB.answers[k][m[1]];dSave();return{ok:true}}
  if(method==='DELETE'&&(m=path.match(/^\/api\/notes\/([0-9a-f]{12})$/))){for(const k in DDB.notes)DDB.notes[k]=DDB.notes[k].filter(n=>n.id!==m[1]);dSave();return{ok:true}}
  if(method==='POST'&&path==='/api/rest'){const d=dInt(b.dow,0,6,'اليوم غير صحيح.');DDB.cfg.rest=DDB.cfg.rest.filter(r=>r.from!==today).concat([{from:today,dow:d}]).sort((x,y)=>x.from<y.from?-1:1);dSave();return{ok:true}}
  if(method==='POST'&&path==='/api/holidays'){if(!/^\d{4}-\d{2}-\d{2}$/.test(b.day||''))dBad('التاريخ غير صحيح.');DDB.cfg.extra=[...new Set([...DDB.cfg.extra,b.day])].sort();dSave();return{ok:true}}
  if(method==='DELETE'&&(m=path.match(/^\/api\/holidays\/(\d{4}-\d{2}-\d{2})$/))){DDB.cfg.extra=DDB.cfg.extra.filter(x=>x!==m[1]);dSave();return{ok:true}}
  if((m=path.match(/^\/api\/students\/([0-9a-f]{12})(?:\/(code|archive|restore|plan|notes))?$/))){
    const id=m[1],a=m[2],st=DDB.students.find(x=>x.id===id);if(!st)dBad('الطالب غير موجود.',404);
    if(method==='POST'&&a==='code')return{ok:true,code:dCode()};
    if(method==='POST'&&a==='archive'){st.archived=true;dSave();return{ok:true}}
    if(method==='POST'&&a==='restore'){st.archived=false;dSave();return{ok:true}}
    if(method==='POST'&&a==='plan'){
      const name=dName(b.name),goal=dGoal(b.goal),l=dInt(b.level,1,3,'المستوى غير صحيح.'),sg=dInt(b.stage,1,3,'المرحلة غير صحيحة.');
      st.name=name;st.goal=goal;const q=E.stageAt(id,today);
      if(q.l!==l||q.s!==sg){const L=DDB.stages[id]||(DDB.stages[id]=[]);const e=L.find(x=>x.from===today);if(e){e.l=l;e.s=sg}else L.push({from:today,l,s:sg})}
      dSave();return{ok:true};
    }
    if(method==='POST'&&a==='notes'){const text=String(b.text??'').trim();if(!text||text.length>600)dBad('اكتب الملاحظة (حتى 600 حرف).');(DDB.notes[id]||(DDB.notes[id]=[])).unshift({id:dHex(),text,at:t});dSave();return{ok:true}}
    if(method==='DELETE'&&!a){if(!st.archived)dBad('يجب أرشفة الطالب أولًا قبل الحذف النهائي.');DDB.students=DDB.students.filter(x=>x.id!==id);delete DDB.checkins[id];delete DDB.stages[id];delete DDB.notes[id];delete DDB.answers[id];dSave();return{ok:true}}
  }
  dBad('غير موجود.',404);
}
const _realFetch=window.fetch.bind(window);
window.fetch=async(url,o={})=>{
  const p=new URL(url,location.href).pathname;
  if(!p.startsWith('/api/'))return _realFetch(url,o);
  try{return dRes(dApi(o.method||'GET',p,o.body?JSON.parse(o.body):{}))}
  catch(e){if(e instanceof DErr)return dRes({error:e.message},e.s);console.error(e);return dRes({error:'حدث خطأ في النسخة التجريبية.'},500)}
};
//#demo-after-app
/* شاشة البداية في النسخة التجريبية: اختيار مشرف أو طالب بدل رمز الدخول */
renderLogin=function(){
  dLoad();
  const S=DDB.students.filter(s=>!s.archived);
  $('#app').innerHTML=`<main class="login">
    <div class="bricks" aria-hidden="true">${[3,2,1].map(lv=>`<div>${[1,2,3].map(s=>`<i style="--d:${((lv-1)*3+s-1)*80}ms"></i>`).join('')}</div>`).join('')}</div>
    <h1>بناء</h1>
    <p class="muted">نسخة تجريبية ببيانات وهمية. جرّب كل شيء بحرية، والتغييرات تُحفظ على جهازك فقط.</p>
    <div class="card stack" style="width:100%;text-align:start">
      <h3>واجهة المشرف</h3><p class="muted sm">متابعة الطلاب، والملاحظات، والمواد الإضافية، والإدارة.</p>
      <button class="btn pri" id="dm">دخول كمشرف</button></div>
    <div class="card stack" style="width:100%;text-align:start">
      <h3>واجهة الطالب</h3><p class="muted sm">التسجيل اليومي، والأوائل، والسجل.</p>
      <label class="fld" for="dsel">اختر الطالب<select id="dsel">${S.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
      <button class="btn pri" id="ds">دخول كطالب</button></div>
    <button class="lnk" id="dreset">إعادة البيانات الوهمية من البداية</button>
  </main>`;
  const go=async code=>{try{await api('POST','/api/login',{code});await load();V.boot=false;V.tab=D.role==='mentor'?'home':'today';V.editing=false;renderApp();scrollTo(0,0)}catch(e){toast(e.message)}};
  $('#dm').onclick=()=>go('M');
  $('#ds').onclick=()=>go('S:'+$('#dsel').value);
  $('#dreset').onclick=()=>{try{localStorage.removeItem(DEMO_KEY)}catch(e){}DDB=null;dLoad();toast('تمت إعادة البيانات');renderLogin()};
};
/* شريط صغير أعلى الصفحة يذكّر بأنها تجريبية، مع زر للتبديل بين المشرف والطالب */
(()=>{
  const bar=document.createElement('div');bar.id='demobar';
  bar.innerHTML='<span>نسخة تجريبية · بيانات وهمية</span><button type="button">تبديل المستخدم</button>';
  document.body.prepend(bar);
  bar.querySelector('button').onclick=async()=>{try{await api('POST','/api/logout',{})}catch(e){}D=null;E=null;renderLogin();scrollTo(0,0)};
})();
