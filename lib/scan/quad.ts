export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];

export function dist(a: Point, b: Point) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function shoelace(quad: Quad) {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function orderQuad(points: Point[]): Quad | null {
  if (points.length < 4) return null;
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const sorted = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  const four = sorted.slice(0, 4) as Point[];
  let start = 0;
  let best = Infinity;
  four.forEach((p, i) => {
    const score = p.x + p.y;
    if (score < best) {
      best = score;
      start = i;
    }
  });
  const ordered = [0, 1, 2, 3].map((i) => four[(start + i) % 4]) as Quad;
  return ordered;
}

export function shapeInFrame(quad: Quad, frameW: number, frameH: number) {
  const pixels = quad.map((point) => ({ x: point.x * frameW, y: point.y * frameH })) as Quad;
  const shape = quadShape(pixels);
  return { ...shape, area: shoelace(quad) };
}

export function quadShape(quad: Quad) {
  const [tl, tr, br, bl] = quad;
  const top = dist(tl, tr);
  const right = dist(tr, br);
  const bottom = dist(br, bl);
  const left = dist(bl, tl);
  const width = (top + bottom) / 2;
  const height = (left + right) / 2;
  const aspect = height > 0 ? width / height : 0;
  const tilt = Math.max(Math.max(top, bottom) / Math.max(1e-6, Math.min(top, bottom)), Math.max(left, right) / Math.max(1e-6, Math.min(left, right)));
  const oppositeOk = Math.abs(top - bottom) / Math.max(top, bottom, 1e-6) <= 0.25 && Math.abs(left - right) / Math.max(left, right, 1e-6) <= 0.25;
  const anglesOk = [tl, tr, br, bl].every((point, i) => {
    const prev = quad[(i + 3) % 4];
    const next = quad[(i + 1) % 4];
    const v1x = prev.x - point.x;
    const v1y = prev.y - point.y;
    const v2x = next.x - point.x;
    const v2y = next.y - point.y;
    const dot = v1x * v2x + v1y * v2y;
    const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (mag < 1e-6) return false;
    const deg = (Math.acos(Math.min(1, Math.max(-1, dot / mag))) * 180) / Math.PI;
    return deg >= 60 && deg <= 120;
  });
  const convex = shoelace(quad) > 0 && crossSign(quad);
  return { aspect, tilt, area: shoelace(quad), oppositeOk, anglesOk, convex, width, height };
}

function crossSign(quad: Quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) continue;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

export function cornerDelta(a: Quad, b: Quad) {
  let max = 0;
  for (let i = 0; i < 4; i++) max = Math.max(max, dist(a[i], b[i]));
  return max;
}

function alpha(dt: number, cutoff: number) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export function createOneEuro(minCutoff = 1, beta = 0.02, dCutoff = 1) {
  let xPrev: number | null = null;
  let dxPrev = 0;
  let tPrev: number | null = null;
  return (x: number, t: number) => {
    if (xPrev == null || tPrev == null) {
      xPrev = x;
      tPrev = t;
      return x;
    }
    const dt = Math.max(1e-3, t - tPrev);
    const dx = (x - xPrev) / dt;
    const dxHat = alpha(dt, dCutoff) * dx + (1 - alpha(dt, dCutoff)) * dxPrev;
    const cutoff = minCutoff + beta * Math.abs(dxHat);
    const xHat = alpha(dt, cutoff) * x + (1 - alpha(dt, cutoff)) * xPrev;
    xPrev = xHat;
    dxPrev = dxHat;
    tPrev = t;
    return xHat;
  };
}

export function smoothQuad(filters: ReturnType<typeof createOneEuro>[], quad: Quad, t: number): Quad {
  return quad.map((point, i) => ({
    x: filters[i * 2](point.x, t),
    y: filters[i * 2 + 1](point.y, t),
  })) as Quad;
}

export function createQuadFilters() {
  return Array.from({ length: 8 }, () => createOneEuro());
}

// Map normalized preview quad through object-fit: cover into source pixel space.
export function previewQuadToSource(quad: Quad, videoW: number, videoH: number, viewW: number, viewH: number): Quad {
  const scale = Math.max(viewW / videoW, viewH / videoH);
  const drawnW = videoW * scale;
  const drawnH = videoH * scale;
  const offsetX = (drawnW - viewW) / 2;
  const offsetY = (drawnH - viewH) / 2;
  return quad.map((point) => ({
    x: (point.x * viewW + offsetX) / scale,
    y: (point.y * viewH + offsetY) / scale,
  })) as Quad;
}

function solve8(a: number[][], b: number[]) {
  const n = 8;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    const div = m[col][col] || 1e-12;
    for (let j = col; j <= n; j++) m[col][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = m[row][col];
      for (let j = col; j <= n; j++) m[row][j] -= factor * m[col][j];
    }
  }
  return m.map((row) => row[n]);
}

export function homography(src: Quad, dst: Quad) {
  const a: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve8(a, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function applyH(h: number[], x: number, y: number) {
  const den = h[6] * x + h[7] * y + h[8];
  return { x: (h[0] * x + h[1] * y + h[2]) / den, y: (h[3] * x + h[4] * y + h[5]) / den };
}

function sample(data: Uint8ClampedArray, w: number, h: number, x: number, y: number) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const px = (ix: number, iy: number) => {
    const i = (iy * w + ix) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  const a = px(x0, y0);
  const b = px(x1, y0);
  const c = px(x0, y1);
  const d = px(x1, y1);
  return [0, 1, 2, 3].map((ch) => (a[ch] * (1 - fx) + b[ch] * fx) * (1 - fy) + (c[ch] * (1 - fx) + d[ch] * fx) * fy);
}

export const WARP_W = 756;
export const WARP_H = 1056;

export function warpToCard(source: ImageData, quad: Quad) {
  const dest = new ImageData(WARP_W, WARP_H);
  const target: Quad = [
    { x: 0, y: 0 },
    { x: WARP_W - 1, y: 0 },
    { x: WARP_W - 1, y: WARP_H - 1 },
    { x: 0, y: WARP_H - 1 },
  ];
  const h = homography(target, quad);
  for (let y = 0; y < WARP_H; y++) {
    for (let x = 0; x < WARP_W; x++) {
      const p = applyH(h, x, y);
      const rgba = sample(source.data, source.width, source.height, p.x, p.y);
      const i = (y * WARP_W + x) * 4;
      dest.data[i] = rgba[0];
      dest.data[i + 1] = rgba[1];
      dest.data[i + 2] = rgba[2];
      dest.data[i + 3] = 255;
    }
  }
  return dest;
}
