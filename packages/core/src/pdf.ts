import pdfParse from "pdf-parse";

export type ExtractedPdf = {
  text: string;
  numpages: number;
};

export async function extractPdf(buf: Buffer): Promise<ExtractedPdf> {
  const data = await pdfParse(buf);
  return { text: data.text ?? "", numpages: data.numpages ?? 0 };
}

/** Collapse the glued-letter style some statements emit. */
export function normaliseText(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\r/g, "");
}
