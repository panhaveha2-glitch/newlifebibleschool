# New Life Bible School Digital Library — Production Deployment Guide

**Read. Learn. Grow. Serve.**  
អាន • រៀន • រីកចម្រើន • បម្រើ

This guide provides the complete, repeatable procedure to deploy the New Life Bible School (NLBS) Digital Library to production using **GitHub**, **Vercel** (Singapore `sin1`), and **Supabase** (PostgreSQL + Auth + Private Storage in Singapore `ap-southeast-1`).

---

## 1. Production Architecture Overview

```mermaid
flowchart LR
  Student["Student / Teacher / Admin\n(Android, iOS, Tablet, Desktop)"] --> Vercel["Vercel Next.js App\n(Singapore: sin1)"]
  Vercel --> Auth["Supabase Auth\n(Invite-only, Email Verified)"]
  Vercel --> DB["Supabase PostgreSQL + RLS\n(Singapore: ap-southeast-1)"]
  Vercel --> Storage["Supabase Private Storage\n(book-documents, book-covers)"]
  AdminBrowser["Admin Browser"] -. "Signed 1-object PUT upload" .-> Storage
  Storage -->|"Authorized Range Stream\n(Cache-Control: private, no-store)"| Vercel
```

Key security guarantees preserved in production:
- **No public PDF access:** Both `book-documents` and `book-covers` buckets are private (`public = false`) with restrictive Storage RLS policies. All PDF bytes stream through `/api/documents/[slug]` after live server-side session + PostgreSQL `can_read()` verification.
- **No public self-signup:** Accounts are invite-only and default to the `student` role via database trigger.
- **Strict RBAC:** `/admin/**`, `/api/admin/**`, `/teacher`, and `/dashboard/**` enforce server-side session checks (`requireProfile`) and PostgreSQL Row Level Security (`active_role()`).
- **Demo mode disabled:** Demo login and `.local-library` filesystem reads are strictly disabled whenever Supabase is configured, whenever `VERCEL=1`, or whenever the hostname is not loopback.
- **No private offline caching:** The PWA service worker caches only `/offline.html` and `/icons/icon-192.png`; protected API responses return `Cache-Control: private, no-store`.

---

## 2. Required Accounts & Prerequisites

Before deploying, prepare the following accounts:

1. **GitHub** (Free account or organization) — hosts the private source repository and runs CI (`.github/workflows/ci.yml`).
2. **Supabase** (Free tier for initial staging/testing; **Pro plan recommended for active school production** to avoid 7-day inactivity pausing and to enable daily backups and 100 MiB uploads).
3. **Vercel** (Hobby free tier works for initial launch; Pro if commercial/team seats or higher bandwidth are required).
4. **Custom SMTP Provider** (recommended before inviting real students — e.g., Resend free tier, Postmark, Brevo, or school Google Workspace/Microsoft 365 SMTP) because Supabase's built-in mailer is strictly rate-limited (2–4 emails/hour) and intended only for testing.
5. **Domain Registrar** (optional, e.g., Cloudflare Registrar, Namecheap, Porkbun) for a school domain such as `library.newlifebibleschool.org`.
6. **Local Tools** (on the operator machine):
   - Node.js `>= 22` and `npm`
   - Git (`git`)
   - Supabase CLI (`npx supabase` or installed globally) for pushing SQL migrations

---

## 3. Environment Variables Reference

Configure these environment variables in **Vercel → Project → Settings → Environment Variables** (and keep a local copy only in `.env.local` / `tmp/.env.cloud`, which are gitignored).

| Variable | Scope | Exposure | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production & Preview | Client + Server | Supabase project URL, e.g. `https://<project-ref>.supabase.co`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production & Preview | Client + Server | Supabase **Publishable key** (`sb_publishable_...`) or legacy `anon` key. Safe for browser use; restricted by RLS. |
| `SUPABASE_SERVICE_ROLE_KEY` | Production & Preview | **Server-only (Secret)** | Supabase **Secret key** (`sb_secret_...`) or legacy `service_role` JWT. Used exclusively on the server for verified uploads, private PDF streaming, rate limiting, and user invitations. **Never prefix with `NEXT_PUBLIC_`.** |
| `APP_ORIGIN` | Production (exact URL) | Server-only | Exact HTTPS origin of the production website without a trailing slash, e.g. `https://library.newlifebibleschool.org`. Required for strict CSRF origin checking, `Secure` cookies, and invitation/recovery redirect links. |

