# KSIJ Mumbai

This project uses the Next.js App Router with JavaScript page files. The existing page content, styling, assets, and browser interactions are preserved.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Venue bookings and admin access

Venue requests use Supabase. The `/admin` login uses a fixed server-side credential and does not use Supabase Auth. To configure the project:

1. Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the Supabase project settings.
2. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to the fixed credentials for `/admin`. Set `ADMIN_SESSION_SECRET` to a private random value with at least 32 characters. These variables are server-only; do not add a `NEXT_PUBLIC_` prefix.
3. Set `SUPABASE_SERVICE_ROLE_KEY` to the project's service-role key. It is used only by the protected server API to read and update bookings. Never expose it in browser code or commit it.
4. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates the bookings table, calculates estimates in the database, and applies row-level security so the public can submit requests but cannot read them.
5. Restart the dev server after changing environment variables. Configure the same server-only secrets in the production host before deploying.

Admin sign-in uses a signed, HTTP-only session cookie. The venue form collects the applicant's name, email, phone, requested venue and facility, date/time, and requirements. New requests are saved as **Pending** and are visible only through the protected admin API. Admins can review contact details and approve or reject requests. Approved upcoming bookings appear in the public events list without applicant contact details; the list refreshes automatically. A submitted request is not a confirmed reservation.

The previously shared admin password should be considered exposed. Set a new private `ADMIN_PASSWORD` before exposing this site to other users. `.env.local` is ignored by Git.

## Pages

- `/` — Home
- `/events` — Venue details, booking estimates, and booking requests
- `/admin` — Fixed-credential booking administration
- `/donate` — Donation
- `/projects` — Projects
- `/lifetime-membership` — Lifetime Membership
- `/qaumi-sahayak` — Qaumi Sahayak

The page routes live in `app/`, preserved page content is stored in JavaScript modules under `content/`, and public images and browser scripts live in `public/`.
