
"use client";

import { useSettings } from "../../../lib/useSettings";
import { optionsWith } from "../../../lib/settings";
import { useEffect, useMemo, useState } from "react";
import { resourceDirectoryService } from "../../../lib/api/services";
import type { DirectoryEmployee } from "../../../lib/api/types";
import EmployeeDetailsModal from "../../components/EmployeeDetailsModal";
import {
  getManagerRank,
  getSeniority,
  getSeniorityRank,
} from "../../../lib/hierarchy";

type BillingStatus = "Billable" | "Non-Billable";

// Category tabs for picking an employee, most senior first (rank from lib/hierarchy).
const CATEGORIES = [
  { rank: 4, label: "Senior" },
  { rank: 3, label: "Mid-level" },
  { rank: 2, label: "Junior" },
  { rank: 1, label: "Trainee" },
];

const hoursOf = (employee: { dailyHours?: number; allocation: number }) =>
  employee.dailyHours ?? (employee.allocation / 100) * 8;

type Employee = {
  id: number;
  name: string;
  teamLeader: string;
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
  type: string;
  teamLeaderName: string;
  description: string;
  peopleCount: number;
  billingCategory?: "Billing" | "Non-Billing";
};

type AddEmployeeModalProps = {
  employees: Employee[];
  workItems: WorkItem[];
  selectedItem: WorkItem;
  onClose: () => void;
  onAddExisting: (
    employeeId: number,
    dailyHours: number,
    designation: string,
    reportsToEmployeeId: number | null,
    billingStatus: BillingStatus,
    /** Needed for employees not yet on any work item (e.g. newly added). */
    employeeName: string
  ) => boolean;
};

