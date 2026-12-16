import { detectQuad } from "./detectQuad";

type Job = { id: number; gray: number[]; sat: number[]; w: number; h: number };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Job>) => void) | null;
  postMessage: (data: unknown) => void;
};

scope.onmessage = (event) => {
  const { id, gray, sat, w, h } = event.data;
  const quad = detectQuad(Float32Array.from(gray as unknown as number[]), w, h, Float32Array.from(sat as unknown as number[]));
  scope.postMessage({ id, quad });
};
