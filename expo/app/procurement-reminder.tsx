import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, sendSupplierReminder } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { markReminderSent } from "@/lib/reminders-sent";
import { useStaffSession } from "@/lib/staff-session";
import { space, useThemeColors } from "@/lib/theme";

const MOST = 900;

export default function ProcurementReminderScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const params = useLocalSearchParams<{ followUpId?: string; supplierId?: string; name?: string; phone?: string; message?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // The bar pinned to the bottom: alerts and confirmations rise above it instead of covering its button.
  const [barHeight, setBarHeight] = useState(space.item + 52 + space.item);
  useToastClearance(barHeight);
  const colors = useThemeColors();
  const toast = useToast();
  const [message, setMessage] = useState(params.message ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (phase.kind !== "ready") return <Redirect href="/" />;
  const { supplierId, followUpId } = params;
  if (!supplierId) return <Redirect href="/procurement" />;
  const name = params.name || "the supplier";

  const send = async () => {
    if (busy) return;
    const text = message.trim();
    if (!text) return setProblem("Type the message to send.");
    if (text.length > MOST) return setProblem(`Keep the message under ${MOST} characters.`);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await sendSupplierReminder({ supplierId, message: text });
      // Not sent: say why, and keep what was typed.
      if (!answer.ok) return setProblem(answer.message);
      if (followUpId) markReminderSent(followUpId);
      success();
      toast.show({ message: answer.message, duration: 6000 });
      if (router.canGoBack()) router.back();
      else router.replace("/procurement");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return void recheckSession();
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Your account does not have access to Procurement."
          : error instanceof ApiError && error.status === 404
            ? "That supplier is no longer registered."
            : "We could not tell whether the text was sent. Wait a moment before trying again, so the supplier is not texted twice.",
      );
    } finally {
      setBusy(false);
    }
  };

  const length = message.trim().length;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: true, title: "Send reminder", headerBackTitle: "Back" }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <View className="rounded-card bg-card p-inset">
          <Text className="font-body-semibold">To {name}</Text>
          <Text variant="caption" className="mt-inline">
            {params.phone ? `${params.phone}. ` : ""}The text goes to the number saved on the supplier's profile.
          </Text>
        </View>
        <Text className="mb-stack mt-group font-body-medium">Message</Text>
        <Input
          accessibilityLabel="Message"
          placeholder="Type the message to send"
          multiline
          className="min-h-[200px]"
          style={{ textAlignVertical: "top" }}
          value={message}
          onChangeText={(text) => {
            setMessage(text);
            setProblem(null);
          }}
        />
        <Text variant="caption" className="mt-stack">
          {length} characters, sent as {Math.max(1, Math.ceil(length / 160))}{" "}
          {Math.ceil(length / 160) > 1 ? "texts" : "text"}
        </Text>
        <Text variant="caption" className="mt-group">
          Read the message before sending. The same wording to the same number is not sent twice within 20 hours.
        </Text>
      </ScrollView>
      <View
        onLayout={(event) => setBarHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
        className="border-t-hairline border-border bg-background"
        style={{
          paddingTop: space.item,
          paddingBottom: insets.bottom + space.item,
          paddingLeft: insets.left + space.margin,
          paddingRight: insets.right + space.margin,
        }}
      >
        <View style={readable}>
          {problem ? (
            <Text accessibilityRole="alert" className="mb-item text-destructive">
              {problem}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send text"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={() => void send()}
            className="min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90"
          >
            {busy ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : (
              <Text className="font-body-semibold text-primary-foreground">Send text</Text>
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
