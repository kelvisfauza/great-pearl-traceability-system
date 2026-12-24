// The phone's Notifications list: a person's own saved system notifications (the website's bell).
export const NOTICE_LIST_SIZE = 60;

export interface NoticeRow {
  id: string;
  title: string | null;
  message: string | null;
  type: string | null;
  priority: string | null;
  is_read: boolean | null;
  created_at: string;
}

export function toNotice(row: NoticeRow) {
  return {
    id: row.id,
    title: (row.title ?? "").trim() || "Notification",
    message: (row.message ?? "").trim(),
    type: (row.type ?? "").trim() || "system",
    urgent: ["high", "urgent", "critical"].includes((row.priority ?? "").trim().toLowerCase()),
    read: row.is_read === true,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** A notification names its person by account, and some older ones by staff record; both are that person's. */
export function noticeOwners(userId: string, employeeId: string | null | undefined): string[] {
  return employeeId && employeeId !== userId ? [userId, employeeId] : [userId];
}
