import { useState } from "react";
import { View } from "react-native";

import { Choice } from "@/components/ui/Choice";
import { MonthGrid } from "@/components/ui/MonthGrid";
import { Text } from "@/components/ui/Text";
import { dayLabel } from "@/lib/format";

const NO_MARKS = {};

const parts = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return { year: year ?? 0, month: month ?? 1, date: date ?? 1 };
};

/** The day `days` before a YYYY-MM-DD day. */
export function dayBefore(day: string, days: number): string {
  const { year, month, date } = parts(day);
  return new Date(Date.UTC(year, month - 1, date - days)).toISOString().slice(0, 10);
}

/**
 * The day a record is for: today, yesterday, or any earlier day picked from a calendar. Days after `today`
 * cannot be picked. Days are YYYY-MM-DD.
 */
export function DayField({ label, value, today, onChange }: { label: string; value: string; today: string; onChange: (day: string) => void }) {
  const yesterday = dayBefore(today, 1);
  const [other, setOther] = useState(value !== today && value !== yesterday);
  const mode = other ? "other" : value === today ? "today" : "yesterday";
  const now = parts(today);
  return (
    <View className="gap-stack">
      <Choice
        label={label}
        value={mode}
        options={[
          { value: "today", label: "Today" },
          { value: "yesterday", label: "Yesterday" },
          { value: "other", label: "Other day" },
        ]}
        onChange={(next) => {
          setOther(next === "other");
          if (next !== "other") onChange(next === "today" ? today : yesterday);
        }}
      />
      {other ? (
        <View className="rounded-card bg-card py-stack">
          <MonthGrid
            marks={NO_MARKS}
            selected={value}
            today={new Date(now.year, now.month - 1, now.date)}
            onSelect={(key) => {
              if (key <= today) onChange(key);
            }}
          />
        </View>
      ) : null}
      <Text variant="caption" accessibilityLabel={`${label}: ${dayLabel(value)}`}>
        {dayLabel(value)}
      </Text>
    </View>
  );
}
