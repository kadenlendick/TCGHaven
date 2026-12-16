import type { Candidate } from "../types";

export type MatchLevel = "sure" | "likely" | "unsure" | "none";

export type Evidence = { number: boolean; setTotal: boolean; name: boolean };

export function evidenceOf(candidate: Candidate | undefined, readNumber: boolean): Evidence {
  return {
    number: readNumber && candidate?.via === "number",
    setTotal: !!candidate?.totalMatch,
    name: (candidate?.score ?? 0) >= 0.75,
  };
}

// Sure only when the printed number and the set size agree, and the next card is clearly behind.
export function matchLevel(candidates: Candidate[], readNumber: boolean): MatchLevel {
  const top = candidates[0];
  if (!top) return "none";
  const second = candidates[1];
  const margin = second ? top.score - second.score : 1;
  const evidence = evidenceOf(top, readNumber);
  if (evidence.number && evidence.setTotal && top.confirmed && margin >= 0.15) return "sure";
  if (!readNumber || top.via === "name") return top.score >= 0.9 ? "likely" : candidates.length ? "unsure" : "none";
  if (top.score >= 1.2) return "likely";
  return "unsure";
}

export function confidenceOf(candidates: Candidate[], readNumber: boolean) {
  const top = candidates[0];
  if (!top) return 0;
  const level = matchLevel(candidates, readNumber);
  if (level === "sure") return 0.94;
  if (level === "likely") return 0.78;
  if (level === "unsure") return 0.5;
  return 0.2;
}
