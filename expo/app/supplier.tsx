import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Linking, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SavedNote } from "@/components/offline/SavedNote";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { getSupplier, updateSupplier, type GetSupplierOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, kg } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { loadSaved } from "@/lib/offline/saved";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Supplier = GetSupplierOutput;
type Delivery = Supplier["deliveries"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; supplier: Supplier; savedAt: string | null };
type Form = { name: string; origin: string; phone: string; alternativePhone: string; email: string; bankName: string; accountName: string; accountNumber: string };

const formOf = (s: Supplier): Form => ({
  name: s.name,
  origin: s.origin ?? "",
  phone: s.phone ?? "",
  alternativePhone: s.alternativePhone ?? "",
  email: s.email ?? "",
  bankName: s.bank?.bankName ?? "",
  accountName: s.bank?.accountName ?? "",
  accountNumber: s.bank?.accountNumber ?? "",
});

const FIELDS: { key: keyof Form; label: string; keyboard?: "phone-pad" | "email-address" }[] = [
  { key: "name", label: "Name" },
  { key: "origin", label: "Location" },
  { key: "phone", label: "Phone", keyboard: "phone-pad" },
  { key: "alternativePhone", label: "Other phone", keyboard: "phone-pad" },
  { key: "email", label: "Email", keyboard: "email-address" },
  { key: "bankName", label: "Bank" },
  { key: "accountName", label: "Account name" },
  { key: "accountNumber", label: "Account number" },
];

