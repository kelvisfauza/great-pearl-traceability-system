import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Text } from "@/components/ui/Text";
import { getChatAttachment, type GetChatThreadOutput } from "@/lib/api.gen";
import { fileSize } from "@/lib/attach-types";
import { chatTime } from "@/lib/call-signal";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { stopVoice, toggleVoice, voiceClock, voiceIsLoaded, type VoiceState } from "@/lib/voice";

export type ChatMessage = GetChatThreadOutput["messages"][number] & { sending?: boolean };

// Links to opened photos and voice notes last an hour; they are kept while the app is open so each is asked for once.
const links = new Map<string, string>();
export async function attachmentLink(messageId: string): Promise<string | null> {
  const known = links.get(messageId);
  if (known) return known;
  const { url } = await getChatAttachment({ messageId });
  if (url) links.set(messageId, url);
  return url;
}

const SENT = symbolProps("checkmark", { android: "done" });
const READ = symbolProps("checkmark.circle.fill", { android: "done_all" });
const REPLY = symbolProps("arrowshape.turn.up.left.fill", { android: "reply" });
const PLAY = symbolProps("play.fill", { android: "play_arrow" });
const PAUSE = symbolProps("pause.fill", { android: "pause" });

// How far a message travels when swiped, and how far before letting go replies to it.
const SWIPE_LIMIT = 72;
const SWIPE_REPLY = 52;

