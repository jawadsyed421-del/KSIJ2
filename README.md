# KSIJ Mumbai

This project uses the Next.js App Router with JavaScript page files. The existing page content, styling, assets, and browser interactions are preserved.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Venue bookings, accounts and admin access

**Flow:** a member registers / signs in (`/account`), picks a venue, date and a free 2-hour slot on `/events`, describes the event (Majlis, Mehfil, …) and submits. The venue manager gets a notification on their dashboard and approves or rejects. On approval the member's dashboard (`/dashboard`) shows the event as registered with the Hadiya to pay the venue manager; the slot then shows as **Already booked** for everyone else, other pending requests for that slot are automatically declined, and the event appears under **Upcoming Events**. The venue manager records the payment when it is received (online payment is not integrated yet).

**Admins** (configured in `.env.local`, see `.env.example`):

- Main KSIJ admin – `/admin`. Sees every venue, all events, collections, transactions and members, and can edit any booking or reverse a decision.
- Aaram Baug venue manager – `/admin/arambag`. Sees and decides only Aaram Baug requests and records their payments.

`ADMIN_SESSION_SECRET` (32+ random characters) signs the member and admin session cookies.

**Pilot data store:** bookings, members, notifications and transactions are kept in `data/ksij-db.json` on the server (git-ignored). This is fine for local testing and a single always-on server, but not for serverless hosting such as Vercel, where files are not kept. Move the store to Supabase (or another database) before deploying there; all data access goes through `lib/db.js`.

## Pages

- `/` — Home
- `/events` — Upcoming events, venue details, slot availability and booking requests
- `/account` — Member sign in / registration
- `/dashboard` — Member's requests, approvals, Hadiya due and notifications
- `/admin` — Main KSIJ admin dashboard
- `/admin/arambag` — Aaram Baug venue manager dashboard
- `/donate` — Donation
- `/projects` — Projects
- `/lifetime-membership` — Lifetime Membership
- `/qaumi-sahayak` — Qaumi Sahayak

The page routes live in `app/`, preserved page content is stored in JavaScript modules under `content/`, and public images and browser scripts live in `public/`.
