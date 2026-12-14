"use client";

import { useState } from "react";

type BillingStatus = "Billable" | "Non-Billable";

type Employee = {
  id: number;
  name: string;
  workItemId: number;
  allocation: number;
  billingStatus: BillingStatus;
  dailyHours?: number;
  designation?: string;
  reportsToEmployeeId?: number | null;
};

type WorkItem = {
  id: number;
  name: string;
};

type RemoveEmployeeModalProps = {
  /** All allocations (every work item), used to show the employee's total. */
  employees: Employee[];
  selectedItem: WorkItem;
  /** Opened from an employee card: skip the picker and confirm straight away. */
  initialEmployeeId?: number | null;
  onClose: () => void;
  onRemove: (employeeId: number) => void;
};

const hoursOf = (employee: { dailyHours?: number; allocation: number }) =>
  employee.dailyHours ?? (employee.allocation / 100) * 8;

const round = (value: number) => Math.round(value * 100) / 100;

// Two steps: pick an employee on this work item, then confirm the removal.
export default function RemoveEmployeeModal({
  employees,
  selectedItem,
  initialEmployeeId = null,
  onClose,
  onRemove,
}: RemoveEmployeeModalProps) {
  const projectEmployees = employees
    .filter((employee) => employee.workItemId === selectedItem.id)
    .sort((a, b) => a.name.localeCompare(b.name));

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(initialEmployeeId);
  const [confirming, setConfirming] = useState(initialEmployeeId !== null);

  const selected = projectEmployees.find((employee) => employee.id === selectedId) ?? null;

  const visible = projectEmployees.filter((employee) =>
    `${employee.name} ${employee.designation ?? ""} EMP${String(employee.id).padStart(3, "0")}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  // Impact shown in the confirmation step.
  const removedHours = selected ? round(hoursOf(selected)) : 0;
  const totalHours = selected
    ? round(
        employees
          .filter((employee) => employee.id === selected.id)
          .reduce((total, employee) => total + hoursOf(employee), 0)
      )
    : 0;
  const remainingHours = round(Math.max(0, totalHours - removedHours));
  const otherWork = selected
    ? employees.filter(
        (employee) =>
          employee.id === selected.id &&
          employee.workItemId !== selectedItem.id &&
          hoursOf(employee) > 0
      ).length
    : 0;
  const directReports = selected
    ? projectEmployees.filter((employee) => employee.reportsToEmployeeId === selected.id)
    : [];

  function handleConfirm() {
    if (!selected) return;
    onRemove(selected.id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-employee-title"
        className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl shadow-xl"
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div>
            <h2 id="remove-employee-title" className="text-lg font-bold text-[#38234F]">
              {confirming ? "Confirm Removal" : "Remove Employee"}
            </h2>
            <p className="text-xs text-gray-500">
              {confirming
                ? "Please check the details before removing."
                : `Choose an employee to remove from ${selectedItem.name}`}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 text-2xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {!confirming ? (
          <>
            <div className="p-5 space-y-3">
              {projectEmployees.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">
                  No employees are assigned to this work item.
                </p>
              ) : (
                <>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, ID or designation"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#68438A]"
                  />

                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 rounded-lg border border-gray-200">
                    {visible.map((employee) => {
                      const isSelected = employee.id === selectedId;
                      return (
                        <label
                          key={employee.id}
                          className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 ${
                            isSelected ? "bg-[#F5F0F9]" : "hover:bg-gray-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name="remove-employee"
                            checked={isSelected}
                            onChange={() => setSelectedId(employee.id)}
                            className="accent-[#68438A]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#38234F]">
                              {employee.name}
                            </span>
                            <span className="block truncate text-[11px] text-gray-500">
                              EMP{String(employee.id).padStart(3, "0")} · {employee.designation || "—"}
                            </span>
                          </span>
                          <span className="text-right text-[11px]">
                            <span className="block font-semibold text-[#38234F]">
                              {round(hoursOf(employee))}h
                            </span>
                            <span
                              className={
                                employee.billingStatus === "Billable"
                                  ? "text-green-700"
                                  : "text-gray-500"
                              }
                            >
                              {employee.billingStatus}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                    {visible.length === 0 && (
                      <p className="px-3 py-6 text-center text-sm text-gray-500">
                        No employees match your search.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 px-5 py-3 border-t border-gray-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={!selected}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          </>
        ) : (
          selected && (
            <>
              <div className="p-5 space-y-4">
                <p className="text-sm text-gray-700">
                  Are you sure you want to remove{" "}
                  <span className="font-semibold text-[#38234F]">{selected.name}</span> from{" "}
                  <span className="font-semibold text-[#38234F]">{selectedItem.name}</span>?
                </p>

                <div className="rounded-lg border border-[#EEE6F4] bg-[#FBF9FD] p-3 text-sm">
                  <div className="flex justify-between py-1">
                    <span className="text-gray-500">Hours on this work item</span>
                    <span className="font-semibold text-[#38234F]">
                      {removedHours}h ({Math.round((removedHours / 8) * 100)}%)
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-gray-500">Total utilization</span>
                    <span className="font-semibold text-[#38234F]">
                      {Math.round((totalHours / 8) * 100)}% → {Math.round((remainingHours / 8) * 100)}%
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-gray-500">Billing status here</span>
                    <span className="font-semibold text-[#38234F]">{selected.billingStatus}</span>
                  </div>
                </div>

                {directReports.length > 0 && (
                  <p className="rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-700">
                    {directReports.length} employee{directReports.length > 1 ? "s report" : " reports"} to{" "}
                    {selected.name} on this work item ({directReports.map((e) => e.name).join(", ")}).
                    They will move under the next senior person.
                  </p>
                )}
                {otherWork === 0 && (
                  <p className="rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-700">
                    {selected.name} has no other work and will show as On Bench in Utilization Gaps.
                  </p>
                )}
                <p className="text-xs text-gray-500">
                  The employee stays in the Resource Directory. You can add them back with Add Employee.
                </p>
              </div>

              <div className="flex justify-end gap-3 px-5 py-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => (initialEmployeeId !== null ? onClose() : setConfirming(false))}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-600 hover:bg-gray-50"
                >
                  {initialEmployeeId !== null ? "Cancel" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
                >
                  Yes, Remove
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
