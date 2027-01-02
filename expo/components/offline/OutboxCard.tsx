import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useOutbox, useSent } from "@/lib/offline/outbox";
import { useStaffSession } from "@/lib/staff-session";
import { outboxLine } from "@/lib/offline/rules";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/**
 * A row that opens the entries made with no connection: those still kept on this phone and those already sent.
 * Administrators always see it, since it is also where they see what other phones still hold.
 */
export function OutboxCard({ className }: { className?: string }) {
  const items = useOutbox();
  const router = useRouter();
  const colors = useThemeColors();
  const sent = useSent();
  const { phase } = useStaffSession();
  const admin = phase.kind === "ready" && /admin/i.test(phase.staff.role ?? "");
  if (items.length === 0 && sent.length === 0 && !admin) return null;
  const line =
    outboxLine(items) ||
    (sent.length > 0 ? `Nothing waiting. ${sent.length} sent from this phone.` : "Nothing waiting on this phone. See what other phones still hold.");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Entries made offline: ${line}`}
      onPress={() => router.push("/waiting-to-send")}
      className={`min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:bg-secondary ${className ?? "mb-item"}`}
    >
      <View className="flex-1">
        <Text className="font-body-medium">Entries made offline</Text>
        <Text variant="caption" className="mt-inline">
          {line}
        </Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
    </Pressable>
  );
}
