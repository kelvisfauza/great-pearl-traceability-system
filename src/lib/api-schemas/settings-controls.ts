import { z } from "zod/v4";

const Stamp = z.iso.datetime({ offset: true });

export const ControlFieldOut = z.object({
  key: z.string(),
  kind: z.enum(["switch", "number", "text", "time", "lines", "notes"]),
  label: z.string(),
  help: z.string().nullable(),
  unit: z.string().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  whole: z.boolean(),
  maxLength: z.number().nullable(),
  maxItems: z.number().nullable(),
});

/** One answer; only the part that matches the field's kind is filled. */
export const ControlValueOut = z.object({
  key: z.string(),
  on: z.boolean().nullable(),
  number: z.number().nullable(),
  text: z.string().nullable(),
  items: z.array(z.string()).nullable(),
});

export const SettingsControlInput = z.object({ id: z.string().min(1).max(40) });
export const SettingsControlOutput = z.object({
  id: z.string(),
  title: z.string(),
  intro: z.string(),
  note: z.string().nullable(),
  sections: z.array(z.object({ title: z.string(), intro: z.string().nullable(), fields: z.array(ControlFieldOut) })),
  values: z.array(ControlValueOut),
  /** Sent back with a save, so a save made on top of someone else's newer change is refused. */
  seen: z.string(),
  savedAt: Stamp.nullable(),
  savedBy: z.string().nullable(),
});

export const SaveSettingsControlInput = z.object({
  id: z.string().min(1).max(40),
  seen: z.string().max(80),
  values: z
    .array(
      z.object({
        key: z.string().min(1).max(80),
        on: z.boolean().optional(),
        number: z.number().optional(),
        text: z.string().max(2000).optional(),
        items: z.array(z.string().max(2000)).max(60).optional(),
      }),
    )
    .min(1)
    .max(80),
  /** Sent after the person read the warning a first save answered with. */
  agreed: z.boolean().optional(),
});
export const SaveSettingsControlOutput = z.object({
  ok: z.boolean(),
  message: z.string(),
  /** True when nothing was saved because the message is a warning to read first; send again with `agreed`. */
  needsAgreement: z.boolean(),
  control: SettingsControlOutput,
});

export const SettingsRecordsInput = z.object({ id: z.string().min(1).max(40) });
export const SettingsRecordsOutput = z.object({
  id: z.string(),
  title: z.string(),
  intro: z.string(),
  counts: z.array(z.object({ label: z.string(), value: z.string() })),
  rows: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      detail: z.string().nullable(),
      extra: z.string().nullable(),
      when: Stamp.nullable(),
      badge: z.string().nullable(),
      tone: z.enum(["plain", "good", "warn", "bad"]),
    }),
  ),
});
