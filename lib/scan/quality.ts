import { shoelace, type Quad } from "./quad";

export function regionStats(gray: Float32Array, w: number, h: number, quad: Quad) {
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  let glare = 0;
  let sharp = 0;
  const minX = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.x)) * w));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(...quad.map((p) => p.x)) * w));
  const minY = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.y)) * h));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(...quad.map((p) => p.y)) * h));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!inside(quad, x / w, y / h)) continue;
      const v = gray[y * w + x];
      n++;
      sum += v;
      if (v > 245) glare++;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const lap = gray[y * w + x] * 4 - gray[y * w + x - 1] - gray[y * w + x + 1] - gray[(y - 1) * w + x] - gray[(y + 1) * w + x];
        sumSq += lap * lap;
        sharp++;
      }
    }
  }
  return {
    luma: n ? sum / n : 0,
    glare: n ? glare / n : 0,
    sharpness: sharp ? sumSq / sharp : 0,
    area: shoelace(quad),
  };
}

function inside(quad: Quad, x: number, y: number) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (cross === 0) continue;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}
