import { identifyByText, imageUrl, getCard, parseQuery, searchCards } from "./tcgdex";
import type { BriefCard, Candidate, Card, GameId, ParsedNumber } from "./types";
import { POKEMON } from "./types";

export type CardRead = {
  text: string;
  numbers: ParsedNumber[];
  totals: string[];
  nameLine: string;
};

export type PrintedLookup = {
  number: string;
  total?: string;
  setCode?: string;
  name?: string;
};

// One catalog per game. Pokemon is TCGdex. A One Piece catalog can register later.
export interface CardCatalog {
  game: GameId;
  label: string;
  imageUrl(image?: string, quality?: "low" | "high"): string | undefined;
  search(query: string): Promise<BriefCard[]>;
  getCard(id: string, force?: boolean): Promise<Card | null>;
  identify(read: CardRead): Promise<Candidate[]>;
  lookupPrinted(input: PrintedLookup): Promise<{ cards: Candidate[]; unknownSet: boolean }>;
}

const SET_CODES: Record<string, string> = {
  OBF: "sv3",
  PAF: "sv4.5",
  PAL: "sv2",
  SVI: "sv1",
  MEW: "sv3.5",
  PAR: "sv4",
  TEF: "sv5",
  TWM: "sv6",
  SFA: "sv6.5",
  SCR: "sv7",
  SSP: "sv8",
  PRE: "sv8.5",
  JTG: "sv9",
  BASE: "base1",
};

const pokemon: CardCatalog = {
  game: POKEMON,
  label: "Pokémon",
  imageUrl,
  search: searchCards,
  getCard,
  identify: identifyByText,
  async lookupPrinted(input) {
    const number = input.number.trim();
    const read: CardRead = {
      text: [input.name, input.setCode, number].filter(Boolean).join(" "),
      numbers: [{ number: number.split("/")[0].replace(/\D/g, "") || number, total: input.total || number.split("/")[1] || "" }].filter(
        (row) => row.number && row.total,
      ),
      totals: input.total ? [input.total] : number.includes("/") ? [number.split("/")[1]] : [],
      nameLine: input.name || "",
    };
    let cards = read.numbers.length ? await identifyByText(read) : input.name ? await identifyByText({ ...read, nameLine: input.name }) : [];
    if (!cards.length && input.name) {
      const found = await searchCards(`${input.name} ${number.split("/")[0]}`);
      cards = found.map((card) => ({ ...card, score: 0.7, confirmed: false, via: "name" as const, totalMatch: false }));
    }
    const code = input.setCode?.trim().toUpperCase();
    if (!code) return { cards, unknownSet: false };
    const setId = SET_CODES[code];
    if (!setId) return { cards, unknownSet: true };
    return { cards: cards.filter((card) => card.id.startsWith(`${setId}-`) || card.id.startsWith(setId)), unknownSet: false };
  },
};

const catalogs = new Map<string, CardCatalog>([[POKEMON, pokemon]]);

export function registerCatalog(catalog: CardCatalog) {
  catalogs.set(catalog.game, catalog);
}

export function catalogFor(game?: string): CardCatalog {
  return catalogs.get(game || POKEMON) ?? pokemon;
}

export function activeCatalog() {
  return pokemon;
}

export { parseQuery, imageUrl };
