
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { formatDate } from "../../../lib/format";
import TeamLeaderHeader from "../components/TeamLeaderHeader";
import TeamLeaderSidebar from "../components/TeamLeaderSidebar";
import WeeklyRequestsPanel from "./WeeklyRequestsPanel";
import { deadlineLabel, toISODate } from "../../../lib/weeklyRequests";

import { getSessionUser } from "../../../lib/auth";
import {
  teamLeaderRequestsService,
  weeklyRequestsService,
  type WeeklyRequest,
} from "../../../lib/api/services";
import {
  REQUEST_STATUSES,
  REQUEST_STATUS_TEXT,
  isOpenForTeamLeader,
  type RequestEvent,
  type RequestStatus,
} from "../../../lib/requestStatus";
import {
  RequestTimeline,
  StatusBadge,
  weeklyStatus as statusOfWeek,
} from "../../components/WeeklyRequestParts";

type Project = {
  id: number;
  name: string;
  completed: number;
  total: number;
};

type Request = {
  id: number;
  /** Report name set by the Reporting Manager. */
  reportName?: string;
  month: string;
  year?: string;
  deadline: string;
  manager: string;
  message: string;
  status: RequestStatus;
  revision?: number;
  managerComment: string;
  history: RequestEvent[];
  projects: Project[];
  recipientEmails?: string[];
};

