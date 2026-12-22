
"use client";

import { useSettings } from "../../../lib/useSettings";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { resourceDirectoryService } from "../../../lib/api/services";
import { getSessionUser } from "../../../lib/auth";

import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import TeamLeaderHeader from "../../teamleader/components/TeamLeaderHeader";
import TeamLeaderSidebar from "../../teamleader/components/TeamLeaderSidebar";
import { Card, EmptyState, Skeleton } from "../../components/ui/Card";
import Combobox from "../../components/ui/Combobox";
import {
  AlertIcon,
  BriefcaseIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpDownIcon,
  ChevronUpIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "../../components/ui/Icons";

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
  hint?: string;
};

const EMPLOYEE_FIELDS: FormField[] = [
  { key: "employeeId", label: "Employee ID", type: "text", placeholder: "EMP021", hint: "Must be unique" },
  { key: "name", label: "Full Name", type: "text", placeholder: "Enter full name" },
  { key: "email", label: "Official Email", type: "email", placeholder: "name@changepond.com" },
  { key: "designation", label: "Designation", type: "text", placeholder: "Software Developer" },
  { key: "department", label: "Department", type: "text", placeholder: "Development" },
  { key: "skill", label: "Primary Skill", type: "text", placeholder: "React, Node.js" },
];

const PROFILE_FIELDS: FormField[] = [
  { key: "dateOfBirth", label: "Date of Birth", type: "date", placeholder: "" },
  { key: "personalEmail", label: "Personal Email", type: "email", placeholder: "name@gmail.com" },
  { key: "phone", label: "Phone Number", type: "tel", placeholder: "+91 98400 12345", hint: "At least 10 digits" },
  { key: "emergencyPhone", label: "Emergency Number", type: "tel", placeholder: "+91 98400 54321" },
  { key: "dateOfJoining", label: "Date of Joining", type: "date", placeholder: "" },
  { key: "totalExperienceYears", label: "Total Experience (years)", type: "number", placeholder: "3.5" },
  { key: "address", label: "Address", type: "text", placeholder: "Door no, street, area, city, PIN", wide: true },
  { key: "skills", label: "Skills", type: "text", placeholder: "React, TypeScript, Git", wide: true, hint: "Separate skills with commas" },
];

type SortKey = "name" | "designation" | "currentWork" | "resourceType" | "skill" | "utilization";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Employee" },
  { key: "designation", label: "Designation" },
  { key: "currentWork", label: "Current Work" },
  { key: "resourceType", label: "Resource Type" },
  { key: "skill", label: "Skill" },
  { key: "utilization", label: "Utilization" },
];

/** Badge colours for resource types; unknown types fall back to purple. */
const RESOURCE_TONES: Record<string, string> = {
  Billable: "bg-green-50 text-green-700 ring-green-600/20",
  "Non-Billable": "bg-slate-100 text-slate-700 ring-slate-500/20",
  Shadow: "bg-amber-50 text-amber-700 ring-amber-600/20",
  Bench: "bg-blue-50 text-blue-700 ring-blue-600/20",
};

/** Utilization colour: none = slate, under = amber, full = green, over = red. */
function utilizationTone(value: number) {
  if (value <= 0) return { bar: "bg-slate-300", text: "text-slate-500" };
  if (value < 100) return { bar: "bg-amber-500", text: "text-amber-700" };
  if (value === 100) return { bar: "bg-green-500", text: "text-green-700" };
  return { bar: "bg-red-500", text: "text-red-700" };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const PHONE_PATTERN = /^\+?[0-9 ()-]{10,20}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALL_FIELDS = [...EMPLOYEE_FIELDS, ...PROFILE_FIELDS];
type FieldErrors = Partial<Record<keyof EmployeeForm, string>>;

const FORM_SECTIONS = [
  {
    title: "Employee Details",
    description: "Work identity and role",
    icon: BriefcaseIcon,
    fields: EMPLOYEE_FIELDS,
  },
  {
    title: "Profile Details",
    description: "Personal contact and employment information",
    icon: UserIcon,
    fields: PROFILE_FIELDS,
  },
] as const;

const splitSkills = (value: string) =>
  value
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);

