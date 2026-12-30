# Trakr

**Trakr** is a clean, mobile-first personal financial tracker for fast daily money logging, multi-source balances and percentage-based savings buckets, with a crisp solid flat-color UI (Philippine Peso).

It is **local-first**: everything is stored on your device and works offline with zero configuration. Optionally, connect your own **Supabase** project and press **Sync** to back up and share data across devices.

## Features

- **Adaptive Mobile, Tablet & 16:9 Desktop UI**:
  - **Mobile (`< 768px`)**: Swipeable 4-slide Balance Carousel, animated per-transaction floating glass cards, 3-tab bottom thumb dock (`Home`, `Action`, `Savings`), and bottom-sheet modals.
  - **Tablet (`768–1023px`)**: Centered `760px` rounded glass canvas with centered modal dialogs.
  - **Desktop (`>= 1024px`)**: Floating top glass pill bar (`Overview`, `Savings`, `Ledger`, `Insights`), 2×2 Sources Bento + Sticky Right Action Rail, Savings Master-Detail Split View, sticky-header Ledger + CSV export, monthly Insights charts, centered glass dialogs, and keyboard shortcuts (`1`–`4`, `K`/`Cmd+K`, `T`, `Esc`).
- **Dynamic Savings Categories**: Virtual percentage categories backed live by `Maya`, `+ Add Category`, 100%-validated split sliders, and `%` or fixed `₱` sub-allocations inside every category.
- **Day & Night Solid Theme**: Instant Light/Dark theme switch with persistent preference and crisp solid pastel source cards.

## How it works

| Piece | Details |
| :--- | :--- |
| **Local database** | IndexedDB via [Dexie](https://dexie.org). Default and always available. |
| **Cloud (optional)** | Your own Supabase project. Without `VITE_SUPABASE_*` set, Sync reports "not configured". |
| **Sync** | Manual **Sync** button: sign in (anonymous Supabase auth) -> make sure tables exist -> pull changes (last-write-wins) -> push local changes. |
| **Deletes** | Soft deletes (`deleted_at`) so deletions sync across devices. |
| **Balances** | Derived from the transaction ledger (`sources.balance` is the opening balance), so offline edits from several devices never double-count. |
| **Security** | Row Level Security: each user only sees rows where `user_id = auth.uid()`. The publishable key alone cannot read data. |

If the cloud project has no Trakr tables yet, Sync creates them automatically when a server bootstrap endpoint is available (Vercel / Docker, with `DATABASE_URL`). Otherwise the app shows the setup SQL to paste into the Supabase SQL editor.

## Quick start (local only, no cloud)

```bash
npm install
npm run dev
```

Open http://localhost:5173. Data stays in your browser.

## Enable cloud sync

1. Create a free project at [supabase.com](https://supabase.com).
2. In **Authentication -> Sign In / Providers**, enable **Anonymous sign-ins**.
3. Copy `.env.example` to `.env.local` and fill in:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_KEY   # sb_publishable_...
   ```
   Use the **publishable** key only. Never put the secret key or database password in a `VITE_` variable.
4. Create the tables, using any one of:
   - **Press Sync** and paste the SQL it shows into the Supabase SQL editor (works everywhere), or
   - paste [`sql/init.sql`](sql/init.sql) into the SQL editor yourself, or
   - set `DATABASE_URL` in `.env` and run `npm run db:init`.
5. Press **Sync**.

`sql/init.sql` is idempotent: running it again is safe and upgrades older schemas.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build |
| `npm run typecheck` | TypeScript only |
| `npm run db:init` | Apply `sql/init.sql` to the database in `DATABASE_URL` |

## Docker

```bash
cp .env.example .env     # fill in values (optional)
docker compose up --build
```

Serves the app on http://localhost:8080. The `db-init` service applies the schema first when `DATABASE_URL` is set.

## Deploy to Vercel

Import the repo, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BOOTSTRAP_ENDPOINT=/api/bootstrap`, and server-side `DATABASE_URL` (plus optional `BOOTSTRAP_SECRET`). `vercel.json` already handles SPA routing and the `/api/bootstrap` function.

## Project structure

```text
api/bootstrap.ts              Optional serverless route: applies sql/init.sql using DATABASE_URL
scripts/init-db.mjs           CLI version of the same bootstrap
sql/init.sql                  Idempotent schema, RLS policies, view and RPCs
sql/seed.sql                  Optional reference seed SQL
src/components/               FloatingDock, BalanceCarousel, SourceCard, Icon, BottomSheet & Toast
src/screens/                  HomeScreen, ActionScreen, SavingsScreen, BucketDetailScreen
src/hooks/useTrakrData.ts     Live reactive Dexie query hook with derived balances
src/lib/db.ts                 Dexie local database + local write/tombstone helpers
src/lib/finance.ts            PHP currency formatters & cascading bucket/allocation math
src/lib/repo.ts               First-run local seed + ledger, preset, split & allocation mutations
src/lib/sync.ts               Supabase sync engine (anonymous auth, schema check, LWW pull, push)
src/styles/tokens.css         Day & Night glassmorphism design tokens and layout styles
src/types/trakr.ts            Shared TypeScript domain interfaces
src/App.tsx                   App shell, theme controller, sync pill & SQL setup sheet
```

## Security notes

- Never commit `.env` / `.env.local` (git-ignored). Only `.env.example` is tracked.
- The publishable key is safe in the browser **only** because RLS is enabled on every table.
- `DATABASE_URL` and the Supabase secret key are server-side only.

## License

TBD.
