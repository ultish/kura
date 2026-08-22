import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const defaultPath =
  process.env.KURA_DB_PATH ??
  path.resolve(process.cwd(), "../../data/kura.db");

export function getDbPath(): string {
  return process.env.KURA_DB_PATH ?? defaultPath;
}

export function openDb(dbPath = getDbPath()): Database.Database {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function columnNames(db: Database.Database, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

function addColumn(db: Database.Database, table: string, ddl: string) {
  const name = ddl.split(/\s+/)[0];
  if (columnNames(db, table).has(name)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      fy_end_year INTEGER NOT NULL,
      room_m2 REAL NOT NULL,
      apartment_m2 REAL NOT NULL,
      income_cents INTEGER NOT NULL DEFAULT 0,
      internet_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      layout_id TEXT NOT NULL,
      sha256 TEXT,
      warnings_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS period_rows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      period_from TEXT NOT NULL,
      period_to TEXT NOT NULL,
      days INTEGER NOT NULL,
      days_used INTEGER NOT NULL,
      cost_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      source_file TEXT NOT NULL,
      layout_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interest_rows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER,
      date TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      source_file TEXT NOT NULL,
      layout_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER,
      date TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      gst_cents INTEGER,
      description TEXT NOT NULL,
      claim_pct REAL NOT NULL,
      claimable_cents INTEGER NOT NULL,
      expense_type TEXT NOT NULL,
      photo TEXT NOT NULL DEFAULT ''
    );
  `);

  addColumn(db, "documents", "fy_end_year INTEGER");
  addColumn(db, "period_rows", "fy_end_year INTEGER");
  addColumn(db, "interest_rows", "fy_end_year INTEGER");
  addColumn(db, "expenses", "fy_end_year INTEGER");

  const fy = (
    db.prepare("SELECT fy_end_year FROM settings WHERE id = 1").get() as
      | { fy_end_year: number }
      | undefined
  )?.fy_end_year;
  if (fy != null) {
    db.prepare("UPDATE documents SET fy_end_year = ? WHERE fy_end_year IS NULL").run(fy);
    db.prepare("UPDATE period_rows SET fy_end_year = ? WHERE fy_end_year IS NULL").run(fy);
    db.prepare("UPDATE interest_rows SET fy_end_year = ? WHERE fy_end_year IS NULL").run(fy);
    db.prepare("UPDATE expenses SET fy_end_year = ? WHERE fy_end_year IS NULL").run(fy);
  }
}
