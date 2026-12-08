import { toISODate } from "./weeklyRequests";

/** Statuses shown for weekly and monthly requests. */
export type RequestStatus =
  | "Requested"
  | "Submitted"
  | "Changes Requested"
  | "Resubmitted"
  | "Approved"
  | "Not Submitted";

/** One step of a request's review history. */
export type RequestEvent = {
  at: string; // ISO timestamp
  action: string;
  by: string;
  note?: string;
};

/**
 * Maps a stored status to the status shown on screen.
 * - A submission after changes were requested (revision > 1) is "Resubmitted".
 * - A request never submitted by its deadline (or closed) is "Not Submitted".
 */
export function requestStatus(
  status: string,
  options: { revision?: number; deadline?: string; now?: Date } = {}
): RequestStatus {
  const { revision = 0, deadline, now = new Date() } = options;
  if (status === "Approved") return "Approved";
  if (status === "Changes Requested") return "Changes Requested";
  if (status === "Submitted" || status === "Resubmitted") {
    return revision > 1 ? "Resubmitted" : "Submitted";
  }
  if (status === "Closed") return "Not Submitted";
  if (deadline && toISODate(now) > deadline) return "Not Submitted";
  return "Requested";
}

/** The Team Leader can (re)submit. */
export const isOpenForTeamLeader = (status: RequestStatus) =>
  status === "Requested" || status === "Changes Requested";

/** Waiting for the Reporting Manager's review. */
export const isAwaitingReview = (status: RequestStatus) =>
  status === "Submitted" || status === "Resubmitted";

export const REQUEST_STATUSES: RequestStatus[] = [
  "Requested",
  "Submitted",
  "Changes Requested",
  "Resubmitted",
  "Approved",
  "Not Submitted",
];

export const REQUEST_STATUS_STYLES: Record<RequestStatus, string> = {
  Requested: "bg-orange-100 text-orange-700",
  Submitted: "bg-blue-100 text-blue-700",
  "Changes Requested": "bg-red-100 text-red-700",
  Resubmitted: "bg-purple-100 text-purple-700",
  Approved: "bg-green-100 text-green-700",
  "Not Submitted": "bg-gray-200 text-gray-700",
};

export const REQUEST_STATUS_TEXT: Record<RequestStatus, string> = {
  Requested: "text-orange-600",
  Submitted: "text-blue-600",
  "Changes Requested": "text-red-600",
  Resubmitted: "text-purple-600",
  Approved: "text-green-600",
  "Not Submitted": "text-gray-600",
};
