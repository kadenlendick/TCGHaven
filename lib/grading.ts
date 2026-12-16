export const WEAR_LABELS = ["Pristine", "Tiny flaw", "Visible wear", "Heavy wear"];
const WEAR_GRADE = [10, 9, 7, 5];

export function centeringRatio(a: number, b: number) {
  const sum = a + b;
  if (sum <= 0) return 50;
  return Math.round((Math.max(a, b) / sum) * 100);
}

export function sideShare(a: number, b: number) {
  return Math.round((a / (a + b || 1)) * 100);
}

export function centeringCap(percent: number) {
  if (percent <= 55) return 10;
  if (percent <= 60) return 9;
  if (percent <= 65) return 8;
  if (percent <= 70) return 7;
  if (percent <= 80) return 6;
  if (percent <= 85) return 5;
  return 4;
}

export function estimateGrade(lr: number, tb: number, corners: number, edges: number, surface: number) {
  const parts = [centeringCap(Math.max(lr, tb)), WEAR_GRADE[corners] ?? 10, WEAR_GRADE[edges] ?? 10, WEAR_GRADE[surface] ?? 10];
  const high = Math.min(...parts);
  const below = parts.filter((grade) => grade < 10).length;
  return { low: Math.max(1, high - (below >= 2 ? 2 : 1)), high };
}

export function gradeWords(grade: number) {
  if (grade >= 10) return "Gem mint contender";
  if (grade >= 9) return "Mint range";
  if (grade >= 8) return "Near mint-mint";
  if (grade >= 7) return "Near mint";
  if (grade >= 5) return "Excellent";
  return "Played";
}

export function worthGrading(input: {
  fee: number;
  psa10?: number;
  psa9?: number;
  raw: number;
  high: number;
  low: number;
}) {
  const ten = input.psa10 ? input.psa10 - input.fee - input.raw : null;
  const nine = input.psa9 ? input.psa9 - input.fee - input.raw : null;
  const lower = -input.fee;
  const rows = [
    { label: "If it gets a 10", profit: ten },
    { label: "If it gets a 9", profit: nine },
    { label: "If it gets 8 or lower", profit: lower },
  ];
  let verdict: string;
  let tone: "up" | "down" | "warning";
  if (input.high < 9) {
    verdict = "Probably not worth it. It likely grades 8 or lower, and an 8 rarely beats the raw price.";
    tone = "down";
  } else if (ten == null && nine == null) {
    verdict = "Add what PSA 9 and 10 copies sell for to see if it pays off.";
    tone = "warning";
  } else {
    const best = input.high >= 10 ? ten : nine;
    const floor = input.low >= 10 ? ten : input.low >= 9 ? nine : lower;
    if (best != null && best > 0 && floor != null && floor > 0) {
      verdict = "Worth grading. Even the low end of the estimate makes money.";
      tone = "up";
    } else if (best != null && best > 0) {
      verdict = input.high >= 10 ? "Worth it only if it hits a 10. A gamble." : "Worth it if it gets a 9.";
      tone = "warning";
    } else {
      verdict = "Not worth it. Grading costs more than the slab adds.";
      tone = "down";
    }
  }
  return { rows, verdict, tone };
}
