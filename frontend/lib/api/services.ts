// Data services used by the screens. Each function serves the mock JSON
// today; set NEXT_PUBLIC_USE_MOCK_DATA=false to call the real endpoints.
// Endpoints and payloads are documented in docs/Employee_Utilization_System_Project_Documentation.docx (section 10).

import { apiDownload, apiRequest, isLive, USE_MOCK_DATA } from "./client";
import {
  SYSTEM_USER,
  auditUsers,
  filterAudit,
  listAuditRecords,
  recordAudit,
  type AuditFilters,
  type AuditRecord,
  type AuditUser,
} from "../auditTrail";
import {
  addNotification,
  getNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type AppNotification,
} from "../notificationStorage";
import {
  getSubmissions,
  reviewSubmission,
  saveSubmission,
  type TeamLeaderSubmission,
} from "../submissionStorage";
import {
  changeDeadline,
  reviewWeekly,
  runWeeklyCycle,
  submitWeekly,
  validateSchedule,
  type RequestSchedule,
  type WeeklyDetails,
  type WeeklyRequest,
} from "../weeklyRequests";
import { formatDate } from "../format";
import { getSessionUser } from "../auth";
import { validateSettings, withDefaults, type AppSettings } from "../settings";
import { buildDashboardSummary } from "./dashboard";
import type { ReportSource } from "../reports/teamReport";
import { requestStatus } from "../requestStatus";
import { findParentId } from "../hierarchy";
import {
  FULL_DAY_HOURS,
  allocationHours,
  buildUtilizationGaps,
  freeHoursOf,
} from "../utilizationGaps";
import type {
  BillingStatus,
  DashboardSummary,
  DirectoryEmployee,
  EmployeeAllocation,
  EmployeeProfile,
  EmployeeProfileDetails,
  ManagerRequest,
  ManagerRequestsData,
  NewRequestInput,
  NewEmployeeInput,
  ProjectsWorkData,
  TeamLeaderRequest,
  TeamUpdateEmployee,
  TeamUpdateProject,
  WorkItem,
} from "./types";

import projectsWorkMock from "../../data/projectsWorkData.json";
import resourceDirectoryMock from "../../data/resourceDirectoryData.json";
import managerRequestsMock from "../../data/managerRequestsData.json";
import myTeamUpdateMock from "../../data/myTeamUpdateData.json";
import employeeProfilesMock from "../../data/employeeProfilesData.json";

export const API_ENDPOINTS = {
  dashboardSummary: "/dashboard/summary",
  projectsWork: "/projects-work",
  workItems: "/work-items",
  allocations: "/allocations",
  employees: "/employees",
  managerRequests: "/requests/manager",
  myTeamProjects: "/team-leader/projects",
  weeklySettings: "/requests/weekly-settings",
  requests: "/requests",
  teamLeaderRequests: "/team-leader/requests",
  submissions: "/submissions",
  notifications: "/notifications",
  weeklyRequests: "/weekly-requests",
  settings: "/settings",
  auditLogs: "/audit-logs",
} as const;

/* Browser keys used only in mock mode (stand-ins for the backend). */
const MANAGER_REQUESTS_KEY = "monthlyRequests_v2";
/* Request settings saved before the Settings screen existed (read once to carry them over). */
const WEEKLY_ENABLED_KEY = "weeklyRequestEnabled";
const WEEKLY_SCHEDULE_KEY = "weeklySchedule_v1";
/** All settings the Reporting Manager changed on the Settings screen (mock mode). */
const SETTINGS_KEY = "appSettings_v1";
const ADDED_EMPLOYEES_KEY = "resourceDirectoryAdded_v1";
const ADDED_PROFILES_KEY = "employeeProfilesAdded_v1";
/** Ids of employees deleted in mock mode (their mock JSON records stay hidden). */
const DELETED_EMPLOYEES_KEY = "employeesDeleted_v1";

const deletedEmployeeIds = () =>
  new Set(readJson<number[]>(DELETED_EMPLOYEES_KEY, []));

/**
 * Allocations removed in Projects & Work (mock mode), as "employeeId:workItemId".
 * Kept so the mock JSON does not bring them back when saved data is merged.
 */
const REMOVED_ALLOCATIONS_KEY = "allocationsRemoved_v1";

const allocationKeyOf = (employeeId: number, workItemId: number) => `${employeeId}:${workItemId}`;
const removedAllocationKeys = () =>
  new Set(readJson<string[]>(REMOVED_ALLOCATIONS_KEY, []));

/** The allocation was added again: stop hiding it. */
function forgetRemovedAllocation(employeeId: number, workItemId: number) {
  const removed = removedAllocationKeys();
  if (removed.delete(allocationKeyOf(employeeId, workItemId))) {
    writeJson(REMOVED_ALLOCATIONS_KEY, [...removed]);
  }
}

/** Drops allocations of deleted employees and removed allocations from Projects & Work data. */
function withoutDeleted(data: ProjectsWorkData): ProjectsWorkData {
  const deleted = deletedEmployeeIds();
  const removed = removedAllocationKeys();
  if (deleted.size === 0 && removed.size === 0) return data;
  return {
    ...data,
    employees: data.employees.filter(
      (e) => !deleted.has(e.id) && !removed.has(allocationKeyOf(e.id, e.workItemId))
    ),
  };
}
const myTeamKey = (email: string) => `myTeamUpdate_v3_${email}`;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * One-time cleanup of the old monthly request data (requests, submissions and
 * their notifications) saved in this browser before the monthly reset.
 */
function clearLegacyMonthlyData() {
  if (typeof window === "undefined" || localStorage.getItem("monthlyReset_v2")) return;
  localStorage.removeItem("managerCreatedRequests");
  localStorage.removeItem("teamLeaderSubmissions");
  const notifications = readJson<AppNotification[]>("appNotifications", []);
  writeJson(
    "appNotifications",
    notifications.filter(
      (item) =>
        !item.link?.includes("requestId=") &&
        !/^(Team Leader (Resubmission|Submission) Received|Submission Approved|Changes Requested)$/.test(item.title)
    )
  );
  localStorage.setItem("monthlyReset_v2", "1");
}
clearLegacyMonthlyData();

/**
 * Bench entries used to be kept at 0 hours when all of an employee's time
 * moved to real work, and some screens still counted them as on the Bench.
 * They are now removed (and remembered as removed, so the sample data does not
 * bring them back). This cleans up entries saved before that change.
 */
function clearEmptyBenchEntries() {
  if (typeof window === "undefined" || !USE_MOCK_DATA) return;
  const saved = readJson<Partial<ProjectsWorkData> | null>("projectsWorkData_v3", null);
  if (!saved?.employees) return;
  const types = new Map<number, string>();
  [...(projectsWorkMock as unknown as ProjectsWorkData).workItems, ...(saved.workItems ?? [])].forEach(
    (item) => types.set(item.id, item.type)
  );
  const empty = saved.employees.filter(
    (item) => types.get(item.workItemId) === "Bench" && (item.dailyHours ?? (item.allocation / 100) * 8) <= 0
  );
  if (empty.length === 0) return;
  const removed = new Set(readJson<string[]>("allocationsRemoved_v1", []));
  empty.forEach((item) => removed.add(`${item.id}:${item.workItemId}`));
  writeJson("allocationsRemoved_v1", [...removed]);
  writeJson("projectsWorkData_v3", { ...saved, employees: saved.employees.filter((item) => !empty.includes(item)) });
}
clearEmptyBenchEntries();

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * Mock mode only: the backend writes audit records itself. Called after a
 * change has been saved.
 */
