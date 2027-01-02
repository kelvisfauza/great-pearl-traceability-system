import { useEffect, useState } from "react";
import { Loader2, PartyPopper } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useSaveSeasonalGreeting, useSeasonalGreeting } from "@/hooks/useSeasonalGreeting";
import { HEADLINE_MAX, LOOK_LABEL, LOOK_WORDS, MESSAGE_MAX, SEASON_LOOKS, greetingProblem, greetingStatus, type SeasonLook, type SeasonalGreeting } from "@/lib/seasonalGreeting";

const EMPTY: SeasonalGreeting = { look: "none", headline: "", message: "", starts: "", ends: "", celebrate: true };

export default function SeasonalGreetingSettings() {
  const { saved, isLoading, isError, refetch } = useSeasonalGreeting();
  const save = useSaveSeasonalGreeting();
  const [draft, setDraft] = useState<SeasonalGreeting>(EMPTY);

  useEffect(() => {
    if (saved) setDraft(saved);
  }, [saved]);

  const set = (patch: Partial<SeasonalGreeting>) => setDraft((current) => ({ ...current, ...patch }));
  const pickLook = (look: SeasonLook) => {
    // Choosing a look offers its usual words, without overwriting words already typed for it.
    const words = look === "none" ? null : LOOK_WORDS[look];
    set({ look, ...(words && (!draft.headline || draft.look !== look) && words.headline ? { headline: words.headline, message: words.message } : {}) });
  };
  const problem = greetingProblem(draft);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved ?? EMPTY);

  const onSave = async () => {
    if (problem) return;
    try {
      await save.mutateAsync({ ...draft, headline: draft.headline.trim(), message: draft.message.trim() });
      toast.success("Seasonal greeting saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The greeting could not be saved. Try again.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PartyPopper className="h-5 w-5 text-primary" />
          Seasonal greeting
        </CardTitle>
        <CardDescription>
          The greeting on the sign-in page and the celebration staff see once after signing in. It shows only from the first day to the last day, then stops on its own.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center py-6 text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…</div>
        ) : isError ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">The saved greeting could not be read.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="season-look">Occasion</Label>
              <Select value={draft.look} onValueChange={(value) => pickLook(value as SeasonLook)}>
                <SelectTrigger id="season-look" className="max-w-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SEASON_LOOKS.map((look) => <SelectItem key={look} value={look}>{LOOK_LABEL[look]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {draft.look !== "none" ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="season-headline">Greeting</Label>
                  <Input id="season-headline" value={draft.headline} maxLength={HEADLINE_MAX} placeholder="Happy Independence Day" onChange={(event) => set({ headline: event.target.value })} />
                  <p className="text-xs text-muted-foreground">After sign-in the person's first name is added, for example "{draft.headline || "Happy New Year"}, Denis!"</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="season-message">Message under it</Label>
                  <Input id="season-message" value={draft.message} maxLength={MESSAGE_MAX} placeholder="Wishing you a prosperous year ahead" onChange={(event) => set({ message: event.target.value })} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="season-starts">First day</Label>
                    <Input id="season-starts" type="date" value={draft.starts} onChange={(event) => set({ starts: event.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="season-ends">Last day</Label>
                    <Input id="season-ends" type="date" value={draft.ends} min={draft.starts || undefined} onChange={(event) => set({ ends: event.target.value })} />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                  <div className="min-w-0">
                    <Label htmlFor="season-celebrate">Celebration after sign-in</Label>
                    <p className="text-xs text-muted-foreground">{draft.look === "christmas" ? "Falling snow" : "Fireworks"} with the greeting, once per sign-in. Off keeps only the words on the sign-in page.</p>
                  </div>
                  <Switch id="season-celebrate" checked={draft.celebrate} onCheckedChange={(celebrate) => set({ celebrate })} />
                </div>
              </>
            ) : null}

            <p className="text-sm text-muted-foreground" data-testid="season-status">{problem ?? greetingStatus(draft, new Date())}</p>
            <Button onClick={onSave} disabled={!!problem || !changed || save.isPending}>
              {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save greeting
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
