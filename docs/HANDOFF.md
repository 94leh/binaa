# Binaa handoff: full project context

Written 2026-12-26 from the original design conversation. Read `CLAUDE.md` first (rules and architecture summary); this file adds the history, details and gotchas. Never put real secrets or login codes in this repo.

## 1. Who the owner is and how to work with him
- Arabic speaker, Saudi Arabia (Eastern Province, Dammam, UTC+3). Writes Arabic or English and alternates; reply in the language of his last message. He once complained when I answered in English to Arabic.
- Not a developer. Learning as he goes, wants to ship quickly. Give short step-by-step instructions for anything he must click (Cloudflare dashboard on an iPad, GitHub settings). Explain what you did in one or two sentences, no jargon.
- He also runs a small side business building websites for small shops (monthly fee model). A cafe demo site "Ethiopian" (brown/black, Arabic) is done: repo `94leh/ethiopian-cafe`, on Cloudflare Pages. Binaa is a separate personal project.
- He said clearly: do NOT start implementing a batch of requested changes until he says so. He sends requests in pieces. Ask him to confirm open questions first.

## 2. What Binaa ("بناء") is
Arabic-only (RTL) study-tracking web app for about 12 adult students and one mentor (المشرف). Students check in daily with study minutes; points, streaks and a top-5 leaderboard motivate them; the mentor sees everyone. The owner will show it to the mentor, so clarity and polish matter. Name "بناء" = building; visual motif is a 9-brick building (3 floors x 3 stages).

Live site: https://binaa.bus94leh.workers.dev/  (real app). `/demo` = v3 demo built from the same client code (`client/demo.js`: fake backend in the browser, data in localStorage, mentor/student picker, "تبديل المستخدم" bar, reset button). Not linked from the login page (owner's wish); he shares the link directly.

