// "pokemon" is the only catalog today. New games plug in through CardCatalog.
export type GameId = "pokemon";

export const POKEMON: GameId = "pokemon";

export type Currency = "USD" | "EUR";

export type PriceQuote = {
  key: string;
  label: string;
  market: number;
  low?: number;
  high?: number;
  currency: Currency;
};

export type Card = {
  id: string;
  game: GameId;
  name: string;
  number: string;
  image?: string;
  setId: string;
  setName: string;
  setTotal?: number;
  rarity?: string;
  illustrator?: string;
  prices: PriceQuote[];
  priceUpdated?: string;
  fetchedAt: number;
};

export type GradeEstimate = {
  centeringLR: number;
  centeringTB: number;
  corners: number;
  edges: number;
  surface: number;
  low: number;
  high: number;
  auto?: boolean;
  at: number;
};

export type OwnedCard = {
  id: string;
  game: GameId;
  card: Card;
  printing: string;
  condition: string;
  graded?: { company: string; grade: number };
  manualValue?: number;
  slabValues?: { psa9?: number; psa10?: number };
  qty: number;
  cost: number;
  photoUri?: string;
  surfacePhotoUri?: string;
  binder?: string;
  notes?: string;
  estimate?: GradeEstimate;
  custom?: "card" | "sealed";
  addedAt: number;
};

export type Wish = {
  game: GameId;
  card: Card;
  addedAt: number;
};

export type PricePoint = { t: number; v: number };
export type PortfolioPoint = { t: number; value: number; cost: number };

export type ThemePreference = "system" | "light" | "dark";

export type Settings = {
  gradingFee: number;
  shippingPerCard: number;
  theme?: ThemePreference;
};

export type AppState = {
  owned: OwnedCard[];
  wishlist: Wish[];
  priceHistory: Record<string, PricePoint[]>;
  portfolioHistory: PortfolioPoint[];
  settings: Settings;
  seenWelcome?: boolean;
  lastRefresh?: number;
};

export type ParsedNumber = {
  number: string;
  total: string;
};

export type SetInfo = {
  id: string;
  name: string;
  official: number;
  total: number;
};

export type BriefCard = {
  id: string;
  game: GameId;
  name: string;
  number: string;
  image?: string;
};

export type Candidate = BriefCard & {
  setName?: string;
  score: number;
  confirmed: boolean;
  via: "number" | "name";
  totalMatch: boolean;
};
