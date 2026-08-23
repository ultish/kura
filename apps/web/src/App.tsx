import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearPack,
  exportBackupHref,
  exportHref,
  fetchPack,
  importFiles,
  restoreBackup,
  saveSettings,
  type FyMonth,
  type ImportResult,
  type Pack,
  type Settings,
} from "./api";

const MONTHS: FyMonth[] = [
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
];

const KIND_ORDER = [
  "electricity",
  "hot_water",
  "water",
  "owners_corp",
  "council_rates",
];

/** AU FY end year: Jul–Jun, so August 2026 → 2027 (FY 2026–27). */
function currentFyEndYear(now = new Date()): number {
  const y = now.getFullYear();
  return now.getMonth() >= 6 ? y + 1 : y;
}

function fyEndYears(selected?: number): number[] {
  const last = Math.max(currentFyEndYear() + 1, selected ?? 0);
  const years: number[] = [];
  for (let y = 2025; y <= last; y++) years.push(y);
  if (selected && !years.includes(selected)) years.unshift(selected);
  return years;
}

function fyLabelFor(endYear: number): string {
  return `${endYear - 1}–${String(endYear).slice(2)}`;
}

function aud(cents: number) {
  return (cents / 100).toLocaleString("en-AU", {
    style: "currency",
    currency: "AUD",
  });
}

function dollarsInput(cents: number) {
  return (cents / 100).toFixed(2);
}

