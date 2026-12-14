
"use client";

import { useEffect, useState, type FormEvent } from "react";

import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import WeeklyRequestsPanel, { WeeklyRequestModal, canChangeDeadline } from "./WeeklyRequestsPanel";
import {
  RequestTimeline,
  StatusBadge,
  weeklyStatus,
  formatTimestamp,
  formatWeekRange,
} from "../../components/WeeklyRequestParts";

import {
  managerRequestsService,
  submissionsService,
  weeklyRequestsService,
  type TeamLeaderSubmission,
  type WeeklyRequest,
} from "../../../lib/api/services";
import type { ManagerRequest } from "../../../lib/api/types";
import { formatDate } from "../../../lib/format";
import {
  REQUEST_STATUSES,
  isAwaitingReview,
  requestStatus,
  type RequestStatus,
} from "../../../lib/requestStatus";
import { deadlineLabel, toISODate } from "../../../lib/weeklyRequests";

type TeamLeader = {
  id: number;
  name: string;
  email: string;
};

type RecipientStatus = {
  name: string;
  email: string;
  status: RequestStatus;
  submission?: TeamLeaderSubmission;
};

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const normalize = (email: string) => email.trim().toLowerCase();

const TYPE_FILTERS = ["All", "Automatic", "Monthly"] as const;
type TypeFilter = (typeof TYPE_FILTERS)[number];
const STATUS_FILTERS: ("All" | RequestStatus)[] = ["All", ...REQUEST_STATUSES];

/** One row of the shared Request History: one Team Leader on one sent request. */
type HistoryRow = {
  key: string;
  kind: "Automatic" | "Monthly";
  name: string;
  period: string;
  teamLeader: string;
  status: RequestStatus;
  sentAt?: string;
  deadline: string;
  /** Show the countdown under the deadline (request still open). */
  open: boolean;
  submittedAt?: string;
  revision: number;
  approvedAt?: string;
  closureReason?: string;
  /** Opens the detail / review popup; absent when there is nothing to show yet. */
  view?: () => void;
};

