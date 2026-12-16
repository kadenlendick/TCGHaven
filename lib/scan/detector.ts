import { detectQuad, grayAndSat } from "./detectQuad";
import type { Quad } from "./quad";

export interface CardDetector {
  readonly name: "opencv" | "js";
  detect(image: ImageData): Promise<Quad | null>;
}

const OPENCV_URL = "https://docs.opencv.org/4.10.0/opencv.js";
const BYTE_BUDGET = 1.5 * 1024 * 1024;

class JsDetector implements CardDetector {
  readonly name = "js" as const;
  async detect(image: ImageData) {
    const { gray, sat } = grayAndSat(image.data, image.width, image.height);
    return detectOffThread(gray, image.width, image.height, sat);
  }
}

let worker: Worker | null = null;
let workerBroken = false;
let ticket = 0;

function detectOffThread(gray: Float32Array, w: number, h: number, sat: Float32Array): Promise<Quad | null> {
  if (workerBroken || typeof Worker === "undefined") return Promise.resolve(detectQuad(gray, w, h, sat));
  try {
    if (!worker) worker = new Worker(new URL("./detect.worker.ts", import.meta.url));
  } catch {
    workerBroken = true;
    return Promise.resolve(detectQuad(gray, w, h, sat));
  }
  const id = ++ticket;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      worker?.removeEventListener("message", onMessage);
      workerBroken = true;
      resolve(detectQuad(gray, w, h, sat));
    }, 400);
    function onMessage(event: MessageEvent) {
      if (event.data?.id !== id) return;
      clearTimeout(timer);
      worker?.removeEventListener("message", onMessage);
      resolve(event.data.quad ?? null);
    }
    worker!.addEventListener("message", onMessage);
    worker!.postMessage({ id, gray: Array.from(gray), sat: Array.from(sat), w, h });
  });
}

export async function createDetector(): Promise<CardDetector> {
  try {
    const head = await fetch(OPENCV_URL, { method: "HEAD", signal: AbortSignal.timeout(1200) });
    const bytes = Number(head.headers.get("content-length") || "0");
    if (bytes > 0 && bytes <= BYTE_BUDGET && typeof document !== "undefined") {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = OPENCV_URL;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("opencv"));
        document.head.appendChild(script);
      });
      if ((globalThis as { cv?: unknown }).cv) {
        return {
          name: "opencv",
          async detect(image) {
            const { gray, sat } = grayAndSat(image.data, image.width, image.height);
            return detectQuad(gray, image.width, image.height, sat);
          },
        };
      }
    }
  } catch {
    // full opencv.js is over the phone budget, so the js detector runs instead
  }
  return new JsDetector();
}

export function downscale(image: ImageData, shortSide = 320) {
  const scale = shortSide / Math.min(image.width, image.height);
  if (scale >= 1) return image;
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const src = document.createElement("canvas");
  src.width = image.width;
  src.height = image.height;
  src.getContext("2d")!.putImageData(image, 0, 0);
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}
