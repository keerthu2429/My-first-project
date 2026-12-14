// Application settings managed by the Reporting Manager on the Settings screen.
// Defaults come from data/settingsData.json; in mock mode the Manager's changes
// are saved in the browser (see settingsService in lib/api/services.ts).

import settingsDefaults from "../data/settingsData.json";
import type { WorkType } from "./api/types";
import { validateSchedule, type RequestSchedule } from "./weeklyRequests";

/** One entry of a managed list (skills, designations, ...). */
export type SettingOption = {
  id: number;
  name: string;
  isActive: boolean;
  /** Used by calculations or other screens: cannot be renamed or deleted. */
  system?: boolean;
};

/** A checklist item; `key` is what Team Leader updates store. */
export type ChecklistOption = SettingOption & { key: string };

export type ReportSectionId = "roster" | "training" | "client" | "presales";
export type ReportSection = { id: ReportSectionId; name: string; isActive: boolean };

export type SettingsWorkType = WorkType & { system?: boolean };

export type RequestSettings = RequestSchedule & {
  /** Automatic requests are sent at all. */
  enabled: boolean;
  /** Send Team Leaders a reminder on the deadline day. */
  dueReminder: boolean;
};

export type AppSettings = {
  organisationName: string;
  requests: RequestSettings;
  workTypes: SettingsWorkType[];
  resourceTypes: SettingOption[];
  billingStatuses: SettingOption[];
  designations: SettingOption[];
  skills: SettingOption[];
  skillLevels: SettingOption[];
  billableChecklist: ChecklistOption[];
  nonBillableChecklist: ChecklistOption[];
  reportSections: ReportSection[];
};

/** The plain option lists (same editor on the Settings screen). */
export type OptionListKey =
  | "resourceTypes"
  | "billingStatuses"
  | "designations"
  | "skills"
  | "skillLevels";

export type ChecklistKey = "billableChecklist" | "nonBillableChecklist";

export const DEFAULT_SETTINGS = settingsDefaults as AppSettings;

/** Names of the active entries, in order. */
export const activeNames = (list: { name: string; isActive: boolean }[]) =>
  list.filter((item) => item.isActive).map((item) => item.name);

/** Active entries of a list, plus `current` if it is no longer listed (keeps old values visible). */
export function optionsWith(list: { name: string; isActive: boolean }[], current?: string) {
  const names = activeNames(list);
  return current && !names.includes(current) ? [...names, current] : names;
}

/** Fills in anything missing (older saved copies) from the defaults. */
export function withDefaults(saved: Partial<AppSettings> | null | undefined): AppSettings {
  const base = structuredClone(DEFAULT_SETTINGS);
  if (!saved) return base;
  const merged: AppSettings = { ...base, ...saved, requests: { ...base.requests, ...saved.requests } };
  // Report sections are fixed: keep their ids and order, take saved names/toggles.
  merged.reportSections = base.reportSections.map(
    (section) => saved.reportSections?.find((item) => item.id === section.id) ?? section
  );
  return merged;
}

const clean = (value: string) => value.trim().replace(/\s+/g, " ");

function checkList(label: string, list: { name: string; isActive: boolean }[]) {
  const seen = new Set<string>();
  list.forEach((item) => {
    const name = clean(item.name);
    if (!name) throw new Error(`${label}: names cannot be empty.`);
    const key = name.toLowerCase();
    if (seen.has(key)) throw new Error(`${label}: "${name}" is listed twice.`);
    seen.add(key);
  });
  if (!list.some((item) => item.isActive)) {
    throw new Error(`${label}: keep at least one item active.`);
  }
}

/** Checks the whole settings object and returns a cleaned copy, or throws a readable error. */
export function validateSettings(input: AppSettings): AppSettings {
  const settings = structuredClone(input);
  settings.organisationName = clean(settings.organisationName ?? "");
  if (!settings.organisationName) throw new Error("Organisation name is required.");
  if (settings.organisationName.length > 80) {
    throw new Error("Organisation name must be 80 characters or fewer.");
  }

  const schedule = validateSchedule(settings.requests);
  settings.requests = {
    ...schedule,
    enabled: !!settings.requests.enabled,
    dueReminder: !!settings.requests.dueReminder,
  };

  const lists: [string, { name: string; isActive: boolean }[]][] = [
    ["Work types", settings.workTypes],
    ["Resource types", settings.resourceTypes],
    ["Billable status", settings.billingStatuses],
    ["Designations", settings.designations],
    ["Skills", settings.skills],
    ["Skill levels", settings.skillLevels],
    ["Billing checklist", settings.billableChecklist],
    ["Non-Billing checklist", settings.nonBillableChecklist],
    ["Report sections", settings.reportSections],
  ];
  lists.forEach(([label, list]) => {
    list.forEach((item) => (item.name = clean(item.name)));
    checkList(label, list);
  });

  // Required entries stay active (they drive calculations).
  [...settings.resourceTypes, ...settings.billingStatuses].forEach((item) => {
    if (item.system) item.isActive = true;
  });
  settings.workTypes.forEach((type) => {
    if (type.name === "Bench") type.isActive = true;
  });

  const categories = ["Billing", "Non-Billing"] as const;
  categories.forEach((category) => {
    const available = settings.workTypes.some(
      (type) => type.isActive && (type.category === category || type.category === "Both")
    );
    if (!available) throw new Error(`Work types: keep at least one active ${category} type.`);
  });

  return settings;
}

/** Next numeric id for a list. */
export const nextId = (list: { id: number }[]) =>
  list.reduce((max, item) => Math.max(max, item.id), 0) + 1;

/** Stable checklist key from a label, unique within the list. */
export function checklistKey(label: string, list: ChecklistOption[]) {
  const base =
    clean(label)
      .toLowerCase()
      .replace(/[^a-z0-9]+(.)?/g, (_, next: string | undefined) => (next ? next.toUpperCase() : ""))
      .replace(/^[^a-z]+/, "") || "item";
  let key = base;
  let n = 2;
  while (list.some((item) => item.key === key)) key = `${base}${n++}`;
  return key;
}
