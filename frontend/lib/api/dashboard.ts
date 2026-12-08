// Builds the Manager Dashboard summary. Headcount, billing, utilization and
// designations come from the Resource Directory employee list (so the cards
// match it); work types come from Projects & Work allocations. The backend's
// GET /dashboard/summary should apply the same rules.

import { getSeniority } from "../hierarchy";
import type {
  CountItem,
  DashboardSummary,
  DirectoryEmployee,
  ProjectsWorkData,
} from "./types";

const LEVEL_ORDER = ["Lead / Manager", "Senior", "Mid-level", "Junior", "Trainee"];

function countBy(values: string[], order?: string[]): CountItem[] {
  const counts = new Map<string, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));

  const titles = order
    ? order.filter((title) => counts.has(title))
    : [...counts.keys()];

  return titles.map((title) => ({ title, count: counts.get(title) ?? 0 }));
}

const percentOf = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 100) : 0;

export function buildDashboardSummary(
  directory: DirectoryEmployee[],
  projects: ProjectsWorkData
): DashboardSummary {
  const benchWork = new Set(
    projects.workItems
      .filter((item) => item.type === "Bench")
      .map((item) => item.name)
  );

  const isBench = (employee: DirectoryEmployee) =>
    employee.utilization <= 0 ||
    employee.currentWork === "Not Assigned" ||
    benchWork.has(employee.currentWork);

  const total = directory.length;
  const bench = directory.filter(isBench);
  const working = directory.filter((employee) => !isBench(employee));
  const billable = working.filter(
    (employee) => employee.resourceType === "Billable"
  ).length;

  const fully = working.filter((e) => e.utilization === 100).length;
  const under = working.filter((e) => e.utilization < 100).length;
  const over = working.filter((e) => e.utilization > 100).length;

  const workItemType = new Map(
    projects.workItems.map((item) => [item.id, item.type])
  );

  return {
    headcount: [
      { key: "total", title: "Total Employees", count: total },
      { key: "billable", title: "Billable", count: billable },
      { key: "nonBillable", title: "Non-Billable", count: working.length - billable },
      // No shadowing data exists yet; the backend should supply this.
      { key: "shadow", title: "Shadow", count: 0 },
      { key: "bench", title: "Bench", count: bench.length },
    ],
    utilization: [
      { key: "fullyOccupied", title: "Fully Occupied", count: fully, percentage: percentOf(fully, total) },
      { key: "underUtilized", title: "Under-utilized", count: under, percentage: percentOf(under, total) },
      { key: "overAllocated", title: "Over-allocated", count: over, percentage: percentOf(over, total) },
      { key: "onBench", title: "On Bench", count: bench.length, percentage: percentOf(bench.length, total) },
    ],
    // Allocations per work type (one person can work on several types).
    workTypes: countBy(
      projects.employees.map(
        (allocation) => workItemType.get(allocation.workItemId) ?? "Other"
      ),
      projects.workTypes.map((type) => type.name).concat("Other")
    ),
    designations: countBy(
      directory.map((employee) => getSeniority(employee.designation).label),
      LEVEL_ORDER
    ),
  };
}
