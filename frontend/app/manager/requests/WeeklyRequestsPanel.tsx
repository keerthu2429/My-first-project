"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  managerRequestsService,
  weeklyRequestsService,
  type WeeklyRequest,
} from "../../../lib/api/services";
import { formatDate } from "../../../lib/format";
import {
  DEFAULT_SCHEDULES,
  currentCycleStart,
  deadlineLabel,
  nextSendDate,
  scheduleSummary,
  toISODate,
  type RequestSchedule,
} from "../../../lib/weeklyRequests";
import { isAwaitingReview } from "../../../lib/requestStatus";
import {
  WeeklyDetailsView,
  WeeklyStatusBadge,
  WeeklyTimeline,
  weeklyStatus,
  formatTimestamp,
  formatWeekRange,
} from "../../components/WeeklyRequestParts";

// Manager view of the automatic requests: status and send confirmation. The
// schedule is set in Settings; the requests themselves are listed in the
// shared Request History on the Requests page.
export default function WeeklyRequestsPanel() {
  const [enabled, setEnabled] = useState(false);
  const [schedule, setSchedule] = useState<RequestSchedule>(DEFAULT_SCHEDULES.Weekly);
  const [today, setToday] = useState("");
  const [requests, setRequests] = useState<WeeklyRequest[]>([]);

  const load = useCallback(() => {
    weeklyRequestsService
      .list()
      .then(setRequests)
      .catch((err) => console.error("Unable to load weekly requests:", err));
  }, []);

  // Schedule and on/off switch (read-only here; edited in Settings).
  const loadSettings = useCallback(() => {
    managerRequestsService
      .getAll()
      .then((data) => {
        const { enabled: on, frequency, sendDays, monthDay, deadlineDays } = data.weeklyRequest;
        setEnabled(on);
        setSchedule({ frequency, sendDays, monthDay, deadlineDays });
      })
      .catch((err) => console.error("Unable to load weekly settings:", err));
  }, []);

  useEffect(() => {
    loadSettings();
    window.addEventListener("settingsUpdated", loadSettings);
    return () => window.removeEventListener("settingsUpdated", loadSettings);
  }, [loadSettings]);

  useEffect(() => {
    const onUpdate = () => {
      setToday(toISODate(new Date()));
      load();
    };
    onUpdate();
    window.addEventListener("weeklyRequestsUpdated", onUpdate);
    window.addEventListener("focus", onUpdate);
    return () => {
      window.removeEventListener("weeklyRequestsUpdated", onUpdate);
      window.removeEventListener("focus", onUpdate);
    };
  }, [load]);

  // The current period starts on the latest send day.
  const currentWeek = today ? currentCycleStart(today, schedule) : "";
  const thisWeek = requests.filter((item) => item.weekStart === currentWeek);
  const lastSent = requests.reduce(
    (latest, item) => (item.sentAt > latest ? item.sentAt : latest),
    ""
  );

  return (
    <section className="bg-white border border-[#E8E1ED] rounded-xl p-4 sm:p-6 mb-7 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-lg font-bold text-[#34243F]">Automatic Requests</h2>
            <span className="bg-purple-100 text-purple-700 text-xs px-3 py-1 rounded-full font-semibold">
              {scheduleSummary(schedule)}
            </span>
            <span
              className={`text-xs px-3 py-1 rounded-full font-semibold ${
                enabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
              }`}
            >
              {enabled ? "Enabled" : "Disabled"}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-2">
            Each Team Leader gets a request on every send day. Requests not submitted
            by the deadline are closed automatically.
          </p>
        </div>

        <Link
          href="/manager/settings"
          className="shrink-0 rounded-lg border border-[#68438A] px-4 py-2 text-center text-sm font-semibold text-[#68438A] hover:bg-[#F5F0F9]"
        >
          Change Schedule in Settings
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mt-6 pt-5 border-t border-gray-100">
        <Stat label="Recipients" value="All Team Leaders" />
        <Stat label="Last Sent" value={formatTimestamp(lastSent || undefined)} />
        <Stat
          label="Next Scheduled"
          value={enabled && today ? formatDate(nextSendDate(today, schedule)) : "Paused"}
        />
      </div>

      {thisWeek.length > 0 ? (
        <p className="mt-5 flex items-start gap-2 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
          <span aria-hidden>✓</span>
          <span>
            The current request ({formatWeekRange(thisWeek[0])}) was sent successfully to{" "}
            {thisWeek.length} Team Leader{thisWeek.length > 1 ? "s" : ""} on{" "}
            {formatTimestamp(thisWeek[0].sentAt)}. Deadline: end of {formatDate(thisWeek[0].deadline)}.{" "}
            {thisWeek.filter((item) => weeklyStatus(item) === "Approved").length} of{" "}
            {thisWeek.length} approved.
          </span>
        </p>
      ) : (
        <p className="mt-5 rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700">
          {enabled
            ? "Sending the current request…"
            : "Automatic requests are paused. Turn them on in Settings to send the current request."}
        </p>
      )}
    </section>
  );
}

