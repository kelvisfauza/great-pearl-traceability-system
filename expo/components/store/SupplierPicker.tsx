import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listStoreSuppliers, type ListStoreSuppliersOutput } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { filterNamed, mergeNamed } from "@/lib/offline/rules";
import { isOffline, readSaved, writeSaved } from "@/lib/offline/saved";

export type Supplier = ListStoreSuppliersOutput["suppliers"][number];
type Found = { kind: "loading" } | { kind: "error" } | { kind: "ready"; items: Supplier[]; saved?: boolean };
const SAVED = "store-suppliers";

/**
 * Picks a supplier from the saved supplier list: the most recent ones first, then by name as it is typed.
 * `onSignedOut` is handed a failed read and answers true when it was a lost sign-in it has dealt with.
 */
export function SupplierPicker({
  supplier,
  onChange,
  onSignedOut,
}: {
  supplier: Supplier | null;
  onChange: (supplier: Supplier | null) => void;
  onSignedOut: (error: unknown) => boolean;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found>({ kind: "loading" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (supplier) return;
    let current = true;
    const search = text.trim();
    const timer = setTimeout(
      () => {
        listStoreSuppliers(search ? { search } : {})
          .then(async (answer) => {
            if (current) setFound({ kind: "ready", items: answer.suppliers });
            // Every supplier this phone has been shown stays on it, to be picked with no connection.
            const saved = await readSaved<Supplier[]>(SAVED);
            await writeSaved(SAVED, mergeNamed(saved?.data ?? [], answer.suppliers));
          })
          .catch(async (error: unknown) => {
            if (!current || onSignedOut(error)) return;
            const saved = isOffline(error) ? await readSaved<Supplier[]>(SAVED) : null;
            if (!current) return;
            setFound(saved ? { kind: "ready", items: filterNamed(saved.data, search), saved: true } : { kind: "error" });
          });
      },
      search ? 300 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [onSignedOut, round, supplier, text]);

  if (supplier) {
    return (
      <View className="min-h-[56px] flex-row items-center gap-item rounded-card bg-card px-inset py-stack">
        <View className="flex-1">
          <Text className="font-body-semibold">{supplier.name}</Text>
          {supplier.phone ? <Text variant="caption">{supplier.phone}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change supplier"
          onPress={() => {
            setFound({ kind: "loading" });
            onChange(null);
          }}
          className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-3 active:bg-secondary"
        >
          <Text className="text-primary">Change</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <Input
        accessibilityLabel="Search supplier"
        placeholder="Type the supplier's name"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setFound({ kind: "loading" });
        }}
        autoCorrect={false}
        returnKeyType="search"
      />
      {found.kind === "loading" ? (
        <View accessibilityLabel="Loading suppliers" className="mt-stack gap-stack">
          {[0, 1, 2].map((i) => (
            <View key={i} className="min-h-[52px] rounded-card bg-muted" />
          ))}
        </View>
      ) : found.kind === "error" ? (
        <View className="mt-stack rounded-card bg-card p-inset">
          <Text>We could not load the suppliers.</Text>
          <Button
            variant="tinted"
            className="mt-item"
            onPress={() => {
              setFound({ kind: "loading" });
              setRound((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </View>
      ) : found.items.length === 0 ? (
        <Text variant="caption" className="mt-stack">
          {found.saved
            ? "No connection. Only suppliers this phone has shown before can be picked now."
            : text.trim()
              ? "No supplier has that name. New suppliers are added on the website."
              : "Type the supplier's name to find them."}
        </Text>
      ) : (
        <View className="mt-stack rounded-card bg-card">
          {found.items.map((item, index) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={item.name}
              onPress={() => {
                tick();
                setText("");
                onChange(item);
              }}
              className={`min-h-[52px] justify-center px-inset py-stack active:bg-secondary ${index > 0 ? "border-t-hairline border-border" : ""}`}
            >
              <Text className="font-body-medium">{item.name}</Text>
              {item.phone ? <Text variant="caption">{item.phone}</Text> : null}
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}
