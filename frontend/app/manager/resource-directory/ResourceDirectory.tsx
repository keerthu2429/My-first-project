
"use client";

import { useSettings } from "../../../lib/useSettings";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { resourceDirectoryService } from "../../../lib/api/services";
import { getSessionUser } from "../../../lib/auth";

import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import TeamLeaderHeader from "../../teamleader/components/TeamLeaderHeader";
import TeamLeaderSidebar from "../../teamleader/components/TeamLeaderSidebar";

type Employee = {
  id: number;
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  currentWork: string;
  resourceType: string;
  skill: string;
  utilization: number;
  totalUtilization?: number;
};

type EmployeeForm = {
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  skill: string;
  dateOfBirth: string;
  personalEmail: string;
  phone: string;
  emergencyPhone: string;
  address: string;
  dateOfJoining: string;
  totalExperienceYears: string;
  skills: string; // comma-separated in the form
};

type FormField = {
  key: keyof EmployeeForm;
  label: string;
  type: "text" | "email" | "date" | "tel" | "number";
  placeholder: string;
  wide?: boolean;
};

const EMPLOYEE_FIELDS: FormField[] = [
  { key: "employeeId", label: "Employee ID", type: "text", placeholder: "EMP021" },
  { key: "name", label: "Full Name", type: "text", placeholder: "Enter full name" },
  { key: "email", label: "Official Email", type: "email", placeholder: "name@changepond.com" },
  { key: "designation", label: "Designation", type: "text", placeholder: "Software Developer" },
  { key: "department", label: "Department", type: "text", placeholder: "Development" },
  { key: "skill", label: "Primary Skill", type: "text", placeholder: "React, Node.js" },
];

const PROFILE_FIELDS: FormField[] = [
  { key: "dateOfBirth", label: "Date of Birth", type: "date", placeholder: "" },
  { key: "personalEmail", label: "Personal Email", type: "email", placeholder: "name@gmail.com" },
  { key: "phone", label: "Phone Number", type: "tel", placeholder: "+91 98400 12345" },
  { key: "emergencyPhone", label: "Emergency Number", type: "tel", placeholder: "+91 98400 54321" },
  { key: "dateOfJoining", label: "Date of Joining", type: "date", placeholder: "" },
  { key: "totalExperienceYears", label: "Total Experience (years)", type: "number", placeholder: "3.5" },
  { key: "address", label: "Address", type: "text", placeholder: "Door no, street, area, city, PIN", wide: true },
  { key: "skills", label: "Skills", type: "text", placeholder: "React, TypeScript, Git (comma-separated)", wide: true },
];

const PHONE_PATTERN = /^\+?[0-9 ()-]{10,20}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ResourceDirectoryProps = {
  role: "Manager" | "Team Leader";
};

const emptyForm: EmployeeForm = {
  employeeId: "",
  name: "",
  email: "",
  designation: "",
  department: "",
  skill: "",
  dateOfBirth: "",
  personalEmail: "",
  phone: "",
  emergencyPhone: "",
  address: "",
  dateOfJoining: "",
  totalExperienceYears: "",
  skills: "",
};

