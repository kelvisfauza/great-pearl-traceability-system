import { useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { getMyOnboarding } from "@/lib/api.gen";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** Home card for a newly approved staff member: how many guided lessons are left. Gone once all are done. */
export function LessonsCard() {
  const router = useRouter();
  const colors = useThemeColors();
  const [left, setLeft] = useState<{ done: number; total: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      getMyOnboarding()
        .then((data) => {
          if (!live) return;
          setLeft(data.state === "approved" && !data.trainingDone ? { done: data.lessons.filter((l) => l.done).length, total: data.lessons.length } : null);
        })
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, []),
  );

  if (!left) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Your lessons, ${left.done} of ${left.total} done`}
      onPress={() => router.push("/lessons")}
      className="mt-item min-h-[72px] flex-row items-center gap-item rounded-card bg-primary/10 p-inset active:opacity-70"
    >
      <View className="flex-1">
        <Text className="font-body-semibold">Learn the system</Text>
        <Text variant="caption" className="mt-inline">
          {left.done === 0 ? `${left.total} short lessons on the tools you will use. Start here.` : `${left.done} of ${left.total} lessons done. Carry on.`}
        </Text>
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.primary} />
    </Pressable>
  );
}
