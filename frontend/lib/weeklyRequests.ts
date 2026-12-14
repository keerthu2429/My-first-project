// Automatic request workflow (pure logic, no storage).
//
// The Reporting Manager picks how often requests go out (daily, twice a week,
// weekly or monthly), on which days, and how many days Team Leaders get to submit. On each send day
// every Team Leader gets one request. They submit their team update, the
// Manager approves or asks for changes, and the Team Leader can resubmit until
// the deadline. Anything not submitted by the deadline is closed with
// MISSED_REASON. Every step is kept in `history`.
//
// With a backend this runs as a scheduled job; in mock mode the app runs it
// whenever a page is open (see weeklyRequestsService.runScheduler).

import { formatDate } from "./format";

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
  weekStart: string; // Day the request was sent (start of its period), YYYY-MM-DD
  deadline: string; // Last day to submit, YYYY-MM-DD (end of day)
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
  /** Set once the "due today" reminder has been sent. */
  reminderSent?: boolean;
  history: WeeklyEvent[];
};

export type WeeklyLeader = { name: string; email: string };

export const MISSED_REASON = "Submission deadline missed";

/* ---------- Schedule settings ---------- */

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const FREQUENCIES = ["Daily", "Twice a week", "Weekly", "Monthly"] as const;
export type RequestFrequency = (typeof FREQUENCIES)[number];

export type RequestSchedule = {
  frequency: RequestFrequency;
  /**
   * Weekly: one day. Twice a week: two days. Daily: the days requests go out
   * (e.g. Monday to Friday). Not used for Monthly.
   */
  sendDays: Weekday[];
  /** Monthly only: day of the month the request is sent (1 to 28). */
  monthDay: number;
  /** Days after the send day that Team Leaders have to submit (0 = same day). */
  deadlineDays: number;
};

export const DEFAULT_SCHEDULES: Record<RequestFrequency, RequestSchedule> = {
  Daily: {
    frequency: "Daily",
    sendDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    monthDay: 1,
    deadlineDays: 0,
  },
  "Twice a week": {
    frequency: "Twice a week",
    sendDays: ["Monday", "Thursday"],
    monthDay: 1,
    deadlineDays: 2,
  },
  Weekly: { frequency: "Weekly", sendDays: ["Monday"], monthDay: 1, deadlineDays: 6 },
  Monthly: { frequency: "Monthly", sendDays: [], monthDay: 1, deadlineDays: 7 },
};

/** Older saved names. */
const LEGACY_FREQUENCIES: Record<string, RequestFrequency> = {
  "Once a week": "Weekly",
  "Every 7 Days": "Weekly",
};

const dayIndex = (day: Weekday) => WEEKDAYS.indexOf(day); // Mon = 0 ... Sun = 6
const weekdayOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
};

/** Send days in week order, without duplicates. */
export function sortDays(days: Weekday[]) {
  return [...new Set(days)].sort((a, b) => dayIndex(a) - dayIndex(b));
}

/** Monthly deadlines must close before the shortest month's next request. */
const MONTHLY_MAX_DEADLINE = 27;

/**
 * Longest deadline allowed: the request must close before the next one is sent,
 * so the limit is the shortest gap between send days minus one.
 */
export function maxDeadlineDays(schedule: Pick<RequestSchedule, "frequency" | "sendDays">) {
  if (schedule.frequency === "Monthly") return MONTHLY_MAX_DEADLINE;
  const days = sortDays(schedule.sendDays).map(dayIndex);
  if (days.length <= 1) return 6;
  let gap = 7;
  days.forEach((day, i) => {
    const next = i + 1 < days.length ? days[i + 1] : days[0] + 7;
    gap = Math.min(gap, next - day);
  });
  return gap - 1;
}

/** Checks a schedule and returns a cleaned copy, or throws a readable error. */
export function validateSchedule(input: RequestSchedule): RequestSchedule {
  const frequency = LEGACY_FREQUENCIES[input.frequency] ?? input.frequency;
  if (!FREQUENCIES.includes(frequency)) {
    throw new Error("Please choose how often requests are sent.");
  }
  const sendDays =
    frequency === "Monthly"
      ? []
      : sortDays((input.sendDays ?? []).filter((day) => WEEKDAYS.includes(day)));
  if (frequency === "Weekly" && sendDays.length !== 1) throw new Error("Please choose a send day.");
  if (frequency === "Twice a week" && sendDays.length !== 2) {
    throw new Error("Please choose two different send days.");
  }
  if (frequency === "Daily" && sendDays.length === 0) {
    throw new Error("Please choose at least one day for daily requests.");
  }
  const monthDay = Math.floor(Number(input.monthDay ?? 1));
  if (frequency === "Monthly" && (!Number.isFinite(monthDay) || monthDay < 1 || monthDay > 28)) {
    throw new Error("Please choose a day of the month from 1 to 28.");
  }
  const deadlineDays = Math.floor(Number(input.deadlineDays));
  const max = maxDeadlineDays({ frequency, sendDays });
  if (!Number.isFinite(deadlineDays) || deadlineDays < 0 || deadlineDays > max) {
    throw new Error(
      `The deadline must be 0 to ${max} day${max === 1 ? "" : "s"} after the send day, so it closes before the next request.`
    );
  }
  return {
    frequency,
    sendDays,
    monthDay: frequency === "Monthly" ? monthDay : 1,
    deadlineDays,
  };
}

const monthDate = (year: number, month: number, day: number) =>
  toISODate(new Date(year, month, day));

