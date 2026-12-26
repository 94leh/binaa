import * as adhan from './vendor/adhan.js';
globalThis.adhan = adhan;
import { addDays, diffDays, dayKey, makeEngine } from './core.js';

/* ================= أدوات ================= */
const enc = new TextEncoder();
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // بلا حروف متشابهة: I L O 0 1
const SESSION_DAYS = 30, LOCK_MAX = 8, LOCK_WINDOW = 15 * 60e3;
const HEX = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async s => HEX(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return HEX(await crypto.subtle.sign('HMAC', k, enc.encode(s)));
}
function randCode() {
  let out = '';
  while (out.length < 8) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    for (const x of b) { if (x < 248 && out.length < 8) out += ALPHA[x % 31]; }
  }
  return out;
}
const randToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
const normCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function safeEq(a, b) {
  const x = enc.encode(a), y = enc.encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC, ...extra } });
class HttpErr extends Error { constructor(s, m) { super(m); this.status = s } }
const bad = (m, s = 400) => { throw new HttpErr(s, m) };
const nowMs = (req, env) => {
  if (env.ALLOW_TEST_TIME === '1') { const t = req.headers.get('X-Test-Now'); if (t) { const v = /^\d+$/.test(t) ? +t : Date.parse(t); if (v) return v } }
  return Date.now();
};
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const intIn = (v, lo, hi, msg) => { const n = typeof v === 'string' && /^\d+$/.test(v) ? +v : v; if (!Number.isInteger(n) || n < lo || n > hi) bad(msg); return n };
const GOAL_MIN = 5, GOAL_MAX = 720;
const cleanName = v => { const n = String(v ?? '').trim(); if (!n || n.length > 30) bad('اكتب اسم الطالب (حتى 30 حرفًا).'); return n };

