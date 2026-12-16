import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Button, Card, CardImage, Empty, Header, IconButton, Row, Screen, T } from "../../components/ui";
import { money, toUsd } from "../../lib/money";
import { toggleWish, useStore } from "../../lib/storage";
import { space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";

export default function WishlistScreen() {
  const color = usePalette();
  const wishlist = useStore((s) => s.wishlist);
  const total = wishlist.reduce((sum, item) => {
    const price = item.card.prices[0];
    return sum + (price ? toUsd(price.market, price.currency) : 0);
  }, 0);
  if (!wishlist.length) {
    return (
      <Screen>
        <Header title="Wishlist" />
        <Empty
          icon="heart-outline"
          title="No chase cards yet"
          body="Tap the heart on any card to keep an eye on its price."
          action={<Button label="Find a card" icon="search" onPress={() => router.push("/search")} />}
        />
      </Screen>
    );
  }
  return (
    <Screen>
      <Header title="Wishlist" right={<T muted>{money(total)} to complete</T>} />
      <Card style={{ gap: 0, paddingVertical: space.xxs }}>
        {wishlist.map((item, index) => {
          const price = item.card.prices[0];
          return (
            <Pressable
              key={item.card.id}
              onPress={() => router.push(`/card/${item.card.id}`)}
              style={{ paddingVertical: space.sm, borderTopWidth: index ? 1 : 0, borderTopColor: color.border }}
            >
              <Row>
                <CardImage image={item.card.image} width={44} />
                <View style={{ flex: 1 }}>
                  <T weight="600" lines={1}>
                    {item.card.name}
                  </T>
                  <T size="xs" muted lines={1}>
                    {item.card.setName} · #{item.card.number}
                  </T>
                </View>
                <T weight="700">{price?.market ? money(price.market, price.currency) : "—"}</T>
                <IconButton icon="heart" active label={`Remove ${item.card.name}`} onPress={() => toggleWish(item.card)} />
              </Row>
            </Pressable>
          );
        })}
      </Card>
    </Screen>
  );
}