/** Most recent send day on or before `today` (YYYY-MM-DD). */
export function currentCycleStart(today: string, schedule: RequestSchedule) {
  if (schedule.frequency === "Monthly") {
    const [y, m, d] = today.split("-").map(Number);
    return d >= schedule.monthDay
      ? monthDate(y, m - 1, schedule.monthDay)
      : monthDate(y, m - 2, schedule.monthDay);
  }
  const days = new Set(schedule.sendDays.map(dayIndex));
  for (let back = 0; back < 7; back++) {
    const date = addDays(today, -back);
    if (days.has(weekdayOf(date))) return date;
  }
  return today;
}

/** Next send day strictly after `today` (YYYY-MM-DD). */
export function nextSendDate(today: string, schedule: RequestSchedule) {
  if (schedule.frequency === "Monthly") {
    const [y, m, d] = today.split("-").map(Number);
    return d < schedule.monthDay
      ? monthDate(y, m - 1, schedule.monthDay)
      : monthDate(y, m, schedule.monthDay);
  }
  const days = new Set(schedule.sendDays.map(dayIndex));
  for (let ahead = 1; ahead <= 7; ahead++) {
    const date = addDays(today, ahead);
    if (days.has(weekdayOf(date))) return date;
  }
  return addDays(today, 7);
}

/** "Weekly · Monday", "Monthly · day 5", "Daily · Mon–Fri" style summary. */
export function scheduleSummary(schedule: RequestSchedule) {
  if (schedule.frequency === "Monthly") return `Monthly · day ${schedule.monthDay}`;
  const days = sortDays(schedule.sendDays);
  const short = (day: Weekday) => day.slice(0, 3);
  const weekdays = DEFAULT_SCHEDULES.Daily.sendDays;
  const label =
    schedule.frequency === "Daily"
      ? days.length === 7
        ? "Every day"
        : days.join() === weekdays.join()
          ? "Mon–Fri"
          : days.map(short).join(", ")
      : days.join(" & ");
  return `${schedule.frequency} · ${label}`;
}

/** Whole days from `today` to `deadline` (0 = due today, negative = passed). */
export function daysLeft(deadline: string, today: string) {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(deadline) - toUtc(today)) / 86_400_000);
}

/**
 * Short text such as "Due today", "2 days left" or "Deadline passed".
 * Pass `today` (YYYY-MM-DD) when rendering so the clock is read outside render.
 */
export function deadlineLabel(deadline: string, today = toISODate(new Date())) {
  const left = daysLeft(deadline, today);
  if (left < 0) return "Deadline passed";
  if (left === 0) return "Due today";
  if (left === 1) return "Due tomorrow";
  return `${left} days left`;
}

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
 * 1. closes open requests whose deadline has passed (MISSED_REASON);
 * 2. when `remind` is on, marks open requests due today for a reminder;
 * 3. when enabled, sends the current period's request (latest send day) to
 *    every Team Leader who has none. Its deadline is send day + deadlineDays,
 *    and never earlier than today.
 * Safe to run any number of times.
 */
export function runWeeklyCycle(
  requests: WeeklyRequest[],
  leaders: WeeklyLeader[],
  now: Date,
  enabled: boolean,
  schedule: RequestSchedule = DEFAULT_SCHEDULES.Weekly,
  remind = true
) {
  const today = toISODate(now);
  const at = now.toISOString();
  const closed: WeeklyRequest[] = [];
  const sent: WeeklyRequest[] = [];
  const reminded: WeeklyRequest[] = [];

  const next = requests.map((request) => {
    if (!OPEN_STATUSES.includes(request.status)) return request;
    // Reminder on the deadline day (not for requests sent the same day).
    if (remind && today === request.deadline && request.weekStart !== today && !request.reminderSent) {
      const updated = { ...request, reminderSent: true };
      reminded.push(updated);
      return updated;
    }
    if (today <= request.deadline) return request;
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
    const weekStart = currentCycleStart(today, schedule);
    const computed = addDays(weekStart, schedule.deadlineDays);
    const deadline = computed < today ? today : computed;
    const existing = new Set(next.map((request) => request.id));

    leaders.forEach((leader) => {
      const id = weeklyRequestId(weekStart, leader.email);
      if (existing.has(id)) return;
      existing.add(id);

      const request: WeeklyRequest = {
        id,
        weekStart,
        deadline,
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

  return { requests: next, sent, closed, reminded };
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
        ? "This request is closed."
        : "This request has already been submitted."
    );
  }
  if (toISODate(now) > request.deadline) {
    throw new Error("The submission deadline for this request has passed.");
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

/**
 * Manager changes the deadline of a request that is still open. The new date
 * cannot be before the send day or before today.
 */
export function changeDeadline(
  request: WeeklyRequest,
  deadline: string,
  now: Date
): WeeklyRequest {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    throw new Error("Please choose a valid deadline date.");
  }
  if (request.status === "Closed" || request.status === "Approved") {
    throw new Error("The deadline can only be changed while the request is open.");
  }
  const today = toISODate(now);
  if (deadline < today) throw new Error("The deadline cannot be in the past.");
  if (deadline < request.weekStart) {
    throw new Error("The deadline cannot be before the request was sent.");
  }
  if (deadline === request.deadline) return request;

  const at = now.toISOString();
  return {
    ...request,
    deadline,
    reminderSent: deadline === today ? request.reminderSent : false,
    history: [
      ...request.history,
      { at, action: `Deadline changed to ${formatDate(deadline)}`, by: "Reporting Manager" },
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
