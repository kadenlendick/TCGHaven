import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Field, Row, Screen, Segmented, T } from "../components/ui";
import { confirm, notify } from "../lib/dialog";
import { canPickFiles, pickTextFile, saveTextFile } from "../lib/files";
import { EUR_TO_USD } from "../lib/money";
import { backupJson, DEFAULT_SETTINGS, exportCsv, resetAll, restoreJson, updateSettings, useStore } from "../lib/storage";
import { useTheme } from "../lib/theme-context";
import type { ThemePreference } from "../lib/types";

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function SettingsScreen() {
  const count = useStore((s) => s.owned.length);
  const settings = useStore((s) => s.settings);
  const [fee, setFee] = useState(String(settings.gradingFee));
  const [shipping, setShipping] = useState(String(settings.shippingPerCard));
  const { preference, setPreference } = useTheme();

  return (
    <Screen edges={["bottom"]}>
      <Card>
        <T size="lg">Appearance</T>
        <T size="sm" muted>
          Follows your phone unless you pick one. The camera stays dark either way.
        </T>
        <Segmented
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          value={preference}
          onChange={(value) => setPreference(value as ThemePreference)}
        />
      </Card>
      <Card>
        <T size="lg">Back up your collection</T>
        <T size="sm" muted>
          Everything is stored on this phone only. Save a backup file now and then (to Files or iCloud Drive) so you never lose it. Card photos aren't included.
        </T>
        <Button
          label="Save backup file"
          icon="cloud-download-outline"
          disabled={!count}
          onPress={() => saveTextFile(`pullbook-backup-${today()}.json`, backupJson())}
        />
        {canPickFiles ? (
          <Button
            label="Restore from backup"
            icon="cloud-upload-outline"
            variant="secondary"
            onPress={async () => {
              const text = await pickTextFile();
              if (!text) return;
              confirm("Restore this backup?", "It replaces everything currently in the app.", "Restore", () => {
                try {
                  const loaded = restoreJson(text);
                  notify("Restored", `${loaded} ${loaded === 1 ? "item" : "items"} loaded.`);
                } catch (error) {
                  notify("Couldn't restore", (error as Error)?.message ?? "That file could not be read.");
                }
              });
            }}
          />
        ) : null}
        <Button
          label="Export spreadsheet (CSV)"
          icon="grid-outline"
          variant="secondary"
          disabled={!count}
          onPress={() => saveTextFile(`pullbook-${today()}.csv`, exportCsv())}
        />
      </Card>
      <Card>
        <T size="lg">Grading costs</T>
        <T size="sm" muted>
          Used for the "Worth grading?" math. Check PSA's site, since their prices change often.
        </T>
        <Row style={{ alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Grading fee per card"
              value={fee}
              onChangeText={setFee}
              onBlur={() => updateSettings({ gradingFee: parseFloat(fee) >= 0 ? parseFloat(fee) : DEFAULT_SETTINGS.gradingFee })}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Shipping per card"
              value={shipping}
              onChangeText={setShipping}
              onBlur={() =>
                updateSettings({
                  shippingPerCard: parseFloat(shipping) >= 0 ? parseFloat(shipping) : DEFAULT_SETTINGS.shippingPerCard,
                })
              }
              keyboardType="decimal-pad"
            />
          </View>
        </Row>
      </Card>
      <Card>
        <T size="lg">Where prices come from</T>
        <T size="sm" muted>
          Card prices come from TCGplayer's market price (based on recent completed sales) through the free TCGdex database. If a card only has European prices, they come from Cardmarket and are converted at about {EUR_TO_USD} USD per EUR. Raw cards in worse condition are valued at a share of near-mint: LP 85%, MP 70%, HP 50%, DMG 30%. Graded slabs use the PSA 9/10 prices you enter, or your own price. Any card can be given your own price instead.
        </T>
      </Card>
      <Card>
        <T size="lg">About</T>
        <T size="sm" muted>
          Free, no ads, no scan limits. Unofficial app, not affiliated with, endorsed or sponsored by Nintendo, Creatures, GAME FREAK or The Pokémon Company. Card names and images belong to their owners. Grade estimates are a guide, not an official grade.
        </T>
      </Card>
      <Button
        label="Erase all data"
        variant="danger"
        onPress={() =>
          confirm("Erase everything?", "Your collection, wishlist and price history will be deleted from this phone.", "Erase", () => {
            resetAll();
            router.back();
          })
        }
      />
    </Screen>
  );
}
