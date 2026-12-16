import { useSyncExternalStore } from "react";
import { catalogFor } from "./cards";
import { ownedValue, toUsd } from "./money";
import type { AppState, Card, OwnedCard, PortfolioPoint, PricePoint, Settings, Wish } from "./types";
import { POKEMON } from "./types";

const KEY = "pullbook/state/v1";

export const DEFAULT_SETTINGS: Settings = { gradingFee: 39.99, shippingPerCard: 3 };

const empty = (): AppState => ({
  owned: [],
  wishlist: [],
  priceHistory: {},
  portfolioHistory: [],
  settings: { ...DEFAULT_SETTINGS },
});

let state: AppState = empty();
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

async function readKey(key: string) {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(key);
}

async function writeKey(key: string, value: string) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, value);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function commit(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  emit();
  writeKey(KEY, JSON.stringify(state)).catch(() => {});
}

function stampCard(card: Card): Card {
  return { ...card, game: card?.game || POKEMON };
}

function stampOwned(item: OwnedCard): OwnedCard {
  const card = stampCard(item.card);
  return { ...item, card, game: item.game || card.game || POKEMON };
}

function stampWish(item: Wish): Wish {
  const card = stampCard(item.card);
  return { ...item, card, game: item.game || card.game || POKEMON };
}

export function migrateSaved(raw: unknown) {
  return hydrate(raw);
}

function hydrate(raw: unknown): AppState {
  const next = { ...empty(), ...(raw && typeof raw === "object" ? (raw as AppState) : {}) };
  next.owned = Array.isArray(next.owned) ? next.owned.filter((item) => item && item.card && item.id).map(stampOwned) : [];
  next.wishlist = Array.isArray(next.wishlist) ? next.wishlist.filter((item) => item && item.card).map(stampWish) : [];
  next.priceHistory = next.priceHistory && typeof next.priceHistory === "object" ? next.priceHistory : {};
  next.portfolioHistory = Array.isArray(next.portfolioHistory) ? next.portfolioHistory : [];
  next.settings = { ...DEFAULT_SETTINGS, ...(next.settings ?? {}) };
  return next;
}

export async function loadStore() {
  if (loaded) return;
  try {
    const saved = await readKey(KEY);
    if (saved) state = hydrate(JSON.parse(saved));
  } catch {
    // keep the empty binder if the saved json is junk
  }
  loaded = true;
  emit();
}

export function isLoaded() {
  return loaded;
}

