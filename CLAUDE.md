# بناء (Binaa) — project notes for Claude Code

Owner: Arabic speaker in Saudi Arabia (Dammam, UTC+3). Talk to him in the language he writes in (usually Arabic); keep explanations simple, give step-by-step instructions for anything he must do by hand. All app UI is Arabic RTL. Do not push risky changes without testing locally first.

## What it is
Study-tracking app for ~12 adult students plus one mentor. Students log daily study; a leaderboard and streaks motivate them. Mentor follows everyone.

## Architecture
- `src/worker.js`: Cloudflare Worker, API under `/api/*`, D1 database (binding `DB`), serves `public/` via `ASSETS`.
- `src/core.js`: shared pure logic (Fajr cutoff, rest day, status, streak, points). Used by the Worker AND inlined into the client.
- `client/app.js`, `client/style.css`: client source. `python3 tools/build.py` builds `public/index.html` (commit the built file; Cloudflare only runs `npx wrangler deploy`).
- `public/demo.html`: standalone fake-data demo at `/demo` (localStorage only, old v2 client). Not connected to the backend.
- `tools/apitest.mjs`: API test suite (needs `wrangler dev --local --port 8787` and `.dev.vars`).
- Secrets (set in Cloudflare, never commit): `MENTOR_CODE`, `APP_SECRET`. Local `.dev.vars`: also `ALLOW_TEST_TIME=1` enables `X-Test-Now` header (and `?t=ISO` in the client) to fake the time.
- Deploy: push to `main` (Cloudflare Workers GitHub integration). Live: https://binaa.bus94leh.workers.dev/
- Tables are created automatically on first request (`SCHEMA` in worker.js). Add new columns with safe migrations.

## Rules (approved by the owner; keep them)
- Login: 8-char codes (alphabet without I,L,O,0,1), mentor issues them, shown once, stored as HMAC hash. IP lockout after 8 wrong tries (15 min).
- Excuse still breaks the streak (the excuse text is only info for the mentor).
- Leaderboard: students see only the top 5 WITH names plus their own rank; nobody else is visible. Computed on the server.
- Rest day (default Saturday) is neutral: no registration, no streak break/increase. Mentor can change it and add holiday dates. Week starts Sunday.
- Day ends at Fajr (Dammam, Umm al-Qura) + 2 hours. During Fajr→cutoff, registration counts for the previous day (grace for forgetful students).
- Points: 10 base + min(streakDay-1, 13) + min(8, floor(minutes/30)); only achieved days score; miss/excuse resets the streak.
- Mentor sets each student's level/stage (3 levels x 3 stages); students never choose.
- Archive instead of delete (restore; permanent delete needs two-step confirm and only for archived).
- Student tabs: اليوم / الأوائل / سجلي. Mentor tabs: نظرة سريعة / متابعة طالب / الإدارة.

## Pending change requests (owner has NOT yet confirmed final details; ask before building)
1. Student can no longer edit their daily goal; the mentor sets it per student (student asks mentor to change). Remove the student "تعديل" goal button and the once-per-7-days rule.
2. Remove "موضعك الحالي" text/comment from the registration form (stage is mentor business).
3. Bug: when the student picks "لم أنجز", hide the hours/minutes fields; show them only for "أنجزت".
4. Rename "يوم الراحة" to "يوم الاستدراك" (open: does behavior stay the same?).
5. Redesign الإدارة: per-student card with goal + level + stage editable together; simpler rest-day/holiday settings; adding a student needs only a name (goal/stage edited afterwards); archive and add-student sections at the very bottom. Open: remove the global minimum-goal setting?
6. New "تحضير" feature: mentor adds a required material with a date (e.g. Wednesday); students answer "هل تابعت المادة المرسلة من المشرف؟". Open: yes/no only or title+link, effect on points/streak (suggested: none), mentor view of who followed.
7. Still coming from owner: changes to "نظرة سريعة" and "متابعة طالب".
