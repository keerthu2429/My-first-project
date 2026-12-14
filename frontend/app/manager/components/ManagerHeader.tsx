
"use client";

import { SidebarToggle } from "../../components/AppSidebar";
import { useRequireRole } from "../../../lib/auth";
import { useWeeklyScheduler } from "../../../lib/useWeeklyScheduler";
import { useSettings } from "../../../lib/useSettings";

import NotificationBell from "../../components/NotificationBell";

export default function ManagerHeader() {
  const user = useRequireRole("Manager");
  const { organisationName } = useSettings();
  useWeeklyScheduler();

  const userName = user?.name || "Manager";
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-[72px] w-full bg-white border-b border-[#E8E1ED] px-3 sm:px-6 flex items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <SidebarToggle />
        <div className="min-w-0">
        <h1 className="text-base sm:text-xl font-bold truncate text-[#38234F]">
          Manager Dashboard
        </h1>
        <p className="hidden sm:block truncate text-xs text-gray-500">
          {organisationName} · Team Allocation & Utilization Report
        </p>
      </div>
        </div>

      {/* Right Side */}
      <div className="flex items-center gap-3 sm:gap-5 shrink-0">
        {/* Notifications */}
        <NotificationBell role="Manager" />

        {/* Logged-in Manager Profile */}
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-[#EEE6F4] flex items-center justify-center text-[#68438A] font-bold">
            {userInitial}
          </div>

          <div className="hidden md:block text-left">
            <p className="text-sm font-semibold text-[#38234F]">
              {userName}
            </p>
            <p className="text-xs text-gray-500">
              {user?.role || "Reporting Manager"}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
