# My Journal — Setup Guide

You will connect four free things. Take it one part at a time; each part ends with a check so you know it worked.

| Part | What | Time |
|---|---|---|
| 0 | Put the site online (GitHub + Cloudflare) | 15 min |
| 1 | Private database with privacy rules ("RLS") — Supabase | 10 min |
| 2 | Sending sign-up emails — Resend | 20 min + waiting for your domain |
| 3 | Sign-in settings — Supabase | 10 min |
| 4 | Connect the app to your database | 5 min |
| 5 | Test sign-up, sign-in and privacy | 10 min |
| 6 | Phone pop-up alerts | 30 min |

**Words you'll see:** *Project URL* = your database's address. *Publishable key* = a public key that is safe to put in `config.js`. *Secret key* = a private key — **never** put it in `config.js` or GitHub.

---

## Part 0 — Put the site online

1. On github.com create a **Private** repository called `my-journal` (tick "Add a README").
2. **Add file → Upload files.** Drag in the **`public` folder** and `README.md` from this zip. Commit changes.
3. On cloudflare.com go to **Workers & Pages → Create → Pages → Import an existing Git repository** (if Cloudflare pushes you toward "Workers", look for the link that says Pages / Get started). Connect GitHub, pick `my-journal`.
4. Settings: Production branch `main` · Build command **empty** · Build output directory **`public`** → **Save and Deploy**.
5. You get a link like `https://my-journal.pages.dev`. **Write it down — you'll need it in Parts 3 and 4.**

✅ Check: opening the link shows a "Welcome back / Sign in" screen. (Sign-in won't work yet — that's Parts 1–4.)

---

## Part 1 — Database and privacy rules (RLS)

**What RLS means:** "Row Level Security" is a rule inside the database that says *each person can only see and change their own rows.* Even if someone tampered with the app, the database itself refuses to show them another person's journal.

1. Go to supabase.com → open your project.
2. Left menu → **SQL Editor** → **New query**.
3. Open `setup/supabase-setup.sql` on your computer (any text editor), select **everything**, copy, paste into the editor.
   (Part 2 inside the file is written as comments, so it does nothing yet.)
4. Click **Run**. You should see *"Success. No rows returned."*
5. Check the rules exist. Paste this in a new query and Run:
   ```sql
   select tablename, rowsecurity from pg_tables
   where schemaname='public' and tablename in ('journals','push_subscriptions','push_sent');
   ```
   All three rows must say **true**. Then run:
   ```sql
   select tablename, policyname, cmd from pg_policies where schemaname='public' order by 1,2;
   ```
   You should see 4 policies for `journals` and 2 for `push_subscriptions`.

**Permissions (important).** Supabase now refuses to let the app use a new table until it is given explicit permission. `supabase-setup.sql` already includes this (step 6). If you set things up earlier and see *"Couldn't save… permission denied"*, run `setup/fix-permissions.sql` once.

✅ Check: left menu → **Table Editor** shows `journals` with a label like "RLS enabled". The check query at the bottom of `fix-permissions.sql` lists SELECT, INSERT, UPDATE and DELETE for `authenticated`.

---

## Part 2 — Sending sign-up emails (Resend)

Supabase's own email sender is only for testing (about 2 emails an hour, and only to your own team). So we connect Resend.

**Important:** on Resend's free plan, until you **verify a domain** you can only email *yourself*. To let friends sign up you need a domain name (for example `myjournalapp.com`, a small yearly fee from any domain seller).

1. resend.com → **Domains → Add Domain** → type your domain.
2. Resend shows some DNS records. Add them where you bought the domain (its "DNS" page), then click **Verify** in Resend. It can take a few minutes to a few hours.
3. Resend → **API Keys → Create API Key** (permission: *Sending access*). **Copy it now — it's shown once.**
4. Supabase → **Authentication → Emails → SMTP Settings** (or *Project Settings → Authentication → SMTP*) → turn on **Custom SMTP**:
   - Sender email: `no-reply@yourdomain.com` (any name @ your verified domain)
   - Sender name: `My Journal`
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: *(the API key from step 3)*
   → **Save**.
