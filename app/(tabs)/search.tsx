import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { CardGrid } from "../../components/CardGrid";
import { Button, Card, Empty, Field, Header, Screen, T } from "../../components/ui";
import { parseQuery } from "../../lib/tcgdex";
import { usePalette } from "../../lib/theme-context";
import { useCardSearch } from "../../lib/useCardSearch";

export default function SearchScreen() {
  const color = usePalette();
  const [query, setQuery] = useState("");
  const { results, loading, error } = useCardSearch(query);
  const { name, number } = parseQuery(query);
  return (
    <Screen>
      <Header title="Search" />
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder="Card name, add a number to narrow it (Charizard 4)"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {loading ? <ActivityIndicator color={color.accent} /> : null}
      {error ? (
        <Card>
          <T tone="down">{error}</T>
        </Card>
      ) : null}
      {!loading && !error && query.trim().length >= 2 && !name ? (
        <T muted>Add the card's name before the number, like "Pikachu 58".</T>
      ) : null}
      {!loading && !error && results.length === 0 && query.trim().length >= 2 && !!name ? (
        <Empty
          icon="help-circle-outline"
          title="No cards found"
          body={number ? `Nothing called "${name}" with number ${number}. Try just the name.` : "Check the spelling, or try fewer words."}
          action={
            <Button
              label="Add it manually instead"
              variant="secondary"
              onPress={() => router.push({ pathname: "/custom", params: { name } })}
            />
          }
        />
      ) : null}
      {query.trim().length < 2 ? (
        <Empty icon="search" title="Find any card" body="Search by name. The number in the bottom corner of the card narrows it to the exact print." />
      ) : null}
      {results.length > 0 ? (
        <>
          <T size="sm" muted>
            {results.length} {results.length === 1 ? "match" : "matches"}, newest sets first
          </T>
          <CardGrid cards={results} onPick={(card) => router.push(`/card/${card.id}`)} />
          <Button label="Can't find it? Add it manually" variant="ghost" onPress={() => router.push({ pathname: "/custom", params: { name } })} />
        </>
      ) : null}
    </Screen>
  );
}
