import { detectCardBounds, detectInnerBorders, toGray, type Box, type Borders } from "./edges";

export const imageToolsAvailable = typeof document !== "undefined";

export function loadImage(source: string | Blob) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    image.onload = () => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => reject(new Error("Could not open that photo."));
    image.src = url;
  });
}

export function drawScaled(image: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }, maxSide: number) {
  const width = image.naturalWidth || image.width || 1;
  const height = image.naturalHeight || image.height || 1;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function grayOf(canvas: HTMLCanvasElement) {
  const data = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  return toGray(data.data, canvas.width, canvas.height);
}

export function cropTo(canvas: HTMLCanvasElement, box: Box, maxHeight = 1100) {
  const sx = box.x0 * canvas.width;
  const sy = box.y0 * canvas.height;
  const sw = Math.max(1, (box.x1 - box.x0) * canvas.width);
  const sh = Math.max(1, (box.y1 - box.y0) * canvas.height);
  const height = Math.min(maxHeight, Math.round(1.5 * sh));
  const width = Math.round(height * (sw / sh));
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, width, height);
  return out;
}

function slice(canvas: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round((x1 - x0) * canvas.width));
  out.height = Math.max(1, Math.round((y1 - y0) * canvas.height));
  out.getContext("2d")!.drawImage(
    canvas,
    x0 * canvas.width,
    y0 * canvas.height,
    out.width,
    out.height,
    0,
    0,
    out.width,
    out.height,
  );
  return out;
}

function contrast(canvas: HTMLCanvasElement, scale: number) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  const frame = ctx.getImageData(0, 0, out.width, out.height);
  const gray = new Float32Array(out.width * out.height);
  let min = 255;
  let max = 0;
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = 0.299 * frame.data[p] + 0.587 * frame.data[p + 1] + 0.114 * frame.data[p + 2];
    min = Math.min(min, gray[i]);
    max = Math.max(max, gray[i]);
  }
  const span = Math.max(1, max - min);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const value = ((gray[i] - min) / span) * 255;
    frame.data[p] = frame.data[p + 1] = frame.data[p + 2] = value;
  }
  ctx.putImageData(frame, 0, 0);
  return out;
}

export async function prepareCardPhoto(source: string | Blob) {
  const canvas = drawScaled(await loadImage(source), 1800);
  const { box, confidence } = detectCardBounds(grayOf(canvas));
  const used = confidence >= 0.5 ? box : { x0: 0, y0: 0, x1: 1, y1: 1 };
  const cropped = cropTo(canvas, used);
  const inner = detectInnerBorders(grayOf(cropped));
  return {
    cropUri: cropped.toDataURL("image/jpeg", 0.88),
    box: used,
    confidence,
    borders: inner.borders,
    bordersConfidence: inner.confidence,
  };
}

export async function measureBorders(source: string) {
  const canvas = drawScaled(await loadImage(source), 1100);
  return detectInnerBorders(grayOf(canvas));
}

export async function regionCanvases(source: string) {
  const canvas = drawScaled(await loadImage(source), 1400);
  return {
    whole: contrast(canvas, 1),
    top: contrast(slice(canvas, 0, 0, 1, 0.13), 2),
    bottom: contrast(slice(canvas, 0, 0.86, 1, 1), 2.5),
    // collector number is in a bottom corner, copyright runs through the middle
    bottomLeft: contrast(slice(canvas, 0, 0.84, 0.4, 1), 2.5),
    bottomRight: contrast(slice(canvas, 0.6, 0.84, 1, 1), 2.5),
  };
}

export type { Borders };
