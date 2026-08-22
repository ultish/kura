import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  FY_MONTHS,
  buildPack,
  defaultSettings,
  housePct,
  packToXlsxBuf,
  parseUpload,
  type InterestRow,
  type PeriodRow,
  type Settings,
} from "@kura/core";
import { Hono } from "hono";
import { cors } from "hono/cors";
import fs from "node:fs";
import path from "node:path";
import { getDbPath, openDb } from "./db.js";

let db = openDb();

function ensureSettings(): Settings {
  const row = db.prepare("SELECT * FROM settings WHERE id = 1").get() as
    | {
        fy_end_year: number;
        room_m2: number;
        apartment_m2: number;
        income_cents: number;
        internet_json: string;
      }
    | undefined;
  if (!row) {
    const s = defaultSettings(2026);
    db.prepare(
      `INSERT INTO settings (id, fy_end_year, room_m2, apartment_m2, income_cents, internet_json)
       VALUES (1, @fy, @room, @apt, @income, @net)`,
    ).run({
      fy: s.fyEndYear,
      room: s.roomM2,
      apt: s.apartmentM2,
      income: s.income,
      net: JSON.stringify(s.internet),
    });
    return s;
  }
  return {
    fyEndYear: row.fy_end_year,
    roomM2: row.room_m2,
    apartmentM2: row.apartment_m2,
    income: row.income_cents,
    internet: JSON.parse(row.internet_json),
  };
}

function loadPack() {
  const settings = ensureSettings();
  const fy = settings.fyEndYear;
  const periodRows = db
    .prepare("SELECT * FROM period_rows WHERE fy_end_year = ?")
    .all(fy) as {
      category: PeriodRow["category"];
      label: string;
      period_from: string;
      period_to: string;
      days: number;
      days_used: number;
      cost_cents: number;
      total_cents: number;
      source_file: string;
      layout_id: PeriodRow["layoutId"];
    }[];
  const interestRows = db
    .prepare("SELECT * FROM interest_rows WHERE fy_end_year = ?")
    .all(fy) as {
      date: string;
      amount_cents: number;
      source_file: string;
      layout_id: InterestRow["layoutId"];
    }[];
  const expenses = db
    .prepare("SELECT * FROM expenses WHERE fy_end_year = ?")
    .all(fy) as {
      date: string;
      amount_cents: number;
      gst_cents: number | null;
      description: string;
      claim_pct: number;
      claimable_cents: number;
      expense_type: string;
      photo: string;
    }[];

  return buildPack({
    settings,
    periodRows: periodRows.map((r) => ({
      category: r.category,
      label: r.label,
      from: r.period_from,
      to: r.period_to,
      days: r.days,
      daysUsed: r.days_used,
      cost: r.cost_cents,
      perDay: r.days ? r.cost_cents / r.days : 0,
      total: r.total_cents,
      sourceFile: r.source_file,
      layoutId: r.layout_id,
    })),
    interestRows: interestRows.map((r) => ({
      date: r.date,
      amount: r.amount_cents,
      sourceFile: r.source_file,
      layoutId: r.layout_id,
    })),
    expenses: expenses.map((e) => ({
      date: e.date,
      amount: e.amount_cents,
      gst: e.gst_cents,
      description: e.description,
      claimPct: e.claim_pct,
      claimable: e.claimable_cents,
      expenseType: e.expense_type,
      photo: e.photo,
    })),
  });
}

const app = new Hono();
app.use("/api/*", cors());

app.get("/api/health", (c) => c.json({ ok: true, db: getDbPath() }));

app.get("/api/pack", (c) => {
  const pack = loadPack();
  return c.json({ pack, housePct: housePct(pack.settings), months: FY_MONTHS });
});

app.put("/api/settings", async (c) => {
  const body = (await c.req.json()) as Partial<Settings>;
  const cur = ensureSettings();
  const next: Settings = {
    fyEndYear: body.fyEndYear ?? cur.fyEndYear,
    roomM2: body.roomM2 ?? cur.roomM2,
    apartmentM2: body.apartmentM2 ?? cur.apartmentM2,
    income: body.income ?? cur.income,
    internet: body.internet ?? cur.internet,
  };
  db.prepare(
    `UPDATE settings SET fy_end_year=@fy, room_m2=@room, apartment_m2=@apt,
     income_cents=@income, internet_json=@net WHERE id=1`,
  ).run({
    fy: next.fyEndYear,
    room: next.roomM2,
    apt: next.apartmentM2,
    income: next.income,
    net: JSON.stringify(next.internet),
  });
  return c.json({ pack: loadPack() });
});

