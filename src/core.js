/* منطق مشترك بين الخادم والمتصفح: الوقت والنقاط والسلسلة. لا يعتمد على أي تخزين. */
//#worker-only-start
// في الخادم تُوفَّر adhan عبر globalThis (انظر worker.js)
//#worker-only-end
const DAY=864e5,HR=36e5;
const GRACE=2*HR;
const BASE=10,BONUS_MAX=13,TIME_STEP=30,TIME_MAX=8;
const addDays=(k,n)=>new Date(Date.parse(k+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const dow=k=>new Date(k+'T00:00:00Z').getUTCDay();
const diffDays=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/DAY);
const civil=ms=>new Date(ms+3*HR).toISOString().slice(0,10); /* التاريخ المدني بتوقيت الرياض */
const _fj={};let _co=null,_pa=null;
function fajr(k){
  if(_fj[k]==null){
    if(!_co){_co=new adhan.Coordinates(26.4207,50.0888);_pa=adhan.CalculationMethod.UmmAlQura()}
    const [y,m,d]=k.split('-').map(Number);
    _fj[k]=new adhan.PrayerTimes(_co,new Date(y,m-1,d),_pa).fajr.getTime();
  }
  return _fj[k];
}
const cutoff=k=>fajr(k)+GRACE;                 /* بداية يوم k */
const dayEnd=k=>cutoff(addDays(k,1));          /* نهاية يوم k */
function dayKey(ms){const c=civil(ms);return ms<cutoff(c)?addDays(c,-1):c}
const weekStart=k=>addDays(k,-dow(k));         /* الأسبوع يبدأ الأحد */
const timePts=m=>Math.min(TIME_MAX,Math.floor(m/TIME_STEP));
const periodLo=(p,today)=>p==='week'?weekStart(today):today.slice(0,7)+'-01';
const REQ=['ok','ex','no','miss'];

/* D = {cfg:{minGoal,rest:[{from,dow}],extra:[days]}, students:[{id,name,goal,since,archived,...}],
        checkins:{sid:{day:{minutes,goal,level,stage,excuseType,excuse}}}, stages:{sid:[{from,l,s}]}} */
function makeEngine(D){
  const cfg=D.cfg;
  const list=D.students.map(s=>({...s,goal:Math.max(s.goal,cfg.minGoal)}));
  const byId={};list.forEach(s=>byId[s.id]=s);
  const all=()=>list, active=()=>list.filter(s=>!s.archived), stu=id=>byId[id];
  function isRest(k){let d=6;for(const r of cfg.rest){if(r.from<=k)d=r.dow}return dow(k)===d||cfg.extra.includes(k)}
  const rec=(sid,k)=>(D.checkins[sid]&&D.checkins[sid][k])||null;
  function status(sid,k,today){
    if(k>today)return 'future';
    const s=stu(sid);if(!s||k<s.since)return 'na';
    if(isRest(k))return 'rest';
    const r=rec(sid,k);
    if(r)return r.minutes>=r.goal?'ok':r.excuseType==='excuse'?'ex':'no';
    return k===today?'open':'miss';
  }
  function calc(sid,today){
    const s=stu(sid);let cur=0,best=0,total=0;const pts={},parts={};
    for(let k=s.since;k<=today;k=addDays(k,1)){
      const st=status(sid,k,today);
      if(st==='rest'||st==='open'||st==='na')continue;
      if(st==='ok'){
        cur++;best=Math.max(best,cur);
        const r=rec(sid,k),b=Math.min(cur-1,BONUS_MAX),t=timePts(r.minutes),p=BASE+b+t;
        pts[k]=p;parts[k]={base:BASE,bonus:b,time:t,day:cur};total+=p;
      }else{cur=0;pts[k]=0}
    }
    return{pts,parts,cur,best,total};
  }
  const sumPts=(c,lo,hi)=>{let p=0;for(const k in c.pts)if(k>=lo&&k<=hi)p+=c.pts[k];return p};
  function board(p,today){
    const lo=periodLo(p,today);
    const rows=active().map(s=>{const c=calc(s.id,today);return{s,p:sumPts(c,lo,today),cur:c.cur}});
    rows.sort((a,b)=>b.p-a.p||b.cur-a.cur||a.s.name.localeCompare(b.s.name,'ar'));
    rows.forEach((r,i)=>r.rank=i+1);
    return rows;
  }
  function stageAt(sid,k){
    let e=null;for(const x of (D.stages[sid]||[])){if(x.from<=k)e=x}
    return e?{l:e.l,s:e.s}:{l:1,s:1};
  }
  function missRun(sid,today){
    let n=0;
    for(let k=today,i=0;i<400;i++,k=addDays(k,-1)){
      const st=status(sid,k,today);
      if(st==='rest'||st==='open'||st==='future')continue;
      if(st==='ok'||st==='na')break;
      n++;
    }
    return n;
  }
  return{all,active,stu,isRest,rec,status,calc,sumPts,board,stageAt,missRun};
}
//#worker-only-start
export{DAY,HR,GRACE,BASE,BONUS_MAX,TIME_STEP,TIME_MAX,addDays,dow,diffDays,civil,fajr,cutoff,dayEnd,dayKey,weekStart,timePts,periodLo,REQ,makeEngine};
//#worker-only-end