/* ================= قاعدة البيانات ================= */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY, name TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, goal INTEGER NOT NULL, since TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, goal_changed TEXT, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS checkins(student_id TEXT NOT NULL, day TEXT NOT NULL, minutes INTEGER NOT NULL, goal INTEGER NOT NULL, level INTEGER NOT NULL, stage INTEGER NOT NULL, excuse_type TEXT, excuse TEXT, ts INTEGER NOT NULL, PRIMARY KEY(student_id, day))`,
  `CREATE TABLE IF NOT EXISTS stage_log(student_id TEXT NOT NULL, from_day TEXT NOT NULL, level INTEGER NOT NULL, stage INTEGER NOT NULL, PRIMARY KEY(student_id, from_day))`,
  `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, role TEXT NOT NULL, student_id TEXT, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, first_at INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, day TEXT NOT NULL, title TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS item_answers(item_id TEXT NOT NULL, student_id TEXT NOT NULL, answer INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(item_id, student_id))`,
  `CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY, student_id TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)`,
];
/* أعمدة أُضيفت لاحقًا: تُضاف مرة واحدة، والخطأ «موجود مسبقًا» يُتجاهل */
const MIGRATIONS = [`ALTER TABLE checkins ADD COLUMN first_ts INTEGER`];
let _ready = null;
async function setup(env) {
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  for (const m of MIGRATIONS) { try { await env.DB.prepare(m).run() } catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e } }
}
const ready = env => _ready || (_ready = setup(env).catch(e => { _ready = null; throw e }));

async function loadData(env, withNotes) {
  const [st, ck, sl, se, it, an, nt] = await env.DB.batch([
    env.DB.prepare('SELECT id,name,goal,since,archived FROM students ORDER BY created_at, id'),
    env.DB.prepare('SELECT student_id,day,minutes,goal,level,stage,excuse_type,excuse,ts,first_ts FROM checkins'),
    env.DB.prepare('SELECT student_id,from_day,level,stage FROM stage_log ORDER BY from_day'),
    env.DB.prepare('SELECT key,value FROM settings'),
    env.DB.prepare('SELECT id,day,title FROM items ORDER BY day, created_at'),
    env.DB.prepare('SELECT item_id,student_id,answer FROM item_answers'),
    env.DB.prepare(withNotes ? 'SELECT id,student_id,text,created_at FROM notes ORDER BY created_at DESC' : 'SELECT 1 WHERE 0'),
  ]);
  const cfg = { rest: [{ from: '0000-00-00', dow: 6 }], extra: [] };
  for (const r of se.results) { if (r.key === 'rest' || r.key === 'extra') try { cfg[r.key] = JSON.parse(r.value) } catch { } }
  const D = { cfg, students: st.results.map(s => ({ id: s.id, name: s.name, goal: s.goal, since: s.since, archived: !!s.archived })), checkins: {}, stages: {}, items: it.results.map(x => ({ id: x.id, day: x.day, title: x.title })), answers: {}, notes: {} };
  for (const r of ck.results) (D.checkins[r.student_id] ||= {})[r.day] = { minutes: r.minutes, goal: r.goal, level: r.level, stage: r.stage, excuseType: r.excuse_type, excuse: r.excuse || '', first: r.first_ts || r.ts, at: r.ts };
  for (const r of sl.results) (D.stages[r.student_id] ||= []).push({ from: r.from_day, l: r.level, s: r.stage });
  for (const r of an.results) (D.answers[r.student_id] ||= {})[r.item_id] = r.answer;
  for (const r of nt.results) (D.notes[r.student_id] ||= []).push({ id: r.id, text: r.text, at: r.created_at });
  return D;
}
const setSetting = (env, k, v) => env.DB.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, JSON.stringify(v));

/* ================= الجلسات والدخول ================= */
const cookieOf = (req, n) => { const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|; )' + n + '=([^;]+)')); return m ? m[1] : null };
const setCookie = (req, v, maxAge) => `binaa_s=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
async function auth(req, env, t) {
  const tok = cookieOf(req, 'binaa_s'); if (!tok) return null;
  const h = await sha256(tok);
  const s = await env.DB.prepare('SELECT role,student_id,expires FROM sessions WHERE token_hash=?').bind(h).first();
  if (!s || s.expires < t) return null;
  if (s.role === 'student') {
    const st = await env.DB.prepare('SELECT archived FROM students WHERE id=?').bind(s.student_id).first();
    if (!st || st.archived) return null;
  }
  return { role: s.role, sid: s.student_id, hash: h };
}
async function login(req, env, t, body) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local', key = 'ip:' + ip;
  let a = await env.DB.prepare('SELECT count,first_at,locked_until FROM attempts WHERE key=?').bind(key).first();
  if (a && a.locked_until > t) bad('محاولات كثيرة خاطئة. انتظر ' + Math.ceil((a.locked_until - t) / 60e3) + ' دقيقة ثم حاول مرة أخرى.', 429);
  const code = normCode(body.code);
  let role = null, sid = null, archived = false;
  if (code.length >= 8 && code.length <= 40) {
    if (safeEq(code, normCode(env.MENTOR_CODE))) role = 'mentor';
    else {
      const h = await hmac(env.APP_SECRET, code);
      const s = await env.DB.prepare('SELECT id,archived FROM students WHERE code_hash=?').bind(h).first();
      if (s) { if (s.archived) archived = true; else { role = 'student'; sid = s.id } }
    }
  }
  if (!role) {
    const fresh = !a || t - a.first_at > LOCK_WINDOW, count = fresh ? 1 : a.count + 1;
    await env.DB.prepare('INSERT INTO attempts(key,count,first_at,locked_until) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count, first_at=excluded.first_at, locked_until=excluded.locked_until')
      .bind(key, count, fresh ? t : a.first_at, count >= LOCK_MAX ? t + LOCK_WINDOW : 0).run();
    if (archived) bad('هذا الحساب مؤرشف. تواصل مع المشرف.', 401);
    bad(count >= LOCK_MAX ? 'محاولات كثيرة خاطئة. انتظر 15 دقيقة ثم حاول مرة أخرى.' : 'الرمز غير صحيح. تأكد من الحروف والأرقام أو اطلب رمزًا جديدًا من المشرف.', count >= LOCK_MAX ? 429 : 401);
  }
  const tok = randToken();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE key=?').bind(key),
    env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(t),
    env.DB.prepare('INSERT INTO sessions(token_hash,role,student_id,expires) VALUES(?,?,?,?)').bind(await sha256(tok), role, sid, t + SESSION_DAYS * 864e5),
  ]);
  return json({ ok: true, role }, 200, { 'Set-Cookie': setCookie(req, tok, SESSION_DAYS * 86400) });
}

