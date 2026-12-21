# Fixermax Ops App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One Expo codebase that ships the Fixermax operations app to Android (APK) and the web, backed by Supabase free plan, with 4 roles, check-in, jobs, billing PDFs, telecaller leads and a tamper-proof activity log.

**Architecture:** Expo Router app (TypeScript) with role-based route groups; all business rules that can be pure live in `src/domain/*` and are unit-tested; data rules (who may read/write what, activity log, bill numbers) live in Postgres (RLS, triggers, functions) and are tested against real Postgres via PGlite; admin-only user management runs in one Supabase Edge Function using the service key.

**Tech Stack:** Expo (latest stable SDK via `create-expo-app`), Expo Router, TypeScript strict, @supabase/supabase-js v2, react-native-svg, expo-location, expo-image-picker, expo-image-manipulator, expo-print, expo-sharing, react-native-reanimated, @tanstack/react-query, jest-expo + @testing-library/react-native, @electric-sql/pglite (DB tests), Supabase Edge Functions (Deno).

**Spec:** `docs/superpowers/specs/2026-12-21-fixermax-app-design.md`

## Global Constraints
- Brand: yellow `#FFC800`, black `#141414`, steel grey `#4A4A4A`, light grey `#BDBDBD`, white `#FFFFFF`; headings Saira, text Inter; logo artwork from the brand kit SVGs (never typed).
- Roles exactly: `main_admin`, `manager`, `technician`, `telecaller`.
- Manager sections exactly: `team`, `jobs`, `bills`, `quotations`, `leads`, `reports`.
- Job statuses exactly: `assigned → accepted → reached_site → completed → billed`, plus `cancelled`.
- Lead outcomes exactly: `converted`, `closed`, `rescheduled`, `no_answer` (no_answer ⇒ follow-up = next day).
- Invoice number format `FXM-0001`; quotation `FXM-Q-0001` (4-digit zero pad, grows past 9999).
- Money stored as integer paise; displayed `₹ 2,000` (Indian grouping).
- Only `main_admin` can delete (soft delete; permanent delete is a main-admin-only action) and read the full activity log.
- Photos compressed to max 1600 px long edge, JPEG quality 0.6 before upload.
- Business details on documents: Head Office Kazhakuttam, Trivandrum, Kerala · Call 89215 88369 · WhatsApp only 89436 68824 · Managed by Doopzy Technologies LTD · doopzy.com.
- Main admin is seeded with a generated password and `must_change_password = true`.
- No service-role key in the app bundle, ever.

## Review Focus
1. Double taps / repeated submits on Check in, Accept, Reached site, Make bill → exactly one record (DB unique constraints + disabled buttons while pending). Tests in Task 4 and Task 8.
2. Two people creating bills at the same moment → distinct, consecutive numbers, never duplicates (`next_doc_number` locks the counter row). Test in Task 4.
3. Location permission denied or GPS not available within 15 s → action blocked with a clear message; never saves a fake location. Test in Task 8.
4. Weak network at a site → failed save keeps everything the technician entered (form + photos) and offers Retry; nothing is silently lost. Test in Task 8.
5. A disabled user who is still signed in → every request is refused by RLS and the app signs them out with a message. Tests in Task 4 and Task 7.

---

### Task 1: Screen designs on the Fixermax canvas (approval gate)

**Files:** canvas `6ecd52c3-0888-4401-b730-40603f2907d8`, new page `app` ("App screens"), artboards `App*.dc.html` at 390×844 (phone) and 1440×900 (web admin).

