import { SymbolView } from "expo-symbols";
import { Pressable } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const SYMBOLS = {
  back: symbolProps("chevron.left", { android: "arrow_back" }),
  voice: symbolProps("phone.fill"),
  video: symbolProps("video.fill", { android: "videocam" }),
  group: symbolProps("person.3", { android: "group_add" }),
  emoji: symbolProps("face.smiling", { android: "mood" }),
  attach: symbolProps("paperclip", { android: "attach_file" }),
  send: symbolProps("paperplane.fill", { android: "send" }),
  keyboard: symbolProps("keyboard", { android: "keyboard" }),
  mic: symbolProps("mic.fill", { android: "mic" }),
  trash: symbolProps("trash", { android: "delete" }),
  close: symbolProps("xmark", { android: "close" }),
  play: symbolProps("play.fill", { android: "play_arrow" }),
  pause: symbolProps("pause.fill", { android: "pause" }),
} as const;

/** A 44-point icon button for a conversation's header and message box. */
export function IconButton({ symbol, label, onPress, disabled = false, filled = false, className }: { symbol: keyof typeof SYMBOLS; label: string; onPress: () => void; disabled?: boolean; filled?: boolean; className?: string }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn("min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:opacity-60", filled ? "bg-primary" : "", disabled ? "opacity-40" : "", className)}
    >
      <SymbolView {...SYMBOLS[symbol]} size={22} tintColor={filled ? colors.primaryForeground : colors.primary} />
    </Pressable>
  );
}
