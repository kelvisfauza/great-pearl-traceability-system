import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useOutbox } from "@/lib/offline/outbox";
import { outboxLine } from "@/lib/offline/rules";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** A row that opens the entries kept on this phone. Renders nothing when none are kept. */
export function OutboxCard({ className }: { className?: string }) {
  const items = useOutbox();
  const router = useRouter();
  const colors = useThemeColors();
  if (items.length === 0) return null;
  const line = outboxLine(items);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Kept on this phone: ${line}`}
      onPress={() => router.push("/waiting-to-send")}
      className={`min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary ${className ?? "mb-item"}`}
    >
      <View className="flex-1">
        <Text className="font-body-medium">Kept on this phone</Text>
        <Text variant="caption" className="mt-inline">
          {line}
        </Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
    </Pressable>
  );
}
