// Excel export of the Team Allocation & Utilization Report: one sheet per
// report section, styled like the PDF.

import ExcelJS from "exceljs";
import { formatReportDate, sectionTitle, type ReportProject, type TeamReport } from "./teamReport";

const MAROON = "FF9E5566";
const NAVY = "FF153D70";
const TOTAL = "FFDFE6F2";
const BORDER = "FFE8CDD6";

type Column = { header: string; key: string; width: number; percent?: boolean; number?: boolean };

function addTableSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  title: string,
  columns: Column[],
  rows: Record<string, string | number>[],
  total?: Record<string, string | number>
) {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  sheet.columns = columns.map((column) => ({ key: column.key, width: column.width }));

  // Title
  sheet.mergeCells(1, 1, 1, columns.length);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 14, color: { argb: "FF261254" } };
  sheet.getRow(1).height = 24;

  // Header
  const header = sheet.getRow(3);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MAROON } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  header.height = 22;

  const styleRow = (row: ExcelJS.Row, bold = false, fill?: string) => {
    columns.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      cell.border = {
        top: { style: "thin", color: { argb: BORDER } },
        bottom: { style: "thin", color: { argb: BORDER } },
        left: { style: "thin", color: { argb: BORDER } },
        right: { style: "thin", color: { argb: BORDER } },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: column.percent || column.number ? "center" : "left",
        wrapText: true,
      };
      if (column.percent) cell.numFmt = "0%";
      if (bold) cell.font = { bold: true };
      if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    });
  };

  const toCells = (row: Record<string, string | number>) =>
    columns.map((column) => {
      const value = row[column.key];
      return column.percent && typeof value === "number" ? value / 100 : value;
    });

  rows.forEach((row) => styleRow(sheet.addRow(toCells(row))));
  if (rows.length === 0) sheet.addRow(["No data"]);
  if (total) styleRow(sheet.addRow(toCells(total)), true, TOTAL);

  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: columns.length } };
  return sheet;
}

function allocationRows(projects: ReportProject[]) {
  return projects.flatMap((project) =>
    project.members.map((member) => ({
      project: project.name,
      type: project.type,
      empId: member.empId,
      name: member.name,
      responsibility: member.responsibility,
      utilization: member.utilization,
    }))
  );
}

const allocationColumns: Column[] = [
  { header: "Project", key: "project", width: 26 },
  { header: "Type", key: "type", width: 12 },
  { header: "Emp ID", key: "empId", width: 11, number: true },
  { header: "Name", key: "name", width: 22 },
  { header: "Role / Responsibility", key: "responsibility", width: 60 },
  { header: "Utilization", key: "utilization", width: 13, percent: true },
];

function addSummarySheet(workbook: ExcelJS.Workbook, report: TeamReport) {
  const sheet = workbook.addWorksheet("Summary");
  sheet.columns = [{ width: 40 }, { width: 18 }];

  sheet.mergeCells("A1:B1");
  sheet.getCell("A1").value = report.title;
  sheet.getCell("A1").font = { bold: true, size: 16, color: { argb: "FF261254" } };
  sheet.getCell("A2").value = report.subtitle;
  sheet.getCell("A2").font = { italic: true, color: { argb: "FF6E6E78" } };
  sheet.getCell("A3").value = `${report.organisationName} · ${formatReportDate(report.date)}`;

  const rows: [string, number][] = [
    ["Total Employees", report.roster.length],
    ["Fully Allocated (100%+)", report.roster.filter((row) => row.utilization >= 100).length],
    ["With Available Capacity", report.trainingPool.length],
    ["Active Client Projects", report.client.projects.length],
    ["Client Projects – Approved Billing", report.client.approvedBilling],
    ["Client Projects – Billing FTE", report.client.billingFte],
    ["Client Projects – Support FTE", report.client.supportFte],
    ["Client Projects – Trainee FTE", report.client.traineeFte],
    ["Client Projects – Total FTE", report.client.totalFte],
    ["Active Pre-Sales Opportunities", report.presales.projects.length],
    ["Pre-Sales – Trained FTE", report.presales.trainedFte],
    ["Pre-Sales – Trainee FTE", report.presales.traineeFte],
    ["Pre-Sales – Total Allocated FTE", report.presales.totalFte],
    ["Pre-Sales – Approved Billing FTE", report.presales.approvedBilling],
  ];

  const header = sheet.getRow(5);
  ["Metric", "Value"].forEach((text, index) => {
    const cell = header.getCell(index + 1);
    cell.value = text;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  });
  rows.forEach(([label, value], index) => {
    const row = sheet.getRow(6 + index);
    row.getCell(1).value = label;
    row.getCell(2).value = value;
    row.getCell(2).alignment = { horizontal: "center" };
  });
}

