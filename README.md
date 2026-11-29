# GPS Attendance System

A responsive GPS attendance application built with React, Vite, Supabase, and Leaflet. Attendance verification is enforced by a Postgres RPC function and RLS policies.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and enter a Supabase project's URL and anon key.
3. Apply `supabase/migrations/20261129133745_init.sql` and `20261129133746_views.sql` and `20261129133747_hardening.sql` to staging first.
4. Start the app:
   ```bash
   npm run dev
   ```
5. Sign up, then create the first admin by running this in the Supabase SQL editor:
   ```sql
   update public.profiles set role = 'admin' where id = '<USER_UUID>';
   ```

## Main routes

- `/login`, `/signup`, `/forgot-password`, `/reset-password`
- `/` active sessions
- `/attend/:sessionId` live GPS verification
- `/history` personal attendance history
- `/admin/venues` venue map and radius management
- `/admin/sessions` session scheduling
- `/admin/attendance` paginated reports and CSV export

## Security

Never commit `service_role` credentials. The frontend only uses the public Supabase URL and anon key. Admin changes and attendance writes are protected by RLS and database rules.

## Build

```bash
npm run build
```