export function useStore<T>(select: (state: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

export function getState() {
  return state;
}

function totals(owned: OwnedCard[]) {
  return owned.reduce(
    (sum, item) => ({
      value: sum.value + ownedValue(item),
      cost: sum.cost + item.cost * item.qty,
    }),
    { value: 0, cost: 0 },
  );
}

export function portfolioTotals() {
  return totals(state.owned);
}

function historyKey(cardId: string, priceKey: string) {
  return `${cardId}|${priceKey}`;
}

function pushPrices(history: Record<string, PricePoint[]>, card: Card) {
  const next = { ...history };
  for (const price of card.prices) {
    if (!price.market) continue;
    const key = historyKey(card.id, price.key);
    const points = [...(next[key] ?? [])];
    const value = toUsd(price.market, price.currency);
    const last = points[points.length - 1];
    if (last && Date.now() - last.t < 12 * 60 * 60 * 1000) points[points.length - 1] = { t: last.t, v: value };
    else points.push({ t: Date.now(), v: value });
    next[key] = points.slice(-180);
  }
  return next;
}

function pushPortfolio(history: PortfolioPoint[], owned: OwnedCard[]) {
  const { value, cost } = totals(owned);
  const points = [...history];
  const last = points[points.length - 1];
  const today = new Date().toDateString();
  if (last && new Date(last.t).toDateString() === today) points[points.length - 1] = { t: Date.now(), value, cost };
  else points.push({ t: Date.now(), value, cost });
  return points.slice(-365);
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export type AddResult = { id: string; qty: number; merged: boolean };

function sameStack(a: OwnedCard, b: Omit<OwnedCard, "id" | "addedAt">) {
  if (a.custom || b.custom) return false;
  if (a.card.id !== b.card.id) return false;
  if (a.printing !== b.printing) return false;
  if ((a.condition || "NM") !== (b.condition || "NM")) return false;
  const ag = a.graded;
  const bg = b.graded;
  if (!ag && !bg) return true;
  if (!ag || !bg) return false;
  return ag.company === bg.company && ag.grade === bg.grade;
}

export function addOwned(item: Omit<OwnedCard, "id" | "addedAt">): AddResult {
  const stamped = stampOwned({ ...item, id: "new", addedAt: 0 });
  item = stamped;
  const existing = state.owned.find((row) => sameStack(row, item));
  if (existing) {
    const qty = existing.qty + item.qty;
    const cost =
      item.cost > 0 ? (existing.cost * existing.qty + item.cost * item.qty) / qty : existing.cost;
    const owned = state.owned.map((row) => (row.id === existing.id ? { ...row, qty, cost } : row));
    commit({
      owned,
      priceHistory: pushPrices(state.priceHistory, item.card),
      portfolioHistory: pushPortfolio(state.portfolioHistory, owned),
    });
    return { id: existing.id, qty, merged: true };
  }
  const id = newId();
  const owned = [{ ...item, id, addedAt: Date.now() }, ...state.owned];
  commit({
    owned,
    priceHistory: pushPrices(state.priceHistory, item.card),
    portfolioHistory: pushPortfolio(state.portfolioHistory, owned),
  });
  return { id, qty: item.qty, merged: false };
}

export function updateOwned(id: string, patch: Partial<OwnedCard>) {
  const owned = state.owned.map((item) => (item.id === id ? { ...item, ...patch } : item));
  commit({ owned, portfolioHistory: pushPortfolio(state.portfolioHistory, owned) });
}

export function removeOwned(id: string) {
  const owned = state.owned.filter((item) => item.id !== id);
  commit({ owned, portfolioHistory: pushPortfolio(state.portfolioHistory, owned) });
}

export function toggleWish(card: Card) {
  const stamped = stampCard(card);
  const exists = state.wishlist.some((item) => item.card.id === stamped.id && (item.game || POKEMON) === (stamped.game || POKEMON));
  commit({
    wishlist: exists
      ? state.wishlist.filter((item) => !(item.card.id === stamped.id && (item.game || POKEMON) === stamped.game))
      : [{ card: stamped, game: stamped.game, addedAt: Date.now() }, ...state.wishlist],
  });
}

export function updateSettings(patch: Partial<Settings>) {
  commit({ settings: { ...state.settings, ...patch } });
}

export function markWelcomeSeen() {
  commit({ seenWelcome: true });
}

export function binders() {
  return Array.from(new Set(state.owned.map((item) => item.binder).filter((name): name is string => !!name))).sort();
}

export function backupJson() {
  return JSON.stringify(
    { app: "pullbook", version: 1, exportedAt: new Date().toISOString(), state },
    null,
    1,
  );
}

export function restoreJson(text: string) {
  const parsed = JSON.parse(text);
  const body = parsed?.app === "pullbook" ? parsed.state : parsed;
  if (!body || !Array.isArray(body.owned)) throw new Error("That file is not a Pullbook backup.");
  const next = hydrate(body);
  commit(next);
  return next.owned.length;
}

let refreshGeneration = 0;

export async function refreshPrices(onProgress?: (done: number, total: number) => void) {
  const generation = ++refreshGeneration;
  const refs = [
    ...state.owned.filter((item) => !item.custom).map((item) => item.card),
    ...state.wishlist.map((item) => item.card),
  ];
  const seen = new Set<string>();
  const todo = refs.filter((card) => {
    const key = `${card.game || POKEMON}:${card.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const fresh: Record<string, Card> = {};
  let failed = 0;
  let done = 0;
  for (const card of todo) {
    const key = `${card.game || POKEMON}:${card.id}`;
    try {
      const next = await catalogFor(card.game).getCard(card.id, true);
      if (next) fresh[key] = next;
    } catch {
      failed++;
    }
    onProgress?.(++done, todo.length);
  }
  if (generation !== refreshGeneration) return { updated: 0, failed };
  let priceHistory = state.priceHistory;
  Object.values(fresh).forEach((card) => {
    priceHistory = pushPrices(priceHistory, card);
  });
  const owned = state.owned.map((item) => {
    const next = fresh[`${item.card.game || POKEMON}:${item.card.id}`];
    return !item.custom && next ? { ...item, card: next, game: next.game } : item;
  });
  const wishlist = state.wishlist.map((item) => {
    const next = fresh[`${item.card.game || POKEMON}:${item.card.id}`];
    return next ? { ...item, card: next, game: next.game } : item;
  });
  if (generation !== refreshGeneration) return { updated: 0, failed };
  commit({
    owned,
    wishlist,
    priceHistory,
    portfolioHistory: pushPortfolio(state.portfolioHistory, owned),
    lastRefresh: Date.now(),
  });
  return { updated: Object.keys(fresh).length, failed };
}

export function movers() {
  return state.owned
    .map((item) => {
      const quote = item.card.prices.find((price) => price.key === item.printing) ?? item.card.prices[0];
      const points = quote ? (state.priceHistory[historyKey(item.card.id, quote.key)] ?? []) : [];
      if (points.length < 2) return null;
      const prev = points[points.length - 2].v;
      const last = points[points.length - 1].v;
      return { owned: item, change: (last - prev) * item.qty, pct: prev ? ((last - prev) / prev) * 100 : 0 };
    })
    .filter((item): item is { owned: OwnedCard; change: number; pct: number } => !!item && item.change !== 0)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

export function cardHistory(cardId: string, priceKey: string) {
  return state.priceHistory[historyKey(cardId, priceKey)] ?? [];
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export function exportCsv() {
  const rows = state.owned.map((item) =>
    [
      csvCell(item.card.name),
      item.custom ?? "card",
      csvCell(item.card.setName),
      item.card.number,
      item.printing,
      item.condition,
      item.graded ? `${item.graded.company} ${item.graded.grade}` : "",
      csvCell(item.binder ?? ""),
      item.qty,
      item.cost.toFixed(2),
      (ownedValue(item) / item.qty).toFixed(2),
      item.estimate ? `${item.estimate.low}-${item.estimate.high}` : "",
    ].join(","),
  );
  return [
    "name,type,set,number,printing,condition,graded,binder,qty,cost_each_usd,value_each_usd,grade_estimate",
    ...rows,
  ].join("\n");
}

export function resetAll() {
  commit({ ...empty(), settings: state.settings, seenWelcome: true });
}