> [!CAUTION]
> **NEVER** set `NLBS_DEMO=1` or `NLBS_LOCAL_LIBRARY_DIR` in Vercel or any production environment.
> **NEVER** commit `.env.local`, `tmp/.env.cloud`, `.local-library/`, or raw PDF files to GitHub.

---

## 4. Supabase Database, Auth & Storage Setup

### Step 4.1 — Create the Supabase Project
1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard) and click **New Project**.
2. Choose region **Southeast Asia (Singapore) — `ap-southeast-1`** (lowest latency for Cambodia and co-located with Vercel `sin1`).
3. Generate and store a strong database password in the school's password manager.
4. Once provisioned, open **Project Settings → API Keys** and note:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
   - Publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - Secret key (`SUPABASE_SERVICE_ROLE_KEY`)

### Step 4.2 — Apply Database Migrations
All schema tables, indexes, Row Level Security policies, SQL functions, audit triggers, seeded bilingual categories, and private Storage buckets live in `supabase/migrations/`:
- `20261204000000_library.sql` — core tables, RLS, RPCs, audit triggers, private Storage buckets (`book-documents`, `book-covers`) & restrictive Storage policies
- `20261204000001_categories.sql` — 14 bilingual (English & Khmer) Bible School categories
- `20261204000002_uploads.sql` — `pending_uploads`, `save_book`, `attach_verified_asset`, `admin_metrics`
- `20261204000003_settings.sql` — `save_settings`

Apply them using the Supabase CLI from inside `nlbs-library`:

