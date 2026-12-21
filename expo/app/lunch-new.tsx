import { Redirect, Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  ApiError,
  createLunchList,
  getLunchDesk,
  listLunchStaff,
  type ListLunchStaffOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { dayLabel, ugx } from "@/lib/format";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { dayText } from "@/lib/leave-form";
import { parseShillings } from "@/lib/money-form";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Person = ListLunchStaffOutput["staff"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; staff: Person[] };
const digits = (phone: string) => phone.replace(/[^0-9]/g, "");
const validDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) &&
  new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;

export default function LunchNewScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  // Ticked people, by staff id, with the phone number the money goes to.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const [desk, staff] = await Promise.all([
        getLunchDesk(),
        listLunchStaff(),
      ]);
      setDate((current) => current || desk.today);
      setAmount((current) => current || String(desk.standard));
      setState({ kind: "ready", staff: staff.staff });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({
        kind: "error",
        message:
          error instanceof ApiError && error.status === 403
            ? "Only an Admin can make a lunch list."
            : failureWords(
                error,
                "open the lunch list form",
                "Lunch Allowances",
              ),
      });
    }
  }, [recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  const staff = state.kind === "ready" ? state.staff : null;
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (staff ?? []).filter(
      (person) =>
        !words ||
        `${person.name} ${person.department ?? ""}`
          .toLowerCase()
          .includes(words),
    );
  }, [staff, search]);
  const chosen = useMemo(
    () => (staff ?? []).filter((person) => person.id in picked),
    [staff, picked],
  );

  if (!ready) return <Redirect href="/" />;
  const each = parseShillings(amount);
  const total = each === null ? null : each * chosen.length;

  const missing = (): string | null => {
    if (!validDay(date)) return "Enter the lunch date as YYYY-MM-DD.";
    if (each === null || each < 500 || each > 100_000)
      return "The amount per person must be between UGX 500 and UGX 100,000.";
    if (chosen.length === 0) return "Tick at least one person.";
    const bad = chosen.find(
      (person) => digits(picked[person.id] ?? "").length < 9,
    );
    if (bad)
      return `${bad.name} has no valid phone number. Enter one or untick them.`;
    return null;
  };

  const press = async () => {
    if (busy) return;
    const gap = missing();
    if (gap) return setProblem(gap);
    if (!reviewing) {
      setProblem(null);
      return setReviewing(true);
    }
    if (each === null || total === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await createLunchList({
        date,
        amount: each,
        total,
        people: chosen.map((person) => ({
          employeeId: person.id,
          phone: picked[person.id] ?? "",
        })),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      if (!answer.ok) {
        setReviewing(false);
        return setProblem(answer.message);
      }
      success();
      toast.show({ message: answer.message, duration: 7000 });
      if (router.canGoBack()) router.back();
      else router.replace("/lunch");
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        "We could not tell whether the list was saved. Check the lunch lists before saving it again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = (person: Person) => {
    tick();
    setProblem(null);
    setPicked((current) => {
      const next = { ...current };
      if (person.id in next) delete next[person.id];
      else next[person.id] = person.phone;
      return next;
    });
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading the lunch list form"
          className="gap-item"
        >
          {[0, 1, 2, 3].map((i) => (
            <View key={i} className="min-h-[56px] rounded-card bg-muted" />
          ))}
        </View>
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load()}>
            Try again
          </Button>
        </View>
      ) : null}
      {staff && !reviewing ? (
        <View className="gap-item">
          <View className="flex-row gap-item">
            <View className="flex-1">
              <Text className="mb-stack font-body-medium">Lunch date</Text>
              <Input
                accessibilityLabel="Lunch date"
                placeholder="YYYY-MM-DD"
                keyboardType="number-pad"
                value={date}
                onChangeText={(value) => {
                  setProblem(null);
                  setDate(dayText(value));
                }}
              />
            </View>
            <View className="flex-1">
              <Text className="mb-stack font-body-medium">
                Each person gets
              </Text>
              <Input
                accessibilityLabel="Amount per person"
                placeholder="UGX"
                keyboardType="number-pad"
                inputMode="numeric"
                value={amount}
                onChangeText={(value) => {
                  setProblem(null);
                  setAmount(value);
                }}
              />
            </View>
          </View>
          <Input
            accessibilityLabel="Note"
            placeholder="Note (optional)"
            value={note}
            onChangeText={setNote}
          />
          <Text className="mt-stack font-body-semibold">
            Who gets lunch money?
          </Text>
          <Input
            accessibilityLabel="Find a person"
            placeholder="Name or department"
            autoCorrect={false}
            value={search}
            onChangeText={setSearch}
          />
          <View className="flex-row gap-item">
            <Button
              variant="tinted"
              className="flex-1"
              onPress={() => {
                setProblem(null);
                setPicked((current) => ({
                  ...Object.fromEntries(
                    shown.map((person) => [person.id, person.phone]),
                  ),
                  ...current,
                }));
              }}
            >
              Tick all shown
            </Button>
            <Button
              variant="tinted"
              className="flex-1"
              onPress={() => setPicked({})}
            >
              Clear
            </Button>
          </View>
        </View>
      ) : null}
      {staff && reviewing && each !== null && total !== null ? (
        <View>
          <Text variant="caption">Lunch for {dayLabel(date)}</Text>
          <Text
            className="mt-inline font-display text-foreground"
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{
              fontSize: 44,
              lineHeight: 54,
              fontVariant: ["tabular-nums"],
            }}
          >
            {ugx(total)}
          </Text>
          <Text variant="caption">
            {chosen.length} {chosen.length === 1 ? "person" : "people"} at{" "}
            {ugx(each)} each
          </Text>
          {note.trim() ? <Text className="mt-item">{note.trim()}</Text> : null}
          <Text className="mt-item">
            Saving counts as your Admin approval. The list then waits for a
            separate Finance person to release the money; nothing is paid yet.
          </Text>
          <Button
            variant="tinted"
            className="mt-item min-h-[48px]"
            onPress={() => setReviewing(false)}
          >
            Change something
          </Button>
          <Text className="mb-item mt-group font-body-semibold">
            People on this list
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: reviewing ? "Check the list" : "New lunch list",
          headerBackTitle: "Lists",
        }}
      />
      <FlatList
        data={reviewing ? chosen : shown}
        keyExtractor={(row) => row.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={header}
        ItemSeparatorComponent={Gap}
        ListEmptyComponent={
          staff && !reviewing ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">Nobody matches "{search.trim()}".</Text>
            </View>
          ) : undefined
        }
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderItem={({ item }) => {
          const on = item.id in picked;
          if (reviewing) {
            return (
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-medium">{item.name}</Text>
                <Text variant="caption">{picked[item.id]}</Text>
              </View>
            );
          }
          return (
            <View className="rounded-card bg-card">
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.name}
                aria-checked={on}
                onPress={() => toggle(item)}
                className="min-h-[56px] flex-row items-center gap-item p-inset active:opacity-70"
              >
                <SymbolView
                  {...symbolProps(on ? "checkmark.circle.fill" : "circle")}
                  size={24}
                  tintColor={on ? colors.primary : colors.mutedForeground}
                />
                <View className="flex-1">
                  <Text className="font-body-medium">{item.name}</Text>
                  <Text variant="caption">
                    {item.department ?? "No department"}
                  </Text>
                </View>
              </Pressable>
              {on ? (
                <View className="px-inset pb-inset">
                  <Input
                    accessibilityLabel={`Phone for ${item.name}`}
                    placeholder="Phone number"
                    keyboardType="phone-pad"
                    value={picked[item.id] ?? ""}
                    onChangeText={(value) => {
                      setProblem(null);
                      setPicked((current) => ({
                        ...current,
                        [item.id]: value,
                      }));
                    }}
                  />
                </View>
              ) : null}
            </View>
          );
        }}
      />
      {staff ? (
        <PinnedBar
          label={
            reviewing
              ? "Approve and send to Finance"
              : chosen.length > 0 && total !== null
                ? `Check the list · ${chosen.length} · ${ugx(total)}`
                : "Check the list"
          }
          busy={busy}
          problem={problem}
          onPress={() => void press()}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
