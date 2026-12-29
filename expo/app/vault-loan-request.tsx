import { SymbolView } from "expo-symbols";
import { Redirect, Stack } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Input } from "@/components/ui/Input";
import { PinnedBar } from "@/components/ui/PinnedBar";
import { Text } from "@/components/ui/Text";
import {
  evaluateMyLoan,
  getLoanRequestDesk,
  getLoanTerms,
  submitLoanRequest,
  type EvaluateMyLoanInput,
  type EvaluateMyLoanOutput,
  type GetLoanRequestDeskOutput,
  type GetLoanTermsInput,
  type GetLoanTermsOutput,
} from "@/lib/api.gen";
import { ugandaTime, ugx } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { parseShillings } from "@/lib/money-form";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useVaultScreen } from "@/lib/vault-screen";

type Desk = GetLoanRequestDeskOutput;
type Kind = EvaluateMyLoanInput["kind"];
type Frequency = GetLoanTermsInput["frequency"];
type Product = Omit<Desk["products"][number], "kind" | "frequencies"> & { kind: Kind; frequencies: { value: Frequency; label: string }[]; guarantorsNeeded: number; minAmount: number };
type Person = { id: string; name: string };

// A product or repayment choice this version of the app does not know is left out rather than guessed.
const isKind = (value: string): value is Kind => value === "quick" || value === "long_term" || value === "pure_salary" || value === "business";
const isFrequency = (value: string): value is Frequency => value === "weekly" || value === "monthly" || value === "bullet";
type Evaluation = NonNullable<EvaluateMyLoanOutput["evaluation"]>;
type Terms = NonNullable<GetLoanTermsOutput["terms"]>;
type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; desk: Desk };
type Step = "form" | "guarantor" | "terms" | "done";

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-start gap-item py-inline">
      <Text className="flex-1 text-muted-foreground">{label}</Text>
      <Text className={strong ? "font-body-semibold" : "font-body-medium"} style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </View>
  );
}

