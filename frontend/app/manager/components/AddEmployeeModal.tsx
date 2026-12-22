
"use client";

import { useSettings } from "../../../lib/useSettings";
import { optionsWith } from "../../../lib/settings";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Combobox from "../../components/ui/Combobox";
import {
  AlertIcon,
  CheckIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "../../components/ui/Icons";
import { resourceDirectoryService } from "../../../lib/api/services";
import type { DirectoryEmployee } from "../../../lib/api/types";
import EmployeeDetailsModal from "../../components/EmployeeDetailsModal";
import { initials } from "../../components/ui/tones";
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

/** Category value of the Bench tab (seniority ranks are 1-4). */
const BENCH_TAB = -1;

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

  // Typing a search looks in every category, not only the selected tab.
  const query = search.trim().toLowerCase();
  const searching = query !== "";
  const matches = (c: (typeof candidates)[number]) =>
    `${c.employee.name} EMP${String(c.employee.id).padStart(3, "0")} ${c.employee.designation ?? ""}`
      .toLowerCase()
      .includes(query);

  // Bench tab: everyone with Bench time or no work at all, any seniority.
  // Not offered when adding to a Bench item itself.
  const showBenchTab = selectedItem.type !== "Bench";
  const onBench = (id: number) =>
    (benchById.get(id) ?? 0) > 0 ||
    !employees.some((employee) => employee.id === id && hoursOf(employee) > 0);
  const inCategory = (c: (typeof candidates)[number], tab: number) =>
    tab === BENCH_TAB ? onBench(c.employee.id) : c.rank === tab;

  const categoryCount = (tab: number) =>
    candidates.filter((c) => inCategory(c, tab) && (!searching || matches(c))).length;

  const visibleCandidates = candidates.filter((c) =>
    searching ? matches(c) : inCategory(c, category)
  );
  const categoryLabel = (rank: number) =>
    CATEGORIES.find((item) => item.rank === rank)?.label ?? "Other";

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

  // While open: the page behind does not scroll, and Esc closes the top-most popup.
  useEffect(() => {
    const html = document.documentElement;
    const previous = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      html.style.overflow = previous.html;
      document.body.style.overflow = previous.body;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (detailsEmployee) setDetailsEmployee(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailsEmployee, onClose]);

  const designationOptions = settings.designations
    .filter((item) => item.isActive)
    .map((item) => item.name);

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

  const billingOptions = optionsWith(settings.billingStatuses, billingStatus);
  const empCode = (id: number) => `EMP${String(id).padStart(3, "0")}`;
  const tabs = [
    ...CATEGORIES.map((c) => ({ key: c.rank, label: c.label })),
    ...(showBenchTab ? [{ key: BENCH_TAB, label: "Bench" }] : []),
  ];

  const inputClass =
    "w-full rounded-xl border border-[#E5E0EA] bg-white px-3 py-2.5 text-sm text-[#1B2433] outline-none transition placeholder:text-gray-400 focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15";
  const labelClass = "mb-1.5 block text-xs font-semibold text-[#5B4A6B]";

  // Day preview for the chosen person: already busy, this new work, still free (of 8h).
  const newHours = Number.isFinite(enteredHours) && enteredHours > 0 ? Math.min(enteredHours, availableHours) : 0;
  const tooMany = Number.isFinite(enteredHours) && enteredHours > availableHours;
  const pct = (hours: number) => `${Math.max(0, Math.min(100, (hours / 8) * 100))}%`;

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
        aria-labelledby="add-existing-title"
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start gap-3.5 border-b border-[#F1ECF5] px-6 py-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5A3878] to-[#8A5AAE] text-white shadow-md shadow-[#68438A]/25">
            <PlusIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="add-existing-title" className="text-lg font-semibold tracking-tight text-[#2A1A3B]">
              Add Employee
            </h2>
            <p className="mt-0.5 truncate text-sm text-gray-500">
              to <span className="font-medium text-[#68438A]">{selectedItem.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 shrink-0 rounded-full p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-5">
          <section>

            {/* Pill tabs */}
            <div
              role="tablist"
              aria-label="Seniority"
              className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-[#F6F2F9] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map(({ key, label }) => {
                const active = !searching && category === key;
                const bench = key === BENCH_TAB;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={bench ? "Employees on the Bench or with no work, any seniority" : undefined}
                    onClick={() => {
                      setCategory(key);
                      setSearch("");
                    }}
                    className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs transition ${
                      active
                        ? `bg-white font-semibold shadow-sm ${bench ? "text-blue-700" : "text-[#38234F]"}`
                        : "text-gray-500 hover:text-[#38234F]"
                    }`}
                  >
                    {label}
                    <span
                      className={`rounded-full px-1.5 text-[10px] font-semibold ${
                        active ? (bench ? "bg-blue-50 text-blue-700" : "bg-[#F1EAF7] text-[#68438A]") : "text-gray-400"
                      }`}
                    >
                      {categoryCount(key)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative mb-2.5">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, EMP id or designation"
                aria-label="Search employees"
                className={`${inputClass} pl-9`}
              />
            </div>

            <div
              role="radiogroup"
              aria-label="Employees"
              className="max-h-52 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5"
            >
              {visibleCandidates.map(({ employee, available, rank }) => {
                const isFull = available <= 0;
                const isSelected = employee.id === Number(selectedEmployeeId);
                const benchHours = benchById.get(employee.id) ?? 0;
                const benchy = selectedItem.type !== "Bench" && benchHours > 0;

                return (
                  <button
                    key={employee.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isFull}
                    title={isFull ? "Fully allocated (0 h available)" : undefined}
                    onClick={() => handleEmployeeClick(employee)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "border-[#CDB8DE] bg-[#F7F3FA] ring-1 ring-[#68438A]/15"
                        : isFull
                          ? "cursor-not-allowed border-transparent opacity-45"
                          : "border-transparent hover:border-[#ECE7F1] hover:bg-[#FCFBFD]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        benchy ? "bg-blue-50 text-blue-700" : "bg-[#F1EAF7] text-[#68438A]"
                      }`}
                    >
                      {initials(employee.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[#1B2433]">{employee.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-gray-500">
                        {empCode(employee.id)} · {employee.designation || "No designation"}
                        {(searching || category === BENCH_TAB) && <> · {categoryLabel(rank)}</>}
                        {benchy && <span className="text-blue-600"> · {benchHours.toFixed(1)}h on Bench</span>}
                      </span>
                    </span>
                    <span className="flex w-16 shrink-0 flex-col items-end gap-1">
                      <span className={`text-xs ${isFull ? "text-gray-400" : "font-semibold text-[#68438A]"}`}>
                        {isFull ? "Full" : `${available.toFixed(1)}h free`}
                      </span>
                      <span aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-[#EEE8F3]">
                        <span className="block h-full rounded-full bg-[#9B72BD]" style={{ width: pct(available) }} />
                      </span>
                    </span>
                    <span
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                        isSelected ? "border-[#68438A] bg-[#68438A] text-white" : "border-gray-300"
                      }`}
                    >
                      {isSelected && <CheckIcon className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}

              {visibleCandidates.length === 0 && (
                <p className="rounded-xl border border-dashed border-[#E2D6EC] py-8 text-center text-sm text-gray-400">
                  {availableEmployees.length === 0
                    ? "No existing employees are available to add to this work item."
                    : searching
                      ? `No employees match "${search.trim()}".`
                      : category === BENCH_TAB
                        ? "No employees on the Bench."
                        : "No employees in this category."}
                </p>
              )}
            </div>
          </section>

          <section className="space-y-4 border-t border-[#F1ECF5] pt-5">

            <div>
              <label htmlFor="add-existing-designation" className={labelClass}>
                Designation
              </label>
              <Combobox
                id="add-existing-designation"
                value={designation}
                onChange={handleDesignationChange}
                options={designationOptions}
                placeholder="Example: Senior Software Developer"
                inputClassName={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p id="add-existing-billing-label" className={labelClass}>
                  Billing Status
                </p>
                <div role="radiogroup" aria-labelledby="add-existing-billing-label" className="flex gap-1 rounded-xl bg-[#F6F2F9] p-1">
                  {billingOptions.map((status) => {
                    const active = billingStatus === status;
                    const billable = status === "Billable";
                    return (
                      <button
                        key={status}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setBillingStatus(status as BillingStatus)}
                        className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                          active
                            ? `bg-white font-semibold shadow-sm ${billable ? "text-emerald-700" : "text-gray-700"}`
                            : "text-gray-500 hover:text-[#38234F]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${active ? (billable ? "bg-emerald-500" : "bg-gray-400") : "bg-gray-300"}`}
                        />
                        {status}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="add-existing-hours" className={labelClass}>
                  Daily Hours <span className="font-normal text-gray-400">(of 8)</span>
                </label>
                <div className="relative">
                  <input
                    id="add-existing-hours"
                    type="number"
                    min="0.1"
                    max={availableHours}
                    step="0.5"
                    value={dailyHours}
                    onChange={(event) => setDailyHours(event.target.value)}
                    className={`${inputClass} pr-16 ${tooMany ? "border-red-300 focus:border-red-400 focus:ring-red-100" : ""}`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-[#F6F2F9] px-1.5 py-0.5 text-[11px] font-medium text-[#68438A]">
                    {Number.isFinite(enteredHours) && enteredHours > 0 ? `${allocation.toFixed(1)}%` : "0%"}
                  </span>
                </div>
              </div>
            </div>

            {selectedEmployee && (
              <div className="rounded-xl border border-[#ECE7F1] bg-[#FCFBFD] p-3.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate font-semibold text-[#2A1A3B]">{selectedEmployee.name}&apos;s day</span>
                  <span className="shrink-0 text-gray-500">{availableHours.toFixed(1)}h free per day</span>
                </div>
                <div aria-hidden="true" className="mt-2 flex h-2 overflow-hidden rounded-full bg-[#EEE8F3]">
                  <span className="h-full bg-[#CBBBD9]" style={{ width: pct(currentAllocatedHours) }} />
                  <span className="h-full bg-gradient-to-r from-[#5A3878] to-[#8A5AAE]" style={{ width: pct(newHours) }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-500">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#CBBBD9]" />Busy {currentAllocatedHours.toFixed(1)}h</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#68438A]" />This work {newHours.toFixed(1)}h</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#EEE8F3] ring-1 ring-[#DCCFE7]" />Left {Math.max(0, availableHours - newHours).toFixed(1)}h</span>
                </div>
                {selectedItem.type !== "Bench" && (benchById.get(selectedEmployee.id) ?? 0) > 0 && (
                  <p className="mt-2 text-[11px] text-blue-600">Bench time counts as free and moves off the Bench.</p>
                )}
              </div>
            )}
          </section>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-[#F1ECF5] bg-[#FCFBFD] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="group inline-flex items-center gap-2 rounded-xl border border-[#E2D6EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#5A3878] transition hover:border-[#CDB8DE] hover:bg-[#F7F2FB] active:scale-[0.98]"
          >
            <XIcon className="h-4 w-4 text-[#9A86AE] transition group-hover:rotate-90 group-hover:text-[#5A3878]" />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAddEmployee}
            disabled={!selectedEmployee || availableEmployees.length === 0 || availableHours <= 0}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#5A3878] to-[#7B4A9A] py-2.5 pl-2.5 pr-5 text-sm font-semibold text-white shadow-md shadow-[#68438A]/25 transition hover:-translate-y-px hover:shadow-lg hover:shadow-[#68438A]/30 active:translate-y-0 active:scale-[0.98] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20">
              <CheckIcon className="h-3.5 w-3.5" />
            </span>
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
    </div>,
    document.body
  );
}