5. Still in Supabase, find the email **rate limit** setting (Authentication → Rate Limits) and raise "emails per hour" to something like 30.

*No domain and don't want to buy one?* Any SMTP service works in step 4. For a handful of friends you can use a Gmail address with an "App password" (host `smtp.gmail.com`, port `465`). I haven't tested that route for you, so treat it as a fallback.

✅ Check: after Part 3, a sign-up sends a real email.

---

## Part 3 — Sign-in settings (Supabase)

This part decides where the link in the confirmation email takes people. **If it is wrong, the link opens "localhost refused to connect".** Take your time here.

1. **Authentication → Sign In / Providers → Email**
   - **Enable Email provider:** ON
   - **Confirm email:** **ON**. This is what stops people signing in before they confirm. If it is off, anyone can sign in straight away.
   - **Minimum password length:** 8 (if you see the setting)
2. **Authentication → URL Configuration**
   - **Site URL:** your real Cloudflare address, e.g. `https://my-journal.pages.dev` — **replace the default `http://localhost:3000`**.
   - **Redirect URLs → Add URL:** `https://my-journal.pages.dev/**` (use your address; keep the `/**` at the end).
   - Click **Save**.
3. (Optional) **Authentication → Email Templates**: friendlier subject lines. Keep the `{{ .ConfirmationURL }}` part.

**If someone already got an email with a broken "localhost" link:** the email address was verified the moment they tapped the link, even though the page then failed to open. They can simply open your site and sign in. For a fresh start, delete that person under **Authentication → Users** and sign up again.

**How to check who is confirmed:** Authentication → Users. Each person shows **Waiting for verification** until they tap the link, then a date. People waiting for verification cannot sign in (when "Confirm email" is ON).

---

## Part 4 — Connect the app to your database

1. Supabase → **Project Settings → API Keys** (or the **Connect** button at the top).
2. Copy the **Project URL** and the **Publishable key** (starts `sb_publishable_`; an older "anon" key also works). **Do not copy the secret / service_role key.**
3. **First time only:** in GitHub open `public/config.example.js`, click ✏️, change the file name at the top to exactly `config.js`, and replace the placeholder text between the quotes:
   ```js
   SUPABASE_URL: "https://abcdefgh.supabase.co",
   SUPABASE_KEY: "sb_publishable_xxxxxxxxxxxx",
   ```
   → **Commit changes**. (If you already have a `config.js` from earlier, leave it alone.) Cloudflare republishes in about a minute.

---

## Part 5 — Test it

1. Open your link → **Create an account** → your name, email and a password (8+ characters). Your name appears in your profile automatically.
2. Open the email, tap the link. You should land in the app, signed in.
3. Add something (e.g. a grocery item). In Supabase → **Table Editor → journals** you'll see one row with your user id and your data.
4. **Check privacy:** sign out (My profile → Sign out), create a **second** account with another email. Its journal must be completely empty. Supabase's Table Editor shows two rows; each person only ever sees their own in the app.
5. Sign in on another phone with the first account — your entry appears there too.
6. **Sign out:** tap the **👤** button at the right end of the top bar (it also shows ☁ Saved), then **Sign out**. You can also use **My profile → Account**.

**iPhone note:** the confirmation link opens in **Safari**, but an app added to the Home Screen has its own separate storage. So after confirming, open the Home Screen app and **sign in once with your email and password**.

---

## Part 6 — Phone pop-up alerts

These arrive even when the app is closed. They need Parts 1–5 working.

**Step 1 — make your keys.** Double-click `setup/make-keys.html` → **Make my keys**. Keep the page open. You get: a *public key*, a *private key*, a *cron secret*.

**Step 2 — public key into config.js.** GitHub → `public/config.js` → paste the **public key** as `VAPID_PUBLIC_KEY` → Commit.

**Step 3 — create the sender.**
1. Supabase → **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly **`push-cron`**.
3. Delete the sample code, paste all of `setup/push-cron-function.ts`, click **Deploy**.
4. Open the function's settings and switch **off** "Enforce / Verify JWT" (the function protects itself with the cron secret). Save.