export default function VaultLoanRequestScreen() {
  const { ready, open, touch, failure, router } = useVaultScreen();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [step, setStep] = useState<Step>("form");
  const [kind, setKind] = useState<Kind>("quick");
  const [amountText, setAmountText] = useState("");
  const [months, setMonths] = useState(1);
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [guarantor, setGuarantor] = useState<Person | null>(null);
  const [guarantor2, setGuarantor2] = useState<Person | null>(null);
  // Which guarantor the list is choosing.
  const [slot, setSlot] = useState<1 | 2>(1);
  const [search, setSearch] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [terms, setTerms] = useState<Terms | null>(null);
  const [ticks, setTicks] = useState<boolean[]>([false, false, false]);
  const [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState("");
  const amount = parseShillings(amountText);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", desk: await getLoanRequestDesk() });
    } catch (error) {
      const message = failure(error, "load the loan request form");
      if (message) setState({ kind: "error", message });
    }
  }, [failure]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  const desk = state.kind === "ready" ? state.desk : null;
  const products = useMemo<Product[]>(() => {
    const known = (choices: { value: string; label: string }[]) => choices.flatMap((choice) => (isFrequency(choice.value) ? [{ value: choice.value, label: choice.label }] : []));
    const listed = (desk?.products ?? []).flatMap((entry) =>
      isKind(entry.kind) ? [{ ...entry, kind: entry.kind, frequencies: known(entry.frequencies), guarantorsNeeded: entry.needsGuarantor ? 1 : 0, minAmount: 0 }] : [],
    );
    const business = desk?.business;
    return business
      ? [...listed, { kind: "business" as const, label: business.label, monthlyRate: business.monthlyRate, maxRate: business.maxRate, maxMonths: business.maxMonths, frequencies: known(business.frequencies), needsGuarantor: true, guarantorsNeeded: business.guarantorsNeeded, minAmount: business.minAmount }]
      : listed;
  }, [desk]);
  const product = products.find((entry) => entry.kind === kind) ?? null;
  const people = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    // The other guarantor already chosen cannot stand twice.
    const taken = slot === 1 ? guarantor2?.id : guarantor?.id;
    return (desk?.guarantors ?? []).filter((person) => person.id !== taken && (!wanted || person.name.toLowerCase().includes(wanted)));
  }, [desk, search, slot, guarantor, guarantor2]);
  const two = (product?.guarantorsNeeded ?? 0) >= 2;

  if (!ready) return <Redirect href="/" />;
  if (!open) return <Redirect href="/vault" />;

  const chooseKind = (next: Product) => {
    setKind(next.kind);
    setMonths((value) => Math.min(value, next.maxMonths));
    setFrequency(next.frequencies[0]?.value ?? "monthly");
    // An evaluation belongs to the product it was run for.
    setEvaluation(null);
    setProblem(null);
  };

  const evaluate = async () => {
    if (busy || amount === null) return;
    // The business loan is evaluated against both guarantors.
    if (two && (!guarantor || !guarantor2)) return setProblem("Choose both guarantors before the evaluation.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await evaluateMyLoan({ kind, amount, months, ...(two && guarantor && guarantor2 ? { guarantorIds: [guarantor.id, guarantor2.id] } : {}) });
      if (!answer.ok || !answer.evaluation) return setProblem(answer.message);
      setEvaluation(answer.evaluation);
    } catch (error) {
      setProblem(failure(error, "run the evaluation"));
    } finally {
      setBusy(false);
    }
  };

  const ask = () => (amount === null || !evaluation ? null : { kind, amount, months, frequency, evaluationId: evaluation.id, ...(product?.needsGuarantor && guarantor ? { guarantorId: guarantor.id } : {}), ...(two && guarantor2 ? { guarantor2Id: guarantor2.id } : {}) });

  const readTerms = async () => {
    const request = ask();
    if (busy || !request) return;
    if (product?.needsGuarantor && !guarantor) return setProblem("Choose a colleague to guarantee the loan.");
    if (two && !guarantor2) return setProblem("Choose the second guarantor.");
    setBusy(true);
    setProblem(null);
    try {
      const answer = await getLoanTerms(request);
      if (!answer.ok || !answer.terms) return setProblem(answer.message);
      setTerms(answer.terms);
      setTicks([false, false, false]);
      setSignature("");
      setStep("terms");
    } catch (error) {
      setProblem(failure(error, "load the loan terms"));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const request = ask();
    if (busy || !request || !terms) return;
    if (!ticks.every(Boolean)) return setProblem("Tick all three statements to continue.");
    if (signature.trim().toLowerCase() !== terms.borrowerName.trim().toLowerCase()) return setProblem(`Type your full name exactly as saved: ${terms.borrowerName}`);
    setBusy(true);
    setProblem(null);
    try {
      const answer = await submitLoanRequest({ ...request, signature: signature.trim(), seenTotal: terms.totalRepayable, agreed: true });
      if (!answer.ok) return setProblem(answer.message);
      success();
      setDoneMessage(answer.message);
      setStep("done");
    } catch (error) {
      const message = failure(error, "tell whether your request was saved");
      setProblem(message && `${message} Open Loans to see whether it shows there before trying again.`);
    } finally {
      setBusy(false);
    }
  };

  const padding = (pinned: boolean) => ({
    paddingTop: space.margin,
    paddingBottom: (pinned ? 0 : insets.bottom) + space.group,
    paddingLeft: insets.left + space.margin,
    paddingRight: insets.right + space.margin,
  });
  const denied = evaluation?.decision === "deny";
  const formReady = Boolean(desk && !desk.closed && product);

  if (step === "guarantor") {
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
        <View className="flex-1 bg-background" onTouchStart={touch}>
          <Stack.Screen options={{ headerShown: true, title: two ? (slot === 1 ? "First guarantor" : "Second guarantor") : "Choose a guarantor", headerBackTitle: "Loans" }} />
          <FlatList
            data={people}
            keyExtractor={(person) => person.id}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={[readable, padding(false)]}
            ListHeaderComponent={
              <View className="mb-item gap-stack">
                <Text variant="caption">{two ? "Each guarantor gets" : "Your guarantor gets"} an approval code and must agree before the loan goes to Admin. If you miss a repayment it can be recovered from their wallet.</Text>
                <Input accessibilityLabel="Search colleagues" placeholder="Search by name" value={search} onChangeText={setSearch} autoCorrect={false} />
                <Button variant="ghost" className="min-h-[44px]" onPress={() => setStep("form")}>
                  Back to the request
                </Button>
              </View>
            }
            ListEmptyComponent={<Text variant="caption">No colleague matches that name.</Text>}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Choose ${item.name}`}
                onPress={() => {
                  if (slot === 1) setGuarantor(item);
                  else setGuarantor2(item);
                  // A business evaluation belongs to the two guarantors it was run with.
                  if (two) setEvaluation(null);
                  setSearch("");
                  setProblem(null);
                  setStep("form");
                }}
                className="min-h-[52px] flex-row items-center border-b-hairline border-border active:opacity-70"
              >
                <Text className="flex-1" numberOfLines={1}>
                  {item.name}
                </Text>
                {(slot === 1 ? guarantor : guarantor2)?.id === item.id ? <SymbolView {...symbolProps("checkmark")} size={18} tintColor={colors.primary} /> : null}
              </Pressable>
            )}
          />
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <View className="flex-1 bg-background" onTouchStart={touch}>
        <Stack.Screen options={{ headerShown: true, title: step === "terms" ? "Loan terms" : "Ask for a loan", headerBackTitle: "Loans" }} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, padding(step !== "done" && formReady)]}>
          {state.kind === "loading" ? (
            <View accessibilityLabel="Loading the loan request form" className="gap-stack">
              <View className="min-h-[52px] rounded-card bg-muted" />
              <View className="min-h-[52px] rounded-card bg-muted" />
              <View className="min-h-[120px] rounded-card bg-muted" />
            </View>
          ) : null}
          {state.kind === "error" ? (
            <View className="rounded-card bg-card p-inset">
              <Text>{state.message}</Text>
              <Button
                className="mt-item"
                onPress={() => {
                  setState({ kind: "loading" });
                  void load();
                }}
              >
                Try again
              </Button>
            </View>
          ) : null}

          {desk?.closed && step !== "done" ? (
            <View accessibilityRole="alert" className="rounded-card bg-card p-inset">
              <Text className="font-body-semibold">You cannot ask for a new loan now</Text>
              <Text className="mt-inline">{desk.closed}</Text>
            </View>
          ) : null}

          {step === "done" ? (
            <View className="gap-item">
              <View accessibilityRole="alert" className="rounded-card bg-primary/10 p-inset">
                <Text className="font-body-semibold">Request sent</Text>
                <Text className="mt-inline">{doneMessage}</Text>
              </View>
              <Button onPress={() => router.back()}>Back to loans</Button>
            </View>
          ) : null}

          {step === "form" && desk && !desk.closed && product ? (
            <View className="gap-group">
              <View>
                <Text className="mb-stack font-body-medium">Loan type</Text>
                <Choice
                  label="Loan type"
                  wrap
                  options={products.map((entry) => ({ value: entry.kind, label: entry.label }))}
                  value={kind}
                  onChange={(value) => {
                    const next = products.find((entry) => entry.kind === value);
                    if (next) chooseKind(next);
                  }}
                />
                <Text variant="caption" className="mt-stack">
                  {product.monthlyRate}% a month, never more than {product.maxRate}% interest in total, up to {product.maxMonths} months.{" "}
                  {two
                    ? `Needs two guarantors.${product.minAmount > 0 ? ` The least you can ask for is ${ugx(product.minAmount)}.` : ""}`
                    : product.needsGuarantor
                    ? "Needs one guarantor."
                    : `No guarantor. Repaid from half your salary${desk.salaryLoanMonthly > 0 ? `, ${ugx(desk.salaryLoanMonthly)} a month` : ""}.`}
                </Text>
              </View>

              <View>
                <Text className="mb-stack font-body-medium">Amount you want</Text>
                <Input
                  accessibilityLabel="Amount you want"
                  placeholder="In shillings"
                  keyboardType="number-pad"
                  inputMode="numeric"
                  value={amountText}
                  onChangeText={(text) => {
                    setAmountText(text);
                    setProblem(null);
                  }}
                />
              </View>

              <View>
                <Text className="mb-stack font-body-medium">For how many months</Text>
                <Choice
                  label="For how many months"
                  wrap={product.maxMonths > 6}
                  options={Array.from({ length: product.maxMonths }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }))}
                  value={String(months)}
                  onChange={(value) => {
                    setMonths(Number(value));
                    setProblem(null);
                  }}
                />
              </View>

              {product.frequencies.length > 1 ? (
                <View>
                  <Text className="mb-stack font-body-medium">How you repay</Text>
                  <Choice label="How you repay" options={product.frequencies} value={frequency} onChange={setFrequency} />
                </View>
              ) : null}

              {product.needsGuarantor ? (
                <View>
                  <Text className="mb-stack font-body-medium">{two ? "Guarantors" : "Guarantor"}</Text>
                  <View className="gap-stack">
                    {(two ? ([1, 2] as const) : ([1] as const)).map((which) => {
                      const person = which === 1 ? guarantor : guarantor2;
                      const name = two ? (which === 1 ? "first guarantor" : "second guarantor") : "guarantor";
                      return (
                        <View key={which} className="flex-row items-center gap-item rounded-card bg-card p-inset">
                          <Text className="flex-1" numberOfLines={1}>
                            {person ? person.name : two ? `No ${name} yet` : "No one chosen yet"}
                          </Text>
                          <Button
                            variant="tinted"
                            className="min-h-[44px]"
                            accessibilityLabel={person ? `Change ${name}` : two ? `Choose the ${name}` : "Choose a guarantor"}
                            onPress={() => {
                              setSlot(which);
                              setStep("guarantor");
                            }}
                          >
                            {person ? "Change" : "Choose"}
                          </Button>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {evaluation ? (
                <View className="rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">Evaluation: {evaluation.verdict}</Text>
                  {denied ? (
                    <Text className="mt-inline">A loan cannot be sent on this evaluation.</Text>
                  ) : (
                    <>
                      <Line label="You can ask for up to" value={ugx(evaluation.maxLimit || evaluation.recommended)} strong />
                      <Line label="Suggested amount" value={ugx(evaluation.recommended)} />
                      <Line label="Risk cover taken from the payout" value={evaluation.riskCoverPercent > 0 ? `${evaluation.riskCoverPercent}%` : "None"} />
                    </>
                  )}
                  {evaluation.factors.map((factor) => (
                    <Text key={factor} variant="caption" className="mt-inline">
                      • {factor}
                    </Text>
                  ))}
                  <Text variant="caption" className="mt-stack">
                    Valid until {ugandaTime(evaluation.validUntil)}.
                  </Text>
                  <Button variant="ghost" className="mt-stack min-h-[44px]" onPress={() => setEvaluation(null)}>
                    Run the evaluation again
                  </Button>
                </View>
              ) : (
                <View className="rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">Evaluation comes first</Text>
                  <Text className="mt-inline">
                    Every loan request is evaluated from your salary, repayment history and what you already owe. It sets the most you can ask for. The {ugx(desk.evaluationFee)} evaluation fee is added to the loan when you
                    send the request.
                  </Text>
                </View>
              )}
            </View>
          ) : null}

          {step === "terms" && terms ? (
            <View className="gap-group">
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{terms.product}</Text>
                <Line label="You asked for" value={ugx(terms.requested)} />
                <Line label="Evaluation fee, added to the loan" value={ugx(terms.evaluationFee)} />
                <Line label="Loan amount" value={ugx(terms.principal)} />
                {terms.riskCoverFee > 0 ? <Line label="Risk cover, taken from the payout" value={ugx(terms.riskCoverFee)} /> : null}
                <Line label="Paid into your wallet" value={ugx(terms.payout)} strong />
                <Line label={`Interest (${terms.monthlyRate}% a month)`} value={ugx(terms.interest)} />
                <Line label="Total to repay" value={ugx(terms.totalRepayable)} strong />
                <Line label={`${terms.repayment}, ${terms.installments} installment${terms.installments === 1 ? "" : "s"} of`} value={ugx(terms.installment)} />
                <Line label="First repayment due" value={terms.firstDue} />
                {terms.guarantor ? <Line label={terms.guarantor2 ? "First guarantor" : "Guarantor"} value={terms.guarantor} /> : null}
                {terms.guarantor2 ? <Line label="Second guarantor" value={terms.guarantor2} /> : null}
              </View>

              <View>
                <Text accessibilityRole="header" className="mb-stack font-body-semibold text-lg">
                  Terms and conditions ({terms.version})
                </Text>
                {terms.sections.map((section) => (
                  <View key={section.title} className="mb-item">
                    <Text className="font-body-medium">{section.title}</Text>
                    <Text variant="caption" className="mt-inline">
                      {section.body}
                    </Text>
                  </View>
                ))}
              </View>

              <View>
                {terms.agreements.map((statement, index) => (
                  <Pressable
                    key={statement}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: ticks[index] === true }}
                    accessibilityLabel={statement}
                    onPress={() => {
                      setTicks((current) => current.map((value, at) => (at === index ? !value : value)));
                      setProblem(null);
                    }}
                    className="min-h-[48px] flex-row items-start gap-item py-stack active:opacity-70"
                  >
                    <View className={`h-6 w-6 items-center justify-center rounded-md border-2 ${ticks[index] ? "border-primary bg-primary" : "border-border"}`}>
                      {ticks[index] ? <SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primaryForeground} /> : null}
                    </View>
                    <Text className="flex-1">{statement}</Text>
                  </Pressable>
                ))}
              </View>

              <View>
                <Text className="mb-stack font-body-medium">Type your full name to sign</Text>
                <Input
                  accessibilityLabel="Your full name"
                  placeholder={terms.borrowerName}
                  autoCapitalize="words"
                  autoCorrect={false}
                  value={signature}
                  onChangeText={(text) => {
                    setSignature(text);
                    setProblem(null);
                  }}
                />
                <Text variant="caption" className="mt-inline">
                  Signing here has the same effect as a handwritten signature.
                </Text>
                <Button
                  variant="ghost"
                  className="mt-stack min-h-[44px]"
                  onPress={() => {
                    setStep("form");
                    setProblem(null);
                  }}
                >
                  Change the request
                </Button>
              </View>
            </View>
          ) : null}
        </ScrollView>

        {step === "form" && formReady ? (
          <PinnedBar
            label={!evaluation ? "Run evaluation" : denied ? "Not approved" : "Read the terms"}
            busy={busy}
            disabled={amount === null || denied}
            problem={problem}
            onPress={() => void (evaluation ? readTerms() : evaluate())}
          />
        ) : null}
        {step === "terms" && terms ? <PinnedBar label="Sign and send request" busy={busy} disabled={!ticks.every(Boolean) || !signature.trim()} problem={problem} onPress={() => void send()} /> : null}
      </View>
    </KeyboardAvoidingView>
  );
}
