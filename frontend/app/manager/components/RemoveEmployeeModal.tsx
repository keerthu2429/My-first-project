"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertIcon, ArrowRightIcon, CheckIcon, SearchIcon, TrashIcon, XIcon } from "../../components/ui/Icons";
import { initials } from "../../components/ui/tones";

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

  // Lock page scroll and close on Esc while open.
  useEffect(() => {
    const html = document.documentElement;
    const previous = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      [html.style.overflow, document.body.style.overflow] = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const pct = (hours: number) => Math.round((hours / 8) * 100);
  const cancelClass =
    "group inline-flex items-center gap-2 rounded-xl border border-[#E2D6EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#5A3878] transition hover:border-[#CDB8DE] hover:bg-[#F7F2FB] active:scale-[0.98]";
  const dangerClass =
    "inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-500 py-2.5 pl-2.5 pr-5 text-sm font-semibold text-white shadow-md shadow-red-600/25 transition hover:-translate-y-px hover:shadow-lg hover:shadow-red-600/30 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:translate-y-0";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overscroll-contain bg-[#1E1230]/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-employee-title"
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl shadow-[#1E1230]/20"
      >
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-[#F1ECF5] px-6 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-inset ring-red-600/10">
            <TrashIcon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="remove-employee-title" className="text-base font-semibold text-[#2A1A3B]">
              {confirming ? "Confirm Removal" : "Remove Employee"}
            </h2>
            <p className="truncate pt-0.5 text-xs text-gray-500">
              {confirming ? (
                "Please check the details before removing."
              ) : (
                <>
                  Choose an employee to remove from <span className="font-medium text-[#5A3878]">{selectedItem.name}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="Close"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {!confirming ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
              {projectEmployees.length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-500">No employees are assigned to this work item.</p>
              ) : (
                <>
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by name, ID or designation"
                      className="w-full rounded-xl border border-[#E8E1ED] bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-gray-400 focus:border-[#68438A] focus:ring-4 focus:ring-[#68438A]/10"
                    />
                  </div>

                  <div className="mt-3 max-h-72 divide-y divide-[#F3EFF7] overflow-y-auto overscroll-contain rounded-xl border border-[#ECE7F1]">
                    {visible.map((employee) => {
                      const isSelected = employee.id === selectedId;
                      const isBillable = employee.billingStatus === "Billable";
                      return (
                        <label
                          key={employee.id}
                          className={`flex cursor-pointer items-center gap-3 px-3.5 py-3 transition ${
                            isSelected ? "bg-red-50/60" : "hover:bg-[#FAF8FC]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="remove-employee"
                            checked={isSelected}
                            onChange={() => setSelectedId(employee.id)}
                            className="sr-only"
                          />
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                              isSelected ? "bg-red-100 text-red-700" : "bg-[#F3EDF7] text-[#5A3878]"
                            }`}
                            aria-hidden="true"
                          >
                            {initials(employee.name)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#2A1A3B]">{employee.name}</span>
                            <span className="block truncate text-xs text-gray-500">
                              EMP{String(employee.id).padStart(3, "0")} · {employee.designation || "—"}
                            </span>
                          </span>
                          <span className="shrink-0 text-right text-xs">
                            <span className="block font-semibold tabular-nums text-[#2A1A3B]">{round(hoursOf(employee))}h</span>
                            <span className={isBillable ? "text-emerald-600" : "text-gray-400"}>{employee.billingStatus}</span>
                          </span>
                          <span
                            className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                              isSelected ? "border-red-600 bg-red-600 text-white" : "border-gray-300 bg-white"
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected && <CheckIcon className="h-3 w-3" />}
                          </span>
                        </label>
                      );
                    })}
                    {visible.length === 0 && (
                      <p className="px-3 py-8 text-center text-sm text-gray-500">No employees match your search.</p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#F1ECF5] bg-[#FCFBFD] px-6 py-3.5">
              <button type="button" onClick={onClose} className={cancelClass}>
                <XIcon className="h-4 w-4 transition group-hover:rotate-90" />
                Cancel
              </button>
              <button type="button" onClick={() => setConfirming(true)} disabled={!selected} className={dangerClass}>
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20">
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </span>
                Remove
              </button>
            </div>
          </>
        ) : (
          selected && (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-5">
                {/* Who */}
                <div className="flex items-center gap-3">
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-sm font-semibold text-red-700 ring-4 ring-red-50/60">
                    {initials(selected.name)}
                  </span>
                  <p className="text-sm leading-relaxed text-gray-600">
                    Are you sure you want to remove{" "}
                    <span className="font-semibold text-[#2A1A3B]">{selected.name}</span> from{" "}
                    <span className="font-semibold text-[#2A1A3B]">{selectedItem.name}</span>?
                  </p>
                </div>

                {/* Impact */}
                <div className="rounded-xl border border-[#ECE7F1] bg-[#FCFBFD] p-4">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-gray-500">Total utilization</span>
                    <span className="font-semibold tabular-nums text-[#2A1A3B]">
                      {pct(totalHours)}% <span className="font-normal text-gray-400">→</span> {pct(remainingHours)}%
                    </span>
                  </div>
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-gray-200" aria-hidden="true">
                    <div className="h-full bg-[#68438A]" style={{ width: `${Math.min(100, pct(remainingHours))}%` }} />
                    <div
                      className="h-full bg-[repeating-linear-gradient(45deg,#FCA5A5_0_4px,#FEE2E2_4px_8px)]"
                      style={{ width: `${Math.max(0, Math.min(100, pct(totalHours)) - Math.min(100, pct(remainingHours)))}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-4 pt-2 text-[11px] text-gray-500">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#68438A]" /> Stays
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-red-300" /> Removed
                    </span>
                  </div>

                  <dl className="mt-3 space-y-1.5 border-t border-[#F1ECF5] pt-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500">Hours on this work item</dt>
                      <dd className="font-semibold tabular-nums text-[#2A1A3B]">
                        {removedHours}h ({pct(removedHours)}%)
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-gray-500">Billing status here</dt>
                      <dd className={`font-semibold ${selected.billingStatus === "Billable" ? "text-emerald-600" : "text-gray-600"}`}>
                        {selected.billingStatus}
                      </dd>
                    </div>
                  </dl>
                </div>

                {directReports.length > 0 && (
                  <p className="flex gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
                    <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {directReports.length} employee{directReports.length > 1 ? "s report" : " reports"} to {selected.name} on
                      this work item ({directReports.map((e) => e.name).join(", ")}). They will move under the next senior
                      person.
                    </span>
                  </p>
                )}
                {otherWork === 0 && (
                  <p className="flex gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
                    <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{selected.name} has no other work and will show as On Bench in Utilization Gaps.</span>
                  </p>
                )}
                <p className="text-xs text-gray-400">
                  The employee stays in the Resource Directory. You can add them back with Add Employee.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#F1ECF5] bg-[#FCFBFD] px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => (initialEmployeeId !== null ? onClose() : setConfirming(false))}
                  className={cancelClass}
                >
                  {initialEmployeeId !== null ? (
                    <XIcon className="h-4 w-4 transition group-hover:rotate-90" />
                  ) : (
                    <ArrowRightIcon className="h-4 w-4 rotate-180 transition group-hover:-translate-x-0.5" />
                  )}
                  {initialEmployeeId !== null ? "Cancel" : "Back"}
                </button>
                <button type="button" onClick={handleConfirm} className={dangerClass}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20">
                    <TrashIcon className="h-3.5 w-3.5" />
                  </span>
                  Yes, Remove
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>,
    document.body
  );
}
