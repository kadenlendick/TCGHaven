import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { CardGrid } from "../../components/CardGrid";
import { Button, Card, CardImage, Field, Header, Row, Screen, T } from "../../components/ui";
import { pickImages } from "../../lib/files";
import { warmUpOcr, readCard } from "../../lib/ocr";
import { savePhoto } from "../../lib/photos";
import { prepareCardPhoto } from "../../lib/crop";
import { addOwned } from "../../lib/storage";
import { getCard, identifyByText } from "../../lib/tcgdex";
import { CARD_RATIO, color, radius, space } from "../../lib/theme";
import { useCardSearch } from "../../lib/useCardSearch";
import type { Candidate } from "../../lib/types";
import { Image } from "expo-image";

const LABELS: Record<string, string> = {
  cropping: "Finding the card…",
  reading: "Reading the name and number…",
  matching: "Looking it up…",
  ready: "",
  nomatch: "Couldn't read this one. Type the name and number.",
  error: "",
  adding: "Adding…",
  added: "Added to your collection",
};

type ScanStatus = "cropping" | "reading" | "matching" | "ready" | "nomatch" | "error" | "adding" | "added";

type ScanItem = {
  id: string;
  status: ScanStatus;
  cropUri?: string;
  read?: string;
  error?: string;
  candidates: Candidate[];
  pick: number;
  photoRef?: string;
  open: boolean;
  file?: File;
};

export default function ScanScreen() {
  const [items, setItems] = useState<ScanItem[]>([]);
  const queue = useRef<{ id: string; file: File }[]>([]);
  const running = useRef(false);

  useEffect(() => {
    warmUpOcr();
  }, []);

  function patch(id: string, next: Partial<ScanItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...next } : item)));
  }

  async function drain() {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const job = queue.current.shift()!;
      try {
        const prepared = await prepareCardPhoto(job.file);
        patch(job.id, { status: "reading", cropUri: prepared.cropUri });
        const photoPromise = savePhoto(prepared.cropUri);
        const read = await readCard(prepared.cropUri);
        patch(job.id, {
          status: "matching",
          read: read.numbers.map((n) => `${n.number}/${n.total}`).join(", ") || read.nameLine,
        });
        let candidates: Candidate[] = [];
        try {
          candidates = await identifyByText(read);
        } catch {
          patch(job.id, {
            status: "error",
            error: "Couldn't reach the card database. Check your connection.",
            photoRef: await photoPromise,
          });
          continue;
        }
        const photoRef = await photoPromise;
        const top = candidates[0];
        const auto = !!top?.confirmed;
        patch(job.id, {
          status: candidates.length ? "ready" : "nomatch",
          candidates,
          pick: auto ? 0 : -1,
          photoRef,
          open: !auto,
        });
      } catch (error) {
        patch(job.id, { status: "error", error: (error as Error)?.message ?? "Something went wrong with that photo." });
      }
    }
    running.current = false;
  }

  async function choose(camera: boolean) {
    const files = await pickImages({ camera, multiple: !camera });
    if (!files.length) return;
    const jobs = files.map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file }));
    setItems((current) => [
      ...jobs.map((job) => ({ id: job.id, status: "cropping" as const, candidates: [], pick: 0, open: false })),
      ...current,
    ]);
    queue.current.push(...jobs);
    drain();
  }

  async function add(item: ScanItem, candidate: Candidate) {
    patch(item.id, { status: "adding" });
    try {
      const card = await getCard(candidate.id);
      if (!card) throw new Error();
      addOwned({
        card,
        printing: card.prices[0]?.key ?? "normal",
        condition: "NM",
        qty: 1,
        cost: 0,
        photoUri: item.photoRef,
      });
      patch(item.id, { status: "added", candidates: [candidate], pick: 0, open: false });
    } catch {
      patch(item.id, { status: "ready", error: "Couldn't add it. Try again." });
    }
  }

  const busy = items.filter((item) => ["cropping", "reading", "matching"].includes(item.status)).length;

  return (
    <Screen>
      <Header
        title="Scan"
        right={
          busy ? (
            <T size="sm" muted>
              {busy} in progress
            </T>
          ) : undefined
        }
      />
      <Card>
        <T muted size="sm">
          Lay the card flat on a dark, plain surface with no glare. Unlimited scans, all done on your phone.
        </T>
        <Button label="Take a photo" icon="camera" onPress={() => choose(true)} />
        <Button label="Choose photos (scan many)" icon="images-outline" variant="secondary" onPress={() => choose(false)} />
      </Card>
      {items.map((item) => (
        <ScanRow
          key={item.id}
          item={item}
          onToggle={() => patch(item.id, { open: !item.open })}
          onPick={(index) => patch(item.id, { pick: index, open: false })}
          onAdd={(candidate) => add(item, candidate)}
          onManual={(candidate) =>
            patch(item.id, {
              candidates: [{ ...candidate, score: 0, confirmed: false, via: "name", totalMatch: false }, ...item.candidates.filter((c) => c.id !== candidate.id)],
              pick: 0,
              status: "ready",
              open: false,
            })
          }
          onRemove={() => setItems((current) => current.filter((row) => row.id !== item.id))}
        />
      ))}
    </Screen>
  );
}

