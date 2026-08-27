<p align="center">
  <img src="assets/kura-icon.png" alt="Kura" width="128" height="128" />
</p>

# Kura

Local tax pack for sole-trader year. Drop household PDFs and a myDeductions CSV, review the FY-prorated rows, export the four-tab workbook the accountant already knows.

Everything stays on this computer. Not tax advice.

## Run

```bash
corepack enable
pnpm install
pnpm --filter @kura/core build
pnpm dev
```

| Service | URL |
|--------|-----|
| Web | http://localhost:5173 |
| API | http://localhost:8787 |

SQLite: `data/kura.db` (gitignored). **Backup DB** / **Restore DB** on the Business panel download and replace that file (WAL-checkpointed; restore keeps a `.pre-restore-*.bak` next to it).

## hana-server (Podman + Caddy)

Same pattern as Risu / crypto-tax. Kura is **localhost :8789**, public URL **http://kura.hana-server/**.

```bash
./scripts/deploy-hana.sh
```

| | |
|---|---|
| App | http://kura.hana-server/ |
| Live sqlite | `~/kura-data/kura.db` on hana |
| Daily snapshots | `~/kura-backups` → `~/Documents/tax/kura-backups` (~01:00 UTC) |

Runbook: [docs/hana-server.md](docs/hana-server.md). Agent procedure: `/hana-deploy`.

## What it reads

| Source | Layout |
|---|---|
| Electricity retailer bill | `Your total for this bill` + first billing period, prorated to FY |
| Hot water bill | Same (sheet calls this Gas) |
| Water utility **statement of transactions** | Quarterly clusters, prorated on the usage period |
| Home loan statement | `INTEREST` debit lines in the FY |
| Council rates notice | Annual levy (no proration) |
| Owners corporation / body corp fee notice | Maintenance + fee (+ adjustments) per From/To, prorated |
| ATO myDeductions CSV | Business rows in the FY |
| Internet provider | Typed 12 months, default amount |

House % = room m² / apartment m² (configurable). Applied to occupancy + running totals only.

## Export

`Download workbook` writes Business / Expenses / Holding Costs / Running Costs, same tabs as last year’s Google Sheet.