- [ ] Step 1: Phone screens: Splash (black, centred badge, yellow slash), Login, Technician Today (Check in button / checked-in state with today's jobs), Job detail (status stepper + one primary action), Complete job (work-done checklist, photos), Bill builder, Telecaller leads list + outcome sheet.
- [ ] Step 2: Web screens: Admin dashboard (Team today with map pins + job counts), Jobs board, Users & permissions, Activity log.
- [ ] Step 3: Send link to Joel; wait for approval/changes before Task 7 UI work (Tasks 2–6 may proceed).

### Task 2: Project scaffold, theme tokens, test harness

**Files:**
- Create: `app.json`, `package.json`, `tsconfig.json`, `jest.config.js`, `src/theme/tokens.ts`, `src/theme/fonts.ts`, `assets/brand/*.svg` (copied from brand kit), `src/ui/Logo.tsx`
- Test: `src/theme/__tests__/tokens.test.ts`

**Interfaces:**
- Produces: `colors = { yellow:'#FFC800', black:'#141414', grey:'#4A4A4A', lightGrey:'#BDBDBD', white:'#FFFFFF', bg:'#F4F4F2', danger:'#C62828', success:'#2E7D32' }`, `space(n)=n*4`, `radius = { sm:8, md:12, lg:20, pill:999 }`, `<Logo variant="primary|reverse|mark" width={number} />`.

- [ ] Step 1: `npx create-expo-app@latest fixermax --template tabs` into repo root, convert to TypeScript strict, `git init`, commit.
- [ ] Step 2: Write `tokens.test.ts` asserting the brand hex values above and `space(4)===16`.
- [ ] Step 3: Run `npx jest src/theme` → FAIL; implement `tokens.ts`; run → PASS.
- [ ] Step 4: Add fonts (Saira 500/700/800 italic, Inter 400/600 via `@expo-google-fonts/*`), `Logo` rendering brand SVG paths via react-native-svg.
- [ ] Step 5: `npx expo export --platform web` succeeds; commit.

### Task 3: Domain rules (pure TypeScript)

**Files:**
- Create: `src/domain/roles.ts`, `src/domain/jobs.ts`, `src/domain/money.ts`, `src/domain/billing.ts`, `src/domain/leads.ts`, `src/domain/username.ts`
- Test: `src/domain/__tests__/*.test.ts`

**Interfaces:**
- Produces:
  - `type Role = 'main_admin'|'manager'|'technician'|'telecaller'`; `type Section = 'team'|'jobs'|'bills'|'quotations'|'leads'|'reports'`
  - `can(user:{role:Role; sections:Section[]}, action:'view'|'edit'|'delete', section:Section|'users'|'activity'): boolean`
  - `type JobStatus = 'assigned'|'accepted'|'reached_site'|'completed'|'billed'|'cancelled'`; `nextAction(s:JobStatus): 'accept'|'reached_site'|'complete'|'make_bill'|null`; `canTransition(from:JobStatus,to:JobStatus,role:Role): boolean`; `missingPhotos(step:'reached_site'|'complete', required:boolean, photoCount:number): boolean`
  - `formatINR(paise:number): string`; `rupeesToPaise(input:string): number|null`
  - `type Line = {description:string; unit:string; qty:number; ratePaise:number}`; `totals(lines:Line[], discountPaise:number, gstPercent:number|null): {subtotal:number; discount:number; gst:number; total:number}` (all paise, GST rounded half-up on (subtotal−discount)); `docNumber(kind:'invoice'|'quotation', n:number): string`
  - `type LeadOutcome='converted'|'closed'|'rescheduled'|'no_answer'`; `followUpDate(outcome:LeadOutcome, today:Date, picked?:Date): Date|null`
  - `usernameToEmail(u:string): string` → `${u.trim().toLowerCase()}@users.fixermax.app`; `isValidUsername(u): boolean` (3–30 chars, `[a-z0-9._]`)

- [ ] Step 1: Write tests: `can({role:'manager',sections:['jobs']},'edit','jobs')===true`; manager `'delete'` anything ⇒ false; main_admin everything ⇒ true; technician `'view','activity'` ⇒ false; `canTransition('assigned','reached_site','technician')===false`; `canTransition('accepted','cancelled','manager')===true`; `missingPhotos('complete',true,0)===true`; `formatINR(200000)==='₹ 2,000'`, `formatINR(12345600)==='₹ 1,23,456'`; `totals([{qty:1,ratePaise:200000…},{qty:3.5,ratePaise:220000…}],0,null).total===970000`; `totals(…,0,18)` gst on 970000 = 174600; `docNumber('invoice',1)==='FXM-0001'`, `docNumber('quotation',12345)==='FXM-Q-12345'`; `followUpDate('no_answer', 2026-12-21)` = 2026-12-22; `followUpDate('converted',…)===null`; `rupeesToPaise('1,500')===150000`, `rupeesToPaise('abc')===null`; `usernameToEmail(' Rahul.Tech ')==='rahul.tech@users.fixermax.app'`.
- [ ] Step 2: `npx jest src/domain` → FAIL.
- [ ] Step 3: Implement the signatures above.
- [ ] Step 4: `npx jest src/domain` → PASS; commit.

### Task 4: Database: schema, security rules, activity log, numbering

**Files:**
- Create: `supabase/migrations/0001_schema.sql`, `0002_security.sql`, `0003_activity.sql`, `0004_functions.sql`, `tests/db/harness.ts` (PGlite + `auth` stub schema with `auth.uid()` reading `request.jwt.claim.sub`), `tests/db/*.test.ts`

**Interfaces:**
- Produces tables: `profiles(id uuid pk→auth.users, username unique, full_name, phone, role, sections text[], active bool, must_change_password bool, deleted_at)`, `attendance(id, user_id, day date, check_in_at, check_in_lat, check_in_lng, check_in_photo, check_out_at, check_out_lat, check_out_lng, unique(user_id,day))`, `jobs(id, customer_name, customer_phone, address, map_url, ac_brand, ac_type, ac_tonnage, job_type, scheduled_at, notes, technician_id, status, photos_required_reached bool, photos_required_complete bool, work_done jsonb, parts_used text, created_by, created_at, deleted_at)`, `job_events(id, job_id, status, by_user, at, lat, lng, note, unique(job_id,status))`, `photos(id, owner_table, owner_id, path, taken_by, at)`, `rate_items(id, name, unit, rate_paise, active)`, `documents(id, kind 'invoice'|'quotation', number text unique, job_id, customer_name, customer_phone, customer_address, lines jsonb, discount_paise, gst_percent, subtotal_paise, gst_paise, total_paise, payment_status, payment_mode, paid_paise, created_by, created_at, deleted_at)`, `leads(id, name, phone, area, source, notes, telecaller_id, status, follow_up_on date, converted_job_id, created_by, deleted_at)`, `lead_calls(id, lead_id, by_user, at, outcome, note)`, `doc_counters(kind pk, last int)`, `activity_log(id bigserial, at, actor_id, action, table_name, row_id, before jsonb, after jsonb)`.
- Produces functions: `next_doc_number(kind text) returns text` (SELECT … FOR UPDATE on `doc_counters`), `current_role() returns text`, `has_section(s text) returns bool`, `is_active() returns bool`.

- [ ] Step 1: Write DB tests: technician sees only own jobs; technician cannot update a job to `billed` directly or touch another technician's job; manager without `jobs` section cannot select jobs; manager with it can insert/update but `DELETE` is refused; telecaller sees only own leads; second attendance insert same user+day fails; second `job_events` row same status fails; `next_doc_number('invoice')` twice → `FXM-0001`, `FXM-0002`; inactive user (active=false) selects zero rows everywhere; any UPDATE on jobs writes one `activity_log` row with before/after; non-main-admin `select` on `activity_log` returns zero rows; activity_log cannot be updated/deleted by anyone but via no policy (even main_admin cannot update).
- [ ] Step 2: `npx jest tests/db` → FAIL.
- [ ] Step 3: Write migrations: RLS on every table; all policies `and is_active()`; delete policies only `current_role()='main_admin'`; soft-delete via `deleted_at`; generic `log_activity()` trigger on all business tables (AFTER INSERT/UPDATE/DELETE, SECURITY DEFINER); `documents.number` defaulted by trigger calling `next_doc_number(kind)`.
- [ ] Step 4: `npx jest tests/db` → PASS; commit.

### Task 5: Admin user management (Edge Function) + main admin seed

**Files:**
- Create: `supabase/functions/admin-users/index.ts`, `supabase/functions/admin-users/logic.ts`, `scripts/create-main-admin.mjs`, `src/api/adminUsers.ts`
- Test: `supabase/functions/admin-users/logic.test.ts` (Deno-free pure logic run by jest)

**Interfaces:**
- Consumes: `usernameToEmail`, `isValidUsername`, `Role`, `Section` (Task 3).
- Produces: POST `admin-users` body `{op:'create', username, password, full_name, phone, role, sections}` | `{op:'reset_password', user_id, password}` | `{op:'set_active', user_id, active}` | `{op:'update', user_id, full_name?, phone?, role?, sections?}`; `authorize(caller:{role,sections}, op, targetRole):boolean` — main_admin any; manager may create/reset/disable only `technician` (needs `team`) or `telecaller` (needs `leads`); never managers or main_admin. Client: `adminUsers(op)` returning `{ok:true}|{ok:false,error:string}`.
- `create-main-admin.mjs` takes `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` from env, creates username `fixermax.admin` with a random 14-char password, prints it once.

- [ ] Step 1: Tests for `authorize`: manager+team creating technician ⇒ true; manager creating manager ⇒ false; manager without leads creating telecaller ⇒ false; technician any op ⇒ false; password < 8 chars rejected by `validateCreate`.
- [ ] Step 2: Run → FAIL; implement `logic.ts`; run → PASS.
- [ ] Step 3: Implement `index.ts`: verify caller JWT, load caller profile, `authorize`, call `auth.admin.createUser/updateUserById`, upsert `profiles`, insert `activity_log`; disabling also sets `banned_until` far future.
- [ ] Step 4: Commit.

### Task 6: Data access layer

**Files:**
- Create: `src/api/supabase.ts` (client with AsyncStorage/localStorage persistence), `src/api/session.ts`, `src/api/attendance.ts`, `src/api/jobs.ts`, `src/api/documents.ts`, `src/api/leads.ts`, `src/api/photos.ts`, `src/api/activity.ts`, `src/api/rates.ts`
- Test: `src/api/__tests__/photos.test.ts`, `src/api/__tests__/errors.test.ts`

**Interfaces:**
- Produces: `signIn(username,password)`, `signOut()`, `useSession(): {profile, loading}`; `checkIn({lat,lng,photoUri?})`, `checkOut(...)`, `todayAttendance()`; `listJobs(filter)`, `createJob(input)`, `setJobStatus(jobId, status, {lat,lng,note,photoUris})`; `saveDocument(input)`, `listDocuments(filter)`; `listLeads(filter)`, `recordCall(leadId, outcome, note, followUp)`, `convertLead(leadId)`; `uploadPhoto(uri, ownerTable, ownerId)` (compress via expo-image-manipulator to 1600px / 0.6, path `yyyy/mm/<uuid>.jpg`); `listActivity(filter)`. All throw `AppError {code:'offline'|'forbidden'|'inactive'|'conflict'|'unknown', message}`.
- `toAppError(e)`: maps network failure → `offline`, Postgres 42501/RLS → `forbidden`, 23505 → `conflict`, JWT for inactive user → `inactive`.

- [ ] Step 1: Tests: `toAppError(new TypeError('Network request failed')).code==='offline'`; `{code:'23505'}`→`conflict`; `compressPlan({width:4000,height:3000})` → `{width:1600}`; `{width:800,height:600}` → no resize.
- [ ] Step 2: Run → FAIL; implement; run → PASS; commit.

### Task 7: App shell: splash, login, session, role navigation, UI kit

**Files:**
- Create: `app/_layout.tsx`, `app/index.tsx` (redirect by role), `app/login.tsx`, `app/change-password.tsx`, `app/(tech)/_layout.tsx`, `app/(tele)/_layout.tsx`, `app/(admin)/_layout.tsx`, `src/ui/{Button,TextField,Card,StatusPill,Screen,EmptyState,Skeleton,Sheet,PhotoPicker,Toast}.tsx`, `src/ui/Splash.tsx`
- Test: `src/ui/__tests__/Button.test.tsx`, `app/__tests__/routing.test.tsx`

**Interfaces:**
- Consumes: `useSession`, `can` (Tasks 3, 6), tokens, `Logo`.
- Produces: `<Button kind="primary|secondary|ghost|danger" loading onPress />` (disabled + spinner while `loading`, ignores presses while pending); `routeFor(profile): '/(tech)/today'|'/(tele)/leads'|'/(admin)/dashboard'|'/change-password'|'/login'`.
- Layout: phone = bottom tabs; width ≥ 1024 = left sidebar (admin) via `useWindowDimensions`.

- [ ] Step 1: Tests: Button with `loading` calls `onPress` zero times on press; `routeFor({role:'technician',must_change_password:false,active:true})==='/(tech)/today'`; `must_change_password:true` ⇒ `'/change-password'`; `active:false` ⇒ `'/login'`; `inactive` AppError anywhere ⇒ signOut + toast "Your account is disabled. Contact the admin."
- [ ] Step 2: Run → FAIL; implement; run → PASS.
- [ ] Step 3: Splash: black background, badge fades/scales in, yellow slash slides in (Reanimated, 700 ms, respects reduced motion). Commit.

### Task 8: Technician flow: check-in, jobs, site, completion

**Files:**
- Create: `app/(tech)/today.tsx`, `app/(tech)/jobs/index.tsx`, `app/(tech)/jobs/[id].tsx`, `app/(tech)/jobs/[id]/complete.tsx`, `app/(tech)/profile.tsx`, `src/lib/location.ts` (`location.native.ts` / `location.web.ts`), `src/features/tech/useDraft.ts`
- Test: `src/lib/__tests__/location.test.ts`, `app/(tech)/__tests__/today.test.tsx`, `app/(tech)/__tests__/complete.test.tsx`

**Interfaces:**
- Consumes: `checkIn`, `setJobStatus`, `uploadPhoto`, `nextAction`, `missingPhotos` (Tasks 3, 6).
- Produces: `getFix(timeoutMs=15000): Promise<{lat,lng,accuracy}>` throwing `LocationError {code:'denied'|'timeout'|'unavailable'}`; `useDraft(key)` persisting form + photo URIs to storage until a successful save.

- [ ] Step 1: Tests: `getFix` with permission denied rejects `denied` and nothing is saved; Today shows "Check in" when no attendance, shows time + "Check out" after; complete screen with `photos_required_complete` and 0 photos shows "Add at least one photo" and does not call `setJobStatus`; when `setJobStatus` throws `offline`, entered work-done text and photos remain and a Retry button appears; a second tap on Check in while pending does nothing.
- [ ] Step 2: Run → FAIL; implement screens (job card stepper, big single primary action, work-done checklist: General service, Gas top-up, Installation, Uninstallation, PCB repair, Leak fix, Cleaning, Other + free text, parts used); run → PASS; commit.

### Task 9: Billing: rate list, bill builder, PDF

**Files:**
- Create: `src/pdf/documentHtml.ts`, `src/pdf/exportPdf.native.ts`, `src/pdf/exportPdf.web.ts`, `app/(shared)/bills/new.tsx`, `app/(shared)/bills/[id].tsx`, `app/(admin)/rates.tsx`
- Test: `src/pdf/__tests__/documentHtml.test.ts`, `app/(shared)/__tests__/billNew.test.tsx`

**Interfaces:**
- Consumes: `totals`, `formatINR`, `docNumber`, `saveDocument`, `rate_items` (Tasks 3, 4, 6), brand SVGs.
- Produces: `documentHtml(doc:{kind, number, date, validUntil?, customer, lines, discountPaise, gstPercent, paymentStatus?, notes?}): string` reproducing the approved A4 invoice/quotation layout (794×1123, badge top-left, title right, details row, black table header, yellow total bar, black footer with Doopzy line); `exportPdf(html, fileName): Promise<void>` (native: `Print.printToFileAsync` + `Sharing.shareAsync`; web: hidden iframe print).

- [ ] Step 1: Tests: html contains `FXM-0001`, `₹ 9,700` for the Task 3 sample, `Managed by Doopzy Technologies LTD`, `89215 88369`; customer name `<b>x</b>` is escaped; quotation shows "QUOTATION" and "Valid until"; no GST row when `gstPercent===null`; bill builder: picking "AC installation charge" from rates adds line ₹2,000, qty 2 ⇒ total ₹ 4,000; Save twice quickly creates one document.
- [ ] Step 2: Run → FAIL; implement; run → PASS.
- [ ] Step 3: Seed `rate_items` with Omega quote rates (installation ₹2,000/AC, copper pipes ₹2,200/₹2,000/₹1,800 per metre, 4-core ₹320/m, 3-core ₹280/m, core cutting ₹500/core, wall stand ₹1,500/AC, rubber pad ₹400/AC). Commit.

### Task 10: Admin & manager: dashboard, team, jobs board, bills

**Files:**
- Create: `app/(admin)/dashboard.tsx`, `app/(admin)/team.tsx`, `app/(admin)/jobs/index.tsx`, `app/(admin)/jobs/new.tsx`, `app/(admin)/jobs/[id].tsx`, `app/(admin)/bills.tsx`, `src/ui/MapPin.tsx` (static map link/embed: OpenStreetMap tile link, no paid API)
- Test: `app/(admin)/__tests__/jobsNew.test.tsx`, `app/(admin)/__tests__/nav.test.tsx`

- [ ] Step 1: Tests: manager without `bills` does not see Bills in nav and direct URL shows "No access"; new job without technician or phone shows field errors; job detail timeline lists events in time order with location links; realtime insert of attendance updates Team list.
- [ ] Step 2: Run → FAIL; implement with React Query + Supabase Realtime subscriptions; run → PASS; commit.

### Task 11: Leads for telecallers

**Files:**
- Create: `app/(tele)/leads/index.tsx`, `app/(tele)/leads/[id].tsx`, `app/(admin)/leads/index.tsx`, `app/(admin)/leads/import.tsx`, `src/domain/parseLeads.ts`
- Test: `src/domain/__tests__/parseLeads.test.ts`, `app/(tele)/__tests__/outcome.test.tsx`

**Interfaces:**
- Produces: `parseLeads(text:string): {name:string; phone:string; area?:string}[]` — one lead per line, `name, phone[, area]` or `name phone`; phones normalised to 10 digits (strip +91/spaces), invalid lines returned in `errors`.

- [ ] Step 1: Tests: `parseLeads('Anil, +91 98470 12345, Kowdiar')` ⇒ phone `9847012345`; bad line reported; telecaller marks Called → outcome sheet → Reschedule requires a date; No answer sets follow-up tomorrow; Converted shows "Create job" for admin.
- [ ] Step 2: Run → FAIL; implement (Call button uses `Linking.openURL('tel:')`, list grouped Today / Overdue / Upcoming); run → PASS; commit.

### Task 12: Users & permissions, activity log

**Files:**
- Create: `app/(admin)/users/index.tsx`, `app/(admin)/users/[id].tsx`, `app/(admin)/users/new.tsx`, `app/(admin)/activity.tsx`, `src/domain/activityText.ts`
- Test: `src/domain/__tests__/activityText.test.ts`, `app/(admin)/__tests__/users.test.tsx`

**Interfaces:**
- Produces: `activityText(row): string` e.g. "Rahul changed job #12 status: accepted → reached site".

- [ ] Step 1: Tests: activityText for insert/update/delete of jobs, documents, leads; new-user form generates a strong temporary password (shown once with Copy/Share) and toggles sections only for managers; Activity page not reachable for managers.
- [ ] Step 2: Run → FAIL; implement; run → PASS; commit.

### Task 13: Verify, deploy web, Android build

**Files:**
- Create: `eas.json`, `README.md` (setup: Supabase project, run migrations, deploy function, create main admin, env vars, web deploy, EAS build), `.env.example`

- [ ] Step 1: `npx tsc --noEmit` → 0 errors; `npx jest` → all pass; `npx expo export --platform web` → success.
- [ ] Step 2: With Joel: create Supabase free project, apply migrations, deploy `admin-users`, run `create-main-admin.mjs`, hand Joel the main admin username + password.
- [ ] Step 3: Deploy web build (Netlify/Vercel free); with Joel's Expo account run `eas build -p android --profile preview` → APK link.
- [ ] Step 4: Smoke test on a real phone: check-in, job flow with photos, bill PDF share, lead call outcome, user disable.
