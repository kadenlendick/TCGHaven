import type { Currency, OwnedCard, PriceQuote } from "./types";

export const EUR_TO_USD = 1.08;

const WEAR: Record<string, number> = { NM: 1, LP: 0.85, MP: 0.7, HP: 0.5, DMG: 0.3 };

export function toUsd(amount: number, currency?: Currency) {
  return currency === "EUR" ? amount * EUR_TO_USD : amount;
}

export function money(amount: number, currency: Currency = "USD") {
  const symbol = currency === "EUR" ? "€" : "$";
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const digits = abs >= 1000 ? 0 : 2;
  return `${sign}${symbol}${abs.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function signedMoney(amount: number) {
  return `${amount >= 0 ? "+" : ""}${money(amount)}`;
}

export function pct(now: number, then: number) {
  return then ? ((now - then) / then) * 100 : 0;
}

export function ago(time?: number) {
  if (!time) return "never";
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
}

export function priceFor(owned: OwnedCard): PriceQuote | undefined {
  return owned.card.prices.find((p) => p.key === owned.printing) ?? owned.card.prices[0];
}

export function unitValue(owned: OwnedCard) {
  if (owned.manualValue != null) return owned.manualValue;
  if (owned.graded && owned.slabValues) {
    if (owned.graded.grade >= 10 && owned.slabValues.psa10) return owned.slabValues.psa10;
    if (owned.graded.grade >= 9 && owned.graded.grade < 10 && owned.slabValues.psa9) {
      return owned.slabValues.psa9;
    }
  }
  const quote = priceFor(owned);
  if (!quote) return 0;
  const usd = toUsd(quote.market, quote.currency);
  if (owned.graded) return usd;
  return usd * (WEAR[owned.condition] ?? 1);
}

export function ownedValue(owned: OwnedCard) {
  return unitValue(owned) * owned.qty;
}
