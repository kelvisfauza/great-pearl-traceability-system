import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  attachScan,
  getScans,
  openScan,
  startScan,
  type GetScansOutput,
} from "@/lib/api.gen";
import { pickPdf, pickPhoto, takePhoto, type PickResult } from "@/lib/attach";
import { uploadFile } from "@/lib/attach-types";
import { failureWords, signedOut } from "@/lib/failure";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Target = "clearance" | "monitoring" | "report" | "sale";
const TARGETS: readonly string[] = [
  "clearance",
  "monitoring",
  "report",
  "sale",
];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; desk: GetScansOutput };

export default function DocumentsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ target?: string; id?: string }>();
  const target = TARGETS.includes(params.target ?? "")
    ? (params.target as Target)
    : null;
  const id = params.id ?? "";
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const ready = phase.kind === "ready";
  const area = target === "sale" ? "Sales & Marketing" : "Dispatch";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!target || !id)
        return setState({
          kind: "error",
          message: "This record could not be opened.",
        });
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({ kind: "ready", desk: await getScans({ target, id }) });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(error, "load this record's documents", area),
          });
      }
    },
    [area, id, recheckSession, target],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const desk = state.kind === "ready" ? state.desk : null;

  const add = async (pick: () => Promise<PickResult>, label: string) => {
    if (busy || !target) return;
    setProblem(null);
    setNotice(null);
    const chosen = await pick().catch((): PickResult => ({ kind: "failed" }));
    if (chosen.kind === "cancelled") return;
    if (chosen.kind === "unavailable")
      return setProblem(
        "Scanning needs the newest version of the app. Update the app and try again.",
      );
    if (chosen.kind === "denied")
      return setProblem(
        "The app is not allowed to use the camera. Allow it in your phone's settings, or choose a photo instead.",
      );
    if (chosen.kind === "failed")
      return setProblem("We could not read that file. Try again.");
    const file = chosen.file;
    setBusy(label);
    try {
      const started = await startScan({
        target,
        id,
        name: file.name,
        mime: file.mime,
        bytes: file.bytes,
      });
      if (!started.ok || !started.uploadUrl || !started.path)
        return setProblem(started.message);
      if (!(await uploadFile(started.uploadUrl, file)))
        return setProblem(
          "The document did not upload. Check your connection and scan it again.",
        );
      const answer = await attachScan({
        target,
        id,
        path: started.path,
        name: file.name,
      });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setNotice(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        "We could not tell whether the document was attached. Check the list below before scanning it again.",
      );
    } finally {
      setBusy(null);
      await load(true);
    }
  };

  const open = async (index: number) => {
    if (!target) return;
    setProblem(null);
    try {
      const { url } = await openScan({ target, id, index });
      if (!url)
        return setProblem(
          "Your account cannot open this document, or it is no longer there.",
        );
      await Linking.openURL(url);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        "We could not open this document. Check your connection and try again.",
      );
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View accessibilityLabel="Loading documents" className="gap-item">
          {[0, 1].map((i) => (
            <View key={i} className="min-h-[96px] rounded-card bg-muted" />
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
      {desk ? (
        <View>
          <BrandBanner>
            <Text className="text-sm text-brand-gold">Documents</Text>
            <Text
              className="mt-inline font-display text-brand-cream"
              style={{ fontSize: 26, lineHeight: 34, maxWidth: 240 }}
            >
              {desk.title}
            </Text>
            <Text
              className="mt-stack text-sm text-brand-cream/80"
              style={{ maxWidth: 220 }}
            >
              {desk.detail}
            </Text>
          </BrandBanner>
          {desk.canAdd ? (
            <View className="mt-item rounded-card bg-card p-inset">
              <Text className="font-body-semibold">
                Scan a document into the system
              </Text>
              <Text variant="caption" className="mt-inline">
                Lay the paper flat in good light so every word can be read.
                Photos and PDFs up to 10 MB.
              </Text>
              <Button
                className="mt-item min-h-[48px]"
                disabled={busy !== null}
                onPress={() => void add(takePhoto, "camera")}
              >
                {busy === "camera" ? "Saving…" : "Take a photo"}
              </Button>
              <View className="mt-stack flex-row gap-stack">
                <Button
                  variant="tinted"
                  className="min-h-[48px] flex-1"
                  disabled={busy !== null}
                  onPress={() => void add(pickPhoto, "photo")}
                >
                  {busy === "photo" ? "Saving…" : "Choose a photo"}
                </Button>
                <Button
                  variant="tinted"
                  className="min-h-[48px] flex-1"
                  disabled={busy !== null}
                  onPress={() => void add(pickPdf, "pdf")}
                >
                  {busy === "pdf" ? "Saving…" : "Choose a PDF"}
                </Button>
              </View>
            </View>
          ) : null}
          {desk.note ? <Text className="mt-item">{desk.note}</Text> : null}
          {problem ? (
            <Text
              accessibilityRole="alert"
              className="mt-item text-destructive"
            >
              {problem}
            </Text>
          ) : null}
          {notice ? <Text className="mt-item">{notice}</Text> : null}
          <Text className="mb-item mt-group font-body-semibold">
            Attached documents
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Documents",
          headerBackTitle: "Back",
        }}
      />
      <FlatList
        data={desk?.files.map((file, index) => ({ ...file, index })) ?? []}
        keyExtractor={(row) => String(row.index)}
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
          desk ? (
            <View className="rounded-card bg-card p-inset">
              <Text variant="caption">
                Nothing is attached yet. A document you scan appears here.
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.name}`}
            onPress={() => void open(item.index)}
            className="min-h-[56px] flex-row items-center gap-item rounded-card bg-card p-inset active:opacity-70"
          >
            <SymbolView
              {...symbolProps("doc.text")}
              size={22}
              tintColor={colors.primary}
            />
            <Text className="flex-1 font-body-medium">{item.name}</Text>
            <Text variant="caption">Open</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
