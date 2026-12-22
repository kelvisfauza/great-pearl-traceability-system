// Who is texted when buying prices are approved. Mirrors the website's Price Approval panel.

/** One form per Uganda number, so the same person is never texted twice. */
export function normalizePhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("256")) return `+${digits}`;
  if (digits.startsWith("0")) return `+256${digits.slice(1)}`;
  if (digits.length === 9) return `+256${digits}`;
  return `+${digits}`;
}

export function dedupePhones(phones: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const phone of phones) {
    if (!phone) continue;
    const key = normalizePhone(phone);
    if (key.length < 12 || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

const isTrainee = (role?: string | null) => !!role && /trainee|intern/i.test(role);

export interface PriceTexts {
  staff: string[];
  trainees: string[];
  suppliers: string[];
}

/** Staff first, trainees on every number they registered, then suppliers who are not also staff. */
export function priceRecipients(
  employees: { phone: string | null; alt_phone?: string | null; role?: string | null }[],
  supplierPhones: (string | null | undefined)[],
): PriceTexts {
  const trainees = dedupePhones(employees.filter((person) => isTrainee(person.role)).flatMap((person) => [person.phone, person.alt_phone ?? null]));
  const traineeSet = new Set(trainees);
  const staff = dedupePhones(employees.filter((person) => person.phone && !isTrainee(person.role)).map((person) => person.phone)).filter((phone) => !traineeSet.has(phone));
  const staffSet = new Set(staff);
  const suppliers = dedupePhones(supplierPhones).filter((phone) => !staffSet.has(phone));
  return { staff, trainees, suppliers };
}

/** Runs the jobs a few at a time, in order, and never stops for one that fails. */
export async function inTurn<T>(items: T[], atOnce: number, job: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++]!;
      try {
        await job(item);
      } catch {
        // Counted by the job itself.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, items.length)) }, worker));
}
