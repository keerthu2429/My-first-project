
"use client";

import { useState } from "react";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  XIcon,
} from "../../components/ui/Icons";

type Employee = {
  id: number;
  name: string;
  teamLeader: string;
  workItemId: number;
  allocation: number;
  billingStatus: "Billable" | "Non-Billable";
  dailyHours?: number;
};

type WorkItem = {
  id: number;
  name: string;
  type: string;
  teamLeaderName: string;
  description: string;
  peopleCount: number;
};

type EmployeeAllocationDetailsProps = {
  employee: Employee;
  workItem: WorkItem;
  onBack: () => void;
  onSave: (dailyHours: number) => void;
  /** Most hours allowed here: 8 minus the employee's hours on other work. */
  maxHours?: number;
};

export default function EmployeeAllocationDetails({
  employee,
  workItem,
  onBack,
  onSave,
  maxHours = 8,
}: EmployeeAllocationDetailsProps) {
  const initialHours = Number(
    (employee.dailyHours ?? (employee.allocation / 100) * 8).toFixed(2)
  );

  const [dailyHours, setDailyHours] = useState(initialHours);

  const allocationPercentage = (dailyHours / 8) * 100;
  const isInvalid = !Number.isFinite(dailyHours) || dailyHours <= 0 || dailyHours > maxHours;
  const otherHours = Math.max(0, Math.round((8 - maxHours) * 100) / 100);
  const thisHours = Number.isFinite(dailyHours) ? Math.min(Math.max(dailyHours, 0), maxHours) : 0;
  const freeHours = Math.max(0, 8 - otherHours - thisHours);

  // An employee can't work more than 8 hours a day across all their work.
  const rangeMessage =
    maxHours < 8
      ? `Enter hours between 0.1 and ${maxHours} (${otherHours} hours are already allocated to other work).`
      : "Enter hours between 0.1 and 8.";

  function handleSave() {
    if (isInvalid) return;
    onSave(dailyHours);
  }

  function step(delta: number) {
    const next = Math.round(((Number.isFinite(dailyHours) ? dailyHours : 0) + delta) * 2) / 2;
    setDailyHours(Math.min(Math.max(next, 0.5), maxHours));
  }

  const isBillable = employee.billingStatus === "Billable";
  const details = [
    { label: "Work Item", value: workItem.name },
    { label: "Work Type", value: workItem.type },
    { label: "Team Leader", value: employee.teamLeader },
    { label: "Standard Day", value: "8 hours" },
  ];

  return (
    <div className="max-w-4xl space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="group inline-flex items-center gap-2 rounded-full border border-[#E6DDEE] bg-white py-1.5 pl-1.5 pr-4 text-sm font-medium text-[#5A3878] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-[#D3C1E2] hover:bg-[#FAF7FC]"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F3EDF7] transition group-hover:-translate-x-0.5 group-hover:bg-[#68438A] group-hover:text-white">
          <ArrowRightIcon className="h-3.5 w-3.5 rotate-180" />
        </span>
        Back to Project
      </button>

      <div className="rounded-2xl border border-[#ECE7F1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pb-5 pt-6 sm:px-8">
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-semibold tracking-tight text-[#2A1A3B]">{employee.name}</h2>
            <p className="pt-1 text-sm text-gray-500">EMP{String(employee.id).padStart(3, "0")}</p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-2 rounded-full py-1 pl-2 pr-3 text-xs font-semibold ring-1 ring-inset ${
              isBillable
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
                : "bg-gray-50 text-gray-600 ring-gray-200"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {isBillable && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              )}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${isBillable ? "bg-emerald-500" : "bg-gray-400"}`} />
            </span>
            {employee.billingStatus}
          </span>
        </div>

        {/* Details: one quiet row */}
        <dl className="grid grid-cols-2 border-y border-gray-100 md:grid-cols-4">
          {details.map((item, index) => (
            <div
              key={item.label}
              className={`min-w-0 px-6 py-4 sm:px-8 ${index > 0 ? "md:border-l md:border-gray-100" : ""} ${
                index % 2 === 1 ? "border-l border-gray-100" : ""
              } ${index > 1 ? "border-t border-gray-100 md:border-t-0" : ""}`}
            >
              <dt className="text-xs text-gray-400">{item.label}</dt>
              <dd className="truncate pt-1 text-sm font-medium text-[#1B2433]" title={item.value}>
                {item.value || "-"}
              </dd>
            </div>
          ))}
        </dl>

        {/* Hours: settings-style row */}
        <div className="px-6 py-6 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <label htmlFor="dailyHours" className="block text-sm font-semibold text-[#1B2433]">
                Daily working hours
              </label>
              <p className="pt-0.5 text-sm text-gray-500">Time spent on this work item each day.</p>
            </div>

            <div
              className={`flex items-center overflow-hidden rounded-lg border bg-white transition focus-within:ring-2 ${
                isInvalid
                  ? "border-red-300 focus-within:ring-red-100"
                  : "border-gray-200 focus-within:border-[#68438A] focus-within:ring-[#68438A]/15"
              }`}
            >
              <button
                type="button"
                onClick={() => step(-0.5)}
                aria-label="Half an hour less"
                className="h-10 w-10 text-gray-500 transition hover:bg-gray-50 hover:text-[#38234F]"
              >
                −
              </button>
              <input
                id="dailyHours"
                type="number"
                min="0.1"
                max={maxHours}
                step="0.5"
                value={Number.isFinite(dailyHours) ? dailyHours : ""}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                aria-invalid={isInvalid}
                aria-describedby="dailyHours-hint"
                className="h-10 w-14 border-x border-gray-100 bg-transparent text-center text-sm font-semibold text-[#1B2433] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => step(0.5)}
                aria-label="Half an hour more"
                className="h-10 w-10 text-gray-500 transition hover:bg-gray-50 hover:text-[#38234F]"
              >
                +
              </button>
              <span className="pr-3 text-sm text-gray-400">hrs</span>
            </div>
          </div>

          {/* Thin day bar */}
          <div className="pt-6">
            <div className="flex items-baseline justify-between pb-2">
              <span className="text-sm text-gray-500">Allocation</span>
              <span className="text-sm font-semibold text-[#38234F]">
                {Number.isFinite(allocationPercentage) ? allocationPercentage.toFixed(1) : "0"}%
              </span>
            </div>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-[#68438A] transition-[width] duration-300"
                style={{ width: `${(thisHours / 8) * 100}%` }}
              />
              {otherHours > 0 && (
                <div className="h-full bg-[#D9CCE5]" style={{ width: `${(otherHours / 8) * 100}%` }} />
              )}
            </div>
            <p
              id="dailyHours-hint"
              className={`flex items-center gap-1.5 pt-2.5 text-xs ${isInvalid ? "font-medium text-red-600" : "text-gray-400"}`}
            >
              {isInvalid && <AlertIcon className="h-3.5 w-3.5 shrink-0" />}
              {isInvalid
                ? rangeMessage
                : `${thisHours}h of 8h${otherHours > 0 ? ` · ${otherHours}h on other work` : ""} · ${freeHours}h free`}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2.5 border-t border-gray-100 px-6 py-4 sm:px-8">
          <button
            type="button"
            onClick={onBack}
            className="group inline-flex items-center gap-2 rounded-xl border border-[#E2D6EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#5A3878] transition hover:border-[#CDB8DE] hover:bg-[#F7F2FB] active:scale-[0.98]"
          >
            <XIcon className="h-4 w-4 text-[#9A86AE] transition group-hover:rotate-90 group-hover:text-[#5A3878]" />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isInvalid}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#5A3878] to-[#7B4A9A] py-2.5 pl-2.5 pr-5 text-sm font-semibold text-white shadow-md shadow-[#68438A]/25 transition hover:-translate-y-px hover:shadow-lg hover:shadow-[#68438A]/30 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20">
              <CheckIcon className="h-3.5 w-3.5" />
            </span>
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
