
"use client";

import { useState } from "react";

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
  const initialHours =
    employee.dailyHours ??
    (employee.allocation / 100) * 8;

  const [dailyHours, setDailyHours] = useState(
    Number(initialHours.toFixed(2))
  );

  const allocationPercentage = (dailyHours / 8) * 100;

  function handleSave() {
    if (dailyHours <= 0 || dailyHours > maxHours) {
      alert(rangeMessage);
      return;
    }

    onSave(dailyHours);
  }

  const percent = Number.isFinite(allocationPercentage)
    ? Math.min(Math.max(allocationPercentage, 0), 100)
    : 0;
  const isInvalid = !Number.isFinite(dailyHours) || dailyHours <= 0 || dailyHours > maxHours;
  // An employee can't work more than 8 hours a day across all their work.
  const rangeMessage =
    maxHours < 8
      ? `Enter hours between 0.1 and ${maxHours} (${
          Math.round((8 - maxHours) * 100) / 100
        } hours are already allocated to other work).`
      : "Enter hours between 0.1 and 8.";

  const details = [
    { label: "Project / Work Item", value: workItem.name },
    { label: "Work Type", value: workItem.type },
    { label: "Team Leader", value: employee.teamLeader },
    { label: "Standard Hours", value: "8 hrs / day" },
  ];

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-semibold text-[#68438A] hover:underline"
      >
        ← Back to Project
      </button>

      <div className="max-w-5xl bg-white rounded-xl border border-[#E8E1ED] shadow-sm">
        {/* Employee */}
        <div className="flex items-center gap-3 px-5 sm:px-7 py-6 border-b border-gray-100">
          <div className="w-12 h-12 text-lg shrink-0 rounded-full bg-[#EEE6F4] text-[#68438A] font-bold flex items-center justify-center">
            {employee.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-[#38234F] truncate">{employee.name}</h2>
            <p className="text-xs text-gray-500">
              EMP{String(employee.id).padStart(3, "0")}
            </p>
          </div>
          <span
            className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
              employee.billingStatus === "Billable"
                ? "bg-green-100 text-green-700"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {employee.billingStatus}
          </span>
        </div>

        <div className="px-5 sm:px-7 py-6 space-y-6">
          {/* Work details */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
            {details.map((item) => (
              <div key={item.label} className="min-w-0">
                <p className="text-[11px] text-gray-500">{item.label}</p>
                <p className="text-sm font-semibold text-[#38234F] truncate" title={item.value}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* Working hours */}
          <div className="rounded-lg border border-[#E8E1ED] p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="dailyHours" className="text-sm font-semibold text-gray-700">
                Daily Working Hours
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="dailyHours"
                  type="number"
                  min="0.1"
                  max={maxHours}
                  step="0.5"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className={`w-20 border rounded-lg px-2 py-1.5 text-sm outline-none focus:border-[#68438A] ${
                    isInvalid ? "border-red-400" : "border-gray-300"
                  }`}
                />
                <span className="text-xs text-gray-500">hrs</span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <div className="h-3 flex-1 rounded-full border border-[#68438A] bg-white overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#EEE6F4] to-[#68438A] transition-[width] duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="w-14 text-right text-sm font-bold text-[#68438A]">
                {Number.isFinite(allocationPercentage)
                  ? `${allocationPercentage.toFixed(1)}%`
                  : "0%"}
              </span>
            </div>

            <p className={`text-xs mt-3 ${isInvalid ? "text-red-600" : "text-gray-400"}`}>
              {isInvalid
                ? rangeMessage
                : `Allocation = (${dailyHours || 0} ÷ 8) × 100, calculated automatically.`}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 px-5 sm:px-7 py-4 border-t border-gray-100">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-600 font-semibold hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isInvalid}
            className="px-4 py-2 rounded-lg bg-[#68438A] text-white text-sm font-semibold hover:bg-[#52316F] disabled:opacity-50"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
