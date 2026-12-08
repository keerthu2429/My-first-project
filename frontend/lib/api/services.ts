// Data services used by the screens. Each function serves the mock JSON
// today; set NEXT_PUBLIC_USE_MOCK_DATA=false to call the real endpoints.
// Endpoints and payloads are documented in docs/Employee_Utilization_System_Project_Documentation.docx (section 10).

import { apiRequest, isLive, USE_MOCK_DATA } from "./client";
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
  reviewWeekly,
  runWeeklyCycle,
  submitWeekly,
  type WeeklyDetails,
  type WeeklyRequest,
} from "../weeklyRequests";
import { buildDashboardSummary } from "./dashboard";
import { requestStatus } from "../requestStatus";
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
} as const;

/* Browser keys used only in mock mode (stand-ins for the backend). */
const MANAGER_REQUESTS_KEY = "monthlyRequests_v2";
const WEEKLY_ENABLED_KEY = "weeklyRequestEnabled";
const ADDED_EMPLOYEES_KEY = "resourceDirectoryAdded_v1";
const ADDED_PROFILES_KEY = "employeeProfilesAdded_v1";
/** Ids of employees deleted in mock mode (their mock JSON records stay hidden). */
const DELETED_EMPLOYEES_KEY = "employeesDeleted_v1";

const deletedEmployeeIds = () =>
  new Set(readJson<number[]>(DELETED_EMPLOYEES_KEY, []));

/** Drops allocations of deleted employees from Projects & Work data. */
function withoutDeleted(data: ProjectsWorkData): ProjectsWorkData {
  const deleted = deletedEmployeeIds();
  if (deleted.size === 0) return data;
  return { ...data, employees: data.employees.filter((e) => !deleted.has(e.id)) };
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

const normalizeEmail = (email: string) => email.trim().toLowerCase();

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
    const allocations = projects.employees.filter((item) => item.id === employee.id);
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
      return withAllocationSummary(
        await apiRequest<DirectoryEmployee[]>(API_ENDPOINTS.employees)
      );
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

    const ids = new Set(
      projects.employees
        .filter((item) => item.teamLeader === leader.name)
        .map((item) => item.id)
    );
    const directory = await resourceDirectoryService.getEmployees();
    return directory.filter((employee) => ids.has(employee.id));
  },

  /** POST /employees (employee + profile details). Mock: saved in this browser. */
  createEmployee: async (input: NewEmployeeInput) => {
    if (isLive("employees")) {
      return apiRequest<DirectoryEmployee>(API_ENDPOINTS.employees, {
        method: "POST",
        body: input,
      });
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
      id: Math.max(0, ...existing.map((e) => e.id)) + 1,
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
    return created;
  },

  /**
   * DELETE /employees/{id}: removes the employee and all their work
   * assignments. Mock: hidden in this browser.
   */
  deleteEmployee: async (id: number) => {
    if (isLive("employees")) {
      await apiRequest<void>(`${API_ENDPOINTS.employees}/${id}`, { method: "DELETE" });
    }

    // Projects & Work is fully on the API: the backend removes allocations too.
    if (!USE_MOCK_DATA) return;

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
      ? withoutDeleted(await mock<ProjectsWorkData>(projectsWorkMock))
      : apiRequest<ProjectsWorkData>(API_ENDPOINTS.projectsWork),

  createWorkItem: (item: WorkItem) =>
    USE_MOCK_DATA
      ? mockWrite(item)
      : apiRequest<WorkItem>(API_ENDPOINTS.workItems, { method: "POST", body: item }),

  addAllocation: (allocation: EmployeeAllocation) =>
    USE_MOCK_DATA
      ? mockWrite(allocation)
      : apiRequest<EmployeeAllocation>(API_ENDPOINTS.allocations, {
          method: "POST",
          body: allocation,
        }),

  updateAllocation: (
    employeeId: number,
    workItemId: number,
    changes: Partial<Pick<EmployeeAllocation, "dailyHours" | "allocation" | "billingStatus">>
  ) =>
    USE_MOCK_DATA
      ? mockWrite(undefined)
      : apiRequest<void>(
          `${API_ENDPOINTS.allocations}/${workItemId}/${employeeId}`,
          { method: "PATCH", body: changes }
        ),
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
    const weekly = readJson<boolean | null>(WEEKLY_ENABLED_KEY, null);
    if (weekly !== null) data.weeklyRequest.enabled = weekly;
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
    };
    writeJson(MANAGER_REQUESTS_KEY, [
      request,
      ...readJson<ManagerRequest[]>(MANAGER_REQUESTS_KEY, []),
    ]);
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
    writeJson(WEEKLY_ENABLED_KEY, enabled);
    const data = await managerRequestsService.getAll();
    return data.weeklyRequest;
  },
};

