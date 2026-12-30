# Spin scrubber landing page (React + Node.js)

## Run it (Node 22.12 or newer)

    npm install
    cp .env.example .env     # then edit .env
    npm run build
    npm start                # http://localhost:3000

Set `DATABASE_URL` in `.env` before starting. Local development and production both
use PostgreSQL; the API stops with a clear error if the connection string is missing.

While editing: run `npm run server` in one terminal and `npm run dev` in another.

## Before going live
1. In `shared/config.json`, set your real `whatsapp` number (format 234XXXXXXXXXX), price and brand name.
2. Check every line on the page against the unit you tested, including the box contents and FAQ.
3. Set `DATABASE_URL` in `.env`, then run `npm run db:seed-admins` to create the
   Fortune O. and Mosunmola O. accounts in Neon.
4. Run `npm run build` again after any change, then restart.

## Manage orders

Open **http://localhost:3000/admin.html** after starting the app. Admin users,
salted password hashes, and revocable 7-day sessions are stored in Neon. Set or
reset passwords by running `npm run db:seed-admins` locally with `DATABASE_URL`
pointing to the same Neon database used by Railway. Passwords are entered in the
terminal without being echoed. The dashboard shows the signed-in person, assigns
each order to one owner, records who changed a status or details, and keeps a
timestamped activity trail. It includes follow-up reminders, customer
message suggestions, exception reasons, rider details, refund records, weekly
confirmed/delivered/failed counts, CSV export, and order search and filters. The
token is kept in the current browser tab session. Changing quantity recalculates
bundle totals and savings on the server. Order records are not deleted by the dashboard.

Normal statuses are `new`, `confirmed`, `sent_to_supplier`, `dispatched`,
`delivered`, and `closed`. Exception statuses are `no_response`, `cancelled`,
`out_of_stock`, `delivery_failed`, `rejected_at_door`, `faulty_or_damaged`, and
`refunded`. Each order stores one current status; each change is kept in its history.
Use unique credentials and HTTPS when deploying.

The dashboard supports manual order processing. The site does not currently
connect to a payment gateway, courier platform, or WhatsApp Business API; contact
and delivery coordination are handled by staff.

The authenticated read-only endpoint remains available for integrations. Sign in
with `POST /api/admin/login` using a staff ID and password, then send the returned
session token as a Bearer token to `/api/orders` or `/api/admin/orders`.

Orders are stored in PostgreSQL as JSONB order records, with indexed order status,
owner, total, savings and creation time columns.

## Deploy: Vercel + Railway + Neon

This project is set up for the Vercel frontend, Railway API, and Neon PostgreSQL:

1. Create a Neon PostgreSQL project and copy its pooled connection string. Keep
   `sslmode=require` in the URL. Use that same URL in `.env` for local development
   if you do not have a local PostgreSQL server.
2. Deploy the GitHub repository to Railway from its repository root. Set `DATABASE_URL`,
   `CORS_ORIGINS`, and any email settings in the Railway service variables. Set
   `CORS_ORIGINS` to the exact Vercel production origin, for example
   `https://your-store.vercel.app`; include any preview origin you want to allow.
3. Railway syntax-checks the API and starts it with `npm start`; Vercel builds the
   frontend separately. `/api/health` reports database health,
   and the service creates the `orders` table and indexes on startup. The API does
   not use JSON files for order storage.
4. Deploy the same repository to Vercel and leave **Root Directory** at the
   repository root. The included `vercel.json` builds the Vite app into `dist`.
5. Set Vercel `VITE_API_BASE_URL` to the Railway public origin, for example
   `https://your-api.up.railway.app`, then redeploy the frontend. Do not add a trailing slash.
6. If you have existing local orders in `data/orders.json`, set `DATABASE_URL` in
   `.env` and run `npm run db:migrate-json` once before switching to Railway.

The client uses `VITE_API_BASE_URL` for order submissions and admin requests. The
API checks `CORS_ORIGINS`; keep it limited to your Vercel site origins. Store customer
phone numbers and addresses only in Neon and use HTTPS for both deployments.

## Meta Pixel
Put your Pixel ID in `VITE_META_PIXEL_ID`, then rebuild. The page sends `PageView`,
and `Lead` when an order is submitted. A submitted order is not yet a delivered sale.

## Email alerts
Turn on 2-Step Verification on your Google account, create an App password at
https://myaccount.google.com/apppasswords, then fill in `GMAIL_USER`,
`GMAIL_APP_PASSWORD` and `NOTIFY_TO` in `.env` and restart. Never share or commit `.env`.
Some free hosts block email sending (SMTP), so place a test order after deploying.
