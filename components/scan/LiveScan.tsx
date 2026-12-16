import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Polygon } from "react-native-svg";
import { catalogFor } from "../../lib/cards";
import { money } from "../../lib/money";
import { readCard } from "../../lib/ocr";
import { pickImages } from "../../lib/files";
import { savePhoto } from "../../lib/photos";
import { addOwned, getState, removeOwned, updateOwned, toggleWish } from "../../lib/storage";
import { createCardCamera, type CardCamera } from "../../lib/scan/camera";
import { matchLevel } from "../../lib/scan/confidence";
import { createDetector, downscale, type CardDetector } from "../../lib/scan/detector";
import { createTracker, frameFromQuad, judgeFrame, pushFrame, type LiveState, type Tracker } from "../../lib/scan/lock";
import { previewQuadToSource, quadShape, warpToCard, WARP_H, WARP_W, type Quad } from "../../lib/scan/quad";
import { regionStats } from "../../lib/scan/quality";
import { grayAndSat } from "../../lib/scan/detectQuad";
import { camera } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";
import type { Candidate, Card } from "../../lib/types";
import { Button, CardImage, Field, Row, Segmented, Stepper, T } from "../ui";

type Mode = "single" | "batch";
type Gate = "ask" | "live" | "denied" | "missing";
type BatchItem = {
  id: string;
  photo: string;
  level: ReturnType<typeof matchLevel>;
  candidates: Candidate[];
  pick: number;
  printing: string;
  condition: string;
  qty: number;
  paid: string;
  read: string;
  note?: string;
};

const PREVIEW_QUAD: Quad = [
  { x: 0.18, y: 0.2 },
  { x: 0.82, y: 0.22 },
  { x: 0.8, y: 0.74 },
  { x: 0.16, y: 0.72 },
];

const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG"].map((value) => ({ value, label: value }));

function strokeFor(state: LiveState) {
  if (state === "locked") return camera.locked;
  if (state === "locking") return camera.locking;
  if (state === "glare") return "#FFFFFF";
  return "#FFFFFF";
}

