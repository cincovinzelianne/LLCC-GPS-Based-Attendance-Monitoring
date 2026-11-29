# GPS Attendance System: Implementation Plan

**Stack:** React (Vite) + Supabase (Auth + Postgres + RLS + RPC) + Leaflet/OpenStreetMap
**Hosting:** All free tier (Render Static Site for frontend, Supabase Free for backend)
**Target scale:** ~700+ users, daily attendance, GPS radius check

> Note: Free-tier limits change over time. Re-verify at https://supabase.com/pricing and https://render.com/docs/free before go-live.

---

## 1. Goals and Scope

### 1.1 What the system does
1. Users sign up / log in.
2. Admin creates **venues** (map point + radius in meters) and **sessions** (a venue + a time window).
3. A user opens the app, the browser gets their GPS position, and the user taps **"Mark Attendance"**.
4. The **database** (not the frontend) checks: authenticated, session active, inside time window, GPS accuracy acceptable, inside radius. If all pass, the attendance is recorded once.
5. Admin views and exports attendance records.

### 1.2 Out of scope (for v1)
- Native mobile app (use responsive web / PWA).
- Face recognition or biometric verification.
- Payroll or grading integrations.

### 1.3 Roles
| Role | Can do |
|---|---|
| `user` | Sign up, log in, view own attendance, mark attendance |
| `admin` | Everything a user can, plus manage venues/sessions, view all attendance, export CSV |

---

## 2. Architecture

```
┌──────────────────────┐        HTTPS         ┌────────────────────────────────┐
│  React SPA (Vite)    │ ───────────────────► │  Supabase                      │
│  Render Static Site  │                      │  ├─ Auth (email + password)    │
│  ├─ Leaflet map      │ ◄─────────────────── │  ├─ Postgres + RLS             │
│  ├─ Geolocation API  │                      │  ├─ RPC: mark_attendance()     │
│  └─ TanStack Query   │                      │  └─ REST (PostgREST)           │
└──────────────────────┘                      └────────────────────────────────┘
          ▲                                                  ▲
          │ tiles (no key)                                   │ keep-alive ping
          ▼                                                  │
   OpenStreetMap tiles                              GitHub Actions (cron)
```

### 2.1 Key design decisions
| Decision | Reason |
|---|---|
| No custom backend (no Laravel) | Fewer moving parts, no cold starts, nothing to spin down, $0 |
| Radius check inside a Postgres function | Frontend can be tampered with; DB is the source of truth |
| RLS on every table | The anon key is public; RLS is the real security boundary |
| Users cannot insert into `attendance` directly | Only `mark_attendance()` (SECURITY DEFINER) can write |
| Separate staging and prod Supabase projects | Free plan allows 2 active projects; safe load testing |

---

## 3. Tech Stack Requirements

### 3.1 Frontend
| Item | Purpose |
|---|---|
| Node.js (current LTS) + npm | Tooling |
| React + Vite | UI and build |
| React Router | Routing |
| `@supabase/supabase-js` | Auth + DB + RPC client |
| `@tanstack/react-query` | Data fetching, caching, retries |
| `leaflet` + `react-leaflet` | Maps |
| Tailwind CSS (optional) | Styling |
| `zod` + `react-hook-form` (optional) | Form validation |
| `papaparse` | CSV export |
| `vite-plugin-pwa` (optional) | Installable PWA + offline app shell |

### 3.2 Backend (managed by Supabase)
- Supabase Auth, Postgres, PostgREST, Row Level Security
- SQL migrations (kept in repo under `supabase/migrations/`)

### 3.3 Tooling
| Item | Purpose |
|---|---|
| Git + GitHub | Version control, CI |
| Supabase CLI (optional) | Local dev, migrations |
| GitHub Actions | Keep-alive cron, optional CI build |
| k6 (or Locust) | Load testing |
| Postman / Insomnia | RPC testing |

