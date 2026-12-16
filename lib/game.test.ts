import assert from "node:assert/strict";
import test from "node:test";
import { migrateSaved } from "./storage.ts";

test("a saved card without a game loads as pokemon", () => {
  const state = migrateSaved({
    owned: [
      {
        id: "row1",
        card: {
          id: "base1-4",
          name: "Charizard",
          number: "4",
          setId: "base1",
          setName: "Base Set",
          prices: [],
          fetchedAt: 1,
        },
        printing: "holofoil",
        condition: "NM",
        qty: 1,
        cost: 20,
        addedAt: 1,
      },
    ],
    wishlist: [
      {
        card: { id: "base1-4", name: "Charizard", number: "4", setId: "base1", setName: "Base Set", prices: [], fetchedAt: 1 },
        addedAt: 2,
      },
    ],
  });
  assert.equal(state.owned[0].game, "pokemon");
  assert.equal(state.owned[0].card.game, "pokemon");
  assert.equal(state.wishlist[0].game, "pokemon");
  assert.equal(state.wishlist[0].card.game, "pokemon");
});
