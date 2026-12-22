"use client";

import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import Link from "next/link";
import {
  managerRequestsService,
  resourceDirectoryService,
  submissionsService,
  utilizationGapsService,
  weeklyRequestsService,
  type TeamLeaderSubmission,
  type WeeklyRequest,
} from "../../../lib/api/services";
import type { ManagerRequest } from "../../../lib/api/types";
import { formatDate } from "../../../lib/format";
import { deadlineLabel, toISODate } from "../../../lib/weeklyRequests";
import { requestStatus, type RequestStatus } from "../../../lib/requestStatus";
import type { GapRow } from "../../../lib/utilizationGaps";
import {
  StatusBadge,
  formatTimestamp,
  formatWeekRange,
  weeklyStatus,
} from "../../components/WeeklyRequestParts";
import { Card, CardLink, EmptyState, SectionHeader, Skeleton, TONES, type Tone } from "../../components/ui/Card";
import { AlertIcon, ClockIcon, InboxIcon, MailIcon, PlusIcon, TrendDownIcon } from "../../components/ui/Icons";

const LIST_LIMIT = 5;
const normalize = (email: string) => email.trim().toLowerCase();

/** Automatic request statuses that still need the Team Leader to act. */
const NOT_REPLIED: RequestStatus[] = ["Requested", "Changes Requested", "Not Submitted"];

type LeaderStatus = {
  name: string;
  email: string;
  weekly?: WeeklyRequest;
  weeklyStatus?: RequestStatus;
  reminder: string;
  monthly?: { request: ManagerRequest; status: RequestStatus; submission?: TeamLeaderSubmission };
};

type Data = {
  gaps: GapRow[];
  skills: Map<number, string>;
  leaders: LeaderStatus[];
  today: string;
};

/** Text for the automatic request's deadline-day reminder. */
function reminderText(request: WeeklyRequest | undefined, status: RequestStatus | undefined, remindersOn: boolean, today: string) {
  if (!request || !status) return "—";
  if (request.reminderSent) return "Reminder sent";
  const open = status === "Requested" || status === "Changes Requested";
  if (!open || request.deadline < today) return "—";
  if (!remindersOn) return "Reminders off";
  return request.deadline === today ? "Reminder today" : `Reminder on ${formatDate(request.deadline)}`;
}

async function loadData(): Promise<Data> {
  const [gaps, directory, weekly, requestsData, submissions] = await Promise.all([
    utilizationGapsService.getAll(),
    resourceDirectoryService.getEmployees(),
    weeklyRequestsService.list(),
    managerRequestsService.getAll(),
    submissionsService.list(),
  ]);
  const today = toISODate(new Date());
  const remindersOn = requestsData.weeklyRequest.enabled && (requestsData.weeklyRequest.dueReminder ?? true);

  const leaders = requestsData.teamLeaders.map((leader): LeaderStatus => {
    const email = normalize(leader.email);
    // Lists are newest first.
    const latestWeekly = weekly.find((item) => normalize(item.teamLeaderEmail) === email);
    const status = latestWeekly ? weeklyStatus(latestWeekly) : undefined;
    const latestMonthly = requestsData.requestHistory.find((request) =>
      (request.recipientEmails ?? []).some((item) => normalize(item) === email)
    );
    const submission = latestMonthly
      ? submissions.find(
          (item) => item.requestId === latestMonthly.id && normalize(item.teamLeaderEmail) === email
        )
      : undefined;
    return {
      name: leader.name,
      email,
      weekly: latestWeekly,
      weeklyStatus: status,
      reminder: reminderText(latestWeekly, status, remindersOn, today),
      monthly: latestMonthly && {
        request: latestMonthly,
        submission,
        status: requestStatus(submission?.status ?? "Requested", {
          revision: submission?.revision,
          deadline: latestMonthly.deadline,
        }),
      },
    };
  });

  return {
    gaps: gaps.rows,
    skills: new Map(directory.map((employee) => [employee.id, employee.skill])),
    leaders,
    today,
  };
}

/** Hook: dashboard attention data, refreshed when requests, work or settings change. */
function useAttentionData() {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      loadData()
        .then((next) => active && setData(next))
        .catch((error) => console.error("Unable to load dashboard attention lists:", error));
    load();
    const events = ["weeklyRequestsUpdated", "settingsUpdated", "storage", "focus"];
    events.forEach((name) => window.addEventListener(name, load));
    return () => {
      active = false;
      events.forEach((name) => window.removeEventListener(name, load));
    };
  }, []);
  return data;
}

/* ---------- Quick actions ---------- */