### 3.4 Accounts needed (all free)
1. GitHub
2. Supabase (2 projects: `attendance-staging`, `attendance-prod`)
3. Render (Static Site hosting)
4. SMTP provider for sign-up emails (e.g. Brevo, Resend, or similar). Optional but recommended (see 6.3).
5. Cloudflare (optional: Turnstile CAPTCHA)

---

## 4. Free-Tier Capacity Check

| Resource | Free limit (verify) | Expected usage | Verdict |
|---|---|---|---|
| Monthly active users | 50,000 | ~700 | ✅ ~1.4% |
| Database size | 500 MB | ~100-200 bytes per attendance row; 700 users × 1 session/day × 365 days ≈ 255k rows ≈ 25-50 MB | ✅ |
| Egress | 5 GB / month | Small JSON payloads | ✅ |
| File storage | 1 GB | Not used | ✅ |
| Projects | 2 active | staging + prod | ✅ (full) |
| Inactivity | Pause after 1 week | Need keep-alive during breaks | ⚠️ |
| Backups | Not included on free | Manual export schedule | ⚠️ |
| Compute | Shared CPU, 500 MB RAM | RPC is a single insert + math | ✅ |

---

## 5. Phased Implementation

### Phase 0: Planning and Accounts (0.5 day)
**Tasks**
- Create GitHub repo `attendance-app`.
- Create Supabase projects: `attendance-staging` and `attendance-prod`.
- Decide: TypeScript or JavaScript (this plan shows JS; TS is a drop-in upgrade).
- Decide attendance rules (see 5.0.1).

**5.0.1 Business rules to decide now**
| Rule | Suggested default |
|---|---|
| Time window | Session `starts_at` to `ends_at` |
| GPS accuracy validation | Reported accuracy plus distance to venue center must fit within the venue radius |
| Default radius | 100 m (minimum recommended 50 m; increase for larger venues) |
| Attendance per user per session | 1 |
| Late marking | Optional: `late_after` column to flag late |
| Sign-up fields | Full name, student/employee ID, email |

**Done when:** repos and projects exist, rules written down.

---

### Phase 1: Database, RLS and Functions (1-2 days)
**Tasks**
1. Run the SQL in Section 7 on **staging** first.
2. Create the first admin by hand (Section 7.6).
3. Test each policy and RPC using the Supabase SQL editor and Postman.

**Done when**
- A normal user cannot read other users' attendance.
- A normal user cannot insert into `attendance` directly.
- `mark_attendance()` rejects: outside radius, outside time window, bad accuracy, duplicate, unauthenticated.

---

### Phase 2: Frontend Scaffold and Auth (2-3 days)
**Tasks**
```bash
npm create vite@latest attendance-app -- --template react
cd attendance-app
npm i @supabase/supabase-js @tanstack/react-query react-router-dom leaflet react-leaflet papaparse
npm i -D tailwindcss   # optional
```
- Create `src/lib/supabase.js` (Section 14.2).
- Build: Login, Sign-up, Forgot/Reset password, Protected routes, Role-based routes.
- Load the user's `profiles` row after login (for role).
- Create `.env.local` (Section 11).

**Done when:** user can register, confirm email (if enabled), log in, log out, and an admin sees admin routes while a user does not.

---

### Phase 3: Admin: Venues and Sessions (2-3 days)
**Tasks**
- Admin **Venue form** with Leaflet map: click to pick, "use my current location" button, radius slider, circle preview (Section 10.3).
- Venue list (edit, delete).
- Admin **Session form**: choose venue, title, start/end datetime, active toggle.
- Session list.

**Done when:** admin can create a venue by clicking the map with a visible radius circle, then schedule a session at that venue.

---

### Phase 4: Attendance + GPS Rendering (3-4 days)
**Tasks**
- User dashboard: list of today's/active sessions.
- Attendance page for a session:
  - Request location permission with a clear explanation.
  - Show map with venue circle + user marker + accuracy circle.
  - Live distance display and status: ✅ Inside / ❌ Outside / ⏳ Getting location.
  - "Mark Attendance" button (enabled only when client-side check passes; server still re-checks).