/** Builds the workbook and starts the download. */
export async function downloadReportExcel(report: TeamReport, fileName: string) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Employee Utilization System";
  workbook.company = report.organisationName;
  workbook.created = report.date;

  addSummarySheet(workbook, report);

  if (sectionTitle(report, "roster")) {
    addTableSheet(
      workbook,
      "Full Roster",
      sectionTitle(report, "roster")!,
      [
        { header: "#", key: "index", width: 5, number: true },
        { header: "Emp ID", key: "empId", width: 11, number: true },
        { header: "Name", key: "name", width: 22 },
        { header: "Designation", key: "designation", width: 28 },
        { header: "Util.", key: "utilization", width: 9, percent: true },
        { header: "Skill Set", key: "skills", width: 36 },
        { header: "Python", key: "python", width: 15, number: true },
        { header: "Remarks", key: "remarks", width: 48 },
      ],
      report.roster.map((row, index) => ({ index: index + 1, ...row }))
    );
  }

  if (sectionTitle(report, "training")) {
    addTableSheet(
      workbook,
      "Training Pool",
      sectionTitle(report, "training")!,
      [
        { header: "Emp ID", key: "empId", width: 11, number: true },
        { header: "Name", key: "name", width: 22 },
        { header: "Training Status", key: "trainingStatus", width: 60 },
        { header: "Free Capacity", key: "freeCapacity", width: 15, percent: true },
      ],
      report.trainingPool
    );
  }

  const projectColumns = (approvedLabel: string): Column[] => [
    { header: "Project", key: "name", width: 28 },
    { header: approvedLabel, key: "approvedBilling", width: 16, number: true },
    { header: "Billing FTE", key: "billingFte", width: 12, number: true },
    { header: "Support FTE", key: "supportFte", width: 12, number: true },
    { header: "Trainee FTE", key: "traineeFte", width: 12, number: true },
    { header: "Total FTE", key: "totalFte", width: 12, number: true },
    { header: "Team Members", key: "resources", width: 14, number: true },
    { header: "Additional Support / Purpose", key: "purpose", width: 55 },
  ];
  const projectRow = (project: ReportProject) => ({
    name: project.name,
    approvedBilling: project.approvedBilling,
    billingFte: project.billingFte,
    supportFte: project.supportFte,
    traineeFte: project.traineeFte,
    totalFte: project.totalFte,
    resources: project.resources,
    purpose: project.purpose,
  });

  if (sectionTitle(report, "client")) {
    addTableSheet(
      workbook,
      "Client Projects",
      "Client Projects (Billable) – Resource Overview",
      projectColumns("Approved Billing"),
      report.client.projects.map(projectRow),
      {
        name: "TOTAL",
        approvedBilling: report.client.approvedBilling,
        billingFte: report.client.billingFte,
        supportFte: report.client.supportFte,
        traineeFte: report.client.traineeFte,
        totalFte: report.client.totalFte,
        resources: report.client.headcount,
        purpose: "",
      }
    );
  }

  if (sectionTitle(report, "client")) {
    addTableSheet(
      workbook,
      "Client Allocation",
      sectionTitle(report, "client")!,
      allocationColumns,
      allocationRows(report.client.projects)
    );
  }

  if (sectionTitle(report, "presales")) {
    addTableSheet(
      workbook,
      "Pre-Sales",
      sectionTitle(report, "presales")!,
      projectColumns("Approved Billing FTE"),
      report.presales.projects.map(projectRow),
      {
        name: "Total",
        approvedBilling: report.presales.approvedBilling,
        billingFte: report.presales.projects.reduce((t, p) => t + p.billingFte, 0),
        supportFte: report.presales.projects.reduce((t, p) => t + p.supportFte, 0),
        traineeFte: report.presales.traineeFte,
        totalFte: report.presales.totalFte,
        resources: report.presales.projects.reduce((t, p) => t + p.resources, 0),
        purpose: "",
      }
    );
  }

  if (sectionTitle(report, "presales")) {
    addTableSheet(
      workbook,
      "Pre-Sales Allocation",
      "Pre-Sales / Business Development – Team Allocation",
      allocationColumns,
      allocationRows(report.presales.projects)
    );
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