export const myTeamService = {
  /** Mock: the Team Leader's projects with edits saved in this browser. */
  getProjects: async (teamLeaderEmail: string) => {
    const email = normalizeEmail(teamLeaderEmail);

    if (!USE_MOCK_DATA) {
      return apiRequest<TeamUpdateProject[]>(
        `${API_ENDPOINTS.myTeamProjects}?email=${encodeURIComponent(email)}`
      );
    }

    const projects = (await mock<TeamUpdateProject[]>(myTeamUpdateMock)).filter(
      (project) => normalizeEmail(project.teamLeaderEmail) === email
    );
    const saved = readJson<TeamUpdateProject[]>(myTeamKey(email), []).filter(
      (project) => normalizeEmail(project.teamLeaderEmail) === email
    );
    const savedIds = new Set(saved.map((project) => project.projectId));
    const deleted = deletedEmployeeIds();
    return [...saved, ...projects.filter((p) => !savedIds.has(p.projectId))].map(
      (project) => ({
        ...project,
        employees: project.employees.filter((employee) => !deleted.has(employee.id)),
      })
    );
  },

  /** PUT /team-leader/projects/{projectId} */
  saveProject: async (teamLeaderEmail: string, project: TeamUpdateProject) => {
    if (!USE_MOCK_DATA) {
      return apiRequest<TeamUpdateProject>(
        `${API_ENDPOINTS.myTeamProjects}/${project.projectId}`,
        { method: "PUT", body: project }
      );
    }
    const email = normalizeEmail(teamLeaderEmail);
    const current = await myTeamService.getProjects(email);
    writeJson(
      myTeamKey(email),
      current.map((item) => (item.projectId === project.projectId ? project : item))
    );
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
    const enabled =
      readJson<boolean | null>(WEEKLY_ENABLED_KEY, null) ?? data.weeklyRequest.enabled;
    const before = readJson<WeeklyRequest[]>(WEEKLY_REQUESTS_KEY, []);
    const result = runWeeklyCycle(
      before,
      data.teamLeaders.map((leader) => ({ name: leader.name, email: leader.email })),
      now,
      enabled
    );

    if (result.sent.length === 0 && result.closed.length === 0) return result;
    saveWeeklyRequests(result.requests);

    result.sent.forEach((request) =>
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: request.teamLeaderEmail,
        title: "New Weekly Request",
        message: `Please submit your weekly update for ${formatWeek(request)} by ${formatShortDate(request.deadline)}.`,
        link: "/teamleader/requests",
      })
    );
    if (result.sent.length > 0) {
      addNotification({
        recipientRole: "Manager",
        recipientEmail: "manager",
        title: "Weekly Request Sent",
        message: `This week's request (${formatWeek(result.sent[0])}) was sent to ${result.sent.length} Team Leader${result.sent.length > 1 ? "s" : ""}.`,
        link: "/manager/requests",
      });
    }
    result.closed.forEach((request) => {
      addNotification({
        recipientRole: "TeamLeader",
        recipientEmail: request.teamLeaderEmail,
        title: "Weekly Request Closed",
        message: `Your weekly request for ${formatWeek(request)} was closed: ${request.closureReason}.`,
        link: "/teamleader/requests",
      });
      addNotification({
        recipientRole: "Manager",
        recipientEmail: "manager",
        title: "Weekly Request Closed",
        message: `${request.teamLeaderName}'s weekly request for ${formatWeek(request)} was closed: ${request.closureReason}.`,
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

    addNotification({
      recipientRole: "Manager",
      recipientEmail: "manager",
      title: updated.revision > 1 ? "Weekly Request Resubmitted" : "Weekly Request Submitted",
      message: `${updated.teamLeaderName} ${updated.revision > 1 ? `resubmitted (revision ${updated.revision})` : "submitted"} the weekly update for ${formatWeek(updated)}. Please review it.`,
      link: "/manager/requests",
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

    addNotification({
      recipientRole: "TeamLeader",
      recipientEmail: updated.teamLeaderEmail,
      title: decision === "Approved" ? "Weekly Request Approved" : "Weekly Changes Requested",
      message:
        decision === "Approved"
          ? `Your weekly update for ${formatWeek(updated)} was approved.`
          : `Changes requested for ${formatWeek(updated)}: ${updated.managerComment}. Please update and resubmit by ${formatShortDate(updated.deadline)}.`,
      link: "/teamleader/requests",
    });
    return updated;
  },
};

export type { WeeklyDetails, WeeklyRequest };
export type { AppNotification, BillingStatus, TeamLeaderSubmission };