app.post("/api/import", async (c) => {
  const form = await c.req.parseBody({ all: true });
  const raw = form.file;
  const files = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(
    (f): f is File => typeof f === "object" && f != null && "arrayBuffer" in f,
  );
  if (!files.length) return c.json({ error: "No files" }, 400);
  const settings = ensureSettings();
  const results = [];
  const fy = settings.fyEndYear;
  const insertDoc = db.prepare(
    `INSERT INTO documents (filename, layout_id, warnings_json, fy_end_year) VALUES (?, ?, ?, ?)`,
  );
  const insertPeriod = db.prepare(
    `INSERT INTO period_rows (document_id, category, label, period_from, period_to, days, days_used, cost_cents, total_cents, source_file, layout_id, fy_end_year)
     VALUES (@doc, @cat, @label, @from, @to, @days, @used, @cost, @total, @src, @layout, @fy)`,
  );
  const insertInterest = db.prepare(
    `INSERT INTO interest_rows (document_id, date, amount_cents, source_file, layout_id, fy_end_year)
     VALUES (@doc, @date, @amt, @src, @layout, @fy)`,
  );
  const insertExp = db.prepare(
    `INSERT INTO expenses (document_id, date, amount_cents, gst_cents, description, claim_pct, claimable_cents, expense_type, photo, fy_end_year)
     VALUES (@doc, @date, @amt, @gst, @desc, @pct, @claim, @type, @photo, @fy)`,
  );

  for (const file of files) {
    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseUpload({
      buf,
      filename: file.name,
      fyEndYear: settings.fyEndYear,
    });
    const info = insertDoc.run(
      parsed.filename,
      parsed.layoutId,
      JSON.stringify(parsed.warnings),
      fy,
    );
    const docId = Number(info.lastInsertRowid);
    for (const r of parsed.periodRows) {
      insertPeriod.run({
        doc: docId,
        cat: r.category,
        label: r.label,
        from: r.from,
        to: r.to,
        days: r.days,
        used: r.daysUsed,
        cost: r.cost,
        total: r.total,
        src: r.sourceFile,
        layout: r.layoutId,
        fy,
      });
    }
    for (const r of parsed.interestRows) {
      insertInterest.run({
        doc: docId,
        date: r.date,
        amt: r.amount,
        src: r.sourceFile,
        layout: r.layoutId,
        fy,
      });
    }
    for (const e of parsed.expenses) {
      insertExp.run({
        doc: docId,
        date: e.date,
        amt: e.amount,
        gst: e.gst,
        desc: e.description,
        pct: e.claimPct,
        claim: e.claimable,
        type: e.expenseType,
        photo: e.photo,
        fy,
      });
    }
    results.push({
      filename: parsed.filename,
      layoutId: parsed.layoutId,
      label: parsed.label,
      periodRows: parsed.periodRows.length,
      interestRows: parsed.interestRows.length,
      expenses: parsed.expenses.length,
      warnings: parsed.warnings,
    });
  }
  return c.json({ results, pack: loadPack() });
});

app.delete("/api/clear", (c) => {
  const fy = ensureSettings().fyEndYear;
  db.prepare("DELETE FROM period_rows WHERE fy_end_year = ?").run(fy);
  db.prepare("DELETE FROM interest_rows WHERE fy_end_year = ?").run(fy);
  db.prepare("DELETE FROM expenses WHERE fy_end_year = ?").run(fy);
  db.prepare("DELETE FROM documents WHERE fy_end_year = ?").run(fy);
  return c.json({ pack: loadPack() });
});

app.get("/api/export/backup", (c) => {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    return c.json({ error: `Database not found at ${dbPath}` }, 404);
  }
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    /* non-fatal */
  }
  const buf = fs.readFileSync(dbPath);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(buf, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="kura-${day}.db"`,
      "Content-Length": String(buf.byteLength),
    },
  });
});

const SQLITE_MAGIC = Buffer.from("SQLite format 3\0", "utf8");

app.post("/api/backup/restore", async (c) => {
  const body = await c.req.parseBody();
  const file = body["file"];
  if (!file || typeof file === "string") {
    return c.json({ error: "file is required" }, 400);
  }
  const buf = Buffer.from(await file.arrayBuffer());
  if (
    buf.length < SQLITE_MAGIC.length ||
    !buf.subarray(0, SQLITE_MAGIC.length).equals(SQLITE_MAGIC)
  ) {
    return c.json({ error: "That doesn't look like a SQLite database file" }, 400);
  }

  const dbPath = getDbPath();
  const walPath = `${dbPath}-wal`;
  const shmPath = `${dbPath}-shm`;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safetyCopyPath = `${dbPath}.pre-restore-${stamp}.bak`;

  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    /* non-fatal */
  }
  db.close();

  try {
    if (fs.existsSync(dbPath)) fs.copyFileSync(dbPath, safetyCopyPath);
    if (fs.existsSync(walPath)) fs.rmSync(walPath);
    if (fs.existsSync(shmPath)) fs.rmSync(shmPath);
    fs.writeFileSync(dbPath, buf);
    db = openDb(dbPath);
    return c.json({ ok: true, dbPath, safetyCopy: safetyCopyPath });
  } catch (err) {
    try {
      db = openDb(dbPath);
    } catch {
      /* ignore */
    }
    return c.json(
      { error: `Restore failed: ${(err as Error).message}` },
      500,
    );
  }
});

app.get("/api/export.xlsx", async (c) => {
  const pack = loadPack();
  const buf = await packToXlsxBuf(pack);
  const name = `Tax-${pack.settings.fyEndYear - 1}-${String(pack.settings.fyEndYear).slice(2)}.xlsx`;
  return new Response(buf, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
});

function resolveWebDistAbs(): string | null {
  const candidates = [
    process.env.WEB_DIST_PATH,
    path.resolve(process.cwd(), "../web/dist"),
    path.resolve(process.cwd(), "../../apps/web/dist"),
  ].filter((p): p is string => Boolean(p));
  for (const p of candidates) {
    if (fs.existsSync(path.join(p, "index.html"))) return p;
  }
  return null;
}

const webDist = resolveWebDistAbs();
const serveWeb = process.env.SERVE_WEB !== "0" && webDist != null;
if (serveWeb && webDist) {
  const webRoot = path.relative(process.cwd(), webDist) || ".";
  console.log(`serving web static from ${webDist} (root=${webRoot})`);
  app.use("/*", serveStatic({ root: webRoot }));
  app.get("*", serveStatic({ root: webRoot, path: "index.html" }));
}

const port = Number(process.env.PORT ?? 8787);
const hostname = process.env.HOST ?? "0.0.0.0";
serve({ fetch: app.fetch, port, hostname }, () => {
  console.log(`kura api http://${hostname}:${port}  db=${getDbPath()}`);
});
