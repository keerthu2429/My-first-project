
"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import EmployeeAllocationDetails from "./EmployeeAllocationDetails";
import AddEmployeeModal from "./AddEmployeeModal";
import RemoveEmployeeModal from "./RemoveEmployeeModal";
import { buildHierarchy } from "../../../lib/hierarchy";
import type { BenchPerson } from "../../../lib/bench";
import Link from "next/link";
import { EmptyState } from "../../components/ui/Card";
import { ArrowRightIcon, BriefcaseIcon, CheckIcon, ClockIcon, PlusIcon, TrashIcon, UserIcon, UsersIcon } from "../../components/ui/Icons";
import { initials } from "../../components/ui/tones";

type BillingStatus = "Billable" | "Non-Billable";

type WorkItem = {
  id: number;
  name: string;
  type: string;
  teamLeaderName: string;
  description: string;
  peopleCount: number;
  billingCategory?: "Billing" | "Non-Billing";
};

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

type ProjectDetailsProps = {
  selectedItem: WorkItem;
  employees: Employee[];
  workItems?: WorkItem[];
  /** Bench work item only: people with free hours or no work at all. */
  bench?: { partly: BenchPerson[]; notAssigned: BenchPerson[] };
  onBack: () => void;

  onUpdateEmployee: (
    employeeId: number,
    dailyHours: number,
    allocation: number
  ) => void;

  onUpdateBillingStatus: (
    employeeId: number,
    billingStatus: BillingStatus
  ) => void;

  onAddExisting: (
    employeeId: number,
    dailyHours: number,
    designation: string,
    reportsToEmployeeId: number | null,
    billingStatus: BillingStatus,
    /** Needed for employees not yet on any work item (e.g. newly added). */
    employeeName: string
  ) => boolean;

  onRemoveEmployee: (employeeId: number) => void;
};

