import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

import { Text } from "./Text";
import { useToastClearance } from "./Toast";

/**
 * The main action of a form, pinned to the bottom within thumb reach, with the form's problem said above it.
 * It claims its height, so alerts and confirmations rise above it instead of covering the button.
 */
export function PinnedBar({
  label,
  onPress,
  busy = false,
  disabled = false,
  problem = null,
  className,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  problem?: string | null;
  className?: string;
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [height, setHeight] = useState(space.item + 52 + space.item);
  useToastClearance(height);
  const off = busy || disabled;
  return (
    <View
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height - insets.bottom))}
      className={cn("border-t-hairline border-border bg-background", className)}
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
          accessibilityLabel={label}
          accessibilityState={{ disabled: off, busy }}
          disabled={off}
          onPress={onPress}
          className={cn(
            "min-h-[52px] items-center justify-center rounded-control bg-primary px-4 active:bg-primary/90",
            disabled && !busy ? "opacity-50" : "",
          )}
        >
          {busy ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <Text className="font-body-semibold text-primary-foreground">{label}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}
