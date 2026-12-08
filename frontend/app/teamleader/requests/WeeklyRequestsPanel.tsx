"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WeeklyRequest } from "../../../lib/api/services";
import { isAwaitingReview, isOpenForTeamLeader } from "../../../lib/requestStatus";
import {
  WeeklyDetailsView,
  WeeklyStatusBadge,
  WeeklyTimeline,
  weeklyStatus,
  formatTimestamp,
  formatWeekRange,
} from "../../components/WeeklyRequestParts";

// Team Leader view of the automatic weekly requests (list loaded by the page).
export default function WeeklyRequestsPanel({ requests }: { requests: WeeklyRequest[] }) {
  const router = useRouter();
  const [openHistory, setOpenHistory] = useState<string | null>(null);

  const current = requests[0];
  const past = requests.slice(1);
  const currentStatus = current ? weeklyStatus(current) : null;
  const canSubmit = !!currentStatus && isOpenForTeamLeader(currentStatus);

  // The weekly update is done in My Team Update.
  const openTeamUpdate = (request: WeeklyRequest) =>
    router.push(`/teamleader/my-team-update?weeklyId=${encodeURIComponent(request.id)}`);

  return (
    <section className="mb-6 rounded-xl border bg-white p-5">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-gray-800">Weekly Requests</h2>
        <p className="mt-1 text-sm text-gray-500">
          A new request arrives every Monday. Submit by Sunday, or it closes automatically.
        </p>
      </div>

      {!current ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">
          No weekly requests yet.
        </p>
      ) : (
        <div className="space-y-4">
          {/* This week */}
          <div className="rounded-xl border border-[#E8E1ED] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-[#34243F]">Week {formatWeekRange(current)}</p>
                <p className="text-xs text-gray-500">
                  Received {formatTimestamp(current.sentAt)} · Submit by end of{" "}
                  {formatWeekRange(current).split(" – ")[1]}
                </p>
              </div>
              <WeeklyStatusBadge request={current} />
            </div>

            {currentStatus === "Changes Requested" && (
              <div className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
                <p className="font-semibold">Changes requested by the Reporting Manager</p>
                <p className="mt-1 whitespace-pre-wrap">{current.managerComment}</p>
              </div>
            )}
            {currentStatus && isAwaitingReview(currentStatus) && (
              <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-700">
                {currentStatus} {formatTimestamp(current.submittedAt)}. Waiting for the Reporting
                Manager&apos;s review.
              </p>
            )}
            {currentStatus === "Approved" && (
              <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
                Approved by the Reporting Manager {formatTimestamp(current.reviewedAt)}.
              </p>
            )}
            {currentStatus === "Not Submitted" && (
              <p className="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-700">
                {current.closureReason || "Weekly submission deadline missed"}.
              </p>
            )}

            {current.details && !canSubmit && (
              <div className="mt-4">
                <WeeklyDetailsView request={current} />
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => openTeamUpdate(current)}
                className={`rounded-lg px-5 py-2.5 text-sm font-semibold ${
                  canSubmit
                    ? "bg-[#68438A] text-white hover:bg-[#54336F]"
                    : "border border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {currentStatus === "Changes Requested"
                  ? "Update & Resubmit"
                  : canSubmit
                    ? "Open Team Update"
                    : "View Team Update"}
              </button>
            </div>

            <HistoryToggle
              request={current}
              open={openHistory === current.id}
              onToggle={() => setOpenHistory(openHistory === current.id ? null : current.id)}
            />
          </div>

          {/* Earlier weeks */}
          {past.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-bold text-gray-700">Earlier weeks</h3>
              <div className="divide-y rounded-xl border border-[#E8E1ED]">
                {past.map((request) => (
                  <div key={request.id} className="p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#34243F]">
                        {formatWeekRange(request)}
                      </span>
                      <WeeklyStatusBadge request={request} />
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      {request.closureReason
                        ? `${request.closureReason} · ${formatTimestamp(request.closedAt)}`
                        : request.submittedAt
                          ? `Last submitted ${formatTimestamp(request.submittedAt)} (revision ${request.revision})`
                          : `Received ${formatTimestamp(request.sentAt)}`}
                    </p>
                    <HistoryToggle
                      request={request}
                      open={openHistory === request.id}
                      onToggle={() => setOpenHistory(openHistory === request.id ? null : request.id)}
                      showDetails
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function HistoryToggle({
  request,
  open,
  onToggle,
  showDetails = false,
}: {
  request: WeeklyRequest;
  open: boolean;
  onToggle: () => void;
  showDetails?: boolean;
}) {
  return (
    <div className="mt-3">
      <button type="button" onClick={onToggle} className="text-xs font-semibold text-[#68438A] hover:underline">
        {open ? "Hide history" : "View history"}
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          {showDetails && request.details && <WeeklyDetailsView request={request} />}
          <WeeklyTimeline request={request} />
        </div>
      )}
    </div>
  );
}
