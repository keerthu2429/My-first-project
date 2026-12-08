// Automatic weekly request workflow (pure logic, no storage).
//
// Each week (Monday to Sunday) every Team Leader gets one request. They submit
// weekly details, the Manager approves or asks for changes, and the Team Leader
// can resubmit until the week ends. Anything not submitted by the end of the
// week is closed with MISSED_REASON. Every step is kept in `history`.
//
// With a backend this runs as a scheduled job; in mock mode the app runs it
// whenever a page is open (see weeklyRequestsService.runScheduler).

export type WeeklyStatus =
  | "Pending"
  | "Submitted"
  | "Changes Requested"
  | "Approved"
  | "Closed";

export type WeeklyEvent = {
  at: string; // ISO timestamp
  action: string;
  by: string;
  note?: string;
};

/** Team update submitted from My Team Update for the week. */
export type WeeklyDetails = {
  teamSize: number;
  billableCount: number;
  projectCount: number;
  /** Snapshot of the Team Leader's projects and employees (TeamUpdateProject[]). */
  projects?: unknown[];
  /* Older text-based submissions */
  workCompleted?: string;
  nextWeekPlan?: string;
  blockers?: string;
};

export type WeeklyRequest = {
  id: string; // `${weekStart}_${teamLeaderEmail}`
  weekStart: string; // Monday, YYYY-MM-DD
  deadline: string; // Sunday, YYYY-MM-DD (end of day)
  teamLeaderName: string;
  teamLeaderEmail: string;
  status: WeeklyStatus;
  sentAt: string;
  submittedAt?: string;
  revision: number;
  details?: WeeklyDetails;
  managerComment: string;
  reviewedAt?: string;
  closedAt?: string;
  closureReason?: string;
  history: WeeklyEvent[];
};

export type WeeklyLeader = { name: string; email: string };

export const MISSED_REASON = "Weekly submission deadline missed";

/** Statuses that still need the Team Leader to (re)submit. */
export const OPEN_STATUSES: WeeklyStatus[] = ["Pending", "Changes Requested"];

/** Local calendar date as YYYY-MM-DD (not UTC, so late evenings stay on the right day). */
export function toISODate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

/** Monday of the week containing `date`. */
export function weekStartOf(date: Date) {
  const offset = (date.getDay() + 6) % 7; // Mon = 0 ... Sun = 6
  return toISODate(new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset));
}

const normalize = (email: string) => email.trim().toLowerCase();

export function weeklyRequestId(weekStart: string, email: string) {
  return `${weekStart}_${normalize(email)}`;
}

/**
 * One scheduler pass:
 * 1. closes open requests whose week has ended (MISSED_REASON);
 * 2. when enabled, sends this week's request to every Team Leader who has none.
 * Safe to run any number of times.
 */
export function runWeeklyCycle(
  requests: WeeklyRequest[],
  leaders: WeeklyLeader[],
  now: Date,
  enabled: boolean
) {
  const today = toISODate(now);
  const at = now.toISOString();
  const closed: WeeklyRequest[] = [];
  const sent: WeeklyRequest[] = [];

  const next = requests.map((request) => {
    if (!OPEN_STATUSES.includes(request.status) || today <= request.deadline) {
      return request;
    }
    const updated: WeeklyRequest = {
      ...request,
      status: "Closed",
      closedAt: at,
      closureReason: MISSED_REASON,
      history: [
        ...request.history,
        { at, action: "Closed", by: "System", note: MISSED_REASON },
      ],
    };
    closed.push(updated);
    return updated;
  });

  if (enabled) {
    const weekStart = weekStartOf(now);
    const existing = new Set(next.map((request) => request.id));

    leaders.forEach((leader) => {
      const id = weeklyRequestId(weekStart, leader.email);
      if (existing.has(id)) return;
      existing.add(id);

      const request: WeeklyRequest = {
        id,
        weekStart,
        deadline: addDays(weekStart, 6),
        teamLeaderName: leader.name,
        teamLeaderEmail: normalize(leader.email),
        status: "Pending",
        sentAt: at,
        revision: 0,
        managerComment: "",
        history: [{ at, action: "Request sent", by: "System" }],
      };
      sent.push(request);
      next.push(request);
    });
  }

  return { requests: next, sent, closed };
}

/** Team Leader submits (or resubmits after changes were requested). */
export function submitWeekly(
  request: WeeklyRequest,
  details: WeeklyDetails,
  now: Date
): WeeklyRequest {
  if (!OPEN_STATUSES.includes(request.status)) {
    throw new Error(
      request.status === "Closed"
        ? "This weekly request is closed."
        : "This weekly request has already been submitted."
    );
  }
  if (toISODate(now) > request.deadline) {
    throw new Error("The submission deadline for this week has passed.");
  }
  if (details.teamSize <= 0) {
    throw new Error("There are no employees to submit.");
  }

  const at = now.toISOString();
  const revision = request.revision + 1;

  return {
    ...request,
    status: "Submitted",
    submittedAt: at,
    revision,
    details,
    history: [
      ...request.history,
      {
        at,
        action: revision === 1 ? "Submitted" : `Resubmitted (revision ${revision})`,
        by: request.teamLeaderName,
      },
    ],
  };
}

/** Manager approves a submission or sends it back for changes. */
export function reviewWeekly(
  request: WeeklyRequest,
  decision: "Approved" | "Changes Requested",
  comment: string,
  now: Date
): WeeklyRequest {
  if (request.status !== "Submitted") {
    throw new Error("Only submitted weekly requests can be reviewed.");
  }
  if (decision === "Changes Requested" && !comment.trim()) {
    throw new Error("Please enter a comment explaining the changes needed.");
  }

  const at = now.toISOString();
  return {
    ...request,
    status: decision,
    managerComment: comment.trim(),
    reviewedAt: at,
    history: [
      ...request.history,
      { at, action: decision, by: "Reporting Manager", note: comment.trim() || undefined },
    ],
  };
}