function audit(action: string, entity: string, entityId: string | number, details: string, system = false) {
  if (USE_MOCK_DATA) recordAudit(action, entity, entityId, details, system ? SYSTEM_USER : undefined);
}

const formatHoursText = (hours: number) => `${Math.round(hours * 100) / 100} h/day`;

/** Names for audit details (mock mode): Projects & Work first, then the directory. */
function workItemName(workItemId: number) {
  return currentProjectsWork().workItems.find((item) => item.id === workItemId)?.name ?? `Work item #${workItemId}`;
}
function employeeName(employeeId: number) {
  const fromWork = [
    ...currentProjectsWork().employees,
    ...(projectsWorkMock as unknown as ProjectsWorkData).employees,
  ].find((item) => item.id === employeeId)?.name;
  if (fromWork) return fromWork;
  const directory = [
    ...readJson<DirectoryEmployee[]>(ADDED_EMPLOYEES_KEY, []),
    ...(resourceDirectoryMock as unknown as DirectoryEmployee[]),
  ];
  return directory.find((item) => item.id === employeeId)?.name ?? `Employee #${employeeId}`;
}

/** Mock reads return a fresh copy so screens can't mutate the source data. */
function mock<T>(data: unknown): Promise<T> {
  return Promise.resolve(structuredClone(data) as T);
}

/** Mock writes are no-ops; screens keep their local/localStorage copy. */
function mockWrite<T>(result: T): Promise<T> {
  return Promise.resolve(result);
}

/** Browser key where Projects & Work keeps local (mock-mode) edits. */
export const PROJECTS_WORK_STORAGE_KEY = "projectsWorkData_v3";

/**
 * While Projects & Work is still mock data, an employee's Current Work,
 * Resource Type and Utilization follow their allocations there, so a newly
 * added employee updates once assigned. Employees without allocations keep
 * their stored values.
 */
async function withAllocationSummary(list: DirectoryEmployee[]) {
  if (!USE_MOCK_DATA) return list; // the backend calculates these itself

  const projects = mergeSavedProjectsWork(
    await mock<ProjectsWorkData>(projectsWorkMock),
    readSavedProjectsWork()
  );

  return list.map((employee) => {
    const allocations = projects.employees.filter(
      (item) => item.id === employee.id && (item.dailyHours ?? item.allocation) > 0
    );
    if (allocations.length === 0) return employee;

    const hours = allocations.reduce(
      (total, item) => total + (item.dailyHours ?? (item.allocation / 100) * 8),
      0
    );
    const names = allocations
      .map((item) => projects.workItems.find((work) => work.id === item.workItemId)?.name)
      .filter(Boolean);

    return {
      ...employee,
      currentWork: names.join(", ") || employee.currentWork,
      resourceType: allocations.some((item) => item.billingStatus === "Billable")
        ? ("Billable" as const)
        : ("Non-Billable" as const),
      utilization: Math.round((hours / 8) * 100),
    };
  });
}

export const resourceDirectoryService = {
  /** GET /employees */
  getEmployees: async () => {
    if (isLive("employees")) {
      const list = await apiRequest<DirectoryEmployee[]>(API_ENDPOINTS.employees);
      // The backend is the source of truth: an id it still returns is not deleted.
      const deleted = deletedEmployeeIds();
      if (list.some((employee) => deleted.has(employee.id))) {
        const ids = new Set(list.map((employee) => employee.id));
        writeJson(DELETED_EMPLOYEES_KEY, [...deleted].filter((id) => !ids.has(id)));
      }
      return withAllocationSummary(list);
    }
    const base = await mock<DirectoryEmployee[]>(resourceDirectoryMock);
    const deleted = deletedEmployeeIds();
    return withAllocationSummary(
      [...base, ...readJson<DirectoryEmployee[]>(ADDED_EMPLOYEES_KEY, [])].filter(
        (employee) => !deleted.has(employee.id)
      )
    );
  },

  /**
   * GET /employees?teamLeaderEmail={email}: only the employees assigned to that
   * Team Leader. Mock: employees whose allocations (Projects & Work) name the
   * Team Leader whose email matches.
   */
  getTeamEmployees: async (teamLeaderEmail: string) => {
    const email = normalizeEmail(teamLeaderEmail);

    // Fully on the API: the backend filters by Team Leader.
    if (!USE_MOCK_DATA) {
      return apiRequest<DirectoryEmployee[]>(
        `${API_ENDPOINTS.employees}?teamLeaderEmail=${encodeURIComponent(email)}`
      );
    }
    // Otherwise team membership comes from the (mock) Projects & Work allocations.

    const projects = mergeSavedProjectsWork(
      await mock<ProjectsWorkData>(projectsWorkMock),
      readSavedProjectsWork()
    );
    const leader = projects.teamLeaders.find(
      (item) => normalizeEmail(item.email) === email
    );
    if (!leader) return [];

    // A Team Leader sees only their own share: an employee on two teams at
    // 4 h each is 50% for each Team Leader (100% in total).
    const teamAllocations = projects.employees.filter(
      (item) => item.teamLeader === leader.name && hoursOf(item) > 0
    );
    const ids = new Set(teamAllocations.map((item) => item.id));
    const directory = await resourceDirectoryService.getEmployees();
    return directory
      .filter((employee) => ids.has(employee.id))
      .map((employee) => {
        const own = teamAllocations.filter((item) => item.id === employee.id);
        const hours = own.reduce((total, item) => total + hoursOf(item), 0);
        const utilization = Math.round((hours / 8) * 100);
        const names = own
          .map((item) => projects.workItems.find((work) => work.id === item.workItemId)?.name)
          .filter(Boolean);
        return {
          ...employee,
          currentWork: names.join(", ") || employee.currentWork,
          resourceType: own.some((item) => item.billingStatus === "Billable")
            ? ("Billable" as const)
            : ("Non-Billable" as const),
          utilization,
          ...(employee.utilization !== utilization ? { totalUtilization: employee.utilization } : {}),
        };
      });
  },

  /** POST /employees (employee + profile details). Mock: saved in this browser. */
  createEmployee: async (input: NewEmployeeInput) => {
    if (isLive("employees")) {
      const created = await apiRequest<DirectoryEmployee>(API_ENDPOINTS.employees, {
        method: "POST",
        body: input,
      });
      audit("Employee Added", "Employee", created.employeeId,
        `${created.name} (${created.employeeId}) added as ${created.designation || "employee"}, ${created.department || "no department"}`);
      return created;
    }

    const existing = await resourceDirectoryService.getEmployees();
    const code = input.employeeId.trim().toLowerCase();
    const email = normalizeEmail(input.email);
    if (existing.some((e) => e.employeeId.toLowerCase() === code)) {
      throw new Error("Employee ID already exists.");
    }
    if (existing.some((e) => normalizeEmail(e.email) === email)) {
      throw new Error("Email already exists.");
    }

    const created: DirectoryEmployee = {
      // Never reuse the id of a deleted employee: it stays hidden.
      id: Math.max(0, ...existing.map((e) => e.id), ...deletedEmployeeIds()) + 1,
      employeeId: input.employeeId.trim(),
      name: input.name.trim(),
      email,
      designation: input.designation.trim(),
      department: input.department.trim(),
      skill: input.skill.trim(),
      currentWork: "Not Assigned",
      resourceType: "Non-Billable",
      utilization: 0,
    };
    writeJson(ADDED_EMPLOYEES_KEY, [
      ...readJson<DirectoryEmployee[]>(ADDED_EMPLOYEES_KEY, []),
      created,
    ]);
    writeJson(ADDED_PROFILES_KEY, [
      ...readJson<EmployeeProfileDetails[]>(ADDED_PROFILES_KEY, []),
      profileFromInput(created.id, input),
    ]);
    audit("Employee Added", "Employee", created.employeeId,
      `${created.name} (${created.employeeId}) added as ${created.designation || "employee"}, ${created.department || "no department"}`);
    return created;
  },

  /**
   * DELETE /employees/{id}: removes the employee and all their work
   * assignments. Mock: hidden in this browser.
   */
  deleteEmployee: async (id: number) => {
    // Name for the audit record, read before the employee is gone.
    const removed = USE_MOCK_DATA
      ? (await resourceDirectoryService.getEmployees()).find((employee) => employee.id === id)
      : undefined;
    const removedText = removed ? `${removed.name} (${removed.employeeId})` : `Employee #${id}`;

    if (isLive("employees")) {
      await apiRequest<void>(`${API_ENDPOINTS.employees}/${id}`, { method: "DELETE" });
    }

    // Projects & Work is fully on the API: the backend removes allocations too.
    if (!USE_MOCK_DATA) return;
    audit("Employee Removed", "Employee", removed?.employeeId ?? id,
      `${removedText} removed, with all work assignments`);

    writeJson(DELETED_EMPLOYEES_KEY, [...deletedEmployeeIds(), id]);

    // Remove the employee's assignments from the locally saved Projects & Work copy.
    const saved = readSavedProjectsWork();
    if (saved?.employees) {
      writeJson(PROJECTS_WORK_STORAGE_KEY, {
        ...saved,
        employees: saved.employees.filter((item) => item.id !== id),
      });
    }

    // New employees and their profiles are only stored locally: drop them.
    writeJson(
      ADDED_EMPLOYEES_KEY,
      readJson<DirectoryEmployee[]>(ADDED_EMPLOYEES_KEY, []).filter((e) => e.id !== id)
    );
    writeJson(
      ADDED_PROFILES_KEY,
      readJson<EmployeeProfileDetails[]>(ADDED_PROFILES_KEY, []).filter((e) => e.id !== id)
    );
  },
};

