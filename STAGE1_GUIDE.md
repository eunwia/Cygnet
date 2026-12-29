# Cygnet — Stage 1 Setup & Security Verification Guide

## What Is Built in Stage 1
- **Branding & Design**: Original thin-line swan icon (`src/components/SwanLogo.tsx`, `public/icon.svg`, `public/manifest.webmanifest`), cream background (`#F6F3EE`), beige header (`#E9E1D5`), light & dark mode (`src/components/ThemeToggle.tsx`), and time-of-day greeting (`"Good morning, little swan"`, etc.).
- **Authentication & Security**:
  - Email + password login (`/login`) with **no public sign-up**.
  - Mandatory Two-Factor Authentication (TOTP authenticator app): first-time setup (`/mfa-setup`) and login challenge (`/mfa-verify`).
  - Route protection (`src/middleware.ts` & `src/lib/supabase/middleware.ts`): every page except `/login`, `/forgot-password`, `/reset-password`, and `/auth/callback` requires a signed-in session **with completed 2FA (`aal2`)**.
  - Server-side rate limiting (`src/lib/rate-limit.ts`) on `/api/auth/login`, `/api/auth/mfa/verify`, and `/api/auth/forgot-password`.
  - Logout button (`src/components/LogoutButton.tsx`) and 30-minute inactivity auto-logout (`src/components/InactivityGuard.tsx`).
  - Password reset flow (`/forgot-password` -> email link -> `/auth/callback` -> `/reset-password`).
  - Row Level Security (`supabase/migrations/001_stage1_security.sql`) on `profiles`, `private_notes`, and the private `cygnet-media` storage bucket requiring `auth.uid()` **and** `aal = 'aal2'`.

---

## Beginner-Friendly Setup

### 1. Create Your Free Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a free account & new project (name it `cygnet`).
2. In **Authentication -> Sign In / Providers -> Email**, turn **OFF** *"Allow new users to sign up"* (or disable sign-ups in **Authentication -> Settings**).
3. In **Authentication -> Multi-Factor**, make sure **TOTP (App Authenticator)** is enabled.
4. Create your **one** account in **Authentication -> Users -> Add user -> Create new user** (check *Auto Confirm User*).
5. Open **SQL Editor -> New query**, paste the contents of `supabase/migrations/001_stage1_security.sql`, and click **Run**.
6. In **Project Settings -> API**, copy your **Project URL** and **anon public key**.

### 2. Configure Environment Variables
1. Copy `.env.example` to `.env.local` in `C:\projects\Cygnet`.
2. Fill in:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
3. Never put `SUPABASE_SERVICE_ROLE_KEY` in any `NEXT_PUBLIC_*` variable.

### 3. Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`:
- You will be redirected to `/login`.
- Sign in with your email and password -> you will be sent to `/mfa-setup` to scan the QR code with your authenticator app and enter the 6-digit code.
- Once verified, you'll land on the Stage 1 home page with the **RLS Security Check (`private_notes`)** card.

---

## How to Confirm Nobody Else Can See Your Data

### Test 1: Signed-out visitor
1. Save a test note in the **RLS Security Check** card on `/`.
2. Open an **Incognito / Private** browser window and visit `http://localhost:3000/` — confirm it immediately redirects to `/login`.
3. Test the Supabase REST API directly without a session (PowerShell):
   ```powershell
   $url = "https://YOUR_PROJECT_ID.supabase.co"
   $anon = "YOUR_SUPABASE_ANON_KEY"
   Invoke-RestMethod -Uri "$url/rest/v1/private_notes?select=*" -Headers @{ apikey = $anon; Authorization = "Bearer $anon" }
   ```
   **Expected result**: `[]` (empty array — 0 rows returned). Attempting a `POST` to insert a row will return `401 Unauthorized` / `403` RLS violation.

### Test 2: Another account (or an account before 2FA)
1. Temporarily create a second test user in **Supabase -> Authentication -> Users**.
2. Sign in as that second user (or query with their JWT before/after 2FA).
3. **Expected result**:
   - Without completing 2FA (`aal1`), RLS `is_authenticated_aal2()` returns `false`, so all reads and writes are blocked.
   - Even with 2FA completed, `auth.uid() = user_id` ensures the second user sees **0** of your `private_notes`, `profiles`, or `cygnet-media` files.
4. Delete the temporary test user in Supabase when finished.

---

## Free Deployment (Vercel + Supabase)
1. Push this repository to a **private** GitHub repo.
2. Go to [vercel.com](https://vercel.com), import your private repo (Hobby plan is free).
3. Add the same 3 environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL=https://your-app.vercel.app`) in Vercel Project Settings.
4. In **Supabase -> Authentication -> URL Configuration**, add `https://your-app.vercel.app/**` to **Redirect URLs** and set **Site URL** to `https://your-app.vercel.app`.
5. On your phone, open the Vercel URL in Safari/Chrome and tap **Add to Home Screen** — the Cygnet swan icon will appear on your home screen.
