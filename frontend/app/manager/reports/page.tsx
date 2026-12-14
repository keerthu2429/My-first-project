"use client";

import { useEffect, useState } from "react";
import ManagerHeader from "../components/ManagerHeader";
import { useSettings } from "../../../lib/useSettings";
import type { ReportSectionId } from "../../../lib/settings";
import ManagerSidebar from "../components/ManagerSidebar";
import { reportsService } from "../../../lib/api/services";
import {
  buildTeamReport,
  formatFte,
  formatReportDate,
  teamLine,
  type ReportProject,
  type TeamReport,
} from "../../../lib/reports/teamReport";


export default function ReportsPage() {
  const [activeMenu, setActiveMenu] = useState("Reports");
  const [report, setReport] = useState<TeamReport | null>(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // Sections, their titles and the organisation name come from Settings.
  const settings = useSettings();
  const [chosenTab, setTab] = useState<ReportSectionId | null>(null);
  const [busy, setBusy] = useState<"pdf" | "excel" | null>(null);
  const [notice, setNotice] = useState("");

  // Build the report from the current employee and project data.
  useEffect(() => {
    let cancelled = false;
    reportsService
      .getSource()
      .then((source) => {
        if (!cancelled) {
          setReport(buildTeamReport(source, new Date(), settings));
          setError("");
        }
      })
      .catch((err) => {
        console.error("Unable to build the report:", err);
        if (!cancelled) setError("Unable to load the report data. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, settings]);

  async function download(kind: "pdf" | "excel") {
    if (busy) return;
    setBusy(kind);
    setNotice("");
    setError("");
    try {
      // Always export the latest data.
      const fresh = buildTeamReport(await reportsService.getSource(), new Date(), settings);
      setReport(fresh);
      const stamp = fresh.date.toISOString().slice(0, 10);
      if (kind === "pdf") {
        const { downloadReportPdf } = await import("../../../lib/reports/reportPdf");
        await downloadReportPdf(fresh, `Team_Allocation_Utilization_Report_${stamp}.pdf`);
      } else {
        const { downloadReportExcel } = await import("../../../lib/reports/reportExcel");
        await downloadReportExcel(fresh, `Team_Allocation_Utilization_Report_${stamp}.xlsx`);
      }
      setNotice(`${kind === "pdf" ? "PDF" : "Excel"} report downloaded.`);
    } catch (err) {
      console.error("Unable to export the report:", err);
      setError("Unable to create the report file. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  // The chosen tab, or the first section that is switched on.
  const tab =
    report?.sections.find((section) => section.id === chosenTab)?.id ?? report?.sections[0]?.id ?? null;

  const fullyAllocated = report?.roster.filter((row) => row.utilization >= 100).length ?? 0;

  return (
    <div className="min-h-screen bg-[#F8F6FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-7">
            <h1 className="text-2xl font-bold text-[#34243F]">Reports</h1>
            <p className="mt-1 text-sm text-gray-500">
              Download the Team Allocation &amp; Utilization Report built from the latest employee and
              project details.
            </p>
          </div>

          {/* Report card */}
          <section className="mb-7 overflow-hidden rounded-xl border border-[#E8E1ED] bg-white shadow-sm">
            <div className="bg-gradient-to-r from-[#2a0f52] via-[#7a4a9e] to-[#e08a6a] px-6 py-6 text-white">
              <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
                Leadership Report
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold">
                Team Allocation &amp; Utilization Report
              </h2>
              <p className="mt-1 text-sm italic text-white/85">
                Prepared for Delivery Leadership Review
                {report ? ` · ${formatReportDate(report.date)}` : ""}
              </p>
            </div>

            <div className="flex flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between">
              <p className="text-sm text-gray-600">
                Includes: Full Roster, Training Pool &amp; Available Capacity, Client Project
                allocation and Pre-Sales / Business Development activity.
              </p>
              <div className="flex shrink-0 gap-3">
                <button
                  type="button"
                  onClick={() => download("pdf")}
                  disabled={!report || !!busy}
                  className="rounded-lg bg-[#68438A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#54336F] disabled:opacity-60"
                >
                  {busy === "pdf" ? "Preparing PDF..." : "⬇ Download PDF"}
                </button>
                <button
                  type="button"
                  onClick={() => download("excel")}
                  disabled={!report || !!busy}
                  className="rounded-lg border border-green-600 px-5 py-2.5 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-60"
                >
                  {busy === "excel" ? "Preparing Excel..." : "⬇ Download Excel"}
                </button>
              </div>
            </div>

            {(notice || error) && (
              <div className="px-6 pb-5">
                {notice && (
                  <p className="rounded-lg bg-green-50 px-4 py-2.5 text-sm text-green-700">✓ {notice}</p>
                )}
                {error && (
                  <p className="flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
                    {error}
                    <button
                      type="button"
                      onClick={() => setReloadKey((key) => key + 1)}
                      className="font-semibold underline"
                    >
                      Retry
                    </button>
                  </p>
                )}
              </div>
            )}
          </section>

          {!report ? (
            !error && (
              <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
                Preparing report...
              </div>
            )
          ) : (
            <>
              {/* Summary */}
              <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-5">
                <Stat label="Total Employees" value={String(report.roster.length)} />
                <Stat label="Fully Allocated" value={String(fullyAllocated)} tone="text-green-600" />
                <Stat
                  label="Available Capacity"
                  value={String(report.trainingPool.length)}
                  tone="text-orange-600"
                />
                <Stat
                  label="Client Projects"
                  value={String(report.client.projects.length)}
                  hint={`${formatFte(report.client.totalFte)} FTE allocated`}
                />
                <Stat
                  label="Pre-Sales Opportunities"
                  value={String(report.presales.projects.length)}
                  hint={`${formatFte(report.presales.totalFte)} FTE allocated`}
                />
              </div>

              {/* Preview */}
              <section className="rounded-xl border border-[#E8E1ED] bg-white p-4 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-wrap gap-2">
                  {report.sections.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                        tab === item.id
                          ? "bg-[#68438A] text-white"
                          : "bg-[#F5F0F9] text-[#68438A] hover:bg-[#EEE6F4]"
                      }`}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>

                {report.sections.length === 0 && (
                  <p className="py-8 text-center text-sm text-gray-500">
                    All report sections are switched off in Settings.
                  </p>
                )}

                {tab === "roster" && (
                  <PreviewTable
                    head={["#", "Emp ID", "Name", "Designation", "Util.", "Skill Set", "Python", "Remarks"]}
                    rows={report.roster.map((row, index) => [
                      String(index + 1),
                      row.empId,
                      row.name,
                      row.designation,
                      `${row.utilization}%`,
                      row.skills,
                      row.python,
                      row.remarks,
                    ])}
                    empty="No employees found."
                  />
                )}

                {tab === "training" && (
                  <PreviewTable
                    head={["Emp ID", "Name", "Training Status", "Free Capacity"]}
                    rows={report.trainingPool.map((row) => [
                      row.empId,
                      row.name,
                      row.trainingStatus,
                      `${row.freeCapacity}%`,
                    ])}
                    empty="Everyone is fully allocated."
                  />
                )}

                {tab === "client" && (
                  <ProjectsPreview projects={report.client.projects} empty="No active client projects." />
                )}

                {tab === "presales" && (
                  <ProjectsPreview
                    projects={report.presales.projects}
                    empty="No active pre-sales opportunities."
                  />
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = "text-[#68438A]",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-[#E8E1ED] bg-white p-5 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-2 text-3xl font-bold ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

function PreviewTable({ head, rows, empty }: { head: string[]; rows: string[][]; empty: string }) {
  if (rows.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-[#F1E3E8]">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="bg-[#9E5566] text-white">
            {head.map((cell) => (
              <th key={cell} className="px-3 py-2.5 font-semibold">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1E3E8]">
          {rows.map((row, index) => (
            <tr key={index} className="hover:bg-[#FBF6F8]">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2.5 align-top text-gray-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProjectsPreview({ projects, empty }: { projects: ReportProject[]; empty: string }) {
  if (projects.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">{empty}</p>;
  }
  return (
    <div className="space-y-6">
      {projects.map((project) => (
        <div key={project.id}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-lg font-bold text-[#261254]">
              {project.name}{" "}
              <span className="font-sans text-xs font-semibold text-gray-400">{project.type}</span>
            </h3>
            <p className="text-sm text-gray-600">{teamLine(project)}</p>
          </div>
          <p className="mb-3 text-sm italic text-gray-500">{project.purpose}</p>
          <PreviewTable
            head={["Emp ID", "Name", "Role / Responsibility", "Utilization"]}
            rows={project.members.map((member) => [
              member.empId,
              member.name,
              member.responsibility,
              `${member.utilization}%`,
            ])}
            empty="No team members."
          />
        </div>
      ))}
    </div>
  );
}
