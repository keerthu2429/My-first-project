"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  managerRequestsService,
  weeklyRequestsService,
  type WeeklyRequest,
} from "../../../lib/api/services";
import { addDays, weekStartOf } from "../../../lib/weeklyRequests";
import {
  REQUEST_STATUSES,
  isAwaitingReview,
  type RequestStatus,
} from "../../../lib/requestStatus";
import {
  WeeklyDetailsView,
  WeeklyStatusBadge,
  WeeklyTimeline,
  weeklyStatus,
  formatTimestamp,
  formatWeekRange,
} from "../../components/WeeklyRequestParts";

const STATUS_FILTERS: ("All" | RequestStatus)[] = ["All", ...REQUEST_STATUSES];

// Manager view of the automatic weekly requests: settings, send confirmation,
// history and review.
export default function WeeklyRequestsPanel() {
  const [enabled, setEnabled] = useState(false);
  const [requests, setRequests] = useState<WeeklyRequest[]>([]);
  const [currentWeek, setCurrentWeek] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | RequestStatus>("All");
  const [selected, setSelected] = useState<WeeklyRequest | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    weeklyRequestsService
      .list()
      .then((list) => {
        setRequests(list);
        setSelected((previous) =>
          previous ? list.find((item) => item.id === previous.id) ?? null : null
        );
      })
      .catch((err) => console.error("Unable to load weekly requests:", err));
  }, []);

  useEffect(() => {
    managerRequestsService
      .getAll()
      .then((data) => setEnabled(data.weeklyRequest.enabled))
      .catch((err) => console.error("Unable to load weekly settings:", err));

    const refreshWeek = () => setCurrentWeek(weekStartOf(new Date()));
    refreshWeek();
    load();

    const onUpdate = () => {
      refreshWeek();
      load();
    };
    window.addEventListener("weeklyRequestsUpdated", onUpdate);
    window.addEventListener("focus", onUpdate);
    return () => {
      window.removeEventListener("weeklyRequestsUpdated", onUpdate);
      window.removeEventListener("focus", onUpdate);
    };
  }, [load]);

  const thisWeek = requests.filter((item) => item.weekStart === currentWeek);
  const lastSent = requests.reduce(
    (latest, item) => (item.sentAt > latest ? item.sentAt : latest),
    ""
  );
  const filtered = useMemo(
    () =>
      requests.filter(
        (item) => statusFilter === "All" || weeklyStatus(item) === statusFilter
      ),
    [requests, statusFilter]
  );

  async function toggleEnabled() {
    setBusy(true);
    try {
      await managerRequestsService.setWeeklyEnabled(!enabled);
      setEnabled(!enabled);
      // Turning it on sends this week's request straight away.
      if (!enabled) await weeklyRequestsService.runScheduler();
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Unable to update the weekly setting.");
    } finally {
      setBusy(false);
    }
  }

  async function review(decision: "Approved" | "Changes Requested") {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const updated = await weeklyRequestsService.review(selected.id, decision, comment);
      setSelected(null);
      setComment("");
      setNotice(
        decision === "Approved"
          ? `${updated.teamLeaderName}'s weekly update was approved.`
          : `Sent back to ${updated.teamLeaderName} with your comments.`
      );
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the review.");
    } finally {
      setBusy(false);
    }
  }

  const openReview = (item: WeeklyRequest) => {
    setSelected(item);
    setComment("");
    setError("");
    setNotice("");
  };

  return (
    <>
      {/* Settings + confirmation */}
      <section className="bg-white border border-[#E8E1ED] rounded-xl p-4 sm:p-6 mb-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-lg font-bold text-[#34243F]">Automatic Weekly Request</h2>
              <span className="bg-purple-100 text-purple-700 text-xs px-3 py-1 rounded-full font-semibold">
                Every Monday
              </span>
            </div>
            <p className="text-sm text-gray-500 mt-2">
              Each Team Leader gets a request every week. Requests not submitted by
              Sunday are closed automatically.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleEnabled}
            disabled={busy}
            aria-pressed={enabled}
            className={`px-5 py-2 rounded-lg text-sm font-semibold disabled:opacity-60 ${
              enabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
            }`}
          >
            {enabled ? "Enabled" : "Disabled"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mt-6 pt-5 border-t border-gray-100">
          <Stat label="Recipients" value="All Team Leaders" />
          <Stat label="Last Sent" value={formatTimestamp(lastSent || undefined)} />
          <Stat
            label="Next Scheduled"
            value={
              enabled && currentWeek
                ? formatWeekRange({
                    weekStart: addDays(currentWeek, 7),
                    deadline: addDays(currentWeek, 13),
                  }).split(" – ")[0]
                : "Paused"
            }
          />
        </div>

        {thisWeek.length > 0 ? (
          <p className="mt-5 flex items-start gap-2 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
            <span aria-hidden>✓</span>
            <span>
              This week&apos;s request ({formatWeekRange(thisWeek[0])}) was sent successfully to{" "}
              {thisWeek.length} Team Leader{thisWeek.length > 1 ? "s" : ""} on{" "}
              {formatTimestamp(thisWeek[0].sentAt)}.{" "}
              {thisWeek.filter((item) => weeklyStatus(item) === "Approved").length} of{" "}
              {thisWeek.length} approved.
            </span>
          </p>
        ) : (
          <p className="mt-5 rounded-lg bg-orange-50 px-4 py-3 text-sm text-orange-700">
            {enabled
              ? "Sending this week's request…"
              : "Automatic weekly requests are paused. Enable them to send this week's request."}
          </p>
        )}
      </section>

      {/* History */}
      <section className="bg-white border border-[#E8E1ED] rounded-xl p-4 sm:p-6 mb-7 shadow-sm">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#34243F]">Weekly Request History</h2>
            <p className="text-sm text-gray-500 mt-1">
              Status, submissions and closures for every week.
            </p>
          </div>

          <select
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

        {notice && (
          <p className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">✓ {notice}</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-[#F5F0F9] text-[#34243F]">
              <tr>
                <th className="p-3 font-semibold">Week</th>
                <th className="p-3 font-semibold">Team Leader</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold">Sent</th>
                <th className="p-3 font-semibold">Last Submitted</th>
                <th className="p-3 font-semibold">Closure Reason</th>
                <th className="p-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 whitespace-nowrap">{formatWeekRange(item)}</td>
                  <td className="p-3">{item.teamLeaderName}</td>
                  <td className="p-3"><WeeklyStatusBadge request={item} /></td>
                  <td className="p-3 whitespace-nowrap text-gray-600">{formatTimestamp(item.sentAt)}</td>
                  <td className="p-3 whitespace-nowrap text-gray-600">
                    {item.submittedAt
                      ? `${formatTimestamp(item.submittedAt)} (rev ${item.revision})`
                      : "—"}
                  </td>
                  <td className="p-3 text-gray-600">
                    {item.closureReason ? (
                      <>
                        {item.closureReason}
                        <span className="block text-xs text-gray-400">{formatTimestamp(item.closedAt)}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => openReview(item)}
                      className="font-semibold text-[#68438A] hover:underline"
                    >
                      {isAwaitingReview(weeklyStatus(item)) ? "Review" : "View"}
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-gray-500">
                    No weekly requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detail / review modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1ECF5] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#34243F]">
                  {selected.teamLeaderName} · Weekly Update
                </h2>
                <p className="text-xs text-gray-500">
                  Week {formatWeekRange(selected)} · Deadline end of {formatWeekRange(selected).split(" – ")[1]}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <WeeklyStatusBadge request={selected} />
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-2xl leading-none text-gray-400 hover:text-gray-700"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {selected.closureReason && (
                <p className="rounded-lg bg-gray-100 px-4 py-3 text-sm text-gray-700">
                  Closed {formatTimestamp(selected.closedAt)}: {selected.closureReason}
                </p>
              )}

              <div>
                <h3 className="mb-2 text-sm font-bold text-[#34243F]">Submission</h3>
                <WeeklyDetailsView request={selected} />
              </div>

              <div>
                <h3 className="mb-2 text-sm font-bold text-[#34243F]">History</h3>
                <WeeklyTimeline request={selected} />
              </div>

              {isAwaitingReview(weeklyStatus(selected)) && (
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

            {isAwaitingReview(weeklyStatus(selected)) && (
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
      )}
    </>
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
