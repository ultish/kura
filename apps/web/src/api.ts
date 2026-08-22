export type Cents = number;

export type FyMonth =
  | "Jul" | "Aug" | "Sep" | "Oct" | "Nov" | "Dec"
  | "Jan" | "Feb" | "Mar" | "Apr" | "May" | "Jun";

export type PeriodRow = {
  category: string;
  label: string;
  from: string;
  to: string;
  days: number;
  daysUsed: number;
  cost: Cents;
  perDay: number;
  total: Cents;
  sourceFile: string;
  layoutId: string;
};

export type InterestRow = {
  date: string;
  amount: Cents;
  sourceFile: string;
};

export type ExpenseRow = {
  date: string;
  amount: Cents;
  gst: Cents | null;
  description: string;
  claimPct: number;
  claimable: Cents;
  expenseType: string;
  photo: string;
};

export type Settings = {
  fyEndYear: number;
  roomM2: number;
  apartmentM2: number;
  income: Cents;
  internet: Record<FyMonth, Cents>;
};

export type Pack = {
  settings: Settings;
  housePct: number;
  periodRows: PeriodRow[];
  interestRows: InterestRow[];
  expenses: ExpenseRow[];
  running: {
    electricity: Cents;
    water: Cents;
    hotWater: Cents;
    internet: Cents;
    total: Cents;
  };
  holding: {
    ownersCorp: Cents;
    interest: Cents;
    councilRates: Cents;
    total: Cents;
  };
  propertyCost: Cents;
  expenseTotal: Cents;
  income: Cents;
};

export type ImportResult = {
  filename: string;
  layoutId: string;
  label: string;
  periodRows: number;
  interestRows: number;
  expenses: number;
  warnings: { level: string; message: string }[];
};

async function json<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) throw new Error((await res.text()) || res.statusText);
  return res.json() as Promise<T>;
}

export function fetchPack() {
  return json<{ pack: Pack; months: FyMonth[] }>("/api/pack");
}

export function saveSettings(settings: Settings) {
  return json<{ pack: Pack }>("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

export async function importFiles(files: FileList | File[]) {
  const fd = new FormData();
  for (const f of Array.from(files)) fd.append("file", f);
  return json<{ results: ImportResult[]; pack: Pack }>("/api/import", {
    method: "POST",
    body: fd,
  });
}

export function clearPack() {
  return json<{ pack: Pack }>("/api/clear", { method: "DELETE" });
}

export const exportHref = "/api/export.xlsx";
export const exportBackupHref = "/api/export/backup";

export async function restoreBackup(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return json<{ ok: true; dbPath: string; safetyCopy: string }>(
    "/api/backup/restore",
    { method: "POST", body: fd },
  );
}
