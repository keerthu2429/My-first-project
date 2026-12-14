"use client";

import { useSettings } from "../../../lib/useSettings";
import { optionsWith } from "../../../lib/settings";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import { utilizationGapsService } from "../../../lib/api/services";
import type { BillingStatus, ProjectsWorkData, WorkItem } from "../../../lib/api/types";
import {
  GAP_FILTERS,
  filterGaps,
  type GapFilter,
  type GapRow,
  type GapStatus,
} from "../../../lib/utilizationGaps";

const STATUS_STYLES: Record<GapStatus, { badge: string; bar: string; card: string }> = {
  "Under-utilized": {
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    bar: "bg-amber-400",
    card: "border-amber-200",
  },
  "Over-allocated": {
    badge: "bg-red-50 text-red-700 ring-red-200",
    bar: "bg-red-500",
    card: "border-red-200",
  },
  "On Bench": {
    badge: "bg-slate-100 text-slate-700 ring-slate-300",
    bar: "bg-slate-400",
    card: "border-slate-300",
  },
};

const FILTER_HINTS: Record<GapFilter, string> = {
  "All Gaps": "Not at exactly 100%",
  "Under-utilized": "Below 8 hours a day",
  "Over-allocated": "Above 8 hours a day",
  "On Bench": "No work, or only Bench",
};

const formatHours = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;