## 3. Infrastructure and deployment
- Repo: GitHub `94leh/binaa`, branch `main`. Cloudflare Workers GitHub integration builds on push with deploy command `npx wrangler deploy`. The built `public/index.html` is committed (build step is NOT run by Cloudflare).
- Worker name `binaa` (account subdomain `bus94leh.workers.dev`). D1 database name `binaa-db`, id `7974b511-af0d-49c5-847e-d7b83648d486`, binding `DB` (in `wrangler.jsonc`). Static assets binding `ASSETS`, `run_worker_first: true`.
- Secrets already set by the owner in Cloudflare (Settings, Variables and secrets, type Secret): `MENTOR_CODE` (mentor's login code, 8+ letters/numbers) and `APP_SECRET` (HMAC key for hashing student codes; changing it invalidates every student code). You do not have their values and should not need them.
- Without those secrets all `/api/*` return 503 with an Arabic setup message.
- Past incidents: (a) pushes were refused until the Claude GitHub App got repo access; (b) Cloudflare showed "project disconnected from Git account" after GitHub permission changes; fixed by re-granting the "Cloudflare Workers and Pages" GitHub app repo access at github.com/settings/installations. If builds stop after a push, check that first. (c) Stale-looking site is usually the browser cache or a build that has not finished.

## 4. Code layout
- `src/worker.js`: whole backend. Routes: `POST /api/login`, `POST /api/logout`, `GET /api/state`; student: `POST /api/checkin`, `POST /api/goal`; mentor: `POST /api/students`, `POST /api/students/:id/{code,archive,restore,stage}`, `DELETE /api/students/:id` (archived only), `POST /api/settings` (minGoal 15-180), `POST /api/rest` (dow), `POST /api/holidays`, `DELETE /api/holidays/:day`. Arabic error messages. Non-API requests go to `env.ASSETS.fetch` plus security headers (CSP allows inline script/style and Google Fonts).
- `src/core.js`: pure logic shared by Worker and client (`makeEngine(D)`): Fajr/dayKey/dayEnd, isRest, status, calc (points/streak), board, stageAt, missRun. In the client build, the block between `//#worker-only-start` and `//#worker-only-end` markers is stripped; the Worker sets `globalThis.adhan` from `src/vendor/adhan.js` (esbuild ESM bundle of adhan 4.4.6); the client inlines `client/vendor/adhan.umd.min.js`.
- `client/app.js` and `client/style.css`: UI source. `python3 tools/build.py` inlines CSS, adhan UMD, core.js and app.js into `public/index.html` (one self-contained page, Google Fonts IBM Plex Sans Arabic + Noto Kufi Arabic).
- (removed) `public/demo.html`: old v2 standalone demo; recoverable from git history if ever needed.
- `tools/apitest.mjs`: API test suite (about 71 checks). `/home/claude` scratch files like `uitest.js` (Playwright, 19 checks), `seed.mjs` were NOT committed; recreate if needed.
- Client state: global `D` (server snapshot), `E=makeEngine(D)`, `V` view state, `api()` helper (401 returns to login), `act()` runs a mutation then reloads state and re-renders. Auto refresh every 90 s only on tabs without forms (home/lb/me) and when no dialog/input is focused.

## 5. Data model (D1, tables auto-created in `ready()`/`SCHEMA`; no migration tool)
- `students(id, name, code_hash UNIQUE, goal, since, archived, goal_changed, created_at)`; `since` = day key of creation.
- `checkins(student_id, day, minutes, goal, level, stage, excuse_type, excuse, ts, PK(student_id,day))`: goal and stage are snapshotted at check-in time.
- `stage_log(student_id, from_day, level, stage)`: stage history; the row from creation is (1,1).
- `settings(key, value JSON)`: `minGoal` (default 30), `rest` (list of `{from,dow}` rules, default Saturday), `extra` (holiday dates).
- `sessions(token_hash, role, student_id, expires)`; `attempts(key=ip, count, first_at, locked_until)`.
- Adding columns later: use `ALTER TABLE ... ADD COLUMN` guarded (the schema runner only does CREATE IF NOT EXISTS).

## 6. Auth and security design
- Login codes: 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (rejection sampling), shown to the mentor once (grouped XXXX-XXXX with a copy button), stored as HMAC-SHA256 with `APP_SECRET`. Input is normalized (uppercase, strip non-alphanumerics). Mentor code is the `MENTOR_CODE` secret (constant-time compare, 8-40 chars).
- Sessions: random 32-byte token, SHA-256 stored, cookie `binaa_s` HttpOnly, SameSite=Lax, Secure on https, 30 days. New code or archive deletes that student's sessions.
- Lockout: per IP, 8 wrong attempts in 15 minutes locks 15 minutes (even for the right code).
- CSRF: non-GET needs `Content-Type: application/json` and matching Origin. Body max 10 KB.
- Privacy: student snapshot contains only their own student row/checkins/stages; leaderboard is computed server-side and returns only top 5 names plus the student's own rank/points/streak/total (no ids). Mentor snapshot has everything but never code hashes.
- Test-time override: `X-Test-Now` header (ms or ISO) honored only if `ALLOW_TEST_TIME=1` (local `.dev.vars`); the client supports `?t=ISO` which sends it. Never set that var in production.

## 7. Business rules (all approved by the owner)
- Day boundary: day ends at Fajr (Dammam 26.4207N 50.0888E, Umm al-Qura method) + 2 hours. Between Fajr and that cutoff, a check-in counts for the previous day (grace for people who forgot; "not for studying"). `dayKey(ms)` = previous civil day if before cutoff. Riyadh = UTC+3 (no DST). Verified: 2026-11-18 Fajr 04:38, cutoff 06:38, independent of device timezone.
- Status per day: future / na (before `since`) / rest / ok (minutes >= goal) / ex (below goal with excuse) / no (below goal, no excuse) / miss (no record on a closed day) / open (today, not yet recorded).
- Streak and points (`calc`): iterate from `since` to today, skip rest/open/na; ok => streak+1, points = 10 + min(streak-1, 13) + min(8, floor(minutes/30)); anything else (excuse, no excuse, miss) resets streak to 0 with 0 points. An excuse is info for the mentor only and does NOT save the streak.
- Rest day (default Saturday, `dow` 6) is neutral: no registration, no streak break or gain. Mentor can change the weekday (applies from today forward, history untouched) and add holiday dates. Week starts Sunday.
- Leaderboard: week (from Sunday) and month; ranked by points, then streak, then name; only players with points > 0 appear in the top 5; students see their own rank if outside it; nobody else visible.
- Goal: minimum default 30 min (mentor can set the global minimum 15-180); effective goal = max(student goal, minimum); student currently may change own goal once per 7 days (PENDING: to be removed, see section 8). Max goal 720.
- Stage: 3 levels x 3 stages set only by the mentor; takes effect from the day it is set.
- Archive instead of delete: archived students cannot log in and vanish from lists; restore possible; permanent delete only for archived with a two-step confirm.
- The old rule "14 days in the same stage" was removed at the owner's request.

## 8. UI map
- Student tabs: اليوم (greeting, countdown to end of registration, grace banner, goal card, check-in form أنجزت/لم أنجز + hours/minutes + excuse choice بدون عذر/لدي عذر, points tiles, building card), الأوائل (week/month toggle, top 5, own rank), سجلي (5-week calendar, streak/best/total, badges 7/14/30 days, day detail dialog).
- Mentor tabs: نظرة سريعة (30-day strip per student, summary tiles, sort buttons, students flagged after 2+ misses), متابعة طالب (student select, presets 7/30/60/month + custom range, stage setter, stats tiles, SVG bar chart vs goal line, stage change list, CSV export with BOM, table), الإدارة (student table with new code/archive, add student, rest day select, min goal, holidays, archived list).
- Design: dark-mode tokens, mobile-first bottom tab bar, a toast, a `<dialog>`. Add-student form now has visible labels (name, daily goal in minutes) with an explanation line.

## 8b. v3 redesign (branch `redesign-v3`, 2026-12-26) — supersedes parts of sections 4, 5, 7, 8 and 9
Built from the owner's detailed request (he delegated the points design: "شوف افضل طريقة").
- Points now reward attendance (التحضير), not minutes: result 10 achieved / 5 not achieved (excuse and no excuse equal, owner's choice so nobody fakes excuses) + early bonus by the LAST registration/edit time `ts` (+4 before 12:00, +2 before 18:00, +1 before midnight, 0 in the after-midnight grace; the owner explicitly wants an evening edit to count as an evening registration) + streak min(day-1,6). Excuse/no-excuse KEEP the streak; only a missing registration breaks it (this reverses the old "excuse breaks the streak" rule, at the owner's request). Recomputed on read, so history is recalculated with the new rules.
- New tables: `items` (mentor's extra material: title + day), `item_answers` (yes/no per student, answer only on that day, yes = +5, not linked to streak), `notes` (mentor notes per student; the student sees his own, latest one on اليوم). `MIGRATIONS` array exists for future guarded ALTERs (currently empty).
- New routes: `POST /api/students/:id/plan` {name, goal, level, stage} (one save for all), `POST/DELETE /api/students/:id/notes`, `DELETE /api/notes/:id`, `POST /api/items`, `DELETE /api/items/:id`, student `POST /api/items/:id/answer` {yes}. Removed: student `POST /api/goal`, `POST /api/settings` (global minimum goal is gone; goal 5-720 per student; add student needs only a name, default goal 60).
- "يوم الراحة" renamed "يوم الاستدراك" everywhere (behaviour unchanged: neutral, no registration). Holidays show as "إجازة".
- UI: student form hides hours/minutes for "لم أنجز" (bug fixed); no "موضعك الحالي" text (building card kept); goal is read-only for students. Mentor overview rebuilt: يوم/أسبوع toggle with prev/next, four counts (أنجزوا / بعذر / بلا عذر / لم يسجّلوا), then students grouped by status (day) or 7 coloured dots per student (week). No percentages. الإدارة: collapsible student cards (name, goal, level, stage together + new code + archive), extra-material section, rest/holiday section, add student and archived list at the bottom. Notes live in متابعة طالب.
- Status colours everywhere: achieved green, excuse blue, no excuse orange, not registered red, rest grey.

## 9. Owner requests before v3 (now implemented in 8b, kept for history)
His exact wishes, in order:
1. Student must not edit the minimum daily goal. The mentor agrees it with the student, sets it per student and it stays fixed; to change it the student asks the mentor. (Remove the student's "تعديل" button/modal and the 7-day rule; keep mentor editing.)
2. In the check-in form remove the words "موضعك الحالي" and its comment; level/stage is the mentor's business only. (Open: also remove the building card and "موضعك" rows on اليوم/سجلي, or keep display only?)
3. Bug: when the student picks "لم أنجز", the hours/minutes fields must disappear (not applicable); they show only when "أنجزت" is chosen.
4. New feature "تحضير": the mentor can add a required item (e.g. a mandatory subject everyone must go through, with prep on Wednesday). Students answer the question "هل تم متابعة المادة المرسلة من قبل المشرف؟". Open questions already asked: yes/no only or title+link; effect on points/streak (suggestion: none, tracking only); does it show only on its date or until answered; can the mentor see who followed.
5. Rename "يوم الراحة" to "يوم الاستدراك" everywhere. (Open: is behavior the same, neutral, no registration? Rename holiday days too?)
6. Redesign الإدارة to be clear and simple: it feels random. Per-student card where the mentor edits that student's daily goal, level and stage together. Simplify the rest-day and holiday settings ("a bit messy"). Put archive and add-student sections alone at the very bottom. Adding a student should need only a name; goal and stage are edited afterwards in the per-student card. (Open: remove the global minimum-goal setting? I suggested yes.)
7. Still coming from him: changes to نظرة سريعة and متابعة طالب, which he will send separately after he understands them properly from the mentor. Do not guess these.
He was asked the open questions and may answer "على راحتك" (use your suggestions).

## 10. How to test locally
1. `npm install` (wrangler, esbuild, adhan are dev deps), create `.dev.vars`: `MENTOR_CODE=TESTMNTR9`, `APP_SECRET=any-long-string`, `ALLOW_TEST_TIME=1`.
2. `npx wrangler dev --local --port 8787` (local D1 state in `.wrangler/`; delete `.wrangler/state` to reset). First start can take 10-30 s; the "Unable to fetch Request.cf" warning is harmless.
3. `python3 tools/build.py` after editing `client/` or `src/core.js`; `node tools/apitest.mjs`. Note: the test creates its own students and expects a fresh DB; one expectation (month points 13+13+12+13) already corrected.
4. Playwright is a good fit for the UI (phone viewport 390x844, locale ar-SA). Check horizontal overflow and Arabic text.
5. Before pushing: test a different device timezone for the Fajr logic, and check the dry run `npx wrangler deploy --dry-run`.
6. Remember pushing to `main` deploys to the real site that the mentor/students will use. Prefer a branch and tell the owner what changed in plain language.

## 11. Gotchas
- Core logic runs both server and client: any change in `src/core.js` must keep both builds working (rebuild `public/index.html`).
- Points and streaks are computed on read from checkins, so changing rules changes history retroactively. Warn the owner if you do that.
- Goal snapshots live in each checkin (`goal`), so changing a student's goal does not rewrite past days, but the engine uses `max(goal, minGoal)` for the current effective goal.
- No email/phone data is stored; names only. Keep it that way.
