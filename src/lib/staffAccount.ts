// Rules for making a new staff sign-in from Human Resources.
export const STAFF_PASSWORD_MIN = 8;

export function staffAccountProblem(entry: { name: string; email: string; phone: string; position: string; department: string; password?: string | undefined }): string | null {
  if (entry.name.trim().length < 2) return "Enter the person's full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email.trim())) return "Enter a working email address: the sign-in details are sent there.";
  if (entry.phone.trim() && !/^0\d{9}$/.test(entry.phone.replace(/[\s-]/g, ""))) return "Phone number: enter 10 digits starting with 0, or leave it empty.";
  if (entry.position.trim().length < 2) return "Enter the person's position.";
  if (entry.department.trim().length < 2) return "Enter the person's department.";
  if (entry.password !== undefined && entry.password.length < STAFF_PASSWORD_MIN) return `The password needs at least ${STAFF_PASSWORD_MIN} characters, or leave it empty for the system to make one.`;
  return null;
}

/** A password people can read off an email without mixing up letters: no 0/O, 1/l/I. */
export function makePassword(random: (max: number) => number): string {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789"];
  const all = sets.join("");
  const pick = (from: string) => from[random(from.length)] ?? "x";
  const chars = [...sets.map(pick), ...Array.from({ length: 7 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = random(i + 1);
    [chars[i], chars[j]] = [chars[j] ?? "x", chars[i] ?? "x"];
  }
  return chars.join("");
}

const last9 = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "").slice(-9);

/** Whether a job applicant is already a staff member: taken on before, or their email or phone is on a staff record. */
export function applicantHasAccount(applicant: { status: string; email: string | null; phone: string | null }, staff: { email: string | null; phone: string | null }[]): boolean {
  if (applicant.status === "Onboarded") return true;
  const email = (applicant.email ?? "").trim().toLowerCase();
  const phone = last9(applicant.phone);
  return staff.some((person) => (email !== "" && (person.email ?? "").trim().toLowerCase() === email) || (phone.length === 9 && last9(person.phone) === phone));
}
