import assert from "node:assert/strict";
import test from "node:test";
import { POKEMON } from "./types.ts";

test("missing game on a saved card is pokemon", () => {
  const saved = { id: "base1-4", name: "Charizard", number: "4", setId: "base1", setName: "Base Set", prices: [], fetchedAt: 1 };
  const game = (saved as { game?: string }).game || POKEMON;
  assert.equal(game, "pokemon");
});
