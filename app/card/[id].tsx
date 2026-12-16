import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { AddSheet } from "../../components/AddSheet";
import { Button, Card, CardImage, IconButton, Row, Screen, T } from "../../components/ui";
import { money, toUsd } from "../../lib/money";
import { toggleWish, useStore } from "../../lib/storage";
import { getCard } from "../../lib/tcgdex";
import { openEbaySold, openTcgplayer } from "../../lib/links";
import { radius, space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";
import type { Card as CardType } from "../../lib/types";

export default function CardScreen() {
  const color = usePalette();
  const params = useLocalSearchParams<{ id: string; photo?: string }>();
  const id = String(params.id);
  const photo = typeof params.photo === "string" ? params.photo : undefined;
  const wished = useStore((s) => s.wishlist.some((item) => item.card.id === id));
  const ownedQty = useStore((s) => s.owned.filter((item) => item.card.id === id).reduce((sum, item) => sum + item.qty, 0));
  const [card, setCard] = useState<CardType | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [printing, setPrinting] = useState("");
  const [sheet, setSheet] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setStatus("loading");
    getCard(id)
      .then((next) => {
        if (!alive) return;
        setCard(next);
        setStatus(next ? "ok" : "missing");
        if (next?.prices[0]) setPrinting(next.prices[0].key);
      })
      .catch(() => {
        if (alive) setStatus("error");
      });
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  if (status !== "ok" || !card) {
    return (
      <Screen edges={[]}>
        {status === "loading" ? <ActivityIndicator color={color.accent} /> : null}
        {status === "missing" ? <T muted>That card isn't in the database.</T> : null}
        {status === "error" ? (
          <Card>
            <T tone="down">Couldn't load this card. Check your connection.</T>
            <Button label="Try again" variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
          </Card>
        ) : null}
      </Screen>
    );
  }

  const quote = card.prices.find((price) => price.key === printing) ?? card.prices[0];
  const european = card.prices.some((price) => price.currency === "EUR");
  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{
          title: card.name,
          headerRight: () => (
            <IconButton
              icon={wished ? "heart" : "heart-outline"}
              active={wished}
              label={wished ? "Remove from wishlist" : "Add to wishlist"}
              onPress={() => toggleWish(card)}
            />
          ),
        }}
      />
      <View style={{ alignItems: "center" }}>
        <CardImage image={card.image} width={240} quality="high" />
      </View>
      <View style={{ gap: 2 }}>
        <T size="xl">{card.name}</T>
        <T muted>
          {card.setName} · #{card.number}
          {card.setTotal ? `/${card.setTotal}` : ""}
          {card.rarity ? ` · ${card.rarity}` : ""}
        </T>
        {card.illustrator ? (
          <T size="xs" muted>
            Illustrated by {card.illustrator}
          </T>
        ) : null}
      </View>
      <Card style={{ gap: space.xs }}>
        <Row style={{ justifyContent: "space-between" }}>
          <T size="lg">Market price</T>
          {card.priceUpdated ? (
            <T size="xs" muted>
              updated {new Date(card.priceUpdated).toLocaleDateString()}
            </T>
          ) : null}
        </Row>
        {card.prices.length === 0 ? <T muted>No price data for this card yet.</T> : null}
        {card.prices.map((price) => {
          const on = price.key === printing;
          return (
            <Pressable
              key={price.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setPrinting(price.key)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                padding: space.sm,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: on ? color.accent : color.border,
                backgroundColor: on ? color.surface2 : "transparent",
              }}
            >
              <View>
                <T weight="600">{price.label}</T>
                {price.low != null ? (
                  <T size="xs" muted>
                    low {money(price.low, price.currency)}
                    {price.high != null ? ` · high ${money(price.high, price.currency)}` : ""}
                  </T>
                ) : null}
              </View>
              <T size="lg" weight="700">
                {price.market ? money(price.market, price.currency) : "—"}
              </T>
            </Pressable>
          );
        })}
        <T size="xs" muted>
          {european
            ? "Source: Cardmarket trend price (Europe). No US price exists for this card yet."
            : "Source: TCGplayer market price, which is based on recent completed sales. Tap a row to pick the version you have."}
        </T>
        <Row>
          <Button label="eBay sold" variant="secondary" icon="open-outline" style={{ flex: 1 }} onPress={() => openEbaySold(card)} />
          <Button label="TCGplayer" variant="secondary" icon="open-outline" style={{ flex: 1 }} onPress={() => openTcgplayer(card)} />
        </Row>
      </Card>
      {ownedQty > 0 ? (
        <Button label={`You own ${ownedQty} · view`} variant="secondary" icon="albums" onPress={() => router.push("/collection")} />
      ) : null}
      <Button label="Add to collection" icon="add-circle" onPress={() => setSheet(true)} />
      <AddSheet
        visible={sheet}
        card={card}
        printing={printing}
        defaultCost={quote ? toUsd(quote.market, quote.currency) : 0}
        photo={photo}
        onClose={() => setSheet(false)}
      />
    </Screen>
  );
}