- Call `supabase.rpc('mark_attendance', ...)`.
- Friendly error messages mapped from RPC errors.
- "My attendance history" page.

**Done when:** a user physically inside the radius can mark attendance; a user outside gets a clear rejection; double-tap does not create duplicates.

---

### Phase 5: Reports and Export (1-2 days)
**Tasks**
- Admin attendance table: filter by session, date, user; pagination.
- CSV export (`papaparse`).
- Summary counts per session (present count).
- Optional: absent list (users minus attendance for that session).

**Done when:** admin can pick a session and download a correct CSV.

---

### Phase 6: Security Hardening and Optimization (2 days)
**Tasks**
- Apply everything in Sections 8, 12 and 13.
- Enable CAPTCHA on sign-up (optional).
- Configure custom SMTP.
- Add security headers on the static host.
- Add the keep-alive GitHub Action (Section 15.3).

**Done when:** security checklist (Section 17) is fully ticked.

---

### Phase 7: Testing (2-3 days)
| Test type | What |
|---|---|
| Unit | `distanceMeters()` helper, form validation |
| RLS tests | Log in as user A, try reading user B's rows; try direct insert; try role escalation |
| RPC tests | Edge cases: radius boundary, exact window start/end, accuracy limit |
| Device tests | iPhone Safari, Android Chrome, desktop; permission denied; GPS off |
| Real-world | Walk to venue edge, test indoor accuracy, adjust default radius |
| Load test | k6 on **staging**: ramp to ~700 virtual users over several minutes, then a spike scenario |

**Done when:** no RLS leaks, load test p95 latency acceptable, indoor radius tuned.

---

### Phase 8: Deployment and Go-Live (1 day)
1. Run migrations on **prod** Supabase.
2. Create the prod admin.
3. Render → New → **Static Site** → connect GitHub repo.
   - Build command: `npm install && npm run build`
   - Publish directory: `dist`
   - Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (prod values)
   - Add rewrite rule: `/*` → `/index.html` (for SPA routing)
4. Enable the keep-alive workflow with prod secrets.
5. Run a pilot with a small group, then roll out to everyone.

---

### Phase 9: Maintenance (ongoing)
- Weekly (or per semester): manual database export/backup.
- Monitor Supabase dashboard: DB size, egress, auth users.
- Review attendance anomalies (Section 8.5).
- Re-check free-tier limits each quarter.
- Decide on Pro plan upgrade if you outgrow limits or need automatic backups.

---

## 6. Setup Details

### 6.1 Local setup
```bash
git clone <repo> && cd attendance-app
cp .env.example .env.local     # fill in staging values
npm install
npm run dev
```

### 6.2 Supabase project settings
- **Auth → Providers:** Email enabled.
- **Auth → URL Configuration:** Site URL = your Render URL; add `http://localhost:5173` to redirect URLs for dev.
- **Auth → Email:** decide on email confirmation (recommended ON for production).
- **Auth → Password:** set a sensible minimum length.
- **Database → Backups:** (free has none) schedule manual exports.

### 6.3 Email (sign-up / reset)
Supabase's built-in email sender is intended for light testing and is rate-limited. For 700 users signing up in a short window, configure **custom SMTP** (supported on the free plan) with your own provider. Check the current built-in email limits in the Supabase docs before launch day.

---

## 7. Database Schema and SQL

> Run in the Supabase SQL editor (staging first). Keep a copy in `supabase/migrations/0001_init.sql`.

### 7.1 Tables
```sql
-- PROFILES (one row per auth user)
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  student_id  text unique,
  role        text not null default 'user' check (role in ('user','admin')),
  created_at  timestamptz not null default now()
);

-- VENUES
create table public.venues (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  radius_m    integer not null default 100 check (radius_m between 20 and 1000),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

-- SESSIONS (an event at a venue within a time window)
create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues(id) on delete restrict,
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  late_after  timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- ATTENDANCE
create table public.attendance (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  session_id   uuid not null references public.sessions(id) on delete cascade,
  lat          double precision not null,
  lng          double precision not null,
  accuracy_m   double precision,
  distance_m   double precision not null,
  status       text not null default 'present' check (status in ('present','late')),
  created_at   timestamptz not null default now(),
  unique (user_id, session_id)
);

-- INDEXES
create index idx_attendance_session on public.attendance(session_id);
create index idx_attendance_user_time on public.attendance(user_id, created_at desc);
create index idx_sessions_start on public.sessions(starts_at);
```

