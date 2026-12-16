import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, View } from "react-native";
import { InstallHint } from "../../components/InstallHint";
import { LineChart } from "../../components/LineChart";
import { Button, Card, CardImage, Change, Empty, Header, IconButton, Row, Screen, T } from "../../components/ui";
import { ago, money, ownedValue, pct, priceFor, signedMoney, toUsd } from "../../lib/money";
import { movers, refreshPrices, useStore } from "../../lib/storage";
import { space } from "../../lib/theme";
import { usePalette } from "../../lib/theme-context";
import type { OwnedCard } from "../../lib/types";

export default function PortfolioScreen() {
  const color = usePalette();
  const owned = useStore((s) => s.owned);
  const history = useStore((s) => s.portfolioHistory);
  const lastRefresh = useStore((s) => s.lastRefresh);
  const fee = useStore((s) => s.settings.gradingFee + s.settings.shippingPerCard);
  const [refreshing, setRefreshing] = useState(false);
  const [progress, setProgress] = useState("");

  const totals = owned.reduce(
    (sum, item) => ({
      value: sum.value + ownedValue(item),
      cost: sum.cost + item.cost * item.qty,
      count: sum.count + item.qty,
    }),
    { value: 0, cost: 0, count: 0 },
  );
  const topMovers = movers().slice(0, 5);
  const grading = owned
    .filter((item) => !item.graded && !item.custom && (item.estimate?.high ?? 0) >= 9)
    .map((item) => {
      const quote = priceFor(item);
      const raw = quote ? toUsd(quote.market, quote.currency) : 0;
      const slab = (item.estimate?.high ?? 0) >= 10 ? item.slabValues?.psa10 : item.slabValues?.psa9;
      return { item, upside: slab ? slab - raw - fee : null };
    })
    .sort((a, b) => (b.upside ?? -1e9) - (a.upside ?? -1e9))
    .slice(0, 4);
  const valuable = [...owned].sort((a, b) => ownedValue(b) - ownedValue(a)).slice(0, 3);
  const first = history[0];
  const sinceStart = first ? pct(totals.value, first.value) : 0;

  async function refresh() {
    setRefreshing(true);
    await refreshPrices((done, total) => setProgress(`${done}/${total}`));
    setProgress("");
    setRefreshing(false);
  }

  const settings = (
    <IconButton icon="settings-outline" label="Settings" onPress={() => router.push("/settings")} />
  );

  if (!owned.length) {
    return (
      <Screen>
        <Header title="Portfolio" right={settings} />
        <InstallHint />
        <Empty
          icon="sparkles"
          title="Your binder is empty"
          body="Scan a card or search for one to start tracking what your collection is worth."
          action={
            <Row>
              <Button label="Scan a card" icon="scan" onPress={() => router.push("/scan")} />
              <Button label="Search" variant="secondary" onPress={() => router.push("/search")} />
            </Row>
          }
        />
        <T size="xs" muted align="center">
          Unofficial app. Not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company.
        </T>
      </Screen>
    );
  }

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.accent} />}>
      <Header title="Portfolio" right={settings} />
      <InstallHint />
      <Card>
        <T size="sm" muted>
          Collection value · {totals.count} {totals.count === 1 ? "item" : "items"}
        </T>
        <T size="display">{money(totals.value)}</T>
        {totals.cost > 0 ? <Change amount={signedMoney(totals.value - totals.cost)} percent={pct(totals.value, totals.cost)} /> : null}
        {totals.cost > 0 ? (
          <T size="xs" muted>
            vs. {money(totals.cost)} you paid
          </T>
        ) : null}
        {history.length > 0 ? <LineChart values={history.map((point) => point.value)} /> : null}
        <Row style={{ justifyContent: "space-between" }}>
          <T size="xs" muted>
            {history.length > 1 ? `${history.length} days tracked · ` : ""}
            {lastRefresh ? `prices updated ${ago(lastRefresh)}` : "prices from when you added each card"}
          </T>
          {history.length > 1 ? <Change percent={sinceStart} size="xs" /> : null}
        </Row>
        <Button
          label={refreshing ? `Updating ${progress}` : "Update prices"}
          icon="refresh"
          variant="secondary"
          loading={refreshing && !progress}
          disabled={refreshing}
          onPress={refresh}
        />
      </Card>
      <T size="lg">Biggest movers</T>
      {topMovers.length ? (
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {topMovers.map((row) => (
            <Pressable key={row.owned.id} onPress={() => router.push(`/owned/${row.owned.id}`)} style={{ paddingVertical: space.xs }}>
              <Row>
                <CardImage image={row.owned.card.image} width={36} />
                <T style={{ flex: 1 }} lines={1}>
                  {row.owned.card.name}
                </T>
                <Change amount={signedMoney(row.change)} percent={row.pct} />
              </Row>
            </Pressable>
          ))}
        </Card>
      ) : (
        <Card>
          <T muted size="sm">
            Movers show up once prices have been updated on two different days.
          </T>
        </Card>
      )}
      {grading.length > 0 ? (
        <>
          <T size="lg">Worth grading</T>
          <Card style={{ gap: 0, paddingVertical: space.xs }}>
            {grading.map(({ item, upside }) => (
              <Pressable key={item.id} onPress={() => router.push(`/grade/${item.id}`)} style={{ paddingVertical: space.xs }}>
                <Row>
                  <CardImage image={item.card.image} width={36} />
                  <View style={{ flex: 1 }}>
                    <T lines={1}>{item.card.name}</T>
                    <T size="xs" muted>
                      Likely PSA {item.estimate!.low === item.estimate!.high ? item.estimate!.high : `${item.estimate!.low}–${item.estimate!.high}`}
                    </T>
                  </View>
                  <T size="sm" weight="600" tone={upside == null ? undefined : upside > 0 ? "up" : "down"} muted={upside == null}>
                    {upside == null ? "add slab prices" : `${upside >= 0 ? "+" : ""}${money(upside)}`}
                  </T>
                </Row>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
      <T size="lg">Most valuable</T>
      <Row style={{ alignItems: "flex-start" }}>
        {valuable.map((item) => (
          <Valuable key={item.id} item={item} />
        ))}
      </Row>
    </Screen>
  );
}

function Valuable({ item }: { item: OwnedCard }) {
  return (
    <Pressable style={{ flex: 1, gap: space.xxs }} onPress={() => router.push(`/owned/${item.id}`)}>
      <CardImage image={item.card.image} width={104} />
      <T size="sm" lines={1}>
        {item.card.name}
      </T>
      <T size="sm" weight="700">
        {money(ownedValue(item))}
      </T>
    </Pressable>
  );
}
