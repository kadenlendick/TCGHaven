import assert from "node:assert/strict";
import test from "node:test";
import { detectQuad } from "./detectQuad.ts";
import { createTracker, frameFromQuad, pushFrame } from "./lock.ts";
import { matchLevel } from "./confidence.ts";
import { orderQuad, type Quad } from "./quad.ts";
import type { Candidate } from "../types.ts";

function fillCard(w: number, h: number, x0: number, y0: number, x1: number, y1: number, card = 210, bg = 30) {
  const gray = new Float32Array(w * h);
  gray.fill(bg);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) gray[y * w + x] = card;
  return gray;
}

test("finds a card on a dark background", () => {
  const gray = fillCard(160, 220, 30, 28, 130, 188);
  const quad = detectQuad(gray, 160, 220);
  assert.ok(quad);
  const xs = quad!.map((p) => p.x * 160);
  const ys = quad!.map((p) => p.y * 220);
  assert.ok(Math.abs(Math.min(...xs) - 30) <= 8);
  assert.ok(Math.abs(Math.max(...xs) - 130) <= 8);
  assert.ok(Math.abs(Math.min(...ys) - 28) <= 8);
  assert.ok(Math.abs(Math.max(...ys) - 188) <= 8);
});

test("finds a dark card on a light table", () => {
  const gray = fillCard(180, 240, 36, 30, 144, 200, 40, 230);
  const quad = detectQuad(gray, 180, 240);
  assert.ok(quad);
  const xs = quad!.map((p) => p.x * 180);
  const ys = quad!.map((p) => p.y * 240);
  assert.ok(Math.abs(Math.min(...xs) - 36) <= 8);
  assert.ok(Math.abs(Math.max(...xs) - 144) <= 8);
  assert.ok(Math.abs(Math.min(...ys) - 30) <= 8);
  assert.ok(Math.abs(Math.max(...ys) - 200) <= 8);
});

test("locks after six steady frames and not on a name-only match", () => {
  const quad = orderQuad([
    { x: 0.27, y: 0.16 },
    { x: 0.73, y: 0.16 },
    { x: 0.73, y: 0.8 },
    { x: 0.27, y: 0.8 },
  ]) as Quad;
  let tracker = createTracker(0);
  for (let i = 0; i < 6; i++) tracker = pushFrame(tracker, frameFromQuad(quad, { sharpness: 40, luma: 120, glare: 0 }), 1000 + i * 80);
  assert.equal(tracker.state, "locked");

  const nameOnly: Candidate = {
    id: "sv3-223",
    game: "pokemon",
    name: "Charizard ex",
    number: "223",
    score: 1,
    confirmed: false,
    via: "name",
    totalMatch: false,
  };
  assert.notEqual(matchLevel([nameOnly], false), "sure");
  const sure: Candidate = {
    id: "base1-4",
    game: "pokemon",
    name: "Charizard",
    number: "4",
    score: 3.5,
    confirmed: true,
    via: "number",
    totalMatch: true,
  };
  assert.equal(matchLevel([sure], true), "sure");
});
