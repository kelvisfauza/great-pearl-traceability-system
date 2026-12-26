import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { AuthShell } from "@/components/auth/AuthShell";
import { CodeForm } from "@/components/auth/CodeForm";
import { QuickSignInOffer } from "@/components/auth/QuickSignInOffer";
import { Onboarding } from "@/components/home/Onboarding";
import { StaffHome } from "@/components/home/StaffHome";
import { ViewOnlyHome } from "@/components/home/ViewOnlyHome";
import { SignInForm } from "@/components/auth/SignInForm";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { sampleStaff, useSampleData } from "@/lib/sample-data";
import { useStaffSession } from "@/lib/staff-session";
import { brand } from "@/lib/theme";

export default function HomeScreen() {
  const { phase, retry, signOut, quick } = useStaffSession();
  const sample = useSampleData();

  // Store screenshots only: a made-up person and records, with nobody signed in.
  if (sample) return <StaffHome staff={sampleStaff} deviceApproved />;

  if (phase.kind === "ready" && phase.staff.viewOnly) return <ViewOnlyHome staff={phase.staff} />;
  if (phase.kind === "ready" && quick.offered) return <QuickSignInOffer />;
  // A new staff member gives their details first, then waits for an administrator.
  if (phase.kind === "ready" && ["required", "sent_back", "submitted"].includes(phase.staff.onboarding ?? "none")) return <Onboarding staff={phase.staff} />;
  if (phase.kind === "ready") return <StaffHome staff={phase.staff} deviceApproved={phase.deviceApproved} />;
  if (phase.kind === "code") return <CodeForm staff={phase.staff} sentToPhone={phase.sentToPhone} />;
  if (phase.kind === "signedOut") return <SignInForm notice={phase.notice} />;

  if (phase.kind === "unavailable") {
    return (
      <AuthShell>
        <Text variant="title">We could not check your sign-in</Text>
        <Text variant="caption" className="mt-inline">
          {phase.message}
        </Text>
        <View className="mt-margin gap-inline">
          <Button className="min-h-[48px]" onPress={() => void retry()}>
            Try again
          </Button>
          <Button variant="ghost" onPress={() => void signOut()}>
            Sign out
          </Button>
        </View>
      </AuthShell>
    );
  }

  // A brief moment while the saved sign-in is checked.
  return (
    <View className="flex-1 items-center justify-center bg-brand-emerald">
      <StatusBar style="light" />
      <LinearGradient colors={[brand.emerald, brand.deep]} style={StyleSheet.absoluteFill} />
      <ActivityIndicator accessibilityLabel="Checking your sign-in" color={brand.gold} />
    </View>
  );
}
