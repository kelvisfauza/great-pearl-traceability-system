import { Redirect, Stack, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ugandaDateTime, ugx } from "@/lib/format";
import { readable } from "@/lib/layout";
import { pickedRecord } from "@/lib/picked-record";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

// Everything saved about one transaction or record chosen in a list.
export default function RecordDetailScreen() {
  const { phase } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  if (phase.kind !== "ready") return <Redirect href="/" />;
  const record = pickedRecord();
  const sign = record?.moneyIn == null ? "" : record.moneyIn ? "+" : "−";

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: record?.kind ?? "Details",
          headerBackTitle: "Back",
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        {record ? (
          <View>
            <Text variant="caption">
              {record.moneyIn == null
                ? record.owner
                : `${record.moneyIn ? "Money in" : "Money out"}, ${record.owner}`}
            </Text>
            <Text
              accessibilityLabel={`${record.moneyIn == null ? "" : record.moneyIn ? "In " : "Out "}${ugx(record.amount)}`}
              className={`mt-inline font-display ${record.moneyIn === false ? "text-destructive" : "text-foreground"}`}
              style={{
                fontSize: 34,
                lineHeight: 42,
                fontVariant: ["tabular-nums"],
              }}
            >
              {sign}
              {ugx(record.amount)}
            </Text>
            <Text className="mt-stack font-body-semibold">{record.title}</Text>
            {record.at ? (
              <Text variant="caption">{ugandaDateTime(record.at)}</Text>
            ) : null}
            <View className="mt-group rounded-card bg-card px-inset">
              {record.details.map((detail, index) => (
                <View
                  key={`${detail.label}-${index}`}
                  accessible
                  className={`py-stack ${index > 0 ? "border-t border-border" : ""}`}
                >
                  <Text variant="caption">{detail.label}</Text>
                  <Text selectable className="mt-inline">
                    {detail.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View className="rounded-card bg-card p-inset">
            <Text>
              This record is no longer open. Go back and choose it again.
            </Text>
            <Button
              className="mt-item min-h-[48px]"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/")
              }
            >
              Go back
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
