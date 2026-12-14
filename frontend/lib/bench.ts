// Bench view for Projects & Work.
//
// Besides people assigned to a Bench work item, the bench also shows:
// - Not assigned: employees with no work at all (a full 8-hour day free).
// - Partly on bench: employees whose work adds up to less than 8 hours; their
//   free hours count as bench time.
// Nothing is saved: these lists follow the allocations, so assigning work
// takes people off the bench automatically.

import { FULL_DAY_HOURS, allocationHours } from "./utilizationGaps";

type Allocation = {
  id: number;
  name: string;
  workItemId: number;
  allocation: number;
  dailyHours?: number;
  designation?: string;
};
type Item = { id: number; name: string; type: string };
type Person = { id: number; name: string; designation: string };

export type BenchPerson = {
  id: number;
  name: string;
  designation: string;
  /** Hours free in the day (bench time). */
  benchHours: number;
  /** Current non-bench work. */
  work: { name: string; hours: number }[];
};

const round = (hours: number) => Math.round(hours * 100) / 100;

export function benchTime(
  allocations: Allocation[],
  workItems: Item[],
  directory: Person[] = []
): { partly: BenchPerson[]; notAssigned: BenchPerson[] } {
  const items = new Map(workItems.map((item) => [item.id, item]));
  const people = new Map<number, Person>();
  directory.forEach((person) => people.set(person.id, person));
  allocations.forEach((item) => {
    if (!people.has(item.id)) {
      people.set(item.id, { id: item.id, name: item.name, designation: item.designation ?? "" });
    }
  });

  const partly: BenchPerson[] = [];
  const notAssigned: BenchPerson[] = [];
  people.forEach((person) => {
    const own = allocations.filter(
      (item) => item.id === person.id && items.has(item.workItemId) && allocationHours(item) > 0
    );
    const onBenchItem = own.some((item) => items.get(item.workItemId)!.type === "Bench");
    const work = own
      .filter((item) => items.get(item.workItemId)!.type !== "Bench")
      .map((item) => ({ name: items.get(item.workItemId)!.name, hours: round(allocationHours(item)) }));
    const busy = work.reduce((total, item) => total + item.hours, 0);
    const entry = {
      id: person.id,
      name: person.name,
      designation: person.designation,
      benchHours: round(Math.max(0, FULL_DAY_HOURS - busy)),
      work,
    };

    if (own.length === 0) notAssigned.push(entry);
    // People on a Bench item are already shown there.
    else if (!onBenchItem && work.length > 0 && busy < FULL_DAY_HOURS) partly.push(entry);
  });

  const byName = (a: BenchPerson, b: BenchPerson) =>
    b.benchHours - a.benchHours || a.name.localeCompare(b.name);
  return { partly: partly.sort(byName), notAssigned: notAssigned.sort(byName) };
}