/** The deadline can change while the request is not closed or approved. */
export const canChangeDeadline = (request: WeeklyRequest) =>
  request.status !== "Closed" && request.status !== "Approved";

/** Detail / review popup for one automatic request. */
export function WeeklyRequestModal({
  request,
  today,
  onClose,
  onNotice,
}: {
  request: WeeklyRequest;
  today: string;
  onClose: () => void;
  onNotice: (message: string) => void;
}) {
  const [newDeadline, setNewDeadline] = useState(request.deadline);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const awaiting = isAwaitingReview(weeklyStatus(request));

  async function saveDeadline() {
    setBusy(true);
    setError("");
    try {
      const updated = await weeklyRequestsService.setDeadline(request.id, newDeadline);
      onNotice(`Deadline for ${updated.teamLeaderName} changed to ${formatDate(updated.deadline)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change the deadline.");
    } finally {
      setBusy(false);
    }
  }

  async function review(decision: "Approved" | "Changes Requested") {
    setBusy(true);
    setError("");
    try {
      const updated = await weeklyRequestsService.review(request.id, decision, comment);
      onNotice(
        decision === "Approved"
          ? `${updated.teamLeaderName}'s automatic request was approved.`
          : `Sent back to ${updated.teamLeaderName} with your comments.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#F1ECF5] px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#34243F]">{request.teamLeaderName} · Team Update</h2>
            <p className="text-xs text-gray-500">
              Sent {formatDate(request.weekStart)} · Deadline end of {formatDate(request.deadline)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <WeeklyStatusBadge request={request} />
            <button
              type="button"
              onClick={onClose}
              className="text-2xl leading-none text-gray-400 hover:text-gray-700"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {request.closureReason && (
            <p className="rounded-lg bg-gray-100 px-4 py-3 text-sm text-gray-700">
              Closed {formatTimestamp(request.closedAt)}: {request.closureReason}
            </p>
          )}

          {canChangeDeadline(request) && (
            <div className="rounded-lg border border-[#EEE6F4] p-4">
              <h3 className="text-sm font-bold text-[#34243F]">Deadline</h3>
              <p className="mt-1 text-xs text-gray-500">
                Extend or shorten the deadline for this request only. The Team Leader is notified.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  type="date"
                  aria-label="New deadline"
                  value={newDeadline}
                  min={today > request.weekStart ? today : request.weekStart}
                  onChange={(e) => {
                    setNewDeadline(e.target.value);
                    setError("");
                  }}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#68438A]"
                />
                <button
                  type="button"
                  onClick={saveDeadline}
                  disabled={busy || !newDeadline || newDeadline === request.deadline}
                  className="rounded-lg bg-[#68438A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#54336F] disabled:opacity-50"
                >
                  Update Deadline
                </button>
                {today && <span className="text-xs text-gray-500">{deadlineLabel(request.deadline, today)}</span>}
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-sm font-bold text-[#34243F]">Submission</h3>
            <WeeklyDetailsView request={request} />
          </div>

          <div>
            <h3 className="mb-2 text-sm font-bold text-[#34243F]">History</h3>
            <WeeklyTimeline request={request} />
          </div>

          {awaiting && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-gray-700">
                Comment <span className="font-normal text-gray-400">(required to request changes)</span>
              </label>
              <textarea
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  setError("");
                }}
                rows={3}
                placeholder="Explain what needs to change..."
                className="w-full resize-none rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-[#68438A]"
              />
            </div>
          )}

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>

        {awaiting && (
          <div className="flex justify-end gap-3 border-t border-[#F1ECF5] px-6 py-4">
            <button
              type="button"
              onClick={() => review("Changes Requested")}
              disabled={busy}
              className="rounded-lg border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
            >
              Request Changes
            </button>
            <button
              type="button"
              onClick={() => review("Approved")}
              disabled={busy}
              className="rounded-lg bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
            >
              Approve
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="font-semibold text-gray-800 mt-1">{value}</p>
    </div>
  );
}
