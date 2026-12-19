import { Pressable, View } from "react-native";

import { tick } from "@/lib/haptics";

import { Text } from "./Text";

/** A short set of answers where exactly one is picked. `wrap` sets them two to a row for longer labels. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  wrap = false,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  wrap?: boolean;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className={wrap ? "flex-row flex-wrap gap-stack" : "flex-row gap-stack"}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            aria-checked={chosen}
            onPress={() => {
              if (!chosen) tick();
              onChange(option.value);
            }}
            className={`min-h-[48px] items-center justify-center rounded-control px-4 ${wrap ? "min-w-[45%] flex-1" : "flex-1"} ${chosen ? "bg-primary" : "bg-input active:bg-secondary"}`}
          >
            <Text className={chosen ? "font-body-semibold text-primary-foreground" : "font-body-medium"}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