### 7.2 Auto-create profile on sign-up
```sql
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, student_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'student_id', '')
  );
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
```
> `role` is **never** read from user metadata, so users cannot self-promote to admin.

### 7.3 Helper functions
```sql
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.distance_m(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) returns double precision language sql immutable as $$
  select 6371000 * 2 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) *
    power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

-- keep-alive endpoint (no data access)
create or replace function public.ping()
returns text language sql stable as $$ select 'ok'; $$;
```

### 7.4 The core RPC: `mark_attendance`
```sql
create or replace function public.mark_attendance(
  p_session_id uuid,
  p_lat        double precision,
  p_lng        double precision,
  p_accuracy   double precision default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid   uuid := auth.uid();
  s     public.sessions%rowtype;
  v     public.venues%rowtype;
  dist  double precision;
  stat  text := 'present';
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  if p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  select * into s from public.sessions where id = p_session_id and is_active;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;

  if now() < s.starts_at or now() > s.ends_at then
    raise exception 'OUTSIDE_TIME_WINDOW';
  end if;

  if p_accuracy is null or p_accuracy < 0 then
    raise exception 'INVALID_GPS_ACCURACY';
  end if;

  select * into v from public.venues where id = s.venue_id;
  dist := public.distance_m(p_lat, p_lng, v.lat, v.lng);

  if dist > v.radius_m then
    raise exception 'OUTSIDE_RADIUS:%', round(dist);
  end if;

  if dist + p_accuracy > v.radius_m then
    raise exception 'GPS_ACCURACY_OUTSIDE_RADIUS';
  end if;

  if s.late_after is not null and now() > s.late_after then
    stat := 'late';
  end if;

  insert into public.attendance (user_id, session_id, lat, lng, accuracy_m, distance_m, status)
  values (uid, p_session_id, p_lat, p_lng, p_accuracy, dist, stat)
  on conflict (user_id, session_id) do nothing;

  if not found then raise exception 'ALREADY_MARKED'; end if;

  return jsonb_build_object('status', stat, 'distance_m', round(dist));
end $$;

revoke all on function public.mark_attendance(uuid, double precision, double precision, double precision) from public, anon;
grant execute on function public.mark_attendance(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.ping() to anon, authenticated;
```

### 7.5 Row Level Security
```sql
alter table public.profiles   enable row level security;
alter table public.venues     enable row level security;
alter table public.sessions   enable row level security;
alter table public.attendance enable row level security;

-- PROFILES
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

-- users may only edit their own name (not role)
revoke update on public.profiles from authenticated, anon;
grant  update (full_name) on public.profiles to authenticated;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- VENUES
create policy "venues: read" on public.venues
  for select to authenticated using (true);
create policy "venues: admin write" on public.venues
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- SESSIONS
create policy "sessions: read" on public.sessions
  for select to authenticated using (true);
create policy "sessions: admin write" on public.sessions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ATTENDANCE: read only; writes go through mark_attendance()
create policy "attendance: read own or admin" on public.attendance
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.attendance from authenticated, anon;
```

### 7.6 Create the first admin (manual, one time)
Sign up normally in the app, then in the SQL editor:
```sql
update public.profiles set role = 'admin' where id = '<USER_UUID>';
```

---

## 8. Auth and Security

### 8.1 Auth design
- Supabase Auth, **email + password**.
- Session is stored by the Supabase client and auto-refreshed.
- On app load: `supabase.auth.getSession()`, subscribe to `onAuthStateChange`.
- Fetch `profiles` row to get `role`; store in an `AuthContext`.
- **UI role checks are cosmetic only.** Real enforcement is RLS and RPC.

