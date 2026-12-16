import { nameScore } from "./numbers";
import type { BriefCard, Candidate, GameId, SetInfo } from "./types";

export function setIdOf(cardId: string) {
  const cut = cardId.lastIndexOf("-");
  return cut > 0 ? cardId.slice(0, cut) : cardId;
}

export function setMatchesTotal(set: SetInfo | undefined, total: string) {
  if (!set) return false;
  const n = Number(total);
  return set.official === n || set.total === n;
}

export function scoreNumberCandidates(
  cards: (BriefCard & { set?: SetInfo; game: GameId })[],
  printedTotal: string,
  ocrText: string,
): Candidate[] {
  const out: Candidate[] = [];
  for (const card of cards) {
    const totalMatch = setMatchesTotal(card.set, printedTotal);
    const named = nameScore(card.name, ocrText);
    if (!totalMatch && named < 0.6) continue;
    out.push({
      id: card.id,
      game: card.game,
      name: card.name,
      number: card.number,
      image: card.image,
      setName: card.set?.name,
      score: (totalMatch ? 2 : 0) + 1.5 * named,
      confirmed: false,
      via: "number",
      totalMatch,
    });
  }
  return out;
}

// Name search comes back newest-first. Don't treat that order as confidence.
// If we read a set total like /102, drop prints from other set sizes.
export function scoreNameCandidates(
  cards: (BriefCard & { set?: SetInfo; game: GameId })[],
  ocrText: string,
  totals: string[],
): Candidate[] {
  const out: Candidate[] = [];
  for (const card of cards) {
    const named = nameScore(card.name, ocrText);
    if (named < 0.75) continue;
    const totalMatch = totals.some((total) => setMatchesTotal(card.set, total));
    if (totals.length && !totalMatch) continue;
    out.push({
      id: card.id,
      game: card.game,
      name: card.name,
      number: card.number,
      image: card.image,
      setName: card.set?.name,
      score: named + (totalMatch ? 1 : 0),
      confirmed: false,
      via: "name",
      totalMatch,
    });
  }
  return out;
}

export function finalizeCandidates(items: Candidate[]): Candidate[] {
  const byId = new Map<string, Candidate>();
  for (const item of items) {
    const prev = byId.get(item.id);
    if (!prev || item.score > prev.score) byId.set(item.id, item);
  }
  const sorted = [...byId.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const top = sorted[0];
  const second = sorted[1];
  if (
    top &&
    top.via === "number" &&
    top.totalMatch &&
    (!second || !second.totalMatch || top.score >= second.score + 0.5)
  ) {
    top.confirmed = true;
  }
  return sorted.slice(0, 12);
}