**Step 4 — secrets.** Edge Functions → **Secrets** → add four:
| Name | Value |
|---|---|
| `VAPID_PUBLIC` | the public key |
| `VAPID_PRIVATE` | the private key |
| `VAPID_SUBJECT` | `mailto:your-email@example.com` |
| `CRON_SECRET` | the cron secret |

(If the function logs say a service key is missing, also add `SB_SECRET_KEY` = your project's *secret key* from Project Settings → API Keys.)

**Step 5 — extensions.** Database → **Extensions** → search and enable **`pg_cron`** and **`pg_net`**.

**Step 6 — schedule it.** SQL Editor → new query. Copy the PART 2 lines from `supabase-setup.sql`, remove the `--` at the start of each line, replace `YOUR-PROJECT-REF` (the part of your Project URL before `.supabase.co`) and `YOUR_CRON_SECRET`, and Run. This wakes the sender every minute.

**Step 7 — turn it on, on your phone.**
1. Open your site in **Safari** → **Share → Add to Home Screen** → Add.
2. Open the app **from the new icon**, sign in.
3. **Preferences → Turn on phone alerts → Allow.**
4. Tap **Send a test alert** — a pop-up should appear within seconds.

**Step 8 — choose your alerts** in Preferences (switches, times, quiet hours). Your time zone is picked up automatically.

✅ Checks if nothing arrives: Supabase → Edge Functions → `push-cron` → **Logs**; Integrations → **Cron** → job history.

### What alerts can do
- Phone alerts cover 20 of the 23 alert types. *Streak at risk*, *Weekly routines behind* and *Cycle food & yoga focus* still only appear while the app is open.
- Alerts only fire when there's something to say (for example the chores alert stays quiet if nothing is due).
- iPhone push can occasionally stop working; if it does, open the app, turn alerts off and on again.

---

## Updating the app later

1. Unzip the new download. Open the `public` folder.
2. GitHub → your repo → **Add file → Upload files** → drag in the **contents of `public`** (everything except `config.js`, which isn't in the zip). Same file names are replaced. **Commit changes.**
3. Cloudflare publishes the new version by itself in 1–2 minutes. Phones pick it up the next time they open the app (close and reopen if it looks unchanged).
4. **Supabase does not update itself.** Only if the zip's notes say so: paste the new `push-cron-function.ts` into Edge Functions → push-cron → Deploy, or run changed SQL. Your people's data is never touched by an app update.

## Seeing who signed up

- **Authentication → Users** shows every account: email, when they joined, last sign-in, and whether they have confirmed.
- For a table with names and last-saved times, run query 1 from `setup/admin-queries.sql`.
- **Table Editor → journals** holds each person's journal as one row. As the site owner you *can* technically open it. Please don't, unless someone asks you for help — say so in your privacy policy.
- To remove someone who asks, use the last query in `admin-queries.sql` (the app no longer has a delete-account button, so nobody deletes themselves by accident).

## "Too many attempts" when people sign up

Supabase protects sign-up with limits. In order of likelihood:
1. **Emails per hour.** Supabase's own sender allows only 2 an hour. With your own email service (Resend) the limit is one you can raise: **Authentication → Rate Limits → "Rate limit for sending emails"**. Set it to something like 50. Also check **Authentication → Emails → SMTP Settings** shows your custom SMTP as **enabled and saved** — if it isn't, you are still on the 2-per-hour sender.
2. **One email can't be asked again for about a minute** (confirmation and password-reset emails). Wait 60 seconds.
3. **Everyone on the same Wi-Fi shares one address.** Sign-ups and sign-ins are limited per network (about 30 requests per 5 minutes). Several people testing together at home can hit this — wait 5 minutes or use mobile data on one phone.
4. **Resend's own limits:** the free plan allows about 100 emails a day. Check the Resend dashboard → Emails for errors.

## Welcoming new people

New accounts get a short **welcome tour** the first time they sign in (what to track, a little about them, how the Add bar works, how dates work), then a **Getting started** checklist on Home. The **Guide** tab explains every module. `setup/USER-GUIDE.md` is the same material as a document you can send when you invite someone. Existing accounts do not see the tour; they can replay it from Guide.

## Managing updates and new versions

- **App updates never touch accounts or entries.** Sign-ins and journals live in Supabase; an update only replaces the website files. People stay signed in.
- **New features that add data** (notes, goals…) are added in a backwards-safe way: the app fills in missing pieces for older journals automatically. Each journal carries a version number (see `data_version` in `admin-queries.sql`).
- **Order of an update:** (1) take a backup — My profile → Export, and Supabase → Database → Backups if your plan has it; (2) read the release notes for any Supabase step (SQL or function); (3) do the Supabase step first, then upload the new `public` files; (4) open the app on your own phone and check; (5) tell others to close and reopen the app.
- **Keep phones up to date.** If a phone still runs an old copy, it can't see newer fields. The app protects itself: if a journal was saved by a newer version, the older copy stops saving and shows "Close and reopen the app to update".
- **Try big changes safely:** create a second Supabase project and a second Cloudflare project (or a GitHub branch — Cloudflare gives each branch its own preview link) and test there with a dummy account.

## Troubleshooting

| What you see | Likely cause → fix |
|---|---|
| Sign-in screen never appears; app opens straight to Home | `config.js` is missing or still has placeholder text → redo Part 4 |
| Email link says **"localhost refused to connect"** | Supabase Site URL is still the default → Part 3 step 2. The person is probably already confirmed: just sign in |
| Someone could sign in without confirming | **Confirm email** is OFF → Part 3 step 1 (or they already tapped the link — check Authentication → Users) |
| Screen flashes or zooms when tapping a field (iPhone) | Update to the latest version (inputs are now 16 px) |
| "The confirmation email couldn't be sent" | SMTP not saved, domain not verified, or wrong API key → Part 2 |
| Friends get no email but you do | Domain not verified in Resend → Part 2 step 2 |
| Link in email says "invalid or expired" | Links expire; sign in again or use **Forgot password**; check Redirect URLs (Part 3) |
| After confirming, Home-Screen app asks me to sign in | Normal on iPhone → sign in once |
| "Offline" next to the cloud icon | No internet, or Supabase project is paused (free projects sleep after a week unused) → open the Supabase dashboard and restore it |
| Red banner "Your latest entries aren't saved…" with *permission denied* | Run `setup/fix-permissions.sql` (Part 1), then tap 👤 → Sync now |
| Same banner with *table is missing* | Run `setup/supabase-setup.sql` (Part 1) |
| Test alert: "alert sender isn't set up yet" | Function name must be exactly `push-cron` → Part 6 step 3 |
| Test alert shows an error number | Check that **Verify JWT** is switched off, all four secrets are saved (Step 4), then read the function's **Logs** |
| Test alert: "no phone registered" | Turn phone alerts off, then on again |
| Alerts arrive at the wrong time | Check Preferences times, and quiet hours; the time zone is read from the phone when alerts are turned on |

## Keys — what is public and what is secret

| Item | Where it goes | Public? |
|---|---|---|
| Project URL | `config.js` | yes |
| Publishable (anon) key | `config.js` | yes |
| VAPID public key | `config.js` + Supabase secret | yes |
| VAPID private key | Supabase secret only | **secret** |
| Cron secret | Supabase secret + cron SQL | **secret** |
| Supabase secret / service_role key | nowhere in the app | **secret** |
| Resend API key | Supabase SMTP password | **secret** |

## Looking after it
- **Backups:** free Supabase projects don't include automatic backups. Use **My profile → Export my data** every week or two.
- **Pausing:** free projects pause after a week with no use. Regular use keeps it awake.
- **Limits:** the free plans are generous for ~10 people, but check Supabase, Resend and Cloudflare pricing pages now and then.
- **Food photos** stay on the phone where you took them (they are not uploaded).
- To remove a person, delete them in **Authentication → Users** (their journal and phone registrations go with them).