export default function AddEmployeeModal({
  employees,
  workItems,
  selectedItem,
  onClose,
  onAddExisting,
}: AddEmployeeModalProps) {
  const settings = useSettings();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [designation, setDesignation] = useState("");
  const [reportsToEmployeeId, setReportsToEmployeeId] = useState("");
  const [dailyHours, setDailyHours] = useState("4");

  const [billingStatus, setBillingStatus] = useState<BillingStatus>(
    selectedItem.billingCategory === "Non-Billing"
      ? "Non-Billable"
      : "Billable"
  );

  const [error, setError] = useState("");
  const [category, setCategory] = useState(4);
  const [search, setSearch] = useState("");
  const [directory, setDirectory] = useState<DirectoryEmployee[]>([]);
  const [detailsEmployee, setDetailsEmployee] = useState<DirectoryEmployee | null>(null);

  // Resource Directory records, for the Employee Details popup.
  useEffect(() => {
    resourceDirectoryService
      .getEmployees()
      .then(setDirectory)
      .catch((error) => console.error("Unable to load employee details:", error));
  }, []);

  // Every employee: those with allocations, plus Resource Directory employees
  // not yet assigned anywhere (e.g. newly added ones).
  const uniqueEmployees = useMemo(() => {
    const employeeMap = new Map<number, Employee>();

    employees.forEach((employee) => {
      if (!employeeMap.has(employee.id)) {
        employeeMap.set(employee.id, employee);
      }
    });

    directory.forEach((person) => {
      if (!employeeMap.has(person.id)) {
        employeeMap.set(person.id, {
          id: person.id,
          name: person.name,
          teamLeader: "",
          workItemId: 0,
          allocation: 0,
          dailyHours: 0,
          billingStatus: "Non-Billable",
          designation: person.designation,
        });
      }
    });

    return Array.from(employeeMap.values());
  }, [employees, directory]);

  const projectEmployees = employees.filter(
    (employee) => employee.workItemId === selectedItem.id
  );

  const availableEmployees = uniqueEmployees.filter(
    (employee) =>
      !projectEmployees.some(
        (assigned) => assigned.id === employee.id
      )
  );

  // Allocated hours per employee across all work items (Available = 8 - allocated).
  // Bench time counts as free (adding work moves it off the Bench), except
  // when adding to a Bench item itself.
  const allocatedById = useMemo(() => {
    const benchIds = new Set(
      workItems.filter((item) => item.type === "Bench").map((item) => item.id)
    );
    const countBench = selectedItem.type === "Bench";
    const totals = new Map<number, number>();
    employees.forEach((employee) => {
      if (!countBench && benchIds.has(employee.workItemId)) return;
      totals.set(employee.id, (totals.get(employee.id) ?? 0) + hoursOf(employee));
    });
    return totals;
  }, [employees, workItems, selectedItem.type]);

  // Hours each employee currently has on the Bench (shown as "on Bench").
  const benchById = useMemo(() => {
    const benchIds = new Set(
      workItems.filter((item) => item.type === "Bench").map((item) => item.id)
    );
    const totals = new Map<number, number>();
    employees
      .filter((employee) => benchIds.has(employee.workItemId))
      .forEach((employee) =>
        totals.set(employee.id, (totals.get(employee.id) ?? 0) + hoursOf(employee))
      );
    return totals;
  }, [employees, workItems]);

  const candidates = availableEmployees
    .map((employee) => {
      const allocated = allocatedById.get(employee.id) ?? 0;
      return {
        employee,
        rank: getSeniorityRank(employee.designation),
        allocated,
        available: Math.max(0, 8 - allocated),
      };
    })
    // Most available first, then by name.
    .sort((a, b) => b.available - a.available || a.employee.name.localeCompare(b.employee.name));

  const categoryCount = (rank: number) =>
    candidates.filter((c) => c.rank === rank).length;

  const visibleCandidates = candidates.filter(
    (c) =>
      c.rank === category &&
      (`${c.employee.name} EMP${String(c.employee.id).padStart(3, "0")} ${c.employee.designation ?? ""}`)
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  const selectedEmployee = uniqueEmployees.find(
    (employee) => employee.id === Number(selectedEmployeeId)
  );

  const currentAllocatedHours = selectedEmployee
    ? allocatedById.get(selectedEmployee.id) ?? 0
    : 0;

  const availableHours = Math.max(0, 8 - currentAllocatedHours);
  const enteredHours = Number(dailyHours);
  const allocation = (enteredHours / 8) * 100;

  // Role-based placement: only more-senior employees can be the manager.
  const seniority = getSeniority(designation);
  // Only employees at this designation's manager level can be chosen.
  const managerRank = getManagerRank(
    seniority.rank,
    projectEmployees
      .filter((employee) => employee.id !== selectedEmployee?.id)
      .map((employee) => getSeniorityRank(employee.designation))
  );
  const seniorEmployees = projectEmployees.filter(
    (employee) =>
      employee.id !== selectedEmployee?.id &&
      getSeniorityRank(employee.designation) === managerRank
  );

  function handleDesignationChange(value: string) {
    setDesignation(value);
    // Placement depends on the designation, so re-pick the manager.
    setReportsToEmployeeId("");
  }

  // Select the employee and show the same details popup as the Resource Directory.
  function handleEmployeeClick(employee: Employee) {
    handleEmployeeChange(String(employee.id));

    const empCode = `EMP${String(employee.id).padStart(3, "0")}`;
    const allocated = allocatedById.get(employee.id) ?? 0;

    setDetailsEmployee(
      directory.find((item) => item.id === employee.id) ?? {
        // Fallback when the directory record is not available.
        id: employee.id,
        employeeId: empCode,
        name: employee.name,
        email: "",
        designation: employee.designation ?? "",
        department: "",
        currentWork: employees
          .filter((item) => item.id === employee.id)
          .map((item) => workItems.find((work) => work.id === item.workItemId)?.name)
          .filter(Boolean)
          .join(", "),
        resourceType: employee.billingStatus,
        skill: "",
        utilization: Math.round((allocated / 8) * 100),
      }
    );
  }

  function handleEmployeeChange(value: string) {
    setSelectedEmployeeId(value);
    setReportsToEmployeeId("");
    setError("");

    const employee = uniqueEmployees.find(
      (item) => item.id === Number(value)
    );

    setDesignation(employee?.designation ?? "");

    // Keep Daily Hours within what this employee still has free.
    const free = Math.max(0, 8 - (allocatedById.get(Number(value)) ?? 0));
    setDailyHours((current) =>
      String(Math.min(Number(current) > 0 ? Number(current) : 4, free))
    );
  }

  function handleAddEmployee() {
    setError("");

    if (!selectedEmployee) {
      setError("Please select an existing employee.");
      return;
    }

    if (!designation.trim()) {
      setError("Please enter the employee designation.");
      return;
    }

    if (
      !Number.isFinite(enteredHours) ||
      enteredHours <= 0
    ) {
      setError("Please enter valid daily working hours.");
      return;
    }

    if (availableHours <= 0) {
      setError("This employee has no remaining daily working hours.");
      return;
    }

    if (enteredHours > availableHours) {
      setError(
        `Only ${availableHours.toFixed(1)} hours are available for this employee.`
      );
      return;
    }

    const reportingManagerId =
      reportsToEmployeeId === ""
        ? null
        : Number(reportsToEmployeeId);

    if (reportingManagerId === selectedEmployee.id) {
      setError("An employee cannot report to themselves.");
      return;
    }

    if (
      reportingManagerId !== null &&
      !seniorEmployees.some(
        (employee) => employee.id === reportingManagerId
      )
    ) {
      setError("Reports To must be at this designation's manager level.");
      return;
    }

    const wasAdded = onAddExisting(
      selectedEmployee.id,
      enteredHours,
      designation.trim(),
      reportingManagerId,
      billingStatus,
      selectedEmployee.name
    );

    if (!wasAdded) {
      setError("The employee could not be added. Please check the allocation details.");
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl shadow-xl">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-[#38234F]">
              Add Existing Employee
            </h2>
            <p className="text-xs text-gray-500">
              Assign an existing employee to {selectedItem.name}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800 text-2xl"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Select Employee *
            </label>

            {/* Step 1: category */}
            <div className="flex flex-wrap gap-1.5 mb-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item.rank}
                  type="button"
                  onClick={() => setCategory(item.rank)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    category === item.rank
                      ? "border-[#68438A] bg-[#68438A] text-white"
                      : "border-[#E8E1ED] bg-white text-[#68438A] hover:border-[#BDA8D0]"
                  }`}
                >
                  {item.label} ({categoryCount(item.rank)})
                </button>
              ))}
            </div>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, EMP id or designation"
              className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-sm mb-2"
            />

            {/* Step 2: employees of that category with allocated / available hours */}
            <div className="max-h-52 overflow-y-auto rounded-lg border border-[#E8E1ED] divide-y divide-[#F1ECF5]">
              {visibleCandidates.map(({ employee, allocated, available }) => {
                const isFull = available <= 0;
                const isSelected = employee.id === Number(selectedEmployeeId);
                const percent = Math.min((allocated / 8) * 100, 100);

                return (
                  <button
                    key={employee.id}
                    type="button"
                    disabled={isFull}
                    title={isFull ? "Fully allocated (0 h available)" : undefined}
                    onClick={() => handleEmployeeClick(employee)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                      isSelected
                        ? "bg-[#F5F0F9]"
                        : isFull
                          ? "cursor-not-allowed opacity-50"
                          : "hover:bg-[#FAF7FC]"
                    }`}
                  >
                    <span
                      className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${
                        isSelected ? "border-[#68438A] bg-[#68438A]" : "border-gray-300"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#38234F]">
                        {employee.name}
                      </span>
                      <span className="block truncate text-[11px] text-gray-500">
                        EMP{String(employee.id).padStart(3, "0")} · {employee.designation || "No designation"}
                        {selectedItem.type !== "Bench" && (benchById.get(employee.id) ?? 0) > 0 && (
                          <span className="ml-1 rounded bg-slate-100 px-1 font-semibold text-slate-600">
                            {(benchById.get(employee.id) ?? 0).toFixed(1)}h on Bench
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="w-28 shrink-0 text-[10px] font-semibold text-[#68438A]">
                      <span className="flex justify-between">
                        <span>{allocated.toFixed(1)}h used</span>
                        <span>{available.toFixed(1)}h free</span>
                      </span>
                      <span className="mt-1 block h-1.5 rounded-full bg-[#EEE6F4] overflow-hidden">
                        <span
                          className="block h-full bg-[#68438A]"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                    </span>
                  </button>
                );
              })}

              {visibleCandidates.length === 0 && (
                <p className="px-3 py-4 text-center text-xs text-gray-500">
                  {availableEmployees.length === 0
                    ? "No existing employees are available to add to this work item."
                    : "No employees in this category."}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Designation *
            </label>
            <input
              type="text"
              value={designation}
              onChange={(event) => handleDesignationChange(event.target.value)}
              placeholder="Example: Senior Software Developer"
              list="designation-options"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
            {/* Suggestions from Settings; any designation can still be typed. */}
            <datalist id="designation-options">
              {settings.designations
                .filter((item) => item.isActive)
                .map((item) => (
                  <option key={item.id} value={item.name} />
                ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Billing Status *
              </label>
              <select
                value={billingStatus}
                onChange={(event) =>
                  setBillingStatus(event.target.value as BillingStatus)
                }
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              >
                {optionsWith(settings.billingStatuses, billingStatus).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">
                Daily Hours * <span className="font-normal text-xs text-gray-400">(of 8)</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0.1"
                  max={availableHours}
                  step="0.5"
                  value={dailyHours}
                  onChange={(event) => setDailyHours(event.target.value)}
                  className="w-full border border-gray-300 rounded-lg pl-3 pr-16 py-2 text-sm"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#68438A]">
                  {Number.isFinite(enteredHours) && enteredHours > 0
                    ? `${allocation.toFixed(1)}%`
                    : "0%"}
                </span>
              </div>
              {selectedEmployee &&
                selectedItem.type !== "Bench" &&
                (benchById.get(selectedEmployee.id) ?? 0) > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Bench time counts as free. Hours added here are moved off the Bench.
                  </p>
                )}
            </div>
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 px-5 py-3 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-600"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleAddEmployee}
            disabled={
              !selectedEmployee ||
              availableEmployees.length === 0 ||
              availableHours <= 0
            }
            className="px-5 py-2 rounded-lg bg-[#68438A] hover:bg-[#55346F] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold"
          >
            Add Employee
          </button>
        </div>
      </div>

      {detailsEmployee && (
        <EmployeeDetailsModal
          employee={detailsEmployee}
          onClose={() => setDetailsEmployee(null)}
        />
      )}
    </div>
  );
}
