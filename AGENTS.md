# Agent guide — Kura

Local AU sole-trader tax pack (Kozue / Space Dogs). Clone of the Risu stack, not a Risu feature.

## Snapshot

- **Stack:** pnpm monorepo — `apps/web` (Vite/React), `apps/api` (Hono + better-sqlite3), `packages/core` (parsers, FY proration, xlsx).
- **DB:** `KURA_DB_PATH` or `data/kura.db`.
- **Not goals:** ATO lodgement, GST credits, live bill portals, multi-user.

## Working rules

1. Domain logic lives in `@kura/core`. API is thin; UI talks to `/api`.
2. Money is integer **cents**.
3. Prorate occupancy/running bills whose period crosses 1 Jul / 30 Jun. Loan interest and internet months are already in-year.
4. Origin amount is **Your total for this bill**, not Amount due.
5. Jason OC adjustments belong to their own From/To — do not fold them into a later half.
6. Do not commit real PDFs or `fixtures/Tax2425Kozue.xlsx`. Tests read `/Users/jxhui/Documents/tax` when present and skip otherwise.

## Layouts

New issuers are new modules under `packages/core/src/parse/`, registered in `detect.ts` / `parse/index.ts`.
