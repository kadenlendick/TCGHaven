import { regionCanvases } from "./crop";
import { parseCardNumbers, parseSetTotals, pickNameLine } from "./numbers";
import type { ParsedNumber } from "./types";

export const ocrAvailable = typeof window !== "undefined";

type Worker = {
  setParameters: (params: Record<string, string>) => Promise<void>;
  recognize: (image: HTMLCanvasElement) => Promise<{ data: { text: string } }>;
};

const CDN = {
  script: "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js",
  worker: "https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js",
  core: "https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0",
  lang: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
};

declare global {
  interface Window {
    Tesseract?: {
      createWorker: (
        lang: string,
        oem: number,
        options: { workerPath: string; corePath: string; langPath: string; gzip: boolean },
      ) => Promise<Worker>;
    };
  }
}

let workerPromise: Promise<Worker> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Scanner files failed to load."));
    document.head.appendChild(script);
  });
}

export function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      await loadScript(CDN.script);
      const tesseract = window.Tesseract;
      if (!tesseract) throw new Error("Scanner files failed to load.");
      return tesseract.createWorker("eng", 1, {
        workerPath: CDN.worker,
        corePath: CDN.core,
        langPath: CDN.lang,
        gzip: true,
      });
    })().catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

export function warmUpOcr() {
  getWorker().catch(() => {});
}

export type CardRead = {
  text: string;
  numbers: ParsedNumber[];
  totals: string[];
  nameLine: string;
};

async function readCardNow(uri: string): Promise<CardRead> {
  const worker = await getWorker();
  const regions = await regionCanvases(uri);
  await worker.setParameters({
    tessedit_pageseg_mode: "6",
    tessedit_char_whitelist: "0123456789/",
  });
  const right = (await worker.recognize(regions.bottomRight)).data.text;
  const left = (await worker.recognize(regions.bottomLeft)).data.text;
  let numbers = parseCardNumbers(`${right}\n${left}`);
  let bottom = "";
  if (!numbers.length) {
    bottom = (await worker.recognize(regions.bottom)).data.text;
    numbers = parseCardNumbers(bottom);
  }
  await worker.setParameters({ tessedit_pageseg_mode: "7", tessedit_char_whitelist: "" });
  const top = (await worker.recognize(regions.top)).data.text;
  let whole = "";
  if (!numbers.length) {
    await worker.setParameters({ tessedit_pageseg_mode: "3", tessedit_char_whitelist: "" });
    whole = (await worker.recognize(regions.whole)).data.text;
    numbers = parseCardNumbers(whole);
  }
  const text = [top, right, left, bottom, whole].filter(Boolean).join("\n");
  return { text, numbers, totals: parseSetTotals([right, left, bottom, whole].join("\n")), nameLine: pickNameLine(top || whole) };
}

let chain: Promise<unknown> = Promise.resolve();

export function readCard(uri: string) {
  const run = chain.then(() => readCardNow(uri));
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