/**
 * Combines source data with edits saved in this browser. Records that exist
 * in the source but not in the saved copy (e.g. new mock employees or work
 * items) are added, so a stale saved copy never hides them.
 */
export function mergeSavedProjectsWork(
  source: ProjectsWorkData,
  saved: Partial<ProjectsWorkData> | null
): ProjectsWorkData {
  if (!saved) return withoutDeleted(source);

  const savedItems = saved.workItems ?? [];
  const savedItemIds = new Set(savedItems.map((item) => item.id));

  const savedEmployees = saved.employees ?? [];
  const allocationKey = (e: EmployeeAllocation) => `${e.id}:${e.workItemId}`;
  const savedKeys = new Set(savedEmployees.map(allocationKey));

  return withoutDeleted({
    workTypes: source.workTypes,
    teamLeaders: source.teamLeaders,
    workItems: [
      ...savedItems,
      ...source.workItems.filter((item) => !savedItemIds.has(item.id)),
    ],
    employees: [
      ...savedEmployees,
      ...source.employees.filter((e) => !savedKeys.has(allocationKey(e))),
    ],
  });
}

function readSavedProjectsWork(): Partial<ProjectsWorkData> | null {
  try {
    return JSON.parse(
      localStorage.getItem(PROJECTS_WORK_STORAGE_KEY) || "null"
    ) as Partial<ProjectsWorkData> | null;
  } catch {
    return null;
  }
}

export const dashboardService = {
  /**
   * Mock mode: calculated from the Resource Directory employee list (headcount,
   * billing, utilization, designations) and Projects & Work (work types).
   */
  getSummary: async () => {
    if (!USE_MOCK_DATA) {
      return apiRequest<DashboardSummary>(API_ENDPOINTS.dashboardSummary);
    }

    const directory = await resourceDirectoryService.getEmployees();
    const projects = mergeSavedProjectsWork(
      await mock<ProjectsWorkData>(projectsWorkMock),
      readSavedProjectsWork()
    );

    return buildDashboardSummary(directory, projects);
  },
};

export const projectsWorkService = {
  getAll: async () =>
    USE_MOCK_DATA
      ? withoutDeleted({
          ...(await mock<ProjectsWorkData>(projectsWorkMock)),
          // Work types are managed on the Settings screen.
          workTypes: readSettings().workTypes,
        })
      : apiRequest<ProjectsWorkData>(API_ENDPOINTS.projectsWork),

  createWorkItem: (item: WorkItem) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<WorkItem>(API_ENDPOINTS.workItems, { method: "POST", body: item });
    }
    audit("Work Item Created", "Work Item", item.id,
      `${item.name} (${item.type}, ${item.billingCategory}) · Team Leader: ${item.teamLeaderName || "Manager"}`);
    return mockWrite(item);
  },

  addAllocation: (allocation: EmployeeAllocation) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<EmployeeAllocation>(API_ENDPOINTS.allocations, {
        method: "POST",
        body: allocation,
      });
    }
    forgetRemovedAllocation(allocation.id, allocation.workItemId);
    audit("Allocation Added", "Allocation", `${allocation.workItemId}-${allocation.id}`,
      `${allocation.name} added to ${workItemName(allocation.workItemId)} · ${formatHoursText(allocation.dailyHours ?? (allocation.allocation / 100) * 8)} · ${allocation.billingStatus}`);
    return mockWrite(allocation);
  },

  /**
   * DELETE /allocations/{workItemId}/{employeeId}: takes the employee off the
   * work item. In mock mode the screen saves the updated list; this records the
   * removal so the sample data does not bring the allocation back.
   */
  removeAllocation: (employeeId: number, workItemId: number) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<void>(`${API_ENDPOINTS.allocations}/${workItemId}/${employeeId}`, {
        method: "DELETE",
      });
    }
    const removed = removedAllocationKeys();
    removed.add(allocationKeyOf(employeeId, workItemId));
    writeJson(REMOVED_ALLOCATIONS_KEY, [...removed]);
    audit("Allocation Removed", "Allocation", `${workItemId}-${employeeId}`,
      `${employeeName(employeeId)} removed from ${workItemName(workItemId)}`);
    return mockWrite(undefined);
  },

  updateAllocation: (
    employeeId: number,
    workItemId: number,
    changes: Partial<Pick<EmployeeAllocation, "dailyHours" | "allocation" | "billingStatus">>
  ) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<void>(`${API_ENDPOINTS.allocations}/${workItemId}/${employeeId}`, {
        method: "PATCH",
        body: changes,
      });
    }
    // The screen saves its own copy afterwards, so the stored values are still the old ones.
    const before = currentProjectsWork().employees.find(
      (item) => item.id === employeeId && item.workItemId === workItemId
    );
    const oldHours = before ? hoursOf(before) : undefined;
    const newHours = changes.dailyHours ?? (changes.allocation !== undefined ? (changes.allocation / 100) * 8 : undefined);
    const parts = [
      newHours !== undefined && newHours !== oldHours
        ? `${oldHours !== undefined ? `${formatHoursText(oldHours)} -> ` : "hours set to "}${formatHoursText(newHours)}`
        : "",
      changes.billingStatus && changes.billingStatus !== before?.billingStatus
        ? `${before ? `${before.billingStatus} -> ` : "billing status set to "}${changes.billingStatus}`
        : "",
    ].filter(Boolean);
    if (parts.length) {
      audit("Allocation Updated", "Allocation", `${workItemId}-${employeeId}`,
        `${employeeName(employeeId)} on ${workItemName(workItemId)}: ${parts.join(", ")}`);
    }
    return mockWrite(undefined);
  },
};


