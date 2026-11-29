type EmployeeIdentity = { email?: string | null };
type LimitResponse = { data: any; error: { message: string } | null };

// Candidates without a saved email cannot be matched to salary/loan history.
export async function lookupLoanLimit(
  employee: EmployeeIdentity,
  invoke: (body: { employee_email: string }) => Promise<LimitResponse>,
): Promise<LimitResponse> {
  const email = typeof employee.email === 'string' ? employee.email.trim() : '';
  if (!email) {
    return { data: null, error: { message: 'No saved employee email. Update the staff record before assessment.' } };
  }
  try {
    const result = await invoke({ employee_email: email });
    if (result.error) return { data: null, error: result.error };
    if (!result.data || result.data.ok === false || result.data.error) {
      return { data: null, error: { message: result.data?.error || 'Assessment unavailable. Please retry.' } };
    }
    return result;
  } catch {
    return { data: null, error: { message: 'Assessment could not be loaded. Please retry.' } };
  }
}