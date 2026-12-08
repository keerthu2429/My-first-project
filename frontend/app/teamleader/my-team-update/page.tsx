
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  myTeamService,
  submissionsService,
  teamLeaderRequestsService,
  weeklyRequestsService,
  type WeeklyRequest,
} from "../../../lib/api/services";
import { formatTimestamp, formatWeekRange, weeklyStatus } from "../../components/WeeklyRequestParts";
import type { TeamLeaderRequest, TeamUpdateProject } from "../../../lib/api/types";
import { formatDate } from "../../../lib/format";
import {
  REQUEST_STATUS_STYLES,
  isOpenForTeamLeader,
  requestStatus,
  type RequestStatus,
} from "../../../lib/requestStatus";
import TeamLeaderHeader from "../components/TeamLeaderHeader";
import TeamLeaderSidebar from "../components/TeamLeaderSidebar";

type Employee = {
  id: number;
  employeeId: string;
  name: string;
  designation: string;
  utilization: number;
  dailyHours: number;
  hoursReason: string;
  resourceType: "Billable" | "Non-Billable";
  skillSet: string[];
  pythonKnowledge: string;
  role: string;
  responsibility: string;
  remarks: string;
  status: string;
  checklist: Record<string, boolean>;
};

type Project = {
  projectId: number;
  projectName: string;
  teamLeaderEmail: string;
  approvedBillingFTE: number;
  overallRemarks: string;
  employees: Employee[];
};

// JSON contains different checklist keys for Billable and Non-Billable employees.

const designationOptions = [
  "Associate Technical Architect",
  "Technical Architect",
  "Technical Analyst",
  "Senior Software Engineer",
  "Software Engineer",
  "Program Analyst",
  "Program Analyst Trainee",
  "Technical Lead",
  "Team Leader",
  "Senior Developer",
  "Developer",
  "Junior Developer",
  "Trainee",
];

const skillOptions = [
  "GenAI",
  "Claude",
  "Python",
  ".NET",
  "React",
  "Next.js",
  "RPA",
  "Power Platform",
  "Azure",
  "Power Apps",
  "Power Automate",
  "UiPath",
  "Logic Apps",
];

const billableChecklist = [
  { key: "projectDetails", label: "Project / Client details updated" },
  { key: "responsibilities", label: "Assigned responsibilities updated" },
  { key: "timesheet", label: "Timesheet updated" },
  { key: "billableHours", label: "Billable hours confirmed" },
  { key: "workProgress", label: "Work progress / deliverables updated" },
  { key: "clientApproval", label: "Client / project approval status confirmed" },
];

const nonBillableChecklist = [
  { key: "activityType", label: "Activity type updated" },
  { key: "learningDetails", label: "Learning / training details updated" },
  { key: "skillsUpdated", label: "Skills acquired or improved updated" },
  { key: "rndProgress", label: "R&D progress updated (if applicable)" },
  { key: "trainingStatus", label: "Training completion status updated" },
  { key: "benchAvailability", label: "Bench availability updated (if applicable)" },
  { key: "shadowingDetails", label: "Shadowing / knowledge-sharing details updated" },
];