### 8.2 Threat model and mitigations
| Threat | Mitigation |
|---|---|
| User edits frontend to skip radius check | Radius check lives in the DB function |
| User calls REST API directly to insert attendance | No insert privilege or policy on `attendance` |
| User reads others' data | RLS select policies scoped to `auth.uid()` |
| User self-promotes to admin | `role` not writable by users; not taken from metadata |
| Leaked `service_role` key | Never put it in the frontend or repo |
| Brute-force login / bot sign-ups | Supabase auth rate limits + optional CAPTCHA (Turnstile) |
| Duplicate marking (double-tap, retries) | `unique(user_id, session_id)` + `on conflict do nothing` |
| XSS | React escapes by default; avoid `dangerouslySetInnerHTML`; set CSP |
| Man-in-the-middle | HTTPS only (Render and Supabase provide TLS) |

### 8.3 GPS spoofing: realistic expectations
Browser GPS can be faked (fake-GPS apps, dev tools). It cannot be fully prevented on the web. Reduce it:
1. Enforce the **time window** (done in RPC).
2. Reject poor **accuracy** (done in RPC).
3. One attendance per user per session (done).
4. Record `lat/lng/accuracy/distance` per row for audit.
5. Flag anomalies (Section 8.5).
6. Optional stronger mode: **require a QR code displayed at the venue** in addition to GPS.

### 8.4 Privacy
- Tell users on the sign-up/attendance screen that location is collected **only when marking attendance**.
- Do not track location continuously or store location trails.
- Decide a retention period (e.g. delete raw coordinates after N months, keep only status/time).
- Restrict admin access to the minimum number of people.

### 8.5 Anomaly review queries (admin / maintenance)
```sql
-- many users with identical coordinates (possible shared spoof)
select lat, lng, count(*) c from public.attendance
where session_id = '<SESSION_ID>' group by lat, lng having count(*) > 5 order by c desc;

-- suspiciously perfect accuracy or distance 0
select * from public.attendance where distance_m = 0 or accuracy_m = 0;
```

---

## 9. Frontend Routes

| Route | Access | Page |
|---|---|---|
| `/login` | public | Login |
| `/signup` | public | Sign-up |
| `/forgot-password`, `/reset-password` | public | Password recovery |
| `/` | user | Dashboard (active sessions) |
| `/attend/:sessionId` | user | GPS map + mark attendance |
| `/history` | user | My attendance |
| `/admin` | admin | Overview |
| `/admin/venues` | admin | Venue list + map form |
| `/admin/sessions` | admin | Session list + form |
| `/admin/attendance` | admin | Reports + CSV export |

---

## 10. GPS and Map Rendering

### 10.1 Rules
- Geolocation **requires HTTPS** (localhost is fine in dev).
- Ask for permission at the moment the user opens the attendance page, with an explanation.
- Use `enableHighAccuracy: true`, `maximumAge: 0`, `timeout: 10000-15000`.
- Use `watchPosition` on the attendance screen so the map updates live, and take the **best (lowest accuracy value) reading** to submit.
- The client-side inside/outside check is **UX only**. The server decides.

### 10.2 Helper: `src/lib/geo.js`
```js
export function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
```

### 10.3 Hook: `src/hooks/useGeolocation.js`
```js
import { useEffect, useRef, useState } from 'react';

export function useGeolocation({ enabled = true } = {}) {
  const [pos, setPos] = useState(null);       // best reading { lat, lng, accuracy }
  const [error, setError] = useState(null);
  const best = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setError('GEOLOCATION_UNSUPPORTED');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const reading = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
        };
        // keep the most accurate fix, but always show the latest on the map
        if (!best.current || reading.accuracy <= best.current.accuracy) best.current = reading;
        setPos(reading);
        setError(null);
      },
      (e) => setError(e.code === 1 ? 'PERMISSION_DENIED' : e.code === 3 ? 'TIMEOUT' : 'POSITION_UNAVAILABLE'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);

  return { pos, getBest: () => best.current, error };
}
```