export default function SupplierScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return setState({ kind: "error", message: "This supplier could not be opened. Go back and choose it again." });
      if (!quiet) setState({ kind: "loading" });
      try {
        // A supplier opened before stays on the phone, so their details can be read with no connection.
        const answer = await loadSaved(`supplier:${id}`, () => getSupplier({ id }));
        setState({ kind: "ready", supplier: answer.data, savedAt: answer.savedAt });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet) setState({ kind: "error", message: failureWords(error, "open this supplier", "Suppliers") });
      }
    },
    [id, recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const supplier = state.kind === "ready" ? state.supplier : null;

  const save = async () => {
    if (busy || !form || !supplier) return;
    if (form.name.trim().length < 2) return setProblem("Enter the supplier's name.");
    if (!form.origin.trim()) return setProblem("Enter the supplier's location.");
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return setProblem("Enter a full email address, or leave it empty.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await updateSupplier({
        id: supplier.id,
        name: form.name.trim(),
        origin: form.origin.trim(),
        phone: form.phone.trim(),
        alternativePhone: form.alternativePhone.trim(),
        email: form.email.trim(),
        bankName: form.bankName.trim(),
        accountName: form.accountName.trim(),
        accountNumber: form.accountNumber.trim(),
      });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      setForm(null);
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(failureWords(error, "save the changes", "editing suppliers"));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View>
      {state.kind === "ready" ? <SavedNote at={state.savedAt} /> : null}
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading the supplier" className="gap-item">
          {[0, 1].map((i) => (
            <View key={i} className="min-h-[140px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load(false)}>
            Try again
          </Button>
        </View>
      ) : null}
      {supplier && !form ? (
        <View className="gap-item">
          <View className="rounded-card bg-card p-inset">
            <Text className="font-display text-foreground" style={{ fontSize: 26, lineHeight: 34 }}>
              {supplier.name}
            </Text>
            <Text variant="caption" className="mt-inline">
              {[supplier.code, supplier.origin, supplier.registered ? `registered ${dayLabel(supplier.registered)}` : null].filter(Boolean).join(", ")}
            </Text>
            {supplier.email ? <Text variant="caption">{supplier.email}</Text> : null}
            {supplier.bank && (supplier.bank.bankName || supplier.bank.accountNumber) ? (
              <Text variant="caption">
                Bank: {[supplier.bank.bankName, supplier.bank.accountName, supplier.bank.accountNumber].filter(Boolean).join(", ")}
              </Text>
            ) : null}
            {notice ? <Text className="mt-item">{notice}</Text> : null}
            <View className="mt-item flex-row flex-wrap gap-item">
              {[supplier.phone, supplier.alternativePhone].filter((n): n is string => Boolean(n)).map((number) => (
                <Button key={number} variant="tinted" className="min-h-[48px] flex-1" onPress={() => void Linking.openURL(`tel:${number}`).catch(() => undefined)}>
                  {`Call ${number}`}
                </Button>
              ))}
              {supplier.canEdit ? (
                <Button
                  variant="tinted"
                  className="min-h-[48px] flex-1"
                  onPress={() => {
                    setNotice(null);
                    setProblem(null);
                    setForm(formOf(supplier));
                  }}
                >
                  Edit details
                </Button>
              ) : null}
            </View>
          </View>
          <View className="rounded-card bg-card p-inset">
            <Text variant="caption">Delivered in total</Text>
            <Text className="mt-inline font-display text-foreground" style={{ fontSize: 30, lineHeight: 38 }}>
              {kg(supplier.totalKilograms)}
            </Text>
            <Text variant="caption" className="mt-inline">
              {supplier.deliveryCount === 0
                ? "No delivery on record"
                : `${supplier.deliveryCount} ${supplier.deliveryCount === 1 ? "delivery" : "deliveries"}${supplier.lastDelivery ? `, the last on ${dayLabel(supplier.lastDelivery)}` : ""}`}
            </Text>
          </View>
          {supplier.deliveryCount > 0 ? <Text className="mt-stack font-body-semibold">Deliveries</Text> : null}
        </View>
      ) : null}
      {supplier && form ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Edit {supplier.name}</Text>
          <Text variant="caption" className="mt-inline">
            The supplier is told about the change by text and email. Deliveries stay linked.
          </Text>
          {FIELDS.map((field) => (
            <View key={field.key} className="mt-item">
              <Text variant="caption">{field.label}</Text>
              <Input
                accessibilityLabel={field.label}
                className="mt-inline"
                value={form[field.key]}
                keyboardType={field.keyboard ?? "default"}
                autoCapitalize={field.keyboard === "email-address" ? "none" : "words"}
                autoCorrect={false}
                onChangeText={(value) => setForm({ ...form, [field.key]: value })}
              />
            </View>
          ))}
          {problem ? (
            <Text accessibilityRole="alert" className="mt-item text-destructive">
              {problem}
            </Text>
          ) : null}
          <View className="mt-item flex-row gap-item">
            <Button variant="ghost" className="min-h-[48px] flex-1" disabled={busy} onPress={() => setForm(null)}>
              Cancel
            </Button>
            <Button className="min-h-[48px] flex-1" disabled={busy} onPress={() => void save()}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: "Supplier", headerBackTitle: "Suppliers" }} />
        <FlatList
          data={supplier && !form ? supplier.deliveries : []}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={header}
          ItemSeparatorComponent={Gap}
          ListFooterComponent={
            supplier && !form && supplier.deliveryCount > supplier.deliveries.length ? (
              <Text variant="caption" className="mt-item">
                The newest {supplier.deliveries.length} deliveries are listed; the total counts all {supplier.deliveryCount}.
              </Text>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            { paddingTop: space.margin, paddingBottom: insets.bottom + space.group, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin },
          ]}
          renderItem={({ item }) => <DeliveryRow delivery={item} />}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function DeliveryRow({ delivery }: { delivery: Delivery }) {
  return (
    <View accessible className="rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <Text className="flex-1 font-body-semibold">{dayLabel(delivery.date)}</Text>
        <Text style={{ fontVariant: ["tabular-nums"] }}>{kg(delivery.kilograms)}</Text>
      </View>
      <Text variant="caption">
        {[delivery.coffeeType, `${delivery.bags} bags`, delivery.batch ? `batch ${delivery.batch}` : null, delivery.status.replace(/_/g, " ")].filter(Boolean).join(", ")}
      </Text>
    </View>
  );
}
