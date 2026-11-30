# LLCC GPS Attendance System

<p align="center">
  <img src="src/assets/llcc.jpg" alt="Lapu-Lapu City College seal" width="132">
</p>

<p align="center">
  A GPS-verified attendance web app for the Lapu-Lapu City College community.
</p>

Students can view attendance sessions, verify their current location against a venue geofence, and review their attendance history. Administrators can manage venues and sessions, monitor attendance, and export filtered reports.

## Screenshots

| Sign in | Student registration |
| --- | --- |
| ![LLCC attendance sign-in page](docs/screenshots/login.png) | ![LLCC attendance student registration page](docs/screenshots/signup.png) |

## Features

### Student portal

- Register with an official `@llcc.edu.ph` email and student details.
- View active attendance sessions and the venue assigned to each session.
- View the saved venue, allowed radius, and current GPS location on the check-in map.
- Mark attendance only when the attendance window is open and the location passes verification.
- Review attendance status, distance, GPS accuracy, venue, and marked time in attendance history.
- Automatically refresh session and attendance data every 30 seconds.

### Admin console

- View attendance summaries and key metrics.
- Browse registered student profiles with All, Department, or Section filters; search by name, student ID, department, or section.
- Open profile management to update an admin display name or student details, change the LLCC sign-in email, or set a new password.
- Create, edit, activate, deactivate, and delete attendance sessions.
- Search for a venue on the map, set its location and allowed radius, and edit venue details.
- Review attendance by overall, department, section, session, and status.
- See **Present** and **Late** status indicators and export filtered results as CSV.
- Prevent deletion of venues that are still assigned to sessions.

## System overview

```mermaid
flowchart LR
    Student[Student browser] -->|Sign in and profile| Auth[Supabase Auth]
    Student -->|Sessions, history, reports| DB[(Supabase Postgres)]
    Student -->|GPS coordinates and session ID| RPC[mark_attendance RPC]
    RPC -->|Validate time, venue radius, accuracy| DB
    Admin[Admin browser] -->|Manage venues, sessions, reports| DB
    Student -.->|Refresh data every 30 seconds| DB
    Admin -.->|Refresh report every 30 seconds| DB
```

Attendance writes are validated by the database RPC. The browser's location reading is checked against the session's saved venue and radius; the server remains the final authority.

## Technology

- React and Vite
- React Router for single-page navigation
- TanStack Query for 30-second data polling
- Supabase Auth and PostgreSQL, including row-level security (RLS)
- Leaflet and OpenStreetMap tiles for maps

## Requirements

- Node.js and npm versions supported by the installed Vite release
- A Supabase project
- A modern browser with location access for attendance check-in

## Local setup

1. Clone the repository and enter its folder:

   ```bash
   git clone <repository-url>
   cd GPS-based-attendance-system
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local` and set your Supabase project values:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```

   Use the project's public/anon key only. **Never put a Supabase `service_role` key in frontend environment variables.**

4. Apply the database migrations to your Supabase project. With the Supabase CLI installed and authenticated:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   Review the migration list and apply it to a staging project before production. Files in `supabase/migrations/` are applied in timestamp order. They create and update the database schema, security policies, attendance function, report view, and profile data. The latest check-in security migration creates a two-minute venue challenge and makes it mandatory for the attendance RPC.

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open the local URL printed by Vite (usually `http://localhost:5173`). Localhost is allowed to use browser geolocation; production deployments must use HTTPS.

Useful commands:

```bash
npm run build    # Create a production build in dist/
npm run preview  # Preview the production build locally
```

## Create the first administrator

