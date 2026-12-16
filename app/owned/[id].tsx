import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { BinderPicker } from "../../components/BinderPicker";
import { LineChart } from "../../components/LineChart";
import { Button, Card, CardImage, Change, Field, Row, Screen, Segmented, Stepper, T } from "../../components/ui";
import { confirm } from "../../lib/dialog";
import { gradeWords } from "../../lib/grading";
import { openEbaySold } from "../../lib/links";
import { money, ownedValue, pct, priceFor, signedMoney, toUsd, unitValue } from "../../lib/money";
import { deletePhoto, usePhoto } from "../../lib/photos";
import { cardHistory, removeOwned, updateOwned, useStore } from "../../lib/storage";
import { CARD_RATIO, radius, space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";

const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG"].map((value) => ({ value, label: value }));
const COMPANIES = ["PSA", "BGS", "CGC", "TAG"].map((value) => ({ value, label: value }));

function dollars(text: string) {
  const value = parseFloat(text.replace(/[$,]/g, ""));
  return isFinite(value) && value >= 0 ? value : undefined;
}

export default function OwnedScreen() {
  const color = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const owned = useStore((s) => s.owned.find((item) => item.id === id));
  const photo = usePhoto(owned?.photoUri);
  const [paid, setPaid] = useState(owned ? String(owned.cost || "") : "");
  const [manual, setManual] = useState(owned?.manualValue != null ? String(owned.manualValue) : "");
  const [grade, setGrade] = useState(owned?.graded ? String(owned.graded.grade) : "10");
  const [company, setCompany] = useState(owned?.graded?.company ?? "PSA");
  const [binder, setBinder] = useState(owned?.binder ?? "");
  const [notes, setNotes] = useState(owned?.notes ?? "");

  if (!owned) {
    return (
      <Screen edges={[]}>
        <T muted>This card isn't in your collection anymore.</T>
        <Button label="Back to collection" onPress={() => router.replace("/collection")} />
      </Screen>
    );
  }

  const value = ownedValue(owned);
  const cost = owned.cost * owned.qty;
  const quote = priceFor(owned);
  const market = quote ? toUsd(quote.market, quote.currency) : 0;
  const history = cardHistory(owned.card.id, quote?.key ?? owned.printing);
  const graded = !!owned.graded;

  function remove() {
    confirm("Remove card?", `${owned!.card.name} will be taken out of your collection.`, "Remove", () => {
      deletePhoto(owned!.photoUri);
      deletePhoto(owned!.surfacePhotoUri);
      removeOwned(owned!.id);
      router.back();
    });
  }

  return (
    <Screen edges={[]}>
      <Row style={{ alignItems: "flex-start" }}>
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={{ width: 120, height: 120 * CARD_RATIO, borderRadius: radius.sm }}
            contentFit="cover"
            accessibilityLabel="Your photo"
          />
        ) : (
          <CardImage image={owned.card.image} width={120} quality="high" />
        )}
        <View style={{ flex: 1, gap: space.xxs }}>
          <T size="lg">{owned.card.name}</T>
          <T size="sm" muted>
            {owned.custom === "sealed"
              ? "Sealed product"
              : `${owned.card.setName}${owned.card.number ? ` · #${owned.card.number}` : ""}`}
          </T>
          {!owned.custom ? (
            <T size="sm" muted>
              {quote?.label ?? owned.printing} · {owned.graded ? `${owned.graded.company} ${owned.graded.grade}` : owned.condition}
            </T>
          ) : null}
          <T size="xl" style={{ marginTop: space.xs }}>
            {money(value)}
          </T>
          {owned.qty > 1 ? (
            <T size="xs" muted>
              {money(unitValue(owned))} each
            </T>
          ) : null}
          {owned.manualValue != null ? (
            <T size="xs" tone="accent">
              Using your price
            </T>
          ) : null}
          {cost > 0 ? <Change amount={signedMoney(value - cost)} percent={pct(value, cost)} /> : null}
        </View>
      </Row>
      {history.length > 1 ? (
        <Card>
          <T size="sm" muted>
            Market price history ({history.length} updates)
          </T>
          <LineChart values={history.map((point) => point.v)} height={100} />
        </Card>
      ) : null}
      {!owned.custom ? (
        <Card>
          <T size="lg">Condition and grading</T>
          {owned.estimate ? (
            <View style={{ gap: 2 }}>
              <T size="xl" tone="accent">
                Likely PSA {owned.estimate.low === owned.estimate.high ? owned.estimate.high : `${owned.estimate.low}–${owned.estimate.high}`}
              </T>
              <T size="sm" muted>
                {gradeWords(owned.estimate.high)} · centering {owned.estimate.centeringLR}/{100 - owned.estimate.centeringLR} L/R,{" "}
                {owned.estimate.centeringTB}/{100 - owned.estimate.centeringTB} T/B
              </T>
            </View>
          ) : (
            <T size="sm" muted>
              Measure centering and check the corners, edges and surface to see if it could be a PSA 10.
            </T>
          )}
          <Button
            label={owned.estimate ? "Check again / worth grading?" : "Check condition"}
            icon="scan-circle-outline"
            variant="secondary"
            onPress={() => router.push(`/grade/${owned.id}`)}
          />
        </Card>
      ) : null}
      <Card>
        {!owned.custom && owned.card.prices.length > 1 ? (
          <Segmented
            label="Version"
            options={owned.card.prices.map((price) => ({ value: price.key, label: price.label }))}
            value={quote?.key ?? owned.printing}
            onChange={(value) => updateOwned(owned.id, { printing: value })}
          />
        ) : null}
        {!owned.custom ? (
          <Segmented
            label="Type"
            options={[
              { value: "raw", label: "Raw card" },
              { value: "graded", label: "Graded slab" },
            ]}
            value={graded ? "graded" : "raw"}
            onChange={(value) =>
              updateOwned(owned.id, {
                graded: value === "raw" ? undefined : { company, grade: parseFloat(grade) || 10 },
              })
            }
          />
        ) : null}
        {!owned.custom && graded ? (
          <>
            <Segmented
              label="Grading company"
              options={COMPANIES}
              value={owned.graded?.company ?? company}
              onChange={(value) => {
                setCompany(value);
                updateOwned(owned.id, { graded: { company: value, grade: owned.graded?.grade ?? (parseFloat(grade) || 10) } });
              }}
            />
            <Field
              label="Grade"
              value={grade}
              onChangeText={setGrade}
              onBlur={() => updateOwned(owned.id, { graded: { company: owned.graded?.company ?? company, grade: parseFloat(grade) || 10 } })}
              keyboardType="decimal-pad"
            />
          </>
        ) : null}
        {!owned.custom && !graded ? (
          <Segmented
            label="Condition"
            options={CONDITIONS}
            value={owned.condition}
            onChange={(value) => updateOwned(owned.id, { condition: value })}
          />
        ) : null}
        <Row style={{ alignItems: "flex-end" }}>
          <Stepper label="Quantity" value={owned.qty} onChange={(qty) => updateOwned(owned.id, { qty })} />
          <View style={{ flex: 1 }}>
            <Field
              label="Paid each, USD"
              value={paid}
              onChangeText={setPaid}
              onBlur={() => updateOwned(owned.id, { cost: dollars(paid) ?? 0 })}
              keyboardType="decimal-pad"
              placeholder="0.00"
            />
          </View>
        </Row>
        <Field
          label={owned.custom ? "Value each, USD" : `Your price each, USD (blank = market${market ? `, ${money(market)}` : ""})`}
          value={manual}
          onChangeText={setManual}
          onBlur={() => updateOwned(owned.id, { manualValue: manual.trim() ? dollars(manual) : owned.custom ? 0 : undefined })}
          keyboardType="decimal-pad"
          placeholder={owned.custom ? "0.00" : "Use market price"}
        />
        <BinderPicker
          value={binder}
          onChange={(value) => {
            setBinder(value);
            updateOwned(owned.id, { binder: value.trim() || undefined });
          }}
        />
        <Field
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          onBlur={() => updateOwned(owned.id, { notes: notes.trim() || undefined })}
          placeholder="Where you got it, trade notes…"
          multiline
        />
        {!owned.custom ? (
          <Row>
            <Button label="Market prices" variant="ghost" style={{ flex: 1 }} onPress={() => router.push(`/card/${owned.card.id}`)} />
            <Button
              label="Sold on eBay"
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() => openEbaySold(owned.card, owned.graded ? `${owned.graded.company} ${owned.graded.grade}` : "")}
            />
          </Row>
        ) : null}
      </Card>
      <Button label="Remove from collection" variant="danger" icon="trash-outline" onPress={remove} />
    </Screen>
  );
}