export default function LiveScan() {
  const params = useLocalSearchParams<{ preview?: string }>();
  const preview = typeof params.preview === "string" ? params.preview : "";
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  const host = useRef<any>(null);
  const cameraRef = useRef<CardCamera | null>(null);
  const detectorRef = useRef<CardDetector | null>(null);
  const trackerRef = useRef(createTracker());
  const busy = useRef(false);
  const focused = useRef(true);
  const paused = useRef(false);
  const starting = useRef(false);
  const committing = useRef(false);
  const [gate, setGate] = useState<Gate>(preview ? "live" : "ask");
  const [mode, setMode] = useState<Mode>("single");
  const [tracker, setTracker] = useState<Tracker>(createTracker());
  const [torch, setTorch] = useState(false);
  const [torchOk, setTorchOk] = useState(false);
  const [hint, setHint] = useState(preview ? previewHint(preview) : "Starting camera…");
  const [outline, setOutline] = useState<Quad | null>(preview && preview !== "searching" && preview !== "ask" ? PREVIEW_QUAD : null);
  const [phase, setPhase] = useState<LiveState>((preview as LiveState) || "searching");
  const [sheet, setSheet] = useState<BatchItem | null>(null);
  const [batch, setBatch] = useState<BatchItem[]>([]);
  const [review, setReview] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  const [typed, setTyped] = useState(false);
  const [tips, setTips] = useState(false);
  const [condition, setCondition] = useState("NM");
  const [qty, setQty] = useState(1);
  const [paid, setPaid] = useState("");
  const [lastPrinting, setLastPrinting] = useState<string>();
  const [working, setWorking] = useState("");
  const [fallbackNote, setFallbackNote] = useState("");

  useEffect(() => {
    if (preview) return;
    const cam = createCardCamera();
    cameraRef.current = cam;
    const node = host.current as unknown as HTMLElement | null;
    if (node && cam instanceof Object && "attach" in cam) (cam as { attach: (el: HTMLElement) => void }).attach(node);
    createDetector().then((detector) => {
      detectorRef.current = detector;
    });
    return () => cam.stop();
  }, [preview]);

  useEffect(() => {
    paused.current = review;
  }, [review]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (gate === "live") void cameraRef.current?.start();
      return () => {
        focused.current = false;
        cameraRef.current?.stop();
      };
    }, [gate]),
  );

  useEffect(() => {
    if (preview || gate !== "live") return;
    let stop = false;
    let timer = 0;
    const tick = async () => {
      if (stop || !focused.current) return;
      if (busy.current || paused.current) {
        timer = window.setTimeout(tick, 90);
        return;
      }
      const cam = cameraRef.current;
      const frame = await cam?.grabFrame(480);
      if (stop || !focused.current) return;
      if (!frame) {
        timer = window.setTimeout(tick, 90);
        return;
      }
      const small = downscale(frame, 320);
      const detector = detectorRef.current;
      const quad = detector ? await detector.detect(small) : null;
      const gray = grayAndSat(small.data, small.width, small.height).gray;
      const stats = quad ? regionStats(gray, small.width, small.height, quad) : null;
      const info = frameFromQuad(quad, {
        sharpness: stats?.sharpness,
        luma: stats?.luma,
        glare: stats?.glare,
        frameW: small.width,
        frameH: small.height,
      });
      if (quad) {
        const judged = judgeFrame(info);
        info.area = quadShape(quad).area;
        if (!judged.good) info.sharpness = judged.state === "adjust" ? info.sharpness : info.sharpness;
      }
      const next = pushFrame(trackerRef.current, quad ? info : null, Date.now());
      trackerRef.current = next;
      setTracker(next);
      setPhase(next.state);
      setHint(next.hint);
      setOutline(next.display);
      if (next.state === "locked" && next.lastGood && !trackerRef.current.held) {
        trackerRef.current = { ...next, held: true, goodRun: 0, hint: mode === "batch" ? "Swap in the next card" : "Reading the card…" };
        void capture(next.lastGood);
      }
      timer = window.setTimeout(tick, 80);
    };
    timer = window.setTimeout(tick, 200);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [gate, preview, mode]);

  async function allow() {
    if (starting.current) return;
    starting.current = true;
    setHint("Starting camera…");
    const cam = cameraRef.current;
    const result = (await cam?.start()) ?? "missing";
    starting.current = false;
    if (!focused.current) {
      cam?.stop();
      return;
    }
    setGate(result === "live" ? "live" : result);
    setTorchOk(!!cam?.torchSupported());
    if (result === "live") setHint("Fit the whole card in the frame");
  }

  async function capture(quad: Quad | null) {
    if (busy.current) return;
    busy.current = true;
    try {
      setWorking(mode === "single" ? "Reading the card…" : "");
      const cam = cameraRef.current;
      const full = await cam?.grabFrame(8192);
      let photo = "";
      let note = "";
      if (full && quad) {
        const node = host.current as unknown as HTMLElement | null;
        const rect = node?.getBoundingClientRect?.();
        const video = cam?.element();
        const sourceQuad =
          video && rect ? previewQuadToSource(quad, video.videoWidth, video.videoHeight, rect.width, rect.height) : scaleQuad(quad, full.width, full.height);
        const warped = warpToCard(full, sourceQuad);
        photo = imageDataUrl(warped);
      } else if (full) {
        photo = imageDataUrl(full);
        note = "No edges found. Cropped to the frame.";
      }
      if (!photo) return;
      setFallbackNote(note);
      const read = await readCard(photo);
      const candidates = await catalogFor("pokemon").identify(read);
      const level = matchLevel(candidates, read.numbers.length > 0);
      const top = candidates[0];
      const card = top ? await catalogFor(top.game).getCard(top.id) : null;
      const printing = pickPrinting(card, lastPrinting);
      const item: BatchItem = {
        id: `${Date.now()}`,
        photo,
        level,
        candidates,
        pick: level === "unsure" || level === "none" ? -1 : 0,
        printing,
        condition,
        qty,
        paid,
        read: read.numbers.map((n) => `${n.number}/${n.total}`).join(", ") || read.nameLine,
        note,
      };
      item.pick = level === "sure" ? 0 : -1;
      if (mode === "batch") {
        setBatch((rows) => [item, ...rows]);
        setHint("Swap in the next card");
      } else if (level === "sure" && card) {
        commitAdd(card, item);
      } else {
        setSheet(item);
      }
    } catch (error) {
      setHint((error as Error)?.message || "Scanner files failed to load. Check your connection and try again.");
    } finally {
      busy.current = false;
      setWorking("");
    }
  }

  async function commitAdd(card: Card, item: BatchItem) {
    const photoUri = item.photo.startsWith("data:") ? await savePhoto(item.photo) : item.photo;
    const previous = getState().owned.find(
      (row) => row.card.id === card.id && row.printing === (item.printing || "normal") && row.condition === item.condition && !row.custom,
    );
    const label = card.prices.find((price) => price.key === item.printing)?.label ?? item.printing;
    const result = addOwned({
      game: card.game,
      card,
      printing: item.printing || card.prices[0]?.key || "normal",
      condition: item.condition,
      qty: item.qty,
      cost: parseFloat(item.paid) || 0,
      photoUri,
    });
    setLastPrinting(item.printing);
    const text = result.merged
      ? `Added. You now have ${result.qty}.`
      : `Added ${card.name} · ${card.setName} #${card.number} · ${label} · ${item.condition} ×${item.qty}`;
    setToast({
      text,
      undo: () => {
        if (result.merged && previous) updateOwned(result.id, { qty: previous.qty, cost: previous.cost });
        else removeOwned(result.id);
        setToast(null);
      },
    });
    setTimeout(() => setToast((current) => (current?.text === text ? null : current)), 5000);
    setSheet(null);
    setHint("Fit the whole card in the frame");
  }

  async function onUpload() {
    if (busy.current) return;
    const [file] = await pickImages({ multiple: false });
    if (!file) return;
    busy.current = true;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      const image = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      const small = downscale(image, 320);
      const quad = detectorRef.current ? await detectorRef.current.detect(small) : null;
      const photo = quad ? imageDataUrl(warpToCard(image, scaleQuad(quad, image.width, image.height))) : imageDataUrl(image);
      const note = quad ? "" : "No edges found. Cropped to the frame.";
      const read = await readCard(photo);
      const candidates = await catalogFor("pokemon").identify(read);
      const level = matchLevel(candidates, read.numbers.length > 0);
      const top = candidates[0];
      const card = top ? await catalogFor(top.game).getCard(top.id) : null;
      const item: BatchItem = {
        id: `${Date.now()}`,
        photo,
        level,
        candidates,
        pick: level === "sure" ? 0 : -1,
        printing: pickPrinting(card, lastPrinting),
        condition,
        qty,
        paid,
        read: read.numbers.map((n) => `${n.number}/${n.total}`).join(", ") || read.nameLine,
        note,
      };
      if (level === "sure" && card && mode === "single") await commitAdd(card, item);
      else if (mode === "batch") setBatch((rows) => [item, ...rows]);
      else setSheet(item);
    } catch (error) {
      setHint((error as Error)?.message || "Couldn't read that photo.");
    } finally {
      busy.current = false;
    }
  }

  const guideW = Math.min(width * 0.66, 258);
  const guideH = guideW * (88 / 63);

  return (
    <View style={{ flex: 1, backgroundColor: camera.bg }}>
      <View ref={host} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
      {phase !== "searching" && outline ? <Outline quad={outline} state={phase} width={width} height={height} /> : null}
      {phase === "searching" || phase === "lowlight" ? <Guide width={guideW} height={guideH} gold={phase === "lowlight"} /> : null}
      <View style={{ paddingTop: 12, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Round label="Close" onPress={() => (batch.length ? setReview(true) : router.navigate("/"))}>
          ✕
        </Round>
        <View style={{ flexDirection: "row", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 18, padding: 3 }}>
          {(["single", "batch"] as Mode[]).map((value) => (
            <Pressable key={value} onPress={() => setMode(value)} style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 14, backgroundColor: mode === value ? "#fff" : "transparent" }}>
              <T size="sm" weight="600" style={{ color: mode === value ? "#0A0B0E" : "#fff" }}>
                {value === "single" ? "Single" : "Batch"}
              </T>
            </Pressable>
          ))}
        </View>
        {torchOk ? (
          <Round label="Torch" onPress={() => cameraRef.current?.setTorch(!torch).then((ok) => ok && setTorch((v) => !v))}>
            {torch ? "☀" : "☼"}
          </Round>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>
      <T size="micro" align="center" style={{ color: "rgba(255,255,255,0.7)", marginTop: 6 }}>
        Free · unlimited scans
      </T>
      <View style={{ position: "absolute", top: height * 0.5 + guideH / 2 + 16, left: 24, right: 24, alignItems: "center" }}>
        <View style={{ backgroundColor: "rgba(10,11,14,0.72)", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <T size="sm" style={{ color: "#fff" }}>
            {working || hint}
          </T>
        </View>
      </View>
      {gate !== "live" ? (
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: camera.bg, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <T size="xl" align="center" style={{ color: "#fff" }}>
            {gate === "denied" ? "Camera is off for Pullbook" : gate === "missing" ? "Live camera isn't available here" : "Scan cards with your camera"}
          </T>
          <T align="center" style={{ color: "rgba(255,255,255,0.75)" }}>
            {gate === "denied"
              ? "Allow camera access in your browser's site settings, or upload a photo instead."
              : gate === "missing"
                ? "Upload a photo of your card instead."
                : "Pullbook uses the camera to find and read your cards. Photos stay on your phone."}
          </T>
          {gate === "ask" ? <Button label="Allow camera" onPress={allow} /> : null}
          <Button label={gate === "missing" ? "Upload a photo" : "Upload a photo instead"} variant="secondary" onPress={onUpload} />
          {gate === "missing" ? <Button label="Search for a card" variant="ghost" onPress={() => router.navigate("/search")} /> : null}
        </View>
      ) : null}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 18, alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => setTips(true)}>
          <T size="sm" style={{ color: "rgba(255,255,255,0.8)" }}>
            Tips
          </T>
        </Pressable>
        {mode === "batch" ? (
          <T size="sm" style={{ color: "#fff" }}>
            Adding as {condition} · ×{qty}
          </T>
        ) : null}
        <Row style={{ width: "100%", paddingHorizontal: 28, justifyContent: "space-between" }}>
          <Round label="Upload" onPress={onUpload}>
            ⬆
          </Round>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Shutter"
            onPress={() => capture(tracker.lastGood)}
            style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}
          >
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: palette.accent }} />
          </Pressable>
          {mode === "batch" ? (
            <Round label={`${batch.length} cards in this batch`} onPress={() => setReview(true)}>
              {String(batch.length)}
            </Round>
          ) : (
            <Round label="Type number" onPress={() => setTyped(true)}>
              ⌨
            </Round>
          )}
        </Row>
      </View>
      {sheet ? (
        <ResultSheet
          item={sheet}
          note={fallbackNote}
          onClose={() => setSheet(null)}
          onChange={(next) => setSheet(next)}
          onAdd={async () => {
            const chosen = sheet.candidates[sheet.pick];
            if (!chosen) return;
            const card = await catalogFor(chosen.game).getCard(chosen.id);
            if (card) commitAdd(card, sheet);
          }}
        />
      ) : null}
      {typed ? <TypedSheet onClose={() => setTyped(false)} onFound={(item) => { setTyped(false); setSheet(item); }} /> : null}
      {tips ? <Tips onClose={() => setTips(false)} /> : null}
      {review ? (
        <Review
          items={batch}
          onClose={() => setReview(false)}
          onChange={setBatch}
          onCommit={async () => {
            if (committing.current) return;
            committing.current = true;
            paused.current = true;
            try {
              const snapshot = batch.filter((item) => item.pick >= 0 && item.candidates[item.pick]);
              const looked: { item: BatchItem; card: Card | null }[] = [];
              for (const item of snapshot) {
                const chosen = item.candidates[item.pick];
                try {
                  looked.push({ item, card: await catalogFor(chosen.game).getCard(chosen.id) });
                } catch {
                  looked.push({ item, card: null });
                }
              }
              const added: { id: string; merged: boolean; qty: number; cost: number }[] = [];
              const done = new Set<string>();
              for (const row of looked) {
                if (!row.card) continue;
                const photoUri = row.item.photo.startsWith("data:") ? await savePhoto(row.item.photo) : row.item.photo;
                const printing = row.item.printing || "normal";
                const previous = getState().owned.find(
                  (owned) => owned.card.id === row.card!.id && owned.printing === printing && owned.condition === row.item.condition && !owned.custom,
                );
                const result = addOwned({
                  game: row.card.game,
                  card: row.card,
                  printing,
                  condition: row.item.condition,
                  qty: row.item.qty,
                  cost: parseFloat(row.item.paid) || 0,
                  photoUri,
                });
                added.push({ id: result.id, merged: result.merged, qty: previous?.qty ?? 0, cost: previous?.cost ?? 0 });
                done.add(row.item.id);
              }
              setBatch((rows) => rows.filter((item) => !done.has(item.id)));
              setReview(false);
              const text = `Added ${added.length} cards to your collection`;
              setToast({
                text,
                undo: () => {
                  for (const row of added) {
                    if (row.merged) updateOwned(row.id, { qty: row.qty, cost: row.cost });
                    else removeOwned(row.id);
                  }
                  setToast(null);
                },
              });
              setTimeout(() => setToast(null), 5000);
            } finally {
              committing.current = false;
              paused.current = false;
            }
          }}
        />
      ) : null}
      {toast ? (
        <View style={{ position: "absolute", left: 16, right: 16, bottom: 120, backgroundColor: "#0F1115", borderRadius: 999, padding: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T size="sm" style={{ color: "#fff", flex: 1 }}>
            {toast.text}
          </T>
          <Pressable onPress={toast.undo}>
            <T weight="700" style={{ color: "#8FB0FF" }}>
              Undo
            </T>
          </Pressable>
        </View>
      ) : null}
      {working ? <ActivityIndicator color="#fff" style={{ position: "absolute", top: 80, alignSelf: "center" }} /> : null}
    </View>
  );
}

function previewHint(preview: string) {
  if (preview === "found") return "Card found. Hold steady";
  if (preview === "locking") return "Hold steady";
  if (preview === "locked") return "Got it";
  if (preview === "glare") return "Glare on the card. Tilt the phone slightly";
  if (preview === "lowlight") return "Too dark. Turn on the light";
  if (preview === "adjust") return "Move closer";
  return "Fit the whole card in the frame";
}

function scaleQuad(quad: Quad, w: number, h: number): Quad {
  return quad.map((p) => ({ x: p.x * w, y: p.y * h })) as Quad;
}

function imageDataUrl(data: ImageData) {
  const canvas = document.createElement("canvas");
  canvas.width = data.width || WARP_W;
  canvas.height = data.height || WARP_H;
  canvas.getContext("2d")!.putImageData(data, 0, 0);
  return canvas.toDataURL("image/jpeg", 0.9);
}

function pickPrinting(card: Card | null, last?: string) {
  if (!card?.prices.length) return "normal";
  if (last && card.prices.some((price) => price.key === last)) return last;
  if (card.prices.length === 1) return card.prices[0].key;
  return card.prices.find((price) => price.key === "normal")?.key ?? card.prices.find((price) => price.market > 0)?.key ?? card.prices[0].key;
}

function Round({ children, onPress, label }: { children: string; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(10,11,14,0.55)", alignItems: "center", justifyContent: "center" }}>
      <T style={{ color: "#fff" }}>{children}</T>
    </Pressable>
  );
}

function Guide({ width, height, gold }: { width: number; height: number; gold?: boolean }) {
  const color = gold ? camera.locking : "rgba(255,255,255,0.7)";
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: "22%", alignSelf: "center", width, height }}>
      {["tl", "tr", "bl", "br"].map((corner) => (
        <View
          key={corner}
          style={{
            position: "absolute",
            width: 28,
            height: 28,
            borderColor: color,
            ...(corner.includes("t") ? { top: 0, borderTopWidth: 2.5 } : { bottom: 0, borderBottomWidth: 2.5 }),
            ...(corner.includes("l") ? { left: 0, borderLeftWidth: 2.5 } : { right: 0, borderRightWidth: 2.5 }),
          }}
        />
      ))}
    </View>
  );
}