export default function MyTeamUpdatePage() {
  const router = useRouter();
  // Set when opened from a Manager request (?requestId=).
  const [activeRequest, setActiveRequest] = useState<TeamLeaderRequest | null>(null);
  // Set when opened from a weekly request (?weeklyId=).
  const [weeklyRequest, setWeeklyRequest] = useState<WeeklyRequest | null>(null);
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [userName, setUserName] = useState("Team Leader");
  const [userEmail, setUserEmail] = useState("");
  const [loading, setLoading] = useState(true);

  const [selectedProject, setSelectedProject] = useState<number | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [draftEmployee, setDraftEmployee] = useState<Employee | null>(null);

  const [message, setMessage] = useState("");

  // Load only the projects assigned to the logged-in Team Leader
  // (from the data service), then apply edits saved in this browser.
  useEffect(() => {
    let cancelled = false;

    async function load() {
      let email = "";
      let name = "Team Leader";

      try {
        const user = JSON.parse(localStorage.getItem("user") || "{}");
        email = user.email?.trim().toLowerCase() || "";
        name = user.name || name;
      } catch {
        email = "";
      }

      let nextProjects: Project[] = [];

      if (email) {
        try {
          nextProjects = (await myTeamService.getProjects(email)) as unknown as Project[];
        } catch (error) {
          console.error("Unable to load team projects:", error);
        }

        try {
          const savedData = localStorage.getItem(`myTeamUpdate_v3_${email}`);
          if (savedData) {
            const savedProjects = (JSON.parse(savedData) as Project[]).filter(
              (project) =>
                project.teamLeaderEmail.trim().toLowerCase() === email
            );
            if (savedProjects.length > 0) nextProjects = savedProjects;
          }
        } catch {
          // Ignore unreadable saved data and keep the service data.
        }
      }

      // Opened from a request: load it so the update can be submitted against it.
      let request: TeamLeaderRequest | null = null;
      const requestId = Number(new URLSearchParams(window.location.search).get("requestId"));
      if (email && requestId) {
        try {
          request =
            (await teamLeaderRequestsService.list(email)).find((item) => item.id === requestId) ??
            null;
          if (!request && !cancelled) setRequestError("This request was not found or is not assigned to you.");
        } catch (error) {
          console.error("Unable to load the request:", error);
        }
      }

      let weekly: WeeklyRequest | null = null;
      const weeklyId = new URLSearchParams(window.location.search).get("weeklyId");
      if (email && weeklyId) {
        try {
          weekly =
            (await weeklyRequestsService.list(email)).find((item) => item.id === weeklyId) ?? null;
          if (!weekly && !cancelled) setRequestError("This weekly request was not found or is not assigned to you.");
        } catch (error) {
          console.error("Unable to load the weekly request:", error);
        }
      }

      if (cancelled) return;
      setActiveRequest(request);
      setWeeklyRequest(weekly);
      setUserName(name);
      setUserEmail(email);
      setProjects(nextProjects);
      setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  // Save changes to browser storage whenever project data changes.
  useEffect(() => {
    if (!loading && userEmail) {
      localStorage.setItem(
        `myTeamUpdate_v3_${userEmail}`,
        JSON.stringify(projects)
      );
    }
  }, [projects, userEmail, loading]);

  const updateProjectRemarks = (projectId: number, remarks: string) => {
    setProjects((previous) =>
      previous.map((project) =>
        project.projectId === projectId
          ? { ...project, overallRemarks: remarks }
          : project
      )
    );
  };

  const openEditModal = (projectId: number, employee: Employee) => {
    setSelectedProject(projectId);
    setSelectedEmployee(employee);

    setDraftEmployee({
      ...employee,
      hoursReason: employee.hoursReason || "",
      skillSet: [...(employee.skillSet || [])],
      checklist: { ...(employee.checklist || {}) },
    });

    setMessage("");
  };

  const closeEditModal = () => {
    setSelectedProject(null);
    setSelectedEmployee(null);
    setDraftEmployee(null);
    setMessage("");
  };

  const updateDraft = (field: keyof Employee, value: unknown) => {
    if (!draftEmployee) return;

    setDraftEmployee({
      ...draftEmployee,
      [field]: value,
    });
  };

  // For Billable employees, utilization is calculated from the standard 8-hour day.
  const updateDailyHours = (value: number) => {
    if (!draftEmployee) return;

    const calculatedUtilization = Math.round((value / 8) * 100);

    setDraftEmployee({
      ...draftEmployee,
      dailyHours: value,
      ...(draftEmployee.resourceType === "Billable"
        ? { utilization: calculatedUtilization }
        : {}),
    });
  };

  const updateBillingStatus = (value: Employee["resourceType"]) => {
    if (!draftEmployee) return;

    setDraftEmployee({
      ...draftEmployee,
      resourceType: value,
      ...(value === "Billable"
        ? { utilization: Math.round((draftEmployee.dailyHours / 8) * 100) }
        : {}),
    });
  };

  const toggleSkill = (skill: string) => {
    if (!draftEmployee) return;

    const currentSkills = draftEmployee.skillSet || [];

    const updatedSkills = currentSkills.includes(skill)
      ? currentSkills.filter((item) => item !== skill)
      : [...currentSkills, skill];

    updateDraft("skillSet", updatedSkills);
  };

  const toggleChecklist = (key: string, checked: boolean) => {
    if (!draftEmployee) return;

    updateDraft("checklist", {
      ...draftEmployee.checklist,
      [key]: checked,
    });
  };

  const saveEmployee = () => {
    if (!draftEmployee || selectedProject === null) return;

    if (
      !Number.isFinite(draftEmployee.utilization) ||
      draftEmployee.utilization < 0 ||
      draftEmployee.utilization > 200
    ) {
      setMessage("Utilization must be between 0 and 200.");
      return;
    }

    if (
      !Number.isFinite(draftEmployee.dailyHours) ||
      draftEmployee.dailyHours < 0 ||
      draftEmployee.dailyHours > 8
    ) {
      setMessage("Daily working hours must be between 0 and 8.");
      return;
    }

    if (
      draftEmployee.resourceType === "Billable" &&
      draftEmployee.dailyHours < 8 &&
      !(draftEmployee.hoursReason ?? "").trim()
    ) {
      setMessage("Please enter a reason for working less than 8 hours.");
      return;
    }

    // Always save the calculated value for Billable employees.
    const employeeToSave: Employee = {
      ...draftEmployee,
      utilization:
        draftEmployee.resourceType === "Billable"
          ? Math.round((draftEmployee.dailyHours / 8) * 100)
          : draftEmployee.utilization,
    };

    setProjects((previous) =>
      previous.map((project) => {
        if (project.projectId !== selectedProject) return project;

        return {
          ...project,
          employees: project.employees.map((employee) =>
            employee.id === draftEmployee.id
              ? { ...employeeToSave }
              : employee
          ),
        };
      })
    );

    closeEditModal();
  };

  const submitProject = (projectId: number) => {
    const project = projects.find(
      (item) => item.projectId === projectId
    );

    if (!project) return;

    setProjects((previous) =>
      previous.map((item) =>
        item.projectId === projectId
          ? {
              ...item,
              employees: item.employees.map((employee) => ({
                ...employee,
                status: "Submitted",
              })),
            }
          : item
      )
    );
  };

  // What the page was opened for: a Manager request or a weekly request.
  const context = activeRequest
    ? {
        label: "Request from the Reporting Manager",
        title: activeRequest.reportName || `${activeRequest.month} ${activeRequest.year ?? ""} Report`,
        subtitle: `Requested by ${activeRequest.manager} · Deadline ${formatDate(activeRequest.deadline)}`,
        message: activeRequest.message,
        status: activeRequest.status as RequestStatus,
        comment: activeRequest.managerComment,
        revision: activeRequest.revision ?? 0,
        backHref: `/teamleader/requests?requestId=${activeRequest.id}`,
      }
    : weeklyRequest
      ? {
          label: "Weekly request",
          title: `Week ${formatWeekRange(weeklyRequest)}`,
          subtitle: `Received ${formatTimestamp(weeklyRequest.sentAt)} · Submit by end of ${
            formatWeekRange(weeklyRequest).split(" – ")[1]
          }`,
          message: "",
          status: weeklyStatus(weeklyRequest),
          comment: weeklyRequest.managerComment,
          revision: weeklyRequest.revision,
          backHref: "/teamleader/requests",
        }
      : null;

  const requestOpen = !!context && isOpenForTeamLeader(context.status);

  // Send the whole team update to the Reporting Manager for this request.
  const submitRequest = async () => {
    if (!context || !requestOpen || submittingRequest) return;

    setRequestError("");
    setRequestSuccess("");

    const allEmployees = projects.flatMap((project) => project.employees);
    if (allEmployees.length === 0) {
      setRequestError("There are no employees to submit.");
      return;
    }

    const missingReason = allEmployees.filter(
      (employee) =>
        employee.resourceType === "Billable" &&
        employee.dailyHours < 8 &&
        !(employee.hoursReason ?? "").trim()
    );
    if (missingReason.length > 0) {
      setRequestError(
        `Click Edit and add a reason for working less than 8 hours for: ${missingReason
          .map((employee) => employee.name)
          .join(", ")}.`
      );
      return;
    }

    const submittedProjects = projects.map((project) => ({
      ...project,
      employees: project.employees.map((employee) => ({ ...employee, status: "Submitted" })),
    }));

    setSubmittingRequest(true);
    try {
      if (activeRequest) {
        const submission = await submissionsService.submit({
          requestId: activeRequest.id,
          reportName: activeRequest.reportName,
          month: activeRequest.month,
          year: String(activeRequest.year ?? ""),
          teamLeaderName: userName,
          teamLeaderEmail: userEmail,
          projects: submittedProjects as unknown as TeamUpdateProject[],
        });
        setActiveRequest({
          ...activeRequest,
          status: requestStatus(submission.status, { revision: submission.revision }),
          revision: submission.revision,
          history: [...activeRequest.history, submission.history[submission.history.length - 1]],
        });
      } else if (weeklyRequest) {
        const updated = await weeklyRequestsService.submit(weeklyRequest.id, {
          teamSize: new Set(allEmployees.map((employee) => employee.id)).size,
          billableCount: new Set(
            allEmployees.filter((e) => e.resourceType === "Billable").map((e) => e.id)
          ).size,
          projectCount: projects.length,
          projects: submittedProjects,
        });
        setWeeklyRequest(updated);
      }

      setProjects(submittedProjects);
      setRequestSuccess(
        context.status === "Changes Requested"
          ? "Resubmitted to the Reporting Manager for review."
          : "Submitted to the Reporting Manager for review."
      );
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Unable to submit. Please try again.");
    } finally {
      setSubmittingRequest(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-600">
        Loading My Team Update...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <TeamLeaderHeader />

      <div className="flex">
        <TeamLeaderSidebar />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-800">
              My Team Update
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Welcome, {userName}. Update your assigned project employees.
            </p>
          </div>

          {context && (
            <section className="mb-6 rounded-xl border border-purple-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">
                    {context.label}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-gray-800">{context.title}</h2>
                  <p className="mt-1 text-sm text-gray-500">{context.subtitle}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${REQUEST_STATUS_STYLES[context.status]}`}
                >
                  {context.status}
                </span>
              </div>

              {context.message && (
                <p className="mt-3 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
                  {context.message}
                </p>
              )}
              {context.status === "Changes Requested" && (
                <div className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <p className="font-semibold">Changes requested by the Reporting Manager</p>
                  <p className="mt-1 whitespace-pre-wrap">{context.comment}</p>
                </div>
              )}
              {requestOpen ? (
                <p className="mt-3 text-sm text-gray-600">
                  {context.status === "Changes Requested"
                    ? "Update your employees as requested below, then resubmit."
                    : "Update your employees below, then submit to the Reporting Manager."}
                </p>
              ) : (
                <p
                  className={`mt-3 rounded-lg px-3 py-2 text-sm ${
                    context.status === "Approved"
                      ? "bg-green-50 text-green-700"
                      : context.status === "Not Submitted"
                        ? "bg-gray-100 text-gray-700"
                        : "bg-blue-50 text-blue-700"
                  }`}
                >
                  {context.status === "Approved"
                    ? "Approved by the Reporting Manager."
                    : context.status === "Not Submitted"
                      ? "Not submitted. The deadline for this request has passed."
                      : `${context.status}${context.revision > 1 ? ` (revision ${context.revision})` : ""}. Waiting for the Reporting Manager's review.`}
                </p>
              )}
              {requestSuccess && (
                <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
                  ✓ {requestSuccess}
                </p>
              )}
              {requestError && (
                <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{requestError}</p>
              )}

              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => router.push(context.backHref)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
                >
                  ← Back to Requests
                </button>
                {requestOpen && (
                  <button
                    type="button"
                    onClick={submitRequest}
                    disabled={submittingRequest}
                    className="rounded-lg bg-purple-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60"
                  >
                    {submittingRequest
                      ? "Submitting..."
                      : context.status === "Changes Requested"
                        ? "Resubmit to Reporting Manager"
                        : "Submit to Reporting Manager"}
                  </button>
                )}
              </div>
            </section>
          )}

          {!context && requestError && (
            <p className="mb-6 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{requestError}</p>
          )}

          {!userEmail ? (
            <div className="rounded-xl border bg-white p-8 text-center">
              <h2 className="font-semibold text-gray-800">
                Login information not found
              </h2>
              <p className="mt-2 text-sm text-gray-500">
                Please sign in again to view your assigned projects.
              </p>
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border bg-white p-8 text-center">
              <h2 className="font-semibold text-gray-800">
                No Records Found
              </h2>
              <p className="mt-2 text-sm text-gray-500">
                No projects are assigned to {userName}.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {projects.map((project) => {
                const isSubmitted =
                  project.employees.length > 0 &&
                  project.employees.every(
                    (employee) => employee.status === "Submitted"
                  );

                const totalEmployees = project.employees.length;

                // With a request open, editing follows the request status.
                const isLocked = context ? !requestOpen : isSubmitted;

                const averageUtilization =
                  totalEmployees > 0
                    ? Math.round(
                        project.employees.reduce(
                          (total, employee) =>
                            total + employee.utilization,
                          0
                        ) / totalEmployees
                      )
                    : 0;

                return (
                  <section
                    key={project.projectId}
                    className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="border-b border-gray-200 bg-purple-50 p-5">
                      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700">
                            Project
                          </p>
                          <h2 className="mt-1 text-xl font-bold text-gray-800">
                            {project.projectName}
                          </h2>
                          <p className="mt-1 text-sm text-gray-500">
                            Project ID: {project.projectId}
                          </p>
                        </div>

                        <span
                          className={`w-fit rounded-full px-4 py-2 text-sm font-semibold ${
                            isSubmitted
                              ? "bg-green-100 text-green-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {isSubmitted ? "Submitted" : "Update Pending"}
                        </span>
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs text-gray-500">
                            Total Employees
                          </p>
                          <p className="mt-1 text-xl font-bold text-gray-800">
                            {totalEmployees}
                          </p>
                        </div>

                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs text-gray-500">
                            Average Utilization
                          </p>
                          <p className="mt-1 text-xl font-bold text-gray-800">
                            {averageUtilization}%
                          </p>
                        </div>

                        <div className="rounded-lg bg-white p-3">
                          <p className="text-xs text-gray-500">
                            Approved Billing FTE
                          </p>
                          <p className="mt-1 text-xl font-bold text-gray-800">
                            {project.approvedBillingFTE}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-5">
                      <h3 className="mb-4 font-semibold text-gray-800">
                        Employee Details
                      </h3>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[1100px] text-left text-sm">
                          <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                            <tr>
                              <th className="px-4 py-3">Emp ID</th>
                              <th className="px-4 py-3">Name</th>
                              <th className="px-4 py-3">Designation</th>
                              <th className="px-4 py-3">Utilization</th>
                              <th className="px-4 py-3">Skill Set</th>
                              <th className="px-4 py-3">Python</th>
                              <th className="px-4 py-3">Billing</th>
                              <th className="px-4 py-3">Remarks</th>
                              <th className="px-4 py-3">Action</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-gray-100">
                            {project.employees.map((employee) => (
                              <tr
                                key={employee.id}
                                className="hover:bg-gray-50"
                              >
                                <td className="px-4 py-4 font-medium text-gray-700">
                                  {employee.employeeId}
                                </td>

                                <td className="px-4 py-4 font-semibold text-gray-800">
                                  {employee.name}
                                </td>

                                <td className="px-4 py-4 text-gray-600">
                                  {employee.designation}
                                </td>

                                <td className="px-4 py-4 font-semibold text-gray-700">
                                  {employee.utilization}%
                                </td>

                                <td className="max-w-[220px] px-4 py-4 text-gray-600">
                                  {employee.skillSet.join(", ")}
                                </td>

                                <td className="px-4 py-4 text-gray-600">
                                  {employee.pythonKnowledge}
                                </td>

                                <td className="px-4 py-4">
                                  <span
                                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                      employee.resourceType === "Billable"
                                        ? "bg-green-100 text-green-700"
                                        : "bg-orange-100 text-orange-700"
                                    }`}
                                  >
                                    {employee.resourceType}
                                  </span>
                                </td>

                                <td className="max-w-[200px] px-4 py-4 text-gray-600">
                                  {employee.remarks}
                                </td>

                                <td className="px-4 py-4">
                                  <button
                                    type="button"
                                    disabled={isLocked}
                                    onClick={() =>
                                      openEditModal(
                                        project.projectId,
                                        employee
                                      )
                                    }
                                    className="rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:cursor-not-allowed disabled:bg-gray-400"
                                  >
                                    Edit
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-6">
                        <label className="mb-2 block text-sm font-semibold text-gray-700">
                          Overall Project Remarks
                        </label>

                        <textarea
                          rows={3}
                          value={project.overallRemarks}
                          onChange={(event) =>
                            updateProjectRemarks(
                              project.projectId,
                              event.target.value
                            )
                          }
                          placeholder="Enter overall project remarks..."
                          disabled={isLocked}
                          className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-100 disabled:bg-gray-100"
                        />
                      </div>

                      {!context && (
                      <div className="mt-5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => submitProject(project.projectId)}
                          disabled={isSubmitted || totalEmployees === 0}
                          className="rounded-lg bg-purple-700 px-6 py-3 text-sm font-semibold text-white hover:bg-purple-800 disabled:cursor-not-allowed disabled:bg-green-600"
                        >
                          {isSubmitted
                            ? "Submitted to Manager"
                            : "Submit to Manager"}
                        </button>
                      </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Edit Employee Modal */}
      {draftEmployee && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  Edit Employee Details
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Update {selectedEmployee.name}&apos;s monthly information.
                </p>
              </div>

              <button
                type="button"
                onClick={closeEditModal}
                className="text-2xl text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-5">
              {message && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {message}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Employee ID
                  </label>
                  <input
                    value={draftEmployee.employeeId}
                    readOnly
                    className="w-full rounded-lg border bg-gray-100 p-2.5 text-sm text-gray-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Employee Name
                  </label>
                  <input
                    value={draftEmployee.name}
                    readOnly
                    className="w-full rounded-lg border bg-gray-100 p-2.5 text-sm text-gray-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Designation
                  </label>
                  <select
                    value={draftEmployee.designation}
                    onChange={(event) =>
                      updateDraft("designation", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600"
                  >
                    {designationOptions.map((designation) => (
                      <option key={designation} value={designation}>
                        {designation}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Utilization (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    value={draftEmployee.utilization}
                    readOnly={draftEmployee.resourceType === "Billable"}
                    onChange={(event) =>
                      updateDraft("utilization", Number(event.target.value))
                    }
                    className={`w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600 ${
                      draftEmployee.resourceType === "Billable"
                        ? "cursor-not-allowed bg-gray-100 text-gray-600"
                        : ""
                    }`}
                  />
                  {draftEmployee.resourceType === "Billable" && (
                    <p className="mt-1 text-xs text-gray-500">
                      Automatically calculated: (Daily Hours ÷ 8) × 100
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Daily Working Hours
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="8"
                    step="0.5"
                    value={draftEmployee.dailyHours}
                    onChange={(event) =>
                      updateDailyHours(Number(event.target.value))
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Standard working hours: 8 hours per day.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Python Knowledge
                  </label>
                  <select
                    value={draftEmployee.pythonKnowledge}
                    onChange={(event) =>
                      updateDraft("pythonKnowledge", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600"
                  >
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                    <option value="Ready to learn">Ready to learn</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Billing Status
                  </label>
                  <select
                    value={draftEmployee.resourceType}
                    onChange={(event) =>
                      updateBillingStatus(
                        event.target.value as Employee["resourceType"]
                      )
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600"
                  >
                    <option value="Billable">Billable</option>
                    <option value="Non-Billable">Non-Billable</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Role
                  </label>
                  <input
                    value={draftEmployee.role}
                    onChange={(event) =>
                      updateDraft("role", event.target.value)
                    }
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              {draftEmployee.resourceType === "Billable" &&
                draftEmployee.dailyHours < 8 && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Reason for Less Than 8 Hours <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={draftEmployee.hoursReason}
                      onChange={(event) =>
                        updateDraft("hoursReason", event.target.value)
                      }
                      placeholder="Explain why this employee is allocated less than 8 hours per day..."
                      className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600"
                    />
                    <p className="mt-1 text-xs text-amber-700">
                      A reason is required because daily working hours are below 8.
                    </p>
                  </div>
                )}

              {/* Multiple Skill Selection */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">
                  Skill Set
                </label>

                <div className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-3">
                  {skillOptions.map((skill) => (
                    <label
                      key={skill}
                      className="flex cursor-pointer items-center gap-2 text-sm text-gray-700"
                    >
                      <input
                        type="checkbox"
                        checked={draftEmployee.skillSet.includes(skill)}
                        onChange={() => toggleSkill(skill)}
                        className="h-4 w-4 accent-purple-700"
                      />
                      {skill}
                    </label>
                  ))}
                </div>
              </div>

              {/* Dynamic Billing Checklist */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-700">
                  {draftEmployee.resourceType} Checklist
                </label>

                <div className="space-y-3 rounded-lg border border-gray-200 p-4">
                  {(draftEmployee.resourceType === "Billable"
                    ? billableChecklist
                    : nonBillableChecklist
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-3 text-sm text-gray-700"
                    >
                      <input
                        type="checkbox"
                        checked={
                          draftEmployee.checklist[item.key] || false
                        }
                        onChange={(event) =>
                          toggleChecklist(
                            item.key,
                            event.target.checked
                          )
                        }
                        className="mt-0.5 h-4 w-4 accent-purple-700"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Responsibility
                </label>
                <textarea
                  rows={2}
                  value={draftEmployee.responsibility}
                  onChange={(event) =>
                    updateDraft("responsibility", event.target.value)
                  }
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Employee Remarks
                </label>
                <textarea
                  rows={3}
                  value={draftEmployee.remarks}
                  onChange={(event) =>
                    updateDraft("remarks", event.target.value)
                  }
                  placeholder="Enter employee remarks..."
                  className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-purple-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t p-5">
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={saveEmployee}
                className="rounded-lg bg-purple-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-800"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
