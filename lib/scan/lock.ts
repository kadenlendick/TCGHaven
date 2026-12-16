import { cornerDelta, quadShape, shapeInFrame, type Quad } from "./quad";

export type Hint =
  | "Fit the whole card in the frame"
  | "Tip: a plain, darker surface helps the edges stand out"
  | "Card found. Hold steady"
  | "Move closer"
  | "Move back a little"
  | "Keep the whole card in view"
  | "Straighten the card a bit"
  | "Too blurry. Hold still"
  | "Too dark. Turn on the light"
  | "Glare on the card. Tilt the phone slightly"
  | "Hold steady"
  | "Got it"
  | "Tap the shutter to capture"
  | "Swap in the next card"
  | "Reading the card…";

export type LiveState = "searching" | "found" | "adjust" | "locking" | "locked" | "lowlight" | "glare";

export type FrameInfo = {
  quad: Quad | null;
  area: number;
  aspect: number;
  tilt: number;
  sharpness: number;
  luma: number;
  glare: number;
  oppositeOk: boolean;
  anglesOk: boolean;
  convex: boolean;
  touchesEdge: boolean;
};

export type Tracker = {
  state: LiveState;
  hint: Hint;
  goodRun: number;
  missRun: number;
  foundRun: number;
  display: Quad | null;
  lastGood: Quad | null;
  lastArea: number;
  searchingFor: number;
  sawCardAt: number;
  cooldownUntil: number;
  nudgeAt: number;
  held: boolean;
};

export function createTracker(now = 0): Tracker {
  return {
    state: "searching",
    hint: "Fit the whole card in the frame",
    goodRun: 0,
    missRun: 0,
    foundRun: 0,
    display: null,
    lastGood: null,
    lastArea: 0,
    searchingFor: now,
    sawCardAt: 0,
    cooldownUntil: 0,
    nudgeAt: now,
    held: false,
  };
}

export function judgeFrame(frame: FrameInfo): { good: boolean; hint: Hint; state: LiveState } {
  if (!frame.quad || !frame.convex || !frame.oppositeOk || !frame.anglesOk) {
    return { good: false, hint: "Fit the whole card in the frame", state: "searching" };
  }
  if (frame.luma < 42) return { good: false, hint: "Too dark. Turn on the light", state: "lowlight" };
  if (frame.glare > 0.06) return { good: false, hint: "Glare on the card. Tilt the phone slightly", state: "glare" };
  if (frame.area < 0.22) return { good: false, hint: "Move closer", state: "adjust" };
  if (frame.area > 0.88 || frame.touchesEdge) return { good: false, hint: "Keep the whole card in view", state: "adjust" };
  if (frame.aspect < 0.64 || frame.aspect > 0.8) return { good: false, hint: "Straighten the card a bit", state: "adjust" };
  if (frame.tilt > 1.35) return { good: false, hint: "Straighten the card a bit", state: "adjust" };
  if (frame.sharpness < 18) return { good: false, hint: "Too blurry. Hold still", state: "adjust" };
  return { good: true, hint: "Hold steady", state: "found" };
}

function stable(prev: Quad, next: Quad, prevArea: number, area: number) {
  return cornerDelta(prev, next) < 0.012 && Math.abs(area - prevArea) / Math.max(prevArea, 1e-6) < 0.04;
}

export function pushFrame(tracker: Tracker, frame: FrameInfo | null, now: number): Tracker {
  const next = { ...tracker };
  if (next.held) {
    if (!frame?.quad) {
      next.missRun += 1;
      if (next.missRun >= 4) {
        next.held = false;
        next.state = "searching";
        next.display = null;
        next.lastGood = null;
        next.goodRun = 0;
        next.searchingFor = now;
        next.hint = "Fit the whole card in the frame";
      }
      return next;
    }
    next.missRun = 0;
    next.display = frame.quad;
    next.state = "found";
    next.hint = "Swap in the next card";
    next.goodRun = 0;
    return next;
  }
  if (!frame?.quad) {
    next.goodRun = 0;
    next.foundRun = 0;
    next.missRun += 1;
    if (next.missRun >= 4) {
      next.state = "searching";
      next.display = null;
      next.lastGood = null;
      next.hint = now - next.searchingFor > 4000 ? "Tip: a plain, darker surface helps the edges stand out" : "Fit the whole card in the frame";
    }
    if (next.sawCardAt && now - next.sawCardAt > 8000 && next.state === "searching") next.hint = "Tap the shutter to capture";
    return next;
  }
  next.missRun = 0;
  next.foundRun += 1;
  if (!next.sawCardAt) next.sawCardAt = now;
  const judged = judgeFrame(frame);
  if (!judged.good) {
    next.goodRun = 0;
    next.state = judged.state === "searching" ? (next.foundRun >= 2 ? "found" : "searching") : judged.state;
    next.hint = judged.hint;
    if (next.foundRun >= 2) next.display = frame.quad;
    return next;
  }
  const steady = next.lastGood ? stable(next.lastGood, frame.quad, next.lastArea, frame.area) : false;
  next.goodRun = steady ? next.goodRun + 1 : 1;
  next.lastGood = frame.quad;
  next.lastArea = frame.area;
  next.display = frame.quad;
  if (now < next.cooldownUntil) {
    next.state = "found";
    next.hint = "Swap in the next card";
    next.goodRun = 0;
    return next;
  }
  if (next.goodRun >= 6) {
    next.state = "locked";
    next.hint = "Got it";
    next.cooldownUntil = now + 500;
    return next;
  }
  next.state = next.goodRun >= 3 ? "locking" : "found";
  next.hint = next.state === "locking" ? "Hold steady" : "Card found. Hold steady";
  if (next.sawCardAt && now - next.sawCardAt > 8000 && next.goodRun < 6) next.hint = "Tap the shutter to capture";
  return next;
}

export function frameFromQuad(quad: Quad | null, extra: Partial<FrameInfo> & { frameW?: number; frameH?: number } = {}): FrameInfo {
  if (!quad) {
    return {
      quad: null,
      area: 0,
      aspect: 0,
      tilt: 0,
      sharpness: 0,
      luma: 0,
      glare: 0,
      oppositeOk: false,
      anglesOk: false,
      convex: false,
      touchesEdge: false,
      ...extra,
    };
  }
  const shape = extra.frameW && extra.frameH ? shapeInFrame(quad, extra.frameW, extra.frameH) : quadShape(quad);
  const touchesEdge = quad.some((p) => p.x < 0.02 || p.y < 0.02 || p.x > 0.98 || p.y > 0.98);
  return {
    quad,
    area: shape.area,
    aspect: shape.aspect,
    tilt: shape.tilt,
    sharpness: extra.sharpness ?? 40,
    luma: extra.luma ?? 120,
    glare: extra.glare ?? 0,
    oppositeOk: shape.oppositeOk,
    anglesOk: shape.anglesOk,
    convex: shape.convex,
    touchesEdge,
  };
}
