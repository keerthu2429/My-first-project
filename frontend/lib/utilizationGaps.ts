// Utilization Gaps: everyone who is not at exactly 100% (8 hours a day).
// Uses the same rule as every other screen: utilization = daily hours ÷ 8 × 100.

import type { BillingStatus, DirectoryEmployee, ProjectsWorkData } from "./api/types";

export const FULL_DAY_HOURS = 8;

export type GapStatus = "Under-utilized" | "Over-allocated" | "On Bench";
export const GAP_FILTERS = ["All Gaps", "Under-utilized", "Over-allocated", "On Bench"] as const;
export type GapFilter = (typeof GAP_FILTERS)[number];

export type GapWork = {
  workItemId: number;
  name: string;
  type: string;
  hours: number;
  billingStatus: BillingStatus;
};

export type GapRow = {
  id: number;
  employeeId: string;
  name: string;
  designation: string;
  hours: number;
  utilization: number;
  status: GapStatus;
  work: GapWork[];
  /** Hours still free in the day (0 when full or over). */
  freeHours: number;
};

const roundHours = (hours: number) => Math.round(hours * 100) / 100;
const empCode = (id: number) => `EMP${String(id).padStart(3, "0")}`;

export function allocationHours(allocation: { dailyHours?: number; allocation: number }) {
  return allocation.dailyHours ?? (allocation.allocation / 100) * FULL_DAY_HOURS;
}

/** Hours that can go to new work. Bench time counts as free: adding work moves it off the bench. */
export function freeHoursOf(work: { type: string; hours: number }[]) {
  const busy = work
    .filter((item) => item.type !== "Bench")
    .reduce((total, item) => total + item.hours, 0);
  return roundHours(Math.max(0, FULL_DAY_HOURS - busy));
}

/**
 * On Bench: no work at all, or only Bench work items.
 * Over-allocated: more than 8 hours. Under-utilized: anything else below 8 hours.
 */
export function buildUtilizationGaps(
  directory: DirectoryEmployee[],
  projects: ProjectsWorkData
): GapRow[] {
  const workItems = new Map(projects.workItems.map((item) => [item.id, item]));
  const people = new Map<number, { name: string; designation: string; employeeId: string }>();

  directory.forEach((employee) =>
    people.set(employee.id, {
      name: employee.name,
      designation: employee.designation,
      employeeId: employee.employeeId || empCode(employee.id),
    })
  );
  projects.employees.forEach((allocation) => {
    if (!people.has(allocation.id)) {
      people.set(allocation.id, {
        name: allocation.name,
        designation: allocation.designation ?? "",
        employeeId: empCode(allocation.id),
      });
    }
  });

  const rows: GapRow[] = [];
  people.forEach((person, id) => {
    const work: GapWork[] = projects.employees
      .filter(
        (allocation) =>
          allocation.id === id &&
          workItems.has(allocation.workItemId) &&
          allocationHours(allocation) > 0
      )
      .map((allocation) => {
        const item = workItems.get(allocation.workItemId)!;
        return {
          workItemId: item.id,
          name: item.name,
          type: item.type,
          hours: roundHours(allocationHours(allocation)),
          billingStatus: allocation.billingStatus,
        };
      });

    const hours = roundHours(work.reduce((total, item) => total + item.hours, 0));
    const utilization = Math.round((hours / FULL_DAY_HOURS) * 100);
    const onlyBench = work.length === 0 || work.every((item) => item.type === "Bench");

    let status: GapStatus | null = null;
    if (onlyBench) status = "On Bench";
    else if (hours > FULL_DAY_HOURS) status = "Over-allocated";
    else if (hours < FULL_DAY_HOURS) status = "Under-utilized";
    if (!status) return; // exactly 100%: no gap

    rows.push({
      id,
      employeeId: person.employeeId,
      name: person.name,
      designation: person.designation || "",
      hours,
      utilization,
      status,
      work,
      freeHours: freeHoursOf(work),
    });
  });

  // Biggest gap first: bench, then furthest from 100%.
  const order: Record<GapStatus, number> = { "On Bench": 0, "Over-allocated": 1, "Under-utilized": 2 };
  return rows.sort(
    (a, b) =>
      order[a.status] - order[b.status] ||
      Math.abs(100 - b.utilization) - Math.abs(100 - a.utilization) ||
      a.name.localeCompare(b.name)
  );
}

export function filterGaps(rows: GapRow[], filter: GapFilter, search = "") {
  const query = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (filter === "All Gaps" || row.status === filter) &&
      (!query ||
        row.name.toLowerCase().includes(query) ||
        row.employeeId.toLowerCase().includes(query) ||
        row.designation.toLowerCase().includes(query))
  );
}
