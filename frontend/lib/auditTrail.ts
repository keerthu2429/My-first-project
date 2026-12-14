// Audit Trail: a read-only record of every change made in the system.
//
// With the backend, every create / update / delete API writes the record and
// the screen reads GET /audit-logs. In mock mode the changes are recorded here,
// in this browser, by the data services (lib/api/services.ts).

export type AuditUser = {
  id: number;
  name: string;
  email: string;
  role: string; // "Manager" | "Team Leader" | "System"
};

export type AuditRecord = {
  id: number;
  timestamp: string; // ISO 8601 UTC
  changedBy: AuditUser;
  action: string; // e.g. "Allocation Updated"
  entity: string; // e.g. "Allocation"
  entityId: string;
  details: string;
};

export type AuditFilters = {
  userId?: number | "";
  from?: string; // YYYY-MM-DD (local day, inclusive)
  to?: string; // YYYY-MM-DD (local day, inclusive)
};

export const AUDIT_STORAGE_KEY = "auditTrail_v1";
export const AUDIT_UPDATED_EVENT = "auditTrailUpdated";
/** Mock mode keeps the newest records only, so browser storage cannot fill up. */
const MAX_RECORDS = 5000;

export const SYSTEM_USER: AuditUser = { id: 0, name: "System", email: "", role: "System" };

function readRecords(): AuditRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(AUDIT_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? (parsed as AuditRecord[]) : [];
  } catch {
    return [];
  }
}

/** The signed-in user (read directly so this module has no dependency on auth.ts). */
function currentUser(): AuditUser {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    if (user && typeof user.name === "string") {
      return { id: Number(user.id) || 0, name: user.name, email: user.email ?? "", role: user.role ?? "" };
    }
  } catch {
    // fall through
  }
  return SYSTEM_USER;
}

/**
 * Adds one record (mock mode). Records are only ever appended: nothing in the
 * app edits or deletes them.
 */
export function recordAudit(
  action: string,
  entity: string,
  entityId: string | number,
  details: string,
  changedBy: AuditUser = currentUser()
) {
  if (typeof window === "undefined") return;
  const records = readRecords();
  const record: AuditRecord = {
    id: Math.max(0, ...records.map((item) => item.id)) + 1,
    timestamp: new Date().toISOString(),
    changedBy,
    action,
    entity,
    entityId: String(entityId),
    details,
  };
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify([...records, record].slice(-MAX_RECORDS)));
    window.dispatchEvent(new Event(AUDIT_UPDATED_EVENT));
  } catch (error) {
    console.error("Unable to record audit entry:", error);
  }
}

/** YYYY-MM-DD of the timestamp in the user's local time. */
export function localDay(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Newest first, filtered by user and date range. */
export function filterAudit(records: AuditRecord[], filters: AuditFilters) {
  return records
    .filter((record) => filters.userId === undefined || filters.userId === "" || record.changedBy.id === filters.userId)
    .filter((record) => !filters.from || localDay(record.timestamp) >= filters.from)
    .filter((record) => !filters.to || localDay(record.timestamp) <= filters.to)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id - a.id);
}

/** Everyone who appears in the records, by name. */
export function auditUsers(records: AuditRecord[]) {
  const users = new Map<number, AuditUser>();
  records.forEach((record) => users.set(record.changedBy.id, record.changedBy));
  return [...users.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const listAuditRecords = readRecords;

export const formatAuditDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export const formatAuditTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const roleLabel = (role: string) => (role === "Manager" ? "Reporting Manager" : role);

/** Colour group for the action badge. */
export function actionTone(action: string): "add" | "remove" | "change" | "approve" | "session" | "other" {
  if (/Signed (In|Out)/.test(action)) return "session";
  if (/Removed|Closed|Changes Requested/.test(action)) return "remove";
  if (/Approved|Submitted|Resubmitted/.test(action)) return "approve";
  if (/Added|Created|Sent/.test(action)) return "add";
  if (/Updated|Changed|Saved|Reset|Enabled|Disabled/.test(action)) return "change";
  return "other";
}
