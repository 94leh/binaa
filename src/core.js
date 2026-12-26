/* منطق مشترك بين الخادم والمتصفح: الوقت والنقاط والسلسلة. لا يعتمد على أي تخزين. */
//#worker-only-start
// في الخادم تُوفَّر adhan عبر globalThis (انظر worker.js)
//#worker-only-end
const DAY=864e5,HR=36e5;
const GRACE=2*HR;
/* النقاط: العبرة بالتحضير (التسجيل اليومي)، لا بعدد الساعات.
   نقاط التسجيل حسب النتيجة + نقاط التبكير + نقاط السلسلة. من لم يسجّل: صفر وتنقطع سلسلته. */
const KIND_PTS={ok:10,ex:5,no:5}; /* بعذر وبلا عذر نفس النقاط حتى لا يُصطنع العذر */
const EARLY=[{until:12,p:4},{until:18,p:2},{until:24,p:1}]; /* بتوقيت الرياض: قبل 12 ظهرًا، قبل 6 مساءً، قبل منتصف الليل */
const STREAK_MAX=6,EXTRA_PTS=5;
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
/* نقاط التبكير لتسجيلٍ وقته ms (وقت آخر تسجيل أو تعديل) ليوم k. بعد منتصف الليل (مهلة الفجر) لا نقاط تبكير. */
function earlyPts(k,ms){
  if(!ms||civil(ms)!==k)return 0;
  const h=new Date(ms+3*HR).getUTCHours();
  for(const e of EARLY)if(h<e.until)return e.p;
  return 0;
}
const periodLo=(p,today)=>p==='week'?weekStart(today):today.slice(0,7)+'-01';
const REQ=['ok','ex','no','miss'];

/* D = {cfg:{rest:[{from,dow}],extra:[days]}, students:[{id,name,goal,since,archived}],
        checkins:{sid:{day:{minutes,goal,level,stage,excuseType,excuse,at}}}, stages:{sid:[{from,l,s}]},
        items:[{id,day,title}], answers:{sid:{itemId:1|0}}} */
function makeEngine(D){
  const cfg=D.cfg,items=D.items||[],answers=D.answers||{};
  const list=D.students.map(s=>({...s}));
  const byId={};list.forEach(s=>byId[s.id]=s);
  const all=()=>list, active=()=>list.filter(s=>!s.archived), stu=id=>byId[id];
  const isHoliday=k=>cfg.extra.includes(k);
  function restDow(k){let d=6;for(const r of cfg.rest){if(r.from<=k)d=r.dow}return d}
  const isRest=k=>dow(k)===restDow(k)||isHoliday(k);
  const rec=(sid,k)=>(D.checkins[sid]&&D.checkins[sid][k])||null;
  function status(sid,k,today){
    if(k>today)return 'future';
    const s=stu(sid);if(!s||k<s.since)return 'na';
    if(isRest(k))return 'rest';
    const r=rec(sid,k);
    if(r)return r.minutes>=r.goal?'ok':r.excuseType==='excuse'?'ex':'no';
    return k===today?'open':'miss';
  }
  const itemsOn=k=>items.filter(x=>x.day===k);
  const answer=(sid,id)=>{const a=answers[sid];return a&&id in a?a[id]:null};
  function calc(sid,today){
    const s=stu(sid);let cur=0,best=0,total=0;const pts={},parts={};
    for(let k=s.since;k<=today;k=addDays(k,1)){
      const st=status(sid,k,today);
      if(st==='rest'||st==='open'||st==='na')continue;
      if(st==='miss'){cur=0;pts[k]=0;continue}
      cur++;best=Math.max(best,cur);
      const r=rec(sid,k),base=KIND_PTS[st],early=earlyPts(k,r.at),streak=Math.min(cur-1,STREAK_MAX);
      pts[k]=base+early+streak;parts[k]={kind:st,base,early,streak,day:cur,extra:0};
    }
    for(const x of items){
      if(x.day<s.since||x.day>today||answer(sid,x.id)!==1)continue;
      pts[x.day]=(pts[x.day]||0)+EXTRA_PTS;
      (parts[x.day]||(parts[x.day]={kind:null,base:0,early:0,streak:0,day:0,extra:0})).extra+=EXTRA_PTS;
    }
    for(const k in pts)total+=pts[k];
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
  return{all,active,stu,isRest,isHoliday,restDow,rec,status,calc,sumPts,board,stageAt,itemsOn,answer};
}
//#worker-only-start
export{DAY,HR,GRACE,KIND_PTS,EARLY,STREAK_MAX,EXTRA_PTS,addDays,dow,diffDays,civil,fajr,cutoff,dayEnd,dayKey,weekStart,earlyPts,periodLo,REQ,makeEngine};
//#worker-only-end
