import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listMyRepaymentRequests } from "@/lib/api.gen";
import { useDoorbell } from "@/lib/doorbell";
import { ugx } from "@/lib/format";

/** On the home screen while an administrator's request to repay a loan from the person's wallet waits for their answer. */
export function RepaymentRequestCard() {
  const router = useRouter();
  const [waiting, setWaiting] = useState<{ amount: number; by: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const first = (await listMyRepaymentRequests()).requests[0];
      setWaiting(first ? { amount: first.amount, by: first.by } : null);
    } catch {
      // The card is left as it was; the Notifications list still holds the request.
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useDoorbell("loan_repayment_requests_changed", () => void load());

  if (!waiting) return null;
  return (
    <View accessibilityRole="alert" className="mt-item rounded-card bg-card p-inset">
      <Text className="font-body-semibold">Loan repayment needs your approval</Text>
      <Text variant="caption" className="mt-inline">
        {waiting.by} asks to repay {ugx(waiting.amount)} of your loan from your wallet. Nothing is taken unless you approve.
      </Text>
      <Button className="mt-item min-h-[48px]" onPress={() => router.push("/loan-repay-consent")}>
        Review the request
      </Button>
    </View>
  );
}