### 10.4 Attendance map component (user side)
```jsx
import { MapContainer, TileLayer, Circle, Marker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

export default function AttendanceMap({ venue, pos }) {
  return (
    <MapContainer center={[venue.lat, venue.lng]} zoom={17} style={{ height: 320 }}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      {/* allowed area */}
      <Circle center={[venue.lat, venue.lng]} radius={venue.radius_m} />
      {/* user position + GPS accuracy ring */}
      {pos && (
        <>
          <Marker position={[pos.lat, pos.lng]} />
          <Circle center={[pos.lat, pos.lng]} radius={pos.accuracy} pathOptions={{ dashArray: '4' }} />
        </>
      )}
    </MapContainer>
  );
}
```

### 10.5 Calling the RPC
```js
const { data, error } = await supabase.rpc('mark_attendance', {
  p_session_id: sessionId,
  p_lat: best.lat,
  p_lng: best.lng,
  p_accuracy: best.accuracy,
});
```

### 10.6 Error message mapping
| RPC error | Message to show |
|---|---|
| `NOT_AUTHENTICATED` | Please log in again. |
| `SESSION_NOT_FOUND` | This session is not available. |
| `OUTSIDE_TIME_WINDOW` | Attendance is not open right now. |
| `GPS_ACCURACY_TOO_LOW` | GPS signal is weak. Move to an open area and try again. |
| `OUTSIDE_RADIUS:<n>` | You are about *n* m from the venue. Move closer. |
| `ALREADY_MARKED` | You have already marked attendance. |
| Permission denied | Enable location access in your browser settings. |

### 10.7 Map notes
- **Tiles:** OpenStreetMap's public tile server is for light usage. For heavier traffic, use a tile provider with a free tier (needs an API key) or self-host. Always keep the attribution.
- **Leaflet marker icons** break under Vite unless you import the icon images manually (use the fix from the earlier setup).
- **Lazy-load** map pages (Leaflet is heavy): `const AttendanceMap = lazy(() => import(...))`.

---

## 11. API Keys and Environment Variables

| Variable / Key | Where used | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | No (public) |
| `VITE_SUPABASE_ANON_KEY` | Frontend | No (public, protected by RLS) |
| `service_role` key | **Never in frontend.** Only for trusted scripts run locally if ever needed | **YES, never commit** |
| SMTP host / user / password | Configured inside the Supabase dashboard | Yes |
| OSM tiles | none | n/a |
| Cloudflare Turnstile site key (optional) | Frontend | No |
| Turnstile secret (optional) | Supabase Auth settings | Yes |
| GitHub Actions secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Keep-alive workflow | Yes (stored as secrets) |

`.env.example`
```
VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```
Add `.env*` (except `.env.example`) to `.gitignore`.

---

## 12. Caching Strategy

No Redis or server cache is needed. Use layers:

| Layer | What | How |
|---|---|---|
| **TanStack Query** | Venues, sessions, profile, history | `staleTime` 1-5 min for venues/sessions; shorter for "active sessions"; retry with backoff |
| **Static assets** | JS/CSS/images | Fingerprinted filenames from Vite + long `Cache-Control` (static host does this by default) |
| **PWA / Service worker** (optional) | App shell | `vite-plugin-pwa` caches the shell so the app loads fast; **do not cache RPC/attendance calls** |
| **Auth session** | Login state | Supabase client persists the session so users stay logged in |
| **Do NOT cache** | `mark_attendance` result, "am I inside" check | Always live |

```js
// src/lib/queryClient.js
import { QueryClient } from '@tanstack/react-query';
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 2, refetchOnWindowFocus: false } },
});
```

---

## 13. Optimization

### 13.1 Database
- Indexes already included for the hot paths (session lookup, user history).
- The attendance write is a single indexed insert; the radius check is pure math (cheap).
- Select only needed columns (`select('id,title,starts_at,ends_at')` not `*`).
- **Paginate** admin tables (`.range(from, to)`); never load all rows.
- Optional: view for admin summary counts:
```sql
create view public.session_attendance_counts with (security_invoker = true) as
select session_id, count(*) as present_count from public.attendance group by session_id;
```

