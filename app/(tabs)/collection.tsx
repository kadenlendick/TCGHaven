import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button, Card, CardImage, Change, Empty, Field, Header, IconButton, Row, Screen, Segmented, T } from "../../components/ui";
import { money, ownedValue, pct, priceFor } from "../../lib/money";
import { useStore } from "../../lib/storage";
import { radius, space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";
import type { OwnedCard } from "../../lib/types";

const ALL = "__all";
const GRADE = "__grade";

export default function CollectionScreen() {
  const color = usePalette();
  const owned = useStore((s) => s.owned);
  const [sort, setSort] = useState("value");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(ALL);
  const binderNames = Array.from(new Set(owned.map((item) => item.binder).filter((name): name is string => !!name))).sort();
  const gradeCount = owned.filter(isGradeCandidate).length;
  const needle = query.trim().toLowerCase();
  let rows = owned;
  if (filter === GRADE) rows = rows.filter(isGradeCandidate);
  else if (filter !== ALL) rows = rows.filter((item) => item.binder === filter);
  if (needle) {
    rows = rows.filter((item) => `${item.card.name} ${item.card.setName} ${item.card.number} ${item.notes ?? ""}`.toLowerCase().includes(needle));
  }
  rows = [...rows].sort((a, b) => {
    if (sort === "value") return ownedValue(b) - ownedValue(a);
    if (sort === "recent") return b.addedAt - a.addedAt;
    if (sort === "gain") return gain(b) - gain(a);
    return a.card.name.localeCompare(b.card.name);
  });
  const value = rows.reduce((sum, item) => sum + ownedValue(item), 0);
  const count = rows.reduce((sum, item) => sum + item.qty, 0);
  const add = <IconButton icon="add-circle-outline" label="Add something manually" onPress={() => router.push("/custom")} />;

  if (!owned.length) {
    return (
      <Screen>
        <Header title="Collection" right={add} />
        <Empty
          icon="albums-outline"
          title="Nothing here yet"
          body="Cards you add show up here with what each one is worth."
          action={
            <View style={{ gap: space.sm, alignSelf: "stretch" }}>
              <Button label="Scan a card" icon="scan" onPress={() => router.push("/scan")} />
              <Button label="Add sealed or a missing card" variant="secondary" onPress={() => router.push("/custom")} />
            </View>
          }
        />
      </Screen>
    );
  }

  const chips = [
    { key: ALL, label: "All" },
    ...(gradeCount ? [{ key: GRADE, label: `Grade candidates (${gradeCount})` }] : []),
    ...binderNames.map((name) => ({ key: name, label: name })),
  ];

  return (
    <Screen>
      <Header title="Collection" right={add} />
      <Row style={{ justifyContent: "space-between" }}>
        <T muted>
          {count} {count === 1 ? "item" : "items"}
        </T>
        <T size="lg" weight="700">
          {money(value)}
        </T>
      </Row>
      {chips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
          {chips.map((chip) => {
            const on = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(chip.key)}
                style={{
                  paddingHorizontal: space.sm,
                  minHeight: 36,
                  justifyContent: "center",
                  borderRadius: radius.pill,
                  backgroundColor: on ? color.accent : color.surface2,
                }}
              >
                <T size="sm" weight="600" style={{ color: on ? color.onAccent : color.text }}>
                  {chip.label}
                </T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <Field value={query} onChangeText={setQuery} placeholder="Filter by name, set, number or notes" autoCorrect={false} />
      <Segmented
        options={[
          { value: "value", label: "Value" },
          { value: "gain", label: "Gain" },
          { value: "recent", label: "Newest" },
          { value: "name", label: "A–Z" },
        ]}
        value={sort}
        onChange={setSort}
      />
      {rows.length === 0 ? <T muted>Nothing matches.</T> : null}
      {rows.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: space.xxs }}>
          {rows.map((item, index) => (
            <OwnedRow key={item.id} item={item} index={index} showBinder={filter === ALL} />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function gain(item: OwnedCard) {
  return ownedValue(item) - item.cost * item.qty;
}

function isGradeCandidate(item: OwnedCard) {
  return !item.graded && !item.custom && (item.estimate?.high ?? 0) >= 9;
}

function OwnedRow({ item, index, showBinder }: { item: OwnedCard; index: number; showBinder: boolean }) {
  const color = usePalette();
  const value = ownedValue(item);
  const cost = item.cost * item.qty;
  const meta =
    item.custom === "sealed"
      ? `Sealed${item.card.setName !== "Sealed product" ? ` · ${item.card.setName}` : ""}`
      : `${item.card.setName}${item.card.number ? ` · #${item.card.number}` : ""}${item.custom ? "" : ` · ${priceFor(item)?.label ?? item.printing}`}`;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/owned/${item.id}`)}
      style={({ pressed }) => ({
        paddingVertical: space.sm,
        borderTopWidth: index ? 1 : 0,
        borderTopColor: color.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Row>
        <CardImage image={item.card.image} width={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <T weight="600" lines={1}>
            {item.card.name}
            {item.qty > 1 ? <T muted> ×{item.qty}</T> : null}
          </T>
          <T size="xs" muted lines={1}>
            {meta}
          </T>
          {!item.custom ? (
            <T size="xs" tone={item.graded ? "accent" : undefined} muted={!item.graded}>
              {item.graded ? `${item.graded.company} ${item.graded.grade}` : item.condition}
              {item.estimate && !item.graded
                ? ` · likely PSA ${item.estimate.low === item.estimate.high ? item.estimate.high : `${item.estimate.low}–${item.estimate.high}`}`
                : ""}
              {item.binder && showBinder ? ` · ${item.binder}` : ""}
            </T>
          ) : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <T weight="700">{money(value)}</T>
          {cost > 0 ? <Change percent={pct(value, cost)} size="xs" /> : null}
        </View>
      </Row>
    </Pressable>
  );
}
