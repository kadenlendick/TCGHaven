import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { CardGrid } from "../components/CardGrid";
import { Card, Field, Row, Screen, T } from "../components/ui";
import { CARD_RATIO, color, radius } from "../lib/theme";
import { useCardSearch } from "../lib/useCardSearch";

export default function MatchScreen() {
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const shot = typeof photo === "string" ? photo : undefined;
  const [query, setQuery] = useState("");
  const { results, loading, error } = useCardSearch(query);
  return (
    <Screen edges={[]}>
      <Row style={{ alignItems: "flex-start" }}>
        {shot ? (
          <Image
            source={{ uri: shot }}
            style={{ width: 96, height: 96 * CARD_RATIO, borderRadius: radius.sm, backgroundColor: color.surface2 }}
            contentFit="cover"
            accessibilityLabel="Your photo"
          />
        ) : null}
        <View style={{ flex: 1, gap: 6 }}>
          <T size="lg">Got it. Which card is this?</T>
          <T size="sm" muted>
            Type the name and the number printed at the bottom (like "Charizard 4/102"). The number pins down the exact print.
          </T>
        </View>
      </Row>
      <Field value={query} onChangeText={setQuery} placeholder="Name and number" autoFocus autoCorrect={false} autoCapitalize="none" />
      {loading ? <ActivityIndicator color={color.accent} /> : null}
      {error ? (
        <Card>
          <T tone="down">{error}</T>
        </Card>
      ) : null}
      {!loading && !error && query.trim().length >= 2 && results.length === 0 ? (
        <T muted>No match yet. Check the spelling or drop the number.</T>
      ) : null}
      {results.length > 0 ? (
        <CardGrid
          cards={results}
          onPick={(card) => router.replace({ pathname: "/card/[id]", params: { id: card.id, photo: shot } })}
        />
      ) : null}
    </Screen>
  );
}
