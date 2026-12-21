import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import {
  confirmClearance,
  getClearanceContracts,
  type GetClearanceContractsOutput,
} from "@/lib/api.gen";
import { failureWords, signedOut } from "@/lib/failure";
import { kg } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { useStaffSession } from "@/lib/staff-session";
import { space } from "@/lib/theme";

type Basis = "contract" | "spot";
type Contract = GetClearanceContractsOutput["contracts"][number];
type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; form: GetClearanceContractsOutput };

export default function DispatchConfirmScreen() {
  const { phase, retry: recheckSession } = useStaffSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [basis, setBasis] = useState<Basis | "">("");
  const [contractId, setContractId] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const ready = phase.kind === "ready";

  const load = useCallback(async () => {
    if (!id)
      return setState({
        kind: "error",
        message:
          "This clearance could not be opened. Go back and choose it again.",
      });
    setState({ kind: "loading" });
    try {
      setState({ kind: "ready", form: await getClearanceContracts({ id }) });
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setState({
        kind: "error",
        message: failureWords(error, "open this clearance", "Dispatch"),
      });
    }
  }, [id, recheckSession]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  if (!ready) return <Redirect href="/" />;
  const form = state.kind === "ready" ? state.form : null;

  const confirm = async () => {
    if (busy || !form || !id) return;
    if (!basis)
      return setProblem(
        "Choose whether this goes against a buyer contract or is sold on spot.",
      );
    if (basis === "contract" && !contractId)
      return setProblem("Choose the buyer contract.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await confirmClearance(
        basis === "contract" ? { id, basis, contractId } : { id, basis },
      );
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDone(answer.message);
    } catch (error) {
      if (signedOut(error)) return void recheckSession();
      setProblem(
        `${failureWords(error, "confirm this clearance", "confirming clearances")} Check the list before trying again.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View>
      {state.kind === "loading" ? (
        <View
          accessibilityLabel="Loading the clearance"
          className="min-h-[180px] rounded-card bg-muted"
        />
      ) : null}
      {state.kind === "error" ? (
        <View className="rounded-card bg-card p-inset">
          <Text>{state.message}</Text>
          <Button className="mt-item" onPress={() => void load()}>
            Try again
          </Button>
        </View>
      ) : null}
      {form ? (
        <View className="gap-item">
          <View className="rounded-card bg-card p-inset">
            <Text variant="caption">{form.formNumber}</Text>
            <Text
              className="mt-inline font-display text-foreground"
              style={{ fontSize: 26, lineHeight: 34 }}
            >
              {form.buyer}
            </Text>
            <Text variant="caption" className="mt-inline">
              {kg(form.kilograms)} released by Store
            </Text>
          </View>
          {done ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{done}</Text>
              <Button
                className="mt-item min-h-[48px]"
                onPress={() => router.back()}
              >
                Back to Dispatch
              </Button>
            </View>
          ) : !form.waiting ? (
            <View className="rounded-card bg-card p-inset">
              <Text>This clearance is no longer waiting for confirmation.</Text>
            </View>
          ) : (
            <>
              <Choice
                label="Sale basis"
                wrap
                value={basis}
                onChange={(value) => {
                  setBasis(value);
                  setProblem(null);
                }}
                options={[
                  {
                    value: "contract" as const,
                    label: "Existing buyer contract",
                  },
                  { value: "spot" as const, label: "Selling on spot" },
                ]}
              />
              {basis === "contract" ? (
                <Text variant="caption">
                  {form.contracts.length === 0
                    ? "There is no open buyer contract. Add one on the website, or confirm as selling on spot."
                    : form.matched
                      ? "Contracts for this buyer:"
                      : "No contract matches this buyer's name, so every open contract is listed:"}
                </Text>
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </View>
  );

  const choosing = form?.waiting && !done && basis === "contract";
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Confirm clearance",
          headerBackTitle: "Dispatch",
        }}
      />
      <FlatList
        data={choosing ? form.contracts : []}
        keyExtractor={(row) => row.id}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={header}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={[
          readable,
          {
            paddingTop: space.margin,
            paddingBottom: space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderItem={({ item }) => (
          <ContractRow
            contract={item}
            chosen={item.id === contractId}
            onPress={() => {
              setContractId(item.id);
              setProblem(null);
            }}
          />
        )}
      />
      {form?.waiting && !done ? (
        <PinnedBar
          label="Confirm clearance"
          busy={busy}
          problem={problem}
          onPress={() => void confirm()}
        />
      ) : null}
    </View>
  );
}

function Gap() {
  return <View className="h-[8px]" />;
}

function ContractRow({
  contract,
  chosen,
  onPress,
}: {
  contract: Contract;
  chosen: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={`${contract.reference}, ${contract.buyer}`}
      onPress={onPress}
      className={`mt-stack min-h-[56px] justify-center rounded-card px-inset py-stack active:opacity-70 ${chosen ? "bg-primary" : "bg-card"}`}
    >
      <Text
        className={
          chosen
            ? "font-body-semibold text-primary-foreground"
            : "font-body-semibold"
        }
      >
        {contract.reference}
      </Text>
      <Text
        variant="caption"
        className={chosen ? "text-primary-foreground" : undefined}
      >
        {contract.buyer}
      </Text>
    </Pressable>
  );
}
