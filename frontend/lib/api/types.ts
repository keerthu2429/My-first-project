import type { RequestEvent, RequestStatus } from "../requestStatus";
import type { RequestFrequency, Weekday } from "../weeklyRequests";
// Shared data contracts. The mock JSON in /data and the future backend API
// must both return exactly these shapes. See docs/Employee_Utilization_System_Project_Documentation.docx (section 10).

export type BillingCategory = "Billing" | "Non-Billing";
export type BillingStatus = "Billable" | "Non-Billable";
export type ISODate = string; // "YYYY-MM-DD"

/* ---------- Projects & Work ---------- */

export type WorkType = {
  id: number;
  name: string;
  /** Which category the type appears under. */
  category: BillingCategory | "Both";
  isActive: boolean;
};

export type TeamLeader = {
  id: number;
  name: string;
  email: string;
};

export type WorkItem = {
  id: number;
  name: string;
  type: string; // WorkType.name
  billingCategory?: BillingCategory;
  teamLeaderName: string; // TeamLeader.name, or "Manager"
  description: string;
  peopleCount: number;
};

/** One employee's allocation to one work item. */
export type EmployeeAllocation = {
  id: number; // employee id (EMP code = "EMP" + id padded to 3)
  name: string;
  teamLeader: string;
  workItemId: number;
  designation?: string;
  reportsToEmployeeId?: number | null;
  allocation: number; // percent of an 8h day
  dailyHours?: number;
  billingStatus: BillingStatus;
};

export type ProjectsWorkData = {
  workTypes: WorkType[];
  teamLeaders: TeamLeader[];
  workItems: WorkItem[];
  employees: EmployeeAllocation[];
};

/* ---------- Dashboard ---------- */

export type CountItem = { title: string; count: number };

export type DashboardSummary = {
  headcount: (CountItem & { key: string })[];
  utilization: (CountItem & { key: string; percentage: number })[];
  workTypes: CountItem[];
  designations: CountItem[];
};

/* ---------- Resource Directory ---------- */

export type DirectoryEmployee = {
  id: number;
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  currentWork: string;
  resourceType: BillingStatus;
  skill: string;
  /** Team Leader view: this team's share only. Manager view: all work. */
  utilization: number;
  /**
   * Team Leader view only: the employee's utilization across all teams, sent
   * when they also work for another Team Leader.
   */
  totalUtilization?: number;
};

/* ---------- Manager Requests ---------- */

export type ManagerRequestsData = {
  /** Automatic request schedule set by the Reporting Manager. */
  weeklyRequest: {
    enabled: boolean;
    frequency: RequestFrequency;
    /** Days the requests are sent (Daily, Weekly, Twice a week). */
    sendDays: Weekday[];
    /** Monthly: day of the month the request is sent (1 to 28). */
    monthDay: number;
    /** Days after the send day that Team Leaders have to submit. */
    deadlineDays: number;
    /** Reminder to Team Leaders on the deadline day. */
    dueReminder?: boolean;
    recipients: string;
    lastSent: ISODate;
    nextScheduled: ISODate;
  };
  teamLeaders: {
    id: number;
    name: string;
    email: string;
    projects: string; // comma-separated work item names
    lastUpdated: ISODate | "Not updated";
    status: string;
  }[];
  requestHistory: ManagerRequest[];
  /** The Reporting Manager (shown to Team Leaders as the requester). */
  manager?: { name: string; email: string };
};

export type ManagerRequest = {
  id: number;
  type: string;
  month: string;
  year: string;
  recipients: string; // names joined with ", "
  recipientEmails?: string[];
  deadline: ISODate;
  status: string;
  message?: string;
  /** When the request was sent (ISO timestamp). */
  sentAt?: string;
};

/** Body of POST /requests. */
export type NewRequestInput = {
  type: string;
  month: string;
  year: string;
  recipientNames: string[];
  recipientEmails: string[];
  deadline: ISODate;
  message: string;
};

/** One row of GET /team-leader/requests. */
export type TeamLeaderRequest = {
  id: number;
  /** Report name the Manager gave the request (ManagerRequest.type). */
  reportName?: string;
  month: string;
  year?: string;
  deadline: ISODate;
  manager: string;
  message: string;
  status: RequestStatus;
  revision?: number;
  /** Latest comment from the Reporting Manager's review. */
  managerComment: string;
  /** Request sent, submissions and reviews, oldest first. */
  history: RequestEvent[];
  recipientEmails?: string[];
  projects: { id: number; name: string; completed: number; total: number }[];
};

/** Body of POST /employees. */
export type NewEmployeeInput = {
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  skill: string;
  /* Profile details */
  dateOfBirth: ISODate;
  personalEmail: string;
  phone: string;
  emergencyPhone: string;
  address: string;
  dateOfJoining: ISODate;
  totalExperienceYears: number;
  skills: string[];
};

/* ---------- Team Leader: My Team Update ---------- */

export type TeamUpdateEmployee = {
  id: number;
  employeeId: string;
  name: string;
  designation: string;
  utilization: number;
  dailyHours: number;
  resourceType: BillingStatus;
  skillSet: string[];
  pythonKnowledge: string;
  role: string;
  responsibility: string;
  remarks: string;
  /** Required when a Billable employee works under 8 hours. */
  hoursReason?: string;
  /** Most hours this employee can work on this project (8 minus their other work). */
  availableHours?: number;
  status: string;
  checklist: Record<string, boolean>;
};

export type TeamUpdateProject = {
  projectId: number; // WorkItem.id
  projectName: string;
  teamLeaderEmail: string;
  approvedBillingFTE: number;
  overallRemarks: string;
  employees: TeamUpdateEmployee[];
};

/* ---------- Employee Profile ---------- */

/** HR details beyond the directory record (sample data in employeeProfilesData.json). */
export type EmployeeProfileDetails = {
  id: number; // DirectoryEmployee.id
  personal: {
    dateOfBirth: ISODate;
    gender: string;
    bloodGroup: string;
    maritalStatus: string;
    nationality: string;
    personalEmail: string;
    phone: string;
    address: string;
    emergencyContact: { name: string; relationship: string; phone: string };
  };
  employment: {
    dateOfJoining: ISODate;
    employmentType: string;
    status: string;
    workLocation: string;
    workMode: string;
    shift: string;
    probationEndDate: ISODate;
    totalExperienceYears: number;
    noticePeriodDays: number;
  };
  skills: string[];
  certifications: { name: string; issuer: string; year: string }[];
  education: { degree: string; institution: string; year: string }[];
};

/** Response of GET /employees/{id}/profile. */
export type EmployeeProfile = {
  employee: DirectoryEmployee;
  /** null when HR details have not been entered yet. */
  details: EmployeeProfileDetails | null;
  teamLeader: string;
  allocations: (EmployeeAllocation & { workItemName: string })[];
};
