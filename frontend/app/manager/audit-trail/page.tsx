"use client";

import { useEffect, useState } from "react";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import { useRequireRole } from "../../../lib/auth";
import { USE_MOCK_DATA } from "../../../lib/api/client";
import { auditTrailService, type AuditPage } from "../../../lib/api/services";
import {
  AUDIT_STORAGE_KEY,
  AUDIT_UPDATED_EVENT,
  actionTone,
  formatAuditDate,
  formatAuditTime,
  roleLabel,
  type AuditFilters,
  type AuditRecord,
  type AuditUser,
} from "../../../lib/auditTrail";
import { formatDate } from "../../../lib/format";

const PAGE_SIZE = 50;

const TONE_STYLES: Record<ReturnType<typeof actionTone>, string> = {
  add: "bg-green-50 text-green-700 ring-green-200",
  approve: "bg-blue-50 text-blue-700 ring-blue-200",
  change: "bg-amber-50 text-amber-700 ring-amber-200",
  remove: "bg-red-50 text-red-700 ring-red-200",
  session: "bg-slate-100 text-slate-600 ring-slate-200",
  other: "bg-[#F3EDF7] text-[#4A2F63] ring-[#E8E1ED]",
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

// Audit Trail: Reporting Manager only, read only (no edit or delete).
export default function AuditTrailPage() {
  const [activeMenu, setActiveMenu] = useState("Audit Trail");
  const user = useRequireRole("Manager");

  return (
    <div className="min-h-screen bg-[#F8F6FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{user ? <AuditTrail /> : null}</main>
      </div>
    </div>
  );
}

function AuditTrail() {
  const [userId, setUserId] = useState<number | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditPage | null>(null);
  const [users, setUsers] = useState<AuditUser[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState("");

  const rangeError = from && to && from > to ? "'From' date must be on or before the 'To' date." : "";
  const filters: AuditFilters = { userId, from, to };
  const filtered = userId !== "" || !!from || !!to;

  // Reload when a change is recorded (this tab or another) or the tab gets focus.
  useEffect(() => {
    const reload = () => setReloadKey((key) => key + 1);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === AUDIT_STORAGE_KEY) reload();
    };
    window.addEventListener(AUDIT_UPDATED_EVENT, reload);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener(AUDIT_UPDATED_EVENT, reload);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", reload);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    auditTrailService
      .users()
      .then((list) => !cancelled && setUsers(list))
      .catch((err) => console.error("Unable to load audit users:", err));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (rangeError) return;
    let cancelled = false;
    auditTrailService
      .list({ userId, from, to }, page, PAGE_SIZE)
      .then((result) => {
        if (cancelled) return;
        // A filter or new records can leave the page past the end: go to the last page.
        const lastPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setData(result);
        setError("");
      })
      .catch((err) => {
        console.error("Unable to load the audit trail:", err);
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load the audit trail. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, from, to, page, reloadKey, rangeError]);

  function changeFilter(update: () => void) {
    update();
    setPage(1);
    setNotice("");
  }

  function clearFilters() {
    changeFilter(() => {
      setUserId("");
      setFrom("");
      setTo("");
    });
  }

  function filterText() {
    const person = users.find((item) => item.id === userId);
    const parts = [person ? `Changed by ${person.name}` : "All users"];
    if (from && to) parts.push(`${formatDate(from)} to ${formatDate(to)}`);
    else if (from) parts.push(`From ${formatDate(from)}`);
    else if (to) parts.push(`Up to ${formatDate(to)}`);
    else parts.push("All dates");
    return parts.join(" · ");
  }

  async function download() {
    if (downloading || rangeError) return;
    setDownloading(true);
    setNotice("");
    setError("");
    try {
      const blob = await auditTrailService.exportExcel(filters, filterText());
      const stamp = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-trail-${stamp}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Excel downloaded (${data?.total ?? 0} record${data?.total === 1 ? "" : "s"}).`);
    } catch (err) {
      console.error("Unable to download the audit trail:", err);
      setError(err instanceof Error ? err.message : "Unable to create the Excel file. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  const total = data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(total, page * PAGE_SIZE);

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#34243F]">Audit Trail</h1>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              🔒 Read only
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Every change made in the system: who made it, when, and what changed. Records cannot be
            edited or deleted.
          </p>
          {USE_MOCK_DATA && (
            <p className="mt-1 text-xs text-gray-400">Sample mode: shows changes made in this browser.</p>
          )}
        </div>
        <button
          type="button"
          onClick={download}
          disabled={downloading || !!rangeError || total === 0}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#68438A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#54336F] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden>⬇</span>
          {downloading ? "Preparing Excel..." : "Download Excel"}
        </button>
      </div>

      {notice && (
        <p className="mb-4 flex items-center justify-between rounded-lg bg-green-50 px-4 py-2.5 text-sm text-green-700">
          <span>✓ {notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-green-700/70 hover:text-green-800">
            ✕
          </button>
        </p>
      )}

      <section className="rounded-xl border border-[#E8E1ED] bg-white shadow-sm">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-[#E8E1ED] px-5 py-4 lg:flex-row lg:items-end">
          <label className="block lg:w-72">
            <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Changed by</span>
            <select
              value={userId}
              onChange={(event) =>
                changeFilter(() => setUserId(event.target.value === "" ? "" : Number(event.target.value)))
              }
              className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A]"
            >
              <option value="">All users</option>
              {users.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({roleLabel(item.role)})
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => changeFilter(() => setFrom(event.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A] lg:w-44"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => changeFilter(() => setTo(event.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A] lg:w-44"
            />
          </label>
          {filtered && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50"
            >
              Clear filters
            </button>
          )}
          <p className="text-sm text-gray-500 lg:ml-auto lg:pb-2">
            {data && !rangeError ? `${total} record${total === 1 ? "" : "s"}` : ""}
          </p>
        </div>

        {rangeError ? (
          <p className="px-5 py-10 text-center text-sm text-red-600">{rangeError}</p>
        ) : error ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-3 rounded-lg border border-[#68438A] px-4 py-2 text-sm font-semibold text-[#68438A] hover:bg-[#F3EDF7]"
            >
              Retry
            </button>
          </div>
        ) : !data ? (
          <p className="px-5 py-10 text-center text-sm text-gray-500">Loading...</p>
        ) : data.items.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-gray-500">
            {filtered ? "No records match these filters." : "No changes have been recorded yet."}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-[#F8F6FA] text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Time</th>
                    <th className="px-5 py-3 font-semibold">Changed By</th>
                    <th className="px-5 py-3 font-semibold">Action</th>
                    <th className="px-5 py-3 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EBF3]">
                  {data.items.map((record) => (
                    <AuditRow key={record.id} record={record} />
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-2 border-t border-[#E8E1ED] px-5 py-3 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing {firstShown}–{lastShown} of {total}
              </span>
              {lastPage > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={page <= 1}
                    className="rounded-lg border border-[#E8E1ED] px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    ‹ Previous
                  </button>
                  <span>
                    Page {page} of {lastPage}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.min(lastPage, value + 1))}
                    disabled={page >= lastPage}
                    className="rounded-lg border border-[#E8E1ED] px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                  >
                    Next ›
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}

function AuditRow({ record }: { record: AuditRecord }) {
  const system = record.changedBy.role === "System";
  return (
    <tr className="align-top hover:bg-[#FBF9FC]">
      <td className="whitespace-nowrap px-5 py-4 text-[#34243F]">{formatAuditDate(record.timestamp)}</td>
      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-gray-600">{formatAuditTime(record.timestamp)}</td>
      <td className="px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              system ? "bg-slate-100 text-slate-500" : "bg-[#F3EDF7] text-[#68438A]"
            }`}
          >
            {system ? "⚙" : initials(record.changedBy.name)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-[#34243F]">{record.changedBy.name}</p>
            <p className="text-xs text-gray-500">
              {system ? "Automatic" : roleLabel(record.changedBy.role)}
            </p>
          </div>
        </div>
      </td>
      <td className="px-5 py-4">
        <span
          className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
            TONE_STYLES[actionTone(record.action)]
          }`}
        >
          {record.action}
        </span>
      </td>
      <td className="px-5 py-4 text-gray-700">{record.details}</td>
    </tr>
  );
}
