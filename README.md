# SnoBite Partner Portal

White-label ordering portal for SnoBite freeze-dried fruit. Brand partners sign up or are invited, send their company details, documents and FSSAI number, then pick a fruit and pouch, upload their label, see it on the pouch and get an exact price; the SnoBite team approves artwork and runs the order through production, dispatch, payment and Tally.

The look follows [snobite.in](https://snobite.in): Alkatra headings, Lato body, leaf green `#39B54A`, ocean blue `#1B75AF`, mint `#D1E7C4`, pill buttons and leaf-shaped cards. Tokens live in `src/app/globals.css`, font files and the weight rules in `src/fonts`.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)
- Sessions: encrypted cookie (`iron-session`) with bcrypt passwords and a server-side data access layer (`src/lib/auth.ts`)
- Vitest for unit tests, GitHub Actions for CI

## Run it locally

Needs Node 22+ and a local PostgreSQL.

```bash
cp .env.example .env          # then fill SESSION_SECRET and the seed passwords
npm install                   # also generates the Prisma client
npm run db:migrate            # create tables
npm run db:seed               # first admin (and optional demo partner)
npm run dev                   # http://localhost:3000
```

Create the database first if you don't have one:

```sql
CREATE USER snobite WITH PASSWORD 'snobite' CREATEDB;
CREATE DATABASE snobite_portal OWNER snobite;
```

## Areas and roles

| Path | Who | Notes |
|---|---|---|
| `/login` | everyone | Partner and team login |
| `/signup` | everyone | Partners create their own login, with a 6-digit code by email. Hidden when Settings → Partner setup is "Only partners you invite" |
| `/onboarding` | `CUSTOMER` | Company, documents, FSSAI, review, then the status page. Partners land here until ordering is open |
| `/admin` | `ADMIN`, `STAFF` | Mint sidebar. Masters, Integrations and Settings are admin-only |
| `/portal` | `CUSTOMER` | Partner home, orders, profile |

`src/proxy.ts` only bounces visitors with no session cookie. The real checks (valid session, active user and partner, right role) run on the server in `src/lib/auth.ts` on every page and must be called in every server action.

A partner's place in the setup is `Customer.onboarding`; whether they may use `/portal` is `Customer.portalOpen`. They are separate because "Ordering opens straight away" lets a partner order while the team is still checking. `requirePartner()` guards the portal and `requireSetupPartner()` the setup steps. Customers added by the team in full start approved and open.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `start` | Production build and server |
| `npm run lint` / `typecheck` / `test` | Checks run in CI |
| `npm run db:migrate` | Create and apply a migration in development |
| `npm run db:deploy` | Apply migrations (production / preview) |
| `npm run db:seed` | Seed the first admin from `.env` |

## Deploying on Vercel

Import the repo in Vercel and set `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET` (and the `SEED_*` values) under Project → Settings → Environment Variables. Vercel runs `npm run vercel-build`, which applies pending migrations with `prisma migrate deploy`, creates the first admin from the `SEED_*` variables if that account doesn't exist yet (existing users are never changed), then runs `next build`.

### Database on Supabase

The portal uses Supabase as plain hosted Postgres. Login, tables and migrations stay with the app (iron-session and Prisma), so no Supabase client library is needed.

- `DATABASE_URL`: the **transaction pooler** string (port 6543). It suits Vercel's short-lived functions.
- `DIRECT_URL`: the **session pooler** string (port 5432). `prisma migrate deploy` and the seed use it, because migrations can't run through the transaction pooler. The direct `db.<ref>.supabase.co` host is IPv6-only, so the session pooler is the safe choice.
- Both are on Dashboard → Connect. Put the database password in yourself; it never goes in this repo.
- Supabase serves the `public` schema over its Data API to anyone with the publishable key. The `lock_public_api` migration turns on Row Level Security for every table and removes that API's access, so portal data is only reachable through the app. If you add a table in a later migration, RLS still needs `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` in that migration (the API roles already have no access to new tables).
- Set Vercel's function region to Mumbai (`bom1`) when the database is in `ap-south-1`, so each query doesn't cross continents.

### File storage

Locally, uploads go to `UPLOAD_DIR` on disk. On Vercel, set `STORAGE_DRIVER=s3` and the `S3_*` variables (see `.env.example`) for a private S3 or Cloudflare R2 bucket. Browsers then upload straight to the bucket with a 5-minute signed link (so big files skip Vercel's ~4.5 MB request limit); the app checks the real file type afterwards and deletes anything that isn't a PNG, JPG or PDF. Viewing a file still goes through `/api/files/...`, which checks who is asking and then redirects to a 5-minute signed link.

The bucket needs a CORS rule so browsers can upload to it:

```json
[{ "AllowedOrigins": ["https://your-portal-domain"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["Content-Type"], "MaxAgeSeconds": 3600 }]
```

Partner documents (GST certificate, PAN card, FSSAI certificate) use the same bucket under `partner/`, so partners can't finish their setup on Vercel until it is configured. Uploads that never become part of an order or a partner's documents stay under `tmp/`. Add a lifecycle rule that deletes `tmp/` objects after 7 days.

**Supabase Storage** works through its S3 API: create a private bucket, turn on S3 access under Storage → S3 Configuration, create an access key there, and set `S3_ENDPOINT`, `S3_REGION` and `S3_FORCE_PATH_STYLE="true"` (see `.env.example`). Supabase has no bucket CORS or expiry rules to configure, so skip the two steps above. Abandoned `tmp/` uploads are not deleted automatically; clear old ones from the Storage page now and then.

## Conventions

- Money is stored as integer paise; format with `formatPaise` (Indian grouping).
- Dates show in India time (`Asia/Kolkata`) whatever the server's zone.
- Every form has one set of checks in `FORMS` (`src/lib/form-checks.ts`). The page shows their messages under the fields (`SaveForm`, or `useHeldChecks` for a form that keeps its own values) and the server action runs the same checks again: `const form = FORMS.payment(fd); if ("errors" in form) return form;`. What a field may hold is in `src/lib/validate.ts`, and the limits are in `src/lib/limits.ts`.
- No secrets and no SnoBite brand image files in this repo (it is public). The header uses a text wordmark until the logo is cleared.

## What's built

| Area | Where |
|---|---|
| Costing rules (tested) | `src/lib/pricing.ts` |
| Order workflow and payment gates (tested) | `src/lib/workflow.ts` |
| Checks of every field, the same in the browser and on the server (tested) | `src/lib/form-checks.ts`, `src/lib/field-checks.ts`, `src/lib/validate.ts`, `src/components/admin/save-form.tsx` |
| Price list per customer at a date | `src/lib/catalog.ts` |
| Partner order wizard (one fruit at a time, adjustable weight, billing and shipping) | `src/components/orders/order-wizard.tsx`, `src/app/portal/orders/actions.ts` |
| Special rates by weight and the "order more, save" hint (tested) | `src/lib/volume.ts`, `src/lib/line-price.ts` |
| MRP per order line and its change log | `src/lib/mrp.ts`, `/admin/mrp-log` |
| Test orders (`Order.isTest`: filter it out of anything that counts real orders) | `src/components/orders/new-order.tsx`, `/admin/testing` |
| Pouch mockup, front and back | `src/components/orders/pouch-mockup.tsx` |
| Admin orders, artwork review, payments, dispatch | `src/app/admin/orders` |
| Masters (rates with history, fills, terms) | `src/app/admin/masters` |
| Partner sign-up and email code | `src/lib/sign-up.ts`, `src/app/(auth)/signup` |
| Partner onboarding: rules (tested), pages, files | `src/lib/onboarding.ts`, `src/lib/onboarding-data.ts`, `src/app/onboarding`, `src/lib/partner-files.ts` |
| Invite, check and approve partners | `src/app/admin/customers` ("Being set up"), `/admin/settings/partners` |
| Alerts, templates, delivery log | `src/lib/notify.ts`, `src/lib/integrations.ts`, `src/app/admin/integrations` |
| Tally XML export (tested) | `src/lib/tally.ts`, `/api/tally/[orderId]` |
| Bulk orders by the kg | `src/components/orders/bulk-order-form.tsx`, `placeBulkOrder` in `src/app/portal/orders/actions.ts` |
| File storage (disk or S3/R2) | `src/lib/storage.ts`, `/api/uploads`, `/api/uploads/direct`, `/api/files/...` |

Before going live:

- **File storage:** set `STORAGE_DRIVER=s3` with a real bucket (see "File storage"); label uploads and partner documents both need it. The S3 path was tested against a local S3 emulator, not yet a live AWS or R2 bucket.
- **Sign-up code:** partners who sign up by themselves get their 6-digit code by email, so switch email on in Integrations. While it is off they can still sign up, and the team sees "Email not confirmed" on the check page.
- **Real rates:** only Banana's rate is real. `SEED_PLACEHOLDER_PRODUCTS=true` adds made-up fruits for testing; leave it off in production.
- **Alerts:** email (SMTP or Resend) and WhatsApp (Meta Cloud API) send only once switched on in Integrations; neither has been tried against a live account yet.
- **Tally:** the XML import hasn't been tried in a real TallyPrime company yet.

## Build phases

0. Foundation · 1. Masters and rates · 2. Ordering · 3. Artwork and mockup · 4. Operations · 5. Integrations (alerts + Tally XML; live Tally push later) · 6. Bulk orders (customer type Bulk: per-kg rates, minimum and step in Settings, no artwork stage)
