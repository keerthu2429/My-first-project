// Builds the "Team Allocation & Utilization Report" from the app's live data
// (Projects & Work allocations, Resource Directory, Team Leader updates).
// The PDF and Excel exports both render this one structure.

import {
  DEFAULT_SETTINGS,
  type ReportSection,
  type ReportSectionId,
} from "../settings";
import type {
  DirectoryEmployee,
  EmployeeAllocation,
  ProjectsWorkData,
  TeamUpdateEmployee,
  TeamUpdateProject,
  WorkItem,
} from "../api/types";

export type ReportSource = {
  projects: ProjectsWorkData;
  directory: DirectoryEmployee[];
  teamProjects: TeamUpdateProject[];
};

export type RosterRow = {
  empId: string;
  name: string;
  designation: string;
  utilization: number;
  skills: string;
  python: string;
  remarks: string;
};

export type TrainingRow = {
  empId: string;
  name: string;
  trainingStatus: string;
  freeCapacity: number;
};

export type MemberRow = {
  empId: string;
  name: string;
  responsibility: string;
  utilization: number;
};

/** One client project or pre-sales opportunity with its team. */
export type ReportProject = {
  id: number;
  name: string;
  type: string;
  purpose: string;
  approvedBilling: number;
  billingFte: number;
  supportFte: number;
  traineeFte: number;
  totalFte: number;
  resources: number;
  members: MemberRow[];
};

export type TeamReport = {
  title: string;
  subtitle: string;
  /** From Settings: shown in the report footer. */
  organisationName: string;
  /** Sections to include, in order, with their titles (from Settings). */
  sections: { id: ReportSectionId; name: string }[];
  date: Date;
  roster: RosterRow[];
  trainingPool: TrainingRow[];
  client: {
    projects: ReportProject[];
    approvedBilling: number;
    billingFte: number;
    supportFte: number;
    traineeFte: number;
    totalFte: number;
    /** Distinct people working on client projects. */
    headcount: number;
  };
  presales: {
    projects: ReportProject[];
    approvedBilling: number;
    trainedFte: number;
    traineeFte: number;
    totalFte: number;
  };
};

const CLIENT_TYPES = new Set(["Project", "Support"]);
const PRESALES_TYPES = new Set(["POC", "Pre-Sales", "R&D"]);

const isTrainee = (designation = "") => /trainee/i.test(designation);
const fte = (allocation: number) => allocation / 100;
const round = (value: number) => Math.round(value * 100) / 100;
const empCode = (id: number) => `EMP${String(id).padStart(3, "0")}`;

export type ReportOptions = {
  organisationName: string;
  reportSections: ReportSection[];
};

/** Title of a section, or null when it is switched off in Settings. */
export const sectionTitle = (report: TeamReport, id: ReportSectionId) =>
  report.sections.find((section) => section.id === id)?.name ?? null;

