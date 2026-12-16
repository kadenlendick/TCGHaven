import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, ScrollView, View } from "react-native";
import { savePhoto } from "../lib/photos";
import { addOwned } from "../lib/storage";
import { radius, space } from "../lib/theme";
import { usePalette } from "../lib/theme-context";
import type { Card } from "../lib/types";
import { BinderPicker } from "./BinderPicker";
import { Button, CardImage, Field, IconButton, Row, Segmented, Stepper, T } from "./ui";

const CONDITIONS = ["NM", "LP", "MP", "HP", "DMG"].map((value) => ({ value, label: value }));
const COMPANIES = ["PSA", "BGS", "CGC", "TAG"].map((value) => ({ value, label: value }));

export function AddSheet({
  visible,
  card,
  printing,
  defaultCost,
  photo,
  onClose,
}: {
  visible: boolean;
  card: Card;
  printing: string;
  defaultCost: number;
  photo?: string;
  onClose: () => void;
}) {
  const [qty, setQty] = useState(1);
  const [print, setPrint] = useState(printing);
  const [condition, setCondition] = useState("NM");
  const [graded, setGraded] = useState(false);
  const [company, setCompany] = useState("PSA");
  const [grade, setGrade] = useState("10");
  const [slab, setSlab] = useState("");
  const [paid, setPaid] = useState("");
  const [binder, setBinder] = useState("");
  const [busy, setBusy] = useState(false);
  const color = usePalette();

  useEffect(() => {
    if (!visible) return;
    setPrint(printing);
    setPaid(defaultCost ? defaultCost.toFixed(2) : "");
  }, [visible, printing, defaultCost]);

  async function save() {
    setBusy(true);
    const gradeNumber = parseFloat(grade);
    const photoUri = photo ? (photo.startsWith("idb:") ? photo : await savePhoto(photo)) : undefined;
    addOwned({
      game: card.game,
      card,
      printing: print || card.prices[0]?.key || "normal",
      condition,
      graded: graded && gradeNumber > 0 && gradeNumber <= 10 ? { company, grade: gradeNumber } : undefined,
      manualValue: graded && parseFloat(slab) > 0 ? parseFloat(slab) : undefined,
      qty,
      cost: parseFloat(paid) || 0,
      photoUri,
      binder: binder.trim() || undefined,
    });
    setBusy(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose();
    router.dismissTo("/collection");
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.55)" }}>
        <View style={{ backgroundColor: color.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: "90%" }}>
          <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled">
            <Row>
              <CardImage image={card.image} width={48} />
              <View style={{ flex: 1 }}>
                <T size="lg" lines={1}>
                  {card.name}
                </T>
                <T size="sm" muted lines={1}>
                  {card.setName} · #{card.number}
                </T>
              </View>
              <IconButton icon="close" label="Close" onPress={onClose} />
            </Row>
            {card.prices.length > 1 ? (
              <Segmented label="Printing" options={card.prices.map((price) => ({ value: price.key, label: price.label }))} value={print} onChange={setPrint} />
            ) : null}
            <Segmented
              label="Type"
              options={[
                { value: "raw", label: "Raw card" },
                { value: "graded", label: "Graded slab" },
              ]}
              value={graded ? "graded" : "raw"}
              onChange={(value) => setGraded(value === "graded")}
            />
            {graded ? (
              <>
                <Segmented label="Grading company" options={COMPANIES} value={company} onChange={setCompany} />
                <Field label="Grade" value={grade} onChangeText={setGrade} keyboardType="decimal-pad" />
                <Field
                  label="Value of the slab, USD (optional, uses raw price if blank)"
                  value={slab}
                  onChangeText={setSlab}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 250"
                />
              </>
            ) : (
              <Segmented label="Condition" options={CONDITIONS} value={condition} onChange={setCondition} />
            )}
            <Row style={{ alignItems: "flex-end" }}>
              <Stepper label="Quantity" value={qty} onChange={setQty} />
              <View style={{ flex: 1 }}>
                <Field label="Paid each, USD" value={paid} onChangeText={setPaid} keyboardType="decimal-pad" placeholder="0.00" />
              </View>
            </Row>
            <BinderPicker value={binder} onChange={setBinder} />
            <Button label={qty > 1 ? `Add ${qty} cards` : "Add card"} loading={busy} onPress={save} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