export const managerRequestsService = {
  getAll: async () => {
    if (!USE_MOCK_DATA) {
      return apiRequest<ManagerRequestsData>(API_ENDPOINTS.managerRequests);
    }

    const data = await mock<ManagerRequestsData>(managerRequestsMock);
    const created = readJson<ManagerRequest[]>(MANAGER_REQUESTS_KEY, []);
    const ids = new Set(created.map((item) => item.id));
    data.requestHistory = [
      ...created,
      ...data.requestHistory.filter((item) => !ids.has(item.id)),
    ];
    Object.assign(data.weeklyRequest, readSettings().requests);
    return data;
  },

  /** POST /requests. The backend notifies each recipient Team Leader. */
  createRequest: async (input: NewRequestInput) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<ManagerRequest>(API_ENDPOINTS.requests, {
        method: "POST",
        body: input,
      });
    }

    const request: ManagerRequest = {
      id: Date.now(),
      type: input.type,
      month: input.month,
      year: input.year,
      recipients: input.recipientNames.join(", "),
      recipientEmails: input.recipientEmails.map(normalizeEmail),
      deadline: input.deadline,
      status: "Pending",
      message: input.message,
      sentAt: new Date().toISOString(),
    };
    writeJson(MANAGER_REQUESTS_KEY, [
      request,
      ...readJson<ManagerRequest[]>(MANAGER_REQUESTS_KEY, []),
    ]);
    audit("Monthly Request Sent", "Request", request.id,
      `${input.type} (${input.month} ${input.year}) sent to ${request.recipients || "no recipients"} · deadline ${formatDate(input.deadline)}`);
    request.recipientEmails?.forEach((email) =>
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: email,
        title: "New Monthly Request",
        message: `New monthly request: ${input.type}. Deadline: ${formatShortDate(input.deadline)}.`,
        link: `/teamleader/requests?requestId=${request.id}`,
      })
    );
    return request;
  },

  /** PATCH /requests/weekly-settings */
  setWeeklyEnabled: async (enabled: boolean) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<ManagerRequestsData["weeklyRequest"]>(
        API_ENDPOINTS.weeklySettings,
        { method: "PATCH", body: { enabled } }
      );
    }
    requireManager();
    const settings = readSettings();
    settings.requests.enabled = enabled;
    writeSettings(settings);
    audit(enabled ? "Automatic Requests Enabled" : "Automatic Requests Disabled", "Settings", "requests",
      `Automatic requests ${enabled ? "switched on" : "switched off"}`);
    const data = await managerRequestsService.getAll();
    return data.weeklyRequest;
  },

  /**
   * PATCH /requests/weekly-settings with { frequency, sendDays, deadlineDays }.
   * Applies to requests sent from now on; existing requests keep their deadline.
   */
  setSchedule: async (schedule: RequestSchedule) => {
    const clean = validateSchedule(schedule);
    if (!USE_MOCK_DATA) {
      return apiRequest<ManagerRequestsData["weeklyRequest"]>(
        API_ENDPOINTS.weeklySettings,
        { method: "PATCH", body: clean }
      );
    }
    requireManager();
    const settings = readSettings();
    settings.requests = { ...settings.requests, ...clean };
    writeSettings(settings);
    audit("Request Schedule Changed", "Settings", "requests", "Automatic request schedule changed");
    const data = await managerRequestsService.getAll();
    return data.weeklyRequest;
  },
};

/* ---------- Settings (Reporting Manager only) ---------- */

/** Saved settings (mock mode) on top of data/settingsData.json. */
function readSettings(): AppSettings {
  const saved = readJson<Partial<AppSettings> | null>(SETTINGS_KEY, null);
  if (saved) return withDefaults(saved);

  // First run: carry over request settings saved by the older Requests screen.
  const settings = withDefaults(null);
  const enabled = readJson<boolean | null>(WEEKLY_ENABLED_KEY, null);
  if (enabled !== null) settings.requests.enabled = enabled;
  const schedule = readJson<RequestSchedule | null>(WEEKLY_SCHEDULE_KEY, null);
  if (schedule) {
    try {
      Object.assign(settings.requests, validateSchedule({ ...schedule, monthDay: schedule.monthDay ?? 1 }));
    } catch {
      /* keep the defaults */
    }
  }
  return settings;
}

function writeSettings(settings: AppSettings) {
  writeJson(SETTINGS_KEY, settings);
  window.dispatchEvent(new Event("settingsUpdated"));
}

/** "billingStatuses" -> "billing statuses" for audit details. */
const settingLabel = (key: string) => key.replace(/([A-Z])/g, " $1").toLowerCase();

/** Settings can only be changed by the Reporting Manager. */
function requireManager() {
  if (getSessionUser()?.role !== "Manager") {
    throw new Error("Only the Reporting Manager can change settings.");
  }
}

export const settingsService = {
  /** GET /settings: used by every screen that shows a managed list. */
  get: async (): Promise<AppSettings> => {
    if (!USE_MOCK_DATA) return withDefaults(await apiRequest<AppSettings>(API_ENDPOINTS.settings));
    return readSettings();
  },

  /** PUT /settings (Reporting Manager only). Returns the cleaned settings. */
  save: async (settings: AppSettings): Promise<AppSettings> => {
    requireManager();
    const clean = validateSettings(settings);
    if (!USE_MOCK_DATA) {
      const saved = await apiRequest<AppSettings>(API_ENDPOINTS.settings, { method: "PUT", body: clean });
      window.dispatchEvent(new Event("settingsUpdated"));
      return withDefaults(saved);
    }
    const before = readSettings();
    writeSettings(clean);
    const changed = (Object.keys(clean) as (keyof AppSettings)[]).filter(
      (key) => JSON.stringify(before[key]) !== JSON.stringify(clean[key])
    );
    audit("Settings Saved", "Settings", "settings",
      changed.length ? `Changed: ${changed.map(settingLabel).join(", ")}` : "Saved with no changes");
    return clean;
  },

  /** Back to data/settingsData.json (mock mode). */
  reset: async (): Promise<AppSettings> => {
    requireManager();
    if (!USE_MOCK_DATA) return settingsService.save(withDefaults(null));
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(WEEKLY_ENABLED_KEY);
    localStorage.removeItem(WEEKLY_SCHEDULE_KEY);
    window.dispatchEvent(new Event("settingsUpdated"));
    audit("Settings Reset", "Settings", "settings", "All settings reset to defaults");
    return readSettings();
  },
};

/** Projects & Work as currently shown on that screen (mock mode). */
function currentProjectsWork(): ProjectsWorkData {
  return mergeSavedProjectsWork(structuredClone(projectsWorkMock) as ProjectsWorkData, readSavedProjectsWork());
}

const hoursOf = (allocation: EmployeeAllocation) =>
  allocation.dailyHours ?? (allocation.allocation / 100) * 8;
const roundHours = (hours: number) => Math.round(hours * 100) / 100;

/** Team Leader details per project: saved edits first, then the sample data. */
function teamDetails(email: string) {
  const byProject = new Map<number, TeamUpdateProject>();
  readJson<TeamUpdateProject[]>(myTeamKey(email), []).forEach((project) =>
    byProject.set(project.projectId, project)
  );
  (structuredClone(myTeamUpdateMock) as unknown as TeamUpdateProject[]).forEach((project) => {
    if (!byProject.has(project.projectId)) byProject.set(project.projectId, project);
  });
  return byProject;
}

