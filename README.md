# SnoBite Partner Portal

White-label ordering portal for SnoBite freeze-dried fruit. Brand partners log in, pick a fruit and pouch, upload their label, see it on the pouch and get an exact price; the SnoBite team approves artwork and runs the order through production, dispatch, payment and Tally.

The look follows [snobite.in](https://snobite.in): Alkatra headings, Lato body, leaf green `#39B54A`, ocean blue `#1B75AF`, mint `#D1E7C4`, pill buttons and leaf-shaped cards. Tokens live in `src/app/globals.css`.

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
| `/admin` | `ADMIN`, `STAFF` | Mint sidebar. Masters, Integrations and Settings are admin-only |
| `/portal` | `CUSTOMER` | Partner home, orders, profile |

`src/proxy.ts` only bounces visitors with no session cookie. The real checks (valid session, active user and partner, right role) run on the server in `src/lib/auth.ts` on every page and must be called in every server action.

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

Import the repo in Vercel and set `DATABASE_URL`, `SESSION_SECRET` (and the `SEED_*` values) under Project → Settings → Environment Variables. Vercel runs `npm run vercel-build`, which applies pending migrations with `prisma migrate deploy`, creates the first admin from the `SEED_*` variables if that account doesn't exist yet (existing users are never changed), then runs `next build`.

## Conventions

- Money is stored as integer paise; format with `formatPaise` (Indian grouping).
- Dates show in India time (`Asia/Kolkata`) whatever the server's zone.
- No secrets and no SnoBite brand image files in this repo (it is public). The header uses a text wordmark until the logo is cleared.

## Build phases

0. Foundation (this) · 1. Masters and rates · 2. Ordering · 3. Artwork and mockup · 4. Operations · 5. Integrations · 6. Bulk orders
