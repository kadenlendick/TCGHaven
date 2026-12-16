import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { BinderPicker } from "../components/BinderPicker";
import { Button, Field, Row, Screen, Segmented, Stepper, T } from "../components/ui";
import { canPickImages, pickImages } from "../lib/files";
import { savePhoto } from "../lib/photos";
import { addOwned } from "../lib/storage";
import { space } from "../lib/theme";

function dollars(text: string) {
  const value = parseFloat(text.replace(/[$,]/g, ""));
  return isFinite(value) && value >= 0 ? value : 0;
}

export default function CustomScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const [kind, setKind] = useState<"card" | "sealed">("card");
  const [name, setName] = useState(typeof params.name === "string" ? params.name : "");
  const [setTitle, setSetTitle] = useState("");
  const [number, setNumber] = useState("");
  const [value, setValue] = useState("");
  const [paid, setPaid] = useState("");
  const [qty, setQty] = useState(1);
  const [binder, setBinder] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function takePhoto() {
    const [file] = await pickImages({ camera: true });
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => setPhoto(await savePhoto(String(reader.result)));
    reader.readAsDataURL(file);
  }

  function save() {
    setBusy(true);
    const each = dollars(value);
    addOwned({
      card: {
        id: `custom-${Date.now().toString(36)}`,
        game: "pokemon",
        name: name.trim(),
        number: number.trim(),
        setId: "custom",
        setName: setTitle.trim() || (kind === "sealed" ? "Sealed product" : "Custom card"),
        prices: [{ key: "custom", label: kind === "sealed" ? "Sealed" : "Custom", market: each, currency: "USD" }],
        fetchedAt: Date.now(),
      },
      game: "pokemon",
      printing: "custom",
      condition: "NM",
      custom: kind,
      manualValue: each,
      qty,
      cost: dollars(paid),
      photoUri: photo,
      binder: binder.trim() || undefined,
    });
    router.dismissTo("/collection");
  }

  return (
    <Screen edges={[]}>
      <T size="sm" muted>
        For anything the database doesn't have: promos, trophy cards, misprints, Japanese cards, booster boxes, ETBs. You set the value yourself.
      </T>
      <Segmented
        label="What is it?"
        options={[
          { value: "card", label: "Card" },
          { value: "sealed", label: "Sealed product" },
        ]}
        value={kind}
        onChange={setKind}
      />
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder={kind === "sealed" ? "e.g. Prismatic Evolutions ETB" : "e.g. Pikachu Illustrator"}
      />
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ flex: 2 }}>
          <Field label={kind === "sealed" ? "Set (optional)" : "Set or language (optional)"} value={setTitle} onChangeText={setSetTitle} />
        </View>
        {kind === "card" ? (
          <View style={{ flex: 1 }}>
            <Field label="Number" value={number} onChangeText={setNumber} placeholder="#" />
          </View>
        ) : null}
      </Row>
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field label="Value each, USD" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="0.00" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Paid each, USD" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="0.00" />
        </View>
      </Row>
      <Stepper label="Quantity" value={qty} onChange={setQty} />
      <BinderPicker value={binder} onChange={setBinder} />
      {canPickImages ? (
        <Button label={photo ? "Photo added · retake" : "Add a photo (optional)"} variant="secondary" icon="camera-outline" onPress={takePhoto} />
      ) : null}
      <View style={{ height: space.xs }} />
      <Button label="Add to collection" disabled={!name.trim()} loading={busy} onPress={save} />
    </Screen>
  );
}