export function QuickActions() {
  return (
    <div className="flex flex-wrap gap-3">
      <Link
        href="/manager/projects-work"
        className="inline-flex items-center gap-2 rounded-lg bg-[#68438A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#54336F]"
      >
        <PlusIcon className="h-4 w-4" />
        Allocate People
      </Link>
      <Link
        href="/manager/requests?create=monthly"
        className="inline-flex items-center gap-2 rounded-lg border border-[#68438A] bg-white px-4 py-2.5 text-sm font-semibold text-[#68438A] hover:bg-[#F5F0F9]"
      >
        <MailIcon className="h-4 w-4" />
        Request an Update
      </Link>
    </div>
  );
}

/* ---------- Needs attention + latest request status ---------- */

export default function DashboardAttention() {
  const data = useAttentionData();
  if (!data) {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" aria-label="Loading items that need attention">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
      </div>
    );
  }

  const over = data.gaps.filter((row) => row.status === "Over-allocated");
  const under = data.gaps.filter((row) => row.status === "Under-utilized");
  const bench = data.gaps.filter((row) => row.status === "On Bench");
  const notReplied = data.leaders.filter(
    (leader) => leader.weeklyStatus && NOT_REPLIED.includes(leader.weeklyStatus)
  );

  return (
    <>
      <div>
        <SectionHeader
          title="Needs Attention"
          description={
            over.length + under.length + notReplied.length + bench.length === 0
              ? "All clear: nothing needs your attention."
              : "People and requests to follow up on"
          }
        />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <AttentionCard
            title="Over-allocated Employees"
            hint="More than 8 hours a day"
            count={over.length}
            tone="red"
            icon={AlertIcon}
            empty="No one is over-allocated."
            link={{ href: "/manager/utilization-gaps", label: "View in Utilization Gaps" }}
          >
            {over.slice(0, LIST_LIMIT).map((row) => (
              <EmployeeItem
                key={row.id}
                row={row}
                right={<Value tone="text-red-600" main={`${row.utilization}%`} sub={`${row.hours} hrs / day`} />}
              />
            ))}
          </AttentionCard>

          <AttentionCard
            title="Under-utilized Employees"
            hint="Less than 8 hours of work a day"
            count={under.length}
            tone="amber"
            icon={TrendDownIcon}
            empty="No one is under-utilized."
            link={{ href: "/manager/utilization-gaps", label: "View in Utilization Gaps" }}
          >
            {under.slice(0, LIST_LIMIT).map((row) => (
              <EmployeeItem
                key={row.id}
                row={row}
                right={<Value tone="text-yellow-700" main={`${row.utilization}%`} sub={`${row.freeHours} hrs free`} />}
              />
            ))}
          </AttentionCard>

          <AttentionCard
            title="Team Leaders Yet to Update"
            hint="Latest automatic request not submitted"
            count={notReplied.length}
            tone="purple"
            icon={InboxIcon}
            empty="Every Team Leader has replied to the latest request."
            link={{ href: "/manager/requests", label: "Open Requests" }}
          >
            {notReplied.slice(0, LIST_LIMIT).map((leader) => (
              <li key={leader.email} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800">{leader.name}</p>
                  <p className="text-xs text-gray-500">
                    {leader.weekly && formatWeekRange(leader.weekly)}
                    {leader.reminder !== "—" && ` · ${leader.reminder}`}
                  </p>
                </div>
                <div className="text-right">
                  {leader.weeklyStatus && <StatusBadge status={leader.weeklyStatus} />}
                  {leader.weekly && leader.weeklyStatus !== "Not Submitted" && (
                    <DeadlineHint label={deadlineLabel(leader.weekly.deadline, data.today)} />
                  )}
                </div>
              </li>
            ))}
          </AttentionCard>

          <AttentionCard
            title="Employees on Bench"
            hint="No work, or only Bench work"
            count={bench.length}
            tone="blue"
            icon={ClockIcon}
            empty="No one is on the bench."
            link={{ href: "/manager/utilization-gaps", label: "Assign work" }}
          >
            {bench.slice(0, LIST_LIMIT).map((row) => {
              const skill = data.skills.get(row.id);
              return (
                <li key={row.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-800">
                      {row.name} <span className="text-xs font-normal text-gray-400">{row.employeeId}</span>
                    </p>
                    <p className="text-xs text-gray-500">
                      {[row.designation, skill].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="whitespace-nowrap rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                      On Bench
                    </span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {row.work.length === 0 ? "No work assigned" : `${row.hours} hrs bench`}
                    </span>
                  </div>
                </li>
              );
            })}
          </AttentionCard>
        </div>
      </div>

      <div>
        <SectionHeader
          title="Latest Request Status"
          description="Most recent automatic and monthly request for each Team Leader"
          action={<CardLink href="/manager/requests">All requests</CardLink>}
        />
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-[#F5F0F9] text-xs uppercase tracking-wide text-[#5B4670]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Team Leader</th>
                <th scope="col" className="px-4 py-3 font-semibold">Automatic Request</th>
                <th scope="col" className="px-4 py-3 font-semibold">Deadline</th>
                <th scope="col" className="px-4 py-3 font-semibold">Submitted</th>
                <th scope="col" className="px-4 py-3 font-semibold">Reminder</th>
                <th scope="col" className="px-4 py-3 font-semibold">Latest Monthly Request</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.leaders.map((leader) => (
                <tr key={leader.email} className="align-top hover:bg-[#FBF9FD]">
                  <td className="p-3 font-medium text-gray-800">{leader.name}</td>
                  <td className="p-3">
                    {leader.weekly && leader.weeklyStatus ? (
                      <>
                        <StatusBadge status={leader.weeklyStatus} />
                        <span className="mt-1 block text-xs text-gray-500">{formatWeekRange(leader.weekly)}</span>
                      </>
                    ) : (
                      <span className="text-gray-400">None sent yet</span>
                    )}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {leader.weekly ? (
                      <>
                        <span className="text-gray-700">{formatDate(leader.weekly.deadline)}</span>
                        {(leader.weeklyStatus === "Requested" || leader.weeklyStatus === "Changes Requested") && (
                          <DeadlineHint label={deadlineLabel(leader.weekly.deadline, data.today)} />
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-3 text-gray-600">{formatTimestamp(leader.weekly?.submittedAt)}</td>
                  <td className="p-3">
                    <ReminderBadge text={leader.reminder} />
                  </td>
                  <td className="p-3">
                    {leader.monthly ? (
                      <>
                        <p className="text-gray-800">{leader.monthly.request.type}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <StatusBadge status={leader.monthly.status} />
                          <span className="text-xs text-gray-500">due {formatDate(leader.monthly.request.deadline)}</span>
                        </div>
                      </>
                    ) : (
                      <span className="text-gray-400">None</span>
                    )}
                  </td>
                </tr>
              ))}
              {data.leaders.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-gray-500">No Team Leaders found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}

function AttentionCard({
  title,
  hint,
  count,
  tone,
  icon: IconCmp,
  empty,
  link,
  children,
}: {
  title: string;
  hint: string;
  count: number;
  tone: Tone;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  empty: string;
  link: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <Card as="section" className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONES[tone].soft}`}>
            <IconCmp className="h-5 w-5" />
          </span>
          <div>
            <h4 className="font-bold text-[#38234F]">{title}</h4>
            <p className="text-xs text-gray-500">{hint}</p>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${TONES[tone].soft}`}>{count}</span>
      </div>

      {count === 0 ? (
        <EmptyState title={empty} compact />
      ) : (
        <ul className="mt-2 divide-y divide-gray-100 text-sm">{children}</ul>
      )}

      <div className="mt-auto flex items-center justify-between border-t border-gray-100 pt-3">
        <span className="text-xs text-gray-400">
          {count > LIST_LIMIT ? `Showing ${LIST_LIMIT} of ${count}` : ""}
        </span>
        <CardLink href={link.href}>{link.label}</CardLink>
      </div>
    </Card>
  );
}

function EmployeeItem({ row, right }: { row: GapRow; right: ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="font-medium text-gray-800">{row.name}</p>
        <p className="truncate text-xs text-gray-500">
          {[row.designation, row.work.map((item) => item.name).join(", ")].filter(Boolean).join(" · ")}
        </p>
      </div>
      {right}
    </li>
  );
}

function Value({ main, sub, tone }: { main: string; sub: string; tone: string }) {
  return (
    <div className="shrink-0 text-right">
      <p className={`font-bold ${tone}`}>{main}</p>
      <p className="text-xs text-gray-500">{sub}</p>
    </div>
  );
}

function DeadlineHint({ label }: { label: string }) {
  const tone =
    label === "Deadline passed"
      ? "text-gray-500"
      : label === "Due today" || label === "Due tomorrow"
        ? "text-red-600"
        : "text-orange-600";
  return <span className={`mt-1 block text-xs font-semibold ${tone}`}>{label}</span>;
}

function ReminderBadge({ text }: { text: string }) {
  if (text === "—") return <span className="text-gray-400">—</span>;
  const tone =
    text === "Reminder sent"
      ? "bg-green-100 text-green-700"
      : text === "Reminders off"
        ? "bg-gray-100 text-gray-600"
        : "bg-orange-100 text-orange-700";
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{text}</span>
  );
}
