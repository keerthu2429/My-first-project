"use client";

import type { ReactNode } from "react";
import type { DirectoryEmployee } from "../../lib/api/types";
import { BriefcaseIcon, ClipboardIcon, MailIcon, TagIcon, UsersIcon, XIcon } from "./ui/Icons";
import { initials } from "./ui/tones";

type EmployeeDetailsModalProps = {
  employee: DirectoryEmployee;
  onClose: () => void;
};

const splitList = (value?: string) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

// Employee Details popup shared by Resource Directory and Add Employee.
export default function EmployeeDetailsModal({
  employee,
  onClose,
}: EmployeeDetailsModalProps) {
  const skills = splitList(employee.skill);
  const work = splitList(employee.currentWork);
  const utilization = Number(employee.utilization) || 0;
  const busyHours = (Math.min(utilization, 100) / 100) * 8;

  const status =
    utilization > 100
      ? { label: "Over-allocated", tone: "bg-red-50 text-red-700", bar: "bg-red-500" }
      : utilization >= 100
        ? { label: "Fully allocated", tone: "bg-[#F1EAF7] text-[#68438A]", bar: "bg-gradient-to-r from-[#5A3878] to-[#8A5AAE]" }
        : utilization === 0
          ? { label: "On bench", tone: "bg-blue-50 text-blue-700", bar: "bg-blue-400" }
          : { label: `${(8 - busyHours).toFixed(1)}h free`, tone: "bg-emerald-50 text-emerald-700", bar: "bg-gradient-to-r from-[#7B4A9A] to-[#A47BC4]" };

  const billable = (employee.resourceType ?? "").toLowerCase() === "billable";

  const tags = (items: string[], className: string) => (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className={`rounded-md px-2 py-0.5 text-xs font-medium ${className}`}>
          {item}
        </span>
      ))}
    </span>
  );

  const rows: { label: string; icon: ReactNode; value: ReactNode; wide?: boolean }[] = [
    {
      label: "Email",
      wide: true,
      icon: <MailIcon className="h-3.5 w-3.5" />,
      value: employee.email ? (
        <a href={`mailto:${employee.email}`} className="break-all text-[#68438A] hover:underline">
          {employee.email}
        </a>
      ) : null,
    },
    { label: "Department", icon: <UsersIcon className="h-3.5 w-3.5" />, value: employee.department },
    {
      label: "Resource Type",
      icon: <ClipboardIcon className="h-3.5 w-3.5" />,
      value: employee.resourceType ? (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
            billable ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${billable ? "bg-emerald-500" : "bg-gray-400"}`} />
          {employee.resourceType}
        </span>
      ) : null,
    },
    {
      label: "Current Work",
      icon: <BriefcaseIcon className="h-3.5 w-3.5" />,
      value: work.length > 0 ? tags(work, "border border-[#ECE7F1] bg-white text-[#38234F]") : null,
    },
    {
      label: "Primary Skill",
      icon: <TagIcon className="h-3.5 w-3.5" />,
      value: skills.length > 0 ? tags(skills, "bg-[#F5F1F9] text-[#5A3878]") : null,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1E1230]/35 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-details-name"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#F5EEFA] to-white px-5 pb-3 pt-4">
          <div className="relative flex items-start gap-4">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5A3878] to-[#8A5AAE] text-base font-semibold text-white shadow-md shadow-[#68438A]/25"
            >
              {initials(employee.name || "-")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A86AE]">Employee Details</p>
              <h2 id="employee-details-name" className="mt-0.5 truncate text-lg font-semibold tracking-tight text-[#2A1A3B]">
                {employee.name || "-"}
              </h2>
              <p className="mt-0.5 truncate text-sm text-gray-500">
                <span className="font-medium text-[#68438A]">{employee.employeeId}</span>
                {employee.designation && <> · {employee.designation}</>}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="-mr-1.5 shrink-0 rounded-full p-1.5 text-gray-400 transition hover:bg-white hover:text-gray-700"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Utilization */}
          <div className="px-5">
            <div className="rounded-xl border border-[#ECE7F1] px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-gray-500">
                  Utilization{" "}
                  <span className="ml-1 text-lg font-semibold tracking-tight text-[#2A1A3B]">{utilization}%</span>
                  <span className="ml-1.5 text-xs text-gray-400">{busyHours.toFixed(1)}h of 8h</span>
                </p>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.tone}`}>{status.label}</span>
              </div>
              <div aria-hidden="true" className="mt-2 grid grid-cols-8 gap-1">
                {Array.from({ length: 8 }, (_, i) => {
                  const fill = Math.max(0, Math.min(1, busyHours - i));
                  return (
                    <span key={i} className="h-1.5 overflow-hidden rounded-full bg-[#EEE8F3]">
                      <span className={`block h-full ${status.bar}`} style={{ width: `${fill * 100}%` }} />
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Details */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-5 py-3">
            {rows.map(({ label, icon, value, wide }) => (
              <div key={label} className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
                <dt className="flex items-center gap-1.5 text-xs text-gray-500">
                  <span className="text-[#9A7BB6]">{icon}</span>
                  {label}
                </dt>
                <dd className="mt-0.5 break-words text-sm font-medium text-[#1B2433]">{value || "-"}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#F1ECF5] bg-[#FCFBFD] px-5 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="group inline-flex items-center gap-2 rounded-xl bg-[#F3EDF7] px-4 py-2 text-sm font-semibold text-[#5A3878] transition hover:bg-[#68438A] hover:text-white hover:shadow-md hover:shadow-[#68438A]/25 active:scale-[0.98]"
          >
            <XIcon className="h-4 w-4 transition group-hover:rotate-90" />
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
