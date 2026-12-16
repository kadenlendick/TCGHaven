import { Pressable, useWindowDimensions, View } from "react-native";
import type { BriefCard } from "../lib/types";
import { space } from "../lib/theme";
import { CardImage, T } from "./ui";

export function CardGrid({ cards, onPick }: { cards: BriefCard[]; onPick: (card: BriefCard) => void }) {
  const { width } = useWindowDimensions();
  const columns = width > 600 ? 5 : 3;
  const tile = (Math.min(width, 900) - 2 * space.md - space.sm * (columns - 1)) / columns;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {cards.map((card) => (
        <Pressable
          key={card.id}
          accessibilityRole="button"
          accessibilityLabel={`${card.name}, number ${card.number}`}
          onPress={() => onPick(card)}
          style={({ pressed }) => ({ width: tile, gap: 2, opacity: pressed ? 0.7 : 1 })}
        >
          <CardImage image={card.image} width={tile} />
          <T size="xs" lines={1}>
            {card.name}
          </T>
          <T size="xs" muted lines={1}>
            #{card.number} · {card.id.split("-")[0].toUpperCase()}
          </T>
        </Pressable>
      ))}
    </View>
  );
}
