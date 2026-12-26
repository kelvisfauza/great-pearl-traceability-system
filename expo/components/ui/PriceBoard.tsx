import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import type { GetTodayPricesOutput } from "@/lib/api.gen";
import { ugandaDateTime, ugx } from "@/lib/format";

const tabular = { fontVariant: ["tabular-nums" as const] };

// The saved buying prices, per kilogram. A price that is not saved reads "Not set", never a made-up figure.
export function PriceBoard({ prices }: { prices: GetTodayPricesOutput }) {
  const none = prices.buying.every((row) => row.price === null) && prices.localPrices.length === 0;
  if (none) {
    return (
      <View className="rounded-card bg-card p-inset">
        <Text>No buying prices are saved yet.</Text>
      </View>
    );
  }
  return (
    <View>
      <View className="flex-row gap-stack">
        {prices.buying.map((row) => (
          <View key={row.coffee} accessible accessibilityLabel={`${row.coffee}, ${row.price === null ? "not set" : `${ugx(row.price)} per kilogram`}`} className="flex-1 rounded-card bg-card p-inset">
            <Text variant="caption">{row.coffee}</Text>
            <Text className="mt-inline font-display text-foreground" adjustsFontSizeToFit numberOfLines={1} style={[tabular, { fontSize: 26, lineHeight: 34 }]}>
              {row.price === null ? "Not set" : ugx(row.price)}
            </Text>
            <Text variant="caption">per kg</Text>
          </View>
        ))}
      </View>
      {prices.localPrices.length > 0 ? (
        <View className="mt-stack rounded-card bg-card px-inset">
          {prices.localPrices.map((row, index) => (
            <View key={row.label} className={`min-h-[48px] flex-row items-center gap-item py-stack ${index > 0 ? "border-t-hairline border-border" : ""}`}>
              <Text className="flex-1">{row.label}</Text>
              <Text className="font-body-semibold" style={tabular}>
                {ugx(row.price)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text variant="caption" className="mt-stack">
        {prices.updatedAt ? `Prices per kilogram, last set ${ugandaDateTime(prices.updatedAt)}.` : "Prices per kilogram."}
      </Text>
    </View>
  );
}
