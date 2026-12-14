
"use client";

import { useEffect, useState } from "react";
import ProjectsWork from "../components/ProjectsWork";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import DashboardAttention, { QuickActions } from "./DashboardAttention";
import { dashboardService } from "../../../lib/api/services";
import type { DashboardSummary } from "../../../lib/api/types";

// Presentation lives in the UI, not in the data.
const headcountStyles: Record<string, { icon: string; color: string }> = {
  total: { icon: "👥", color: "text-[#68438A]" },
  billable: { icon: "💼", color: "text-green-600" },
  nonBillable: { icon: "📋", color: "text-blue-600" },
  shadow: { icon: "👤", color: "text-orange-600" },
  bench: { icon: "⏳", color: "text-red-600" },
};

const utilizationColors: Record<string, string> = {
  fullyOccupied: "bg-green-500",
  underUtilized: "bg-yellow-500",
  overAllocated: "bg-red-500",
  onBench: "bg-blue-500",
};

const emptySummary: DashboardSummary = {
  headcount: [],
  utilization: [],
  workTypes: [],
  designations: [],
};

const chartColors = [
  "#70417F",
  "#A477B5",
  "#D49BB2",
  "#E6B66A",
  "#6C9C91",
  "#7892C2"
];

function PieChart({
  title,
  data
}: {
  title: string;
  data: { title: string; count: number }[];
}) {
  const total = data.reduce((sum, item) => sum + item.count, 0);

  let currentPercentage = 0;

  const gradient = data.map((item, index) => {
    const percentage = total > 0 ? (item.count / total) * 100 : 0;
    const start = currentPercentage;
    currentPercentage += percentage;

    return `${chartColors[index % chartColors.length]} ${start}% ${currentPercentage}%`;
  }).join(", ");

  return (
    <div className="bg-white rounded-xl border border-[#E8E1ED] p-5 shadow-sm">
      <h3 className="text-lg font-bold text-[#38234F] mb-5">
        {title}
      </h3>

      <div className="flex flex-col sm:flex-row items-center justify-around gap-6">
        <div
          className="w-40 h-40 sm:w-48 sm:h-48 rounded-full shrink-0"
          style={{
            background: total > 0
              ? `conic-gradient(${gradient})`
              : "#E5E7EB"
          }}
        />

        <div className="w-full space-y-3">
          {data.map((item, index) => {
            const percentage = total > 0
              ? ((item.count / total) * 100).toFixed(1)
              : "0.0";

            return (
              <div
                key={item.title}
                className="flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{
                      backgroundColor: chartColors[index % chartColors.length]
                    }}
                  />

                  <span className="text-sm text-gray-600">
                    {item.title}
                  </span>
                </div>

                <span className="text-sm font-semibold text-[#38234F]">
                  {item.count} ({percentage}%)
                </span>
              </div>
            );
          })}

          <div className="border-t border-gray-100 pt-3 flex justify-between">
            <span className="text-sm font-semibold text-gray-600">
              Total
            </span>

            <span className="text-sm font-bold text-[#38234F]">
              {total}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ManagerDashboard() {
  const [activeMenu, setActiveMenu] = useState("Manager Dashboard");
  const [dashboardData, setDashboardData] = useState<DashboardSummary>(emptySummary);

  useEffect(() => {
    dashboardService
      .getSummary()
      .then(setDashboardData)
      .catch((error) => console.error("Unable to load dashboard:", error));
  }, []);

  return (
    <main className="min-h-screen bg-[#F7F5FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar
          activeMenu={activeMenu}
          setActiveMenu={setActiveMenu}
        />

        <section className="flex-1 min-w-0 p-4 sm:p-6 space-y-6">

          {/* MANAGER DASHBOARD */}
          {activeMenu === "Manager Dashboard" ? (
            <>
              {/* Welcome Section + quick actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#38234F]">
                  Welcome to the Manager Portal
                </h2>

                <p className="text-sm text-gray-500 mt-1">
                  Get a complete overview of your team and resource utilization.
                </p>
              </div>

              <QuickActions />
              </div>

              {/* Headcount Overview */}
              <div>
                <h3 className="text-lg font-bold text-[#38234F] mb-3">
                  Headcount Overview
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                  {dashboardData.headcount.map((item) => (
                    <div
                      key={item.title}
                      className="bg-white rounded-xl border border-[#E8E1ED] p-5 shadow-sm"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-2xl">
                          {headcountStyles[item.key]?.icon ?? "•"}
                        </span>

                        <span className={`text-2xl font-bold ${headcountStyles[item.key]?.color ?? "text-[#68438A]"}`}>
                          {item.count}
                        </span>
                      </div>

                      <p className="text-sm text-gray-500 mt-3">
                        {item.title}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Needs attention + latest request status per Team Leader */}
              <DashboardAttention />

              {/* Utilization Overview */}
              <div>
                <h3 className="text-lg font-bold text-[#38234F] mb-3">
                  Utilization Overview
                </h3>

                <div className="bg-white rounded-xl border border-[#E8E1ED] p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6">
                  {dashboardData.utilization.map((item) => (
                    <div key={item.title}>
                      <div className="flex justify-between mb-2">
                        <span className="text-sm text-gray-600">
                          {item.title}
                        </span>

                        <span className="text-sm font-bold text-[#38234F]">
                          {item.count} ({item.percentage}%)
                        </span>
                      </div>

                      <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${utilizationColors[item.key] ?? "bg-[#68438A]"} rounded-full`}
                          style={{
                            width: `${item.percentage}%`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pie Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <PieChart
                  title="Work Type Distribution"
                  data={dashboardData.workTypes}
                />

                <PieChart
                  title="Employee Count by Designation"
                  data={dashboardData.designations}
                />
              </div>
            </>

          ) : activeMenu === "Projects and Work" ? (

            /* PROJECTS AND WORK SCREEN */
            <ProjectsWork />

          ) : (

            /* OTHER MENU SCREENS */
            <div>
              <h2 className="text-2xl font-bold text-[#38234F]">
                {activeMenu}
              </h2>

              <p className="text-sm text-gray-500 mt-2">
                This section will be developed next.
              </p>
            </div>

          )}

        </section>
      </div>
    </main>
  );
}
