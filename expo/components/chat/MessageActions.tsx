import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

import type { ChatMessage } from "./MessageBubble";

/** The reactions a message can be given; the server accepts these and no others. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

/** Why a message can be reported; the server accepts these and no others. */
export const REPORT_REASONS = [
  { key: "abusive", label: "Abusive or insulting" },
  { key: "harassment", label: "Harassment or threats" },
  { key: "inappropriate", label: "Inappropriate content" },
  { key: "spam", label: "Spam or scam" },
  { key: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["key"];

/** What opens when a message is held: a reaction, reply, delete, and for someone else's message, report it or block its sender. */
export function MessageActions({
  message,
  onClose,
  onReact,
  onReply,
  onDelete,
  onReport,
  onBlock,
}: {
  message: ChatMessage | null;
  onClose: () => void;
  onReact: (message: ChatMessage, emoji: string | null) => void;
  onReply: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage, scope: "me" | "everyone") => void;
  onReport: (message: ChatMessage, reason: ReportReason) => void;
  onBlock: (message: ChatMessage) => void;
}) {
  const insets = useSafeAreaInsets();
  // Deleting cannot be undone, so it is a second step that says who the message goes away for.
  const [deleting, setDeleting] = useState(false);
  // Reporting asks why; blocking says what it does before it happens.
  const [step, setStep] = useState<"menu" | "report" | "block">("menu");
  useEffect(() => {
    setDeleting(false);
    setStep("menu");
  }, [message?.id]);
  const theirs = !!message && !message.mine && !message.note && !!message.senderId;
  const mineNow = message?.reactions?.find((entry) => entry.mine)?.emoji ?? null;
  const said = message ? (message.attachment?.audio ? "Voice message" : message.attachment?.image ? "Photo" : message.attachment ? message.attachment.name : message.text) : "";

  return (
    <Modal transparent visible={!!message} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} className="bg-foreground/50" style={StyleSheet.absoluteFill} />
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end" }}>
        {message ? (
          <View
            className="bg-card"
            style={{ borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: space.inset, paddingBottom: insets.bottom + space.inset, paddingLeft: insets.left + space.inset, paddingRight: insets.right + space.inset }}
          >
            <View style={readable}>
              <Text numberOfLines={2} variant="caption" className="mb-item">
                {message.mine ? "You" : message.sender}: {said}
              </Text>
              {step === "report" && message ? (
                <>
                  <Text className="mb-stack font-body-semibold">Why are you reporting this message?</Text>
                  {REPORT_REASONS.map((reason) => (
                    <Row key={reason.key} label={reason.label} onPress={() => onReport(message, reason.key)} />
                  ))}
                  <Row label="Cancel" onPress={() => setStep("menu")} />
                </>
              ) : step === "block" && message ? (
                <>
                  <Text className="mb-stack font-body-semibold">Block {message.sender}?</Text>
                  <Text variant="caption" className="mb-stack">
                    Their messages leave your view in every chat, and you and they cannot call each other. They are not told. You can unblock them in the chat's details.
                  </Text>
                  <Row label={`Block ${message.sender}`} danger onPress={() => onBlock(message)} />
                  <Row label="Cancel" onPress={() => setStep("menu")} />
                </>
              ) : deleting ? (
                <>
                  <Text className="mb-stack font-body-semibold">Delete this message?</Text>
                  <Row label="Delete for me" detail="It stays for the others in this chat." danger onPress={() => onDelete(message, "me")} />
                  {message.mine ? <Row label="Delete for everyone" detail="It is removed for everybody and cannot be brought back." danger onPress={() => onDelete(message, "everyone")} /> : null}
                  <Row label="Cancel" onPress={() => setDeleting(false)} />
                </>
              ) : (
                <>
                  <View accessibilityLabel="Reactions" className="mb-stack flex-row justify-between">
                    {REACTIONS.map((emoji) => (
                      <Pressable
                        key={emoji}
                        accessibilityRole="button"
                        accessibilityLabel={mineNow === emoji ? `Remove ${emoji} reaction` : `React with ${emoji}`}
                        accessibilityState={{ selected: mineNow === emoji }}
                        onPress={() => onReact(message, mineNow === emoji ? null : emoji)}
                        className={`min-h-[48px] min-w-[48px] items-center justify-center rounded-full active:opacity-60 ${mineNow === emoji ? "bg-primary" : "bg-muted"}`}
                      >
                        <Text style={{ fontSize: 26, lineHeight: 34 }}>{emoji}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Row label="Reply" onPress={() => onReply(message)} />
                  <Row label="Delete" danger onPress={() => setDeleting(true)} />
                  {theirs ? <Row label="Report message" detail="Send it to the administrators to review." danger onPress={() => setStep("report")} /> : null}
                  {theirs ? <Row label={`Block ${message.sender}`} danger onPress={() => setStep("block")} /> : null}
                  <Row label="Cancel" onPress={onClose} />
                </>
              )}
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function Row({ label, detail, danger = false, onPress }: { label: string; detail?: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-[48px] justify-center border-t-hairline border-border py-stack active:opacity-60">
      <Text className={danger ? "font-body-semibold text-destructive" : "font-body-semibold"}>{label}</Text>
      {detail ? <Text variant="caption">{detail}</Text> : null}
    </Pressable>
  );
}