function Outline({ quad, state, width, height }: { quad: Quad; state: LiveState; width: number; height: number }) {
  const points = quad.map((p) => `${p.x * width},${p.y * height}`).join(" ");
  const stroke = strokeFor(state);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, width, height }}>
      <Svg width={width} height={height}>
        <Polygon points={points} fill={state === "locked" ? "rgba(43,214,139,0.14)" : "transparent"} stroke={stroke} strokeWidth={state === "locked" ? 4 : 3} strokeDasharray={state === "glare" ? "8 6" : undefined} />
        {quad.map((p, i) => (
          <Circle key={i} cx={p.x * width} cy={p.y * height} r={state === "locking" || state === "locked" ? 6 : 4} fill={stroke} />
        ))}
      </Svg>
    </View>
  );
}

function ResultSheet({ item, note, onClose, onChange, onAdd }: { item: BatchItem; note?: string; onClose: () => void; onChange: (item: BatchItem) => void; onAdd: () => void }) {
  const chosen = item.candidates[item.pick];
  const [card, setCard] = useState<Card | null>(null);
  useEffect(() => {
    if (!chosen) return;
    let alive = true;
    catalogFor(chosen.game).getCard(chosen.id).then((next) => {
      if (!alive || !next) return;
      setCard(next);
      if (!next.prices.some((price) => price.key === item.printing)) {
        onChange({ ...item, printing: next.prices[0]?.key ?? "normal" });
      }
    });
    return () => {
      alive = false;
    };
  }, [chosen?.id]);
  const title = item.level === "likely" ? "Check this match" : item.level === "unsure" ? "Which card is it?" : item.level === "none" ? "Couldn't find this card" : "Match found";
  const alts = item.candidates.filter((_, index) => index !== item.pick).slice(0, 4);
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "86%", backgroundColor: "#14161C", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Pressable onPress={onClose}><T style={{ color: "#fff" }}>←</T></Pressable>
        <T size="lg" style={{ color: "#fff" }}>{title}</T>
        <View style={{ width: 24 }} />
      </Row>
      {chosen ? (
        <Row>
          <T size="xs" style={{ color: "rgba(255,255,255,0.7)" }}>Your photo</T>
          <T style={{ color: "#fff" }}>vs</T>
          <CardImage image={chosen.image} width={72} />
        </Row>
      ) : null}
      {chosen ? (
        <>
          <T size="lg" style={{ color: "#fff" }}>{chosen.name}</T>
          <T size="sm" style={{ color: "rgba(255,255,255,0.7)" }}>{chosen.setName} · #{chosen.number}</T>
          <T size="xs" style={{ color: item.level === "likely" ? "#FFCB45" : "#2BD68B" }}>{item.level === "likely" ? "Check this match" : "Not sure. Pick the right card"}</T>
        </>
      ) : (
        <T style={{ color: "rgba(255,255,255,0.75)" }}>Try a flatter, brighter photo, type the set and number, or search for it.</T>
      )}
      <T size="xs" style={{ color: "rgba(255,255,255,0.6)" }}>Read: {item.read || "—"}</T>
      {note ? <T size="xs" style={{ color: "rgba(255,255,255,0.6)" }}>{note}</T> : null}
      {card && card.prices.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Row>
            {card.prices.map((price) => (
              <Pressable key={price.key} onPress={() => onChange({ ...item, printing: price.key })} style={{ minWidth: 88, minHeight: 56, padding: 8, borderRadius: 12, borderWidth: 2, borderColor: item.printing === price.key ? "#2457FF" : "#2A2E38", backgroundColor: item.printing === price.key ? "#1A2748" : "#1C1F27" }}>
                <T size="sm" weight="700" style={{ color: "#fff" }}>{price.label}</T>
                <T size="xs" style={{ color: "rgba(255,255,255,0.7)" }}>{price.market ? money(price.market, price.currency) : "—"}</T>
              </Pressable>
            ))}
          </Row>
        </ScrollView>
      ) : null}
      {alts.length ? (
        <>
          <T size="sm" style={{ color: "rgba(255,255,255,0.75)" }}>Not this one? Pick another</T>
          <ScrollView horizontal>
            <Row>
              {alts.map((alt) => (
                <Pressable key={alt.id} onPress={() => onChange({ ...item, pick: item.candidates.findIndex((c) => c.id === alt.id) })}>
                  <CardImage image={alt.image} width={84} />
                  <T size="xs" style={{ color: "#fff", width: 84 }} lines={1}>{alt.name}</T>
                </Pressable>
              ))}
            </Row>
          </ScrollView>
        </>
      ) : null}
      <Segmented options={CONDITIONS} value={item.condition} onChange={(value) => onChange({ ...item, condition: value })} />
      <Row>
        <Stepper value={item.qty} onChange={(qty) => onChange({ ...item, qty })} />
        <View style={{ flex: 1 }}>
          <Field label="Paid each (optional)" value={item.paid} onChangeText={(paid) => onChange({ ...item, paid })} keyboardType="decimal-pad" placeholder="0.00" />
        </View>
      </Row>
      <Button label={`Add ${card?.prices.find((p) => p.key === item.printing)?.label ?? "card"} to collection`} disabled={item.pick < 0} onPress={onAdd} />
      {chosen ? <Button label="Wishlist" variant="ghost" onPress={() => card && toggleWish(card)} /> : null}
    </View>
  );
}

