import { Linking } from "react-native";
import type { Card } from "./types";

function query(card: Pick<Card, "name" | "number" | "setTotal">, extra = "") {
  return encodeURIComponent(
    `${card.name} ${card.number}${card.setTotal ? `/${card.setTotal}` : ""}${extra ? ` ${extra}` : ""}`.trim(),
  );
}

export function openEbaySold(card: Pick<Card, "name" | "number" | "setTotal">, extra = "") {
  Linking.openURL(`https://www.ebay.com/sch/i.html?_nkw=${query(card, extra)}&LH_Sold=1&LH_Complete=1`);
}

export function openTcgplayer(card: Pick<Card, "name" | "number" | "setTotal">) {
  Linking.openURL(`https://www.tcgplayer.com/search/pokemon/product?q=${query(card)}`);
}
