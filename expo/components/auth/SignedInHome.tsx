import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { useStaffSession, type Staff } from "@/lib/staff-session";
import { space } from "@/lib/theme";

export function SignedInHome({ staff, deviceApproved }: { staff: Staff; deviceApproved: boolean }) {
  const { signOut } = useStaffSession();
  const insets = useSafeAreaInsets();
  const firstName = staff.name.trim().split(/\s+/)[0] ?? staff.name;

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={[
          readable,
          {
            flexGrow: 1,
            paddingTop: insets.top + space.group,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
      >
        <Text variant="caption">Signed in</Text>
        <Text accessibilityRole="header" className="mt-inline font-display text-foreground" style={{ fontSize: 34, lineHeight: 40 }}>
          Welcome, {firstName}
        </Text>
        <Text variant="caption" className="mt-stack">
          {[staff.department, staff.email].filter(Boolean).join(" · ")}
        </Text>

        {!deviceApproved ? (
          <View className="mt-group rounded-card bg-card p-inset">
            <Text className="font-body-semibold">This phone is waiting for approval</Text>
            <Text variant="caption" className="mt-inline">
              Open the link in the email we sent you, or ask an administrator to approve it. Until then you will be
              asked for a code each time you sign in.
            </Text>
          </View>
        ) : null}

        <View className="mt-inset rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Your workspace is next</Text>
          <Text variant="caption" className="mt-inline">
            Your wallet, the items waiting for you and your requests will appear here.
          </Text>
        </View>

        <View className="mt-group flex-1 justify-end">
          <Button variant="tinted" onPress={() => void signOut()}>
            Sign out
          </Button>
        </View>
      </ScrollView>
    </View>
  );
}