/* ================= اللقطة (ما يراه كل مستخدم) ================= */
function lbFor(E, today, sid) {
  const out = {};
  for (const p of ['week', 'month']) {
    const rows = E.board(p, today), top = rows.filter(r => r.p > 0).slice(0, 5), me = rows.find(r => r.s.id === sid);
    out[p] = {
      top: top.map(r => ({ name: r.s.name, p: r.p, cur: r.cur, rank: r.rank, me: r.s.id === sid })),
      me: me ? { rank: me.rank, p: me.p, cur: me.cur, total: rows.length } : null,
    };
  }
  return out;
}
async function snapshot(env, au, t) {
  const D = await loadData(env, au.role === 'mentor'), today = dayKey(t), E = makeEngine(D);
  if (au.role === 'mentor') return { role: 'mentor', now: t, today, cfg: D.cfg, students: D.students, checkins: D.checkins, stages: D.stages, items: D.items, answers: D.answers, notes: D.notes };
  const me = D.students.find(s => s.id === au.sid);
  return {
    role: 'student', now: t, today, cfg: D.cfg, students: [me],
    checkins: { [me.id]: D.checkins[me.id] || {} }, stages: { [me.id]: D.stages[me.id] || [] },
    items: D.items.filter(x => x.day >= me.since), answers: { [me.id]: D.answers[me.id] || {} },
    lb: lbFor(E, today, me.id),
  };
}