export function buildTeamReport(
  source: ReportSource,
  date: Date,
  options: ReportOptions = DEFAULT_SETTINGS
): TeamReport {
  const { projects, directory, teamProjects } = source;
  const workItems = new Map(projects.workItems.map((item) => [item.id, item]));
  const directoryById = new Map(directory.map((employee) => [employee.id, employee]));

  // Team Leader details (role, skills, Python) per employee and per project.
  const updateByEmployee = new Map<number, TeamUpdateEmployee>();
  const updateByProjectEmployee = new Map<string, TeamUpdateEmployee>();
  teamProjects.forEach((project) =>
    project.employees.forEach((employee) => {
      if (!updateByEmployee.has(employee.id)) updateByEmployee.set(employee.id, employee);
      updateByProjectEmployee.set(`${project.projectId}:${employee.id}`, employee);
    })
  );
  const teamProjectById = new Map(teamProjects.map((project) => [project.projectId, project]));

  const allocationsOf = (employeeId: number) =>
    projects.employees.filter(
      (item) => item.id === employeeId && workItems.has(item.workItemId) && item.allocation > 0
    );

  // Everyone in the directory, plus anyone allocated but not listed there.
  const people = new Map<number, { id: number; name: string; designation: string }>();
  directory.forEach((employee) =>
    people.set(employee.id, { id: employee.id, name: employee.name, designation: employee.designation })
  );
  projects.employees.forEach((allocation) => {
    if (!people.has(allocation.id)) {
      people.set(allocation.id, {
        id: allocation.id,
        name: allocation.name,
        designation: allocation.designation ?? "",
      });
    }
  });

  const empIdOf = (id: number) => directoryById.get(id)?.employeeId || empCode(id);
  const designationOf = (id: number) =>
    people.get(id)?.designation || updateByEmployee.get(id)?.designation || "";

  /* ---- 01 Full roster ---- */
  const roster: RosterRow[] = [...people.values()].map((person) => {
    const allocations = allocationsOf(person.id);
    const utilization = Math.round(allocations.reduce((total, item) => total + item.allocation, 0));
    const update = updateByEmployee.get(person.id);
    const skills = update?.skillSet?.length
      ? update.skillSet.join(", ")
      : directoryById.get(person.id)?.skill ?? "";
    const workNames = [...new Set(allocations.map((item) => workItems.get(item.workItemId)!.name))];
    const status =
      allocations.length === 0
        ? "available for allocation"
        : utilization >= 100
          ? "fully allocated"
          : "available capacity";

    return {
      empId: empIdOf(person.id),
      name: person.name,
      designation: person.designation,
      utilization,
      skills,
      python: update?.pythonKnowledge || "-",
      remarks: update?.remarks?.trim() || [workNames.join(" / "), status].filter(Boolean).join(" — "),
    };
  });

  /* ---- 02 Training pool & available capacity ---- */
  const trainingPool: TrainingRow[] = [...people.values()]
    .map((person) => {
      const allocations = allocationsOf(person.id);
      const utilization = allocations.reduce((total, item) => total + item.allocation, 0);
      const learning = allocations
        .map((item) => workItems.get(item.workItemId)!)
        .filter((item) => item.type === "Learning");
      return { person, utilization, learning };
    })
    .filter(({ utilization, learning }) => utilization < 100 || learning.length > 0)
    .map(({ person, utilization, learning }) => ({
      empId: empIdOf(person.id),
      name: person.name,
      trainingStatus: learning.length
        ? `Undergoing ${learning.map((item) => item.name).join(", ")} during available capacity`
        : "Available for project work",
      freeCapacity: Math.max(0, Math.round(100 - utilization)),
    }));

  /* ---- 03 / 04 Project teams ---- */
  const buildProject = (item: WorkItem): ReportProject => {
    const allocations = projects.employees.filter((allocation) => allocation.workItemId === item.id);
    let billingFte = 0;
    let supportFte = 0;
    let traineeFte = 0;

    allocations.forEach((allocation: EmployeeAllocation) => {
      const value = fte(allocation.allocation);
      if (allocation.billingStatus === "Billable") billingFte += value;
      else if (isTrainee(allocation.designation ?? designationOf(allocation.id))) traineeFte += value;
      else supportFte += value;
    });

    const teamProject = teamProjectById.get(item.id);
    const members: MemberRow[] = allocations.map((allocation) => {
      const update = updateByProjectEmployee.get(`${item.id}:${allocation.id}`);
      const role = update?.role?.trim();
      const responsibility = update?.responsibility?.trim();
      return {
        empId: empIdOf(allocation.id),
        name: allocation.name,
        responsibility:
          [role, responsibility].filter(Boolean).join(" — ") ||
          allocation.designation ||
          designationOf(allocation.id),
        utilization: Math.round(allocation.allocation),
      };
    });

    return {
      id: item.id,
      name: item.name,
      type: item.type,
      purpose: teamProject?.overallRemarks?.trim() || item.description,
      approvedBilling: round(teamProject?.approvedBillingFTE ?? 0),
      billingFte: round(billingFte),
      supportFte: round(supportFte),
      traineeFte: round(traineeFte),
      totalFte: round(billingFte + supportFte + traineeFte),
      resources: new Set(allocations.map((allocation) => allocation.id)).size,
      members,
    };
  };

  const activeItems = projects.workItems.filter((item) =>
    projects.employees.some((allocation) => allocation.workItemId === item.id)
  );

  const clientProjects = activeItems
    .filter((item) => item.billingCategory !== "Non-Billing" && CLIENT_TYPES.has(item.type))
    .map(buildProject);
  const presalesProjects = activeItems.filter((item) => PRESALES_TYPES.has(item.type)).map(buildProject);

  const sum = (list: ReportProject[], key: keyof ReportProject) =>
    round(list.reduce((total, project) => total + (project[key] as number), 0));

  const clientIds = new Set(clientProjects.map((project) => project.id));
  const clientHeadcount = new Set(
    projects.employees
      .filter((allocation) => clientIds.has(allocation.workItemId))
      .map((allocation) => allocation.id)
  ).size;

  return {
    title: "Team Allocation & Utilization Report",
    subtitle: "Prepared for Delivery Leadership Review",
    organisationName: options.organisationName,
    sections: options.reportSections
      .filter((section) => section.isActive)
      .map(({ id, name }) => ({ id, name })),
    date,
    roster,
    trainingPool,
    client: {
      projects: clientProjects,
      approvedBilling: sum(clientProjects, "approvedBilling"),
      billingFte: sum(clientProjects, "billingFte"),
      supportFte: sum(clientProjects, "supportFte"),
      traineeFte: sum(clientProjects, "traineeFte"),
      totalFte: sum(clientProjects, "totalFte"),
      headcount: clientHeadcount,
    },
    presales: {
      projects: presalesProjects,
      approvedBilling: sum(presalesProjects, "approvedBilling"),
      trainedFte: round(sum(presalesProjects, "billingFte") + sum(presalesProjects, "supportFte")),
      traineeFte: sum(presalesProjects, "traineeFte"),
      totalFte: sum(presalesProjects, "totalFte"),
    },
  };
}

/** "1.5", "10", "0.25" */
export const formatFte = (value: number) =>
  Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);

export const formatReportDate = (date: Date) =>
  date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });

/** Header line used on every team slide. */
export const teamLine = (project: ReportProject) => {
  const hasTrainee = project.traineeFte > 0;
  return `Team & Utilization: ${project.resources} Resource${project.resources === 1 ? "" : "s"} | ${formatFte(
    project.totalFte
  )} FTE Allocated${hasTrainee ? ", including Trainee Resources" : ""}`;
};
