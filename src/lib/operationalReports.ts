export const OPERATIONAL_REPORTS_PERMISSION = 'Operational Reports';

/** Operational Reports is a narrow grant: it never implies general Reports, Finance, HR or security access. */
export const hasOperationalReportsAccess = (permissions: string[] | null | undefined) =>
  (permissions ?? []).includes(OPERATIONAL_REPORTS_PERMISSION);