/* ================= الإجراءات ================= */
async function answerItem(env, au, t, id, b) {
  const D = await loadData(env), today = dayKey(t), x = D.items.find(i => i.id === id);
  if (!x) bad('المادة غير موجودة.', 404);
  if (x.day !== today) bad(x.day > today ? 'لم يحن موعد هذه المادة بعد.' : 'انتهى وقت الإجابة على هذه المادة.');
  if (typeof b.yes !== 'boolean') bad('اختر: نعم أو لا.');
  await env.DB.prepare('INSERT INTO item_answers(item_id,student_id,answer,ts) VALUES(?,?,?,?) ON CONFLICT(item_id,student_id) DO UPDATE SET answer=excluded.answer, ts=excluded.ts')
    .bind(id, au.sid, b.yes ? 1 : 0, t).run();
}
async function checkin(env, au, t, b) {
  const D = await loadData(env), E = makeEngine(D), today = dayKey(t), s = E.stu(au.sid);
  if (E.isRest(today)) bad('اليوم ' + (E.isHoliday(today) ? 'إجازة' : 'يوم استدراك') + ' ولا يوجد تسجيل.');
  const minutes = intIn(b.minutes, 0, 960, 'الوقت يجب أن يكون بين 0 و16 ساعة.');
  const ok = minutes >= s.goal;
  let et = null, ex = '';
  if (!ok) {
    et = b.excuseType;
    if (et !== 'none' && et !== 'excuse') bad('اختر: بدون عذر، أو لدي عذر.');
    if (et === 'excuse') { ex = String(b.excuse ?? '').trim().slice(0, 200); if (!ex) bad('اكتب عذرك في الخانة.') }
  }
  const q = E.stageAt(s.id, today);
  /* first_ts = وقت أول تسجيل لهذا اليوم (لنقاط التبكير)، ولا يتغيّر عند التعديل */
  await env.DB.prepare('INSERT INTO checkins(student_id,day,minutes,goal,level,stage,excuse_type,excuse,ts,first_ts) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(student_id,day) DO UPDATE SET minutes=excluded.minutes, goal=excluded.goal, level=excluded.level, stage=excluded.stage, excuse_type=excluded.excuse_type, excuse=excluded.excuse, ts=excluded.ts, first_ts=COALESCE(checkins.first_ts, checkins.ts)')
    .bind(s.id, today, minutes, s.goal, q.l, q.s, et, ex, t, t).run();
}
async function newStudentCode(env) {
  for (let i = 0; i < 10; i++) {
    const code = randCode(), h = await hmac(env.APP_SECRET, code);
    if (!(await env.DB.prepare('SELECT 1 x FROM students WHERE code_hash=?').bind(h).first()) && !safeEq(code, normCode(env.MENTOR_CODE))) return { code, h };
  }
  throw new Error('code');
}
const ID = /^[0-9a-f]{12}$/;
async function mentor(env, req, t, method, path, b) {
  const today = dayKey(t);
  const D = await loadData(env);
  let m;
  const goalOf = v => intIn(v, GOAL_MIN, GOAL_MAX, 'الإنجاز اليومي بين ' + GOAL_MIN + ' دقائق و12 ساعة.');
  if (method === 'POST' && path === '/api/students') {
    const name = cleanName(b.name);
    const goal = b.goal === undefined ? 60 : goalOf(b.goal);
    const id = HEX(crypto.getRandomValues(new Uint8Array(6))), { code, h } = await newStudentCode(env);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO students(id,name,code_hash,goal,since,archived,goal_changed,created_at) VALUES(?,?,?,?,?,0,NULL,?)').bind(id, name, h, goal, today, t),
      env.DB.prepare('INSERT INTO stage_log(student_id,from_day,level,stage) VALUES(?,?,1,1)').bind(id, today),
    ]);
    return { id, code };
  }
  if (method === 'POST' && path === '/api/items') {
    const title = String(b.title ?? '').trim();
    if (!title || title.length > 80) bad('اكتب اسم المادة (حتى 80 حرفًا).');
    if (!isDate(b.day) || diffDays(b.day, today) < 0 || diffDays(b.day, today) > 400) bad('اختر تاريخًا من اليوم فصاعدًا.');
    const id = HEX(crypto.getRandomValues(new Uint8Array(6)));
    await env.DB.prepare('INSERT INTO items(id,day,title,created_at) VALUES(?,?,?,?)').bind(id, b.day, title, t).run();
    return { id };
  }
  if (method === 'DELETE' && (m = path.match(/^\/api\/items\/([0-9a-f]{12})$/))) {
    await env.DB.batch([env.DB.prepare('DELETE FROM item_answers WHERE item_id=?').bind(m[1]), env.DB.prepare('DELETE FROM items WHERE id=?').bind(m[1])]);
    return {};
  }
  if (method === 'DELETE' && (m = path.match(/^\/api\/notes\/([0-9a-f]{12})$/))) {
    await env.DB.prepare('DELETE FROM notes WHERE id=?').bind(m[1]).run(); return {};
  }
  if (method === 'POST' && path === '/api/rest') {
    const d = intIn(b.dow, 0, 6, 'اليوم غير صحيح.');
    const rest = D.cfg.rest.filter(r => r.from !== today).concat([{ from: today, dow: d }]).sort((x, y) => x.from < y.from ? -1 : 1);
    await setSetting(env, 'rest', rest).run(); return {};
  }
  if (method === 'POST' && path === '/api/holidays') {
    if (!isDate(b.day) || Math.abs(diffDays(b.day, today)) > 800) bad('التاريخ غير صحيح.');
    const extra = [...new Set([...D.cfg.extra, b.day])].sort();
    await setSetting(env, 'extra', extra).run(); return {};
  }
  if (method === 'DELETE' && (m = path.match(/^\/api\/holidays\/(\d{4}-\d{2}-\d{2})$/))) {
    await setSetting(env, 'extra', D.cfg.extra.filter(x => x !== m[1])).run(); return {};
  }
  m = path.match(/^\/api\/students\/([0-9a-f]{12})(?:\/(code|archive|restore|stage|plan|notes))?$/);
  if (m) {
    const id = m[1], act = m[2], s = D.students.find(x => x.id === id);
    if (!s) bad('الطالب غير موجود.', 404);
    if (method === 'POST' && act === 'code') {
      const { code, h } = await newStudentCode(env);
      await env.DB.batch([env.DB.prepare('UPDATE students SET code_hash=? WHERE id=?').bind(h, id), env.DB.prepare('DELETE FROM sessions WHERE student_id=?').bind(id)]);
      return { code };
    }
    if (method === 'POST' && act === 'archive') {
      await env.DB.batch([env.DB.prepare('UPDATE students SET archived=1 WHERE id=?').bind(id), env.DB.prepare('DELETE FROM sessions WHERE student_id=?').bind(id)]); return {};
    }
    if (method === 'POST' && act === 'restore') { await env.DB.prepare('UPDATE students SET archived=0 WHERE id=?').bind(id).run(); return {} }
    if (method === 'POST' && act === 'stage') {
      const l = intIn(b.level, 1, 3, 'المستوى غير صحيح.'), st = intIn(b.stage, 1, 3, 'المرحلة غير صحيحة.');
      await env.DB.prepare('INSERT INTO stage_log(student_id,from_day,level,stage) VALUES(?,?,?,?) ON CONFLICT(student_id,from_day) DO UPDATE SET level=excluded.level, stage=excluded.stage').bind(id, today, l, st).run(); return {};
    }
    /* تعديل بيانات الطالب معًا: الاسم والإنجاز اليومي والمستوى والمرحلة */
    if (method === 'POST' && act === 'plan') {
      const name = cleanName(b.name), goal = goalOf(b.goal);
      const l = intIn(b.level, 1, 3, 'المستوى غير صحيح.'), st = intIn(b.stage, 1, 3, 'المرحلة غير صحيحة.');
      const q = makeEngine(D).stageAt(id, today), ops = [env.DB.prepare('UPDATE students SET name=?, goal=? WHERE id=?').bind(name, goal, id)];
      if (q.l !== l || q.s !== st) ops.push(env.DB.prepare('INSERT INTO stage_log(student_id,from_day,level,stage) VALUES(?,?,?,?) ON CONFLICT(student_id,from_day) DO UPDATE SET level=excluded.level, stage=excluded.stage').bind(id, today, l, st));
      await env.DB.batch(ops); return {};
    }
    if (method === 'POST' && act === 'notes') {
      const text = String(b.text ?? '').trim();
      if (!text || text.length > 600) bad('اكتب الملاحظة (حتى 600 حرف).');
      const nid = HEX(crypto.getRandomValues(new Uint8Array(6)));
      await env.DB.prepare('INSERT INTO notes(id,student_id,text,created_at) VALUES(?,?,?,?)').bind(nid, id, text, t).run();
      return { id: nid };
    }
    if (method === 'DELETE' && !act) {
      if (!s.archived) bad('يجب أرشفة الطالب أولًا قبل الحذف النهائي.');
      await env.DB.batch(['checkins', 'stage_log', 'sessions', 'notes', 'item_answers'].map(tb => env.DB.prepare(`DELETE FROM ${tb} WHERE student_id=?`).bind(id)).concat([env.DB.prepare('DELETE FROM students WHERE id=?').bind(id)]));
      return {};
    }
  }
  bad('غير موجود.', 404);
}

