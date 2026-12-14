"use client";

import { useEffect, useState } from "react";
import {
  projectsWorkService,
  settingsService,
  weeklyRequestsService,
} from "../../../lib/api/services";
import {
  checklistKey,
  nextId,
  type AppSettings,
  type ChecklistKey,
  type ChecklistOption,
  type OptionListKey,
  type SettingOption,
  type SettingsWorkType,
} from "../../../lib/settings";
import { scheduleSummary, type RequestSchedule } from "../../../lib/weeklyRequests";
import RequestScheduleForm from "../components/RequestScheduleForm";
import OptionListEditor, { Toggle } from "./OptionListEditor";

const SECTIONS = [
  { id: "general", label: "Organisation" },
  { id: "requests", label: "Automatic Requests" },
  { id: "workTypes", label: "Work Types" },
  { id: "resourceTypes", label: "Resource Types" },
  { id: "billingStatuses", label: "Billable Status" },
  { id: "designations", label: "Designations" },
  { id: "skills", label: "Skills" },
  { id: "skillLevels", label: "Skill Levels" },
  { id: "checklists", label: "Billing / Non-Billing Checklists" },
  { id: "reportSections", label: "Report Sections" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

/** Plain lists: where each one is used. */
const LIST_INFO: Record<
  OptionListKey,
  { title: string; description: string; placeholder: string; searchable?: boolean; systemNote?: string }
> = {
  resourceTypes: {
    title: "Resource Types",
    description:
      "Shown in the Resource Directory filter and the Billing Status field of My Team Update.",
    placeholder: "New resource type",
    systemNote: "Billable and Non-Billable are used in utilization and billing totals",
  },
  billingStatuses: {
    title: "Billable Status",
    description:
      "Options when adding an employee to work (Projects & Work, Utilization Gaps). Anything other than Billable counts as non-billable.",
    placeholder: "New billable status",
    systemNote: "Billable and Non-Billable are used in utilization and billing totals",
  },
  designations: {
    title: "Designations",
    description:
      "Options in My Team Update and suggestions when adding employees. The reporting hierarchy still uses the seniority words in each title (Senior, Junior, Trainee, ...).",
    placeholder: "New designation",
    searchable: true,
  },
  skills: {
    title: "Skills",
    description: "Skill Set options in My Team Update and suggestions when adding employees.",
    placeholder: "New skill",
    searchable: true,
  },
  skillLevels: {
    title: "Skill Levels",
    description: "Options for the Python Knowledge level in My Team Update (also shown in reports).",
    placeholder: "New skill level",
  },
};

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Settings screen (Reporting Manager only). Every change stays in a draft until
// "Save Changes"; "Discard" goes back to the saved values.
export default function SettingsScreen() {
  const [saved, setSaved] = useState<AppSettings | null>(null);
  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [section, setSection] = useState<SectionId>("general");
  const [typeUsage, setTypeUsage] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    settingsService
      .get()
      .then((settings) => {
        setSaved(settings);
        setDraft(settings);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load settings."));

    // Work types used by work items cannot be renamed or deleted.
    projectsWorkService
      .getAll()
      .then((data) => {
        const usage: Record<string, number> = {};
        data.workItems.forEach((item) => (usage[item.type] = (usage[item.type] ?? 0) + 1));
        setTypeUsage(usage);
      })
      .catch((err) => console.error("Unable to load work items:", err));
  }, []);

  if (!draft || !saved) {
    return (
      <div className="rounded-xl border border-[#E8E1ED] bg-white p-10 text-center text-sm text-gray-500">
        {error || "Loading settings..."}
      </div>
    );
  }

  const dirty = !sameJson(draft, saved);

  function change(next: Partial<AppSettings>) {
    setDraft((previous) => (previous ? { ...previous, ...next } : previous));
    setError("");
    setNotice("");
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const result = await settingsService.save(draft);
      setSaved(result);
      setDraft(result);
      // A changed schedule may already be due: send it now.
      if (result.requests.enabled) await weeklyRequestsService.runScheduler();
      setNotice("Settings saved. They apply across the app straight away.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the settings.");
    } finally {
      setBusy(false);
    }
  }

  async function resetAll() {
    setBusy(true);
    setError("");
    try {
      const result = await settingsService.reset();
      setSaved(result);
      setDraft(result);
      setConfirmReset(false);
      setNotice("All settings were reset to the defaults.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset the settings.");
    } finally {
      setBusy(false);
    }
  }

  const sectionDirty = (id: SectionId) => {
    if (id === "general") return draft.organisationName !== saved.organisationName;
    if (id === "checklists") {
      return (
        !sameJson(draft.billableChecklist, saved.billableChecklist) ||
        !sameJson(draft.nonBillableChecklist, saved.nonBillableChecklist)
      );
    }
    return !sameJson(draft[id], saved[id]);
  };

  const createOption = (name: string, list: SettingOption[]): SettingOption => ({
    id: nextId(list),
    name,
    isActive: true,
  });

  const createChecklistItem = (name: string, list: ChecklistOption[]): ChecklistOption => ({
    id: nextId(list),
    key: checklistKey(name, list),
    name,
    isActive: true,
  });

  const current = SECTIONS.find((item) => item.id === section)!;

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#34243F]">Settings</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage the lists, request schedule and report options used across the app. Only the
            Reporting Manager can see and change these settings.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="self-start rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 sm:self-auto"
        >
          Reset to Defaults
        </button>
      </div>

      {notice && !dirty && (
        <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">✓ {notice}</p>
      )}

      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Section menu */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1 overflow-x-auto rounded-xl border border-[#E8E1ED] bg-white p-2 shadow-sm lg:w-64 lg:shrink-0 lg:flex-col lg:self-start"
        >
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              aria-current={section === item.id ? "page" : undefined}
              className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium ${
                section === item.id
                  ? "bg-[#F1EAF7] text-[#68438A]"
                  : "text-gray-600 hover:bg-gray-50"
              }`}
            >
              {item.label}
              {sectionDirty(item.id) && (
                <span className="h-2 w-2 rounded-full bg-orange-500" title="Unsaved changes" />
              )}
            </button>
          ))}
        </nav>

        {/* Section content */}
        <section className="min-w-0 flex-1 rounded-xl border border-[#E8E1ED] bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-[#34243F]">{current.label}</h2>

          {section === "general" && (
            <div className="mt-4 max-w-lg">
              <label htmlFor="org-name" className="mb-1.5 block text-sm font-semibold text-gray-700">
                Organisation name
              </label>
              <input
                id="org-name"
                type="text"
                value={draft.organisationName}
                maxLength={80}
                onChange={(e) => change({ organisationName: e.target.value })}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#68438A]"
              />
              <p className="mt-1.5 text-xs text-gray-500">
                Shown in the page headers and in the footer of the PDF and Excel reports.
              </p>
            </div>
          )}

          {section === "requests" && (
            <div className="mt-4 space-y-5">
              <SettingRow
                title="Automatic requests"
                description="Send update requests to every Team Leader on the schedule below."
                checked={draft.requests.enabled}
                onChange={(enabled) => change({ requests: { ...draft.requests, enabled } })}
              />
              <SettingRow
                title="Deadline-day reminder"
                description="Remind Team Leaders on the deadline day if they have not submitted."
                checked={draft.requests.dueReminder}
                onChange={(dueReminder) => change({ requests: { ...draft.requests, dueReminder } })}
              />

              <div
                className={`rounded-xl border border-[#EEE6F4] bg-[#FBF9FD] p-4 ${
                  draft.requests.enabled ? "" : "opacity-60"
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#34243F]">Schedule</h3>
                  <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-700">
                    {scheduleSummary(draft.requests)}
                  </span>
                </div>
                <RequestScheduleForm
                  value={draft.requests}
                  saved={saved.requests}
                  onChange={(schedule: RequestSchedule) =>
                    change({ requests: { ...draft.requests, ...schedule } })
                  }
                />
                <p className="mt-3 text-xs text-gray-500">
                  A new schedule applies to requests sent from now on. Deadlines of requests already
                  sent can be changed one by one on the Requests screen.
                </p>
              </div>
            </div>
          )}

          {section === "workTypes" && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-gray-500">
                Work types offered when creating a work item in Projects &amp; Work. Inactive types
                are hidden for new work items; existing items keep their type.
              </p>
              <OptionListEditor<SettingsWorkType>
                items={draft.workTypes}
                onChange={(workTypes) => change({ workTypes })}
                addPlaceholder="New work type"
                systemNote="Project, Support, POC, Pre-Sales, R&D and Bench drive Reports and Utilization Gaps"
                createItem={(name, list) => ({
                  id: nextId(list),
                  name,
                  category: "Both",
                  isActive: true,
                })}
                lockReason={(item) =>
                  typeUsage[item.name]
                    ? `Used by ${typeUsage[item.name]} work item${typeUsage[item.name] > 1 ? "s" : ""}`
                    : undefined
                }
                isToggleLocked={(item) => item.name === "Bench"}
                renderExtra={(item, update) => (
                  <select
                    value={item.category}
                    aria-label={`Category of ${item.name}`}
                    onChange={(e) =>
                      update({ category: e.target.value as SettingsWorkType["category"] })
                    }
                    className="rounded-md border border-gray-200 px-2 py-1.5 text-sm outline-none focus:border-[#68438A]"
                  >
                    <option value="Billing">Billing</option>
                    <option value="Non-Billing">Non-Billing</option>
                    <option value="Both">Both</option>
                  </select>
                )}
              />
            </div>
          )}

          {(section === "resourceTypes" ||
            section === "billingStatuses" ||
            section === "designations" ||
            section === "skills" ||
            section === "skillLevels") && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-gray-500">{LIST_INFO[section].description}</p>
              <p className="text-xs text-gray-400">
                Inactive entries are hidden from new choices; records that already use them keep
                their value.
              </p>
              <OptionListEditor<SettingOption>
                key={section}
                items={draft[section]}
                onChange={(items) => change({ [section]: items } as Partial<AppSettings>)}
                createItem={createOption}
                addPlaceholder={LIST_INFO[section].placeholder}
                searchable={LIST_INFO[section].searchable}
                systemNote={LIST_INFO[section].systemNote}
                isToggleLocked={(item) => !!item.system}
              />
            </div>
          )}

          {section === "checklists" && (
            <div className="mt-4 space-y-6">
              <p className="text-sm text-gray-500">
                Items Team Leaders tick for each employee in My Team Update, depending on the
                employee&apos;s billing status.
              </p>
              {(
                [
                  ["billableChecklist", "Billing checklist (Billable employees)"],
                  ["nonBillableChecklist", "Non-Billing checklist (Non-Billable employees)"],
                ] as [ChecklistKey, string][]
              ).map(([key, title]) => (
                <div key={key}>
                  <h3 className="mb-2 text-sm font-bold text-[#34243F]">{title}</h3>
                  <OptionListEditor<ChecklistOption>
                    items={draft[key]}
                    onChange={(items) => change({ [key]: items } as Partial<AppSettings>)}
                    createItem={createChecklistItem}
                    addPlaceholder="New checklist item"
                  />
                </div>
              ))}
            </div>
          )}

          {section === "reportSections" && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-gray-500">
                Section titles and which sections appear on the Reports screen and in the PDF and
                Excel downloads.
              </p>
              <OptionListEditor
                items={draft.reportSections}
                onChange={(reportSections) => change({ reportSections })}
                allowDelete={false}
              />
            </div>
          )}
        </section>
      </div>

      {/* Save bar */}
      {(dirty || error) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8E1ED] bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className={`text-sm ${error ? "text-red-700" : "text-gray-600"}`} role={error ? "alert" : undefined}>
              {error || "You have unsaved changes."}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setDraft(saved);
                  setError("");
                }}
                disabled={busy || !dirty}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={save}
                disabled={busy || !dirty}
                className="rounded-lg bg-[#68438A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#55346F] disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset confirmation */}
      {confirmReset && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="border-b border-gray-100 px-5 py-3">
              <h2 className="text-lg font-bold text-[#38234F]">Reset all settings?</h2>
            </div>
            <p className="px-5 py-4 text-sm text-gray-700">
              Every list, the request schedule, report sections and the organisation name go back to
              the original values. Employee and project data is not changed.
            </p>
            <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={resetAll}
                disabled={busy}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                Yes, Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-gray-200 px-4 py-3">
      <div>
        <p className="text-sm font-semibold text-[#38234F]">{title}</p>
        <p className="mt-0.5 text-xs text-gray-500">{description}</p>
      </div>
      <div className="flex items-center gap-2 pt-0.5">
        <span className={`text-xs font-semibold ${checked ? "text-green-700" : "text-gray-500"}`}>
          {checked ? "On" : "Off"}
        </span>
        <Toggle checked={checked} onChange={onChange} label={title} />
      </div>
    </div>
  );
}
