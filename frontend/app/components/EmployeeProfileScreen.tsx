"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ManagerHeader from "../manager/components/ManagerHeader";
import ManagerSidebar from "../manager/components/ManagerSidebar";
import TeamLeaderHeader from "../teamleader/components/TeamLeaderHeader";
import TeamLeaderSidebar from "../teamleader/components/TeamLeaderSidebar";
import { getSessionUser } from "../../lib/auth";
import {
  employeeProfileService,
  resourceDirectoryService,
} from "../../lib/api/services";
import type { EmployeeProfile } from "../../lib/api/types";
import { formatDate } from "../../lib/format";

type EmployeeProfileScreenProps = {
  role: "Manager" | "Team Leader";
};

// Employee Profile screen, opened from "View" in the Resource Directory
// (/manager/employee-profile?id=1 or /teamleader/employee-profile?id=1).
export default function EmployeeProfileScreen({ role }: EmployeeProfileScreenProps) {
  const isManager = role === "Manager";
  const directoryPath = isManager
    ? "/manager/resource-directory"
    : "/teamleader/resource-directory";
  const router = useRouter();
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Employee comes from the link: /teamleader/employee-profile?id=1
  useEffect(() => {
    let cancelled = false;
    const id = Number(new URLSearchParams(window.location.search).get("id"));

    async function load() {
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("No employee selected. Open a profile from the Resource Directory.");
      }

      // Team Leaders may only open profiles of their own team.
      if (!isManager) {
        const team = await resourceDirectoryService.getTeamEmployees(
          getSessionUser()?.email ?? ""
        );
        if (!team.some((employee) => employee.id === id)) {
          throw new Error("This employee is not assigned to your team.");
        }
      }

      const result = await employeeProfileService.get(id);
      if (!result) throw new Error("Employee not found.");
      return result;
    }

    load()
      .then((result) => {
        if (!cancelled) setProfile(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load the profile.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isManager]);

  return (
    <main className="min-h-screen bg-[#F7F5FA]">
      {isManager ? <ManagerHeader /> : <TeamLeaderHeader />}

      <div className="flex">
        {isManager ? (
          <ManagerSidebar activeMenu="Resource Directory" setActiveMenu={() => {}} />
        ) : (
          <TeamLeaderSidebar />
        )}

        <section className="flex-1 min-w-0 p-4 sm:p-6 space-y-5">
          <button
            type="button"
            onClick={() => router.push(directoryPath)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1ED] bg-white px-3 py-2 text-sm font-semibold text-[#68438A] hover:bg-[#F5F0F9]"
          >
            ← Back to Resource Directory
          </button>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          {loading ? (
            <p className="rounded-xl border border-[#E8E1ED] bg-white p-10 text-center text-sm text-gray-500">
              Loading profile...
            </p>
          ) : (
            profile && <ProfileView profile={profile} />
          )}
        </section>
      </div>
    </main>
  );
}

function ProfileView({ profile }: { profile: EmployeeProfile }) {
  const { employee, details, teamLeader, allocations } = profile;
  const personal = details?.personal;
  const employment = details?.employment;
  const skills = (details?.skills.length ? details.skills : employee.skill.split(","))
    .map((skill) => skill.trim())
    .filter(Boolean);
  const initials = employee.name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-5">
      {/* Summary card: name, EMP id and email */}
      <div className="overflow-hidden rounded-xl border border-[#E8E1ED] bg-white shadow-sm">
        <div className="h-14 bg-gradient-to-r from-[#3F2467] via-[#68438A] to-[#B56B7B]" />

        <div className="flex items-end gap-4 px-5 pb-5 sm:px-6">
          <div className="-mt-7 flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-white bg-[#EEE6F4] text-xl font-bold text-[#68438A] shadow">
            {initials}
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-[#38234F]">{employee.name}</h2>
            <p className="truncate text-sm text-gray-600">
              {employee.employeeId} · {employee.email}
            </p>
          </div>
        </div>
      </div>

      {!details && (
        <p className="rounded-lg border border-[#E8E1ED] bg-[#F5F0F9] px-4 py-2.5 text-sm text-[#68438A]">
          Personal and employment details have not been added for this employee yet.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card title="Personal Information" icon="◎">
          <Field label="Full Name" value={employee.name} />
          <Field label="Date of Birth" value={personal && formatDate(personal.dateOfBirth)} />
          <Field label="Personal Email" value={personal?.personalEmail} />
          <Field label="Phone Number" value={personal?.phone} />
          <Field label="Emergency Number" value={personal?.emergencyContact.phone} />
          <Field label="Address" value={personal?.address} wide />
        </Card>

        <Card title="Job Information" icon="▤">
          <Field label="Designation" value={employee.designation} />
          <Field label="Department" value={employee.department} />
          <Field label="Team Leader" value={teamLeader} />
          <Field label="Resource Type" value={employee.resourceType} />
          <Field label="Primary Skill" value={employee.skill} wide />
        </Card>

        <Card title="Employment Details" icon="▣">
          <Field
            label="Date of Joining"
            value={employment && formatDate(employment.dateOfJoining)}
          />
          <Field
            label="Total Experience"
            value={employment && `${employment.totalExperienceYears} years`}
          />
        </Card>

        <Card title="Skills" icon="▥" plain>
          {skills.length === 0 ? (
            <p className="text-sm text-gray-500">No skills added.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-full bg-[#F5F0F9] px-3 py-1 text-xs font-semibold text-[#68438A]"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Current allocations */}
      <Card title="Current Work Allocations" icon="✉" plain>
        {allocations.length === 0 ? (
          <p className="text-sm text-gray-500">Not assigned to any project.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Project</th>
                  <th className="py-2 pr-4 font-semibold">Working Hours</th>
                  <th className="py-2 font-semibold">Resource Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECF5]">
                {allocations.map((item) => (
                  <tr key={item.workItemId}>
                    <td className="py-2.5 pr-4 font-medium text-[#38234F]">{item.workItemName}</td>
                    <td className="py-2.5 pr-4 text-gray-600">
                      {(item.dailyHours ?? (item.allocation / 100) * 8).toFixed(1)}h / day
                    </td>
                    <td className="py-2.5">
                      <Badge tone={item.billingStatus === "Billable" ? "purple" : "gray"}>
                        {item.billingStatus}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Card({
  title,
  icon,
  plain,
  children,
}: {
  title: string;
  icon: string;
  plain?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E8E1ED] bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-[#F1ECF5] px-5 py-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F5F0F9] text-sm text-[#68438A]">
          {icon}
        </span>
        <h3 className="font-semibold text-[#38234F]">{title}</h3>
      </div>
      <div className={plain ? "p-5" : "grid grid-cols-1 gap-x-6 gap-y-4 p-5 sm:grid-cols-2"}>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  wide,
}: {
  label: string;
  value?: string | number | null;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
      <p className="mt-0.5 break-words text-sm font-medium text-[#38234F]">
        {value === undefined || value === null || value === "" ? "—" : value}
      </p>
    </div>
  );
}

function Badge({ tone, children }: { tone: "purple" | "gray"; children: React.ReactNode }) {
  const styles = {
    purple: "bg-[#F5F0F9] text-[#68438A]",
    gray: "bg-gray-100 text-gray-600",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}>
      {children}
    </span>
  );
}
