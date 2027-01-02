import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { ugandaTime } from "@/lib/format";

/** Says that what is on screen is the phone's saved copy, and from when. Renders nothing for a fresh answer. */
export function SavedNote({ at, className }: { at: string | null | undefined; className?: string }) {
  if (!at) return null;
  return (
    <View accessibilityRole="alert" className={`rounded-card bg-secondary px-inset py-stack ${className ?? "mb-item"}`}>
      <Text className="font-body-medium">No connection</Text>
      <Text variant="caption" className="mt-inline">
        Showing what this phone saved on {ugandaTime(at)}. It may have changed since.
      </Text>
    </View>
  );
}
