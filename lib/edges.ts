export type Gray = { px: Float32Array; w: number; h: number };
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Borders = { l: number; r: number; t: number; b: number };

export function toGray(data: Uint8ClampedArray, w: number, h: number): Gray {
  const px = new Float32Array(w * h);
  for (let i = 0, p = 0; i < px.length; i++, p += 4) {
    px[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  return { px, w, h };
}

export function shrink(image: Gray, maxSide: number): Gray {
  const scale = Math.min(1, maxSide / Math.max(image.w, image.h));
  if (scale === 1) return image;
  const w = Math.max(1, Math.round(image.w * scale));
  const h = Math.max(1, Math.round(image.h * scale));
  const px = new Float32Array(w * h);
  const sx = image.w / w;
  const sy = image.h / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let sum = 0;
      let count = 0;
      for (let yy = y0; yy < y1 && yy < image.h; yy++) {
        const row = yy * image.w;
        for (let xx = x0; xx < x1 && xx < image.w; xx++) {
          sum += image.px[row + xx];
          count++;
        }
      }
      px[y * w + x] = count ? sum / count : 0;
    }
  }
  return { px, w, h };
}

function blur(image: Gray): Gray {
  const { w, h } = image;
  const horizontal = new Float32Array(w * h);
  const px = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const left = image.px[y * w + Math.max(0, x - 1)];
      const mid = image.px[y * w + x];
      const right = image.px[y * w + Math.min(w - 1, x + 1)];
      horizontal[y * w + x] = (left + 2 * mid + right) / 4;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const up = horizontal[Math.max(0, y - 1) * w + x];
      const mid = horizontal[y * w + x];
      const down = horizontal[Math.min(h - 1, y + 1) * w + x];
      px[y * w + x] = (up + 2 * mid + down) / 4;
    }
  }
  return { px, w, h };
}

function verticalEdges(image: Gray, y0: number, y1: number, threshold: number) {
  const { w, h, px } = image;
  const top = Math.max(1, Math.floor(h * y0));
  const bottom = Math.min(h - 1, Math.ceil(h * y1));
  const scores = new Float32Array(w);
  for (let x = 1; x < w - 1; x++) {
    let hits = 0;
    for (let y = top; y < bottom; y++) {
      const i = y * w + x;
      if (Math.abs(px[i + 1] - px[i - 1]) > threshold) hits++;
    }
    scores[x] = hits / Math.max(1, bottom - top);
  }
  return scores;
}

function horizontalEdges(image: Gray, x0: number, x1: number, threshold: number) {
  const { w, h, px } = image;
  const left = Math.max(1, Math.floor(w * x0));
  const right = Math.min(w - 1, Math.ceil(w * x1));
  const scores = new Float32Array(h);
  for (let y = 1; y < h - 1; y++) {
    let hits = 0;
    for (let x = left; x < right; x++) {
      const i = y * w + x;
      if (Math.abs(px[i + w] - px[i - w]) > threshold) hits++;
    }
    scores[y] = hits / Math.max(1, right - left);
  }
  return scores;
}

function climb(scores: Float32Array, index: number, limit: number) {
  const step = limit > index ? 1 : -1;
  let cursor = index;
  while (cursor + step !== limit && scores[cursor + step] > scores[cursor]) cursor += step;
  return cursor;
}

function findEdge(scores: Float32Array, from: number, to: number, side: "start" | "end", ratio = 0.6, floor = 0.25) {
  let peak = 0;
  const start = Math.max(1, Math.min(from, to));
  const end = Math.min(scores.length - 2, Math.max(from, to));
  for (let i = start; i <= end; i++) peak = Math.max(peak, scores[i]);
  if (peak < floor) return { index: -1, score: peak };
  const cutoff = peak * ratio;
  if (side === "start") {
    for (let i = start; i <= end; i++) {
      if (scores[i] >= cutoff) return { index: climb(scores, i, end), score: peak };
    }
  } else {
    for (let i = end; i >= start; i--) {
      if (scores[i] >= cutoff) return { index: climb(scores, i, start), score: peak };
    }
  }
  return { index: -1, score: peak };
}

