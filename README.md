# Fixermax Ops

Android app + website (one codebase, Expo) for running Fixermax Services: daily check-in, jobs with site photos and GPS, invoices and quotations as PDF, telecaller leads, users and permissions, and a tamper-proof activity log. Data lives in Supabase (free plan).

## Roles
- **Main admin** — everything; only role that can delete or see the activity log; creates all logins.
- **Manager** — only the sections the main admin switches on (Team, Jobs, Bills, Quotations, Leads, Reports). Never deletes.
- **Technician** — check in/out, accept jobs, reached site (GPS + photos), complete work, make bills.
- **Telecaller** — call assigned leads, record Converted / Reschedule / No answer / Closed.

## One-time setup
1. **Supabase project** (free plan) in your Fixermax organisation. Region: Mumbai (ap-south-1).
2. **Database**: run the files in `supabase/migrations/` in order (SQL editor, or `supabase db push`).
3. **Login function**: `supabase functions deploy admin-users` (uses the project's built-in service key on the server).
4. **Main admin login**:
   `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-main-admin.mjs fixermax.admin "Joel"`
   It prints a temporary password once; you set your own at first sign-in.
5. **App settings**: copy `.env.example` to `.env` and fill in the project URL and publishable key.

## Website
`npm run export:web` → upload the `dist/` folder to Netlify, Vercel or Cloudflare Pages (free).
It is a single-page app: set every path to serve `index.html` (Netlify: `_redirects` with `/* /index.html 200`).

## Android app (APK)
1. Free account at expo.dev, then `npx eas-cli login`.
2. Put the two `EXPO_PUBLIC_…` values in `eas.json` › build › preview › env (or as EAS environment variables).
3. `npx eas-cli build -p android --profile preview` → download link for the APK, install on staff phones.

## Checks
- `npx tsc --noEmit` — types
- `npm test` — app tests (jest)
- `npm run test:db` — database security tests (real Postgres via PGlite)

## Notes
- Photos are shrunk to 1600 px / JPEG 60% (~200–300 KB) before upload to stay inside the free 1 GB.
- The free Supabase plan pauses a project after 7 days with no use; daily check-ins keep it awake.
- Invoice numbers (FXM-0001…) and quotation numbers (FXM-Q-0001…) come from the database and never repeat.
