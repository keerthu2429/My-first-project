"use client";

import { useSettings } from "../../../lib/useSettings";
import { optionsWith } from "../../../lib/settings";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import ManagerHeader from "../components/ManagerHeader";
import { AlertIcon, BriefcaseIcon, CheckIcon, ChevronDownIcon, ClockIcon, PlusIcon, SearchIcon, TrendDownIcon, UsersIcon, XIcon } from "../../components/ui/Icons";
import { initials } from "../../components/ui/tones";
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

const STATUS_STYLES: Record<GapStatus, { badge: string; dot: string; bar: string; avatar: string }> = {
  "Under-utilized": {
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-400",
    bar: "bg-amber-400",
    avatar: "bg-amber-50 text-amber-700",
  },
  "Over-allocated": {
    badge: "bg-red-50 text-red-700",
    dot: "bg-red-500",
    bar: "bg-red-500",
    avatar: "bg-red-50 text-red-700",
  },
  "On Bench": {
    badge: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
    bar: "bg-blue-400",
    avatar: "bg-blue-50 text-blue-700",
  },
};

// Look of each filter card: icon, icon tile and share bar colours.
const CARD_STYLES: Record<GapFilter, { icon: typeof UsersIcon; tile: string; bar: string }> = {
  "All Gaps": { icon: UsersIcon, tile: "bg-[#F1EAF7] text-[#68438A]", bar: "bg-gradient-to-r from-[#5A3878] to-[#9B72BD]" },
  "Under-utilized": { icon: TrendDownIcon, tile: "bg-amber-50 text-amber-600", bar: "bg-amber-400" },
  "Over-allocated": { icon: AlertIcon, tile: "bg-red-50 text-red-600", bar: "bg-red-500" },
  "On Bench": { icon: ClockIcon, tile: "bg-blue-50 text-blue-600", bar: "bg-blue-400" },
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
              const card = CARD_STYLES[name];
              const Icon = card.icon;
              const total = counts["All Gaps"];
              const share = rows && total > 0 ? (counts[name] / total) * 100 : 0;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setFilter(name)}
                  aria-pressed={active}
                  className={`group relative overflow-hidden rounded-2xl border bg-white px-4 py-3.5 text-left transition duration-200 ${
                    active
                      ? "border-[#CDB8DE] shadow-[0_8px_24px_-12px_rgba(104,67,138,0.45)] ring-1 ring-[#68438A]/20"
                      : "border-[#ECE7F1] hover:-translate-y-0.5 hover:border-[#DCCFE7] hover:shadow-[0_8px_24px_-14px_rgba(42,26,59,0.25)]"
                  }`}
                >
                  {active && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#F7F1FB] via-white to-white" />
                  )}
                  <span className="relative flex items-start justify-between gap-3">
                    <span className="text-xs font-medium text-gray-500">{name}</span>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.tile}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </span>
                  <span className="relative block text-2xl font-semibold tracking-tight text-[#2A1A3B]">
                    {rows ? counts[name] : "–"}
                  </span>
                  <span className="relative mt-0.5 block text-xs text-gray-400">{FILTER_HINTS[name]}</span>
                  <span aria-hidden="true" className="relative mt-3 block h-1 overflow-hidden rounded-full bg-[#F3EEF7]">
                    <span className={`block h-full rounded-full transition-all duration-500 ${card.bar}`} style={{ width: `${share}%` }} />
                  </span>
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

          <section className="rounded-2xl border border-[#ECE7F1] bg-[#FBF9FC]">
            <div className="flex flex-col gap-3 px-5 pb-2 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="flex items-center gap-2 font-semibold text-[#2A1A3B]">
                {filter}
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#68438A] ring-1 ring-[#ECE7F1]">
                  {visible.length}
                </span>
              </h2>
              <div className="relative w-full sm:w-72">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, ID or designation"
                  aria-label="Search employees"
                  className="w-full rounded-xl border border-[#E5E0EA] bg-white py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15"
                />
              </div>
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
              <div className="overflow-x-auto px-3 pb-3 sm:px-4 sm:pb-4">
                <table className="w-full min-w-[860px] border-separate border-spacing-y-2 text-sm">
                  <thead className="text-left text-xs font-semibold uppercase tracking-wide text-[#4A2F63]">
                    <tr>
                      <th className="rounded-l-xl bg-[#EFE7F5] px-4 py-3 font-semibold">Employee</th>
                      <th className="bg-[#EFE7F5] px-4 py-3 font-semibold">Utilization</th>
                      <th className="bg-[#EFE7F5] px-4 py-3 font-semibold">Status</th>
                      <th className="bg-[#EFE7F5] px-4 py-3 font-semibold">Current Work</th>
                      <th className="rounded-r-xl bg-[#EFE7F5] px-4 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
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
  const over = row.status === "Over-allocated";
  // Each cell paints the row's white "card"; first and last cells round its corners.
  const cell = "bg-white px-4 py-3.5 align-middle border-y border-[#F0EBF4] transition-colors group-hover:border-[#E2D6EC] group-hover:bg-[#FEFDFF]";
  return (
    <tr className="group">
      <td className={`${cell} rounded-l-xl border-l`}>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${style.avatar}`}>
            {initials(row.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#2A1A3B]">{row.name}</p>
            <p className="truncate text-xs text-gray-400">
              {row.employeeId}
              {row.designation ? ` · ${row.designation}` : ""}
            </p>
          </div>
        </div>
      </td>
      <td className={cell}>
        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-semibold tabular-nums text-[#2A1A3B]">{row.utilization}%</span>
          <span className="text-xs text-gray-400">{formatHours(row.hours)} / 8h</span>
        </div>
        <div aria-hidden="true" className="mt-1.5 grid w-32 grid-cols-8 gap-0.5">
          {Array.from({ length: 8 }, (_, i) => {
            const fill = Math.max(0, Math.min(1, Math.min(8, row.hours) - i));
            return (
              <span key={i} className="h-1.5 overflow-hidden rounded-full bg-[#EEE8F3]">
                <span className={`block h-full ${style.bar}`} style={{ width: `${fill * 100}%` }} />
              </span>
            );
          })}
        </div>
        {benchHours > 0 && <p className="mt-1 text-[11px] text-blue-600">{formatHours(benchHours)} on Bench</p>}
      </td>
      <td className={cell}>
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${style.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
          {row.status}
        </span>
      </td>
      <td className={cell}>
        {row.work.length === 0 ? (
          <span className="text-xs text-gray-400">No work assigned</span>
        ) : (
          <div className="flex max-w-xs flex-wrap gap-1.5">
            {row.work.map((work) => (
              <span
                key={work.workItemId}
                title={`${work.type} · ${work.billingStatus}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7F3FA] px-2 py-1 text-xs text-[#38234F]"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    work.type === "Bench" ? "bg-blue-400" : work.billingStatus === "Billable" ? "bg-emerald-500" : "bg-gray-300"
                  }`}
                />
                {work.name}
                <span className="text-gray-400">{formatHours(work.hours)}</span>
              </span>
            ))}
          </div>
        )}
      </td>
      <td className={`${cell} rounded-r-xl border-r text-right`}>
        <div className="flex items-center justify-end gap-3">
          <span className={`whitespace-nowrap text-xs ${over ? "font-medium text-red-600" : "text-gray-400"}`}>
            {over ? `${formatHours(row.hours - 8)} over` : `${formatHours(row.freeHours)} free`}
          </span>
          {over ? (
            <Link
              href="/manager/projects-work"
              className="inline-flex items-center whitespace-nowrap rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            >
              Reduce hours
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAdd}
              className="group/add inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#5A3878] to-[#8A5AAE] py-1.5 pl-1.5 pr-4 text-xs font-semibold text-white shadow-[0_4px_12px_-4px_rgba(104,67,138,0.55)] ring-1 ring-inset ring-white/10 transition duration-200 hover:-translate-y-px hover:shadow-[0_8px_18px_-6px_rgba(104,67,138,0.6)] active:translate-y-0 active:scale-[0.98]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 transition duration-300 group-hover/add:rotate-90 group-hover/add:bg-white group-hover/add:text-[#68438A]">
                <PlusIcon className="h-3.5 w-3.5" />
              </span>
              Add to Work
            </button>
          )}
        </div>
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

  // While open: no page scroll behind, Esc closes.
  useEffect(() => {
    const html = document.documentElement;
    const previous = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = previous.html;
      document.body.style.overflow = previous.body;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, saving]);

  const renderOption = (item: WorkItem) => (
    <option key={item.id} value={item.id}>
      {item.name} ({item.type}) · TL: {item.teamLeaderName || "Manager"}
    </option>
  );

  const validHours = hoursValue > 0 && hoursValue <= row.freeHours;
  // Preview uses work time only: Bench hours count as free and move off the Bench.
  const benchHours = row.work.filter((work) => work.type === "Bench").reduce((total, work) => total + work.hours, 0);
  const workHours = Math.min(8, Math.max(0, row.hours - benchHours));
  const addedHours = validHours ? Math.min(hoursValue, 8 - workHours) : 0;
  const workBefore = Math.round((workHours / 8) * 100);
  const workAfter = Math.round(((workHours + addedHours) / 8) * 100);
  function stepHours(delta: number) {
    const current = Number.isFinite(hoursValue) ? hoursValue : 0;
    const next = Math.min(row.freeHours, Math.max(0.5, Math.round((current + delta) * 2) / 2));
    setHours(String(next));
    setError("");
  }
  const labelClass = "mb-1 block text-xs font-medium text-[#5B4A6B]";

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overscroll-contain bg-[#1E1230]/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-to-work-title"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center gap-3 px-5 pb-2 pt-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5A3878] to-[#8A5AAE] text-white shadow-sm shadow-[#68438A]/25">
            <PlusIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="add-to-work-title" className="text-base font-semibold tracking-tight text-[#2A1A3B]">
              Add to Work
            </h2>
            <p className="text-xs text-gray-500">Give hours on a work item to close the gap.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="-mr-1 shrink-0 rounded-full p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 pb-4 pt-2">
          {/* Person */}
          <div className="flex items-center gap-2.5 rounded-xl bg-[#F8F5FA] px-3 py-2">
            <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-semibold ${STATUS_STYLES[row.status].avatar}`}>
              {initials(row.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#2A1A3B]">{row.name}</p>
              <p className="truncate text-[11px] text-gray-500">
                {row.employeeId}
                {row.designation ? ` · ${row.designation}` : ""}
              </p>
            </div>
            <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[row.status].badge}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLES[row.status].dot}`} />
              {formatHours(row.freeHours)} free
            </span>
          </div>
          {row.status === "On Bench" && row.work.length > 0 && (
            <p className="-mt-2 px-1 text-[11px] text-blue-600">Bench time counts as free. Hours added here move off the Bench.</p>
          )}

          <div>
            <label htmlFor="add-to-work-item" className={labelClass}>Work item</label>
            <div className="relative">
              <BriefcaseIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A7BB6]" />
              <select
                id="add-to-work-item"
                value={workItemId}
                onChange={(event) =>
                  chooseWork(options.find((item) => item.id === Number(event.target.value)))
                }
                className={`w-full cursor-pointer appearance-none rounded-xl border border-[#E5E0EA] bg-white py-2 pl-9 pr-9 text-sm outline-none transition focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15 ${workItemId === "" ? "text-gray-400" : "text-[#1B2433]"}`}
              >
                <option value="">Select work item</option>
                {billingOptions.length > 0 && <optgroup label="Billing">{billingOptions.map(renderOption)}</optgroup>}
                {nonBillingOptions.length > 0 && (
                  <optgroup label="Non-Billing">{nonBillingOptions.map(renderOption)}</optgroup>
                )}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="add-to-work-hours" className={labelClass}>
                Hours per day <span className="font-normal text-gray-400">(max {formatHours(row.freeHours)})</span>
              </label>
              <div className={`flex items-center rounded-xl border bg-white transition focus-within:border-[#68438A] focus-within:ring-2 focus-within:ring-[#68438A]/15 ${hoursValue > row.freeHours ? "border-red-300" : "border-[#E5E0EA]"}`}>
                <button
                  type="button"
                  aria-label="Fewer hours"
                  onClick={() => stepHours(-0.5)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-l-xl text-base text-[#7B5A99] transition hover:bg-[#F6F2F9]"
                >
                  −
                </button>
                <input
                  id="add-to-work-hours"
                  type="number"
                  min={0.1}
                  max={row.freeHours}
                  step={0.5}
                  value={hours}
                  onChange={(event) => {
                    setHours(event.target.value);
                    setError("");
                  }}
                  className="min-w-0 flex-1 bg-transparent py-2 text-center text-sm font-semibold text-[#1B2433] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label="More hours"
                  onClick={() => stepHours(0.5)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-r-xl text-base text-[#7B5A99] transition hover:bg-[#F6F2F9]"
                >
                  +
                </button>
              </div>
            </div>
            <div>
              <p id="add-to-work-billing" className={labelClass}>Billing status</p>
              <div role="radiogroup" aria-labelledby="add-to-work-billing" className="flex gap-1 rounded-xl bg-[#F6F2F9] p-1">
                {optionsWith(settings.billingStatuses, billingStatus).map((status) => {
                  const active = billingStatus === status;
                  const billable = status === "Billable";
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBillingStatus(status as BillingStatus)}
                      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs transition ${
                        active
                          ? `bg-white font-semibold shadow-sm ${billable ? "text-emerald-700" : "text-gray-700"}`
                          : "text-gray-500 hover:text-[#38234F]"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${active ? (billable ? "bg-emerald-500" : "bg-gray-400") : "bg-gray-300"}`} />
                      {status}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Before / after preview */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500">Work time</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#2A1A3B]">
                {workBefore}% <span className="font-normal text-gray-400">→</span>
                <span className={workAfter === 100 ? "text-emerald-600" : "text-[#68438A]"}>{workAfter}%</span>
                {validHours && workAfter === 100 && <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />}
              </span>
            </div>
            <div aria-hidden="true" className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-[#EEE8F3]">
              <span className="h-full bg-[#CBBBD9]" style={{ width: `${(workHours / 8) * 100}%` }} />
              <span className="h-full bg-gradient-to-r from-[#5A3878] to-[#8A5AAE] transition-all" style={{ width: `${(addedHours / 8) * 100}%` }} />
            </div>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertIcon className="mt-px h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#F1ECF5] bg-[#FCFBFD] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="group inline-flex items-center gap-1.5 rounded-xl border border-[#E2D6EC] bg-white px-3.5 py-2 text-sm font-medium text-[#5A3878] transition hover:border-[#CDB8DE] hover:bg-[#F7F2FB] active:scale-[0.98]"
          >
            <XIcon className="h-3.5 w-3.5 text-[#9A86AE] transition group-hover:rotate-90 group-hover:text-[#5A3878]" />
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || options.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#5A3878] to-[#7B4A9A] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-[#68438A]/25 transition hover:-translate-y-px hover:shadow-md active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            <CheckIcon className="h-4 w-4" />
            {saving ? "Adding..." : "Add to Work"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
