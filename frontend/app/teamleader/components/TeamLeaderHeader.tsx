
"use client";

import { SidebarToggle } from "../../components/AppSidebar";
import { useRequireRole } from "../../../lib/auth";
import { useWeeklyScheduler } from "../../../lib/useWeeklyScheduler";
import { useSettings } from "../../../lib/useSettings";

import NotificationBell from "../../components/NotificationBell";

export default function TeamLeaderHeader() {
  const user = useRequireRole("Team Leader");
  const { organisationName } = useSettings();
  useWeeklyScheduler();

  const userName = user?.name || "Team Leader";

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-[72px] w-full bg-white border-b border-[#E8E1ED] px-3 sm:px-6 flex items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <SidebarToggle />
        <div className="min-w-0">
        <h1 className="text-base sm:text-xl font-bold truncate text-purple-800">
          Team Allocation & Utilization Report
        </h1>
        <p className="hidden sm:block truncate text-sm text-gray-500 mt-1">
          {organisationName} · Team Resource Allocation
        </p>
      </div>
        </div>

      <div className="flex items-center gap-3 sm:gap-6 shrink-0">
        {/* Notifications */}
        <NotificationBell role="TeamLeader" />

        {/* User Profile */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
            {initials || "TL"}
          </div>

          <div className="hidden md:block">
            <p className="text-sm font-semibold text-gray-800">
              {userName}
            </p>
            <p className="text-xs text-gray-500">
              Team Leader
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