### 13.2 Frontend
- Code-split routes with `React.lazy` (admin pages + map pages load only when needed).
- Keep the map out of the initial bundle.
- Debounce slider/inputs on admin forms.
- Disable the Mark button while the request is in flight (prevents double submit).
- Compress/optimize any images; prefer SVG icons.
- Run `npm run build` and check bundle size (e.g. `vite-bundle-visualizer`).

### 13.3 Login/traffic spikes
- 700 users is light for Supabase. Auth hashing is handled by Supabase, not your server.
- Keep sessions long-lived so users do not log in daily.
- Give attendance a **time window** (not a single exact minute) so submissions spread out.
- Load test on staging before launch (Phase 7).

### 13.4 Network / UX
- Show skeleton loaders; show GPS status early ("Getting location...").
- Retry once on network failure; show clear offline message.

---

## 14. File Structure

```
attendance-app/
├─ .github/
│  └─ workflows/
│     └─ keepalive.yml
├─ supabase/
│  └─ migrations/
│     ├─ 0001_init.sql          # tables, functions, RLS
│     └─ 0002_views.sql         # optional views
├─ public/
│  └─ icons/                    # PWA icons (optional)
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx
│  ├─ app/
│  │  ├─ router.jsx             # routes
│  │  ├─ providers.jsx          # QueryClient + AuthProvider
│  │  └─ guards.jsx             # ProtectedRoute, AdminRoute
│  ├─ lib/
│  │  ├─ supabase.js            # client
│  │  ├─ queryClient.js
│  │  ├─ geo.js                 # distanceMeters()
│  │  └─ errors.js              # RPC error → friendly message
│  ├─ hooks/
│  │  ├─ useAuth.js
│  │  ├─ useGeolocation.js
│  │  └─ useActiveSessions.js
│  ├─ features/
│  │  ├─ auth/                  # LoginForm, SignupForm, ResetForm
│  │  ├─ attendance/            # AttendancePage, AttendanceMap, MarkButton, History
│  │  └─ admin/
│  │     ├─ venues/             # VenueForm (map picker), VenueList
│  │     ├─ sessions/           # SessionForm, SessionList
│  │     └─ reports/            # AttendanceTable, ExportCsvButton
│  ├─ components/               # Button, Input, Card, Spinner, Toast, Layout
│  ├─ pages/                    # thin route-level pages
│  └─ styles/
│     └─ index.css
├─ .env.example
├─ .gitignore
├─ index.html
├─ package.json
├─ vite.config.js
├─ Plan.md
└─ README.md
```

### 14.2 `src/lib/supabase.js`
```js
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

---

## 15. Connections and Deployment

### 15.1 Connection map
| From | To | How |
|---|---|---|
| Browser | Render Static Site | HTTPS, serves built React files |
| React app | Supabase | `supabase-js` over HTTPS using URL + anon key |
| React app | OSM tile server | Direct tile requests from browser |
| Supabase Auth | SMTP provider | Configured in Supabase dashboard |
| GitHub Actions | Supabase | Keep-alive `ping()` call |
| GitHub | Render | Auto-deploy on push to `main` |

### 15.2 Render Static Site config
- **Build command:** `npm install && npm run build`
- **Publish directory:** `dist`
- **Environment variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- **Redirects/Rewrites:** `/*` → `/index.html` (SPA routing)
- **Security headers (if supported on your plan):** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a Content-Security-Policy that allows your Supabase URL and OSM tiles (`img-src` for `tile.openstreetmap.org`, `connect-src` for `*.supabase.co`).

### 15.3 Keep-alive workflow (prevents free-tier pause during quiet weeks)
`.github/workflows/keepalive.yml`
```yaml
name: keepalive
on:
  schedule:
    - cron: "0 0 */3 * *"     # every 3 days
  workflow_dispatch:
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: Ping Supabase
        run: |
          curl -sS -X POST "${{ secrets.SUPABASE_URL }}/rest/v1/rpc/ping" \
            -H "apikey: ${{ secrets.SUPABASE_ANON_KEY }}" \
            -H "Content-Type: application/json" -d '{}'
