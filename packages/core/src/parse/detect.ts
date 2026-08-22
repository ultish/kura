import type { DetectResult, LayoutId } from "../types.js";
import { scoreBom } from "./bom.js";
import { scoreBoroondara } from "./boroondara.js";
import { scoreJason } from "./jason.js";
import { scoreMydeductions } from "./mydeductions.js";
import { scoreOrigin } from "./origin.js";
import { scoreYvw } from "./yvw.js";

const LABELS: Record<LayoutId, string> = {
  "origin.electricity": "Origin electricity",
  "origin.hot_water": "Origin hot water",
  "yvw.statement": "Yarra Valley Water statement",
  "bom.home_loan": "Bank of Melbourne home loan",
  "boroondara.rates": "City of Boroondara rates",
  "jason.owners_corp": "Jason Commercial owners corporation",
  "ato.mydeductions": "ATO myDeductions",
  unknown: "Unknown",
};

const THRESHOLD = 3;

export function detectLayout(text: string, filename: string): DetectResult {
  const origin = scoreOrigin(text);
  const scores: { layoutId: LayoutId; score: number }[] = [
    { layoutId: "origin.electricity", score: origin.electricity },
    { layoutId: "origin.hot_water", score: origin.hotWater },
    { layoutId: "yvw.statement", score: scoreYvw(text) },
    { layoutId: "bom.home_loan", score: scoreBom(text) },
    { layoutId: "boroondara.rates", score: scoreBoroondara(text) },
    { layoutId: "jason.owners_corp", score: scoreJason(text) },
    { layoutId: "ato.mydeductions", score: scoreMydeductions(text, filename) },
  ];
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  if (!best || best.score < THRESHOLD) {
    return { layoutId: "unknown", label: LABELS.unknown, score: best?.score ?? 0 };
  }
  return { layoutId: best.layoutId, label: LABELS[best.layoutId], score: best.score };
}
