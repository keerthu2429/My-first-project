
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  PROJECTS_WORK_STORAGE_KEY,
  mergeSavedProjectsWork,
  projectsWorkService,
  resourceDirectoryService,
} from "../../../lib/api/services";
import { benchTime } from "../../../lib/bench";
import { USE_MOCK_DATA } from "../../../lib/api/client";
import type { TeamLeader, WorkType as ApiWorkType } from "../../../lib/api/types";
import { findParentId, getSeniorityRank } from "../../../lib/hierarchy";
import ProjectDetails from "./ProjectDetails";
import { Card, EmptyState, Skeleton } from "../../components/ui/Card";
import {
  AlertIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipboardIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "../../components/ui/Icons";

/** Dot and soft glow colour for each work type on the work item cards. */
const WORK_TYPE_ACCENTS: Record<string, { dot: string; glow: string }> = {
  Project: { dot: "bg-[#68438A]", glow: "bg-[#68438A]/15" },
  Support: { dot: "bg-teal-500", glow: "bg-teal-400/20" },
  POC: { dot: "bg-sky-500", glow: "bg-sky-400/20" },
  "Pre-Sales": { dot: "bg-amber-500", glow: "bg-amber-400/20" },
  "R&D": { dot: "bg-indigo-500", glow: "bg-indigo-400/20" },
  Learning: { dot: "bg-emerald-500", glow: "bg-emerald-400/20" },
  Bench: { dot: "bg-blue-500", glow: "bg-blue-400/20" },
};

const hoursOf = (employee: { dailyHours?: number; allocation: number }) =>
  employee.dailyHours ?? (employee.allocation / 100) * 8;



type BillingCategory = "Billing" | "Non-Billing";
type BillingStatus = "Billable" | "Non-Billable";

type WorkType = ApiWorkType;

type WorkItem = {
  id: number;
  name: string;
  type: string;
  teamLeaderName: string;
  description: string;
  peopleCount: number;
  billingCategory?: BillingCategory;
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

type ProjectData = {
  workTypes: WorkType[];
  teamLeaders: TeamLeader[];
  workItems: WorkItem[];
  employees: Employee[];
};

const STORAGE_KEY = PROJECTS_WORK_STORAGE_KEY;
const emptyData: ProjectData = {
  workTypes: [],
  teamLeaders: [],
  workItems: [],
  employees: [],
};

// Fallbacks used only if the data source returns no work types.
const fallbackBillingTypes = ["Project", "Support", "POC", "Pre-Sales"];
const fallbackNonBillingTypes = ["R&D", "Learning", "Bench", "Support", "POC"];

function typesFor(workTypes: WorkType[], category: BillingCategory) {
  const names = workTypes
    .filter(
      (type) =>
        type.isActive &&
        (type.category === category || type.category === "Both")
    )
    .map((type) => type.name);

  if (names.length > 0) return names;
  return category === "Billing" ? fallbackBillingTypes : fallbackNonBillingTypes;
}

function getDefaultBillingCategory(type: string): BillingCategory {
  return ["R&D", "Learning", "Bench"].includes(type)
    ? "Non-Billing"
    : "Billing";
}

function normalizeWorkItems(items: WorkItem[]): WorkItem[] {
  return items.map((item) => {
    // Convert old saved records to the new work type name.
    // This also fixes records already stored in localStorage as "Client Project".
    const normalizedType =
      item.type === "Client Project" ? "Project" : item.type;

    return {
      ...item,
      type: normalizedType,
      billingCategory:
        item.billingCategory ?? getDefaultBillingCategory(normalizedType),
    };
  });
}

function mergeMockEmployeeFields(
  savedEmployees: Employee[],
  mockEmployees: Employee[]
): Employee[] {
  return savedEmployees.map((savedEmployee) => {
    const mockEmployee = mockEmployees.find(
      (mock) =>
        mock.id === savedEmployee.id &&
        mock.workItemId === savedEmployee.workItemId
    );

    if (!mockEmployee) return savedEmployee;

    return {
      ...savedEmployee,
      designation: mockEmployee.designation ?? savedEmployee.designation,
      reportsToEmployeeId:
        mockEmployee.reportsToEmployeeId !== undefined
          ? mockEmployee.reportsToEmployeeId
          : savedEmployee.reportsToEmployeeId,
    };
  });
}

export default function ProjectsWork() {
  const [data, setData] = useState<ProjectData>(emptyData);
  // Resource Directory: needed to show employees with no work on the Bench.
  const [directory, setDirectory] = useState<
    { id: number; name: string; designation: string }[]
  >([]);

  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  // Bump to re-fetch from the server (e.g. after a failed save).
  const [reloadKey, setReloadKey] = useState(0);
  const [activeCategory, setActiveCategory] =
    useState<BillingCategory>("Billing");
  const [activeFilter, setActiveFilter] = useState("All");
  const [itemSearch, setItemSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<WorkItem | null>(null);

  const [showNewItem, setShowNewItem] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("Project");
  // The form's own category: picking one in the form must not switch the page tab behind it.
  const [newCategory, setNewCategory] = useState<BillingCategory>("Billing");
  const [newTeamLeader, setNewTeamLeader] = useState("");
  const [newDescription, setNewDescription] = useState("");
  // Field errors show after the first Create, or once a field has been left.
  const [newSubmitted, setNewSubmitted] = useState(false);
  const [newTouched, setNewTouched] = useState({ name: false, description: false });

  // Load from the data service (mock JSON or API), then apply local edits
  // saved in this browser on top of it.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      let source = emptyData;

      try {
        source = await projectsWorkService.getAll();
        if (!cancelled) setLoadError("");
      } catch (error) {
        console.error("Unable to load project data:", error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Unable to load project data."
          );
        }
      }

      let next: ProjectData = {
        ...source,
        workItems: normalizeWorkItems(source.workItems),
      };

      // Browser-saved edits are only used in mock mode; the API is the source of truth otherwise.
      try {
        const savedData = USE_MOCK_DATA ? localStorage.getItem(STORAGE_KEY) : null;

        if (savedData) {
          const parsedData = JSON.parse(savedData) as Partial<ProjectData>;

          const merged = mergeSavedProjectsWork(source, parsedData);

          next = {
            ...merged,
            workItems: normalizeWorkItems(merged.workItems),
            employees: mergeMockEmployeeFields(
              merged.employees,
              source.employees
            ),
          };
        }
      } catch (error) {
        console.error("Unable to read saved project data:", error);
      }

      if (!cancelled) {
        setData(next);
        setHasLoaded(true);
      }

      try {
        const people = await resourceDirectoryService.getEmployees();
        if (!cancelled) setDirectory(people);
      } catch (error) {
        console.error("Unable to load employees for the bench:", error);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Save data only after the initial load is complete.
  useEffect(() => {
    if (!hasLoaded || !USE_MOCK_DATA) return;

    // Write only real changes, so two open tabs do not keep reloading each other.
    const next = JSON.stringify(data);
    if (localStorage.getItem(STORAGE_KEY) !== next) localStorage.setItem(STORAGE_KEY, next);
  }, [data, hasLoaded]);

  // Another tab (or a Team Leader saving My Team Update) changed the saved
  // data: reload, so this screen never writes an older copy over it.
  useEffect(() => {
    if (!USE_MOCK_DATA) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEY || event.key === "allocationsRemoved_v1") {
        setReloadKey((key) => key + 1);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // A save failed on the server: tell the user and reload the real data.
  function handleSaveError(action: string, error: unknown) {
    console.error(`Unable to ${action}:`, error);
    alert(
      `Unable to ${action}. ${
        error instanceof Error ? error.message : ""
      } The latest data has been reloaded.`.trim()
    );
    setReloadKey((key) => key + 1);
  }

  const availableTypes = typesFor(data.workTypes, activeCategory);

  // Free hours and unassigned employees count as bench time.
  const bench = benchTime(data.employees, data.workItems, directory);
  const extraBenchCount = bench.partly.length + bench.notAssigned.length;

  const categoryItems = data.workItems.filter(
    (item) => item.billingCategory === activeCategory
  );

  const searchText = itemSearch.trim().toLowerCase();
  const filteredItems = categoryItems.filter(
    (item) =>
      (activeFilter === "All" || item.type === activeFilter) &&
      (!searchText ||
        item.name.toLowerCase().includes(searchText) ||
        item.teamLeaderName.toLowerCase().includes(searchText))
  );

  /** People (distinct) with hours on a category's work items. */
  const peopleIn = (category: BillingCategory) => {
    const ids = new Set(
      data.workItems.filter((item) => item.billingCategory === category).map((item) => item.id)
    );
    return new Set(
      data.employees
        .filter((employee) => ids.has(employee.workItemId) && hoursOf(employee) > 0)
        .map((employee) => employee.id)
    ).size;
  };

  const billingCount = data.workItems.filter(
    (item) => item.billingCategory === "Billing"
  ).length;

  const nonBillingCount = data.workItems.filter(
    (item) => item.billingCategory === "Non-Billing"
  ).length;

  function handleCategoryChange(category: BillingCategory) {
    setActiveCategory(category);
    setActiveFilter("All");
    setItemSearch("");
    setSelectedItem(null);
    setNewType(typesFor(data.workTypes, category)[0]);
  }

  function openNewItem() {
    setNewCategory(activeCategory);
    setNewType(typesFor(data.workTypes, activeCategory)[0]);
    setShowNewItem(true);
  }

  function handleNewCategoryChange(category: BillingCategory) {
    setNewCategory(category);
    setNewType(typesFor(data.workTypes, category)[0]);
  }

  function handleBackToAll() {
    setSelectedItem(null);
    setActiveFilter("All");
  }

  // Problems with the New Work Item form, one per field ("" = fine).
  const newItemProblems = {
    name: !newName.trim()
      ? "Enter the work item name."
      : data.workItems.some(
            (item) => item.name.trim().toLowerCase() === newName.trim().toLowerCase()
          )
        ? "A work item with this name already exists."
        : "",
    description: !newDescription.trim() ? "Enter a short description." : "",
  };
  const newItemError = (field: "name" | "description") =>
    newSubmitted || newTouched[field] ? newItemProblems[field] : "";

  function closeNewItem() {
    setShowNewItem(false);
    setNewName("");
    setNewDescription("");
    setNewTeamLeader("");
    setNewSubmitted(false);
    setNewTouched({ name: false, description: false });
  }

  // While the New Work Item form is open: Esc closes it and the page behind does not scroll.
  useEffect(() => {
    if (!showNewItem) return;
    const html = document.documentElement;
    const previous = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowNewItem(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = previous.html;
      document.body.style.overflow = previous.body;
      window.removeEventListener("keydown", onKey);
      // Closed: start with a clean form (no red messages) next time.
      setNewSubmitted(false);
      setNewTouched({ name: false, description: false });
    };
  }, [showNewItem]);

  function handleCreateWorkItem() {
    setNewSubmitted(true);
    if (newItemProblems.name || newItemProblems.description) {
      document.getElementById(newItemProblems.name ? "new-item-name" : "new-item-description")?.focus();
      return;
    }

    const newItem: WorkItem = {
      id:
        data.workItems.length > 0
          ? Math.max(...data.workItems.map((item) => item.id)) + 1
          : 1,
      name: newName.trim(),
      type: newType,
      teamLeaderName: newTeamLeader.trim() || "Manager",
      description: newDescription.trim(),
      peopleCount: 0,
      billingCategory: newCategory,
    };

    setData((previous) => ({
      ...previous,
      workItems: [...previous.workItems, newItem],
    }));

    projectsWorkService
      .createWorkItem(newItem)
      .then((saved) => {
        // The server assigns the real id: swap the temporary item for it.
        if (saved && typeof saved === "object" && "id" in saved && saved.id !== newItem.id) {
          setData((previous) => ({
            ...previous,
            workItems: previous.workItems.map((item) =>
              item.id === newItem.id ? { ...newItem, ...saved } : item
            ),
          }));
        }
      })
      .catch((error) => handleSaveError("save the work item", error));

    closeNewItem();
    // Show the tab the new item was added to, so it is visible.
    if (newCategory !== activeCategory) handleCategoryChange(newCategory);
    setActiveFilter("All");
  }

  function handleUpdateEmployee(
    employeeId: number,
    dailyHours: number,
    allocation: number
  ) {
    if (!selectedItem) return;

    setData((previous) => ({
      ...previous,
      employees: previous.employees.map((employee) =>
        employee.id === employeeId &&
        employee.workItemId === selectedItem.id
          ? {
              ...employee,
              dailyHours,
              allocation: Number(allocation.toFixed(1)),
            }
          : employee
      ),
    }));

    projectsWorkService
      .updateAllocation(employeeId, selectedItem.id, {
        dailyHours,
        allocation: Number(allocation.toFixed(1)),
      })
      .catch((error) => handleSaveError("save the daily hours", error));
  }

  function handleUpdateBillingStatus(
    employeeId: number,
    billingStatus: BillingStatus
  ) {
    if (!selectedItem) return;

    setData((previous) => ({
      ...previous,
      employees: previous.employees.map((employee) =>
        employee.id === employeeId &&
        employee.workItemId === selectedItem.id
          ? { ...employee, billingStatus }
          : employee
      ),
    }));

    projectsWorkService
      .updateAllocation(employeeId, selectedItem.id, { billingStatus })
      .catch((error) => handleSaveError("save the billing status", error));
  }

  // Returns true only when the allocation was successfully added.
  function handleAddExisting(
    employeeId: number,
    dailyHours: number,
    designation: string,
    reportsToEmployeeId: number | null,
    billingStatus: BillingStatus,
    employeeName: string
  ): boolean {
    if (!selectedItem) return false;

    const employeeRecords = data.employees.filter(
      (employee) => employee.id === employeeId
    );

    // Employees not yet on any work item (e.g. newly added in Resource Directory)
    // have no allocation records, so fall back to the details passed in.
    const existingEmployee = employeeRecords[0] ?? {
      id: employeeId,
      name: employeeName.trim(),
    };

    if (!existingEmployee.name) {
      alert("Employee not found.");
      return false;
    }

    const alreadyAssigned = employeeRecords.some(
      (employee) => employee.workItemId === selectedItem.id
    );

    if (alreadyAssigned) {
      alert("This employee is already assigned to this work item.");
      return false;
    }

    // Bench time counts as free: adding real work moves hours off the Bench
    // (same rule as Utilization Gaps). Adding to a Bench item counts everything.
    const benchItemIds = new Set(
      data.workItems.filter((item) => item.type === "Bench").map((item) => item.id)
    );
    const addingToBench = benchItemIds.has(selectedItem.id);
    const hoursOfRecord = (employee: Employee) =>
      employee.dailyHours ?? (employee.allocation / 100) * 8;

    const totalAllocatedHours = employeeRecords
      .filter((employee) => addingToBench || !benchItemIds.has(employee.workItemId))
      .reduce((total, employee) => total + hoursOfRecord(employee), 0);

    const availableHours = Math.max(0, 8 - totalAllocatedHours);

    if (
      !Number.isFinite(dailyHours) ||
      dailyHours <= 0 ||
      dailyHours > availableHours
    ) {
      alert(
        `Only ${availableHours.toFixed(1)} hours are available for this employee.`
      );
      return false;
    }

    if (
      reportsToEmployeeId !== null &&
      !data.employees.some(
        (employee) =>
          employee.id === reportsToEmployeeId &&
          employee.workItemId === selectedItem.id &&
          getSeniorityRank(employee.designation) > getSeniorityRank(designation)
      )
    ) {
      alert("The reporting manager must be assigned to this work item and be more senior.");
      return false;
    }

    const newAllocation: Employee = {
      id: existingEmployee.id,
      name: existingEmployee.name,
      teamLeader: selectedItem.teamLeaderName || "Manager",
      workItemId: selectedItem.id,
      designation: designation.trim(),
      reportsToEmployeeId,
      dailyHours,
      allocation: Number(((dailyHours / 8) * 100).toFixed(1)),
      billingStatus,
    };

    // Auto placement: lock in the seniority-based manager at the time of adding,
    // so later additions don't reshuffle this employee.
    if (reportsToEmployeeId === null) {
      newAllocation.reportsToEmployeeId = findParentId(
        [
          ...data.employees.filter(
            (employee) => employee.workItemId === selectedItem.id
          ),
          newAllocation,
        ],
        newAllocation.id
      );
    }

    // Move time off the Bench if the day would go over 8 hours.
    let overflow =
      employeeRecords.reduce((total, employee) => total + hoursOfRecord(employee), 0) +
      dailyHours -
      8;
    const benchChanges = new Map<number, number>();
    if (!addingToBench) {
      employeeRecords
        .filter((employee) => benchItemIds.has(employee.workItemId))
        .forEach((employee) => {
          if (overflow <= 0.001) return;
          const current = hoursOfRecord(employee);
          const take = Math.min(current, overflow);
          overflow -= take;
          benchChanges.set(employee.workItemId, Math.round((current - take) * 100) / 100);
        });
    }

    // A Bench entry left with 0 hours is removed: the employee is off the Bench.
    const leavesBench = (employee: Employee) =>
      employee.id === employeeId && (benchChanges.get(employee.workItemId) ?? 1) <= 0;
    setData((previous) => ({
      ...previous,
      employees: [
        ...previous.employees
          .filter((employee) => !leavesBench(employee))
          .map((employee) =>
            employee.id === employeeId && benchChanges.has(employee.workItemId)
              ? {
                  ...employee,
                  dailyHours: benchChanges.get(employee.workItemId)!,
                  allocation: Number(((benchChanges.get(employee.workItemId)! / 8) * 100).toFixed(1)),
                }
              : employee
          ),
        newAllocation,
      ],
    }));

    projectsWorkService
      .addAllocation(newAllocation)
      .catch((error) => handleSaveError("add the employee", error));
    benchChanges.forEach((hours, benchItemId) =>
      (hours <= 0
        ? projectsWorkService.removeAllocation(employeeId, benchItemId)
        : projectsWorkService.updateAllocation(employeeId, benchItemId, {
            dailyHours: hours,
            allocation: Number(((hours / 8) * 100).toFixed(1)),
          })
      ).catch((error) => handleSaveError("update the Bench hours", error))
    );

    return true;
  }

  // Takes the employee off the selected work item. Anyone who reported to them
  // on this item moves up to the next senior person (automatic placement).
  function handleRemoveEmployee(employeeId: number) {
    if (!selectedItem) return;
    const workItemId = selectedItem.id;

    setData((previous) => ({
      ...previous,
      employees: previous.employees
        .filter(
          (employee) => !(employee.id === employeeId && employee.workItemId === workItemId)
        )
        .map((employee) =>
          employee.workItemId === workItemId && employee.reportsToEmployeeId === employeeId
            ? { ...employee, reportsToEmployeeId: null }
            : employee
        ),
    }));

    projectsWorkService
      .removeAllocation(employeeId, workItemId)
      .catch((error) => handleSaveError("remove the employee", error));
  }

  if (selectedItem) {
    const currentItem =
      data.workItems.find((item) => item.id === selectedItem.id) ??
      selectedItem;

    return (
      <ProjectDetails
        selectedItem={currentItem}
        employees={data.employees}
        workItems={data.workItems}
        bench={currentItem.type === "Bench" ? bench : undefined}
        onBack={handleBackToAll}
        onUpdateEmployee={handleUpdateEmployee}
        onUpdateBillingStatus={handleUpdateBillingStatus}
        onAddExisting={handleAddExisting}
        onRemoveEmployee={handleRemoveEmployee}
      />
    );
  }

  const categories: {
    key: BillingCategory;
    title: string;
    hint: string;
    count: number;
    icon: typeof BriefcaseIcon;
  }[] = [
    {
      key: "Billing",
      title: "Billing Projects",
      hint: "Projects, billing POC, support and pre-sales",
      count: billingCount,
      icon: BriefcaseIcon,
    },
    {
      key: "Non-Billing",
      title: "Non-Billing Projects",
      hint: "R&D, learning, bench and internal activities",
      count: nonBillingCount,
      icon: ClipboardIcon,
    },
  ];

  const tabClass = (active: boolean) =>
    `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
      active
        ? "bg-[#68438A] text-white shadow-sm"
        : "bg-white text-gray-600 ring-1 ring-inset ring-gray-200 hover:bg-[#F7F3FA] hover:text-[#68438A]"
    }`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#38234F]">
            Projects & Work
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage billing and non-billing work items and the people on them.
          </p>
        </div>

        <button
          onClick={openNewItem}
          className="inline-flex items-center gap-2 bg-[#68438A] hover:bg-[#55346F] text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm"
        >
          <PlusIcon className="h-4 w-4" />
          New Work Item
        </button>
      </div>

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <span>Unable to load work items: {loadError}</span>
          <button
            onClick={() => setReloadKey((key) => key + 1)}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Billing / Non-Billing switch */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" role="group" aria-label="Billing category">
        {categories.map((category) => {
          const active = activeCategory === category.key;
          const Icon = category.icon;
          const people = peopleIn(category.key);
          return (
            <button
              key={category.key}
              onClick={() => handleCategoryChange(category.key)}
              aria-pressed={active}
              className={`flex items-start gap-4 text-left rounded-xl border p-5 transition ${
                active
                  ? "border-[#68438A] bg-[#F5F0F9] shadow-sm ring-1 ring-[#68438A]"
                  : "border-[#E8E1ED] bg-white hover:border-[#BDA8D0] hover:shadow-sm"
              }`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
                  active ? "bg-[#68438A] text-white" : "bg-[#F1EAF7] text-[#68438A]"
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-600">{category.title}</span>
                <span className="mt-1 flex items-baseline gap-3">
                  <span className="text-2xl font-bold text-[#38234F]">{category.count}</span>
                  <span className="text-sm text-gray-500">
                    work items · {people} {people === 1 ? "person" : "people"}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-gray-500">{category.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Toolbar: work type tabs + search */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Work type">
            <button
              role="tab"
              aria-selected={activeFilter === "All"}
              onClick={() => setActiveFilter("All")}
              className={tabClass(activeFilter === "All")}
            >
              All ({categoryItems.length})
            </button>

            {availableTypes.map((type) => {
              const count = categoryItems.filter((item) => item.type === type).length;
              return (
                <button
                  key={type}
                  role="tab"
                  aria-selected={activeFilter === type}
                  onClick={() => setActiveFilter(type)}
                  className={tabClass(activeFilter === type)}
                >
                  {type} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-80">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={itemSearch}
              onChange={(event) => setItemSearch(event.target.value)}
              placeholder="Search work items or Team Leader"
              aria-label="Search work items or Team Leader"
              className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-[#68438A] focus:ring-2 focus:ring-[#68438A]/15"
            />
            {itemSearch && (
              <button
                type="button"
                onClick={() => setItemSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-700"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </Card>

      <div>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-[#38234F]">
            {activeFilter === "All" ? `${activeCategory} Work Items` : activeFilter}
          </h2>
          <span className="text-sm text-gray-500">
            {filteredItems.length} {filteredItems.length === 1 ? "item" : "items"}
          </span>
        </div>

        {!hasLoaded && !loadError ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-36 rounded-xl" />
            ))}
          </div>
        ) : filteredItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredItems.map((item) => {
              const people = data.employees.filter(
                (employee) => employee.workItemId === item.id
              );
              const employeeCount = people.length;

              const accent = WORK_TYPE_ACCENTS[item.type] ?? WORK_TYPE_ACCENTS.Project;

              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="group relative flex flex-col overflow-hidden rounded-xl border border-[#ECE6F1] bg-white px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(56,35,79,0.04)] transition duration-300 hover:-translate-y-0.5 hover:border-[#D9CBE5] hover:shadow-[0_12px_28px_-12px_rgba(56,35,79,0.25)] focus-visible:outline-2 focus-visible:outline-[#68438A]"
                >
                  {/* soft corner glow in the work type's colour */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full opacity-60 blur-2xl transition duration-500 group-hover:scale-125 group-hover:opacity-100 ${accent.glow}`}
                  />

                  <span className="relative flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
                    <span className={`h-2 w-2 rounded-full ${accent.dot}`} aria-hidden="true" />
                    {item.type}
                  </span>

                  <h3 className="relative mt-2 text-base font-semibold leading-snug tracking-tight text-[#2A1A3B] line-clamp-2">
                    {item.name}
                  </h3>

                  <div className="relative mt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-400">
                      Team Leader
                    </p>
                    <p className="mt-0.5 truncate text-sm font-medium text-gray-700">
                      {item.teamLeaderName}
                    </p>
                  </div>

                  <div className="relative mt-auto pt-3">
                    <div className="flex items-end justify-between gap-3 border-t border-[#F1ECF5] pt-3">
                      <div>
                        <p className="flex items-baseline gap-1.5">
                          <span
                            className={`text-2xl font-bold leading-none tabular-nums ${
                              employeeCount > 0 ? "text-[#38234F]" : "text-gray-300"
                            }`}
                          >
                            {employeeCount}
                          </span>{" "}
                          <span className="text-sm font-medium text-gray-500">Employees</span>
                        </p>
                        {employeeCount === 0 && item.type !== "Bench" && (
                          <p className="mt-1 text-xs font-medium text-amber-700">No one assigned yet</p>
                        )}
                        {item.type === "Bench" && extraBenchCount > 0 && (
                          <p className="mt-1.5 text-xs font-medium text-blue-700">
                            + {extraBenchCount} with free hours
                          </p>
                        )}
                      </div>

                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E8E1ED] text-gray-400 transition duration-300 group-hover:border-[#68438A] group-hover:bg-[#68438A] group-hover:text-white">
                        <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <Card>
            {searchText ? (
              <EmptyState
                icon={SearchIcon}
                tone="slate"
                title={`No work items match "${itemSearch.trim()}".`}
                description="Try another name or Team Leader."
                action={{ label: "Clear search", onClick: () => setItemSearch("") }}
              />
            ) : (
              <EmptyState
                icon={BriefcaseIcon}
                tone="purple"
                title="No work items found in this category."
                description="Create one to start assigning people."
                action={{ label: "Create New Work Item", onClick: openNewItem }}
              />
            )}
          </Card>
        )}
      </div>

      {showNewItem &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#1E1029]/50 p-3 backdrop-blur-[2px] sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setShowNewItem(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="new-item-title"
              className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-[#F1ECF5] px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF7] text-[#68438A]">
                    <PlusIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 id="new-item-title" className="text-lg font-bold text-[#38234F]">
                      New Work Item
                    </h2>
                    <p className="text-sm text-gray-500">
                      Create a new {newCategory.toLowerCase()} item and assign people later.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewItem(false)}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
                  <XIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Body */}
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
                {/* Billing category */}
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold text-[#3F4759]">Billing Category</legend>
                  <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Billing Category">
                    {(
                      [
                        { key: "Billing", icon: BriefcaseIcon, note: "Client work that is billed" },
                        { key: "Non-Billing", icon: ClipboardIcon, note: "R&D, learning and internal" },
                      ] as const
                    ).map(({ key, icon: CategoryIcon, note }) => {
                      const selected = newCategory === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => handleNewCategoryChange(key)}
                          className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition ${
                            selected
                              ? "border-[#68438A] bg-[#F7F2FB]"
                              : "border-[#ECE6F1] hover:border-[#C9B5DA] hover:bg-[#FBF9FC]"
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                              selected ? "bg-[#68438A] text-white" : "bg-[#F1EAF7] text-[#68438A]"
                            }`}
                          >
                            <CategoryIcon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-[#38234F]">{key}</span>
                            <span className="block text-xs text-gray-500">{note}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Name */}
                <div>
                  <label htmlFor="new-item-name" className="mb-1.5 block text-sm font-semibold text-[#3F4759]">
                    Work Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="new-item-name"
                    type="text"
                    autoFocus
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    onBlur={() => setNewTouched((t) => ({ ...t, name: true }))}
                    placeholder="Enter work item name"
                    aria-invalid={Boolean(newItemError("name"))}
                    aria-describedby={newItemError("name") ? "new-item-name-error" : undefined}
                    className={`w-full rounded-lg border px-3 py-2.5 text-sm text-[#1B2433] outline-none transition placeholder:text-gray-400 focus:ring-4 ${
                      newItemError("name")
                        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                        : "border-[#DDD3E6] focus:border-[#68438A] focus:ring-[#68438A]/10"
                    }`}
                  />
                  {newItemError("name") && (
                    <p id="new-item-name-error" className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600">
                      <AlertIcon className="h-3.5 w-3.5 shrink-0" />
                      {newItemError("name")}
                    </p>
                  )}
                </div>

                {/* Work type chips */}
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold text-[#3F4759]">Work Type</legend>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Work Type">
                    {typesFor(data.workTypes, newCategory).map((type) => {
                      const selected = newType === type;
                      const accent = WORK_TYPE_ACCENTS[type] ?? WORK_TYPE_ACCENTS.Project;
                      return (
                        <button
                          key={type}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setNewType(type)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                            selected
                              ? "border-[#68438A] bg-[#68438A] text-white shadow-sm"
                              : "border-[#E2D6EC] bg-white text-gray-700 hover:border-[#C9B5DA] hover:bg-[#FBF9FC]"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${selected ? "bg-white" : accent.dot}`}
                            aria-hidden="true"
                          />
                          {type}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Team leader */}
                <div>
                  <label htmlFor="new-item-leader" className="mb-1.5 block text-sm font-semibold text-[#3F4759]">
                    Team Leader
                  </label>
                  <div className="relative">
                    <select
                      id="new-item-leader"
                      value={newTeamLeader}
                      onChange={(event) => setNewTeamLeader(event.target.value)}
                      className="w-full appearance-none rounded-lg border border-[#DDD3E6] bg-white py-2.5 pl-3 pr-10 text-sm text-[#1B2433] outline-none transition focus:border-[#68438A] focus:ring-4 focus:ring-[#68438A]/10"
                    >
                      <option value="">Keep with Manager</option>
                      {data.teamLeaders.map((leader) => (
                        <option key={leader.id} value={leader.name}>
                          {leader.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">You can change this later from the work item page.</p>
                </div>

                {/* Description */}
                <div>
                  <label htmlFor="new-item-description" className="mb-1.5 block text-sm font-semibold text-[#3F4759]">
                    Description <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="new-item-description"
                    value={newDescription}
                    onChange={(event) => setNewDescription(event.target.value)}
                    onBlur={() => setNewTouched((t) => ({ ...t, description: true }))}
                    placeholder="Enter description"
                    rows={3}
                    aria-invalid={Boolean(newItemError("description"))}
                    aria-describedby={newItemError("description") ? "new-item-description-error" : undefined}
                    className={`w-full resize-none rounded-lg border px-3 py-2.5 text-sm text-[#1B2433] outline-none transition placeholder:text-gray-400 focus:ring-4 ${
                      newItemError("description")
                        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                        : "border-[#DDD3E6] focus:border-[#68438A] focus:ring-[#68438A]/10"
                    }`}
                  />
                  {newItemError("description") && (
                    <p
                      id="new-item-description-error"
                      className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600"
                    >
                      <AlertIcon className="h-3.5 w-3.5 shrink-0" />
                      {newItemError("description")}
                    </p>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex gap-3 border-t border-[#F1ECF5] bg-white px-5 py-4 sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={() => setShowNewItem(false)}
                  className="group flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#E2D6EC] bg-[#F7F2FB] px-5 py-2.5 text-sm font-semibold text-[#5A3878] transition hover:-translate-y-px hover:border-[#C9B5DA] hover:bg-[#EFE6F6] hover:shadow-sm active:translate-y-0 sm:flex-none"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#68438A]/10 transition group-hover:bg-[#68438A]/15">
                    <XIcon className="h-3.5 w-3.5" />
                  </span>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateWorkItem}
                  className="group flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#5A3878] to-[#7B4A9A] px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#68438A]/25 transition hover:-translate-y-px hover:from-[#4E2F6A] hover:to-[#6E3F8C] hover:shadow-lg hover:shadow-[#68438A]/30 active:translate-y-0 active:shadow-sm sm:flex-none"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20 transition group-hover:bg-white/30">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  Create Work Item
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