/** Swiping a message to the left answers it; the row springs back when let go. */
function SwipeToReply({ enabled, onReply, children }: { enabled: boolean; onReply: () => void; children: ReactNode }) {
  const colors = useThemeColors();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const pan = usePanGesture({
    enabled,
    // Only a sideways pull to the left starts it, so scrolling the chat and the back swipe are left alone.
    activeOffsetX: -16,
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      x.value = Math.max(-SWIPE_LIMIT, Math.min(0, event.translationX * 0.8));
      const far = x.value <= -SWIPE_REPLY;
      if (far && !armed.value) scheduleOnRN(tick);
      armed.value = far;
    },
    onDeactivate: () => {
      if (armed.value) scheduleOnRN(onReply);
      armed.value = false;
      x.value = withSpring(0, { damping: 22, stiffness: 240 });
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const hint = useAnimatedStyle(() => ({ opacity: Math.min(1, -x.value / SWIPE_REPLY) }));
  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", right: 8, top: 0, bottom: 0, justifyContent: "center" }, hint]}
        >
          <SymbolView {...REPLY} size={22} tintColor={colors.primary} />
        </Animated.View>
        <Animated.View style={moved}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

/**
 * One message in a conversation. Swipe it left to reply; press and hold it for reactions, reply and delete.
 * Screen readers reach the same through its actions.
 */
export function MessageBubble({
  message,
  group,
  onOpen,
  onReply,
  onActions,
  onProblem,
}: {
  message: ChatMessage;
  group: boolean;
  onOpen: (messageId: string) => Promise<unknown>;
  onReply: (message: ChatMessage) => void;
  onActions: (message: ChatMessage) => void;
  onProblem: (words: string) => void;
}) {
  const colors = useThemeColors();
  if (message.note) {
    return (
      <View className="items-center py-inline">
        <View className="rounded-full bg-muted px-3 py-1">
          <Text variant="caption" className="text-xs">
            {message.text}, {chatTime(message.at)}
          </Text>
        </View>
      </View>
    );
  }
  const mine = message.mine;
  const ink = mine ? "text-primary-foreground" : "text-foreground";
  const attachment = message.attachment ?? null;
  const reactions = message.reactions ?? [];
  const usable = !message.sending;
  const hold = usable ? () => onActions(message) : undefined;
  const said = attachment?.audio ? "Voice message" : attachment?.image ? "Photo" : attachment ? attachment.name : message.text;

  return (
    <SwipeToReply enabled={usable} onReply={() => onReply(message)}>
      <View className={mine ? "items-end" : "items-start"}>
        <Pressable
          accessibilityLabel={`${mine ? "You" : message.sender}: ${said}`}
          accessibilityHint={usable ? "Hold for reactions, reply, delete, report and block" : undefined}
          accessibilityActions={usable ? [{ name: "reply", label: "Reply" }, { name: "more", label: "Reactions, delete, report and block" }] : []}
          onAccessibilityAction={(event) => (event.nativeEvent.actionName === "reply" ? onReply(message) : onActions(message))}
          onLongPress={hold}
          delayLongPress={320}
          className={`max-w-[84%] rounded-card px-3 py-2 active:opacity-90 ${mine ? "rounded-br-[4px] bg-primary" : "rounded-bl-[4px] bg-card"}`}
        >
          {group && !mine ? (
            <Text className="mb-inline text-xs font-body-semibold text-primary">{message.sender}</Text>
          ) : null}
          {message.replyTo ? (
            <View
              className={`mb-inline rounded-[8px] border-l-[3px] px-2 py-1 ${mine ? "border-primary-foreground bg-primary-foreground/15" : "border-primary bg-muted"}`}
            >
              <Text numberOfLines={1} className={`text-xs font-body-semibold ${mine ? "text-primary-foreground" : "text-primary"}`}>
                {message.replyTo.sender}
              </Text>
              <Text numberOfLines={2} className={`text-xs ${ink} opacity-80`}>
                {message.replyTo.text}
              </Text>
            </View>
          ) : null}
          {attachment?.audio ? (
            <VoiceNote messageId={message.id} seconds={attachment.seconds ?? null} mine={mine} disabled={!usable} onLongPress={hold} onProblem={onProblem} />
          ) : attachment?.image ? (
            <Photo messageId={message.id} name={attachment.name} onOpen={onOpen} onLongPress={hold} />
          ) : attachment ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${attachment.name}`}
              onPress={() => void onOpen(message.id)}
              onLongPress={hold}
              className="min-h-[44px] flex-row items-center gap-stack active:opacity-70"
            >
              <SymbolView {...symbolProps("doc.text")} size={26} tintColor={mine ? colors.primaryForeground : colors.primary} />
              <View className="shrink">
                <Text className={`font-body-semibold ${ink}`}>{attachment.name}</Text>
                <Text className={`text-xs ${ink} opacity-80`}>
                  {[fileSize(attachment.size), "Tap to open"].filter(Boolean).join(", ")}
                </Text>
              </View>
            </Pressable>
          ) : (
            <Text className={ink}>{message.text}</Text>
          )}
          <View className="mt-[2px] flex-row items-center justify-end gap-[4px]">
            <Text className={`text-[11px] ${ink} opacity-70`}>{message.sending ? "Sending" : chatTime(message.at)}</Text>
            {mine && !message.sending ? (
              <View accessibilityLabel={message.read ? "Read" : "Sent"}>
                <SymbolView {...(message.read ? READ : SENT)} size={14} tintColor={colors.primaryForeground} />
              </View>
            ) : null}
          </View>
        </Pressable>
        {reactions.length > 0 ? (
          <View
            accessibilityLabel={`Reactions: ${reactions.map((entry) => `${entry.emoji} ${entry.count}`).join(", ")}`}
            className="-mt-[6px] mb-[2px] flex-row gap-[4px] px-2"
          >
            {reactions.map((entry) => (
              <View
                key={entry.emoji}
                className={`flex-row items-center rounded-full border-hairline px-2 py-[2px] ${entry.mine ? "border-primary bg-muted" : "border-border bg-card"}`}
              >
                <Text style={{ fontSize: 14, lineHeight: 20 }}>{entry.emoji}</Text>
                {entry.count > 1 ? <Text className="ml-[3px] text-xs font-body-semibold">{entry.count}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </SwipeToReply>
  );
}

function VoiceNote({
  messageId,
  seconds,
  mine,
  disabled,
  onLongPress,
  onProblem,
}: {
  messageId: string;
  seconds: number | null;
  mine: boolean;
  disabled: boolean;
  onLongPress: (() => void) | undefined;
  onProblem: (words: string) => void;
}) {
  const colors = useThemeColors();
  const [state, setState] = useState<VoiceState>({ playing: false, position: 0, duration: 0 });
  const [busy, setBusy] = useState(false);
  // A note still playing when its bubble leaves the screen (the chat closed, the message deleted) is stopped.
  useEffect(() => () => (voiceIsLoaded(messageId) ? stopVoice() : undefined), [messageId]);

  const length = state.duration > 0 ? state.duration : (seconds ?? 0);
  const played = length > 0 ? Math.min(1, state.position / length) : 0;
  const front = mine ? colors.primaryForeground : colors.primary;
  const press = async () => {
    if (busy) return;
    setBusy(true);
    const result = await toggleVoice(messageId, () => attachmentLink(messageId), setState);
    setBusy(false);
    if (result === "unavailable") onProblem("Listening to a voice note needs the newest version of the app. Update the app and try again.");
    else if (result === "missing") onProblem("This voice note is no longer available.");
    else if (result === "failed") onProblem("We could not play this voice note. Check your connection and try again.");
  };
  return (
    <View className="min-w-[200px] flex-row items-center gap-stack">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state.playing ? "Pause voice message" : "Play voice message"}
        disabled={disabled}
        onPress={() => void press()}
        onLongPress={onLongPress}
        className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:opacity-70 ${mine ? "bg-primary-foreground/20" : "bg-muted"}`}
      >
        {busy ? <ActivityIndicator color={front} /> : <SymbolView {...(state.playing ? PAUSE : PLAY)} size={22} tintColor={front} />}
      </Pressable>
      <View className="flex-1">
        <View className={`h-[4px] overflow-hidden rounded-full ${mine ? "bg-primary-foreground/30" : "bg-border"}`}>
          <View style={{ width: `${played * 100}%`, height: 4, backgroundColor: front }} />
        </View>
        <Text className={`mt-[4px] text-xs ${mine ? "text-primary-foreground" : "text-foreground"} opacity-80`}>
          {state.position > 0 ? `${voiceClock(state.position)} / ` : ""}
          {length > 0 ? voiceClock(length) : "Voice message"}
        </Text>
      </View>
    </View>
  );
}

function Photo({
  messageId,
  name,
  onOpen,
  onLongPress,
}: {
  messageId: string;
  name: string;
  onOpen: (messageId: string) => Promise<unknown>;
  onLongPress: (() => void) | undefined;
}) {
  const [url, setUrl] = useState<string | null>(links.get(messageId) ?? null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (url) return;
    let stopped = false;
    attachmentLink(messageId)
      .then((found) => !stopped && (found ? setUrl(found) : setMissing(true)))
      .catch(() => !stopped && setMissing(true));
    return () => {
      stopped = true;
    };
  }, [messageId, url]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Photo ${name}. Open`}
      disabled={!url}
      onPress={() => void onOpen(messageId)}
      onLongPress={onLongPress}
      className="overflow-hidden rounded-[10px] bg-muted active:opacity-80"
      style={{ width: 220, height: 220 }}
    >
      {url ? (
        <Image source={{ uri: url }} contentFit="cover" style={{ width: 220, height: 220 }} accessibilityIgnoresInvertColors />
      ) : (
        <View className="flex-1 items-center justify-center">
          {missing ? <Text variant="caption">Photo not available</Text> : <ActivityIndicator />}
        </View>
      )}
    </Pressable>
  );
}
