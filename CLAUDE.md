# بناء (Binaa) — project notes for Claude Code

Owner: Arabic speaker in Saudi Arabia (Dammam, UTC+3). Talk to him in the language he writes in (usually Arabic); keep explanations simple, give step-by-step instructions for anything he must do by hand. All app UI is Arabic RTL. Do not push risky changes without testing locally first.

## What it is
Study-tracking app for ~12 adult students plus one mentor. Students log daily study; a leaderboard and streaks motivate them. Mentor follows everyone.

## Architecture
- `src/worker.js`: Cloudflare Worker, API under `/api/*`, D1 database (binding `DB`), serves `public/` via `ASSETS`.
- `src/core.js`: shared pure logic (Fajr cutoff, rest day, status, streak, points). Used by the Worker AND inlined into the client.
- `client/app.js`, `client/style.css`: client source. `python3 tools/build.py` builds `public/index.html` (commit the built file; Cloudflare only runs `npx wrangler deploy`).
- `client/demo.js` → `public/demo.html` (served at `/demo`, built by `tools/build.py` together with index.html): the SAME app.js with a fake in-browser backend (localStorage, fake data, no login; pick mentor or a student). For showing the mentor how it works. When you add or change an API route in worker.js, mirror it in `dApi` in demo.js.
- `tools/apitest.mjs`: API test suite (needs `wrangler dev --local --port 8787` and `.dev.vars`).
- Secrets (set in Cloudflare, never commit): `MENTOR_CODE`, `APP_SECRET`. Local `.dev.vars`: also `ALLOW_TEST_TIME=1` enables `X-Test-Now` header (and `?t=ISO` in the client) to fake the time.
- Deploy: push to `main` (Cloudflare Workers GitHub integration). Live: https://binaa.bus94leh.workers.dev/
- Tables are created automatically on first request (`SCHEMA` in worker.js). Add new columns with safe migrations.

## Rules (approved by the owner; keep them)
- Login: 8-char codes (alphabet without I,L,O,0,1), mentor issues them, shown once, stored as HMAC hash. IP lockout after 8 wrong tries (15 min).
- Attendance (التحضير) is what counts, not hours. Any registration (achieved, excuse, no excuse) keeps the streak; only a day with no registration gives 0 and breaks it.
- Points per registered day = result (achieved 10, not achieved 5 — excuse and no excuse are equal on purpose so nobody invents excuses) + early bonus by the LAST registration/edit time, Riyadh time (before 12:00 +4, before 18:00 +2, before midnight +1, after midnight/grace 0) + streak bonus min(streakDay-1, 6). Constants in `src/core.js`.
- Extra material (مادة إضافية): mentor adds title + date; on that day students answer "هل تم متابعة المادة المرسلة من قبل المشرف؟" yes/no; yes = +5, no effect on the streak.
- Leaderboard: students see only the top 5 WITH names plus their own rank; nobody else is visible. Computed on the server.
- يوم الاستدراك (weekly, default Saturday; formerly "rest day") and holiday dates are neutral: no registration, no streak break/increase. Week starts Sunday.
- Day ends at Fajr (Dammam, Umm al-Qura) + 2 hours. During Fajr→cutoff, registration counts for the previous day (grace for forgetful students).
- Only the mentor sets each student's daily goal and level/stage (3 levels x 3 stages), together in the student card in الإدارة. No global minimum goal anymore.
- Mentor notes per student: written by the mentor; each student sees only his own notes (latest on اليوم, all in a dialog).
- Archive instead of delete (restore; permanent delete needs two-step confirm and only for archived).
- Student tabs: اليوم / الأوائل / سجلي. Mentor tabs: نظرة سريعة (day/week toggle, counts only, no percentages) / متابعة طالب (with notes) / الإدارة.

## Still coming from the owner
- Changes to "متابعة طالب" (he will send them).