function TypedSheet({ onClose, onFound }: { onClose: () => void; onFound: (item: BatchItem) => void }) {
  const [code, setCode] = useState("");
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  async function find() {
    const result = await catalogFor("pokemon").lookupPrinted({ setCode: code, number, name });
    if (result.unknownSet) setError(`We don't know the set code "${code.toUpperCase()}". Showing all cards numbered ${number}.`);
    if (!result.cards.length) {
      setError("No card with that number. Check the number, or search by name.");
      return;
    }
    onFound({
      id: `${Date.now()}`,
      photo: "",
      level: "likely",
      candidates: result.cards.map((card) => ({ ...card, confirmed: false })),
      pick: result.cards.length === 1 ? 0 : -1,
      printing: "normal",
      condition: "NM",
      qty: 1,
      paid: "",
      read: number,
    });
  }
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#14161C", borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, gap: 10 }}>
      <T size="lg" style={{ color: "#fff" }}>Type the set and number</T>
      <T size="sm" style={{ color: "rgba(255,255,255,0.72)" }}>They're printed in the bottom corner, like 4/102 or 025/165. Newer cards also show a set code, like OBF.</T>
      <Row>
        <View style={{ flex: 1 }}><Field label="Set code" value={code} onChangeText={setCode} placeholder="OBF" autoCapitalize="characters" /></View>
        <View style={{ flex: 1 }}><Field label="Card number" value={number} onChangeText={setNumber} placeholder="4/102" /></View>
      </Row>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Charizard" />
      {error ? <T size="sm" style={{ color: "#FFCB45" }}>{error}</T> : null}
      <Button label="Find card" disabled={!/\d/.test(number)} onPress={find} />
      <Button label="Close" variant="ghost" onPress={onClose} />
    </View>
  );
}

