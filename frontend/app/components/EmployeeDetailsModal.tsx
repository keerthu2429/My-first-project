"use client";

import type { DirectoryEmployee } from "../../lib/api/types";

type EmployeeDetailsModalProps = {
  employee: DirectoryEmployee;
  onClose: () => void;
};

// Employee Details popup shared by Resource Directory and Add Employee.
export default function EmployeeDetailsModal({
  employee,
  onClose,
}: EmployeeDetailsModalProps) {
  const rows: [string, string][] = [
    ["Name", employee.name],
    ["Employee ID", employee.employeeId],
    ["Email", employee.email],
    ["Designation", employee.designation],
    ["Department", employee.department],
    ["Current Work", employee.currentWork],
    ["Resource Type", employee.resourceType],
    ["Primary Skill", employee.skill],
    ["Utilization", `${employee.utilization}%`],
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#38234F]">
            Employee Details
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="text-xl text-gray-500 hover:text-gray-800"
          >
            ×
          </button>
        </div>

        <div className="space-y-3 text-sm">
          {rows.map(([label, value]) => (
            <p key={label}>
              <strong>{label}:</strong> {value || "-"}
            </p>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-lg bg-[#70417F] py-2 text-sm font-medium text-white hover:bg-[#593366]"
        >
          Close
        </button>
      </div>
    </div>
  );
}
