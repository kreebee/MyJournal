# My Journal

A calm personal journal: routines, chores, gratitude and mood, food, sleep, cycle, money — with sign-in, cloud saving and phone alerts.

## What's in this folder

- `public/` — the website. **Upload the contents of this folder to GitHub.** Everything inside gets published.
  - `index.html` — the app
  - `config.example.js` — a template. **First time only:** rename it to `config.js` and fill in your Supabase details. Later updates never overwrite your real `config.js`.
  - `sw.js`, `manifest.webmanifest`, icons — install on a phone, work offline, show phone alerts
- `setup/` — keep these on your computer (no need to upload):
  - `SETUP-GUIDE.md` — step-by-step instructions (start here)
  - `supabase-setup.sql` — creates the private database and the privacy rules (RLS)
  - `push-cron-function.ts` — the small program that sends phone alerts (**re-paste into Supabase when it changes**)
  - `fix-permissions.sql` — run once if saving says *permission denied*
  - `USER-GUIDE.md` — a friendly how-to for the people you invite (the same content is inside the app under **Guide**)
  - `admin-queries.sql` — see who signed up, how much space is used
  - `make-keys.html` — double-click to make your alert keys (nothing is sent anywhere)

## Cloudflare Pages settings

- Build command: leave empty
- Build output directory: `public`
