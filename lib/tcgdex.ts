import {
  finalizeCandidates,
  scoreNameCandidates,
  scoreNumberCandidates,
  setIdOf,
} from "./identify";
import type { BriefCard, Candidate, Card, ParsedNumber, PriceQuote, SetInfo } from "./types";
import { POKEMON } from "./types";

const ROOT = "https://api.tcgdex.net/v2/en";
const SETS_KEY = "pullbook/sets/v1";
const cardCache = new Map<string, { at: number; card: Card }>();

export function imageUrl(image?: string, quality: "low" | "high" = "high") {
  return image ? `${image}/${quality}.png` : undefined;
}

export function normNumber(value: string) {
  return value.trim().toLowerCase().replace(/^0+(?=\w)/, "");
}

export function parseQuery(input: string) {
  const text = input.trim().replace(/\s+/g, " ");
  const match = text.match(/^(?:(.*?)[\s#]+)?#?(\d{1,3}[a-z]?)(?:\s*\/\s*\d{1,3})?$/i);
  if (!match) return { name: text, number: "" };
  return { name: (match[1] ?? "").trim(), number: normNumber(match[2]) };
}

async function api(path: string) {
  const response = await fetch(`${ROOT}${path}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Card service error (${response.status})`);
  return response.json();
}

const PRINTING_LABELS: Record<string, string> = {
  normal: "Normal",
  holo: "Holo",
  holofoil: "Holo",
  reverse: "Reverse Holo",
  "reverse-holofoil": "Reverse Holo",
  reverseHolofoil: "Reverse Holo",
  firstEdition: "1st Edition",
  "1st-edition": "1st Edition",
  "1st-edition-holofoil": "1st Ed. Holo",
  unlimited: "Unlimited",
  "unlimited-holofoil": "Unlimited Holo",
};

function labelFor(key: string) {
  return PRINTING_LABELS[key] ?? key.replace(/[-_]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function positive(value: unknown) {
  return typeof value === "number" && isFinite(value) && value > 0 ? value : undefined;
}

export function parsePrices(pricing: any): { prices: PriceQuote[]; updated?: string } {
  const prices: PriceQuote[] = [];
  const tcgplayer = pricing?.tcgplayer;
  if (tcgplayer && typeof tcgplayer === "object") {
    for (const [key, row] of Object.entries(tcgplayer)) {
      if (!row || typeof row !== "object") continue;
      const market = positive((row as any).marketPrice) ?? positive((row as any).midPrice) ?? positive((row as any).lowPrice);
      if (!market) continue;
      prices.push({
        key,
        label: labelFor(key),
        market,
        low: positive((row as any).lowPrice),
        high: positive((row as any).highPrice),
        currency: "USD",
      });
    }
    if (prices.length) return { prices, updated: tcgplayer.updated };
  }
  const cardmarket = pricing?.cardmarket;
  if (cardmarket && typeof cardmarket === "object") {
    const normal = positive(cardmarket.trend) ?? positive(cardmarket.avg30) ?? positive(cardmarket.avg);
    const holo = positive(cardmarket["trend-holo"]) ?? positive(cardmarket["avg30-holo"]) ?? positive(cardmarket["avg-holo"]);
    if (normal) {
      prices.push({ key: "normal", label: "Normal", market: normal, low: positive(cardmarket.low), currency: "EUR" });
    }
    if (holo) {
      prices.push({
        key: "holo",
        label: "Holo",
        market: holo,
        low: positive(cardmarket["low-holo"]),
        currency: "EUR",
      });
    }
    return { prices, updated: cardmarket.updated };
  }
  return { prices };
}

function toCard(raw: any): Card {
  const { prices, updated } = parsePrices(raw.pricing);
  if (!prices.length && raw.variants) {
    for (const key of ["normal", "holo", "reverse", "firstEdition"]) {
      if (raw.variants[key]) prices.push({ key, label: labelFor(key), market: 0, currency: "USD" });
    }
  }
  return {
    id: String(raw.id),
    game: POKEMON,
    name: String(raw.name),
    number: String(raw.localId),
    image: raw.image,
    setId: String(raw.set?.id ?? ""),
    setName: String(raw.set?.name ?? "Unknown set"),
    setTotal: raw.set?.cardCount?.official,
    rarity: raw.rarity,
    illustrator: raw.illustrator,
    prices,
    priceUpdated: updated,
    fetchedAt: Date.now(),
  };
}

export async function getCard(id: string, force = false) {
  const cached = cardCache.get(id);
  if (!force && cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.card;
  const raw = await api(`/cards/${encodeURIComponent(id)}`);
  if (!raw) return null;
  const card = toCard(raw);
  cardCache.set(id, { at: Date.now(), card });
  return card;
}

let setsPromise: Promise<Record<string, SetInfo>> | null = null;

export function getSets() {
  if (!setsPromise) {
    setsPromise = (async () => {
      try {
        if (typeof localStorage !== "undefined") {
          const saved = localStorage.getItem(SETS_KEY);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Date.now() - parsed.at < 30 * 24 * 60 * 60 * 1000) return parsed.sets as Record<string, SetInfo>;
          }
        }
      } catch {
        // refetch
      }
      const raw = await api("/sets");
      const sets: Record<string, SetInfo> = {};
      if (Array.isArray(raw)) {
        for (const set of raw) {
          sets[set.id] = {
            id: set.id,
            name: set.name,
            official: Number(set.cardCount?.official) || 0,
            total: Number(set.cardCount?.total) || 0,
          };
        }
      }
      try {
        localStorage?.setItem(SETS_KEY, JSON.stringify({ at: Date.now(), sets }));
      } catch {
        // private mode
      }
      return sets;
    })().catch((error) => {
      setsPromise = null;
      throw error;
    });
  }
  return setsPromise;
}

function toBrief(raw: any): BriefCard {
  return { id: String(raw.id), game: POKEMON, name: String(raw.name), number: String(raw.localId), image: raw.image };
}

export async function searchCards(query: string) {
  const { name, number } = parseQuery(query);
  if (!name) return [];
  const raw = await api(`/cards?name=${encodeURIComponent(name)}`);
  if (!Array.isArray(raw)) return [];
  const cards = raw.map(toBrief);
  const filtered = number ? cards.filter((card) => normNumber(card.number) === number) : cards;
  return filtered.reverse().slice(0, 150);
}

async function searchAll(name: string) {
  const raw = await api(`/cards?name=${encodeURIComponent(name)}`);
  if (!Array.isArray(raw)) return [];
  return raw.map(toBrief);
}

export async function identifyByText(read: {
  text: string;
  numbers: ParsedNumber[];
  totals: string[];
  nameLine: string;
}): Promise<Candidate[]> {
  const sets = read.numbers.length || read.totals.length ? await getSets() : {};
  const found: Candidate[] = [];
  for (const { number, total } of read.numbers.slice(0, 3)) {
    const raw = await api(`/cards?localId=${encodeURIComponent(number)}`);
    if (!Array.isArray(raw)) continue;
    const cards = raw
      .filter((item) => normNumber(String(item.localId)) === normNumber(number))
      .map((item) => {
        const brief = toBrief(item);
        return { ...brief, set: sets[setIdOf(brief.id)] };
      });
    found.push(...scoreNumberCandidates(cards, total, read.text));
  }
  if (!found.length && read.nameLine) {
    for (const word of read.nameLine.split(" ")) {
      const cards = (await searchAll(word).catch(() => [])).map((card) => ({
        ...card,
        set: sets[setIdOf(card.id)],
      }));
      const scored = scoreNameCandidates(cards, read.text, read.totals);
      found.push(...scored);
      if (scored.length) break;
    }
  }
  return finalizeCandidates(found);
}
