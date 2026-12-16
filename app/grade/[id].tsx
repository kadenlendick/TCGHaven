import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, PanResponder, useWindowDimensions, View } from "react-native";
import { Button, Card, Field, Row, Screen, Segmented, T } from "../../components/ui";
import { pickImages } from "../../lib/files";
import { centeringRatio, estimateGrade, gradeWords, sideShare, WEAR_LABELS, worthGrading } from "../../lib/grading";
import { openEbaySold } from "../../lib/links";
import { money, priceFor, toUsd } from "../../lib/money";
import { imageToolsAvailable, measureBorders, prepareCardPhoto } from "../../lib/crop";
import { savePhoto, usePhoto } from "../../lib/photos";
import { updateOwned, useStore } from "../../lib/storage";
import { CARD_RATIO, radius, space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";
import type { Borders } from "../../lib/edges";

const FALLBACK: Borders = { l: 0.06, r: 0.06, t: 0.045, b: 0.045 };
const WEAR = WEAR_LABELS.map((label, value) => ({ value, label }));

function Guide({
  axis,
  pos,
  size,
  label,
  onMove,
}: {
  axis: "x" | "y";
  pos: number;
  size: number;
  label: string;
  onMove: (value: number) => void;
}) {
  const color = usePalette();
  const posRef = useRef(pos);
  const moveRef = useRef(onMove);
  posRef.current = pos;
  moveRef.current = onMove;
  const start = useRef(pos);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start.current = posRef.current;
      },
      onPanResponderMove: (_event, gesture) => {
        const delta = axis === "x" ? gesture.dx : gesture.dy;
        moveRef.current(Math.min(1, Math.max(0, start.current + delta / size)));
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;
  const place = axis === "x" ? { left: pos * size - 16, top: 0, bottom: 0, width: 32 } : { top: pos * size - 16, left: 0, right: 0, height: 32 };
  return (
    <View
      {...pan.panHandlers}
      accessibilityLabel={label}
      style={[{ position: "absolute", alignItems: "center", justifyContent: "center" }, place]}
    >
      <View
        style={
          axis === "x"
            ? { width: 4, height: "100%", backgroundColor: color.accent, borderLeftWidth: 1, borderRightWidth: 1, borderColor: color.bg }
            : { height: 4, width: "100%", backgroundColor: color.accent, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.bg }
        }
      />
    </View>
  );
}

export default function GradeScreen() {
  const color = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const owned = useStore((s) => s.owned.find((item) => item.id === id));
  const settings = useStore((s) => s.settings);
  const { width } = useWindowDimensions();
  const frame = Math.min(width - 2 * space.md, 340);
  const frameHeight = frame * CARD_RATIO;
  const photo = usePhoto(owned?.photoUri);
  const surface = usePhoto(owned?.surfacePhotoUri);
  const [broken, setBroken] = useState(false);
  const [finding, setFinding] = useState(false);
  const [auto, setAuto] = useState(false);
  const [borders, setBorders] = useState<Borders>(FALLBACK);
  const [corners, setCorners] = useState(owned?.estimate?.corners ?? 0);
  const [edges, setEdges] = useState(owned?.estimate?.edges ?? 0);
  const [surfaceWear, setSurfaceWear] = useState(owned?.estimate?.surface ?? 0);
  const [psa9, setPsa9] = useState(owned?.slabValues?.psa9 ? String(owned.slabValues.psa9) : "");
  const [psa10, setPsa10] = useState(owned?.slabValues?.psa10 ? String(owned.slabValues.psa10) : "");
  const measured = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!photo || !imageToolsAvailable || measured.current === photo) return;
    measured.current = photo;
    measureBorders(photo)
      .then((result) => {
        if (result && result.confidence >= 0.5) {
          setBorders(result.borders);
          setAuto(true);
        }
      })
      .catch(() => {});
  }, [photo]);

  if (!owned) {
    return (
      <Screen edges={[]}>
        <T muted>Card not found.</T>
      </Screen>
    );
  }

  const lr = centeringRatio(borders.l, borders.r);
  const tb = centeringRatio(borders.t, borders.b);
  const estimate = estimateGrade(lr, tb, corners, edges, surfaceWear);
  const showPhoto = !!photo && !broken;
  const quote = priceFor(owned);
  const raw = quote ? toUsd(quote.market, quote.currency) : 0;
  const worth = worthGrading({
    raw,
    psa9: parseFloat(psa9) || 0,
    psa10: parseFloat(psa10) || 0,
    fee: settings.gradingFee + settings.shippingPerCard,
    low: estimate.low,
    high: estimate.high,
  });

  async function takeFront() {
    const [file] = await pickImages({ camera: true });
    if (!file) return;
    setFinding(true);
    try {
      const prepared = await prepareCardPhoto(file);
      const uri = await savePhoto(prepared.cropUri);
      measured.current = undefined;
      updateOwned(owned!.id, { photoUri: uri });
      setBroken(false);
    } finally {
      setFinding(false);
    }
  }

  function saveSlabs() {
    updateOwned(owned!.id, {
      slabValues: { psa9: parseFloat(psa9) || undefined, psa10: parseFloat(psa10) || undefined },
    });
  }

  return (
    <Screen edges={[]}>
      <T size="sm" muted>
        Use a straight-on photo of the front, edge to edge. The purple lines mark the inside edge of each border.
        {auto ? " They were placed automatically. Drag any that are off." : " Drag each one onto the inside edge of the border."}
      </T>
      <View
        style={{
          alignSelf: "center",
          width: frame,
          height: frameHeight,
          borderRadius: radius.md,
          overflow: "hidden",
          backgroundColor: color.surface2,
        }}
      >
        {finding ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm }}>
            <ActivityIndicator color={color.accent} />
            <T muted>Finding the card…</T>
          </View>
        ) : showPhoto ? (
          <>
            <Image source={{ uri: photo }} style={{ width: frame, height: frameHeight }} contentFit="fill" onError={() => setBroken(true)} accessibilityLabel="Card photo" />
            <Guide axis="x" pos={borders.l} size={frame} label="Left border guide" onMove={(value) => setBorders((b) => ({ ...b, l: Math.min(0.45, value) }))} />
            <Guide
              axis="x"
              pos={1 - borders.r}
              size={frame}
              label="Right border guide"
              onMove={(value) => setBorders((b) => ({ ...b, r: Math.min(0.45, Math.max(0, 1 - value)) }))}
            />
            <Guide axis="y" pos={borders.t} size={frameHeight} label="Top border guide" onMove={(value) => setBorders((b) => ({ ...b, t: Math.min(0.45, value) }))} />
            <Guide
              axis="y"
              pos={1 - borders.b}
              size={frameHeight}
              label="Bottom border guide"
              onMove={(value) => setBorders((b) => ({ ...b, b: Math.min(0.45, Math.max(0, 1 - value)) }))}
            />
          </>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.md, gap: space.sm }}>
            <T align="center" muted>
              No photo of this card yet.
            </T>
            <Button label="Take photo" icon="camera" onPress={takeFront} />
          </View>
        )}
      </View>
      {showPhoto && !finding ? <Button label="Retake photo" variant="ghost" icon="camera-reverse-outline" onPress={takeFront} /> : null}
      <Row>
        <Card style={{ flex: 1, alignItems: "center", gap: 2 }}>
          <T size="xs" muted>
            Left / Right
          </T>
          <T size="lg">
            {sideShare(borders.l, borders.r)}/{100 - sideShare(borders.l, borders.r)}
          </T>
        </Card>
        <Card style={{ flex: 1, alignItems: "center", gap: 2 }}>
          <T size="xs" muted>
            Top / Bottom
          </T>
          <T size="lg">
            {sideShare(borders.t, borders.b)}/{100 - sideShare(borders.t, borders.b)}
          </T>
        </Card>
      </Row>
      <T size="xs" muted>
        PSA 10 needs about 55/45 or better on the front. Worse than 60/40 usually caps it at a 9.
      </T>
      <Segmented label="Corners (any whitening or rounding?)" options={WEAR} value={corners} onChange={setCorners} />
      <Segmented label="Edges (chips or whitening along the sides?)" options={WEAR} value={edges} onChange={setEdges} />
      <Card>
        <T size="lg">Surface check</T>
        <T size="sm" muted>
          Scratches and dents usually only show at an angle. Hold the card under a lamp, tilt it until the light glares across it, and take a photo.
        </T>
        {surface ? (
          <Image source={{ uri: surface }} style={{ width: "100%", aspectRatio: 0.75, borderRadius: radius.sm }} contentFit="contain" accessibilityLabel="Angled surface photo" />
        ) : null}
        <Button
          label={surface ? "Retake angled photo" : "Take angled photo"}
          icon="sunny-outline"
          variant="secondary"
          onPress={async () => {
            const [file] = await pickImages({ camera: true });
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => updateOwned(owned.id, { surfacePhotoUri: await savePhoto(String(reader.result)) });
            reader.readAsDataURL(file);
          }}
        />
        <Segmented label="Surface (scratches, print lines, dents)" options={WEAR} value={surfaceWear} onChange={setSurfaceWear} />
      </Card>
      <Card style={{ alignItems: "center" }}>
        <T size="sm" muted>
          Likely PSA grade
        </T>
        <T size="display" tone="accent">
          {estimate.low === estimate.high ? estimate.high : `${estimate.low}–${estimate.high}`}
        </T>
        <T weight="600">{gradeWords(estimate.high)}</T>
        <T size="xs" muted align="center">
          Worst centering {Math.max(lr, tb)}/{100 - Math.max(lr, tb)} plus the wear you rated. An estimate to help you decide, not an official grade. Back centering and tiny flaws can still lower it.
        </T>
      </Card>
      <Card>
        <T size="lg">Worth grading?</T>
        <T size="sm" muted>
          Raw near-mint value {raw ? money(raw) : "unknown"}. Grading costs {money(settings.gradingFee)} plus about {money(settings.shippingPerCard)} shipping per card (change these in Settings). Type in what slabs actually sell for.
        </T>
        <Row style={{ alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field label="PSA 10 sells for" value={psa10} onChangeText={setPsa10} onBlur={saveSlabs} keyboardType="decimal-pad" placeholder="$" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="PSA 9 sells for" value={psa9} onChangeText={setPsa9} onBlur={saveSlabs} keyboardType="decimal-pad" placeholder="$" />
          </View>
        </Row>
        <Row>
          <Button label="PSA 10 sold" variant="ghost" icon="open-outline" style={{ flex: 1 }} onPress={() => openEbaySold(owned.card, "PSA 10")} />
          <Button label="PSA 9 sold" variant="ghost" icon="open-outline" style={{ flex: 1 }} onPress={() => openEbaySold(owned.card, "PSA 9")} />
        </Row>
        {worth.rows.map((row) => (
          <Row key={row.label} style={{ justifyContent: "space-between" }}>
            <T>{row.label}</T>
            <T weight="700" tone={row.profit == null ? undefined : row.profit >= 0 ? "up" : "down"}>
              {row.profit == null ? "add a price" : `${row.profit >= 0 ? "+" : ""}${money(row.profit)}`}
            </T>
          </Row>
        ))}
        <T weight="700" tone={worth.tone}>
          {worth.verdict}
        </T>
        <T size="xs" muted>
          Profit compared with just selling it raw.
        </T>
      </Card>
      <Button
        label="Save"
        onPress={() => {
          saveSlabs();
          updateOwned(owned.id, {
            estimate: {
              centeringLR: sideShare(borders.l, borders.r),
              centeringTB: sideShare(borders.t, borders.b),
              corners,
              edges,
              surface: surfaceWear,
              ...estimate,
              auto,
              at: Date.now(),
            },
          });
          router.back();
        }}
      />
    </Screen>
  );
}