/* ================= المسار الرئيسي ================= */
async function api(req, env, url) {
  if (!env.APP_SECRET || !env.MENTOR_CODE || normCode(env.MENTOR_CODE).length < 8) return json({ error: 'الخادم غير مهيأ بعد: أضف المتغيرين السريين MENTOR_CODE وAPP_SECRET.' }, 503);
  await ready(env);
  const t = nowMs(req, env), method = req.method, path = url.pathname;
  let body = {};
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) bad('طلب غير مسموح.', 403);
    if (!(req.headers.get('Content-Type') || '').includes('application/json')) bad('طلب غير صحيح.', 415);
    const txt = await req.text(); if (txt.length > 10000) bad('الطلب كبير.', 413);
    try { body = txt ? JSON.parse(txt) : {} } catch { bad('طلب غير صحيح.') }
    if (body === null || typeof body !== 'object' || Array.isArray(body)) bad('طلب غير صحيح.');
  }
  if (method === 'POST' && path === '/api/login') return login(req, env, t, body);
  const au = await auth(req, env, t);
  if (path === '/api/logout' && method === 'POST') {
    if (au) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(au.hash).run();
    return json({ ok: true }, 200, { 'Set-Cookie': setCookie(req, '', 0) });
  }
  if (!au) return json({ error: 'انتهت الجلسة. سجّل الدخول من جديد.' }, 401);
  if (method === 'GET' && path === '/api/state') return json(await snapshot(env, au, t));
  if (au.role === 'student') {
    if (method === 'POST' && path === '/api/checkin') { await checkin(env, au, t, body); return json({ ok: true }) }
    let im;
    if (method === 'POST' && (im = path.match(/^\/api\/items\/([0-9a-f]{12})\/answer$/))) { await answerItem(env, au, t, im[1], body); return json({ ok: true }) }
    return json({ error: 'غير مسموح.' }, 403);
  }
  return json({ ok: true, ...(await mentor(env, req, t, method, path, body)) });
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url) }
      catch (e) {
        if (e instanceof HttpErr) return json({ error: e.message }, e.status);
        console.error(e); return json({ error: 'حدث خطأ في الخادم. حاول مرة أخرى.' }, 500);
      }
    }
    const r = await env.ASSETS.fetch(req), h = new Headers(r.headers);
    for (const k in SEC) h.set(k, SEC[k]);
    if ((h.get('Content-Type') || '').includes('text/html')) h.set('Cache-Control', 'no-cache');
    return new Response(r.body, { status: r.status, headers: h });
  },
};