export default function ResourceDirectory({
  role,
}: ResourceDirectoryProps) {
  const settings = useSettings();
  const router = useRouter();
  const [activeMenu, setActiveMenu] = useState("Resource Directory");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    // Team Leaders see only the employees assigned to them.
    const request =
      role === "Team Leader"
        ? resourceDirectoryService.getTeamEmployees(getSessionUser()?.email ?? "")
        : resourceDirectoryService.getEmployees();

    request
      .then((list) => {
        if (cancelled) return;
        setEmployees(list as Employee[]);
        setLoadError("");
      })
      .catch((error) => {
        console.error("Unable to load employees:", error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load employees."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey, role]);

  const [search, setSearch] = useState("");
  const [designationFilter, setDesignationFilter] = useState("All");
  const [resourceFilter, setResourceFilter] = useState("All");
  const [skillFilter, setSkillFilter] = useState("All");

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState<EmployeeForm>(emptyForm);

  // Get unique designations
  const designations = [
    "All",
    ...Array.from(
      new Set(employees.map((employee) => employee.designation))
    ),
  ];

  // Get unique skills
  const skills = [
    "All",
    ...Array.from(
      new Set(employees.map((employee) => employee.skill))
    ),
  ];

  // Search and filter employees
  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const searchValue = search.toLowerCase();

      const matchesSearch =
        employee.name.toLowerCase().includes(searchValue) ||
        employee.employeeId.toLowerCase().includes(searchValue);

      const matchesDesignation =
        designationFilter === "All" ||
        employee.designation === designationFilter;

      const matchesResource =
        resourceFilter === "All" ||
        employee.resourceType === resourceFilter;

      const matchesSkill =
        skillFilter === "All" ||
        employee.skill === skillFilter;

      return (
        matchesSearch &&
        matchesDesignation &&
        matchesResource &&
        matchesSkill
      );
    });
  }, [
    employees,
    search,
    designationFilter,
    resourceFilter,
    skillFilter,
  ]);

  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Add employee - Manager only. Saved through the service (POST /employees).
  async function handleAddEmployee(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (role !== "Manager" || saving) {
      return;
    }

    const text = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, value.trim()])
    ) as EmployeeForm;

    if (Object.values(text).some((value) => !value)) {
      setFormError("Please fill in all fields.");
      return;
    }

    const input = {
      employeeId: text.employeeId,
      name: text.name,
      email: text.email.toLowerCase(),
      designation: text.designation,
      department: text.department,
      skill: text.skill,
      dateOfBirth: text.dateOfBirth,
      personalEmail: text.personalEmail.toLowerCase(),
      phone: text.phone,
      emergencyPhone: text.emergencyPhone,
      address: text.address,
      dateOfJoining: text.dateOfJoining,
      totalExperienceYears: Number(text.totalExperienceYears),
      skills: text.skills
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean),
    };

    const today = new Date().toISOString().slice(0, 10);

    const problem =
      !EMAIL_PATTERN.test(input.email)
        ? "Please enter a valid official email address."
        : !EMAIL_PATTERN.test(input.personalEmail)
          ? "Please enter a valid personal email address."
          : !PHONE_PATTERN.test(input.phone) || input.phone.replace(/\D/g, "").length < 10
            ? "Please enter a valid phone number (at least 10 digits)."
            : !PHONE_PATTERN.test(input.emergencyPhone) ||
                input.emergencyPhone.replace(/\D/g, "").length < 10
              ? "Please enter a valid emergency number (at least 10 digits)."
              : input.emergencyPhone === input.phone
                ? "Emergency number must be different from the phone number."
                : input.dateOfBirth >= today
                  ? "Date of birth must be in the past."
                  : input.dateOfJoining > today
                    ? "Date of joining cannot be in the future."
                    : input.dateOfJoining <= input.dateOfBirth
                      ? "Date of joining must be after the date of birth."
                      : !Number.isFinite(input.totalExperienceYears) ||
                          input.totalExperienceYears < 0 ||
                          input.totalExperienceYears > 50
                        ? "Total experience must be between 0 and 50 years."
                        : input.skills.length === 0
                          ? "Please add at least one skill."
                          : "";

    if (problem) {
      setFormError(problem);
      return;
    }

    if (
      employees.some(
        (employee) =>
          employee.employeeId.toLowerCase() === input.employeeId.toLowerCase()
      )
    ) {
      setFormError("Employee ID already exists.");
      return;
    }

    if (
      employees.some(
        (employee) => employee.email.trim().toLowerCase() === input.email
      )
    ) {
      setFormError("Email already exists.");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const created = await resourceDirectoryService.createEmployee(input);
      setEmployees((previous) => [...previous, created as Employee]);
      setForm(emptyForm);
      setShowModal(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Unable to save the employee."
      );
    } finally {
      setSaving(false);
    }
  }

  // Delete employee - Manager only. Also removes their work assignments.
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function handleDeleteEmployee() {
    if (!employeeToDelete || role !== "Manager" || deleting) return;

    setDeleting(true);
    setDeleteError("");

    try {
      await resourceDirectoryService.deleteEmployee(employeeToDelete.id);
      setEmployees((previous) =>
        previous.filter((employee) => employee.id !== employeeToDelete.id)
      );
      setEmployeeToDelete(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to delete the employee."
      );
    } finally {
      setDeleting(false);
    }
  }

  // Close Add Employee modal
  function closeAddModal() {
    setShowModal(false);
    setForm(emptyForm);
    setFormError("");
  }

  // Current page of the filtered list (page is clamped if the list shrinks).
  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pagedEmployees = filteredEmployees.slice(pageStart, pageStart + pageSize);
  const pageNumbers = getPageNumbers(currentPage, totalPages);

  return (
    <main className="min-h-screen bg-[#F7F5FA]">

      {/* Header based on role */}
      {role === "Manager" ? (
        <ManagerHeader />
      ) : (
        <TeamLeaderHeader />
      )}

      <div className="flex">

        {/* Sidebar based on role */}
        {role === "Manager" ? (
          <ManagerSidebar
            activeMenu={activeMenu}
            setActiveMenu={setActiveMenu}
          />
        ) : (
          <TeamLeaderSidebar />
        )}

        {/* Main Content */}
        <section className="flex-1 min-w-0 p-4 sm:p-6 text-gray-800">
          <div className="mx-auto max-w-7xl">

            {/* Page Header */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">

              <div>
                <h1 className="text-2xl font-bold text-[#38234F]">
                  Resource Directory
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                  {role === "Team Leader"
                    ? "Employees assigned to your team."
                    : "Search employees and view their current work allocation."}
                </p>
              </div>

              {/* Add Employee - Manager only */}
              {role === "Manager" && (
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="rounded-lg bg-[#70417F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#593366]"
                >
                  + Add Employee
                </button>
              )}

            </div>

            {/* Search and Filters */}
            <div className="mb-5 rounded-xl border border-[#E8E1ED] bg-white p-4 shadow-sm">

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">

                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search name or employee ID..."
                  className="rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#70417F]"
                />

                <select
                  value={designationFilter}
                  onChange={(e) => {
                    setDesignationFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  {designations.map((item) => (
                    <option key={item} value={item}>
                      {item === "All"
                        ? "All Designations"
                        : item}
                    </option>
                  ))}
                </select>

                <select
                  value={resourceFilter}
                  onChange={(e) => {
                    setResourceFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  <option value="All">All Resource Types</option>
                  {settings.resourceTypes
                    .filter((item) => item.isActive)
                    .map((item) => (
                      <option key={item.id} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                </select>

                <select
                  value={skillFilter}
                  onChange={(e) => {
                    setSkillFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  {skills.map((item) => (
                    <option key={item} value={item}>
                      {item === "All" ? "All Skills" : item}
                    </option>
                  ))}
                </select>

              </div>
            </div>

            {loadError && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                <span>Unable to load employees: {loadError}</span>
                <button
                  onClick={() => {
                    setLoading(true);
                    setReloadKey((key) => key + 1);
                  }}
                  className="font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Employee Table */}
            <div className="overflow-hidden rounded-xl border border-[#E8E1ED] bg-white shadow-sm">

              <div className="border-b px-5 py-4">
                <h2 className="font-semibold text-[#38234F]">
                  Employee List
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  {filteredEmployees.length} of {employees.length} employees match
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">

                  <thead className="bg-[#F7F5FA] text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-3">Employee</th>
                      <th className="px-5 py-3">Designation</th>
                      <th className="px-5 py-3">Current Work</th>
                      <th className="px-5 py-3">Resource Type</th>
                      <th className="px-5 py-3">Skill</th>
                      <th className="px-5 py-3">Utilization</th>
                      <th className="px-5 py-3">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y">

                    {pagedEmployees.map((employee) => (
                      <tr
                        key={employee.id}
                        className="hover:bg-gray-50"
                      >
                        <td className="px-5 py-4">
                          <p className="font-medium">
                            {employee.name}
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            {employee.employeeId}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          {employee.designation}
                        </td>

                        <td className="px-5 py-4">
                          {employee.currentWork}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              employee.resourceType === "Billable"
                                ? "bg-green-100 text-green-700"
                                : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {employee.resourceType}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          {employee.skill}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">

                            <div className="h-2 w-20 overflow-hidden rounded-full bg-gray-200">
                              <div
                                className="h-full rounded-full bg-[#70417F]"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, employee.utilization)
                                  )}%`,
                                }}
                              />
                            </div>

                            <span>{employee.utilization}%</span>

                          </div>
                          {employee.totalUtilization !== undefined && (
                            <p
                              className="mt-1 text-xs text-gray-500"
                              title="This employee also works for another Team Leader"
                            >
                              Total {employee.totalUtilization}% (shared)
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `${role === "Manager" ? "/manager" : "/teamleader"}/employee-profile?id=${employee.id}`
                              )
                            }
                            className="font-medium text-[#70417F] hover:underline"
                          >
                            View
                          </button>

                          {role === "Manager" && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError("");
                                setEmployeeToDelete(employee);
                              }}
                              className="font-medium text-red-600 hover:underline"
                            >
                              Delete
                            </button>
                          )}
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredEmployees.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-5 py-10 text-center text-gray-500"
                        >
                          {loading ? "Loading employees..." : "No employees found."}
                        </td>
                      </tr>
                    )}

                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {filteredEmployees.length > 0 && (
                <div className="flex flex-col gap-3 border-t px-5 py-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Showing {pageStart + 1}–
                      {Math.min(pageStart + pageSize, filteredEmployees.length)} of{" "}
                      {filteredEmployees.length}
                    </span>
                    <label className="flex items-center gap-2">
                      Rows
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className="rounded-md border px-2 py-1 text-sm"
                      >
                        {[5, 10, 20, 50].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <nav className="flex items-center gap-1" aria-label="Pagination">
                    <button
                      type="button"
                      onClick={() => setPage(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="rounded-md border px-3 py-1.5 font-medium hover:bg-[#F7F3FA] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      ‹ Prev
                    </button>

                    {pageNumbers.map((number, index) =>
                      number === null ? (
                        <span key={`gap-${index}`} className="px-1.5 text-gray-400">
                          …
                        </span>
                      ) : (
                        <button
                          key={number}
                          type="button"
                          onClick={() => setPage(number)}
                          aria-current={number === currentPage ? "page" : undefined}
                          className={`min-w-8 rounded-md px-2.5 py-1.5 font-medium ${
                            number === currentPage
                              ? "bg-[#70417F] text-white"
                              : "border hover:bg-[#F7F3FA]"
                          }`}
                        >
                          {number}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => setPage(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className="rounded-md border px-3 py-1.5 font-medium hover:bg-[#F7F3FA] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next ›
                    </button>
                  </nav>
                </div>
              )}
            </div>

            {/* Add Employee Modal - Manager only */}
            {role === "Manager" && showModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">

                <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-6 shadow-xl">

                  <div className="mb-5 flex items-center justify-between">
                    <h2 className="text-xl font-bold text-[#38234F]">
                      Add Employee
                    </h2>

                    <button
                      type="button"
                      onClick={closeAddModal}
                      className="text-xl text-gray-500 hover:text-gray-800"
                    >
                      ×
                    </button>
                  </div>

                  <form
                    onSubmit={handleAddEmployee}
                    className="space-y-4"
                  >
                    {(
                      [
                        ["Employee Details", EMPLOYEE_FIELDS],
                        ["Profile Details", PROFILE_FIELDS],
                      ] as const
                    ).map(([title, fields]) => (
                      <fieldset key={title}>
                        <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-[#68438A]">
                          {title}
                        </legend>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {fields.map((field) => (
                            <div
                              key={field.key}
                              className={field.wide ? "sm:col-span-2" : undefined}
                            >
                              <label className="mb-1 block text-sm font-medium">
                                {field.label} <span className="text-red-500">*</span>
                              </label>

                              <input
                                required
                                type={field.type}
                                step={field.type === "number" ? "0.5" : undefined}
                                min={field.type === "number" ? "0" : undefined}
                                max={
                                  field.type === "number"
                                    ? "50"
                                    : field.type === "date"
                                      ? new Date().toISOString().slice(0, 10)
                                      : undefined
                                }
                                value={form[field.key]}
                                list={
                                  field.key === "designation"
                                    ? "directory-designations"
                                    : field.key === "skill"
                                      ? "directory-skills"
                                      : undefined
                                }
                                onChange={(e) =>
                                  setForm((previous) => ({
                                    ...previous,
                                    [field.key]: e.target.value,
                                  }))
                                }
                                placeholder={field.placeholder}
                                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#70417F]"
                              />
                            </div>
                          ))}
                        </div>
                      </fieldset>
                    ))}

                    {/* Suggestions from Settings; any value can still be typed. */}
                    <datalist id="directory-designations">
                      {settings.designations
                        .filter((item) => item.isActive)
                        .map((item) => (
                          <option key={item.id} value={item.name} />
                        ))}
                    </datalist>
                    <datalist id="directory-skills">
                      {settings.skills
                        .filter((item) => item.isActive)
                        .map((item) => (
                          <option key={item.id} value={item.name} />
                        ))}
                    </datalist>

                    {formError && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                        {formError}
                      </p>
                    )}

                    <div className="flex justify-end gap-3 border-t pt-4">

                      <button
                        type="button"
                        onClick={closeAddModal}
                        className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-[#70417F] px-5 py-2 text-sm font-medium text-white hover:bg-[#593366] disabled:opacity-60"
                      >
                        {saving ? "Saving..." : "Save Employee"}
                      </button>

                    </div>
                  </form>

                </div>
              </div>
            )}

            {/* Delete confirmation */}
            {role === "Manager" && employeeToDelete && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
                  <h2 className="text-lg font-bold text-[#38234F]">Delete Employee</h2>

                  <p className="mt-3 text-sm text-gray-600">
                    Are you sure you want to delete{" "}
                    <strong className="text-[#38234F]">{employeeToDelete.name}</strong> (
                    {employeeToDelete.employeeId})?
                  </p>
                  <p className="mt-2 text-sm text-gray-600">
                    This removes the employee, their profile and all their work
                    assignments
                    {employeeToDelete.currentWork &&
                    employeeToDelete.currentWork !== "Not Assigned"
                      ? ` (${employeeToDelete.currentWork})`
                      : ""}
                    . This cannot be undone.
                  </p>

                  {deleteError && (
                    <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                      {deleteError}
                    </p>
                  )}

                  <div className="mt-6 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setEmployeeToDelete(null)}
                      disabled={deleting}
                      className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteEmployee}
                      disabled={deleting}
                      className="rounded-lg bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {deleting ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </section>
      </div>
    </main>
  );
}

// Page buttons with gaps, e.g. 1 … 4 5 6 … 10 (null = gap).
function getPageNumbers(current: number, total: number): (number | null)[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const pages: (number | null)[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push(null);
  for (let number = start; number <= end; number++) pages.push(number);
  if (end < total - 1) pages.push(null);
  pages.push(total);

  return pages;
}
