import assert from "node:assert/strict";
import test from "node:test";
import { parseCardNumbers, parseSetTotals, pickNameLine, nameScore } from "./numbers.ts";

test("reads a normal collector number", () => {
  assert.deepEqual(parseCardNumbers("4/102"), [{ number: "4", total: "102" }]);
  assert.deepEqual(parseCardNumbers("004 / 102"), [{ number: "4", total: "102" }]);
  assert.deepEqual(parseCardNumbers("O4/1O2"), [{ number: "4", total: "102" }]);
});

test("keeps a secret-rare number that is really printed that way", () => {
  assert.deepEqual(parseCardNumbers("186/165"), [{ number: "186", total: "165" }]);
  assert.deepEqual(parseCardNumbers("201/198"), [{ number: "201", total: "198" }]);
});

test("does not merge copyright years into the collector number", () => {
  const line = "©1995, 96, 98, 99 Nintendo 4/102";
  assert.deepEqual(parseCardNumbers(line), [{ number: "4", total: "102" }]);
  assert.deepEqual(parseCardNumbers("1995 96 98 99\n4/102"), [{ number: "4", total: "102" }]);
  assert.deepEqual(parseCardNumbers("994/102"), []);
  assert.deepEqual(parseSetTotals("994/102"), ["102"]);
  assert.deepEqual(parseSetTotals("©1995, 96, 98, 99 4/102"), ["102"]);
});

test("ignores tiny fractions and duplicate hits", () => {
  assert.deepEqual(parseCardNumbers("1/5"), []);
  assert.deepEqual(parseCardNumbers("4/102\n4/102"), [{ number: "4", total: "102" }]);
});

test("name line drops hp and stage words", () => {
  assert.equal(pickNameLine("BASIC Stage1 120 HP Charizard"), "Charizard");
});

test("name score matches the first word even with an accent", () => {
  assert.equal(nameScore("Charizard", "charizard 4/102"), 1);
  assert.equal(nameScore("Flabébé", "flabebe"), 1);
  assert.ok(nameScore("Pikachu", "totally different") < 0.5);
});
