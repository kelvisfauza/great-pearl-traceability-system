import { Redirect, Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandBanner } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import {
  listVendorAccounts,
  type ListVendorAccountsOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Vendor = ListVendorAccountsOutput["vendors"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; vendors: Vendor[] };

export default function VendorsScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const ready = phase.kind === "ready";

  const load = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setState({ kind: "loading" });
      try {
        setState({
          kind: "ready",
          vendors: (await listVendorAccounts()).vendors,
        });
      } catch (error) {
        if (signedOut(error)) return void recheckSession();
        if (!quiet)
          setState({
            kind: "error",
            message: failureWords(
              error,
              "load the vendor accounts",
              "vendor accounts",
            ),
          });
      }
    },
    [recheckSession],
  );

  useEffect(() => {
    if (ready) void load(false);
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const vendors = state.kind === "ready" ? state.vendors : null;
  const term = search.trim().toLowerCase();
  const shown = (vendors ?? []).filter(
    (v) =>
      !term ||
      `${v.name} ${v.number} ${v.phone ?? ""}`.toLowerCase().includes(term),
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View className="flex-1 bg-background">
        <Stack.Screen
          options={{
            headerShown: true,
            title: "Vendor accounts",
            headerBackTitle: "Procurement",
          }}
        />
        <FlatList
          data={shown}
          keyExtractor={(row) => row.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              onRefresh={() => {
                setRefreshing(true);
                void load(true).finally(() => setRefreshing(false));
              }}
            />
          }
          ListHeaderComponent={
            <View>
              <BrandBanner>
                <Text className="text-sm text-brand-gold">Vendor accounts</Text>
                <Text
                  className="mt-inline font-display text-brand-cream"
                  style={{ fontSize: 36, lineHeight: 44 }}
                >
                  {vendors
                    ? `${vendors.length} ${vendors.length === 1 ? "vendor" : "vendors"}`
                    : " "}
                </Text>
                <Text
                  className="mt-stack text-sm text-brand-cream/80"
                  style={{ maxWidth: 220 }}
                >
                  {vendors
                    ? "Choose a vendor to see what was requested, approved and paid."
                    : "Loading…"}
                </Text>
              </BrandBanner>
              {vendors && vendors.length > 0 ? (
                <Input
                  accessibilityLabel="Search vendor accounts"
                  placeholder="Search name, vendor number or phone"
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  className="my-item"
                />
              ) : (
                <View className="h-[12px]" />
              )}
              {state.kind === "loading" ? (
                <View
                  accessibilityLabel="Loading vendor accounts"
                  className="gap-stack"
                >
                  {[0, 1, 2, 3].map((i) => (
                    <View
                      key={i}
                      className="min-h-[72px] rounded-card bg-muted"
                    />
                  ))}
                </View>
              ) : null}
              {state.kind === "error" ? (
                <View className="rounded-card bg-card p-inset">
                  <Text>{state.message}</Text>
                  <Button className="mt-item" onPress={() => void load(false)}>
                    Try again
                  </Button>
                </View>
              ) : null}
            </View>
          }
          ItemSeparatorComponent={Gap}
          ListEmptyComponent={
            vendors ? (
              <View className="rounded-card bg-card p-inset">
                <Text>
                  {term
                    ? "No vendor account matches this search."
                    : "No vendor accounts are saved yet. New vendors are added on the website."}
                </Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={[
            readable,
            {
              paddingTop: space.margin,
              paddingBottom: insets.bottom + space.group,
              paddingLeft: insets.left + space.margin,
              paddingRight: insets.right + space.margin,
            },
          ]}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, open account`}
              onPress={() =>
                router.push({
                  pathname: "/vendor",
                  params: { vendor: item.id },
                })
              }
              className="min-h-[72px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack active:opacity-70"
            >
              <View className="flex-1">
                <Text className="font-body-semibold">{item.name}</Text>
                <Text variant="caption">
                  {item.number}, {item.category}
                </Text>
                <Text variant="caption">{item.phone ?? "No phone saved"}</Text>
              </View>
              <SymbolView
                {...symbolProps("chevron.right")}
                size={16}
                tintColor={colors.mutedForeground}
              />
            </Pressable>
          )}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}
