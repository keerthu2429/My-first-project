
"use client";

import { useEffect, useState } from "react";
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
  const [selectedItem, setSelectedItem] = useState<WorkItem | null>(null);

  const [showNewItem, setShowNewItem] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("Project");
  const [newTeamLeader, setNewTeamLeader] = useState("");
  const [newDescription, setNewDescription] = useState("");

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

    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data, hasLoaded]);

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

  const filteredItems =
    activeFilter === "All"
      ? categoryItems
      : categoryItems.filter((item) => item.type === activeFilter);

  const billingCount = data.workItems.filter(
    (item) => item.billingCategory === "Billing"
  ).length;

  const nonBillingCount = data.workItems.filter(
    (item) => item.billingCategory === "Non-Billing"
  ).length;

  function handleCategoryChange(category: BillingCategory) {
    setActiveCategory(category);
    setActiveFilter("All");
    setSelectedItem(null);
    setNewType(typesFor(data.workTypes, category)[0]);
  }

  function handleBackToAll() {
    setSelectedItem(null);
    setActiveFilter("All");
  }

  function handleCreateWorkItem() {
    if (!newName.trim()) {
      alert("Please enter the work item name.");
      return;
    }

    if (!newDescription.trim()) {
      alert("Please enter the description.");
      return;
    }

    if (
      data.workItems.some(
        (item) => item.name.trim().toLowerCase() === newName.trim().toLowerCase()
      )
    ) {
      alert("A work item with this name already exists.");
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
      billingCategory: activeCategory,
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

    setShowNewItem(false);
    setNewName("");
    setNewDescription("");
    setNewTeamLeader("");
    setNewType(typesFor(data.workTypes, activeCategory)[0]);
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

    // A Bench entry left with 0 hours is kept (sample data would bring it back)
    // and is ignored by every screen.
    setData((previous) => ({
      ...previous,
      employees: [
        ...previous.employees.map((employee) =>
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
      projectsWorkService
        .updateAllocation(employeeId, benchItemId, {
          dailyHours: hours,
          allocation: Number(((hours / 8) * 100).toFixed(1)),
        })
        .catch((error) => handleSaveError("update the Bench hours", error))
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#38234F]">
            Projects & Work
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage billing and non-billing work items.
          </p>
        </div>

        <button
          onClick={() => setShowNewItem(true)}
          className="bg-[#68438A] hover:bg-[#55346F] text-white px-4 py-2.5 rounded-lg text-sm font-semibold"
        >
          + New Work Item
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={() => handleCategoryChange("Billing")}
          className={`text-left rounded-xl border p-5 transition ${
            activeCategory === "Billing"
              ? "border-[#68438A] bg-[#F5F0F9] shadow-sm"
              : "border-gray-200 bg-white hover:border-[#BDA8D0]"
          }`}
        >
          <p className="text-sm font-semibold text-gray-500">
            Billing Projects
          </p>
          <p className="text-2xl font-bold text-[#68438A] mt-2">
            {billingCount}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Projects, billing POC, support and pre-sales
          </p>
        </button>

        <button
          onClick={() => handleCategoryChange("Non-Billing")}
          className={`text-left rounded-xl border p-5 transition ${
            activeCategory === "Non-Billing"
              ? "border-[#68438A] bg-[#F5F0F9] shadow-sm"
              : "border-gray-200 bg-white hover:border-[#BDA8D0]"
          }`}
        >
          <p className="text-sm font-semibold text-gray-500">
            Non-Billing Projects
          </p>
          <p className="text-2xl font-bold text-[#68438A] mt-2">
            {nonBillingCount}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            R&D, learning, bench and internal activities
          </p>
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-bold text-[#38234F]">
              {activeCategory} Work Items
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Select a work type to filter the items.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#68438A] bg-[#F1EAF7] px-3 py-1.5 rounded-full">
            {categoryItems.length} Items
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveFilter("All")}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${
              activeFilter === "All"
                ? "bg-[#68438A] text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            All ({categoryItems.length})
          </button>

          {availableTypes.map((type) => {
            const count = categoryItems.filter(
              (item) => item.type === type
            ).length;

            return (
              <button
                key={type}
                onClick={() => setActiveFilter(type)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold ${
                  activeFilter === type
                    ? "bg-[#68438A] text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {type} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-[#38234F] mb-4">
          {activeFilter === "All"
            ? `${activeCategory} Items`
            : activeFilter}
        </h2>

        {filteredItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {filteredItems.map((item) => {
              const employeeCount = data.employees.filter(
                (employee) => employee.workItemId === item.id
              ).length;

              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className="w-full sm:max-w-[240px] min-h-[125px] text-left bg-white border border-gray-200 rounded-xl p-3 shadow-sm hover:border-[#A98BC2] hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-semibold text-[#68438A] bg-[#F1EAF7] px-2 py-1 rounded-full">
                      {item.type}
                    </span>
                    <span className="text-[#68438A] text-sm">→</span>
                  </div>

                  <h3 className="text-sm font-bold text-[#38234F] mt-3 line-clamp-2">
                    {item.name}
                  </h3>

                  <p className="text-xs text-gray-500 mt-2">
                    Team Leader: {item.teamLeaderName}
                  </p>

                  <p className="text-xs text-gray-500 mt-1">
                    {employeeCount} Employees
                  </p>

                  {item.type === "Bench" && extraBenchCount > 0 && (
                    <p className="text-xs text-orange-600 mt-1">
                      + {extraBenchCount} with free hours
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-dashed border-gray-300 rounded-xl p-10 text-center">
            <p className="text-gray-500 text-sm">
              No work items found in this category.
            </p>
            <button
              onClick={() => setShowNewItem(true)}
              className="text-sm font-semibold text-[#68438A] mt-3 hover:underline"
            >
              + Create New Work Item
            </button>
          </div>
        )}
      </div>

      {showNewItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-xl shadow-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#38234F]">
                  New Work Item
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Create a new {activeCategory.toLowerCase()} item.
                </p>
              </div>
              <button
                onClick={() => setShowNewItem(false)}
                className="text-gray-500 hover:text-gray-800 text-xl"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Billing Category
                </label>
                <select
                  value={activeCategory}
                  onChange={(event) =>
                    handleCategoryChange(
                      event.target.value as BillingCategory
                    )
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="Billing">Billing</option>
                  <option value="Non-Billing">Non-Billing</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Work Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Enter work item name"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Work Type
                </label>
                <select
                  value={newType}
                  onChange={(event) => setNewType(event.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  {availableTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Team Leader
                </label>
                <select
                  value={newTeamLeader}
                  onChange={(event) =>
                    setNewTeamLeader(event.target.value)
                  }
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Keep with Manager</option>
                  {data.teamLeaders.map((leader) => (
                    <option key={leader.id} value={leader.name}>
                      {leader.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={newDescription}
                  onChange={(event) =>
                    setNewDescription(event.target.value)
                  }
                  placeholder="Enter description"
                  rows={2}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-5">
              <button
                onClick={() => setShowNewItem(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-600"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateWorkItem}
                className="px-5 py-2 rounded-lg bg-[#68438A] hover:bg-[#55346F] text-white text-sm font-semibold"
              >
                Create Work Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