export default function ProjectDetails({
  selectedItem,
  employees,
  workItems = [],
  bench,
  onBack,
  onUpdateEmployee,
  onUpdateBillingStatus,
  onAddExisting,
  onRemoveEmployee,
}: ProjectDetailsProps) {
  const [selectedEmployee, setSelectedEmployee] =
    useState<Employee | null>(null);

  const [showAddEmployee, setShowAddEmployee] = useState(false);
  // undefined = closed, null = open with the picker, id = confirm this employee.
  const [removeTarget, setRemoveTarget] = useState<number | null | undefined>(undefined);
  const [notice, setNotice] = useState("");

  const projectEmployees = employees.filter(
    (employee) => employee.workItemId === selectedItem.id
  );

  function handleSaveHours(dailyHours: number) {
    if (!selectedEmployee) return;

    const allocation = (dailyHours / 8) * 100;

    onUpdateEmployee(
      selectedEmployee.id,
      dailyHours,
      allocation
    );

    setSelectedEmployee(null);
  }

  // Role-based tree: seniors above juniors (null = reports to Team Leader).
  const hierarchy = buildHierarchy(projectEmployees);

  function getDirectReports(employeeId: number | null) {
    return hierarchy.get(employeeId) ?? [];
  }

  // Employee card in the tree: name, an 8-block day meter (one block per hour), billing pill and actions.
  function renderCard(employee: Employee) {
    const dailyHours = employee.dailyHours ?? (employee.allocation / 100) * 8;
    const isBillable = employee.billingStatus === "Billable";
    // Bench work item: blue card, hours shown as free time.
    const isBench = Boolean(bench);

    return (
      <div
        className={`w-full rounded-2xl border bg-white p-4 text-left shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:-translate-y-0.5 sm:w-[284px] ${
          isBench
            ? "border-blue-100 hover:border-blue-200 hover:shadow-[0_10px_24px_-12px_rgba(37,99,235,0.28)]"
            : "border-[#ECE7F1] hover:border-[#DCCFE7] hover:shadow-[0_10px_24px_-12px_rgba(104,67,138,0.28)]"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-2 ring-white ${
              isBench
                ? "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-700"
                : "bg-gradient-to-br from-[#F3EDF7] to-[#E6D9F1] text-[#5A3878]"
            }`}
            aria-hidden="true"
          >
            {initials(employee.name)}
            {isBench && (
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#2A1A3B]" title={employee.name}>
              {employee.name}
            </p>
            <p className="truncate text-xs text-gray-500" title={employee.designation}>
              {employee.designation || "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRemoveTarget(employee.id)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-500"
            aria-label={`Remove ${employee.name}`}
            title="Remove"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pt-4" title={`${Math.round(employee.allocation)}% allocation`}>
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-gray-400">EMP{String(employee.id).padStart(3, "0")}</span>
            {isBench ? (
              <span className="text-gray-500">
                {dailyHours >= 8 ? (
                  <span className="font-semibold text-blue-700">Free all day</span>
                ) : (
                  <>
                    <span className="font-semibold tabular-nums text-blue-700">{dailyHours.toFixed(1)}h</span> free
                  </>
                )}
              </span>
            ) : (
              <span className="text-gray-500">
                <span className="font-semibold tabular-nums text-[#2A1A3B]">{dailyHours.toFixed(1)}h</span> / 8h
              </span>
            )}
          </div>
          <div className="flex gap-1 pt-1.5" aria-hidden="true">
            {Array.from({ length: 8 }, (_, hour) => {
              const fill = Math.min(Math.max(dailyHours - hour, 0), 1);
              return (
                <span key={hour} className={`h-1.5 flex-1 overflow-hidden rounded-full ${isBench ? "bg-blue-100/70" : "bg-[#F0EAF5]"}`}>
                  <span
                    className={`block h-full rounded-full ${isBench ? "bg-blue-500" : "bg-[#68438A]"}`}
                    style={{ width: `${fill * 100}%` }}
                  />
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-4">
          <button
            type="button"
            role="switch"
            aria-checked={isBillable}
            onClick={() =>
              onUpdateBillingStatus(employee.id, isBillable ? "Non-Billable" : "Billable")
            }
            title="Click to switch"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition ${
              isBillable
                ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15 hover:bg-emerald-100"
                : "bg-gray-50 text-gray-500 ring-gray-300/60 hover:bg-gray-100"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isBillable ? "bg-emerald-500" : "bg-gray-400"}`} />
            {isBillable ? "Billable" : "Non-Billable"}
          </button>

          <button
            type="button"
            onClick={() => setSelectedEmployee(employee)}
            className={`group inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-semibold transition ${
              isBench ? "text-blue-700 hover:bg-blue-50" : "text-[#68438A] hover:bg-[#F3EDF7]"
            }`}
          >
            View Details
            <ArrowRightIcon className="h-3 w-3 transition group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    );
  }

  // Org chart: each person, then their reports joined by elbow lines (see .org-tree in globals.css).
  function renderNode(employee: Employee): ReactNode {
    return (
      <li key={employee.id}>
        {renderCard(employee)}
        {renderChildren(employee.id)}
      </li>
    );
  }

  function renderChildren(parentId: number | null): ReactNode {
    const reports = getDirectReports(parentId);
    if (reports.length === 0) return null;
    return <ul>{reports.map(renderNode)}</ul>;
  }

  if (selectedEmployee) {
    const latestEmployee =
      employees.find(
        (employee) =>
          employee.id === selectedEmployee.id &&
          employee.workItemId === selectedItem.id
      ) ?? selectedEmployee;

    return (
      <EmployeeAllocationDetails
        employee={latestEmployee}
        workItem={selectedItem}
        onBack={() => setSelectedEmployee(null)}
        onSave={handleSaveHours}
        maxHours={
          Math.round(
            Math.max(
              0,
              8 -
                employees
                  .filter(
                    (employee) =>
                      employee.id === latestEmployee.id &&
                      employee.workItemId !== selectedItem.id
                  )
                  .reduce(
                    (total, employee) =>
                      total + (employee.dailyHours ?? (employee.allocation / 100) * 8),
                    0
                  )
            ) * 100
          ) / 100
        }
      />
    );
  }

  const totalHours =
    Math.round(
      projectEmployees.reduce(
        (sum, employee) => sum + (employee.dailyHours ?? (employee.allocation / 100) * 8),
        0
      ) * 10
    ) / 10;
  const billableCount = projectEmployees.filter((employee) => employee.billingStatus === "Billable").length;
  // Bench work item only: totals for the header.
  const benchFreeHours = bench
    ? Math.round(
        (totalHours +
          [...bench.partly, ...bench.notAssigned].reduce((sum, person) => sum + person.benchHours, 0)) *
          10
      ) / 10
    : 0;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="group inline-flex items-center gap-2 rounded-full border border-[#E6DDEE] bg-white py-1.5 pl-1.5 pr-4 text-sm font-medium text-[#5A3878] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-[#D3C1E2] hover:bg-[#FAF7FC]"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F3EDF7] transition group-hover:-translate-x-0.5 group-hover:bg-[#68438A] group-hover:text-white">
          <ArrowRightIcon className="h-3.5 w-3.5 rotate-180" />
        </span>
        Back to All Projects
      </button>

      {/* Project summary */}
      <header className="overflow-hidden rounded-2xl border border-[#ECE7F1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div
          className={`flex flex-col gap-5 p-6 sm:px-8 lg:flex-row lg:items-start lg:justify-between ${
            bench ? "bg-gradient-to-b from-blue-50/60 to-white" : ""
          }`}
        >
          <div className="flex min-w-0 items-start gap-4">
            {bench ? (
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-[0_8px_18px_-8px_rgba(37,99,235,0.6)] sm:flex">
                <ClockIcon className="h-5 w-5" />
              </span>
            ) : (
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F3EDF7] to-[#E9DDF3] text-[#68438A] ring-1 ring-inset ring-[#68438A]/10 sm:flex">
                <BriefcaseIcon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="text-2xl font-semibold tracking-tight text-[#2A1A3B]">{selectedItem.name}</h1>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      bench ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/10" : "bg-[#F3EDF7] text-[#5A3878]"
                    }`}
                  >
                    {selectedItem.type}
                  </span>
                  {selectedItem.billingCategory && (
                    <span className="rounded-md border border-[#ECE7F1] px-2 py-0.5 text-xs font-medium text-gray-500">
                      {selectedItem.billingCategory}
                    </span>
                  )}
                </div>
              </div>
              {selectedItem.description && (
                <p className="max-w-2xl pt-1.5 text-sm text-gray-500">{selectedItem.description}</p>
              )}
              <p className="flex items-center gap-1.5 pt-2 text-xs text-gray-400">
                <UserIcon className="h-3.5 w-3.5" />
                Led by <span className="font-medium text-gray-600">{selectedItem.teamLeaderName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center lg:shrink-0">
            <button
              type="button"
              onClick={() => {
                setNotice("");
                setRemoveTarget(null);
              }}
              disabled={projectEmployees.length === 0}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#ECE7F1] bg-white px-3.5 py-2 text-sm font-medium text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#ECE7F1] disabled:hover:bg-white disabled:hover:text-gray-600"
            >
              <TrashIcon className="h-4 w-4" />
              Remove Employee
            </button>
            <button
              type="button"
              onClick={() => {
                setNotice("");
                setShowAddEmployee(true);
              }}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#68438A] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#5A3878] active:scale-[0.98]"
            >
              <PlusIcon className="h-4 w-4" />
              Add Employee
            </button>
          </div>
        </div>

        {/* Stats footer */}
        {bench ? (
          <dl className="grid grid-cols-2 border-t border-[#F1ECF5] bg-[#FCFBFD] sm:grid-cols-4">
            {[
              { label: "Fully on bench", value: projectEmployees.length, hint: "Whole day free", dot: "bg-blue-500" },
              { label: "Partly on bench", value: bench.partly.length, hint: "Some free hours", dot: "bg-blue-300" },
              { label: "Not assigned", value: bench.notAssigned.length, hint: "No work items", dot: "bg-gray-300" },
              { label: "Free hours / day", value: `${benchFreeHours}h`, hint: "Ready to assign", dot: "" },
            ].map((stat, index) => (
              <div
                key={stat.label}
                className={`px-6 py-4 sm:px-8 ${index % 2 === 1 ? "border-l border-[#F1ECF5]" : ""} ${
                  index === 2 ? "sm:border-l sm:border-[#F1ECF5]" : ""
                } ${index > 1 ? "border-t border-[#F1ECF5] sm:border-t-0" : ""}`}
              >
                <dt className="flex items-center gap-1.5 text-xs text-gray-500">
                  {stat.dot && <span className={`h-2 w-2 rounded-full ${stat.dot}`} />}
                  {stat.label}
                </dt>
                <dd className={`pt-0.5 text-xl font-semibold tabular-nums ${stat.dot ? "text-[#2A1A3B]" : "text-blue-700"}`}>
                  {stat.value}
                </dd>
                <p className="text-[11px] text-gray-400">{stat.hint}</p>
              </div>
            ))}
          </dl>
        ) : (
        <dl className="grid grid-cols-2 border-t border-[#F1ECF5] bg-[#FCFBFD] sm:grid-cols-[1fr_1fr_2fr]">
          <div className="px-6 py-4 sm:px-8">
            <dt className="text-xs text-gray-500">Employees</dt>
            <dd className="pt-0.5 text-xl font-semibold tabular-nums text-[#2A1A3B]">{projectEmployees.length}</dd>
          </div>
          <div className="border-l border-[#F1ECF5] px-6 py-4 sm:px-8">
            <dt className="text-xs text-gray-500">Hours / day</dt>
            <dd className="pt-0.5 text-xl font-semibold tabular-nums text-[#2A1A3B]">
              {totalHours}
              <span className="text-sm font-normal text-gray-400">h</span>
            </dd>
          </div>
          <div className="col-span-2 border-t border-[#F1ECF5] px-6 py-4 sm:col-span-1 sm:border-l sm:border-t-0 sm:px-8">
            <dt className="text-xs text-gray-500">Billing mix</dt>
            <dd className="pt-2">
              <div className="flex h-1.5 overflow-hidden rounded-full bg-gray-200">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${projectEmployees.length ? (billableCount / projectEmployees.length) * 100 : 0}%` }}
                />
              </div>
              <div className="flex items-center gap-4 pt-2 text-xs text-gray-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="font-semibold tabular-nums text-[#2A1A3B]">{billableCount}</span> Billable
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-gray-300" />
                  <span className="font-semibold tabular-nums text-[#2A1A3B]">{projectEmployees.length - billableCount}</span> Non-Billable
                </span>
              </div>
            </dd>
          </div>
        </dl>
        )}
      </header>

      {notice && (
        <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">✓ {notice}</p>
      )}

      {/* Team hierarchy */}
      <section className="overflow-hidden rounded-2xl border border-[#ECE7F1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#F1ECF5] px-6 py-4 sm:px-8">
          <div>
            <h2 className="text-base font-semibold text-[#2A1A3B]">Team Structure</h2>
            <p className="text-xs text-gray-500">Who reports to whom on this work item.</p>
          </div>
          <span className="shrink-0 rounded-full bg-[#F3EDF7] px-2.5 py-1 text-xs font-medium text-[#5A3878]">
            {projectEmployees.length} {projectEmployees.length === 1 ? "person" : "people"}
          </span>
        </div>

        <div className="overflow-x-auto bg-[#FCFBFD] bg-[radial-gradient(#ECE5F2_1px,transparent_1px)] [background-size:18px_18px] px-4 py-8 sm:px-8">
          <ul className="org-tree sm:mx-auto sm:w-max sm:min-w-full">
            <li>
              <div className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#3B2552] via-[#553374] to-[#7B4A9A] p-4 text-white shadow-[0_12px_28px_-14px_rgba(59,37,82,0.7)] sm:w-[284px]">
                <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10" aria-hidden="true" />
                <span className="pointer-events-none absolute -bottom-12 right-10 h-20 w-20 rounded-full bg-white/5" aria-hidden="true" />
                <div className="relative flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#553374] ring-4 ring-white/15">
                    {initials(selectedItem.teamLeaderName)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">Team Leader</p>
                    <h3 className="truncate text-base font-semibold leading-tight">{selectedItem.teamLeaderName}</h3>
                  </div>
                </div>
                <div className="relative mt-3 flex items-center gap-3 border-t border-white/15 pt-3 text-xs text-white/75">
                  <span className="flex items-center gap-1.5">
                    <UsersIcon className="h-3.5 w-3.5" />
                    {projectEmployees.length} {projectEmployees.length === 1 ? "member" : "members"}
                  </span>
                  <span className="h-3 w-px bg-white/20" aria-hidden="true" />
                  <span className="flex items-center gap-1.5">
                    <ClockIcon className="h-3.5 w-3.5" />
                    {totalHours}h / day
                  </span>
                </div>
              </div>

              {projectEmployees.length > 0 ? (
                renderChildren(null)
              ) : (
                <div className="w-full pt-4">
                  <EmptyState
                    icon={UsersIcon}
                    tone="purple"
                    title="No employees assigned yet."
                    description="Add people to this work item to build its team."
                    action={{ label: "Add Employee", onClick: () => setShowAddEmployee(true) }}
                    compact
                  />
                </div>
              )}
            </li>
          </ul>
        </div>
      </section>

      {bench && (
        <>
          <BenchSection
            variant="notAssigned"
            title="Not Assigned to Any Work"
            hint="No work items at all: the whole day is free."
            people={bench.notAssigned}
            empty="Everyone has at least one work item."
          />
          <BenchSection
            title="Partly on Bench"
            hint="Their work adds up to less than 8 hours a day. The free hours count as bench time."
            people={bench.partly}
            empty="No one has free hours."
          />
        </>
      )}

      {removeTarget !== undefined && (
        <RemoveEmployeeModal
          employees={employees}
          selectedItem={selectedItem}
          initialEmployeeId={removeTarget}
          onClose={() => setRemoveTarget(undefined)}
          onRemove={(employeeId) => {
            const name =
              projectEmployees.find((employee) => employee.id === employeeId)?.name ?? "Employee";
            onRemoveEmployee(employeeId);
            setNotice(`${name} was removed from ${selectedItem.name}.`);
          }}
        />
      )}

      {showAddEmployee && (
        <AddEmployeeModal
          employees={employees}
          workItems={workItems}
          selectedItem={selectedItem}
          onClose={() => setShowAddEmployee(false)}
          onAddExisting={(
            employeeId,
            dailyHours,
            designation,
            reportsToEmployeeId,
            billingStatus,
            employeeName
          ) => {
            const wasAdded = onAddExisting(
              employeeId,
              dailyHours,
              designation,
              reportsToEmployeeId,
              billingStatus,
              employeeName
            );

            if (wasAdded) {
              setShowAddEmployee(false);
            }

            return wasAdded;
          }}
        />
      )}
    </div>
  );
}

/** Read-only bench list: follows the allocations, so assigning work removes people. */
function BenchSection({
  title,
  hint,
  people,
  empty,
  variant = "partly",
}: {
  title: string;
  hint: string;
  people: BenchPerson[];
  empty: string;
  /** notAssigned: no work at all (dashed "open slot" cards). partly: some free hours. */
  variant?: "notAssigned" | "partly";
}) {
  const isUnassigned = variant === "notAssigned";
  return (
    <section className="overflow-hidden rounded-2xl border border-[#ECE7F1] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex flex-col gap-3 border-b border-[#F1ECF5] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex min-w-0 items-start gap-3">
          {isUnassigned ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-900/5">
              <UserIcon className="h-4 w-4" />
            </span>
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/10">
              <ClockIcon className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#2A1A3B]">
              {title}{" "}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                  isUnassigned ? "bg-gray-100 text-gray-700" : "bg-blue-50 text-blue-700"
                }`}
              >
                {people.length}
              </span>
            </h3>
            <p className="pt-0.5 text-xs text-gray-500">{hint}</p>
          </div>
        </div>
        {people.length > 0 && (
          <Link
            href="/manager/utilization-gaps"
            className="group inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#ECE7F1] px-3 py-1.5 text-xs font-semibold text-[#5A3878] transition hover:border-[#D6C6E3] hover:bg-[#F7F2FB] sm:self-auto"
          >
            Assign work
            <ArrowRightIcon className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>

      {people.length === 0 ? (
        <div className="px-6 py-5 sm:px-8">
          <div className="flex items-center gap-4 rounded-xl border border-dashed border-emerald-200 bg-gradient-to-r from-emerald-50/70 to-white px-5 py-4">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm ring-1 ring-emerald-100">
              <CheckIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2A1A3B]">{empty}</p>
              <p className="pt-0.5 text-xs text-gray-500">Nothing to do here right now. This list updates by itself.</p>
            </div>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
          {people.map((person) => {
            const busyHours = Math.max(0, Math.round((8 - person.benchHours) * 10) / 10);
            return (
              <li
                key={person.id}
                className={`flex flex-col rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(37,99,235,0.28)] ${
                  isUnassigned
                    ? "border-dashed border-gray-300 bg-gray-50/40 hover:border-blue-300 hover:bg-white"
                    : "border-blue-100 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-blue-200"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-2 ring-white ${
                      isUnassigned
                        ? "bg-gray-100 text-gray-600"
                        : "bg-gradient-to-br from-blue-50 to-blue-100 text-blue-700"
                    }`}
                    aria-hidden="true"
                  >
                    {initials(person.name)}
                    <span
                      className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                        isUnassigned ? "bg-gray-400" : "bg-amber-400"
                      }`}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#2A1A3B]" title={person.name}>
                      {person.name}
                    </p>
                    <p className="truncate text-xs text-gray-500" title={person.designation}>
                      EMP{String(person.id).padStart(3, "0")} · {person.designation || "—"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right" title={`${person.benchHours} hours on bench`}>
                    <p className="text-lg font-semibold leading-none tabular-nums text-blue-700">
                      {person.benchHours.toFixed(1)}h
                    </p>
                    <p className="pt-1 text-[11px] text-gray-400"> bench</p>
                  </div>
                </div>

                <div className="pt-4">
                  <div className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: 8 }, (_, hour) => {
                      const busyFill = Math.min(Math.max(busyHours - hour, 0), 1);
                      return (
                        <span key={hour} className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-blue-400">
                          <span className="block h-full bg-[#68438A]" style={{ width: `${busyFill * 100}%` }} />
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-4 pt-2 text-[11px] text-gray-500">
                    {!isUnassigned && (
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#68438A]" />
                        {busyHours}h on work
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-blue-400" />
                      {isUnassigned ? "Free all day" : `${person.benchHours}h free`}
                    </span>
                  </div>
                </div>

                <div className="mt-3 border-t border-[#F1ECF5] pt-3 text-xs">
                  {person.work.length > 0 ? (
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="text-gray-400">Works on: </span>
                      {person.work.map((item, index) => (
                        <span
                          key={`${item.name}-${index}`}
                          className="max-w-full truncate rounded-md bg-[#F5F1F9] px-2 py-0.5 font-medium text-[#5A3878]"
                        >
                          {item.name} ({item.hours}h){index < person.work.length - 1 ? ", " : ""}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500">No work assigned</span>
                      <Link
                        href="/manager/utilization-gaps"
                        className="group inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-blue-700 transition hover:bg-blue-50"
                      >
                        Assign
                        <ArrowRightIcon className="h-3 w-3 transition group-hover:translate-x-0.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
