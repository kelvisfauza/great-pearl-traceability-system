import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { activeGreeting, readGreeting, type SeasonalGreeting } from "@/lib/seasonalGreeting";

const KEY = ["seasonal-greeting"];

/** The saved greeting, readable before sign-in (greeting words only). A failed read shows no greeting. */
export const useSeasonalGreeting = () => {
  const query = useQuery({
    queryKey: KEY,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("seasonal_greeting");
      if (error) throw error;
      return readGreeting(data);
    },
  });
  return { ...query, saved: query.data ?? null, active: query.data ? activeGreeting(query.data, new Date()) : null };
};

export const useSaveSeasonalGreeting = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (greeting: SeasonalGreeting) => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await (supabase.from("system_settings" as any) as any)
        .upsert({ setting_key: "seasonal_greeting", setting_value: { ...greeting, changed_by: u.user?.email || "admin", changed_at: new Date().toISOString() }, updated_at: new Date().toISOString(), updated_by: u.user?.id }, { onConflict: "setting_key" })
        .select("setting_key");
      if (error) throw error;
      // A blocked save returns no rows instead of an error; confirm it was stored.
      if (!data?.length) throw new Error("You do not have permission to change this setting.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
};
