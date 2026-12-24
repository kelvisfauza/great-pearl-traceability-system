import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

import type { ChatMessage } from "./MessageBubble";

/** The reactions a message can be given; the server accepts these and no others. */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

/** What opens when a message is held: a reaction, reply, or delete for yourself or for everyone. */
export function MessageActions({
  message,
  onClose,
  onReact,
  onReply,
  onDelete,
}: {
  message: ChatMessage | null;
  onClose: () => void;
  onReact: (message: ChatMessage, emoji: string | null) => void;
  onReply: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage, scope: "me" | "everyone") => void;
}) {
  const insets = useSafeAreaInsets();
  // Deleting cannot be undone, so it is a second step that says who the message goes away for.
  const [deleting, setDeleting] = useState(false);
  useEffect(() => setDeleting(false), [message?.id]);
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
              {deleting ? (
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
