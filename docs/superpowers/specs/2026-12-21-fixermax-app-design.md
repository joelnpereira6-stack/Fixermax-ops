# Fixermax Ops — app design

Date: 2026-12-21 · Owner: Joel (main admin) · Business: Fixermax Services (AC service, Trivandrum), managed by Doopzy Technologies LTD

## Why
Run Fixermax from one place: know who is at work and where, assign jobs, see work being done with photo proof, bill customers on the spot in the Fixermax invoice design, follow up leads through telecallers, and keep a full record of who did what.

## Who uses it
| Role | Created by | Can do |
|---|---|---|
| Main admin | Seeded once (default login handed to Joel, must change password on first login) | Everything. Only role that can delete anything and see the full activity log. Creates/disables all other logins and resets their passwords. |
| Manager | Main admin | Only the sections the main admin switches on for that manager (Team, Jobs, Bills, Quotations, Leads, Reports). Never delete; cancel/void instead. |
| Technician | Main admin (or a manager with Team access) | Check in each morning, see and accept assigned jobs, mark Reached site, complete jobs, make bills. |
| Telecaller | Main admin (or a manager with Leads access) | See assigned leads, call with one tap, record outcome. |

Logins are a username + password (e.g. `rahul.tech`). People stay signed in on their phone until signed out or disabled. A disabled user is signed out on their next action.

## Features

### 1. Daily check-in (technicians)
- Home screen shows a large **Check in** button until they check in that day.
- Check-in saves time + GPS location (+ optional selfie/photo). Check-out at day end (same data).
- Admin/manager **Team** view: today's list of technicians — checked in or not, time, map pin, current job.
- If location permission is denied, check-in is blocked with a clear message to allow location.

### 2. Jobs (admin/manager → technician)
- Admin creates a job: customer name, phone, address (+ map link), AC details (brand, type, tonnage), job type (installation, service, repair, gas filling, other), scheduled date/time, notes, assigned technician, and **photos required** toggle(s) for Reached site and Completion.
- Technician gets it in **Jobs** (in-app badge; push notification if available on the device).
- Status flow: `Assigned → Accepted → Reached site → Completed → Billed` (+ `Cancelled` by admin/manager).
- **Accept**: one tap.
- **Reached site**: records time + GPS location automatically; photo attach (compulsory if the job says so).
- **Complete**: technician lists work done (checklist of common items + free text), parts used, photos (compulsory if set), customer signature optional. Goes to admin instantly.
- Every status change shows on the admin job timeline with time, place and photos.

### 3. Billing (invoice + quotation)
- Same layout as the approved Fixermax invoice/quotation designs (badge logo, details row, items table, totals, terms, black footer with Doopzy line and phone numbers).
- From a completed job, **Make bill** pre-fills customer and job details; technician/admin adds items from a **rate list** (e.g. installation ₹2,000, copper pipe per metre, stand ₹1,500 …) or types custom lines; qty × rate auto-totals; discount; GST optional (off by default).
- Invoice numbers auto-increase: `FXM-0001`; quotations `FXM-Q-0001`.
- Export/share as PDF (WhatsApp/share sheet on Android, download on web). Bills made by technicians appear in admin Bills immediately.
- Payment status: Unpaid / Partly paid / Paid, payment mode (Cash, UPI, Card, Bank transfer).
- Rate list is edited by main admin (and managers with Bills access).

### 4. Leads (telecallers)
- Admin adds leads (name, phone, area, source, notes) one by one or by pasting a list, and assigns them to a telecaller.
- Telecaller list shows leads to call today; tap **Call** opens the dialer; after the call one tap marks **Called**, then pick outcome: **Converted**, **Not interested / Closed**, **Reschedule** (date picker), **No answer** (auto-reschedule next day). Optional note.
- Converted lead → admin can turn it into a job in one tap (details carry over).
- Admin sees live counts per telecaller (called, converted, pending).

### 5. Activity log
- Every create/update/delete/status change/login records who, what, when, and before/after values. Written by the database itself (triggers), so the app cannot skip it.
- Only main admin can view the full log; filters by person, date, type.
- Deletes are soft (hidden, restorable by main admin) except where main admin chooses permanent delete.

### 6. Photos everywhere
- Attach photos at check-in, Reached site, completion, leads and bills.
- Photos are compressed on the phone (~200–300 KB each) before upload to keep within the Supabase free plan (1 GB storage).

## Look and feel
- Brand: yellow #FFC800, black #141414, steel grey #4A4A4A, white; Saira for headings, Inter for text; badge logo and F mark from the brand kit.
- Splash: black screen, Fixermax badge centred, yellow slash animates in. Login: clean white card on black with the logo.
- Minimal and modern: large touch targets, one main action per screen (big yellow button), bottom tab bar on phone, side menu on web/desktop, subtle motion (button press, status changes, list items sliding in), skeleton loaders, clear empty states.
- Works on Android phones and in a desktop browser (responsive dashboard layout for admins).

## How it's built (decided)
- **One codebase: Expo (React Native + React Native Web)**, TypeScript. Produces the Android app (APK via Expo EAS cloud build, free account) and the web app (static site, deployable free, e.g. Vercel/Netlify/Supabase hosting).
- **Supabase free plan**: Postgres (data + row-level security per role), Auth (username mapped to an internal email), Storage (photos, bill PDFs), Realtime (live updates), Edge Function for admin-only actions (create user, reset password, disable user) using the service key on the server side only.
- PDF: HTML template of the invoice → `expo-print` on Android, browser print/download on web.

## Approaches considered
1. **Expo one codebase (chosen)** — one set of code and fixes for Android + web; web gets browser-based location instead of native.
2. Flutter — smooth Android, heavier/slower web.
3. Separate Next.js web + native Android — best desktop dashboard, but two codebases, double the bugs.

## Non-goals (for now)
- iPhone app (the code could later build one, not in scope).
- Live GPS tracking all day (location only at check-in, Reached site, completion, check-out).
- Payment collection inside the app; accounting/GST filing; inventory.
- Customer-facing app.

## Anti-goals (would make it a failure)
- Technicians needing many taps for check-in or job updates.
- Anyone but the main admin able to delete data or hide their actions.
- Bills that don't look like the Fixermax design or totals that can be wrong.
- Exceeding the Supabase free plan limits by uploading full-size photos.

## Constraints
- Supabase free plan: pauses after 7 days of no activity (any daily use prevents it), 500 MB database, 1 GB storage, 50k monthly active users.
- APK must be built in Expo's cloud with Joel's free Expo account (the workspace can't run the Android SDK).
- Default main admin credentials are generated at setup and must be changed on first login.

## My calls (left to the builder; Joel can override)
- Usernames, not emails, for logins.
- Managers can create technicians/telecallers only if given Team/Leads access; only main admin creates managers.
- "No answer" lead outcome auto-reschedules to the next day.
- GST off by default on bills; switch per bill.
- Web app is the same build, with a wider dashboard layout on large screens.

## Build stages
1. Screen designs on the Fixermax canvas (splash, login, technician home/jobs/job detail/bill, telecaller leads, admin dashboard/team/jobs/users/log) for approval.
2. Supabase schema, roles, security rules, activity-log triggers, admin edge function, seed main admin.
3. App shell: theme, splash, login, role-based navigation (phone + web layouts).
4. Technician flow: check-in, jobs, reached site, completion, photos.
5. Billing: rate list, invoice/quotation builder, PDF export.
6. Leads for telecallers.
7. Users & permissions, activity log screens.
8. Testing, web deploy, Android APK build with Joel.