export default function TeamLeaderRequestsPage() {
  const router = useRouter();

  const [requests, setRequests] = useState<Request[]>([]);
  const [selectedRequest, setSelectedRequest] =
    useState<Request | null>(null);

  const [loading, setLoading] = useState(true);
  const [weeklyRequests, setWeeklyRequests] = useState<WeeklyRequest[]>([]);
  const [today, setToday] = useState("");

  // Weekly requests (refreshed when the scheduler sends or closes one).
  useEffect(() => {
    const loadWeekly = () => {
      weeklyRequestsService
        .list(getSessionUser()?.email ?? "")
        .then((list) => {
          setWeeklyRequests(list);
          setToday(toISODate(new Date()));
        })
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

  // Load requests sent to the logged-in Team Leader (with their own status).
  // A notification link (?requestId=) selects that request.
  useEffect(() => {
    const loadRequests = async () => {
      const email = getSessionUser()?.email ?? "";
      const linkedId = Number(new URLSearchParams(window.location.search).get("requestId"));

      try {
        const list = (await teamLeaderRequestsService.list(email)) as Request[];
        setRequests(list);
        setSelectedRequest((previous) => {
          const wantedId = previous?.id ?? linkedId;
          return list.find((request) => request.id === wantedId) ?? list[0] ?? null;
        });
      } catch (error) {
        console.error("Unable to load Team Leader requests:", error);
        setRequests([]);
        setSelectedRequest(null);
      } finally {
        setLoading(false);
      }
    };

    loadRequests();

    // Refresh when the Manager creates or reviews a request in another tab,
    // or when this page becomes active again.
    window.addEventListener("storage", loadRequests);
    window.addEventListener("focus", loadRequests);

    return () => {
      window.removeEventListener("storage", loadRequests);
      window.removeEventListener("focus", loadRequests);
    };
  }, []);

  // Opening a request takes the Team Leader to My Team Update for that request.
  const openRequest = (request: Request) => {
    router.push(`/teamleader/my-team-update?requestId=${request.id}`);
  };

  // Summary card values.
  // Nearest open request, otherwise the latest one.
  const currentWeek =
    [...weeklyRequests]
      .filter((request) => isOpenForTeamLeader(statusOfWeek(request)))
      .sort((a, b) => a.deadline.localeCompare(b.deadline))[0] ?? weeklyRequests[0];
  const weeklyStatus = currentWeek ? statusOfWeek(currentWeek) : "—";
  const monthlyCounts = countStatuses(requests.map((request) => request.status));
  const weeklyCounts = countStatuses(
    weeklyRequests.map((request) => statusOfWeek(request))
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <TeamLeaderHeader />

      <div className="flex">
        <TeamLeaderSidebar />

        <main className="flex-1 min-w-0 p-4 sm:p-6">
          {/* Page Heading */}
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-800">
              Requests
            </h1>

            <p className="text-sm text-gray-500 mt-1">
              View manager requests and update your team&apos;s utilization details.
            </p>
          </div>

          {/* Summary Cards */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="Automatic Requests"
              value={String(weeklyRequests.length)}
              hint={weeklyRequests.length ? countsHint(weeklyCounts) : "No requests yet"}
            />
            <SummaryCard
              label="Automatic Request Status"
              value={weeklyStatus}
              hint={
                currentWeek && isOpenForTeamLeader(weeklyStatus as RequestStatus)
                  ? `Due ${formatDate(currentWeek.deadline)} · ${deadlineLabel(currentWeek.deadline, today)}`
                  : "Latest request"
              }
              tone={statusTone(weeklyStatus)}
            />
            <SummaryCard
              label="Monthly Requests"
              value={String(requests.length)}
              hint={requests.length ? countsHint(monthlyCounts) : "No monthly requests yet"}
            />
            <SummaryCard
              label="Monthly Request Status"
              value={requests[0]?.status ?? "—"}
              hint={requests[0] ? `Latest: ${requests[0].reportName || "Monthly Request"}` : "From the Reporting Manager"}
              tone={statusTone(requests[0]?.status ?? "")}
            />
          </div>

          <WeeklyRequestsPanel requests={weeklyRequests} today={today} />

          {/* Monthly Requests */}
          <div className="mb-4">
            <h2 className="text-lg font-bold text-gray-800">Monthly Requests</h2>
            <p className="mt-1 text-sm text-gray-500">
              Requests sent by the Reporting Manager. Open one to update and submit your team.
            </p>
          </div>

          {loading ? (
            <div className="bg-white rounded-xl border p-8 text-center text-gray-500">
              Loading requests...
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center">
              <div className="text-4xl mb-3">📩</div>

              <h2 className="text-lg font-semibold text-gray-800">
                No Monthly Requests
              </h2>

              <p className="text-sm text-gray-500 mt-2">
                You currently have no requests assigned by the Manager.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {/* Request List */}
              <section className="xl:col-span-1 bg-white rounded-xl border p-5">
                <h2 className="font-semibold text-gray-800 mb-4">
                  Request List ({requests.length})
                </h2>

                <div className="space-y-3">
                  {requests.map((request) => (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => setSelectedRequest(request)}
                      className={`w-full text-left border rounded-lg p-4 transition ${
                        selectedRequest?.id === request.id
                          ? "border-purple-500 bg-purple-50"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-gray-800">
                          {request.reportName || `${request.month} ${request.year || ""}`}
                        </span>

                        <StatusBadge status={request.status} />
                      </div>

                      <p className="text-xs text-gray-500 mt-2">
                        Deadline: {formatDate(request.deadline)}
                      </p>

                      <p className="text-xs text-gray-400 mt-1">
                        {request.manager}
                      </p>

                    </button>
                  ))}
                </div>
              </section>

              {/* Selected Request Details */}
              <section className="xl:col-span-2 bg-white rounded-xl border p-5">
                {selectedRequest ? (
                  <>
                    <div className="flex flex-wrap justify-between items-start gap-3 mb-5">
                      <div>
                        <h2 className="text-lg font-bold text-gray-800">
                          {selectedRequest.reportName ||
                            `${selectedRequest.month} ${selectedRequest.year || ""} Report`}
                        </h2>

                        <p className="text-sm text-gray-500 mt-1">
                          Requested by {selectedRequest.manager}
                        </p>
                      </div>

                      <StatusBadge status={selectedRequest.status} />
                    </div>

                    {/* Manager Message */}
                    <div className="bg-gray-50 rounded-lg p-4 mb-5">
                      <h3 className="text-sm font-semibold text-gray-800">
                        Manager&apos;s Message
                      </h3>

                      <p className="text-sm text-gray-600 mt-2 whitespace-pre-wrap">
                        {selectedRequest.message}
                      </p>

                      <p className="text-xs text-gray-500 mt-3">
                        Deadline: {formatDate(selectedRequest.deadline)}
                      </p>
                    </div>

                    {/* Project-wise Completion */}
                    <div className="mb-5">
                      <h3 className="font-semibold text-gray-800 mb-3">
                        Project-wise Completion
                      </h3>

                      {selectedRequest.projects.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 text-gray-600">
                              <tr>
                                <th className="p-3">Project</th>
                                <th className="p-3">Completed</th>
                                <th className="p-3">Progress</th>
                                <th className="p-3">Action</th>
                              </tr>
                            </thead>

                            <tbody>
                              {selectedRequest.projects.map((project) => (
                                <tr
                                  key={project.id}
                                  className="border-b"
                                >
                                  <td className="p-3 font-medium text-gray-800">
                                    {project.name}
                                  </td>

                                  <td className="p-3 text-gray-600">
                                    {project.completed} of {project.total}
                                  </td>

                                  <td className="p-3">
                                    <div className="w-24 bg-gray-200 rounded-full h-2">
                                      <div
                                        className="bg-purple-600 h-2 rounded-full"
                                        style={{
                                          width: `${
                                            project.total > 0
                                              ? Math.min(
                                                  100,
                                                  (project.completed /
                                                    project.total) *
                                                    100
                                                )
                                              : 0
                                          }%`,
                                        }}
                                      />
                                    </div>
                                  </td>

                                  <td className="p-3">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        router.push(
                                          "/teamleader/my-team-update"
                                        )
                                      }
                                      className="text-purple-700 font-semibold hover:underline"
                                    >
                                      Update
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="border border-gray-200 rounded-lg p-4">
                          <p className="text-sm text-gray-500 mb-3">
                            Update your team&apos;s employee allocation details for this reporting period.
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              router.push("/teamleader/my-team-update")
                            }
                            className="text-purple-700 font-semibold text-sm hover:underline"
                          >
                            Update My Team →
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Manager's review comment */}
                    {selectedRequest.status === "Changes Requested" && (
                      <div className="mb-5 rounded-lg border border-red-100 bg-red-50 p-4">
                        <h3 className="text-sm font-semibold text-red-700">
                          Changes requested by the Reporting Manager
                        </h3>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-red-700">
                          {selectedRequest.managerComment}
                        </p>
                      </div>
                    )}
                    {selectedRequest.status === "Approved" && (
                      <p className="mb-5 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
                        Approved by the Reporting Manager.
                      </p>
                    )}
                    {(selectedRequest.status === "Submitted" ||
                      selectedRequest.status === "Resubmitted") && (
                      <p className="mb-5 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-700">
                        {selectedRequest.status}
                        {selectedRequest.revision && selectedRequest.revision > 1
                          ? ` (revision ${selectedRequest.revision})`
                          : ""}
                        . Waiting for the Reporting Manager&apos;s review.
                      </p>
                    )}

                    {/* Request history */}
                    <div className="mb-5">
                      <h3 className="mb-3 font-semibold text-gray-800">Request History</h3>
                      <RequestTimeline events={selectedRequest.history} />
                    </div>

                    {/* Open the request in My Team Update */}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => openRequest(selectedRequest)}
                        className="px-5 py-2.5 rounded-lg bg-purple-700 text-white text-sm font-semibold hover:bg-purple-800"
                      >
                        {selectedRequest.status === "Requested"
                          ? "Open Request"
                          : selectedRequest.status === "Changes Requested"
                            ? "Update & Resubmit"
                            : "View in My Team Update"}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-gray-500 text-sm">
                    Select a request to view its details.
                  </p>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function statusTone(status: string) {
  return REQUEST_STATUS_TEXT[status as RequestStatus] ?? "text-gray-800";
}

function countStatuses(statuses: RequestStatus[]) {
  return Object.fromEntries(
    REQUEST_STATUSES.map((item) => [item, statuses.filter((status) => status === item).length])
  ) as Record<RequestStatus, number>;
}

function countsHint(counts: ReturnType<typeof countStatuses>) {
  return (Object.entries(counts) as [string, number][])
    .filter(([, count]) => count > 0)
    .map(([status, count]) => `${count} ${status}`)
    .join(" · ");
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
    <div className="rounded-xl border bg-white p-5">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-gray-400">{hint}</p>
    </div>
  );
}