/** One message per field that needs fixing (same rules as before, shown next to each field). */
function validateEmployeeForm(
  form: EmployeeForm,
  existing: { employeeId: string; email: string }[]
): FieldErrors {
  const text = Object.fromEntries(
    Object.entries(form).map(([key, value]) => [key, value.trim()])
  ) as EmployeeForm;
  const errors: FieldErrors = {};
  const today = new Date().toISOString().slice(0, 10);
  const digits = (value: string) => value.replace(/\D/g, "").length;

  for (const field of ALL_FIELDS) {
    if (!text[field.key]) errors[field.key] = `${field.label} is required.`;
  }

  if (text.employeeId && existing.some((e) => e.employeeId.toLowerCase() === text.employeeId.toLowerCase())) {
    errors.employeeId = "Employee ID already exists.";
  }
  if (text.email) {
    if (!EMAIL_PATTERN.test(text.email)) errors.email = "Enter a valid official email address.";
    else if (existing.some((e) => e.email.trim().toLowerCase() === text.email.toLowerCase())) {
      errors.email = "Email already exists.";
    }
  }
  if (text.personalEmail && !EMAIL_PATTERN.test(text.personalEmail)) {
    errors.personalEmail = "Enter a valid personal email address.";
  }
  if (text.phone && (!PHONE_PATTERN.test(text.phone) || digits(text.phone) < 10)) {
    errors.phone = "Enter a valid phone number (at least 10 digits).";
  }
  if (text.emergencyPhone) {
    if (!PHONE_PATTERN.test(text.emergencyPhone) || digits(text.emergencyPhone) < 10) {
      errors.emergencyPhone = "Enter a valid emergency number (at least 10 digits).";
    } else if (text.emergencyPhone === text.phone) {
      errors.emergencyPhone = "Must be different from the phone number.";
    }
  }
  if (text.dateOfBirth && text.dateOfBirth >= today) {
    errors.dateOfBirth = "Date of birth must be in the past.";
  }
  if (text.dateOfJoining) {
    if (text.dateOfJoining > today) errors.dateOfJoining = "Date of joining cannot be in the future.";
    else if (text.dateOfBirth && text.dateOfJoining <= text.dateOfBirth) {
      errors.dateOfJoining = "Must be after the date of birth.";
    }
  }
  if (text.totalExperienceYears) {
    const years = Number(text.totalExperienceYears);
    if (!Number.isFinite(years) || years < 0 || years > 50) {
      errors.totalExperienceYears = "Enter a number between 0 and 50.";
    }
  }
  if (text.skills && splitSkills(text.skills).length === 0) {
    errors.skills = "Add at least one skill.";
  }
  return errors;
}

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

  // Sorting (null = original order)
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);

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

  const sortedEmployees = useMemo(() => {
    if (!sort) return filteredEmployees;
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...filteredEmployees].sort((a, b) => {
      const result =
        sort.key === "utilization"
          ? a.utilization - b.utilization
          : String(a[sort.key] ?? "").localeCompare(String(b[sort.key] ?? ""), undefined, {
              sensitivity: "base",
            });
      return result * factor;
    });
  }, [filteredEmployees, sort]);

  /** Click a column: ascending → descending → original order. */
  function toggleSort(key: SortKey) {
    setSort((current) =>
      current?.key !== key
        ? { key, dir: "asc" }
        : current.dir === "asc"
          ? { key, dir: "desc" }
          : null
    );
    setPage(1);
  }

  const activeFilters = [
    search.trim() && { label: `Search: "${search.trim()}"`, clear: () => setSearch("") },
    designationFilter !== "All" && { label: designationFilter, clear: () => setDesignationFilter("All") },
    resourceFilter !== "All" && { label: resourceFilter, clear: () => setResourceFilter("All") },
    skillFilter !== "All" && { label: skillFilter, clear: () => setSkillFilter("All") },
  ].filter(Boolean) as { label: string; clear: () => void }[];

  function clearFilters() {
    setSearch("");
    setDesignationFilter("All");
    setResourceFilter("All");
    setSkillFilter("All");
    setPage(1);
  }

  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  // Field errors show after the first Save, or once a field has been left.
  const [submitted, setSubmitted] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Partial<Record<keyof EmployeeForm, boolean>>>({});
  // Suggestions for the Add Employee form, from Settings; any value can still be typed.
  const designationOptions = settings.designations.filter((item) => item.isActive).map((item) => item.name);
  const skillOptions = settings.skills.filter((item) => item.isActive).map((item) => item.name);

  // Only while the form is open (it reads today's date, which must not run during prerender).
  const allFieldErrors: FieldErrors = showModal ? validateEmployeeForm(form, employees) : {};
  const fieldError = (key: keyof EmployeeForm) =>
    submitted || touchedFields[key] ? allFieldErrors[key] : undefined;
  const errorCount = submitted ? Object.keys(allFieldErrors).length : 0;

  // Add employee - Manager only. Saved through the service (POST /employees).
  async function handleAddEmployee(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (role !== "Manager" || saving) {
      return;
    }

    setSubmitted(true);
    const problems = validateEmployeeForm(form, employees);
    const firstBad = ALL_FIELDS.find((field) => problems[field.key]);
    if (firstBad) {
      setFormError("");
      document.getElementById(`add-${firstBad.key}`)?.focus();
      return;
    }

    const text = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, value.trim()])
    ) as EmployeeForm;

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
      skills: splitSkills(text.skills),
    };

    setSaving(true);
    setFormError("");

    try {
      const created = await resourceDirectoryService.createEmployee(input);
      setEmployees((previous) => [...previous, created as Employee]);
      setForm(emptyForm);
      setSubmitted(false);
      setTouchedFields({});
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
    setSubmitted(false);
    setTouchedFields({});
  }

  // Esc closes the Add Employee form.
  useEffect(() => {
    if (!showModal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) closeAddModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // While the form is open, the page behind it must not scroll.
  useEffect(() => {
    if (!showModal) return;
    const html = document.documentElement;
    const previous = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      html.style.overflow = previous.html;
      document.body.style.overflow = previous.body;
    };
  }, [showModal]);

  // Current page of the filtered list (page is clamped if the list shrinks).
  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pagedEmployees = sortedEmployees.slice(pageStart, pageStart + pageSize);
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
                  className="inline-flex items-center gap-2 rounded-lg bg-[#68438A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#54336F]"
                >
                  <PlusIcon className="h-4 w-4" />
                  Add Employee
                </button>
              )}
            </div>

            {/* Search and Filters */}
            <Card className="mb-5 p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name or employee ID..."
                    aria-label="Search name or employee ID"
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15 pl-9"
                  />
                </div>

                <select
                  value={designationFilter}
                  aria-label="Filter by designation"
                  onChange={(e) => {
                    setDesignationFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15"
                >
                  {designations.map((item) => (
                    <option key={item} value={item}>
                      {item === "All" ? "All Designations" : item}
                    </option>
                  ))}
                </select>

                <select
                  value={resourceFilter}
                  aria-label="Filter by resource type"
                  onChange={(e) => {
                    setResourceFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15"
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
                  aria-label="Filter by skill"
                  onChange={(e) => {
                    setSkillFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15"
                >
                  {skills.map((item) => (
                    <option key={item} value={item}>
                      {item === "All" ? "All Skills" : item}
                    </option>
                  ))}
                </select>
              </div>

              {/* Active filter chips */}
              {activeFilters.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                  <span className="text-xs font-medium text-gray-500">Filters:</span>
                  {activeFilters.map((filter) => (
                    <button
                      key={filter.label}
                      type="button"
                      onClick={() => {
                        filter.clear();
                        setPage(1);
                      }}
                      aria-label={`Remove filter ${filter.label}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F1EAF7] px-2.5 py-1 text-xs font-medium text-[#68438A] hover:bg-[#E6DAF0]"
                    >
                      {filter.label}
                      <XIcon className="h-3 w-3" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-semibold text-gray-500 hover:text-[#68438A] hover:underline"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </Card>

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
            {/* No overflow clipping on large screens, so the header can stick to the page. */}
            <Card className="overflow-hidden xl:overflow-visible">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-[#38234F]">Employee List</h2>
                  <p className="mt-1 text-xs text-gray-500">
                    {filteredEmployees.length} of {employees.length} employees match
                  </p>
                </div>
                {sort && (
                  <button
                    type="button"
                    onClick={() => setSort(null)}
                    className="text-xs font-semibold text-gray-500 hover:text-[#68438A] hover:underline"
                  >
                    Reset sorting
                  </button>
                )}
              </div>

              {/* Below 1280px: scroll sideways. From 1280px: table fits, header sticks under the top bar. */}
              <div className="relative overflow-x-auto xl:overflow-visible">
                <table className="w-full min-w-[900px] text-left text-sm xl:min-w-0">
                  <thead className="bg-[#F5F0F9] xl:sticky xl:top-[72px] xl:z-10 text-xs uppercase tracking-wide text-[#5B4670] shadow-[0_1px_0_#E8E1ED]">
                    <tr>
                      {COLUMNS.map((column) => {
                        const active = sort?.key === column.key;
                        const SortIcon = !active
                          ? ChevronUpDownIcon
                          : sort.dir === "asc"
                            ? ChevronUpIcon
                            : ChevronDownIcon;
                        return (
                          <th
                            key={column.key}
                            scope="col"
                            aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                            className="px-4 py-3 font-semibold xl:px-5"
                          >
                            <button
                              type="button"
                              onClick={() => toggleSort(column.key)}
                              className={`inline-flex items-center gap-1 text-left uppercase tracking-wide hover:text-[#38234F] ${active ? "text-[#38234F]" : ""}`}
                            >
                              {column.label}
                              <SortIcon className={`h-3.5 w-3.5 shrink-0 ${active ? "" : "opacity-40"}`} />
                            </button>
                          </th>
                        );
                      })}
                      <th scope="col" className="px-4 py-3 font-semibold xl:px-5">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {loading && employees.length === 0 &&
                      Array.from({ length: 6 }, (_, index) => (
                        <tr key={`skeleton-${index}`} aria-hidden="true">
                          <td className="px-4 py-4 xl:px-5">
                            <div className="flex items-center gap-3">
                              <Skeleton className="h-9 w-9 rounded-full" />
                              <div className="space-y-1.5">
                                <Skeleton className="h-3.5 w-28" />
                                <Skeleton className="h-3 w-16" />
                              </div>
                            </div>
                          </td>
                          {Array.from({ length: 6 }, (_, cell) => (
                            <td key={cell} className="px-4 py-4 xl:px-5">
                              <Skeleton className="h-3.5 w-20" />
                            </td>
                          ))}
                        </tr>
                      ))}

                    {pagedEmployees.map((employee) => {
                      const tone = utilizationTone(employee.utilization);
                      return (
                        <tr key={employee.id} className="hover:bg-[#FBF9FD]">
                          <td className="px-4 py-4 xl:px-5">
                            <div className="flex items-center gap-3">
                              <span
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1EAF7] text-xs font-bold text-[#68438A]"
                                aria-hidden="true"
                              >
                                {initials(employee.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium text-gray-900">{employee.name}</p>
                                <p className="mt-0.5 text-xs text-gray-500">{employee.employeeId}</p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4 xl:px-5 text-gray-700">{employee.designation}</td>

                          <td className="px-4 py-4 xl:px-5 text-gray-700">
                            {employee.currentWork === "Not Assigned" ? (
                              <span className="text-gray-400">Not Assigned</span>
                            ) : (
                              employee.currentWork
                            )}
                          </td>

                          <td className="px-4 py-4 xl:px-5">
                            <span
                              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                                RESOURCE_TONES[employee.resourceType] ?? "bg-[#F1EAF7] text-[#68438A] ring-[#68438A]/20"
                              }`}
                            >
                              {employee.resourceType}
                            </span>
                          </td>

                          <td className="px-4 py-4 xl:px-5 text-gray-700">{employee.skill}</td>

                          <td className="px-4 py-4 xl:px-5">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-14 overflow-hidden rounded-full bg-gray-100 2xl:w-20">
                                <div
                                  className={`h-full rounded-full ${tone.bar}`}
                                  style={{
                                    width: `${Math.min(100, Math.max(0, employee.utilization))}%`,
                                  }}
                                />
                              </div>
                              <span className={`font-semibold tabular-nums ${tone.text}`}>{employee.utilization}%</span>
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

                          <td className="px-4 py-4 xl:px-5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `${role === "Manager" ? "/manager" : "/teamleader"}/employee-profile?id=${employee.id}`
                                  )
                                }
                                className="rounded-md px-2.5 py-1.5 font-semibold text-[#68438A] hover:bg-[#F1EAF7]"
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
                                  aria-label={`Delete ${employee.name}`}
                                  title="Delete"
                                  className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <TrashIcon className="h-4 w-4" />
                                  <span className="sr-only">Delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {!loading && filteredEmployees.length === 0 && (
                      <tr>
                        <td colSpan={7}>
                          {employees.length === 0 ? (
                            <EmptyState
                              icon={UsersIcon}
                              tone="purple"
                              title={role === "Team Leader" ? "No employees in your team yet." : "No employees yet."}
                              description={
                                role === "Manager"
                                  ? "Add your first employee to start allocating work."
                                  : "Employees appear here once they are assigned to your work items."
                              }
                            />
                          ) : (
                            <EmptyState
                              icon={SearchIcon}
                              tone="slate"
                              title="No employees match your filters."
                              description="Try a different name or ID, or remove a filter."
                              action={{ label: "Clear filters", onClick: clearFilters }}
                            />
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {filteredEmployees.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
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
                        className="rounded-md border border-gray-200 px-2 py-1 text-sm"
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
                      className="rounded-md border border-gray-200 px-3 py-1.5 font-medium hover:bg-[#F7F3FA] disabled:cursor-not-allowed disabled:opacity-40"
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
                              ? "bg-[#68438A] text-white"
                              : "border border-gray-200 hover:bg-[#F7F3FA]"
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
                      className="rounded-md border border-gray-200 px-3 py-1.5 font-medium hover:bg-[#F7F3FA] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next ›
                    </button>
                  </nav>
                </div>
              )}
            </Card>

            {/* Add Employee Modal - Manager only. Rendered on <body> so it always
                covers the whole screen, whatever the page layout around it. */}
            {role === "Manager" && showModal && createPortal(
              <div
                className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#1E1029]/50 p-3 backdrop-blur-[2px] sm:p-4"
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget && !saving) closeAddModal();
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="add-employee-title"
                  className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 border-b border-[#F1ECF5] px-5 py-4 sm:px-6">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF7] text-[#68438A]">
                        <PlusIcon className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 id="add-employee-title" className="text-lg font-bold text-[#38234F] sm:text-xl">
                          Add Employee
                        </h2>
                        <p className="text-sm text-gray-500">
                          Add a new team member to the Resource Directory.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeAddModal}
                      aria-label="Close"
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    >
                      <XIcon className="h-5 w-5" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleAddEmployee}
                    noValidate
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    {/* Scrollable body */}
                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-[#FBF9FC] px-5 py-5 sm:px-6">
                      {errorCount > 0 && (
                        <p
                          role="alert"
                          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
                        >
                          <AlertIcon className="h-4 w-4 shrink-0" />
                          Please fix {errorCount === 1 ? "1 field" : `${errorCount} fields`} marked in red.
                        </p>
                      )}

                      {FORM_SECTIONS.map(({ title, description, icon: SectionIcon, fields }) => (
                        <fieldset
                          key={title}
                          className="rounded-xl border border-[#E8E1ED] bg-white p-4 sm:p-5"
                        >
                          <legend className="sr-only">{title}</legend>
                          <div className="mb-4 flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F1EAF7] text-[#68438A]">
                              <SectionIcon className="h-4 w-4" />
                            </span>
                            <div>
                              <h3 className="text-sm font-bold text-[#38234F]">{title}</h3>
                              <p className="text-xs text-gray-500">{description}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
                            {fields.map((field) => {
                              const error = fieldError(field.key);
                              const id = `add-${field.key}`;
                              const inputClass = `w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#1B2433] outline-none transition placeholder:text-gray-400 focus:ring-4 ${
                                error
                                  ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                                  : "border-[#DDD3E6] focus:border-[#68438A] focus:ring-[#68438A]/10"
                              }`;
                              const comboOptions =
                                field.key === "designation"
                                  ? designationOptions
                                  : field.key === "skill"
                                    ? skillOptions
                                    : null;
                              const skillChips =
                                field.key === "skills" ? splitSkills(form.skills) : [];
                              return (
                                <div
                                  key={field.key}
                                  className={field.wide ? "sm:col-span-2" : undefined}
                                >
                                  <label
                                    htmlFor={id}
                                    className="mb-1 block text-sm font-medium text-[#3F4759]"
                                  >
                                    {field.label} <span className="text-red-500" aria-hidden="true">*</span>
                                  </label>

                                  {comboOptions ? (
                                    <Combobox
                                      id={id}
                                      value={form[field.key]}
                                      options={comboOptions}
                                      onChange={(value) =>
                                        setForm((previous) => ({ ...previous, [field.key]: value }))
                                      }
                                      onBlur={() =>
                                        setTouchedFields((previous) => ({ ...previous, [field.key]: true }))
                                      }
                                      placeholder={field.placeholder}
                                      invalid={Boolean(error)}
                                      describedBy={
                                        error ? `${id}-error` : field.hint ? `${id}-hint` : undefined
                                      }
                                      inputClassName={inputClass}
                                    />
                                  ) : (
                                    <input
                                      id={id}
                                      required
                                      autoFocus={field.key === "employeeId"}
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
                                      onChange={(e) =>
                                        setForm((previous) => ({
                                          ...previous,
                                          [field.key]: e.target.value,
                                        }))
                                      }
                                      onBlur={() =>
                                        setTouchedFields((previous) => ({ ...previous, [field.key]: true }))
                                      }
                                      placeholder={field.placeholder}
                                      aria-invalid={Boolean(error)}
                                      aria-describedby={
                                        error ? `${id}-error` : field.hint ? `${id}-hint` : undefined
                                      }
                                      className={inputClass}
                                    />
                                  )}

                                  {error ? (
                                    <p
                                      id={`${id}-error`}
                                      className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600"
                                    >
                                      <AlertIcon className="h-3.5 w-3.5 shrink-0" />
                                      {error}
                                    </p>
                                  ) : (
                                    field.hint && (
                                      <p id={`${id}-hint`} className="mt-1 text-xs text-gray-500">
                                        {field.hint}
                                      </p>
                                    )
                                  )}

                                  {skillChips.length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                      {skillChips.map((skill, index) => (
                                        <span
                                          key={`${skill}-${index}`}
                                          className="rounded-full bg-[#F1EAF7] px-2.5 py-0.5 text-xs font-semibold text-[#68438A]"
                                        >
                                          {skill}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </fieldset>
                      ))}


                      {formError && (
                        <p
                          role="alert"
                          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
                        >
                          <AlertIcon className="h-4 w-4 shrink-0" />
                          {formError}
                        </p>
                      )}
                    </div>

                    {/* Footer stays visible while the body scrolls */}
                    <div className="flex flex-col-reverse gap-3 border-t border-[#F1ECF5] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <p className="text-xs text-gray-500">
                        <span className="text-red-500">*</span> All fields are required
                      </p>

                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={closeAddModal}
                          disabled={saving}
                          className="group flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#E2D6EC] bg-[#F7F2FB] px-5 py-2.5 text-sm font-semibold text-[#5A3878] transition hover:-translate-y-px hover:border-[#C9B5DA] hover:bg-[#EFE6F6] hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#68438A] active:translate-y-0 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#68438A]/10 transition group-hover:bg-[#68438A]/15">
                            <XIcon className="h-3.5 w-3.5" />
                          </span>
                          Cancel
                        </button>

                        <button
                          type="submit"
                          disabled={saving}
                          className="group flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#5A3878] to-[#7B4A9A] px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#68438A]/25 transition hover:-translate-y-px hover:from-[#4E2F6A] hover:to-[#6E3F8C] hover:shadow-lg hover:shadow-[#68438A]/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#68438A] active:translate-y-0 active:shadow-sm disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none sm:flex-none"
                        >
                          {saving ? (
                            <span
                              aria-hidden="true"
                              className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                            />
                          ) : (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 transition group-hover:bg-white/30">
                              <CheckIcon className="h-3.5 w-3.5" />
                            </span>
                          )}
                          {saving ? "Saving..." : "Save Employee"}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </div>,
              document.body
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
