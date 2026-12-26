const B='http://localhost:8787';let pass=0,fail=0;
const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m))};
const T=s=>String(Date.parse(s));
class C{constructor(ip){this.ck='';this.ip=ip}
 async r(m,p,b,t,extra={}){const h={'Content-Type':'application/json','CF-Connecting-IP':this.ip,...extra};if(this.ck)h.Cookie=this.ck;if(t)h['X-Test-Now']=T(t);
  const res=await fetch(B+p,{method:m,headers:h,body:b===undefined?undefined:JSON.stringify(b)});const sc=res.headers.get('set-cookie');if(sc)this.ck=sc.split(';')[0].includes('=;')||sc.includes('Max-Age=0')?'':sc.split(';')[0];
  return{s:res.status,j:await res.json().catch(()=>null)}}}
const M=new C('1.1.1.1');
// login
let r=await M.r('POST','/api/login',{code:'testmntr9'});ok(r.s===200&&r.j.role==='mentor','mentor login');
const t0='2026-11-17T12:00:00+03:00'; // Tuesday
const names=['علي','سعد','هادي','فهد','خالد','ناصر','باسل'];const codes={},ids={};
for(const n of names){r=await M.r('POST','/api/students',{name:n,goal:60},t0);ok(r.s===200&&/^[A-HJKMNP-Z2-9]{8}$/.test(r.j.code),'add '+n);codes[n]=r.j.code;ids[n]=r.j.id}
r=await M.r('POST','/api/students',{name:'x',goal:1},t0);ok(r.s===400,'goal below min rejected');
r=await M.r('GET','/api/state',undefined,t0);ok(r.j.students.length===7&&!JSON.stringify(r.j).includes('code'),'mentor state, no codes');
const S={};for(const n of names){S[n]=new C('2.2.2.'+names.indexOf(n));r=await S[n].r('POST','/api/login',{code:codes[n].slice(0,4)+'-'+codes[n].slice(4).toLowerCase()});ok(r.s===200&&r.j.role==='student','login '+n)}
// checkin rules
const A=S['علي'];
r=await A.r('POST','/api/checkin',{minutes:30},t0);ok(r.s===400,'below goal needs excuse type');
r=await A.r('POST','/api/checkin',{minutes:30,excuseType:'excuse',excuse:''},t0);ok(r.s===400,'excuse text required');
r=await A.r('POST','/api/checkin',{minutes:99999},t0);ok(r.s===400,'max minutes');
r=await A.r('POST','/api/checkin',{minutes:-5},t0);ok(r.s===400,'neg minutes');
r=await A.r('POST','/api/checkin',{minutes:90},t0);ok(r.s===200,'ok checkin');
// days: Tue 17 ok. Wed 18 ok, Thu 19 excuse (break), Fri 20 ok, Sat 21 rest, Sun 22 ok
for(const [d,mins,ex] of [['2026-11-18T12:00:00+03:00',60],['2026-11-19T12:00:00+03:00',10,'excuse'],['2026-11-20T12:00:00+03:00',60],['2026-11-22T12:00:00+03:00',60]]){r=await A.r('POST','/api/checkin',ex?{minutes:mins,excuseType:'excuse',excuse:'مرض'}:{minutes:mins},d);ok(r.s===200,'ci '+d)}
r=await A.r('POST','/api/checkin',{minutes:60},'2026-11-21T12:00:00+03:00');ok(r.s===400,'rest day rejected');
r=await A.r('GET','/api/state',undefined,'2026-11-22T12:00:00+03:00');
ok(Object.keys(r.j.checkins['x']||{}).length===0,'sanity');
const my=Object.keys(r.j.checkins)[0];ok(Object.keys(r.j.checkins).length===1,'only own checkins');
ok(r.j.students.length===1,'only own student row');
// points (all registered at 12:00 → early +2): Tue17 ok s1 10+2+0=12; Wed18 ok s2 13; Thu19 excuse s3 5+2+2=9 (excuse keeps streak);
// Fri20 ok s4 15; Sat rest; Sun22 ok s5 16. week (Sun22) = 16, month = 65
ok(r.j.lb.week.me.p===16,'week pts '+r.j.lb.week.me.p);ok(r.j.lb.month.me.p===12+13+9+15+16,'month pts '+r.j.lb.month.me.p);
ok(r.j.lb.week.me.cur===5,'streak 5: excuse and rest day keep it '+r.j.lb.week.me.cur);
// grace window: Mon 23 at 05:00 (Fajr ~04:40 → cutoff ~06:40) counts as Sun 22; Sun already recorded -> edit allowed
r=await S['سعد'].r('POST','/api/checkin',{minutes:75},'2026-11-23T05:00:00+03:00');ok(r.s===200,'grace checkin');
r=await M.r('GET','/api/state',undefined,'2026-11-23T05:00:00+03:00');ok(!!r.j.checkins[ids['سعد']]['2026-11-22']&&!r.j.checkins[ids['سعد']]['2026-11-23'],'grace goes to previous day');
// leaderboard top5 only, names, no ids/others
r=await S['هادي'].r('GET','/api/state',undefined,'2026-11-23T12:00:00+03:00');
ok(r.j.lb.week.top.length<=5,'top<=5');ok(!JSON.stringify(r.j.lb).match(/[0-9a-f]{12}/),'lb has no ids');
// fill so >5 students have pts
for(const n of names.slice(2)) await S[n].r('POST','/api/checkin',{minutes:60},'2026-11-23T12:00:00+03:00');
r=await S['باسل'].r('GET','/api/state',undefined,'2026-11-23T12:00:00+03:00');ok(r.j.lb.week.top.length===5&&r.j.lb.week.me.total===7,'top 5 of 7');
ok(!r.j.lb.week.top.some(x=>x.name==='باسل')||r.j.lb.week.me.rank<=5,'own rank consistent');
// student cannot call mentor endpoints
r=await A.r('POST','/api/students',{name:'h',goal:60});ok(r.s===403,'student blocked from mentor');
r=await A.r('POST','/api/rest',{dow:2});ok(r.s===403,'student blocked settings');
// goal: only the mentor sets it (together with level/stage)
r=await A.r('POST','/api/goal',{minutes:100},'2026-11-23T12:00:00+03:00');ok(r.s===403,'student cannot change goal');
r=await A.r('POST','/api/students/'+ids['علي']+'/plan',{name:'علي',goal:90,level:1,stage:2});ok(r.s===403,'student blocked from plan');
r=await M.r('POST','/api/students/'+ids['هادي']+'/plan',{name:'هادي ع',goal:90,level:2,stage:1},'2026-11-23T12:00:00+03:00');ok(r.s===200,'mentor plan');
r=await M.r('POST','/api/students/'+ids['هادي']+'/plan',{name:'هادي',goal:2,level:1,stage:1});ok(r.s===400,'plan bad goal');
r=await M.r('POST','/api/students/'+ids['هادي']+'/plan',{name:'',goal:60,level:1,stage:1});ok(r.s===400,'plan empty name');
r=await M.r('GET','/api/state',undefined,'2026-11-23T12:00:00+03:00');{const h=r.j.students.find(s=>s.id===ids['هادي']),sl=r.j.stages[ids['هادي']];ok(h.goal===90&&h.name==='هادي ع'&&sl[sl.length-1].l===2&&sl[sl.length-1].s===1,'plan saved')}
r=await M.r('POST','/api/students',{name:'جديد'},t0);ok(r.s===200&&r.j.code,'add student by name only');
r=await M.r('POST','/api/students/'+r.j.id+'/archive');
// early points use the LAST registration/edit time
// سعد: Sun22 ok via grace after midnight (early 0) → 10; Mon23 miss; Tue24 08:00 'no' (5+4) then edited 20:00 to ok → 10+1+0 = 11. week = 21
const Sa=S['سعد'];
r=await Sa.r('POST','/api/checkin',{minutes:0,excuseType:'none'},'2026-11-24T08:00:00+03:00');ok(r.s===200,'early checkin');
r=await Sa.r('GET','/api/state',undefined,'2026-11-24T09:00:00+03:00');ok(r.j.lb.week.me.p===10+5+4,'early no-excuse pts '+r.j.lb.week.me.p);
r=await Sa.r('POST','/api/checkin',{minutes:75},'2026-11-24T20:00:00+03:00');ok(r.s===200,'edit later');
r=await Sa.r('GET','/api/state',undefined,'2026-11-24T20:00:00+03:00');ok(r.j.lb.week.me.p===21,'edit uses last time '+r.j.lb.week.me.p);
// extra items
r=await M.r('POST','/api/items',{title:'درس الأربعاء',day:'2026-11-25'},'2026-11-24T12:00:00+03:00');ok(r.s===200&&r.j.id,'item add');const itm=r.j.id;
r=await M.r('POST','/api/items',{title:'قديم',day:'2026-11-20'},'2026-11-24T12:00:00+03:00');ok(r.s===400,'item in past rejected');
r=await M.r('POST','/api/items',{title:'',day:'2026-11-26'},'2026-11-24T12:00:00+03:00');ok(r.s===400,'item needs title');
r=await Sa.r('POST','/api/items/'+itm+'/answer',{yes:true},'2026-11-24T12:00:00+03:00');ok(r.s===400,'answer before day blocked');
r=await Sa.r('GET','/api/state',undefined,'2026-11-25T12:00:00+03:00');const before=r.j.lb.week.me.p;ok(r.j.items.some(x=>x.id===itm),'student sees item');
r=await Sa.r('POST','/api/items/'+itm+'/answer',{yes:'x'},'2026-11-25T12:00:00+03:00');ok(r.s===400,'answer must be bool');
r=await Sa.r('POST','/api/items/'+itm+'/answer',{yes:true},'2026-11-25T12:00:00+03:00');ok(r.s===200,'answer yes');
r=await Sa.r('GET','/api/state',undefined,'2026-11-25T12:00:00+03:00');ok(r.j.lb.week.me.p===before+5,'item +5 '+before+'→'+r.j.lb.week.me.p);ok(Object.keys(r.j.answers).length===1,'only own answers');
r=await Sa.r('POST','/api/items/'+itm+'/answer',{yes:true},'2026-11-26T12:00:00+03:00');ok(r.s===400,'answer after day blocked');
r=await Sa.r('POST','/api/items',{title:'x',day:'2026-11-29'});ok(r.s===403,'student cannot add item');
// notes: mentor writes, the student sees only his own
r=await M.r('POST','/api/students/'+ids['سعد']+'/notes',{text:'ملاحظة سرية'});ok(r.s===200&&r.j.id,'note add');const nid=r.j.id;
r=await M.r('POST','/api/students/'+ids['سعد']+'/notes',{text:'  '});ok(r.s===400,'empty note rejected');
r=await M.r('GET','/api/state');ok(r.j.notes[ids['سعد']][0].text==='ملاحظة سرية','note in mentor state');
r=await Sa.r('GET','/api/state');ok(r.j.notes[ids['سعد']][0].text==='ملاحظة سرية','student sees own note');
r=await S['باسل'].r('GET','/api/state');ok(!JSON.stringify(r.j).includes('ملاحظة سرية'),'other student does not see it');
r=await Sa.r('POST','/api/students/'+ids['سعد']+'/notes',{text:'x'});ok(r.s===403,'student cannot add note');
r=await M.r('DELETE','/api/notes/'+nid);ok(r.s===200,'note delete');
r=await M.r('DELETE','/api/items/'+itm);ok(r.s===200,'item delete');
// rest day change & holiday
r=await M.r('POST','/api/rest',{dow:5},'2026-11-23T12:00:00+03:00');ok(r.s===200,'rest change');
r=await M.r('POST','/api/holidays',{day:'2026-11-26'},'2026-11-23T12:00:00+03:00');ok(r.s===200,'holiday add');
r=await M.r('POST','/api/holidays',{day:'2026-02-31'});ok(r.s===400,'bad date');
r=await S['علي'].r('POST','/api/checkin',{minutes:60},'2026-11-26T12:00:00+03:00');ok(r.s===400,'holiday blocks checkin');
r=await M.r('DELETE','/api/holidays/2026-11-26');ok(r.s===200,'holiday remove');
// stage
r=await M.r('POST','/api/students/'+ids['علي']+'/stage',{level:2,stage:3},'2026-11-24T12:00:00+03:00');ok(r.s===200,'stage set');
r=await M.r('POST','/api/students/'+ids['علي']+'/stage',{level:4,stage:1});ok(r.s===400,'bad stage');
r=await A.r('POST','/api/checkin',{minutes:200},'2026-11-24T12:00:00+03:00');
r=await M.r('GET','/api/state',undefined,'2026-11-24T12:00:00+03:00');const rc=r.j.checkins[ids['علي']]['2026-11-24'];ok(rc&&rc.level===2&&rc.stage===3,'checkin snapshots stage');ok(r.j.checkins[ids['علي']]['2026-11-17'].level===1,'old unchanged');
// archive/restore/delete
r=await M.r('DELETE','/api/students/'+ids['ناصر']);ok(r.s===400,'cannot delete active');
r=await M.r('POST','/api/students/'+ids['ناصر']+'/archive');ok(r.s===200,'archive');
r=await S['ناصر'].r('GET','/api/state');ok(r.s===401,'archived session dead');
const X=new C('9.9.9.9');r=await X.r('POST','/api/login',{code:codes['ناصر']});ok(r.s===401&&r.j.error.includes('مؤرشف'),'archived login msg');
r=await M.r('POST','/api/students/'+ids['ناصر']+'/restore');r=await X.r('POST','/api/login',{code:codes['ناصر']});ok(r.s===200,'restore login');
r=await M.r('POST','/api/students/'+ids['ناصر']+'/archive');r=await M.r('DELETE','/api/students/'+ids['ناصر']);ok(r.s===200,'perm delete');
// new code revokes
r=await M.r('POST','/api/students/'+ids['فهد']+'/code');const nc=r.j.code;ok(/^[A-Z2-9]{8}$/.test(nc)&&nc!==codes['فهد'],'new code');
r=await S['فهد'].r('GET','/api/state');ok(r.s===401,'old session revoked');
const Y=new C('8.8.8.8');r=await Y.r('POST','/api/login',{code:codes['فهد']});ok(r.s===401,'old code dead');
// lockout
const L=new C('7.7.7.7');let last;for(let i=0;i<9;i++)last=await L.r('POST','/api/login',{code:'AAAAAAAA'},'2026-11-24T12:00:00+03:00');
ok(last.s===429,'lockout 429');r=await L.r('POST','/api/login',{code:'testmntr9'},'2026-11-24T12:05:00+03:00');ok(r.s===429,'locked even with right code');
r=await L.r('POST','/api/login',{code:'testmntr9'},'2026-11-24T12:20:00+03:00');ok(r.s===200,'unlock after window');
// csrf
const R=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'application/json','Origin':'http://evil.com'},body:'{"code":"x"}'});ok(R.status===403,'cross-origin blocked');
const R2=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'text/plain'},body:'{"code":"x"}'});ok(R2.status===415,'non-json blocked');
// logout
r=await M.r('POST','/api/logout');ok(r.s===200,'logout');r=await M.r('GET','/api/state');ok(r.s===401,'after logout');
// test-time header ignored without flag is covered by env; check sessions cookie flags
const H=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'TESTMNTR9'})});const ck=H.headers.get('set-cookie');ok(/HttpOnly/.test(ck)&&/SameSite=Lax/.test(ck),'cookie flags');
console.log('pass',pass,'fail',fail);
