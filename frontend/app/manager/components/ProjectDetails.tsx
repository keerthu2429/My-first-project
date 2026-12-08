
"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import EmployeeAllocationDetails from "./EmployeeAllocationDetails";
import AddEmployeeModal from "./AddEmployeeModal";
import { buildHierarchy } from "../../../lib/hierarchy";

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
};

export default function ProjectDetails({
  selectedItem,
  employees,
  workItems = [],
  onBack,
  onUpdateEmployee,
  onUpdateBillingStatus,
  onAddExisting,
}: ProjectDetailsProps) {
  const [selectedEmployee, setSelectedEmployee] =
    useState<Employee | null>(null);

  const [showAddEmployee, setShowAddEmployee] = useState(false);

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

  // Compact employee card.
  function renderCard(employee: Employee) {
    const dailyHours = employee.dailyHours ?? (employee.allocation / 100) * 8;
    const percent = Math.min(Math.max((dailyHours / 8) * 100, 0), 100);
    const isBillable = employee.billingStatus === "Billable";

    return (
      <div className="w-full max-w-[340px] sm:w-[300px] rounded-xl border border-[#E5DCEC] bg-white p-4 shadow-sm text-left">
        <p className="font-semibold text-sm text-[#38234F] truncate" title={employee.name}>
          {employee.name}
        </p>
        <p className="text-[11px] text-gray-500 truncate" title={employee.designation}>
          EMP{String(employee.id).padStart(3, "0")} · {employee.designation || "—"}
        </p>

        <div className="mt-2 flex items-center gap-2" title={`${Math.round(employee.allocation)}% allocation`}>
          <div className="h-1.5 flex-1 rounded-full bg-[#EEE6F4] overflow-hidden">
            <div className="h-full rounded-full bg-[#68438A]" style={{ width: `${percent}%` }} />
          </div>
          <span className="text-[11px] font-semibold text-[#38234F]">{dailyHours.toFixed(1)}h</span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={isBillable}
            onClick={() =>
              onUpdateBillingStatus(employee.id, isBillable ? "Non-Billable" : "Billable")
            }
            className="flex items-center gap-1.5"
          >
            <span className={`relative w-7 h-4 rounded-full transition ${isBillable ? "bg-green-500" : "bg-gray-300"}`}>
              <span className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${isBillable ? "translate-x-3" : ""}`} />
            </span>
            <span className={`text-[11px] font-medium ${isBillable ? "text-green-700" : "text-gray-500"}`}>
              {isBillable ? "Billable" : "Non-Billable"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedEmployee(employee)}
            className="text-[11px] font-semibold text-[#68438A] hover:underline whitespace-nowrap"
          >
            View Details
          </button>
        </div>
      </div>
    );
  }

  // Original layout: card, vertical line, reports side by side (wrapping).
  function renderNode(employee: Employee): ReactNode {
    return (
      <div key={employee.id} className="flex flex-col items-center w-full sm:w-auto shrink-0">
        {renderCard(employee)}
        {renderChildren(employee.id)}
      </div>
    );
  }

  function renderChildren(parentId: number | null): ReactNode {
    const reports = getDirectReports(parentId);
    if (reports.length === 0) return null;

    return (
      <>
        <div className="w-px h-8 bg-[#C9B8D8]" />
        <div className="flex flex-col sm:flex-row justify-center items-center sm:items-start gap-6 w-full sm:w-max">
          {reports.map(renderNode)}
        </div>
      </>
    );
  }

  // Employee details screen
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
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-semibold text-[#68438A] hover:underline"
        >
          ← Back to All Projects
        </button>

        <button
          type="button"
          onClick={() => setShowAddEmployee(true)}
          className="bg-[#68438A] hover:bg-[#55346F] text-white px-3.5 py-2 rounded-lg text-sm font-semibold"
        >
          + Add Employee
        </button>
      </div>

      {/* Hierarchy */}
      <div className="bg-white rounded-xl border border-[#E8E1ED] shadow-sm p-5 overflow-x-auto">
        <div className="flex flex-col items-center w-full sm:w-max sm:min-w-full mx-auto">
          <div className="w-full max-w-[340px] bg-[#68438A] text-white rounded-xl p-4 shadow-sm">
            <p className="text-xs text-purple-100">TEAM LEADER</p>
            <h3 className="font-bold text-lg mt-1">{selectedItem.teamLeaderName}</h3>
            <p className="text-sm text-purple-100 mt-1">
              {selectedItem.name} · {projectEmployees.length} Employees
            </p>
          </div>

          {projectEmployees.length > 0 ? (
            renderChildren(null)
          ) : (
            <p className="text-sm text-gray-500 py-6">No employees assigned yet.</p>
          )}
        </div>
      </div>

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
