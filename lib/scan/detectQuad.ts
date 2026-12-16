import { orderQuad, type Point, type Quad } from "./quad";

function blur(src: Float32Array, w: number, h: number) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          sum += src[yy * w + xx];
          n++;
        }
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

function background(gray: Float32Array, w: number, h: number) {
  const samples: number[] = [];
  const s = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  for (const [x0, y0] of [
    [0, 0],
    [w - s, 0],
    [0, h - s],
    [w - s, h - s],
  ]) {
    for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) samples.push(gray[y * w + x]);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)] ?? 0;
}

function maskOf(gray: Float32Array, sat: Float32Array | undefined, w: number, h: number) {
  const smooth = blur(gray, w, h);
  const bg = background(smooth, w, h);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    const contrast = Math.abs(smooth[i] - bg) > 18;
    const vivid = sat ? sat[i] > 0.18 : false;
    const edge = i > w && i < mask.length - w && Math.abs(smooth[i + 1] - smooth[i - 1]) + Math.abs(smooth[i + w] - smooth[i - w]) > 28;
    mask[i] = contrast || vivid || edge ? 1 : 0;
  }
  return mask;
}

function largestComponent(mask: Uint8Array, w: number, h: number) {
  const seen = new Uint8Array(mask.length);
  let best: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 2) {
    if (!mask[start] || seen[start]) continue;
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;
    const pixels: number[] = [];
    while (stack.length) {
      const i = stack.pop()!;
      pixels.push(i);
      const x = i % w;
      const y = (i / w) | 0;
      const neighbors = [
        x > 0 ? i - 1 : -1,
        x + 1 < w ? i + 1 : -1,
        y > 0 ? i - w : -1,
        y + 1 < h ? i + w : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && mask[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (pixels.length > best.length) best = pixels;
  }
  return best;
}

function boundary(pixels: number[], mask: Uint8Array, w: number, h: number) {
  const points: Point[] = [];
  for (let k = 0; k < pixels.length; k += 3) {
    const i = pixels[k];
    const x = i % w;
    const y = (i / w) | 0;
    const edge =
      x === 0 || y === 0 || x === w - 1 || y === h - 1 || !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w];
    if (edge) points.push({ x, y });
  }
  return points;
}

function convexHull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function minAreaRect(hull: Point[]): Point[] {
  let best = Infinity;
  let quad: Point[] = hull.slice(0, 4);
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const c = Math.cos(-ang);
    const s = Math.sin(-ang);
    let minx = Infinity;
    let miny = Infinity;
    let maxx = -Infinity;
    let maxy = -Infinity;
    for (const p of hull) {
      const x = p.x * c - p.y * s;
      const y = p.x * s + p.y * c;
      minx = Math.min(minx, x);
      maxx = Math.max(maxx, x);
      miny = Math.min(miny, y);
      maxy = Math.max(maxy, y);
    }
    const area = (maxx - minx) * (maxy - miny);
    if (area < best) {
      best = area;
      const ci = Math.cos(ang);
      const si = Math.sin(ang);
      quad = [
        { x: minx, y: miny },
        { x: maxx, y: miny },
        { x: maxx, y: maxy },
        { x: minx, y: maxy },
      ].map((p) => ({ x: p.x * ci - p.y * si, y: p.x * si + p.y * ci }));
    }
  }
  return quad;
}

export function detectQuad(gray: Float32Array, w: number, h: number, sat?: Float32Array): Quad | null {
  if (w < 8 || h < 8) return null;
  const mask = maskOf(gray, sat, w, h);
  const pixels = largestComponent(mask, w, h);
  if (pixels.length < w * h * 0.04) return null;
  const edge = boundary(pixels, mask, w, h);
  if (edge.length < 4) return null;
  const hull = convexHull(edge);
  if (hull.length < 4) return null;
  const rect = minAreaRect(hull);
  const ordered = orderQuad(rect);
  if (!ordered) return null;
  return ordered.map((p) => ({ x: p.x / w, y: p.y / h })) as Quad;
}

export function grayAndSat(data: Uint8ClampedArray, w: number, h: number) {
  const gray = new Float32Array(w * h);
  const sat = new Float32Array(w * h);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[i] = max === 0 ? 0 : (max - min) / max;
  }
  return { gray, sat };
}
