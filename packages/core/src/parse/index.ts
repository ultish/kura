import { detectLayout } from "./detect.js";
import { parseBomLoan } from "./bom.js";
import { parseBoroondara } from "./boroondara.js";
import { parseJasonOc } from "./jason.js";
import { parseMydeductions } from "./mydeductions.js";
import { parseOrigin } from "./origin.js";
import { parseYvwStatement } from "./yvw.js";
import { extractPdf, normaliseText } from "../pdf.js";
import type { FileParseResult } from "../types.js";

export { detectLayout } from "./detect.js";

export async function parseUpload(opts: {
  buf: Buffer;
  filename: string;
  fyEndYear: number;
  mime?: string;
}): Promise<FileParseResult> {
  const name = opts.filename;
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv") || lower.includes("mydeduction")) {
    const text = opts.buf.toString("utf8");
    return parseMydeductions(text, name, opts.fyEndYear);
  }

  const extracted = await extractPdf(opts.buf);
  const text = normaliseText(extracted.text);
  const detected = detectLayout(text, name);
  switch (detected.layoutId) {
    case "origin.electricity":
      return parseOrigin(text, name, opts.fyEndYear, "electricity");
    case "origin.hot_water":
      return parseOrigin(text, name, opts.fyEndYear, "hot_water");
    case "yvw.statement":
      return parseYvwStatement(text, name, opts.fyEndYear);
    case "bom.home_loan":
      return parseBomLoan(text, name, opts.fyEndYear);
    case "boroondara.rates":
      return parseBoroondara(text, name, opts.fyEndYear);
    case "jason.owners_corp":
      return parseJasonOc(text, name, opts.fyEndYear);
    case "ato.mydeductions":
      return parseMydeductions(text, name, opts.fyEndYear);
    default:
      return {
        layoutId: "unknown",
        label: "Unknown",
        filename: name,
        periodRows: [],
        interestRows: [],
        expenses: [],
        warnings: [
          {
            level: "error",
            message: `Could not detect a layout for ${name}`,
          },
        ],
      };
  }
}
