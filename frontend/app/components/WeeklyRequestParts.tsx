import type { WeeklyRequest } from "../../lib/weeklyRequests";
import {
  REQUEST_STATUS_STYLES,
  requestStatus,
  type RequestEvent,
  type RequestStatus,
} from "../../lib/requestStatus";

/** Status of a weekly request as shown on screen. */
export const weeklyStatus = (request: WeeklyRequest) =>
  requestStatus(request.status, { revision: request.revision, deadline: request.deadline });

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQUEST_STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

export function WeeklyStatusBadge({ request }: { request: WeeklyRequest }) {
  return <StatusBadge status={weeklyStatus(request)} />;
}

export function formatWeekRange(request: Pick<WeeklyRequest, "weekStart" | "deadline">) {
  return `${formatDay(request.weekStart)} – ${formatDay(request.deadline)}`;
}

function formatDay(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatTimestamp(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type SnapshotProject = {
  projectId: number;
  projectName: string;
  employees: { id: number; name: string; utilization: number; resourceType: string }[];
};

/** Submitted weekly team update, shown to both roles. */
export function WeeklyDetailsView({ request }: { request: WeeklyRequest }) {
  const details = request.details;
  if (!details) {
    return <p className="text-sm text-gray-500">Nothing submitted yet.</p>;
  }

  const projects = (details.projects ?? []) as SnapshotProject[];
  const notes: [string, string | undefined][] = [
    ["Work completed this week", details.workCompleted],
    ["Plan for next week", details.nextWeekPlan],
    ["Blockers / risks", details.blockers],
  ];

  return (
    <div className="space-y-3">
      {projects.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[#F1ECF5]">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="bg-[#F5F0F9] text-xs text-[#34243F]">
              <tr>
                <th className="px-3 py-2 font-semibold">Project</th>
                <th className="px-3 py-2 font-semibold">Employees</th>
                <th className="px-3 py-2 font-semibold">Billable</th>
                <th className="px-3 py-2 font-semibold">Avg Utilization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1ECF5]">
              {projects.map((project) => {
                const count = project.employees.length;
                const average = count
                  ? Math.round(project.employees.reduce((t, e) => t + e.utilization, 0) / count)
                  : 0;
                return (
                  <tr key={project.projectId}>
                    <td className="px-3 py-2 font-medium text-[#38234F]">{project.projectName}</td>
                    <td className="px-3 py-2">{count}</td>
                    <td className="px-3 py-2">
                      {project.employees.filter((e) => e.resourceType === "Billable").length}
                    </td>
                    <td className="px-3 py-2">{average}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {notes
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
            <p className="mt-0.5 whitespace-pre-wrap text-sm text-[#38234F]">{value}</p>
          </div>
        ))}

      <p className="text-xs text-gray-500">
        {details.teamSize} employees · {details.billableCount} billable
        {details.projectCount ? ` · ${details.projectCount} projects` : ""}
        {" · "}Revision {request.revision} · Submitted {formatTimestamp(request.submittedAt)}
      </p>
    </div>
  );
}

/** Every step of a weekly request with its timestamp. */
export function WeeklyTimeline({ request }: { request: WeeklyRequest }) {
  return <RequestTimeline events={request.history} />;
}

/** Request history: every step with its timestamp and comment. */
export function RequestTimeline({ events }: { events: RequestEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-gray-500">No history yet.</p>;
  }
  return (
    <ol className="space-y-3 border-l-2 border-[#EEE6F4] pl-4">
      {events.map((event, index) => (
        <li key={`${event.at}_${index}`} className="relative">
          <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#68438A]" />
          <p className="text-sm font-semibold text-[#38234F]">
            {event.action} <span className="font-normal text-gray-500">· {event.by}</span>
          </p>
          <p className="text-xs text-gray-400">{formatTimestamp(event.at)}</p>
          {event.note && (
            <p className="mt-1 rounded-md bg-gray-50 px-2.5 py-1.5 text-sm text-gray-700">Comment: {event.note}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