1. Register the administrator's account through the app first.
2. In the Supabase SQL editor, promote that account's profile to admin. Replace the email below with the registered account:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (
     select id
     from auth.users
     where email = 'admin@llcc.edu.ph'
   );
   ```

3. Sign out and sign back in. The account can then open `/admin`.

Only promote trusted accounts. Admin operations are protected by database policies; do not make a user an admin by editing frontend code.

## How to use the system

### Student: create an account and mark attendance

1. Open **Create account** and provide your name, student ID, year, department, section, official LLCC email, and a password of at least 8 characters.
2. Complete any email confirmation required by the Supabase project, then sign in.
3. On the dashboard, choose an attendance session. Check its venue, scheduled time, and status.
4. On the check-in page, scan the current session QR code displayed by the administrator with your phone camera. The link opens the session with a short-lived check-in challenge.
5. Allow the browser to access your location and compare the live GPS marker with the venue marker and radius.
6. If GPS is unavailable or inaccurate, enable precise location access, move to an area with a clearer GPS signal, and refresh the location.
7. When the session is active, the QR challenge is current, your location is within the allowed boundary, and GPS accuracy is sufficient, select **Mark Attendance**. The QR challenge expires after two minutes; scan the refreshed code if it expires.
8. Open **Attendance history** to review the saved status and check-in details.

Attendance is accepted only during the session's configured time window. The location check also accounts for the device's reported GPS accuracy; a point that appears inside the radius may still be rejected if its uncertainty extends outside the boundary.

### Administrator: configure attendance

1. Sign in with an administrator account and open **Admin console**.
2. In **Venues**, create a venue. Search for a place or select the map location, then set the radius in meters. Review the pin and coordinates before saving.
3. In **Sessions**, choose a title, venue, start time, end time, and optional **Late after** time. Make sure the session is active when it should accept attendance.
4. While the session is active and its attendance window is open, select **Check-in QR** in **Sessions** and display the code for students. Refresh it when it expires; each code is valid for two minutes.
5. In **Reports**, choose an overall, department, or section view, and optionally filter by session or status. Select **Export CSV** to download the matching results.

If a venue is assigned to a session, reassign that session before deleting the venue. The database prevents deleting a referenced venue.

### Present and Late status

The attendance status is saved when a student checks in. If the administrator sets **Late after** on a session, check-ins after that cutoff are recorded as **Late**; earlier check-ins are **Present**. If the cutoff is left empty, check-ins are recorded as **Present**.

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/login` | Public | Sign in |
| `/signup` | Public | Create a student account |
| `/forgot-password` | Public | Request a password reset |
| `/reset-password` | Public | Set a new password |
| `/` | Student | Dashboard and available sessions |
| `/attend/:sessionId` | Student | GPS check-in for a session |
| `/history` | Student | Personal attendance history |
| `/profile` | Student or admin | Edit profile details, sign-in email, and password |
| `/admin` | Admin | Overview and key metrics |
| `/admin/students` | Admin | Registered student directory |
| `/admin/venues` | Admin | Venue and geofence management |
| `/admin/sessions` | Admin | Attendance session management |
| `/admin/attendance` | Admin | Attendance report and CSV export |

## Deployment

The included [`render.yaml`](render.yaml) configures a Render static site, builds the Vite app, publishes `dist/`, and rewrites application routes to `index.html` for React Router SPA navigation.

For Vercel, [`vercel.json`](vercel.json) rewrites direct route requests such as `/login` and `/signup` to `index.html`. This is required so refreshing or opening a React Router URL directly does not return a hosting-provider 404.

When deploying, provide `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build environment variables in the hosting provider. Configure the Supabase Auth site's allowed redirect URLs for the deployed domain, and use HTTPS so browser GPS permissions work. For other static hosts, configure an equivalent SPA fallback to `index.html`.

## Security and privacy

- Supabase Auth identifies users; RLS policies restrict access to protected data.
- Attendance is written through the `mark_attendance` database RPC, not by inserting directly from the browser.
- The database checks the session time window, a short-lived venue QR challenge, current session venue, allowed radius, and GPS accuracy.
- Browser GPS coordinates are still client-reported and cannot be treated as tamper-proof. The short-lived QR challenge blocks direct check-ins without a current venue code, but an active QR can still be relayed; stronger assurance requires supervised on-site verification or dedicated proximity hardware.
- Student location is requested for attendance check-in; the admin venue map may request the device location to center the map. Do not share or commit `.env.local` or service-role credentials.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Supabase configuration error | Confirm `.env.local` has the correct `VITE_SUPABASE_URL` and public anon key, then restart Vite. |
| Student cannot sign up | Use an `@llcc.edu.ph` email, complete required fields, and use a password with at least 8 characters. |
| No sessions appear | Ask an administrator to create a session and ensure it is active. |
| GPS is unavailable or inaccurate | Allow location access, enable precise location, use HTTPS outside localhost, and refresh GPS in an open area. |
| Check-in QR is expired or invalid | Ask the administrator to refresh the session QR code, then scan the current code again. |
| Check-in is outside the geofence | Confirm the correct venue and radius with the administrator; GPS accuracy is included in verification. |
| A venue cannot be deleted | Check which sessions still use it and reassign those sessions first. |
| A direct link returns a 404 after deployment | Configure the host to rewrite application routes to `/index.html`; Render is configured in `render.yaml`. |

## Project structure

```text
src/
  app/                 Authentication context and route guards
  components/          Shared layout and map components
  features/
    admin/             Admin console, venue/session management, reports
    attendance/        Student dashboard, check-in, and history
    auth/              Login, registration, and password reset
  hooks/               Geolocation hook
  lib/                 Supabase client, query client, and geofence helpers
supabase/
  migrations/          Ordered database migrations
docs/
  screenshots/         README screenshots
```
