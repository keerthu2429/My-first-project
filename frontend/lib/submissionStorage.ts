// Monthly request submissions (mock mode: saved in this browser).
//
// Review workflow: Team Leader submits -> Reporting Manager approves or sends it
// back with comments -> Team Leader resubmits -> ... -> Approved.
// Every step is kept in `history`.

import type { RequestEvent } from "./requestStatus";

export type SubmissionStatus = "Submitted" | "Changes Requested" | "Approved";

export type TeamLeaderSubmission = {
  id: string;
  requestId: number;
  month: string;
  year: string;
  teamLeaderName: string;
  teamLeaderEmail: string;
  status: SubmissionStatus;
  submittedAt: string;
  reviewedAt?: string;
  managerComment: string;
  revision: number;
  history: RequestEvent[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  projects: any[];
};

const STORAGE_KEY = "monthlySubmissions_v2";

export function getSubmissions(): TeamLeaderSubmission[] {
  if (typeof window === "undefined") return [];

  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as TeamLeaderSubmission[];
    return list.map((item) => ({ ...item, history: item.history ?? [] }));
  } catch (error) {
    console.error("Unable to load submissions:", error);
    return [];
  }
}

function saveAll(submissions: TeamLeaderSubmission[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(submissions));
}

/** Team Leader submits, or resubmits after the Manager requested changes. */
export function saveSubmission(
  submission: Pick<
    TeamLeaderSubmission,
    "requestId" | "month" | "year" | "teamLeaderName" | "teamLeaderEmail" | "projects"
  >
): TeamLeaderSubmission {
  const submissions = getSubmissions();
  const id = `${submission.requestId}_${submission.teamLeaderEmail.toLowerCase()}`;
  const existing = submissions.find((item) => item.id === id);

  if (existing?.status === "Submitted") {
    throw new Error("This request is already submitted and waiting for review.");
  }
  if (existing?.status === "Approved") {
    throw new Error("This request is already approved.");
  }

  const at = new Date().toISOString();
  const revision = existing ? existing.revision + 1 : 1;

  const updated: TeamLeaderSubmission = {
    ...submission,
    id,
    status: "Submitted",
    submittedAt: at,
    reviewedAt: existing?.reviewedAt,
    managerComment: existing?.managerComment ?? "",
    revision,
    history: [
      ...(existing?.history ?? []),
      {
        at,
        action: revision > 1 ? `Resubmitted (revision ${revision})` : "Submitted",
        by: submission.teamLeaderName,
      },
    ],
  };

  saveAll([...submissions.filter((item) => item.id !== id), updated]);
  return updated;
}

/** Reporting Manager approves a submission or sends it back with comments. */
export function reviewSubmission(
  submissionId: string,
  decision: "Approved" | "Changes Requested",
  managerComment: string,
  reviewer = "Reporting Manager"
): TeamLeaderSubmission {
  const submissions = getSubmissions();
  const existing = submissions.find((item) => item.id === submissionId);

  if (!existing) throw new Error("Submission not found.");
  if (existing.status !== "Submitted") {
    throw new Error("Only submitted requests can be reviewed.");
  }

  const comment = managerComment.trim();
  if (decision === "Changes Requested" && !comment) {
    throw new Error("Please enter a comment explaining the changes needed.");
  }

  const at = new Date().toISOString();
  const updated: TeamLeaderSubmission = {
    ...existing,
    status: decision,
    managerComment: comment,
    reviewedAt: at,
    history: [...existing.history, { at, action: decision, by: reviewer, note: comment || undefined }],
  };

  saveAll(submissions.map((item) => (item.id === submissionId ? updated : item)));
  return updated;
}