export default function App() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hot, setHot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [restoring, setRestoring] = useState(false);
  const restoreRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetchPack();
    setPack(r.pack);
    setDraft(r.pack.settings);
  }, []);

  useEffect(() => {
    load().catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [load]);

  const settings = draft ?? pack?.settings ?? null;

  async function persist(next: Settings) {
    setDraft(next);
    const r = await saveSettings(next);
    setPack(r.pack);
  }

  async function onFiles(list: FileList | File[]) {
    setBusy(true);
    setErr(null);
    try {
      const r = await importFiles(list);
      setResults(r.results);
      setPack(r.pack);
      setDraft(r.pack.settings);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const pct = pack ? pack.housePct * 100 : 0;
  const fyLabel = settings ? fyLabelFor(settings.fyEndYear) : "";
  const yearOptions = fyEndYears(settings?.fyEndYear);

  const runningRows = useMemo(() => {
    const rows =
      pack?.periodRows.filter((r) =>
        ["electricity", "water", "hot_water"].includes(r.category),
      ) ?? [];
    return [...rows].sort((a, b) => {
      const ka = KIND_ORDER.indexOf(a.category);
      const kb = KIND_ORDER.indexOf(b.category);
      if (ka !== kb) return ka - kb;
      return a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
    });
  }, [pack]);
  const holdingRows = useMemo(() => {
    const rows =
      pack?.periodRows.filter((r) =>
        ["owners_corp", "council_rates"].includes(r.category),
      ) ?? [];
    return [...rows].sort((a, b) => {
      const ka = KIND_ORDER.indexOf(a.category);
      const kb = KIND_ORDER.indexOf(b.category);
      if (ka !== kb) return ka - kb;
      return a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
    });
  }, [pack]);

  return (
    <div className="shell">
      <aside className="spine">
        <span>Kura</span>
        <span>file {fyLabel}</span>
      </aside>
      <main className="page">
        <header className="hero">
          <div>
            <div className="brand">
              <img src="/kura-icon.png" alt="" width={56} height={56} />
              <h1>House pack for the accountant</h1>
            </div>
            <p className="lede">
              Drop Origin, Yarra Valley, Bank of Melbourne, Boroondara and
              Jason notices. Internet is typed. One room percentage on the
              occupancy and running totals.
            </p>
            {settings && (
              <label className="field fy-pick">
                Financial year
                <select
                  aria-label="Financial year"
                  value={settings.fyEndYear}
                  onChange={(e) =>
                    persist({ ...settings, fyEndYear: Number(e.target.value) })
                  }
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {fyLabelFor(y)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="claim">
            <div className="num">{pack ? aud(pack.propertyCost) : "—"}</div>
            <div className="lbl">
              property cost · {pct.toFixed(2)}% of the house
            </div>
          </div>
        </header>

        {err && <p className="warn">{err}</p>}

        <div className="grid-2">
          <section className="panel">
            <h2>Room</h2>
            {settings && (
              <div className="row">
                <label className="field">
                  Room m²
                  <input
                    type="number"
                    step="0.001"
                    value={settings.roomM2}
                    onChange={(e) =>
                      persist({ ...settings, roomM2: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="field">
                  Apartment m²
                  <input
                    type="number"
                    step="0.001"
                    value={settings.apartmentM2}
                    onChange={(e) =>
                      persist({
                        ...settings,
                        apartmentM2: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="field">
                  Business income
                  <input
                    type="number"
                    step="0.01"
                    value={dollarsInput(settings.income)}
                    onChange={(e) =>
                      persist({
                        ...settings,
                        income: Math.round(Number(e.target.value) * 100),
                      })
                    }
                  />
                </label>
              </div>
            )}
          </section>

          <section
            className={`panel drop ${hot ? "hot" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setHot(true);
            }}
            onDragLeave={() => setHot(false)}
            onDrop={(e) => {
              e.preventDefault();
              setHot(false);
              if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
            }}
          >
            <h2>Notices</h2>
            <p>PDF bills and the myDeductions CSV. Several at once is fine.</p>
            <label className="btn steel">
              {busy ? "Reading…" : "Choose files"}
              <input
                type="file"
                multiple
                accept=".pdf,.csv,application/pdf,text/csv"
                onChange={(e) => {
                  if (e.target.files?.length) onFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {results && (
              <ul className="results">
                {results.map((r) => (
                  <li key={r.filename}>
                    <strong>{r.label}</strong> · {r.filename}
                    {r.periodRows ? ` · ${r.periodRows} periods` : ""}
                    {r.interestRows ? ` · ${r.interestRows} interest` : ""}
                    {r.expenses ? ` · ${r.expenses} expenses` : ""}
                    {r.warnings.map((w) => (
                      <div key={w.message} className="warn">
                        {w.message}
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="panel" style={{ marginTop: "1.25rem" }}>
          <h2>Internet · Aussie Broadband</h2>
          <p style={{ marginTop: 0, color: "var(--muted)" }}>
            Default $95. Change the months that were $99.
          </p>
          {settings && (
            <div className="months">
              {MONTHS.map((m) => (
                <label className="field" key={m}>
                  {m}
                  <input
                    type="number"
                    step="0.01"
                    value={dollarsInput(settings.internet[m] ?? 0)}
                    onChange={(e) =>
                      persist({
                        ...settings,
                        internet: {
                          ...settings.internet,
                          [m]: Math.round(Number(e.target.value) * 100),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          )}
        </section>

        {pack && (
          <>
            <section className="panel" style={{ marginTop: "1.25rem" }}>
              <h2>Running costs (whole house)</h2>
              <table className="ledger">
                <thead>
                  <tr>
                    <th className="kind">Kind</th>
                    <th className="period">Period</th>
                    <th className="qty">Days</th>
                    <th className="qty">Used</th>
                    <th className="money">Cost</th>
                    <th className="money">In FY</th>
                    <th className="src">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {runningRows.map((r, i) => (
                    <tr key={`${r.sourceFile}-${i}`}>
                      <td className="kind">{r.label}</td>
                      <td className="period">
                        {r.from} → {r.to}
                      </td>
                      <td className="qty">{r.days}</td>
                      <td className="qty">{r.daysUsed}</td>
                      <td className="money">{aud(r.cost)}</td>
                      <td className="money">{aud(r.total)}</td>
                      <td className="src">{r.sourceFile}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="kind">Internet</td>
                    <td className="period">Jul–Jun</td>
                    <td className="qty" />
                    <td className="qty" />
                    <td className="money">{aud(pack.running.internet)}</td>
                    <td className="money">{aud(pack.running.internet)}</td>
                    <td className="src">typed</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section className="panel" style={{ marginTop: "1.25rem" }}>
              <h2>Holding costs (whole house)</h2>
              <table className="ledger">
                <thead>
                  <tr>
                    <th className="kind">Kind</th>
                    <th className="period">Period / date</th>
                    <th className="qty">Days used</th>
                    <th className="money">Amount</th>
                    <th className="src">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {holdingRows.map((r, i) => (
                    <tr key={`${r.sourceFile}-${i}`}>
                      <td className="kind">{r.label}</td>
                      <td className="period">
                        {r.from} → {r.to}
                      </td>
                      <td className="qty">{r.daysUsed}/{r.days}</td>
                      <td className="money">{aud(r.total)}</td>
                      <td className="src">{r.sourceFile}</td>
                    </tr>
                  ))}
                  {pack.interestRows.map((r) => (
                    <tr key={`${r.date}-${r.sourceFile}`}>
                      <td className="kind">Home loan interest</td>
                      <td className="period">{r.date}</td>
                      <td className="qty" />
                      <td className="money">{aud(r.amount)}</td>
                      <td className="src">{r.sourceFile}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="panel" style={{ marginTop: "1.25rem" }}>
              <h2>Business expenses · {aud(pack.expenseTotal)}</h2>
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="money">Amount</th>
                    <th className="money">Claim</th>
                    <th>$ claimable</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {pack.expenses.map((e, i) => (
                    <tr key={`${e.date}-${i}`}>
                      <td>{e.date}</td>
                      <td className="money">{aud(e.amount)}</td>
                      <td className="money">{Math.round(e.claimPct * 100)}%</td>
                      <td className="money">{aud(e.claimable)}</td>
                      <td>{e.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="panel" style={{ marginTop: "1.25rem" }}>
              <h2>Business</h2>
              <table className="ledger">
                <tbody>
                  <tr>
                    <td>Electricity / water / gas / internet</td>
                    <td className="money">
                      {aud(pack.running.electricity)} / {aud(pack.running.water)} /{" "}
                      {aud(pack.running.hotWater)} / {aud(pack.running.internet)}
                    </td>
                  </tr>
                  <tr>
                    <td>Body corporate / interest / rates</td>
                    <td className="money">
                      {aud(pack.holding.ownersCorp)} / {aud(pack.holding.interest)} /{" "}
                      {aud(pack.holding.councilRates)}
                    </td>
                  </tr>
                  <tr className="headline">
                    <td>Business expenses</td>
                    <td className="money">{aud(pack.expenseTotal)}</td>
                  </tr>
                  <tr className="headline">
                    <td>Business income</td>
                    <td className="money">{aud(pack.income)}</td>
                  </tr>
                  <tr className="headline">
                    <td>Business property cost</td>
                    <td className="money">{aud(pack.propertyCost)}</td>
                  </tr>
                </tbody>
              </table>
              <div className="actions">
                <a className="btn" href={exportHref}>
                  Download workbook
                </a>
                <a className="btn ghost" href={exportBackupHref}>
                  Backup DB
                </a>
                <button
                  className="btn ghost"
                  type="button"
                  disabled={restoring}
                  onClick={() => restoreRef.current?.click()}
                >
                  {restoring ? "Restoring…" : "Restore DB"}
                </button>
                <input
                  ref={restoreRef}
                  type="file"
                  accept=".db"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (
                      !confirm(
                        `Replace the live database with "${file.name}"? A safety copy is kept on disk first.`,
                      )
                    )
                      return;
                    setRestoring(true);
                    setErr(null);
                    try {
                      await restoreBackup(file);
                      await load();
                      setResults(null);
                    } catch (err) {
                      setErr(err instanceof Error ? err.message : String(err));
                    } finally {
                      setRestoring(false);
                    }
                  }}
                />
                <button
                  className="btn ghost"
                  type="button"
                  onClick={async () => {
                    if (
                      !confirm(
                        `Clear ${fyLabel} notices and expenses? Other years are kept.`,
                      )
                    )
                      return;
                    const r = await clearPack();
                    setPack(r.pack);
                    setResults(null);
                  }}
                >
                  Clear this year
                </button>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