export default function UtilizationGapsPage() {
  const [activeMenu, setActiveMenu] = useState("Utilization Gaps");
  const [rows, setRows] = useState<GapRow[] | null>(null);
  const [projects, setProjects] = useState<ProjectsWorkData | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<GapFilter>("All Gaps");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState<GapRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    utilizationGapsService
      .getAll()
      .then((data) => {
        if (cancelled) return;
        setRows(data.rows);
        setProjects(data.projects);
        setError("");
      })
      .catch((err) => {
        console.error("Unable to load utilization gaps:", err);
        if (!cancelled) setError("Unable to load utilization data. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const counts = useMemo(() => {
    const result = Object.fromEntries(GAP_FILTERS.map((name) => [name, 0])) as Record<GapFilter, number>;
    rows?.forEach((row) => {
      result["All Gaps"] += 1;
      result[row.status] += 1;
    });
    return result;
  }, [rows]);

  const visible = rows ? filterGaps(rows, filter, search) : [];

  return (
    <div className="min-h-screen bg-[#F8F6FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#34243F]">Utilization Gaps</h1>
            <p className="mt-1 text-sm text-gray-500">
              Everyone who is not at exactly 100% (8 hours a day). Add people to work directly from
              the list to close the gap.
            </p>
          </div>

          {/* Filter cards */}
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {GAP_FILTERS.map((name) => {
              const active = filter === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setFilter(name)}
                  aria-pressed={active}
                  className={`rounded-xl border bg-white p-4 text-left shadow-sm transition hover:shadow ${
                    active
                      ? "border-[#68438A] ring-2 ring-[#68438A]/20"
                      : name === "All Gaps"
                        ? "border-[#E8E1ED]"
                        : STATUS_STYLES[name].card
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{name}</p>
                  <p className="mt-1 text-3xl font-bold text-[#34243F]">{rows ? counts[name] : "–"}</p>
                  <p className="mt-0.5 text-xs text-gray-500">{FILTER_HINTS[name]}</p>
                </button>
              );
            })}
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
            <div className="flex flex-col gap-3 border-b border-[#E8E1ED] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-semibold text-[#34243F]">
                {filter} <span className="font-normal text-gray-500">({visible.length})</span>
              </h2>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, ID or designation"
                className="w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A] sm:w-72"
              />
            </div>

            {error ? (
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
            ) : !rows ? (
              <p className="px-5 py-10 text-center text-sm text-gray-500">Loading...</p>
            ) : visible.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-gray-500">
                {rows.length === 0
                  ? "🎉 No gaps. Everyone is at exactly 100%."
                  : search
                    ? "No employees match your search."
                    : `No ${filter.toLowerCase()} employees.`}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead className="bg-[#F8F6FA] text-left text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Employee</th>
                      <th className="px-5 py-3 font-semibold">Total %</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Current Work</th>
                      <th className="px-5 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EBF3]">
                    {visible.map((row) => (
                      <GapTableRow key={row.id} row={row} onAdd={() => setAdding(row)} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>

      {adding && projects && (
        <AddToWorkModal
          row={adding}
          projects={projects}
          onClose={() => setAdding(null)}
          onAdded={(message) => {
            setAdding(null);
            setNotice(message);
            setReloadKey((key) => key + 1);
          }}
        />
      )}
    </div>
  );
}

function GapTableRow({ row, onAdd }: { row: GapRow; onAdd: () => void }) {
  const style = STATUS_STYLES[row.status];
  const benchHours = row.work
    .filter((work) => work.type === "Bench")
    .reduce((total, work) => total + work.hours, 0);
  return (
    <tr className="align-top hover:bg-[#FBF9FC]">
      <td className="px-5 py-4">
        <p className="font-semibold text-[#34243F]">{row.name}</p>
        <p className="text-xs text-gray-500">
          {row.employeeId}
          {row.designation ? ` · ${row.designation}` : ""}
        </p>
      </td>
      <td className="px-5 py-4">
        <p className="font-semibold text-[#34243F]">
          {row.utilization}%{" "}
          <span className="text-xs font-normal text-gray-500">({formatHours(row.hours)} / 8h)</span>
        </p>
        <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-gray-100">
          <div className={`h-full ${style.bar}`} style={{ width: `${Math.min(100, row.utilization)}%` }} />
        </div>
        {benchHours > 0 && (
          <p className="mt-1 text-xs text-slate-500">{formatHours(benchHours)} on Bench</p>
        )}
      </td>
      <td className="px-5 py-4">
        <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${style.badge}`}>
          {row.status}
        </span>
      </td>
      <td className="px-5 py-4">
        {row.work.length === 0 ? (
          <span className="text-gray-400">No work assigned</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {row.work.map((work) => (
              <span
                key={work.workItemId}
                title={`${work.type} · ${work.billingStatus}`}
                className="rounded-md bg-[#F3EDF7] px-2 py-1 text-xs text-[#4A2F63]"
              >
                {work.name} · {formatHours(work.hours)}
                {work.billingStatus === "Billable" && (
                  <span className="font-semibold text-green-700"> · Billable</span>
                )}
              </span>
            ))}
          </div>
        )}
      </td>
      <td className="px-5 py-4 text-right">
        {row.status === "Over-allocated" ? (
          <Link
            href="/manager/projects-work"
            className="inline-block whitespace-nowrap rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            Reduce hours
          </Link>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            className="whitespace-nowrap rounded-lg bg-[#68438A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#54336F]"
          >
            + Add to Work
          </button>
        )}
        <p className="mt-1 text-xs text-gray-500">
          {row.status === "Over-allocated"
            ? `${formatHours(row.hours - 8)} over`
            : `${formatHours(row.freeHours)} free`}
        </p>
      </td>
    </tr>
  );
}

function AddToWorkModal({
  row,
  projects,
  onClose,
  onAdded,
}: {
  row: GapRow;
  projects: ProjectsWorkData;
  onClose: () => void;
  onAdded: (message: string) => void;
}) {
  const settings = useSettings();
  const assigned = new Set(row.work.map((work) => work.workItemId));
  const options = projects.workItems.filter((item) => item.type !== "Bench" && !assigned.has(item.id));
  const billingOptions = options.filter((item) => item.billingCategory !== "Non-Billing");
  const nonBillingOptions = options.filter((item) => item.billingCategory === "Non-Billing");

  const [workItemId, setWorkItemId] = useState<number | "">("");
  const [hours, setHours] = useState(String(row.freeHours));
  const [billingStatus, setBillingStatus] = useState<BillingStatus>("Billable");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selected = options.find((item) => item.id === workItemId);
  const hoursValue = Number(hours);
  // Any hours past 8 come off the Bench, so the day never goes over 8 hours.
  const after = Math.round((Math.min(8, row.hours + (hoursValue || 0)) / 8) * 100);

  function chooseWork(item: WorkItem | undefined) {
    setWorkItemId(item ? item.id : "");
    if (item) setBillingStatus(item.billingCategory === "Non-Billing" ? "Non-Billable" : "Billable");
    setError("");
  }

  async function save() {
    if (!selected) return setError("Select a work item.");
    if (!Number.isFinite(hoursValue) || hoursValue <= 0 || hoursValue > row.freeHours) {
      return setError(`Enter between 0.1 and ${row.freeHours} hours.`);
    }
    setSaving(true);
    setError("");
    try {
      await utilizationGapsService.addToWork({
        employeeId: row.id,
        workItemId: selected.id,
        dailyHours: hoursValue,
        billingStatus,
      });
      onAdded(`${row.name} added to ${selected.name} (${formatHours(hoursValue)}). Utilization is now ${after}%.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add to work. Please try again.");
      setSaving(false);
    }
  }

  const renderOption = (item: WorkItem) => (
    <option key={item.id} value={item.id}>
      {item.name} ({item.type}) · TL: {item.teamLeaderName || "Manager"}
    </option>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-to-work-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="border-b border-[#E8E1ED] px-6 py-4">
          <h2 id="add-to-work-title" className="text-lg font-bold text-[#34243F]">
            Add to Work
          </h2>
          <p className="text-sm text-gray-500">
            {row.name} · {row.employeeId} · currently {row.utilization}% · {formatHours(row.freeHours)} free
          </p>
        </div>

        <div className="space-y-4 px-6 py-5">
          {row.status === "On Bench" && row.work.length > 0 && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Bench time counts as free. Hours added here are moved off the Bench.
            </p>
          )}

          <label className="block">
            <span className="text-sm font-medium text-gray-700">Work item</span>
            <select
              value={workItemId}
              onChange={(event) =>
                chooseWork(options.find((item) => item.id === Number(event.target.value)))
              }
              className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A]"
            >
              <option value="">Select work item</option>
              {billingOptions.length > 0 && <optgroup label="Billing">{billingOptions.map(renderOption)}</optgroup>}
              {nonBillingOptions.length > 0 && (
                <optgroup label="Non-Billing">{nonBillingOptions.map(renderOption)}</optgroup>
              )}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Hours per day</span>
              <input
                type="number"
                min={0.1}
                max={row.freeHours}
                step={0.5}
                value={hours}
                onChange={(event) => {
                  setHours(event.target.value);
                  setError("");
                }}
                className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A]"
              />
              <span className="mt-1 block text-xs text-gray-500">Up to {formatHours(row.freeHours)}</span>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Billing status</span>
              <select
                value={billingStatus}
                onChange={(event) => setBillingStatus(event.target.value as BillingStatus)}
                className="mt-1 w-full rounded-lg border border-[#E8E1ED] px-3 py-2 text-sm outline-none focus:border-[#68438A]"
              >
                {optionsWith(settings.billingStatuses, billingStatus).map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          </div>

          {hoursValue > 0 && hoursValue <= row.freeHours && (
            <p className="text-sm text-gray-600">
              After adding: <span className="font-semibold text-[#34243F]">{after}%</span>
              {after === 100 ? " ✓ gap closed" : ""}
            </p>
          )}

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 border-t border-[#E8E1ED] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-[#E8E1ED] px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || options.length === 0}
            className="rounded-lg bg-[#68438A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#54336F] disabled:opacity-60"
          >
            {saving ? "Adding..." : "Add to Work"}
          </button>
        </div>
      </div>
    </div>
  );
}
