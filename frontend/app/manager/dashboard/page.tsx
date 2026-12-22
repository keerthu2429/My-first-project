
"use client";

import { useEffect, useState } from "react";
import ProjectsWork from "../components/ProjectsWork";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import DashboardAttention, { QuickActions } from "./DashboardAttention";
import { dashboardService } from "../../../lib/api/services";
import type { DashboardSummary } from "../../../lib/api/types";
import { Card, SectionHeader, Skeleton, StatCard, TONES, type Tone } from "../../components/ui/Card";
import { BriefcaseIcon, ClipboardIcon, ClockIcon, EyeIcon, UsersIcon } from "../../components/ui/Icons";

// Presentation lives in the UI, not in the data.
const headcountStyles: Record<string, { icon: typeof UsersIcon; tone: Tone; href?: string }> = {
  total: { icon: UsersIcon, tone: "purple", href: "/manager/resource-directory" },
  billable: { icon: BriefcaseIcon, tone: "green" },
  nonBillable: { icon: ClipboardIcon, tone: "slate" },
  shadow: { icon: EyeIcon, tone: "amber" },
  bench: { icon: ClockIcon, tone: "blue", href: "/manager/utilization-gaps" },
};

const utilizationTones: Record<string, Tone> = {
  fullyOccupied: "green",
  underUtilized: "amber",
  overAllocated: "red",
  onBench: "blue",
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

/** Donut chart with the total in the middle and a legend beside it. */
function DonutChart({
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
    <Card className="p-5">
      <h3 className="text-base font-bold text-[#38234F] mb-5">{title}</h3>

      <div className="flex flex-col sm:flex-row items-center gap-8">
        <div
          className="relative w-40 h-40 rounded-full shrink-0"
          style={{ background: total > 0 ? `conic-gradient(${gradient})` : "#E5E7EB" }}
          role="img"
          aria-label={`${title}: ${data.map((item) => `${item.title} ${item.count}`).join(", ")}`}
        >
          <div className="absolute inset-6 flex flex-col items-center justify-center rounded-full bg-white">
            <span className="text-2xl font-bold text-[#38234F]">{total}</span>
            <span className="text-xs text-gray-500">Total</span>
          </div>
        </div>

        <ul className="w-full space-y-2.5">
          {data.map((item, index) => {
            const percentage = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <li key={item.title} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: chartColors[index % chartColors.length] }}
                  />
                  <span className="truncate text-gray-600">{item.title}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-[#38234F]">{item.count}</span>
                  <span className="ml-1.5 text-gray-400">{percentage}%</span>
                </span>
              </li>
            );
          })}
          {data.length === 0 && <li className="text-sm text-gray-500">No data yet.</li>}
        </ul>
      </div>
    </Card>
  );
}

/** One stacked bar for the whole team, with a legend below. */
function UtilizationBar({ items }: { items: DashboardSummary["utilization"] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <Card className="p-5">
      <div
        className="flex h-4 w-full overflow-hidden rounded-full bg-gray-100"
        role="img"
        aria-label={items.map((item) => `${item.title} ${item.count}`).join(", ")}
      >
        {total > 0 &&
          items
            .filter((item) => item.count > 0)
            .map((item) => (
              <div
                key={item.key}
                className={`${TONES[utilizationTones[item.key] ?? "purple"].solid} h-full border-r-2 border-white last:border-r-0`}
                style={{ width: `${(item.count / total) * 100}%` }}
                title={`${item.title}: ${item.count}`}
              />
            ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.key} className="flex items-start gap-2.5">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONES[utilizationTones[item.key] ?? "purple"].solid}`} />
            <div>
              <p className="text-sm text-gray-500">{item.title}</p>
              <p className="text-lg font-bold text-[#38234F] tabular-nums">
                {item.count}
                <span className="ml-1.5 text-sm font-medium text-gray-400">{item.percentage}%</span>
              </p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </div>
      <Skeleton className="h-36 rounded-xl" />
    </>
  );
}

export default function ManagerDashboard() {
  const [activeMenu, setActiveMenu] = useState("Manager Dashboard");
  const [dashboardData, setDashboardData] = useState<DashboardSummary>(emptySummary);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    dashboardService
      .getSummary()
      .then(setDashboardData)
      .catch((error) => console.error("Unable to load dashboard:", error))
      .finally(() => setLoaded(true));
  }, []);

  const totalHeadcount = dashboardData.headcount.find((item) => item.key === "total")?.count ?? 0;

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
              {/* Page header + quick actions */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#38234F]">Dashboard</h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Your team&apos;s headcount, utilization and what needs your attention today.
                  </p>
                </div>
                <QuickActions />
              </div>

              {!loaded ? (
                <DashboardSkeleton />
              ) : (
                <>
                  {/* Headcount KPIs */}
                  <section aria-label="Headcount overview">
                    <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4">
                      {dashboardData.headcount.map((item) => {
                        const style = headcountStyles[item.key] ?? { icon: UsersIcon, tone: "purple" as Tone };
                        const share = item.key !== "total" && totalHeadcount > 0
                          ? `${Math.round((item.count / totalHeadcount) * 100)}% of headcount`
                          : item.key === "total" ? "View directory" : undefined;
                        return (
                          <StatCard
                            key={item.key}
                            className={item.key === "total" ? "col-span-2 xl:col-span-1" : ""}
                            label={item.title}
                            value={item.count}
                            icon={style.icon}
                            tone={style.tone}
                            note={item.key === "bench" && item.count > 0 ? "Ready to assign" : share}
                            href={style.href}
                          />
                        );
                      })}
                    </div>
                  </section>

                  {/* Needs attention + latest request status per Team Leader */}
                  <DashboardAttention />

                  {/* Utilization Overview */}
                  <section>
                    <SectionHeader
                      title="Utilization Overview"
                      description="How the team's 8-hour working day is used"
                    />
                    <UtilizationBar items={dashboardData.utilization} />
                  </section>

                  {/* Distribution charts */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <DonutChart title="Work Type Distribution" data={dashboardData.workTypes} />
                    <DonutChart title="Employee Count by Designation" data={dashboardData.designations} />
                  </div>
                </>
              )}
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