```
> Verify this still counts as "activity" for your project after setting it up; check the project dashboard after a quiet week.

### 15.4 Environments
| Env | Supabase project | Frontend |
|---|---|---|
| Local | staging | `npm run dev` |
| Staging | `attendance-staging` | optional second Render static site |
| Production | `attendance-prod` | Render static site from `main` |

---

## 16. Backup and Recovery (free tier has no automatic backups)

- Schedule a recurring manual export (Supabase dashboard / `pg_dump` with the connection string) at least weekly during active use.
- Admin CSV export after each session as a second copy.
- Store backups outside Supabase (e.g. private drive).
- Keep migrations in git so the schema can be rebuilt quickly.
- Test a restore on **staging** at least once.

---

## 17. Pre-Launch Checklist

**Security**
- [ ] RLS enabled on all 4 tables
- [ ] Direct insert on `attendance` blocked (tested as a normal user)
- [ ] Role escalation attempt fails (tested)
- [ ] `service_role` key not in repo or frontend bundle
- [ ] `.env` files git-ignored
- [ ] HTTPS everywhere
- [ ] Email confirmation + custom SMTP configured
- [ ] CAPTCHA on sign-up (optional)
- [ ] Privacy notice shown

**Functionality**
- [ ] Sign-up, login, logout, password reset
- [ ] Admin can create venue (map + radius) and session
- [ ] User inside radius: success
- [ ] User outside radius: rejected with distance
- [ ] Outside time window: rejected
- [ ] Duplicate: rejected cleanly
- [ ] CSV export correct

**Quality**
- [ ] Tested on iOS Safari and Android Chrome
- [ ] Location-denied flow tested
- [ ] Indoor accuracy tested; default radius tuned
- [ ] Load test on staging passed
- [ ] Bundle size reasonable; map lazy-loaded

**Operations**
- [ ] Keep-alive workflow running
- [ ] Backup routine scheduled
- [ ] First admin created in prod
- [ ] Free-tier limits re-verified

---

## 18. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Supabase project paused after inactivity | App down after break | Keep-alive cron; check dashboard |
| No automatic backups | Data loss | Weekly manual export + CSV |
| GPS inaccurate indoors | False rejections | Configure venue radius for its size; accept only when distance plus reported accuracy fits within that radius |
| GPS spoofing | Fake attendance | Time window, audit data, anomaly queries; optional QR + GPS |
| Sign-up email limits | Users cannot confirm | Custom SMTP; stagger onboarding |
| Free-tier policy changes | Unexpected limits | Re-check quarterly; keep schema portable (plain Postgres) |
| Public OSM tiles overloaded | Blank map | Attribution + light usage; fall back to a tile provider with a key |
| Free-tier limits reached | Throttling | Monitor dashboard; Pro plan is the upgrade path |

---

## 19. Future Enhancements
- QR + GPS combined verification mode.
- Per-class / per-group enrollment (only enrolled users can mark).
- Late/absent automated reports and email summaries.
- PWA install prompt and offline-friendly shell.
- Multi-language UI (English / Bisaya).
- Dashboard charts (attendance rate per session/user).
- Migrate to Supabase Pro for backups and higher limits.

---

## 20. Suggested Timeline (part-time solo developer)

| Phase | Duration |
|---|---|
| 0. Planning and accounts | 0.5 day |
| 1. Database, RLS, functions | 1-2 days |
| 2. Scaffold and auth | 2-3 days |
| 3. Admin venues and sessions | 2-3 days |
| 4. Attendance + GPS | 3-4 days |
| 5. Reports and export | 1-2 days |
| 6. Security and optimization | 2 days |
| 7. Testing | 2-3 days |
| 8. Deployment and go-live | 1 day |
| **Total** | **~3-4 weeks** |