export const myTeamService = {
  /**
   * The Team Leader's projects. Mock mode: the team list, hours, utilization and
   * Billable / Non-Billable status come from Projects & Work (one source for the
   * whole app); the Team Leader's own details (skills, role, remarks, checklist,
   * approved billing) come from My Team Update.
   */
  getProjects: async (teamLeaderEmail: string): Promise<TeamUpdateProject[]> => {
    const email = normalizeEmail(teamLeaderEmail);

    if (!USE_MOCK_DATA) {
      return apiRequest<TeamUpdateProject[]>(
        `${API_ENDPOINTS.myTeamProjects}?email=${encodeURIComponent(email)}`
      );
    }

    const projects = currentProjectsWork();
    const leader = projects.teamLeaders.find((item) => normalizeEmail(item.email) === email);
    if (!leader) return [];

    const details = teamDetails(email);
    const directory = new Map(
      ((await mock<DirectoryEmployee[]>(resourceDirectoryMock)) as DirectoryEmployee[])
        .concat(readJson<DirectoryEmployee[]>(ADDED_EMPLOYEES_KEY, []))
        .map((employee) => [employee.id, employee])
    );

    return projects.workItems
      .filter((item) => item.teamLeaderName === leader.name)
      .map((item) => {
        const saved = details.get(item.id);
        const employees = projects.employees
          .filter((allocation) => allocation.workItemId === item.id)
          .map((allocation) => {
            const previous = saved?.employees.find((employee) => employee.id === allocation.id);
            const entry = directory.get(allocation.id);
            const otherHours = projects.employees
              .filter((other) => other.id === allocation.id && other.workItemId !== item.id)
              .reduce((total, other) => total + hoursOf(other), 0);

            return {
              // Team Leader details (defaults for someone new to the project)
              employeeId: entry?.employeeId ?? `EMP${String(allocation.id).padStart(3, "0")}`,
              skillSet: entry?.skill ? entry.skill.split(",").map((skill) => skill.trim()).filter(Boolean) : [],
              pythonKnowledge: "",
              role: "",
              responsibility: "",
              remarks: "",
              status: "Pending",
              checklist: {},
              ...previous,
              // Always from Projects & Work
              id: allocation.id,
              name: allocation.name,
              designation: allocation.designation || previous?.designation || entry?.designation || "",
              dailyHours: roundHours(hoursOf(allocation)),
              utilization: Math.round(allocation.allocation),
              resourceType: allocation.billingStatus,
              availableHours: roundHours(Math.max(0, 8 - otherHours)),
            } satisfies TeamUpdateEmployee;
          });

        return {
          projectId: item.id,
          projectName: item.name,
          teamLeaderEmail: email,
          approvedBillingFTE: saved?.approvedBillingFTE ?? 0,
          overallRemarks: saved?.overallRemarks ?? "",
          employees,
        };
      });
  },

  /**
   * Saves the Team Leader's projects. Hours and Billable / Non-Billable changes
   * are written to Projects & Work too, so every screen shows the same values.
   */
  saveAll: async (teamLeaderEmail: string, projects: TeamUpdateProject[]) => {
    const email = normalizeEmail(teamLeaderEmail);
    if (!USE_MOCK_DATA) {
      await Promise.all(projects.map((project) => myTeamService.saveProject(email, project)));
      return projects;
    }

    const previous = teamDetails(email);
    const others = readJson<TeamUpdateProject[]>(myTeamKey(email), []).filter(
      (saved) => !projects.some((project) => project.projectId === saved.projectId)
    );
    writeJson(myTeamKey(email), [...projects, ...others]);

    const current = currentProjectsWork();
    const changes = new Map<string, TeamUpdateEmployee>();
    projects.forEach((project) =>
      project.employees.forEach((employee) => changes.set(`${employee.id}:${project.projectId}`, employee))
    );
    let changed = false;
    const employees = current.employees.map((allocation) => {
      const update = changes.get(`${allocation.id}:${allocation.workItemId}`);
      if (!update) return allocation;
      const dailyHours = roundHours(update.dailyHours);
      const next = {
        ...allocation,
        dailyHours,
        allocation: Number(((dailyHours / 8) * 100).toFixed(1)),
        billingStatus: update.resourceType,
      };
      if (
        next.dailyHours !== allocation.dailyHours ||
        next.allocation !== allocation.allocation ||
        next.billingStatus !== allocation.billingStatus
      ) {
        changed = true;
        const parts = [
          next.dailyHours !== hoursOf(allocation)
            ? `${formatHoursText(hoursOf(allocation))} -> ${formatHoursText(next.dailyHours)}`
            : "",
          next.billingStatus !== allocation.billingStatus
            ? `${allocation.billingStatus} -> ${next.billingStatus}`
            : "",
        ].filter(Boolean);
        if (parts.length) {
          audit("Allocation Updated", "Allocation", `${allocation.workItemId}-${allocation.id}`,
            `${allocation.name} on ${workItemName(allocation.workItemId)}: ${parts.join(", ")} (My Team Update)`);
        }
      }
      return next;
    });
    if (changed) writeJson(PROJECTS_WORK_STORAGE_KEY, { ...current, employees });

    // A project whose employees all became Submitted was just submitted.
    const allSubmitted = (project?: TeamUpdateProject) =>
      !!project && project.employees.length > 0 && project.employees.every((e) => e.status === "Submitted");
    projects.forEach((project) => {
      if (allSubmitted(project) && !allSubmitted(previous.get(project.projectId))) {
        audit("Project Submitted", "Team Update", project.projectId,
          `${project.projectName}: team details submitted (${project.employees.length} employee${project.employees.length === 1 ? "" : "s"})`);
      }
    });
    return projects;
  },

  /** PUT /team-leader/projects/{projectId} */
  saveProject: async (teamLeaderEmail: string, project: TeamUpdateProject) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<TeamUpdateProject>(
        `${API_ENDPOINTS.myTeamProjects}/${project.projectId}`,
        { method: "PUT", body: project }
      );
    }
    await myTeamService.saveAll(teamLeaderEmail, [project]);
    return project;
  },

  /** POST /team-leader/projects/{projectId}/submit: marks every employee Submitted. */
  submitProject: async (teamLeaderEmail: string, projectId: number) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<TeamUpdateProject>(
        `${API_ENDPOINTS.myTeamProjects}/${projectId}/submit`,
        { method: "POST" }
      );
    }
    const project = (await myTeamService.getProjects(teamLeaderEmail)).find(
      (item) => item.projectId === projectId
    );
    if (!project) throw new Error("Project not found.");
    const submitted: TeamUpdateProject = {
      ...project,
      employees: project.employees.map((e) => ({ ...e, status: "Submitted" })),
    };
    return myTeamService.saveProject(teamLeaderEmail, submitted);
  },
};