function snap(full: Gray, box: Box) {
  const small = shrink(full, 1400);
  const vertical = verticalEdges(small, 0.3, 0.7, 22);
  const horizontal = horizontalEdges(small, 0.3, 0.7, 22);
  const nudge = (scores: Float32Array, value: number, size: number, side: "start" | "end") => {
    if (value <= 0.001 || value >= 0.999) return value;
    const hit = findEdge(
      scores,
      Math.max(1, Math.round((value - 0.012) * size)),
      Math.min(size - 2, Math.round((value + 0.012) * size)),
      side,
      0.6,
      0.2,
    );
    if (hit.index < 0) return value;
    return side === "start" ? hit.index / size : (hit.index + 1) / size;
  };
  box.x0 = nudge(vertical, box.x0, small.w, "start");
  box.x1 = nudge(vertical, box.x1, small.w, "end");
  box.y0 = nudge(horizontal, box.y0, small.h, "start");
  box.y1 = nudge(horizontal, box.y1, small.h, "end");
}

function innerEdge(scores: Float32Array, from: number, to: number, side: "start" | "end", size: number) {
  let hit = findEdge(scores, from, to, side, 0.55, 0.2);
  const margin = Math.round(0.022 * size);
  const distance = side === "start" ? hit.index : size - 1 - hit.index;
  if (hit.index > 0 && distance <= margin) {
    const next =
      side === "start"
        ? findEdge(scores, hit.index + 2, to, side, 0.55, 0.2)
        : findEdge(scores, from, hit.index - 2, side, 0.55, 0.2);
    if (next.index > 0) hit = next;
  }
  return hit;
}

export function detectCardBounds(image: Gray) {
  const small = blur(shrink(image, 420));
  const vertical = verticalEdges(small, 0.3, 0.7, 18);
  const horizontal = horizontalEdges(small, 0.3, 0.7, 18);
  const left = findEdge(vertical, 1, Math.floor(0.42 * small.w), "start");
  const right = findEdge(vertical, Math.ceil(0.58 * small.w), small.w - 2, "end");
  const top = findEdge(horizontal, 1, Math.floor(0.42 * small.h), "start");
  const bottom = findEdge(horizontal, Math.ceil(0.58 * small.h), small.h - 2, "end");
  const box: Box = {
    x0: left.index > 0 ? left.index / small.w : 0,
    x1: right.index > 0 ? (right.index + 1) / small.w : 1,
    y0: top.index > 0 ? top.index / small.h : 0,
    y1: bottom.index > 0 ? (bottom.index + 1) / small.h : 1,
  };
  snap(image, box);
  const found = [left, right, top, bottom].filter((edge) => edge.index > 0).length;
  const ratio = ((box.y1 - box.y0) * image.h) / Math.max(1, (box.x1 - box.x0) * image.w);
  return { box, confidence: (found / 4) * (ratio > 1.2 && ratio < 1.6 ? 1 : 0.5) };
}

export function detectInnerBorders(image: Gray) {
  const small = blur(shrink(image, 600));
  const vertical = verticalEdges(small, 0.3, 0.7, 14);
  const horizontal = horizontalEdges(small, 0.25, 0.75, 14);
  const insetX = Math.max(2, Math.round(0.012 * small.w));
  const insetY = Math.max(2, Math.round(0.01 * small.h));
  const left = innerEdge(vertical, insetX, Math.round(0.2 * small.w), "start", small.w);
  const right = innerEdge(vertical, Math.round(0.8 * small.w), small.w - 1 - insetX, "end", small.w);
  const top = innerEdge(horizontal, insetY, Math.round(0.16 * small.h), "start", small.h);
  const bottom = innerEdge(horizontal, Math.round(0.84 * small.h), small.h - 1 - insetY, "end", small.h);
  const fallback = { l: 0.06, r: 0.06, t: 0.045, b: 0.045 };
  const borders: Borders = {
    l: left.index > 0 ? (left.index + 0.5) / small.w : fallback.l,
    r: right.index > 0 ? 1 - (right.index + 0.5) / small.w : fallback.r,
    t: top.index > 0 ? (top.index + 0.5) / small.h : fallback.t,
    b: bottom.index > 0 ? 1 - (bottom.index + 0.5) / small.h : fallback.b,
  };
  const found = [left, right, top, bottom].filter((edge) => edge.index > 0).length;
  return { borders, confidence: found / 4 };
}
