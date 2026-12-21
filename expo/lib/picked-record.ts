/** The record a person tapped in a list, handed to the details screen without a second read. */
export interface PickedRecord {
  /** The screen title, such as "Transaction" or "Vendor record". */
  kind: string;
  title: string;
  /** Whose record it is: a staff member, an account or a vendor. */
  owner: string;
  amount: number;
  /** `true` money in, `false` money out, `null` when the amount is neither (a request, say). */
  moneyIn: boolean | null;
  at: string | null;
  details: { label: string; value: string }[];
}

let picked: PickedRecord | null = null;

export function pickRecord(record: PickedRecord) {
  picked = record;
}

export function pickedRecord(): PickedRecord | null {
  return picked;
}
