import { del, get, set } from "idb-keyval";
import { useEffect, useState } from "react";

const urls = new Map<string, string>();

function dataUrlToBlob(dataUrl: string) {
  const [header, body] = dataUrl.split(",");
  const type = header.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function savePhoto(uri: string) {
  const id = `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    const blob = uri.startsWith("data:") ? dataUrlToBlob(uri) : await (await fetch(uri)).blob();
    await set(id, blob);
    return `idb:${id}`;
  } catch {
    return uri;
  }
}

export async function loadPhoto(uri?: string) {
  if (!uri) return;
  if (!uri.startsWith("idb:")) return uri;
  const id = uri.slice(4);
  const cached = urls.get(id);
  if (cached) return cached;
  try {
    const blob = await get<Blob>(id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    urls.set(id, url);
    return url;
  } catch {
    return;
  }
}

export async function deletePhoto(uri?: string) {
  if (!uri?.startsWith("idb:")) return;
  const id = uri.slice(4);
  const cached = urls.get(id);
  if (cached) URL.revokeObjectURL(cached);
  urls.delete(id);
  await del(id).catch(() => {});
}

export function usePhoto(uri?: string) {
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => {
    let alive = true;
    setUrl(undefined);
    loadPhoto(uri).then((next) => {
      if (alive) setUrl(next);
    });
    return () => {
      alive = false;
    };
  }, [uri]);
  return url;
}