```powershell
cd d:\NLBS26\Book\nlbs-library
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

*(Alternative if CLI access is restricted: paste and execute each of the 4 SQL files in exact chronological filename order inside **Supabase Dashboard → SQL Editor**.)*

### Step 4.3 — Verify Private Storage Buckets
Open **Supabase Dashboard → Storage → Buckets** and confirm:
- `book-documents` exists, is marked **Private** (`Public = false`), allows `application/pdf`, limit `100 MiB` (note: Supabase Free plan enforces a 50 MiB global upload cap per file; Pro allows up to 100 MiB+).
- `book-covers` exists, is marked **Private** (`Public = false`), allows `image/jpeg`, `image/png`, `image/webp`, limit `5 MiB`.

### Step 4.4 — Configure Supabase Auth & Email Templates
1. **Disable public self-signup:**
   Go to **Authentication → Sign In / Providers → Email** and ensure **Allow new users to sign up** is **OFF** (disabled). Keep **Confirm email** **ON**.
2. **Configure Redirect URLs:**
   Go to **Authentication → URL Configuration**:
   - **Site URL:** `https://your-production-domain` (must match `APP_ORIGIN` exactly, e.g., `https://library.newlifebibleschool.org` or initially `https://your-project.vercel.app`)
   - **Redirect URLs:** Add the exact callback URL:
     - `https://your-production-domain/auth/callback`
     - *(If staging/preview is used, add the staging origin's exact `/auth/callback` URL too — do not leave `localhost` in the production project.)*
3. **Update Email Templates (CRITICAL for Invitations & Password Resets):**
   Go to **Authentication → Email Templates**:
   - **Invite user** (`supabase/templates/invite.html`):
     ```html
     <h1>New Life Bible School invitation</h1>
     <p>Accept your invitation to set a password and open the library.</p>
     <p><a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=invite">Accept invitation</a></p>
     ```
   - **Reset Password** (`supabase/templates/recovery.html`):
     ```html
     <h1>Reset your NLBS Library password</h1>
     <p><a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=recovery">Set a new password</a></p>
     ```
   > [!IMPORTANT]
   > The `token_hash` link format is mandatory so server-initiated administrator invitations work cleanly on any browser or phone without requiring a pre-existing PKCE browser cookie.
4. **Configure Custom SMTP (Before Inviting Students):**
   Go to **Project Settings → Authentication → SMTP Settings**, enable Custom SMTP, and configure your school's verified sender domain (e.g., `library@newlifebibleschool.org`). Test with a staff email address first.

### Step 4.5 — Provision the First Administrator
1. Go to **Supabase Dashboard → Authentication → Users → Add user → Create new user**.
2. Enter the administrator's school email, set a strong password (minimum 12 characters), check **Auto Confirm User**, and create the user.
3. Copy the new user's **UUID**.
4. Open **Supabase Dashboard → SQL Editor** and run:

```sql
update public.profiles
set role = 'admin',
    display_name = 'School Administrator'
where id = 'REPLACE_WITH_ADMIN_AUTH_USER_UUID'
  and role = 'student'
returning id, display_name, role;
```

5. Confirm one row is returned with `role = 'admin'`. All future users (students, teachers, and additional admins) can be invited and managed directly inside the app at `/admin/people`.

---

## 5. Migrating Existing Books from `.local-library`

The workspace currently stores 4 real Khmer Bible School textbooks in the private, gitignored `.local-library/` directory (~9.6 MiB total):
- `servant-of-god` — *Steward of God's Sheep* / *អ្នកមើលខុសត្រូវ* (172 pages)
- `understanding-of-human` — *Understanding of Human* / *ការយល់ដឹងអំពីមនុស្ស* (111 pages)
- `church-overseers` — *Church Overseers* / *អភិបាលក្រុមជំនុំ* (118 pages)
- `attributes-of-leaders` — *Attributes of Leaders* / *គុណសម្បត្តិអ្នកដឹកនាំ* (117 pages)

Use the built-in migration script (`scripts/migrate-local-books.mjs`), which validates every PDF and cover, verifies that Storage buckets are private, extracts actual page counts and PDF outlines (TOC), uploads files to private Storage with constraint-compliant UUID paths, and rolls back Storage uploads if any database insert fails.

### Step 5.1 — Create a temporary local env file for migration (never commit)
Create `tmp/.env.cloud` (ignored by `.gitignore`) containing:
```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SECRET_OR_SERVICE_ROLE_KEY
APP_ORIGIN=https://YOUR_PRODUCTION_DOMAIN
```

### Step 5.2 — Run a Dry Run first (no writes)
```powershell
cd d:\NLBS26\Book\nlbs-library
node --env-file=tmp/.env.cloud scripts/migrate-local-books.mjs --dry-run
```
Verify that all 4 books report `[OK]` and `[DRY-RUN] Would INSERT ...`, and both private buckets pass verification.

### Step 5.3 — Execute the Migration (after approval)
```powershell
node --env-file=tmp/.env.cloud scripts/migrate-local-books.mjs --execute --uploaded-by YOUR_ADMIN_UUID
```

- Existing slugs are skipped automatically unless `--update-existing` is explicitly passed.
- Delete `tmp/.env.cloud` from your workstation once migration and verification are complete (or keep it in encrypted storage only).
- Future books can be uploaded directly by administrators in the web UI at **`/admin/books/new`** (uses signed direct-to-Storage uploads so large PDFs bypass Vercel's request body limit).

---

## 6. GitHub Repository & Automatic Vercel Deployment

### Step 6.1 — Push to a Private GitHub Repository
The Git repository is initialized at `d:\NLBS26\Book\nlbs-library` (keeping `.local-library/`, `.env*`, and the parent `Servant of God/` folder completely outside version control).

1. Create a **private** repository on GitHub (e.g., `nlbs-library`).
2. Authenticate GitHub CLI or Git credentials and push:
   ```powershell
   cd d:\NLBS26\Book\nlbs-library
   git status   # Confirm NO .env.local, NO .local-library/, NO PDFs are staged
   git add .
   git commit -m "Prepare NLBS Digital Library for production deployment"
   git branch -M main
   git remote add origin https://github.com/YOUR_ORG/nlbs-library.git
   git push -u origin main
   ```
3. GitHub Actions (`.github/workflows/ci.yml`) will automatically run lint, TypeScript checks, unit + PostgreSQL RLS integration tests, and production build on every push and pull request to `main`.

### Step 6.2 — Connect GitHub to Vercel
1. Sign in to [Vercel](https://vercel.com) and click **Add New → Project**.
2. Import the `nlbs-library` GitHub repository.
3. Verify build settings (auto-detected from `vercel.json` and `package.json`):
   - **Framework Preset:** Next.js
   - **Root Directory:** `./` *(if your repo root is `nlbs-library`; set to `nlbs-library` if you include the parent folder)*
   - **Node.js Version:** `22.x`
   - **Install Command:** `npm ci` *(triggers `postinstall` to copy PDF.js worker, cmaps, standard fonts, and WASM assets to `public/pdfjs/`)*
   - **Build Command:** `npm run build`
   - **Function Region:** Singapore (`sin1`) via `vercel.json`
4. Add the 4 environment variables from Section 3 (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`).
   - For the initial deployment before attaching a custom domain, set `APP_ORIGIN` to the assigned `https://<project>.vercel.app` URL (or update it right after adding your custom domain).
5. Click **Deploy**.
6. Every subsequent push to `main` triggers an automatic production deployment on Vercel; pull requests create isolated preview deployments.

---

## 7. Custom Domain Configuration

Once the site works on `https://<project>.vercel.app`, attach the school's domain (e.g., `library.newlifebibleschool.org`):

1. **In Vercel:** Go to **Project → Settings → Domains → Add Domain** and enter `library.newlifebibleschool.org`.
2. **In your DNS Provider:**
   - For a subdomain (`library.newlifebibleschool.org`): add a `CNAME` record pointing `library` → `cname.vercel-dns.com` (or the exact project-specific target shown by Vercel).
   - For an apex domain (`newlifebibleschool.org`): add the `A` record shown by Vercel (typically `76.76.21.21` or project-specific IP), and redirect `www.` → apex (or apex → `www.`) in Vercel so there is **one canonical origin**.
3. Wait for Vercel to automatically issue and verify the HTTPS TLS certificate.
4. **Update Origin & Redirect URLs (all 3 places must match exactly):**
   - **Vercel Environment Variables:** Set `APP_ORIGIN=https://library.newlifebibleschool.org` (no trailing slash), then trigger a **Redeploy** so HSTS/CSP and server env vars take effect.
   - **Supabase Auth → URL Configuration → Site URL:** `https://library.newlifebibleschool.org`
   - **Supabase Auth → URL Configuration → Redirect URLs:** `https://library.newlifebibleschool.org/auth/callback`

---

## 8. Post-Deployment Verification & Testing

### Automated Deployment Verification
Run the verification script against your Supabase project and live production URL:

```powershell
node --env-file=tmp/.env.cloud scripts/verify-deployment.mjs --env-check --supabase --url https://YOUR_PRODUCTION_DOMAIN
```

This verifies:
- Environment variable hygiene (`NLBS_DEMO` disabled, secret key not in `NEXT_PUBLIC_*`, HTTPS `APP_ORIGIN`).
- Private Storage buckets (`book-documents` and `book-covers` both have `public = false`), seeded categories, migrated books, and at least one active administrator.
- Live HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- Bilingual English (`lang="en"`) and Khmer (`lang="km"`) rendering.
- Anonymous requests to `/admin`, `/dashboard`, `/teacher` redirect to `/login`; anonymous requests to `/api/documents/*` return `401` with `Cache-Control: private, no-store`; untrusted `Origin` requests return `403`; demo login returns `403`.

### Manual Acceptance Checklist (All Devices)
Verify each workflow on **Desktop**, **iPhone (Safari)**, **Android (Chrome)**, and **Tablet**:
- [ ] **Student login:** Invite a test student via `/admin/people`, accept the email link, set a 12+ character password, and sign in at `/login`.
- [ ] **Browse & search:** Search in both English and Khmer, filter by category and language, toggle Grid/List view, toggle Light/Dark theme, and toggle `EN` / `ខ្មែរ`.
- [ ] **Authorized PDF reading:** Open a `school`-access book and read pages via `/read/[slug]`; verify zoom, fit-width/fit-page, continuous scroll, thumbnails, touch swipe, and keyboard arrows.
- [ ] **Unauthorized access denial:** Create or select a `restricted` book and verify the test student sees "Access restricted" and receives HTTP `403` on `/api/documents/[slug]` until granted access.
- [ ] **Progress, bookmarks & favorites:** Advance to page 5, bookmark page 5, favorite the book, log in on a second device (e.g., phone), and confirm page 5 resume, bookmark, and favorite persist.
- [ ] **Administrator book upload:** Upload a new PDF + cover at `/admin/books/new`, preview, publish, grant access, revoke access, and verify immediate `403` enforcement.
- [ ] **Persistence across redeploys:** Trigger a Vercel redeploy and confirm all books, accounts, permissions, bookmarks, and reading progress remain intact.
- [ ] **Settings:** Set the official school contact email under `/admin/settings`.

---

## 9. Backup & Recovery Procedures

> [!IMPORTANT]
> Supabase PostgreSQL backups store database rows and Storage metadata **only** — they do **not** include the actual PDF and cover binary objects in Storage. Always back up both PostgreSQL and Storage objects!

### 9.1 Database Backups
- **Managed Backups (Recommended):** On Supabase Pro, automatic daily backups are taken by Supabase (and optional Point-in-Time Recovery / PITR can be enabled).
- **Manual Logical Dump (Monthly / Before Major Changes):**
  ```sh
  # Schema backup
  npx supabase db dump --db-url "$SUPABASE_DB_URL" -f backups/schema-YYYY-MM-DD.sql
  # Data backup (public schema)
  npx supabase db dump --db-url "$SUPABASE_DB_URL" --data-only --use-copy -f backups/data-YYYY-MM-DD.sql
  ```
  Store backup archives in an encrypted, restricted school cloud drive (never in GitHub).

### 9.2 Private Storage Backups (PDFs & Covers)
- Maintain a master offline/encrypted copy of all original school PDFs, covers, and `.local-library/books.json` (plus a manifest mapping `bucket`, `object_path`, `size`, and `sha256` checksum).
- Periodically sync `book-documents` and `book-covers` using Supabase Storage's S3-compatible endpoint (configured under **Supabase → Project Settings → Storage → S3 Access Keys**) with `rclone` or AWS CLI to an encrypted school backup bucket/drive.

### 9.3 Recovery Procedure
1. **Always restore to an isolated staging Supabase project first** — never overwrite production blindly.
2. Verify PostgreSQL major version (`17`), Auth settings (signup disabled, SMTP, redirect allow list), and private bucket creation (`book-documents`, `book-covers`).
3. Restore database schema & data (or trigger Supabase Dashboard restore / PITR).
4. Restore Storage objects to their exact `pdf_path` and `cover_path` locations (`<book_id>/<uuid>.<ext>`), verify file counts & checksums against `public.books`.
5. Run `npm run verify:deploy -- --supabase --url <staging-url>` and complete a protected PDF reading test before switching production DNS / environment variables.

---

## 10. Ongoing Maintenance & Estimated Monthly Costs

### Estimated Monthly Cost Options

| Component | Starter / Pilot Tier (Testing & Small Class) | Recommended School Production Tier | Notes |
| :--- | :--- | :--- | :--- |
| **Vercel** (App Hosting & CDN) | **\$0 / month** (Hobby) | **\$0 / month** (Hobby) or **\$20 / month** (Pro) | Hobby includes HTTPS, CI deploys, `sin1` region, 100 GB bandwidth/mo. Upgrade to Pro if team seats or higher bandwidth are needed. |
| **Supabase** (Postgres, Auth, Storage) | **\$0 / month** (Free) | **\$25 / month** (Pro) | **Free tier caveats:** pauses after 7 days of inactivity, 500 MB DB, 1 GB Storage, 50 MB max/file, no automated backups. **Pro** removes pausing, provides 8 GB DB, 100 GB Storage, 100+ MiB files, 250 GB egress, and daily automated backups. |
| **Transactional Email (SMTP)** | **\$0 / month** (Resend Free: 3,000 emails/mo) | **\$0 / month** (Resend Free or school Google Workspace) | Needed for reliable student invitation & password reset emails. |
| **Custom Domain** (optional) | ~**\$1 / month** (~\$10–\$15/year) | ~**\$1 / month** (~\$10–\$15/year) | Optional; free `*.vercel.app` subdomain works out of the box. |
| **Estimated Total** | **\$0 – \$1 / month** | **~\$26 / month** (or **\$46/mo** with Vercel Pro) | Predictable, low-maintenance serverless stack with zero VMs to patch. |

### Routine Maintenance Schedule
- **Weekly:** Check `/admin` Overview audit activity and Vercel deployment/error logs; confirm student invitations deliver cleanly.
- **Monthly:** Run `npm audit --omit=dev` and apply security updates via PR; verify Supabase Storage & egress usage; verify backup archive integrity.
- **Per Semester:** Create new academic year/semester/classes in `/admin/courses`, enroll incoming students, archive graduated/inactive accounts by suspending them in `/admin/people`, and rotate `SUPABASE_SERVICE_ROLE_KEY` if staff with infrastructure access changes.

---

## 11. Telegram Bot & Mini App (`@NewLifeBibleSchoolBot`)

For complete setup, environment variables (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`), Supabase session migration (`20261208000000_telegram_bot.sql`), and live webhook registration instructions, see [docs/TELEGRAM_BOT.md](docs/TELEGRAM_BOT.md).