export default function Requests() {
  const [activeMenu, setActiveMenu] = useState("Requests");

  const [history, setHistory] = useState<ManagerRequest[]>([]);
  const [teamLeaders, setTeamLeaders] = useState<TeamLeader[]>([]);
  const [submissions, setSubmissions] = useState<TeamLeaderSubmission[]>([]);
  const [weeklyRequests, setWeeklyRequests] = useState<WeeklyRequest[]>([]);

  const [viewing, setViewing] = useState<{
    request: ManagerRequest;
    recipient: RecipientStatus;
  } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);

  // Monthly requests, Team Leaders and submissions (mock JSON or API).
  useEffect(() => {
    const load = () => {
      managerRequestsService
        .getAll()
        .then((data) => {
          setTeamLeaders(data.teamLeaders);
          setHistory(data.requestHistory);
          // Dashboard "Request an Update" opens the create form (?create=monthly).
          const params = new URLSearchParams(window.location.search);
          if (params.get("create") === "monthly") {
            setShowCreateModal(true);
            window.history.replaceState(null, "", window.location.pathname);
          }
        })
        .catch((error) => console.error("Unable to load requests:", error));

      submissionsService
        .list()
        .then(setSubmissions)
        .catch((error) => console.error("Unable to load submissions:", error));
    };

    load();
    window.addEventListener("storage", load);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("focus", load);
    };
  }, []);

  // Weekly requests (for the summary cards).
  useEffect(() => {
    const loadWeekly = () => {
      weeklyRequestsService
        .list()
        .then(setWeeklyRequests)
        .catch((error) => console.error("Unable to load weekly requests:", error));
    };

    loadWeekly();
    window.addEventListener("weeklyRequestsUpdated", loadWeekly);
    window.addEventListener("focus", loadWeekly);
    return () => {
      window.removeEventListener("weeklyRequestsUpdated", loadWeekly);
      window.removeEventListener("focus", loadWeekly);
    };
  }, []);

  // Create request modal


  const [reportName, setReportName] = useState("");
  const [deadline, setDeadline] = useState("");
  const [selectedLeaders, setSelectedLeaders] = useState<string[]>([]);
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  const today = toISODate(new Date());

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setReportName("");
    setDeadline("");
    setSelectedLeaders([]);
    setCreateError("");
  };

  // Status of every Team Leader a monthly request was sent to.
  const recipientsOf = (request: ManagerRequest): RecipientStatus[] =>
    (request.recipientEmails ?? []).map((email) => {
      const leader = teamLeaders.find((item) => normalize(item.email) === normalize(email));
      const submission = submissions.find(
        (item) => item.requestId === request.id && normalize(item.teamLeaderEmail) === normalize(email)
      );
      return {
        name: leader?.name ?? email,
        email,
        status: requestStatus(submission?.status ?? "Requested", {
          revision: submission?.revision,
          deadline: request.deadline,
        }),
        submission,
      };
    });

  // Shared Request History: automatic and monthly requests, newest first.
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | RequestStatus>("All");
  const [viewingWeeklyId, setViewingWeeklyId] = useState<string | null>(null);
  const viewingWeekly = weeklyRequests.find((item) => item.id === viewingWeeklyId) ?? null;

  const historyRows: HistoryRow[] = [
    ...weeklyRequests.map((item): HistoryRow => ({
      key: `w_${item.id}`,
      kind: "Automatic",
      name: "Automatic Request",
      period: formatWeekRange(item),
      teamLeader: item.teamLeaderName,
      status: weeklyStatus(item),
      sentAt: item.sentAt,
      deadline: item.deadline,
      open: canChangeDeadline(item) && item.status !== "Submitted",
      submittedAt: item.submittedAt,
      revision: item.revision,
      approvedAt: item.status === "Approved" ? item.reviewedAt : undefined,
      closureReason: item.closureReason,
      view: () => {
        setViewingWeeklyId(item.id);
        setReviewNotice("");
      },
    })),
    ...history.flatMap((request) =>
      recipientsOf(request).map((recipient): HistoryRow => {
        const submission = recipient.submission;
        return {
          key: `m_${request.id}_${recipient.email}`,
          kind: "Monthly",
          name: request.type,
          period: `${request.month} ${request.year}`,
          teamLeader: recipient.name,
          status: recipient.status,
          // Older requests have no sentAt; their id is the creation time.
          sentAt: request.sentAt ?? (request.id > 1e12 ? new Date(request.id).toISOString() : undefined),
          deadline: request.deadline,
          open: !submission || submission.status === "Changes Requested",
          submittedAt: submission?.submittedAt,
          revision: submission?.revision ?? 0,
          approvedAt: submission?.status === "Approved" ? submission.reviewedAt : undefined,
          view: submission ? () => openSubmission(request, recipient) : undefined,
        };
      })
    ),
  ]
    .filter((row) => typeFilter === "All" || row.kind === typeFilter)
    .filter((row) => statusFilter === "All" || row.status === statusFilter)
    .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));

  // Summary card values.
  // Latest automatic request period (the list is sorted newest first).
  const latestPeriod = weeklyRequests[0]?.weekStart;
  const thisWeek = weeklyRequests.filter((request) => request.weekStart === latestPeriod);
  const weeklyApproved = thisWeek.filter((request) => weeklyStatus(request) === "Approved").length;
  const weeklyAwaiting = thisWeek.filter((request) => isAwaitingReview(weeklyStatus(request))).length;
  const latestMonthly = history[0];
  const latestRecipients = latestMonthly ? recipientsOf(latestMonthly) : [];
  const latestApproved = latestRecipients.filter((item) => item.status === "Approved").length;
  const latestAwaiting = latestRecipients.filter((item) => isAwaitingReview(item.status)).length;

  // Review of the open monthly submission.
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewNotice, setReviewNotice] = useState("");

  const openSubmission = (request: ManagerRequest, recipient: RecipientStatus) => {
    setViewing({ request, recipient });
    setReviewComment("");
    setReviewError("");
    setReviewNotice("");
  };

  const handleReview = async (decision: "Approved" | "Changes Requested") => {
    const submission = viewing?.recipient.submission;
    if (!viewing || !submission || reviewing) return;

    setReviewing(true);
    setReviewError("");
    try {
      // Saves the review and notifies the Team Leader.
      const updated = await submissionsService.review(
        submission.id,
        decision,
        reviewComment,
        viewing.request.type
      );
      setSubmissions((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
      setReviewNotice(
        decision === "Approved"
          ? `${viewing.recipient.name}'s ${viewing.request.type} was approved.`
          : `Sent back to ${viewing.recipient.name} with your comments.`
      );
      setViewing(null);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Unable to save the review.");
    } finally {
      setReviewing(false);
    }
  };

  // Select or deselect an individual Team Leader

  const toggleLeader = (name: string) => {
    setSelectedLeaders((previous) =>
      previous.includes(name)
        ? previous.filter((item) => item !== name)
        : [...previous, name]
    );
  };

  // Select all Team Leaders

  const selectAllLeaders = () => {
    if (selectedLeaders.length === teamLeaders.length) {
      setSelectedLeaders([]);
    } else {
      setSelectedLeaders(teamLeaders.map((leader) => leader.name));
    }
  };

  // Create a monthly request

  const handleCreateRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (creating) return;

    const name = reportName.trim();

    const problem = !name
      ? "Please enter the report name."
      : name.length > 100
        ? "Report name must be 100 characters or fewer."
        : !deadline
          ? "Please choose the submission deadline."
          : deadline < today
            ? "Submission deadline cannot be in the past."
            : selectedLeaders.length === 0
              ? "Please select at least one Team Leader."
              : "";

    if (problem) {
      setCreateError(problem);
      return;
    }

    // The reporting period follows the deadline.
    const [deadlineYear, deadlineMonth] = deadline.split("-");
    const selectedLeaderDetails = teamLeaders.filter((leader) =>
      selectedLeaders.includes(leader.name)
    );

    setCreating(true);
    try {
      // Saves the request and notifies each selected Team Leader.
      const request = await managerRequestsService.createRequest({
        type: name,
        month: months[Number(deadlineMonth) - 1],
        year: deadlineYear,
        recipientNames: selectedLeaderDetails.map((leader) => leader.name),
        recipientEmails: selectedLeaderDetails.map((leader) => normalize(leader.email)),
        deadline,
        message: `Please submit the ${name} by ${formatDate(deadline)}.`,
      });

      setHistory((previous) => [request, ...previous]);
      closeCreateModal();
      alert("Request sent successfully to selected Team Leaders!");
    } catch (error) {
      console.error("Unable to save request:", error);
      setCreateError(
        error instanceof Error ? error.message : "Unable to save the request. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F6FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {/* Page Heading */}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-7">
            <div>
              <h1 className="text-2xl font-bold text-[#34243F]">Requests</h1>

              <p className="text-sm text-gray-500 mt-1">
                Automatic requests follow the schedule in Settings. Monthly requests are created by you.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="bg-[#68438A] hover:bg-[#54336F] text-white px-5 py-3 rounded-lg text-sm font-semibold transition"
            >
              + Create Monthly Request
            </button>
          </div>

          {/* Summary Cards */}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-7">
            <SummaryCard
              label="Automatic Requests"
              value={String(thisWeek.length)}
              hint={thisWeek.length ? `Latest, due ${formatDate(thisWeek[0].deadline)}` : "None sent yet"}
            />
            <SummaryCard
              label="Automatic Request Status"
              value={thisWeek.length ? `${weeklyApproved} of ${thisWeek.length}` : "—"}
              hint={`Approved (latest) · ${weeklyAwaiting} awaiting review`}
              tone="text-green-600"
            />
            <SummaryCard
              label="Monthly Requests"
              value={String(history.length)}
              hint="Created by you"
            />
            <SummaryCard
              label="Monthly Request Status"
              value={latestMonthly ? `${latestApproved} of ${latestRecipients.length}` : "—"}
              hint={
                latestMonthly
                  ? `Approved · ${latestAwaiting} awaiting review · ${latestMonthly.type}`
                  : "No monthly requests yet"
              }
              tone="text-green-600"
            />
          </div>

          {/* Weekly Requests */}

          <WeeklyRequestsPanel />

          {/* Request History (automatic and monthly) */}

          <section className="bg-white border border-[#E8E1ED] rounded-xl p-4 sm:p-6 shadow-sm">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#34243F]">Request History</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Every request sent to Team Leaders, with submission and approval times.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <select
                  aria-label="Request type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#68438A]"
                >
                  {TYPE_FILTERS.map((item) => (
                    <option key={item} value={item}>
                      {item === "All" ? "All requests" : `${item} requests`}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "All" | RequestStatus)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#68438A]"
                >
                  {STATUS_FILTERS.map((item) => (
                    <option key={item} value={item}>
                      {item === "All" ? "All statuses" : item}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {reviewNotice && (
              <p className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">✓ {reviewNotice}</p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="bg-[#F5F0F9] text-[#34243F]">
                  <tr>
                    <th className="p-3 font-semibold">Request</th>
                    <th className="p-3 font-semibold">Team Leader</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Sent</th>
                    <th className="p-3 font-semibold">Deadline</th>
                    <th className="p-3 font-semibold">Team Leader Submitted</th>
                    <th className="p-3 font-semibold">Reporting Manager Approved</th>
                    <th className="p-3 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {historyRows.map((row) => (
                    <tr key={row.key} className="align-top">
                      <td className="p-3">
                        <p className="font-medium text-gray-800">{row.name}</p>
                        <p className="text-xs text-gray-500">
                          {row.kind === "Monthly" ? `Monthly · ${row.period}` : row.period}
                        </p>
                      </td>
                      <td className="p-3">{row.teamLeader}</td>
                      <td className="p-3">
                        <StatusBadge status={row.status} />
                        {row.closureReason && (
                          <span className="mt-1 block text-xs text-gray-500">{row.closureReason}</span>
                        )}
                      </td>
                      <td className="p-3 text-gray-600">{formatTimestamp(row.sentAt)}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="text-gray-700">{formatDate(row.deadline)}</span>
                        {row.open && <DeadlineHint label={deadlineLabel(row.deadline, today)} />}
                      </td>
                      <td className="p-3 text-gray-600">
                        {formatTimestamp(row.submittedAt)}
                        {row.submittedAt && row.revision > 1 && (
                          <span className="block text-xs text-gray-400">Revision {row.revision}</span>
                        )}
                      </td>
                      <td className="p-3 text-gray-600">{formatTimestamp(row.approvedAt)}</td>
                      <td className="p-3">
                        {row.view ? (
                          <button
                            type="button"
                            onClick={row.view}
                            className="font-semibold text-[#68438A] hover:underline"
                          >
                            {isAwaitingReview(row.status) ? "Review" : "View"}
                          </button>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {historyRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-gray-500">
                        No requests yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>

      {viewingWeekly && (
        <WeeklyRequestModal
          key={viewingWeekly.id}
          request={viewingWeekly}
          today={today}
          onClose={() => setViewingWeeklyId(null)}
          onNotice={setReviewNotice}
        />
      )}

      {/* Create Monthly Request Modal */}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRequest}
            className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#F1ECF5] px-6 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F5F0F9] text-lg text-[#68438A]">
                  ✉
                </span>
                <div>
                  <h2 className="text-lg font-bold text-[#34243F]">
                    Create Monthly Request
                  </h2>
                  <p className="text-xs text-gray-500">
                    Ask Team Leaders to submit a monthly report.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeCreateModal}
                className="text-2xl leading-none text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-gray-700">
                  Report Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={reportName}
                  onChange={(e) => {
                    setReportName(e.target.value);
                    setCreateError("");
                  }}
                  maxLength={100}
                  placeholder="e.g. December Utilization Report"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#68438A] focus:ring-2 focus:ring-purple-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-gray-700">
                  Submission Deadline <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={deadline}
                  min={today}
                  onChange={(e) => {
                    setDeadline(e.target.value);
                    setCreateError("");
                  }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#68438A] focus:ring-2 focus:ring-purple-100"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-sm font-semibold text-gray-700">
                    Team Leaders <span className="text-red-500">*</span>
                    <span className="ml-2 text-xs font-normal text-gray-400">
                      {selectedLeaders.length} of {teamLeaders.length} selected
                    </span>
                  </label>

                  {teamLeaders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        selectAllLeaders();
                        setCreateError("");
                      }}
                      className="text-xs font-semibold text-[#68438A] hover:underline"
                    >
                      {selectedLeaders.length === teamLeaders.length
                        ? "Clear All"
                        : "Select All"}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {teamLeaders.map((leader) => {
                    const checked = selectedLeaders.includes(leader.name);

                    return (
                      <button
                        key={leader.id}
                        type="button"
                        onClick={() => {
                          toggleLeader(leader.name);
                          setCreateError("");
                        }}
                        aria-pressed={checked}
                        className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
                          checked
                            ? "border-[#68438A] bg-[#F5F0F9]"
                            : "border-gray-200 hover:border-[#BDA8D0]"
                        }`}
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEE6F4] text-sm font-bold text-[#68438A]">
                          {leader.name.charAt(0).toUpperCase()}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[#34243F]">
                            {leader.name}
                          </span>
                          <span className="block truncate text-xs text-gray-400">
                            {leader.email}
                          </span>
                        </span>

                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${
                            checked
                              ? "border-[#68438A] bg-[#68438A] text-white"
                              : "border-gray-300 text-transparent"
                          }`}
                        >
                          ✓
                        </span>
                      </button>
                    );
                  })}

                  {teamLeaders.length === 0 && (
                    <p className="rounded-lg border border-dashed border-gray-200 p-4 text-center text-sm text-gray-500">
                      No Team Leaders available.
                    </p>
                  )}
                </div>
              </div>

              {createError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {createError}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 border-t border-[#F1ECF5] px-6 py-4">
              <button
                type="button"
                onClick={closeCreateModal}
                className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-[#68438A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#54336F] disabled:opacity-60"
              >
                {creating ? "Sending..." : "Send Request"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Submission Review Modal */}

      {viewing?.recipient.submission && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
            <div className="flex justify-between items-start gap-3 mb-5">
              <div>
                <h2 className="text-xl font-bold text-[#34243F]">{viewing.request.type}</h2>

                <p className="text-sm text-gray-500 mt-1">
                  {viewing.recipient.status === "Resubmitted" ? "Resubmitted" : "Submitted"} by{" "}
                  {viewing.recipient.name} on{" "}
                  {new Date(viewing.recipient.submission.submittedAt).toLocaleString()}
                  {viewing.recipient.submission.revision > 1
                    ? ` · Revision ${viewing.recipient.submission.revision}`
                    : ""}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <StatusBadge status={viewing.recipient.status} />
                <button
                  type="button"
                  onClick={() => setViewing(null)}
                  className="text-gray-500 text-2xl leading-none hover:text-red-600"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
            </div>

            <SubmittedProjects projects={viewing.recipient.submission.projects} />

            <div className="mb-6">
              <h3 className="text-lg font-bold text-[#34243F] mb-3">Request History</h3>
              <RequestTimeline
                events={[
                  {
                    at: new Date(viewing.request.id).toISOString(),
                    action: "Request sent",
                    by: "Reporting Manager",
                  },
                  ...viewing.recipient.submission.history,
                ]}
              />
            </div>

            {isAwaitingReview(viewing.recipient.status) ? (
              <>
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Comment <span className="font-normal text-gray-400">(required to request changes)</span>
                  </label>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => {
                      setReviewComment(e.target.value);
                      setReviewError("");
                    }}
                    rows={3}
                    placeholder="Explain what needs to change..."
                    className="w-full border border-gray-300 rounded-lg p-3 text-sm resize-none outline-none focus:border-[#68438A]"
                  />
                </div>

                {reviewError && (
                  <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{reviewError}</p>
                )}

                <div className="flex flex-col sm:flex-row justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setViewing(null)}
                    className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview("Changes Requested")}
                    disabled={reviewing}
                    className="px-4 py-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold disabled:opacity-60"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview("Approved")}
                    disabled={reviewing}
                    className="px-4 py-2.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-semibold disabled:opacity-60"
                  >
                    Approve
                  </button>
                </div>
              </>
            ) : (
              <p
                className={`rounded-lg px-4 py-3 text-sm ${
                  viewing.recipient.status === "Approved"
                    ? "bg-green-50 text-green-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {viewing.recipient.status === "Approved"
                  ? "You approved this submission."
                  : "Sent back for changes. Waiting for the Team Leader to resubmit."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DeadlineHint({ label }: { label: string }) {
  const tone =
    label === "Deadline passed"
      ? "text-gray-500"
      : label === "Due today" || label === "Due tomorrow"
        ? "text-red-600"
        : "text-orange-600";
  return <span className={`block text-xs font-semibold ${tone}`}>{label}</span>;
}

function SummaryCard({
  label,
  value,
  hint,
  tone = "text-[#68438A]",
}: {
  label: string;
  value: string;
  hint: string;
  tone?: string;
}) {
  return (
    <div className="bg-white border border-[#E8E1ED] rounded-xl p-5 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`text-3xl font-bold mt-3 ${tone}`}>{value}</p>
      <p className="mt-1 truncate text-xs text-gray-400">{hint}</p>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SubmittedProjects({ projects }: { projects: any[] }) {
  return (
    <div className="mb-6">
      <h3 className="text-lg font-bold text-[#34243F] mb-3">
        Submitted Project Details
      </h3>

      {projects.length === 0 ? (
        <div className="border border-gray-200 rounded-lg p-5 text-center text-gray-500 text-sm">
          No project details found in this submission.
        </div>
      ) : (
        <div className="space-y-5">
          {projects.map(
            (project, projectIndex) => {
              const employees = Array.isArray(
                project.employees
              )
                ? project.employees
                : [];

              const projectName =
                project.projectName ||
                project.name ||
                `Project ${projectIndex + 1}`;

              return (
                <div
                  key={
                    project.projectId ||
                    project.id ||
                    projectIndex
                  }
                  className="border border-[#E8E1ED] rounded-xl overflow-hidden"
                >
                  <div className="bg-[#F7F3FA] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-gray-800">
                        {projectName}
                      </h4>

                      {project.projectId && (
                        <p className="text-xs text-gray-500 mt-1">
                          Project ID: {project.projectId}
                        </p>
                      )}
                    </div>

                    <span className="text-xs font-semibold bg-white text-[#68438A] px-3 py-1 rounded-full">
                      {employees.length}{" "}
                      {employees.length === 1
                        ? "Employee"
                        : "Employees"}
                    </span>
                  </div>

                  {employees.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[650px] text-sm text-left">
                        <thead>
                          <tr className="bg-white text-gray-500 border-b border-gray-100">
                            <th className="p-3 font-semibold">
                              Employee
                            </th>

                            <th className="p-3 font-semibold">
                              Designation
                            </th>

                            <th className="p-3 font-semibold">
                              Daily Hours
                            </th>

                            <th className="p-3 font-semibold">
                              Utilization
                            </th>

                            <th className="p-3 font-semibold">
                              Resource Type
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {employees.map(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (employee: any, employeeIndex: number) => (
                              <tr
                                key={
                                  employee.id ||
                                  employee.employeeId ||
                                  employeeIndex
                                }
                                className="border-b border-gray-100 last:border-0"
                              >
                                <td className="p-3">
                                  <p className="font-medium text-gray-800">
                                    {employee.name ||
                                      "Not provided"}
                                  </p>

                                  {employee.employeeId && (
                                    <p className="text-xs text-gray-500 mt-1">
                                      {employee.employeeId}
                                    </p>
                                  )}
                                </td>

                                <td className="p-3 text-gray-600">
                                  {employee.designation ||
                                    "Not provided"}
                                </td>

                                <td className="p-3 text-gray-600">
                                  {employee.dailyHours ?? "-"}{" "}
                                  hrs
                                </td>

                                <td className="p-3 text-gray-600">
                                  {employee.utilization ??
                                    "-"}
                                  {employee.utilization !==
                                    undefined &&
                                  employee.utilization !== null
                                    ? "%"
                                    : ""}
                                </td>

                                <td className="p-3 text-gray-600">
                                  {employee.resourceType ||
                                    "Not provided"}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="p-4 text-sm text-gray-500">
                      No employees assigned to this project.
                    </p>
                  )}

                  {project.overallRemarks && (
                    <div className="p-4 bg-gray-50 border-t border-gray-100">
                      <p className="text-xs font-semibold text-gray-500">
                        Project Remarks
                      </p>

                      <p className="text-sm text-gray-700 mt-1">
                        {project.overallRemarks}
                      </p>
                    </div>
                  )}
                </div>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}
