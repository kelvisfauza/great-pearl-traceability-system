import { View } from "react-native";

import { initials } from "@/components/calls/CallScreens";
import { Text } from "@/components/ui/Text";
import { brand } from "@/lib/theme";

/** A person's or group's initials in a circle, with a dot when they are online. */
export function Avatar({ name, online = false, size = 48 }: { name: string; online?: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size }}>
      <View className="items-center justify-center rounded-full bg-primary/15" style={{ width: size, height: size }}>
        <Text className="font-body-semibold text-primary" style={{ fontSize: size * 0.36 }}>
          {initials(name)}
        </Text>
      </View>
      {online ? <View accessibilityLabel="Online" className="absolute bottom-0 right-0 h-[14px] w-[14px] rounded-full border-2 border-background" style={{ backgroundColor: brand.leaf }} /> : null}
    </View>
  );
}