function ScanRow({
  item,
  onToggle,
  onPick,
  onAdd,
  onManual,
  onRemove,
}: {
  item: ScanItem;
  onToggle: () => void;
  onPick: (index: number) => void;
  onAdd: (candidate: Candidate) => void;
  onManual: (candidate: Candidate) => void;
  onRemove: () => void;
}) {
  const working = ["cropping", "reading", "matching", "adding"].includes(item.status);
  const chosen = item.candidates[item.pick];
  const [query, setQuery] = useState("");
  const search = useCardSearch(item.open ? query : "");
  return (
    <Card>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ width: 72, height: 72 * CARD_RATIO, borderRadius: radius.sm, overflow: "hidden", backgroundColor: color.surface2 }}>
          {item.cropUri ? (
            <Image source={{ uri: item.cropUri }} style={{ width: 72, height: 72 * CARD_RATIO }} contentFit="cover" accessibilityLabel="Your photo" />
          ) : null}
        </View>
        <View style={{ flex: 1, gap: space.xxs }}>
          {working ? (
            <Row gap={space.xs}>
              <ActivityIndicator color={color.accent} size="small" />
              <T size="sm" muted>
                {LABELS[item.status]}
              </T>
            </Row>
          ) : null}
          {item.status === "error" && item.error ? (
            <T size="sm" tone="down">
              {item.error}
            </T>
          ) : null}
          {item.status === "nomatch" ? (
            <T size="sm" muted>
              {LABELS.nomatch}
            </T>
          ) : null}
          {item.read && !working ? (
            <T size="xs" muted>
              Read: {item.read}
            </T>
          ) : null}
          {chosen && item.status !== "nomatch" ? (
            <Row gap={space.xs}>
              <CardImage image={chosen.image} width={44} />
              <View style={{ flex: 1 }}>
                <T weight="700" lines={1}>
                  {chosen.name}
                </T>
                <T size="xs" muted lines={1}>
                  {chosen.setName ?? chosen.id.split("-")[0].toUpperCase()} · #{chosen.number}
                </T>
                {item.status === "added" ? (
                  <T size="xs" tone="up">
                    {LABELS.added}
                  </T>
                ) : null}
              </View>
            </Row>
          ) : null}
        </View>
        {!working ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onRemove} hitSlop={8}>
            <T muted>✕</T>
          </Pressable>
        ) : null}
      </Row>
      {chosen && item.status === "ready" ? (
        <Row>
          <Button label="Add" icon="add" style={{ flex: 1 }} onPress={() => onAdd(chosen)} />
          <Button
            label="Details"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.push({ pathname: "/card/[id]", params: { id: chosen.id, photo: item.photoRef ?? "" } })}
          />
        </Row>
      ) : null}
      {item.status === "added" && chosen ? <Button label="View in collection" variant="ghost" onPress={() => router.push("/collection")} /> : null}
      {!working && item.status !== "added" && (item.candidates.length > 1 || item.status === "nomatch" || item.status === "error" || item.status === "ready") ? (
        <Button label={item.open ? "Hide" : chosen ? "Not it? Pick or search" : "Search for it"} variant="ghost" onPress={onToggle} />
      ) : null}
      {item.open ? (
        <View style={{ gap: space.sm }}>
          {(item.candidates.length > 1 || (item.pick < 0 && item.candidates.length > 0)) ? (
            <>
              <T size="sm" muted>
                {item.pick < 0 ? "Possible matches" : "Other close matches"}
              </T>
              <CardGrid cards={item.candidates.filter((_, index) => index !== item.pick)} onPick={(card) => onPick(item.candidates.findIndex((c) => c.id === card.id))} />
            </>
          ) : null}
          <Field value={query} onChangeText={setQuery} placeholder="Name and number, like Pikachu 58" autoCorrect={false} autoCapitalize="none" />
          {search.loading ? <ActivityIndicator color={color.accent} /> : null}
          {search.results.length > 0 ? (
            <CardGrid
              cards={search.results.slice(0, 30)}
              onPick={(card) => onManual({ ...card, score: 0, confirmed: false, via: "name", totalMatch: false })}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}