function Tips({ onClose }: { onClose: () => void }) {
  const lines = [
    "Lay the card flat and fit all four edges in view.",
    "A plain surface that contrasts with the card border works best.",
    "Avoid glare: tilt the phone slightly or move away from direct light.",
    "Take off toploaders. Sleeves are OK if the card is centered.",
  ];
  return (
    <View style={{ position: "absolute", left: 16, right: 16, bottom: 140, backgroundColor: "#14161C", borderRadius: 16, padding: 16, gap: 8 }}>
      {lines.map((line) => (
        <T key={line} size="sm" style={{ color: "#fff" }}>{line}</T>
      ))}
      <Button label="Close" variant="secondary" onPress={onClose} />
    </View>
  );
}

function Review({ items, onClose, onChange, onCommit }: { items: BatchItem[]; onClose: () => void; onChange: (items: BatchItem[]) => void; onCommit: () => void }) {
  const ink = { color: "#0F1115" };
  const ready = items.filter((item) => item.pick >= 0).length;
  const needs = items.length - ready;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#F6F7F9" }}>
      <Row style={{ padding: 16, justifyContent: "space-between" }}>
        <Pressable onPress={onClose}><T style={ink}>←</T></Pressable>
        <T size="lg" style={ink}>Review scans</T>
        <T size="sm" style={ink}>{items.length}</T>
      </Row>
      <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 16 }}>
        {items.map((item) => {
          const card = item.candidates[item.pick];
          return (
            <View key={item.id} style={{ width: "47%", backgroundColor: "#fff", borderRadius: 12, padding: 8, borderWidth: item.pick < 0 ? 2 : 0, borderColor: "#B7791F", gap: 4 }}>
              {card ? <CardImage image={card.image} width={140} /> : <T style={ink}>Not found</T>}
              <T size="sm" weight="700" lines={1} style={ink}>{card?.name ?? "Need a pick"}</T>
              <T size="xs" style={ink}>{item.level === "none" ? "Not found" : item.level === "unsure" ? "Pick" : item.level === "likely" ? "Check" : "Sure"}</T>
              {item.candidates.slice(0, 4).map((cand, index) => (
                <Pressable key={cand.id} onPress={() => onChange(items.map((row) => (row.id === item.id ? { ...row, pick: index } : row)))}>
                  <T size="xs" style={{ color: item.pick === index ? "#2457FF" : "#0F1115" }}>{cand.name}</T>
                </Pressable>
              ))}
              <Pressable onPress={() => onChange(items.map((row) => (row.id === item.id ? { ...row, condition: CONDITIONS[(CONDITIONS.findIndex((c) => c.value === row.condition) + 1) % CONDITIONS.length].value } : row)))}>
                <T size="xs" style={ink}>{item.condition}</T>
              </Pressable>
              <Pressable onPress={() => onChange(items.filter((row) => row.id !== item.id))}><T size="xs" style={{ color: "#D6334C" }}>Remove</T></Pressable>
            </View>
          );
        })}
      </ScrollView>
      <View style={{ padding: 16 }}>
        <Button label={needs ? `Add ${ready} to collection · ${needs} need a pick` : `Add ${ready} to collection`} onPress={onCommit} />
      </View>
    </View>
  );
}
