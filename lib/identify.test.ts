import assert from "node:assert/strict";
import test from "node:test";
import { finalizeCandidates, scoreNameCandidates, scoreNumberCandidates } from "./identify.ts";
import type { SetInfo } from "./types.ts";

const base: SetInfo = { id: "base1", name: "Base Set", official: 102, total: 102 };
const obsidian: SetInfo = { id: "sv3", name: "Obsidian Flames", official: 197, total: 230 };

test("set total narrows a name search instead of keeping the newest print", () => {
  const ranked = finalizeCandidates(
    scoreNameCandidates(
      [
        { id: "sv3-223", game: "pokemon", name: "Charizard ex", number: "223", set: obsidian },
        { id: "base1-4", game: "pokemon", name: "Charizard", number: "4", set: base },
      ],
      "Charizard",
      ["102"],
    ),
  );
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, "base1-4");
  assert.equal(ranked[0].confirmed, false);
  assert.equal(ranked[0].via, "name");
});

test("a number plus the printed total can be auto picked", () => {
  const ranked = finalizeCandidates(
    scoreNumberCandidates(
      [
        { id: "base1-4", game: "pokemon", name: "Charizard", number: "4", set: base },
        { id: "sv1-4", game: "pokemon", name: "Charmander", number: "4", set: { id: "sv1", name: "Scarlet", official: 198, total: 258 } },
      ],
      "102",
      "Charizard",
    ),
  );
  assert.equal(ranked[0].id, "base1-4");
  assert.equal(ranked[0].confirmed, true);
  assert.equal(ranked[0].totalMatch, true);
});

test("two close number hits stay unconfirmed so the user can pick", () => {
  const other: SetInfo = { id: "base4", name: "Base Set 2", official: 102, total: 130 };
  const ranked = finalizeCandidates(
    scoreNumberCandidates(
      [
        { id: "base1-4", game: "pokemon", name: "Charizard", number: "4", set: base },
        { id: "base4-4", game: "pokemon", name: "Charizard", number: "4", set: other },
      ],
      "102",
      "Charizard",
    ),
  );
  assert.equal(ranked[0].confirmed, false);
  assert.equal(ranked.length, 2);
});

test("name-only matches are never treated as confirmed", () => {
  const ranked = finalizeCandidates(
    scoreNameCandidates([{ id: "base1-4", game: "pokemon", name: "Charizard", number: "4", set: base }], "Charizard", []),
  );
  assert.equal(ranked[0].confirmed, false);
});
