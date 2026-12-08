// Role-based reporting hierarchy: seniors always sit above juniors.

const LEVELS = [
  // Checked in this order; first match wins.
  { rank: 1, label: "Trainee", pattern: /\b(trainee|intern|apprentice|fresher)\b/i },
  { rank: 5, label: "Lead / Manager", pattern: /\b(lead|manager|architect|head|principal|director)\b/i },
  { rank: 4, label: "Senior", pattern: /\b(senior|sr)\b/i },
  { rank: 2, label: "Junior", pattern: /\b(junior|jr|associate)\b/i },
];

const DEFAULT_LEVEL = { rank: 3, label: "Mid-level" };

export function getSeniority(designation?: string) {
  const text = designation?.trim() ?? "";
  const level = LEVELS.find((item) => item.pattern.test(text));
  return level ? { rank: level.rank, label: level.label } : DEFAULT_LEVEL;
}

export function getSeniorityRank(designation?: string) {
  return getSeniority(designation).rank;
}

// Which levels each level reports to, in order of preference.
// Mid-level (e.g. Software Developer) and Junior are separate branches under Senior;
// Trainees go under Juniors.
const MANAGER_PREFERENCE: Record<number, number[]> = {
  1: [2, 3, 4, 5], // Trainee -> Junior, else Mid, Senior, Lead
  2: [4, 5, 3], // Junior -> Senior, else Lead, Mid
  3: [4, 5], // Mid -> Senior, else Lead
  4: [5], // Senior -> Lead
  5: [], // Lead -> Team Leader
};

/** Manager level for a given level, based on the levels present (null = Team Leader). */
export function getManagerRank(memberRank: number, presentRanks: number[]) {
  const present = new Set(presentRanks);
  return (
    (MANAGER_PREFERENCE[memberRank] ?? []).find((rank) => present.has(rank)) ??
    null
  );
}

type HierarchyMember = {
  id: number;
  name: string;
  designation?: string;
  reportsToEmployeeId?: number | null;
};

/**
 * Builds the reporting tree for one project.
 * Returns parentId -> direct reports (null = Team Leader).
 *
 * - Each employee reports to someone at their manager level (see
 *   MANAGER_PREFERENCE), using the first level present in the project.
 * - A chosen manager is kept only if they are at that level; otherwise the
 *   employee is spread evenly across the people at that level.
 * - The most senior level reports to the Team Leader.
 * Parents are always strictly more senior, so cycles are impossible.
 */
export function buildHierarchy<T extends HierarchyMember>(members: T[]) {
  const rank = (member: T) => getSeniorityRank(member.designation);

  const sorted = [...members].sort(
    (a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name)
  );
  const byId = new Map(members.map((member) => [member.id, member]));
  const children = new Map<number | null, T[]>();

  for (const member of sorted) {
    const memberRank = rank(member);
    const managerRank = getManagerRank(memberRank, sorted.map(rank));
    let parentId: number | null = null;

    if (managerRank !== null) {
      const nearestRank = managerRank;
      const preferred =
        member.reportsToEmployeeId != null
          ? byId.get(member.reportsToEmployeeId)
          : undefined;

      if (preferred && rank(preferred) === nearestRank) {
        parentId = preferred.id;
      } else {
        const candidates = sorted
          .filter((other) => rank(other) === nearestRank)
          .sort(
            (a, b) =>
              (children.get(a.id)?.length ?? 0) -
                (children.get(b.id)?.length ?? 0) || a.id - b.id
          );
        parentId = candidates[0].id;
      }
    }

    const list = children.get(parentId) ?? [];
    list.push(member);
    children.set(parentId, list);
  }

  return children;
}

/** Who a member would report to (null = Team Leader) once placed. */
export function findParentId<T extends HierarchyMember>(
  members: T[],
  memberId: number
) {
  for (const [parentId, list] of buildHierarchy(members)) {
    if (list.some((member) => member.id === memberId)) return parentId;
  }
  return null;
}
