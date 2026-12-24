import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native/Toggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import { getSettingsControl, saveSettingsControl, type GetSettingsControlOutput } from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { ugandaDateTime } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { answerProblem, draftFrom, formChanges, knownKind, slideItem, slideParts, type Answer, type Draft } from "@/lib/settings-form";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

type Control = GetSettingsControlOutput;
type Field = Control["sections"][number]["fields"][number];
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; control: Control };

/** One System Settings control: its questions with the saved answers, a review of what changes, then the save. */
export default function SettingsControlScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { phase, retry: recheckSession } = useStaffSession();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [draft, setDraft] = useState<Draft>({});
  const [reviewing, setReviewing] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const show = useCallback((control: Control) => {
    setState({ kind: "ready", control });
    setDraft(draftFrom(control.values));
    setReviewing(false);
    setWarning(null);
  }, []);

  const load = useCallback(
    async (quiet: boolean) => {
      if (!id) return setState({ kind: "error", message: "This control could not be opened." });
      if (!quiet) setState({ kind: "loading" });
      try {
        show(await getSettingsControl({ id }));
        setProblem(null);
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        setState({ kind: "error", message: failureWords(error, "load this control", "System Settings") });
      }
    },
    [id, recheckSession, show],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  const control = state.kind === "ready" ? state.control : null;
  const saved = useMemo(() => (control ? draftFrom(control.values) : {}), [control]);
  const fields = useMemo(() => (control ? control.sections.flatMap((section) => section.fields) : []), [control]);
  const pending = useMemo(() => formChanges(fields, saved, draft), [fields, saved, draft]);

  if (!ready) return <Redirect href="/" />;

  const set = (key: string, answer: Answer) => {
    setDone(null);
    setProblem(null);
    setDraft((now) => ({ ...now, [key]: answer }));
  };

  const press = async () => {
    if (busy || !control) return;
    setProblem(null);
    if (pending.problem) return setProblem(pending.problem);
    if (!reviewing) return setReviewing(true);
    setBusy(true);
    try {
      const answer = await saveSettingsControl({ id: control.id, seen: control.seen, values: pending.send, ...(warning ? { agreed: true } : {}) });
      if (answer.needsAgreement) return setWarning(answer.message);
      show(answer.control);
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(`${failureWords(error, "save this", "System Settings")} Pull down to see whether it was saved.`);
    } finally {
      setBusy(false);
    }
  };

  const changed = pending.changes.length > 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ headerShown: true, title: control?.title ?? "Settings", headerBackTitle: "Settings" }} />
        <ScrollView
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
          contentContainerStyle={[readable, { padding: space.margin, paddingLeft: insets.left + space.margin, paddingRight: insets.right + space.margin, paddingBottom: space.group }]}
        >
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading this control" className="gap-item">
              <View className="min-h-[96px] rounded-card bg-muted" />
              <View className="min-h-[220px] rounded-card bg-muted" />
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
          {control ? (
            <View className="gap-item">
              <View>
                <Text>{control.intro}</Text>
                {control.savedAt ? (
                  <Text variant="caption" className="mt-inline">
                    {`Last saved ${ugandaDateTime(control.savedAt)}${control.savedBy ? ` by ${control.savedBy}` : ""}`}
                  </Text>
                ) : null}
              </View>
              {done ? (
                <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">{done}</Text>
                </View>
              ) : null}
              {reviewing ? (
                <View className="rounded-card bg-card p-inset">
                  <Text variant="caption">Check before you confirm</Text>
                  {pending.changes.map((change) => (
                    <View key={change.label} className="mt-stack">
                      <Text className="font-body-semibold">{change.label}</Text>
                      <Text variant="caption">{`${change.from} → ${change.to}`}</Text>
                    </View>
                  ))}
                  {warning ? (
                    <Text accessibilityRole="alert" className="mt-item text-destructive">
                      {warning}
                    </Text>
                  ) : null}
                  <Button
                    variant="ghost"
                    className="mt-item min-h-[48px]"
                    disabled={busy}
                    onPress={() => {
                      setReviewing(false);
                      setWarning(null);
                    }}
                  >
                    Change
                  </Button>
                </View>
              ) : (
                control.sections.map((section) => (
                  <View key={section.title} className="rounded-card bg-card p-inset">
                    <Text className="font-body-semibold">{section.title}</Text>
                    {section.intro ? (
                      <Text variant="caption" className="mt-inline">
                        {section.intro}
                      </Text>
                    ) : null}
                    <View className="mt-stack gap-item">
                      {section.fields.map((field) => (
                        <FieldRow key={field.key} field={field} answer={draft[field.key]} onChange={(answer) => set(field.key, answer)} />
                      ))}
                    </View>
                  </View>
                ))
              )}
              {control.note && !reviewing ? <Text variant="caption">{control.note}</Text> : null}
              {changed && !reviewing ? (
                <Button variant="ghost" className="min-h-[48px]" onPress={() => setDraft(saved)}>
                  Undo my changes
                </Button>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
        {control ? (
          <PinnedBar
            label={reviewing ? (warning ? "I understand, save" : "Confirm and save") : changed ? `Review ${pending.changes.length} ${pending.changes.length === 1 ? "change" : "changes"}` : "Nothing changed"}
            busy={busy}
            disabled={!changed}
            problem={problem}
            onPress={() => void press()}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

function FieldRow({ field, answer, onChange }: { field: Field; answer: Answer | undefined; onChange: (answer: Answer) => void }) {
  if (!knownKind(field.kind) || !answer) {
    return (
      <View>
        <Text className="font-body-medium">{field.label}</Text>
        <Text variant="caption">This one is changed on the website. Update the app to change it here.</Text>
      </View>
    );
  }
  if (field.kind === "switch") {
    return <Toggle label={field.label} {...(field.help ? { detail: field.help } : {})} value={answer.on === true} onChange={(on) => onChange({ on })} />;
  }
  if (field.kind === "lines" || field.kind === "notes") return <ItemsField field={field} items={answer.items ?? []} onChange={(items) => onChange({ items })} />;
  const wrong = answerProblem(field, answer);
  const number = field.kind === "number";
  return (
    <View>
      <Text className="font-body-medium">{field.unit ? `${field.label} (${field.unit})` : field.label}</Text>
      <Input
        accessibilityLabel={field.label}
        className="mt-inline"
        value={answer.text ?? ""}
        onChangeText={(text) => onChange({ text })}
        keyboardType={number ? (field.whole ? "number-pad" : "decimal-pad") : field.kind === "time" ? "numbers-and-punctuation" : "default"}
        autoCapitalize={field.kind === "text" ? "sentences" : "none"}
        autoCorrect={false}
        maxLength={number ? 12 : field.kind === "time" ? 5 : (field.maxLength ?? 200)}
      />
      {wrong ? (
        <Text variant="caption" className="mt-inline text-destructive">
          {wrong}
        </Text>
      ) : field.help ? (
        <Text variant="caption" className="mt-inline">
          {field.help}
        </Text>
      ) : null}
    </View>
  );
}

function ItemsField({ field, items, onChange }: { field: Field; items: string[]; onChange: (items: string[]) => void }) {
  const notes = field.kind === "notes";
  const full = field.maxItems !== null && items.length >= field.maxItems;
  const replace = (index: number, item: string) => onChange(items.map((old, i) => (i === index ? item : old)));
  return (
    <View className="gap-stack">
      {field.help ? <Text variant="caption">{field.help}</Text> : null}
      {items.length === 0 ? <Text variant="caption">{notes ? "No announcement slides yet." : "Nothing is scrolling yet."}</Text> : null}
      {items.map((item, index) => {
        const slide = slideParts(item);
        const name = notes ? `Slide ${index + 1}` : `Line ${index + 1}`;
        return (
          <View key={index} className="gap-inline rounded-control bg-background p-3">
            {notes ? (
              <>
                <Input accessibilityLabel={`${name} heading`} placeholder="Heading" value={slide.title} onChangeText={(title) => replace(index, slideItem(title, slide.body))} maxLength={120} />
                <Input accessibilityLabel={`${name} message`} placeholder="Message" value={slide.body} onChangeText={(body) => replace(index, slideItem(slide.title, body))} multiline maxLength={field.maxLength ?? 600} className="min-h-[88px]" style={{ textAlignVertical: "top" }} />
              </>
            ) : (
              <Input accessibilityLabel={name} placeholder="Words to scroll" value={item} onChangeText={(text) => replace(index, text.replace(/\n/g, " "))} maxLength={field.maxLength ?? 160} />
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name.toLowerCase()}`} onPress={() => onChange(items.filter((_, i) => i !== index))} className="min-h-[44px] items-start justify-center active:opacity-60">
              <Text className="font-body-medium text-destructive">Remove</Text>
            </Pressable>
          </View>
        );
      })}
      <Button variant="tinted" className="min-h-[48px]" disabled={full} onPress={() => onChange([...items, notes ? slideItem("", "") : ""])}>
        {notes ? "Add a slide" : "Add a line"}
      </Button>
    </View>
  );
}
