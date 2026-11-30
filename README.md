# بناء (Binaa)

Study-tracking app: Cloudflare Worker (`src/worker.js`) + D1 database + static client (`public/index.html`).

- Shared rules (Fajr cutoff, points, streaks): `src/core.js`
- Client source: `client/`; rebuild the page with `python3 tools/build.py` (writes `public/index.html`, commit it)
- Required secrets (Cloudflare → Worker → Settings → Variables and secrets): `MENTOR_CODE` (8+ letters/numbers), `APP_SECRET` (long random string)
- D1 binding `DB` (see `wrangler.jsonc`); tables are created automatically on first request.
- Local dev: create `.dev.vars` with `MENTOR_CODE`, `APP_SECRET`, `ALLOW_TEST_TIME=1`, then `npx wrangler dev --local`.