export const submissionsService = {
  /** GET /submissions (Manager: all; Team Leader: own). */
  list: () =>
    USE_MOCK_DATA
      ? Promise.resolve(getSubmissions())
      : apiRequest<TeamLeaderSubmission[]>(API_ENDPOINTS.submissions),

  /** POST /submissions. The backend notifies the Manager. */
  submit: async (input: {
    requestId: number;
    month: string;
    year: string;
    teamLeaderName: string;
    teamLeaderEmail: string;
    projects: TeamUpdateProject[];
    reportName?: string;
  }) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<TeamLeaderSubmission>(API_ENDPOINTS.submissions, {
        method: "POST",
        body: { ...input, status: "Submitted" },
      });
    }
    const { reportName, ...record } = input;
    const submission = saveSubmission(record);
    const resubmitted = submission.revision > 1;
    audit(resubmitted ? "Monthly Request Resubmitted" : "Monthly Request Submitted", "Submission", submission.id,
      `${input.teamLeaderName}: ${reportName || `${input.month} ${input.year} report`}${resubmitted ? ` (revision ${submission.revision})` : ""}`);
    addNotification({
      recipientRole: "Manager",
      recipientEmail: "manager",
      title: resubmitted ? "Monthly Request Resubmitted" : "Monthly Request Submitted",
      message: `${input.teamLeaderName} ${resubmitted ? `resubmitted (revision ${submission.revision})` : "submitted"} the ${reportName || `${input.month} ${input.year} report`}. Please review it.`,
      link: "/manager/requests",
    });
    return submission;
  },

  /** PATCH /submissions/{id}/review. The backend notifies the Team Leader. */
  review: async (
    submissionId: string,
    decision: "Approved" | "Changes Requested",
    comment: string,
    reportName?: string
  ) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<TeamLeaderSubmission>(
        `${API_ENDPOINTS.submissions}/${encodeURIComponent(submissionId)}/review`,
        { method: "PATCH", body: { decision, comment } }
      );
    }
    const updated = reviewSubmission(submissionId, decision, comment);
    const name = reportName || `${updated.month} ${updated.year} report`;
    audit(decision === "Approved" ? "Monthly Request Approved" : "Monthly Changes Requested", "Submission", submissionId,
      `${updated.teamLeaderName}: ${name}${decision === "Approved" ? "" : ` · comment: ${updated.managerComment}`}`);
    addNotification({
      recipientRole: "TeamLeader",
      recipientEmail: normalizeEmail(updated.teamLeaderEmail),
      title: decision === "Approved" ? "Monthly Request Approved" : "Changes Requested",
      message:
        decision === "Approved"
          ? `Your ${name} was approved by the Reporting Manager.`
          : `Changes requested for your ${name}: ${updated.managerComment}`,
      link: `/teamleader/requests?requestId=${updated.requestId}`,
    });
    return updated;
  },
};

export const teamLeaderRequestsService = {
  /** GET /team-leader/requests: requests sent to this Team Leader, with their own status. */
  list: async (teamLeaderEmail: string): Promise<TeamLeaderRequest[]> => {
    const email = normalizeEmail(teamLeaderEmail);

    if (!USE_MOCK_DATA) {
      return apiRequest<TeamLeaderRequest[]>(API_ENDPOINTS.teamLeaderRequests);
    }

    const [data, projects, submissions] = await Promise.all([
      managerRequestsService.getAll(),
      myTeamService.getProjects(email),
      submissionsService.list(),
    ]);

    const projectProgress = projects.map((project) => ({
      id: project.projectId,
      name: project.projectName,
      completed: project.employees.filter((e) => e.status === "Submitted").length,
      total: project.employees.length,
    }));

    return data.requestHistory
      .filter((request) =>
        (request.recipientEmails ?? []).some((item) => normalizeEmail(item) === email)
      )
      .map((request) => {
        const submission = submissions.find(
          (item) =>
            item.requestId === request.id &&
            normalizeEmail(item.teamLeaderEmail) === email
        );

        return {
          id: request.id,
          reportName: request.type,
          month: request.month,
          year: request.year,
          deadline: request.deadline,
          manager: data.manager?.name ?? "Reporting Manager",
          message: request.message ?? "",
          status: requestStatus(submission?.status ?? "Requested", {
            revision: submission?.revision,
            deadline: request.deadline,
          }),
          revision: submission?.revision,
          managerComment: submission?.managerComment ?? "",
          history: [
            { at: new Date(request.id).toISOString(), action: "Request sent", by: data.manager?.name ?? "Reporting Manager" },
            ...(submission?.history ?? []),
          ],
          recipientEmails: request.recipientEmails,
          projects: projectProgress,
        };
      });
  },
};

type NotificationRole = AppNotification["recipientRole"];

export const notificationsService = {
  /** GET /notifications for the logged-in user. */
  list: (role: NotificationRole, email: string) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<AppNotification[]>(API_ENDPOINTS.notifications);
    }
    const target = normalizeEmail(email);
    return Promise.resolve(
      getNotifications().filter(
        (item) =>
          item.recipientRole === role &&
          (role === "Manager" || normalizeEmail(item.recipientEmail) === target)
      )
    );
  },

  /** PATCH /notifications/{id}/read */
  markRead: (id: string) =>
    USE_MOCK_DATA
      ? Promise.resolve(markNotificationAsRead(id))
      : apiRequest<void>(`${API_ENDPOINTS.notifications}/${encodeURIComponent(id)}/read`, {
          method: "PATCH",
        }),

  /** PATCH /notifications/read-all */
  markAllRead: (role: NotificationRole, email: string) =>
    USE_MOCK_DATA
      ? Promise.resolve(markAllNotificationsAsRead(role, email))
      : apiRequest<void>(`${API_ENDPOINTS.notifications}/read-all`, { method: "PATCH" }),
};

function profileFromInput(id: number, input: NewEmployeeInput): EmployeeProfileDetails {
  return {
    id,
    personal: {
      dateOfBirth: input.dateOfBirth,
      gender: "",
      bloodGroup: "",
      maritalStatus: "",
      nationality: "",
      personalEmail: input.personalEmail,
      phone: input.phone,
      address: input.address,
      emergencyContact: { name: "", relationship: "", phone: input.emergencyPhone },
    },
    employment: {
      dateOfJoining: input.dateOfJoining,
      employmentType: "",
      status: "Active",
      workLocation: "",
      workMode: "",
      shift: "",
      probationEndDate: "",
      totalExperienceYears: input.totalExperienceYears,
      noticePeriodDays: 0,
    },
    skills: input.skills,
    certifications: [],
    education: [],
  };
}

export const employeeProfileService = {
  /** GET /employees/{id}/profile */
  get: async (id: number): Promise<EmployeeProfile | null> => {
    if (!USE_MOCK_DATA) {
      return apiRequest<EmployeeProfile>(`${API_ENDPOINTS.employees}/${id}/profile`);
    }

    // Employee + HR details: from the backend when the employees API is live.
    let employee: DirectoryEmployee | undefined;
    let details: EmployeeProfileDetails | null = null;

    if (isLive("employees")) {
      const fromApi = await apiRequest<EmployeeProfile>(
        `${API_ENDPOINTS.employees}/${id}/profile`
      );
      employee = fromApi.employee;
      details = fromApi.details;
    } else {
      employee = (await resourceDirectoryService.getEmployees()).find(
        (item) => item.id === id
      );
      const profiles = [
        ...(await mock<EmployeeProfileDetails[]>(employeeProfilesMock)),
        ...readJson<EmployeeProfileDetails[]>(ADDED_PROFILES_KEY, []),
      ];
      details = profiles.find((item) => item.id === id) ?? null;
    }
    if (!employee) return null;

    // Allocations still come from the (mock) Projects & Work data.
    const projects = mergeSavedProjectsWork(
      await mock<ProjectsWorkData>(projectsWorkMock),
      readSavedProjectsWork()
    );
    const allocations = projects.employees
      .filter((item) => item.id === id)
      .map((item) => ({
        ...item,
        workItemName:
          projects.workItems.find((work) => work.id === item.workItemId)?.name ??
          "Unknown work item",
      }));
    const [summary] = await withAllocationSummary([employee]);

    return {
      employee: summary,
      details,
      teamLeader: allocations[0]?.teamLeader ?? "Not assigned",
      allocations,
    };
  },
};

/* ---------- Automatic weekly requests ---------- */

const WEEKLY_REQUESTS_KEY = "weeklyRequests_v1";

function saveWeeklyRequests(requests: WeeklyRequest[]) {
  writeJson(WEEKLY_REQUESTS_KEY, requests);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("weeklyRequestsUpdated"));
  }
}

const formatWeek = (request: WeeklyRequest) =>
  `${formatShortDate(request.weekStart)} - ${formatShortDate(request.deadline)}`;

function formatShortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
  });
}

export const weeklyRequestsService = {
  /**
   * Sends this week's requests and closes missed ones. With the backend this is
   * a scheduled job, so the API mode does nothing here.
   */
  runScheduler: async (now = new Date()) => {
    if (!USE_MOCK_DATA) return { sent: [], closed: [] };

    const data = await mock<ManagerRequestsData>(managerRequestsMock);
    const settings = readSettings().requests;
    const before = readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, []);
    const result = runWeeklyCycle(
      before,
      data.teamLeaders.map((leader) => ({ name: leader.name, email: leader.email })),
      now,
      settings.enabled,
      settings,
      settings.dueReminder
    );

    if (result.sent.length === 0 && result.closed.length === 0 && result.reminded.length === 0) {
      return result;
    }
    saveWeeklyRequests(result.requests);

    if (result.sent.length > 0) {
      audit("Automatic Request Sent", "Weekly Request", result.sent[0].id,
        `Sent to ${result.sent.map((request) => request.teamLeaderName).join(", ")} · deadline ${formatDate(result.sent[0].deadline)}`, true);
    }
    result.closed.forEach((request) =>
      audit("Automatic Request Closed", "Weekly Request", request.id,
        `${request.teamLeaderName} (${formatWeek(request)}): ${request.closureReason}`, true)
    );

    result.sent.forEach((request) =>
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: request.teamLeaderEmail,
        title: "New Team Update Request",
        message: `Please submit your team update by ${formatDate(request.deadline)} (end of day).`,
        link: "/teamleader/requests",
      })
    );
    if (result.sent.length > 0) {
      addNotification({
        recipientRole: "Manager",
        recipientEmail: "manager",
        title: "Team Update Request Sent",
        message: `A request was sent to ${result.sent.length} Team Leader${result.sent.length > 1 ? "s" : ""}. Deadline: ${formatDate(result.sent[0].deadline)}.`,
        link: "/manager/requests",
      });
    }
    result.reminded.forEach((request) =>
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: request.teamLeaderEmail,
        title: "Request Due Today",
        message: `Your team update request (${formatWeek(request)}) is due today. Please submit it before the end of the day.`,
        link: "/teamleader/requests",
      })
    );
    result.closed.forEach((request) => {
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: request.teamLeaderEmail,
        title: "Weekly Request Closed",
        message: `Your request for ${formatWeek(request)} was closed: ${request.closureReason}.`,
        link: "/teamleader/requests",
      });
      addNotification({
        recipientRole: "Manager",
        recipientEmail: "manager",
        title: "Weekly Request Closed",
        message: `${request.teamLeaderName}'s request for ${formatWeek(request)} was closed: ${request.closureReason}.`,
        link: "/manager/requests",
      });
    });

    return result;
  },

  /** GET /weekly-requests (Manager) or ?teamLeaderEmail= (Team Leader) */
  list: async (teamLeaderEmail?: string) => {
    const email = teamLeaderEmail ? normalizeEmail(teamLeaderEmail) : "";

    if (!USE_MOCK_DATA) {
      return apiRequest<WeeklyRequest[]>(
        email
          ? `${API_ENDPOINTS.weeklyRequests}?teamLeaderEmail=${encodeURIComponent(email)}`
          : API_ENDPOINTS.weeklyRequests
      );
    }

    return readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, [])
      .filter((request) => !email || request.teamLeaderEmail === email)
      .sort(
        (a, b) =>
          b.weekStart.localeCompare(a.weekStart) ||
          a.teamLeaderName.localeCompare(b.teamLeaderName)
      );
  },

  /** POST /weekly-requests/{id}/submit */
  submit: async (id: string, details: WeeklyDetails) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<WeeklyRequest>(
        `${API_ENDPOINTS.weeklyRequests}/${encodeURIComponent(id)}/submit`,
        { method: "POST", body: details }
      );
    }

    const all = readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, []);
    const current = all.find((request) => request.id === id);
    if (!current) throw new Error("Weekly request not found.");

    const updated = submitWeekly(current, details, new Date());
    saveWeeklyRequests(all.map((request) => (request.id === id ? updated : request)));
    audit(updated.revision > 1 ? "Automatic Request Resubmitted" : "Automatic Request Submitted", "Weekly Request", id,
      `${updated.teamLeaderName}: team update for ${formatWeek(updated)}${updated.revision > 1 ? ` (revision ${updated.revision})` : ""}`);

    addNotification({
      recipientRole: "Manager",
      recipientEmail: "manager",
      title: updated.revision > 1 ? "Weekly Request Resubmitted" : "Weekly Request Submitted",
      message: `${updated.teamLeaderName} ${updated.revision > 1 ? `resubmitted (revision ${updated.revision})` : "submitted"} the team update for ${formatWeek(updated)}. Please review it.`,
      link: "/manager/requests",
    });
    return updated;
  },

  /** PATCH /weekly-requests/{id}/deadline */
  setDeadline: async (id: string, deadline: string) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<WeeklyRequest>(
        `${API_ENDPOINTS.weeklyRequests}/${encodeURIComponent(id)}/deadline`,
        { method: "PATCH", body: { deadline } }
      );
    }

    const all = readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, []);
    const current = all.find((request) => request.id === id);
    if (!current) throw new Error("Request not found.");

    const updated = changeDeadline(current, deadline, new Date());
    if (updated === current) return current;
    saveWeeklyRequests(all.map((request) => (request.id === id ? updated : request)));
    audit("Deadline Changed", "Weekly Request", id,
      `${updated.teamLeaderName} (${formatWeek(updated)}): ${formatDate(current.deadline)} -> ${formatDate(updated.deadline)}`);

    addNotification({
      recipientRole: "TeamLeader",
      recipientEmail: updated.teamLeaderEmail,
      title: "Request Deadline Changed",
      message: `The deadline for your team update request (${formatShortDate(updated.weekStart)}) is now ${formatDate(updated.deadline)}.`,
      link: "/teamleader/requests",
    });
    return updated;
  },

  /** PATCH /weekly-requests/{id}/review */
  review: async (id: string, decision: "Approved" | "Changes Requested", comment: string) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<WeeklyRequest>(
        `${API_ENDPOINTS.weeklyRequests}/${encodeURIComponent(id)}/review`,
        { method: "PATCH", body: { decision, comment } }
      );
    }

    const all = readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, []);
    const current = all.find((request) => request.id === id);
    if (!current) throw new Error("Weekly request not found.");

    const updated = reviewWeekly(current, decision, comment, new Date());
    saveWeeklyRequests(all.map((request) => (request.id === id ? updated : request)));
    audit(decision === "Approved" ? "Automatic Request Approved" : "Automatic Changes Requested", "Weekly Request", id,
      `${updated.teamLeaderName} (${formatWeek(updated)})${decision === "Approved" ? "" : ` · comment: ${updated.managerComment}`}`);

    addNotification({
      recipientRole: "TeamLeader",
      recipientEmail: updated.teamLeaderEmail,
      title: decision === "Approved" ? "Weekly Request Approved" : "Weekly Changes Requested",
      message:
        decision === "Approved"
          ? `Your team update for ${formatWeek(updated)} was approved.`
          : `Changes requested for ${formatWeek(updated)}: ${updated.managerComment}. Please update and resubmit by ${formatShortDate(updated.deadline)}.`,
      link: "/teamleader/requests",
    });
    return updated;
  },
};

