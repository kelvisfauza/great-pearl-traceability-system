import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  getMyPerDiem,
  submitMyPerDiem,
  type GetMyPerDiemOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Request = GetMyPerDiemOutput["requests"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; requests: Request[] };

export default function PerDiemScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [number, setNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", requests: (await getMyPerDiem()).requests });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load your per diem requests",
              "Per Diem",
            ),
          });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;

  const send = async () => {
    if (busy) return;
    if (!number.trim())
      return setProblem("Enter the number printed on your per diem form.");
    setBusy(true);
    setProblem(null);
    setNotice(null);
    try {
      const answer = await submitMyPerDiem({ number: number.trim() });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
      setNumber("");
      await load(true);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        `${failureWords(error, "send your per diem form", "Per Diem")} Check the list below before sending it again.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const requests = state.kind === "ready" ? state.requests : null;
  const header = (
    <View>
      <BrandBanner>
        <Text className="text-sm text-brand-gold">Per diem</Text>
        <Text
          className="mt-inline font-display text-brand-cream"
          style={{ fontSize: 28, lineHeight: 36 }}
        >
          Hand in your form
        </Text>
        <Text
          className="mt-stack text-sm text-brand-cream/80"
          style={{ maxWidth: 230 }}
        >
          Print the per diem form on the website, then enter its number here.
          Admin approves it and Finance pays your wallet.
        </Text>
      </BrandBanner>
      <View className="mt-item rounded-card bg-card p-inset">
        <Text className="font-body-semibold">Printed form number</Text>
        <Input
          accessibilityLabel="Printed form number"
          className="mt-stack"
          placeholder="PD-…"
          autoCapitalize="characters"
          autoCorrect={false}
          value={number}
          onChangeText={(value) => {
            setProblem(null);
            setNumber(value);
          }}
        />
        {problem ? (
          <Text accessibilityRole="alert" className="mt-item text-destructive">
            {problem}
          </Text>
        ) : null}
        {notice ? <Text className="mt-item">{notice}</Text> : null}
        <Button
          className="mt-item min-h-[48px]"
          disabled={busy}
          onPress={() => void send()}
        >
          {busy ? "Sending…" : "Send per diem request"}
        </Button>
      </View>
      <Text className="mb-item mt-group font-body-semibold">
        Your per diem forms
      </Text>
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading your per diem forms"
          className="gap-item"
        >
          {[0, 1].map((i) => (
            <View key={i} className="min-h-[84px] rounded-card bg-muted" />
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
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: "Per Diem",
            headerBackTitle: "Back",
          }}
        />
        <FlatList
          data={requests ?? []}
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
          ListEmptyComponent={
            requests ? (
              <View className="rounded-card bg-card p-inset">
                <Text variant="caption">
                  You have no per diem forms yet. A form you print on the
                  website appears here with its number.
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => (
            <View
              accessible
              accessibilityLabel={`${item.number}, ${ugx(item.amount)}, ${item.state}`}
              className="rounded-card bg-card p-inset"
            >
              <View className="flex-row items-start gap-item">
                <Text className="flex-1 font-body-semibold">{item.number}</Text>
                <Text
                  variant="caption"
                  className={
                    item.waiting || item.draft ? "text-foreground" : undefined
                  }
                >
                  {item.state}
                </Text>
              </View>
              <Text variant="caption" className="mt-inline">
                {item.destination ? `${item.destination} · ` : ""}
                {ugx(item.amount)}
              </Text>
              {item.draft ? (
                <Button
                  variant="tinted"
                  className="mt-item self-start"
                  accessibilityLabel={`Use number ${item.number}`}
                  onPress={() => {
                    setNotice(null);
                    setProblem(null);
                    setNumber(item.number);
                  }}
                >
                  Use this number
                </Button>
              ) : null}
              {item.rejection ? (
                <Text className="mt-stack text-destructive">
                  {item.rejection}
                </Text>
              ) : null}
            </View>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[12px]" />;
}