/** Everything the Team Allocation & Utilization Report needs, current as of now. */
export const reportsService = {
  getSource: async (): Promise<ReportSource> => {
    const [projectsData, directory] = await Promise.all([
      projectsWorkService.getAll(),
      resourceDirectoryService.getEmployees(),
    ]);
    // Mock mode: include the edits saved on the Projects & Work screen.
    const projects = USE_MOCK_DATA
      ? mergeSavedProjectsWork(projectsData, readSavedProjectsWork())
      : projectsData;
    const teamProjects = (
      await Promise.all(
        projects.teamLeaders.map((leader) =>
          myTeamService.getProjects(leader.email).catch(() => [] as TeamUpdateProject[])
        )
      )
    ).flat();
    return { projects, directory, teamProjects };
  },
};

/** Projects & Work as every screen sees it (mock: sample data + edits saved in this browser). */
async function loadProjectsWork(): Promise<ProjectsWorkData> {
  const data = await projectsWorkService.getAll();
  return USE_MOCK_DATA ? mergeSavedProjectsWork(data, readSavedProjectsWork()) : data;
}

export type AddToWorkInput = {
  employeeId: number;
  workItemId: number;
  dailyHours: number;
  billingStatus: BillingStatus;
};

/** Utilization Gaps: everyone not at exactly 100%, and adding them to work. */
export const utilizationGapsService = {
  getAll: async () => {
    const [projects, directory] = await Promise.all([
      loadProjectsWork(),
      resourceDirectoryService.getEmployees(),
    ]);
    return { rows: buildUtilizationGaps(directory, projects), projects };
  },

  /**
   * Adds the employee to a work item. Same rules as Projects & Work: at most
   * 8 hours a day in total. Hours taken from free time first, then from Bench.
   */
  addToWork: async ({ employeeId, workItemId, dailyHours, billingStatus }: AddToWorkInput) => {
    const projects = await loadProjectsWork();
    const workItem = projects.workItems.find((item) => item.id === workItemId);
    if (!workItem) throw new Error("Work item not found.");

    const types = new Map(projects.workItems.map((item) => [item.id, item.type]));
    const own = projects.employees.filter((item) => item.id === employeeId);
    if (own.some((item) => item.workItemId === workItemId)) {
      throw new Error(`This employee is already on ${workItem.name}.`);
    }

    const free = freeHoursOf(
      own.map((item) => ({ type: types.get(item.workItemId) ?? "", hours: allocationHours(item) }))
    );
    const hours = Math.round(dailyHours * 100) / 100;
    if (!Number.isFinite(hours) || hours <= 0 || hours > free) {
      throw new Error(`Enter between 0.1 and ${free} hours (the hours still free for this employee).`);
    }

    const directory = await resourceDirectoryService.getEmployees();
    const person = directory.find((employee) => employee.id === employeeId) ?? own[0];
    if (!person) throw new Error("Employee not found.");

    const allocation: EmployeeAllocation = {
      id: employeeId,
      name: person.name,
      teamLeader: workItem.teamLeaderName || "Manager",
      workItemId,
      designation: person.designation ?? "",
      reportsToEmployeeId: null,
      dailyHours: hours,
      allocation: Number(((hours / FULL_DAY_HOURS) * 100).toFixed(1)),
      billingStatus,
    };
    allocation.reportsToEmployeeId = findParentId(
      [...projects.employees.filter((item) => item.workItemId === workItemId), allocation],
      employeeId
    );

    // Move time off the bench if the day would go over 8 hours.
    let overflow =
      own.reduce((total, item) => total + allocationHours(item), 0) + hours - FULL_DAY_HOURS;
    const benchChanges: { workItemId: number; dailyHours: number }[] = [];
    own
      .filter((item) => types.get(item.workItemId) === "Bench")
      .forEach((item) => {
        if (overflow <= 0.001) return;
        const current = allocationHours(item);
        const take = Math.min(current, overflow);
        overflow -= take;
        benchChanges.push({ workItemId: item.workItemId, dailyHours: Math.round((current - take) * 100) / 100 });
      });

    // A Bench entry left with 0 hours is removed: the employee is off the Bench.
    if (!USE_MOCK_DATA) {
      await projectsWorkService.addAllocation(allocation);
      await Promise.all(
        benchChanges.map((change) =>
          change.dailyHours <= 0
            ? projectsWorkService.removeAllocation(employeeId, change.workItemId)
            : projectsWorkService.updateAllocation(employeeId, change.workItemId, {
                dailyHours: change.dailyHours,
                allocation: Number(((change.dailyHours / FULL_DAY_HOURS) * 100).toFixed(1)),
              })
        )
      );
      return allocation;
    }

    const benchById = new Map(benchChanges.map((change) => [change.workItemId, change.dailyHours]));
    const employees = projects.employees
      .filter((item) => !(item.id === employeeId && (benchById.get(item.workItemId) ?? 1) <= 0))
      .map((item) => {
        if (item.id !== employeeId || !benchById.has(item.workItemId)) return item;
        const left = benchById.get(item.workItemId)!;
        return {
          ...item,
          dailyHours: left,
          allocation: Number(((left / FULL_DAY_HOURS) * 100).toFixed(1)),
        };
      });
    const removed = removedAllocationKeys();
    benchChanges
      .filter((change) => change.dailyHours <= 0)
      .forEach((change) => removed.add(allocationKeyOf(employeeId, change.workItemId)));
    writeJson(REMOVED_ALLOCATIONS_KEY, [...removed]);
    forgetRemovedAllocation(employeeId, workItemId);
    writeJson(PROJECTS_WORK_STORAGE_KEY, { ...projects, employees: [...employees, allocation] });
    audit("Allocation Added", "Allocation", `${workItemId}-${employeeId}`,
      `${allocation.name} added to ${workItem.name} · ${formatHoursText(hours)} · ${billingStatus} (Utilization Gaps)${benchChanges.length ? " · hours moved off Bench" : ""}`);
    return allocation;
  },
};

export type { RequestSchedule, WeeklyDetails, WeeklyRequest };
export type { AppNotification, BillingStatus, TeamLeaderSubmission };

/* ---------- Audit Trail (Reporting Manager only, read only) ---------- */

export type AuditPage = { items: AuditRecord[]; total: number; page: number; pageSize: number };

function auditQuery(filters: AuditFilters, extra: Record<string, string | number> = {}) {
  const params = new URLSearchParams();
  if (filters.userId !== undefined && filters.userId !== "") params.set("userId", String(filters.userId));
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  Object.entries(extra).forEach(([key, value]) => params.set(key, String(value)));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const auditTrailService = {
  /** GET /audit-logs: newest first, one page. */
  list: async (filters: AuditFilters, page = 1, pageSize = 50): Promise<AuditPage> => {
    if (!USE_MOCK_DATA) {
      return apiRequest<AuditPage>(`${API_ENDPOINTS.auditLogs}${auditQuery(filters, { page, pageSize })}`);
    }
    const all = filterAudit(listAuditRecords(), filters);
    return { items: all.slice((page - 1) * pageSize, page * pageSize), total: all.length, page, pageSize };
  },

  /** GET /audit-logs/users: everyone in the records, for the user filter. */
  users: async (): Promise<AuditUser[]> => {
    if (!USE_MOCK_DATA) return apiRequest<AuditUser[]>(`${API_ENDPOINTS.auditLogs}/users`);
    return auditUsers(listAuditRecords());
  },

  /** GET /audit-logs/export: every matching record as an .xlsx file. */
  exportExcel: async (filters: AuditFilters, filterText: string): Promise<Blob> => {
    if (!USE_MOCK_DATA) {
      return apiDownload(`${API_ENDPOINTS.auditLogs}/export${auditQuery(filters)}`);
    }
    const { buildAuditExcel } = await import("../auditExcel");
    return buildAuditExcel(filterAudit(listAuditRecords(), filters), filterText);
  },
};
