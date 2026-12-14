// PDF export of the Team Allocation & Utilization Report, laid out like the
// leadership deck: 16:9 slides with a cover, contents, section dividers,
// roster, training pool, client projects and pre-sales.

import { GState, jsPDF } from "jspdf";
import { autoTable, type CellHookData, type RowInput, type UserOptions } from "jspdf-autotable";
import {
  formatFte,
  formatReportDate,
  teamLine,
  type ReportProject,
  type TeamReport,
} from "./teamReport";

type RGB = [number, number, number];

const W = 960;
const H = 540;
const MARGIN_X = 40;

const C = {
  maroon: [158, 85, 102] as RGB,
  title: [38, 18, 84] as RGB,
  logo: [29, 50, 100] as RGB,
  navy: [21, 61, 112] as RGB,
  text: [33, 33, 33] as RGB,
  muted: [110, 110, 120] as RGB,
  line: [232, 205, 214] as RGB,
  pinkRow: [248, 215, 222] as RGB,
  orange: [228, 140, 110] as RGB,
  lightBlue: [219, 234, 250] as RGB,
  mint: [220, 243, 231] as RGB,
  peach: [253, 232, 210] as RGB,
  lavender: [233, 222, 252] as RGB,
  gray: [238, 241, 245] as RGB,
  totalRow: [223, 230, 242] as RGB,
  white: [255, 255, 255] as RGB,
};

/** Footer line; the organisation name comes from Settings (set per download). */
let FOOTER = "Team Resource & Allocation — Confidential";
const LOGO_TEXT = "CHANGEPOND";
const LOGO_URL = "/changepond-logo.png";

const ROSTER_ROWS_PER_SLIDE = 12;
const MEMBER_ROWS_PER_SLIDE = 10;

type Assets = { cover: string; section: string; logo: string | null };

/* ---------- Backgrounds (drawn once on a canvas) ---------- */

function gradientImage(stops: [number, string][], diagonal: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const ctx = canvas.getContext("2d")!;
  const gradient = diagonal
    ? ctx.createLinearGradient(0, 0, 1600, 900)
    : ctx.createLinearGradient(0, 0, 1600, 0);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1600, 900);
  return canvas.toDataURL("image/jpeg", 0.92);
}

async function loadLogo(): Promise<string | null> {
  try {
    const response = await fetch(LOGO_URL);
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function loadAssets(): Promise<Assets> {
  return {
    cover: gradientImage(
      [
        [0, "#2a0f52"],
        [0.3, "#7a4a9e"],
        [0.65, "#a86486"],
        [1, "#e08a6a"],
      ],
      true
    ),
    section: gradientImage(
      [
        [0, "#1c0a42"],
        [0.4, "#5b2c74"],
        [0.7, "#7c4b9b"],
        [1, "#955a97"],
      ],
      false
    ),
    logo: await loadLogo(),
  };
}

/* ---------- Shared slide parts ---------- */

function setFill(doc: jsPDF, color: RGB) {
  doc.setFillColor(color[0], color[1], color[2]);
}
function setText(doc: jsPDF, color: RGB) {
  doc.setTextColor(color[0], color[1], color[2]);
}

function withOpacity(doc: jsPDF, opacity: number, draw: () => void) {
  doc.saveGraphicsState();
  doc.setGState(new GState({ opacity, "stroke-opacity": opacity }));
  draw();
  doc.restoreGraphicsState();
}

function dotGrid(doc: jsPDF, x: number, y: number, cols: number, rows: number) {
  withOpacity(doc, 0.35, () => {
    setFill(doc, C.white);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) doc.circle(x + c * 11, y + r * 11, 1.8, "F");
    }
  });
}

/** White logo box used on the dark slides. */
function logoBox(doc: jsPDF, assets: Assets) {
  setFill(doc, C.white);
  doc.rect(33, 19, 114, 21, "F");
  if (assets.logo) {
    doc.addImage(assets.logo, "PNG", 37, 22, 106, 15);
    return;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  setText(doc, C.logo);
  doc.text(LOGO_TEXT, 90, 33.5, { align: "center", charSpace: 1.6 });
}

/** Logo at the top right of content slides. */
function logoRight(doc: jsPDF, assets: Assets) {
  if (assets.logo) {
    doc.addImage(assets.logo, "PNG", W - 175, 16, 140, 20);
    return;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  setText(doc, C.logo);
  doc.text(LOGO_TEXT, W - 34, 33, { align: "right", charSpace: 2.2 });
}

function contentSlide(doc: jsPDF, assets: Assets, title: string, subtitle?: string) {
  doc.addPage();
  // Corner accent
  withOpacity(doc, 0.75, () => {
    doc.setFillColor(160, 100, 170);
    doc.circle(0, 0, 36, "F");
  });
  logoRight(doc, assets);

  doc.setFont("times", "bold");
  doc.setFontSize(24);
  setText(doc, C.title);
  doc.text(title, MARGIN_X - 8, 40);

  if (subtitle) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    setText(doc, C.muted);
    doc.text(doc.splitTextToSize(subtitle, W - 260)[0] ?? "", MARGIN_X - 8, 60);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  setText(doc, C.muted);
  doc.text(FOOTER, MARGIN_X - 8, H - 12);
}

function sectionSlide(doc: jsPDF, assets: Assets, number: string, title: string) {
  doc.addPage();
  doc.addImage(assets.section, "JPEG", 0, 0, W, H);
  logoBox(doc, assets);
  dotGrid(doc, W - 145, 22, 8, 8);

  doc.setFont("times", "bold");
  doc.setFontSize(42);
  setText(doc, C.orange);
  doc.text(number, 58, 205);

  doc.setFontSize(28);
  setText(doc, C.white);
  doc.text(title, 58, 245);
}

function tableBase(doc: jsPDF, assets: Assets, title: string): Partial<UserOptions> {
  return {
    theme: "grid",
    margin: { left: MARGIN_X - 12, right: MARGIN_X - 12, top: 80, bottom: 30 },
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: { top: 5, bottom: 5, left: 6, right: 6 },
      textColor: C.text,
      lineColor: C.line,
      lineWidth: 0.6,
      valign: "middle",
      overflow: "linebreak",
    },
    headStyles: { fillColor: C.maroon, textColor: C.white, fontStyle: "normal", fontSize: 9.5 },
    rowPageBreak: "avoid",
    // A table that runs past the slide continues on a new slide with the same chrome.
    willDrawPage: (data) => {
      if (data.pageNumber > 1) contentSlideChrome(doc, assets, `${title} (cont.)`);
    },
  };
}

/** Chrome for a page that autotable added itself (it already created the page). */
function contentSlideChrome(doc: jsPDF, assets: Assets, title: string) {
  withOpacity(doc, 0.75, () => {
    doc.setFillColor(160, 100, 170);
    doc.circle(0, 0, 36, "F");
  });
  logoRight(doc, assets);
  doc.setFont("times", "bold");
  doc.setFontSize(24);
  setText(doc, C.title);
  doc.text(title, MARGIN_X - 8, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  setText(doc, C.muted);
  doc.text(FOOTER, MARGIN_X - 8, H - 12);
}

function emptyNote(doc: jsPDF, y: number, text: string) {
  doc.setFont("helvetica", "italic");
  doc.setFontSize(11);
  setText(doc, C.muted);
  doc.text(text, MARGIN_X, y);
}

/** Splits rows into evenly filled slides of at most `size` rows. */
function chunk<T>(list: T[], size: number): T[][] {
  if (list.length === 0) return [[]];
  const pages = Math.ceil(list.length / size);
  const perPage = Math.ceil(list.length / pages);
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += perPage) out.push(list.slice(i, i + perPage));
  return out;
}

function utilizationCell(data: CellHookData, columnIndex: number) {
  if (data.section === "body" && data.column.index === columnIndex) {
    data.cell.styles.textColor = C.maroon;
    data.cell.styles.halign = "center";
  }
}

/* ---------- Summary cards ---------- */

type Card = { value: string; label: string; fill: RGB; dark?: boolean };

function cardRow(doc: jsPDF, cards: Card[], joiners: string[], y: number) {
  const gap = 34;
  const width = (W - 2 * (MARGIN_X - 12) - gap * (cards.length - 1)) / cards.length;
  cards.forEach((card, index) => {
    const x = MARGIN_X - 12 + index * (width + gap);
    setFill(doc, card.fill);
    doc.roundedRect(x, y, width, 52, 8, 8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    setText(doc, card.dark ? C.white : C.title);
    doc.text(card.value, x + width / 2, y + 22, { align: "center" });

    doc.setFontSize(8.5);
    setText(doc, card.dark ? C.white : C.text);
    doc.text(doc.splitTextToSize(card.label, width - 12), x + width / 2, y + 37, { align: "center" });

    const joiner = joiners[index];
    if (joiner && index < cards.length - 1) {
      doc.setFontSize(18);
      setText(doc, C.text);
      doc.text(joiner, x + width + gap / 2, y + 31, { align: "center" });
    }
  });
}

function tableTitleBar(doc: jsPDF, text: string, y: number) {
  setFill(doc, C.maroon);
  doc.rect(MARGIN_X - 12, y, W - 2 * (MARGIN_X - 12), 22, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  setText(doc, C.white);
  doc.text(text, MARGIN_X, y + 14.5);
}

/** Coloured column headers like the leadership deck. */
function headerTint(fills: (RGB | null)[]) {
  return (data: CellHookData) => {
    if (data.section !== "head") return;
    const fill = fills[data.column.index];
    if (fill) {
      data.cell.styles.fillColor = fill;
      data.cell.styles.textColor = C.text;
    } else {
      data.cell.styles.fillColor = C.navy;
      data.cell.styles.textColor = C.white;
    }
    data.cell.styles.fontStyle = "bold";
    data.cell.styles.halign = "center";
  };
}

/* ---------- Slides ---------- */

function coverSlide(doc: jsPDF, assets: Assets, report: TeamReport) {
  doc.addImage(assets.cover, "JPEG", 0, 0, W, H);
  logoBox(doc, assets);
  dotGrid(doc, 36, 380, 8, 8);

  doc.setFont("times", "bold");
  doc.setFontSize(38);
  setText(doc, C.white);
  doc.text(report.title, 72, 248);

  doc.setDrawColor(C.orange[0], C.orange[1], C.orange[2]);
  doc.setLineWidth(2.5);
  doc.line(70, 312, 226, 312);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(13);
  doc.setTextColor(245, 225, 235);
  doc.text(report.subtitle, 75, 346);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(formatReportDate(report.date), 75, 368);
}

function contentsSlide(doc: jsPDF, assets: Assets, report: TeamReport) {
  doc.addPage();
  doc.addImage(assets.section, "JPEG", 0, 0, W, H);
  logoBox(doc, assets);
  dotGrid(doc, W - 145, 22, 8, 8);

  doc.setFont("times", "bold");
  doc.setFontSize(28);
  setText(doc, C.white);
  doc.text("Table of Contents", 72, 118);

  report.sections.forEach((section, index) => {
    const y = 180 + index * 56;
    doc.setFont("times", "bold");
    doc.setFontSize(20);
    setText(doc, C.orange);
    doc.text(String(index + 1).padStart(2, "0"), 76, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(14);
    setText(doc, C.white);
    doc.text(section.name, 133, y - 2);
  });
}

function rosterSlides(doc: jsPDF, assets: Assets, report: TeamReport) {
  const pages = chunk(report.roster, ROSTER_ROWS_PER_SLIDE);
  let index = 0;

  pages.forEach((rows, page) => {
    const title = `Utilization Summary — Full Roster${pages.length > 1 ? ` (${page + 1}/${pages.length})` : ""}`;
    contentSlide(doc, assets, title, "Every team member: designation, utilization %, status, and remarks");

    if (rows.length === 0) {
      emptyNote(doc, 110, "No employees found.");
      return;
    }

    autoTable(doc, {
      ...tableBase(doc, assets, title),
      startY: 74,
      head: [["#", "Emp ID", "Name", "Designation", "Util.", "Skill Set", "Python", "Remarks"]],
      body: rows.map((row) => [
        String(++index),
        row.empId,
        row.name,
        row.designation,
        `${row.utilization}%`,
        row.skills,
        row.python,
        row.remarks,
      ]),
      columnStyles: {
        0: { cellWidth: 26, halign: "center" },
        1: { cellWidth: 52, halign: "center" },
        2: { cellWidth: 105 },
        3: { cellWidth: 125 },
        4: { cellWidth: 46, halign: "center" },
        5: { cellWidth: 190 },
        6: { cellWidth: 64, halign: "center" },
        7: { fontStyle: "italic" },
      },
    });
  });
}

function trainingSlides(doc: jsPDF, assets: Assets, report: TeamReport) {
  const title = "Training Pool & Available Capacity";
  contentSlide(doc, assets, title, "Trainees and partially-free team members available for project work");

  if (report.trainingPool.length === 0) {
    emptyNote(doc, 110, "Everyone is fully allocated — no available capacity right now.");
    return;
  }

  autoTable(doc, {
    ...tableBase(doc, assets, title),
    startY: 88,
    head: [["Emp ID", "Name", "Training Status", "Free Capacity"]],
    body: report.trainingPool.map((row) => [row.empId, row.name, row.trainingStatus, `${row.freeCapacity}%`]),
    alternateRowStyles: { fillColor: C.pinkRow },
    bodyStyles: { fillColor: C.white, minCellHeight: 30, fontSize: 10.5 },
    columnStyles: {
      0: { cellWidth: 56, halign: "center" },
      1: { cellWidth: 135 },
      3: { cellWidth: 200, halign: "center" },
    },
    didParseCell: (data) => utilizationCell(data, 3),
  });
}

function teamSlides(doc: jsPDF, assets: Assets, project: ReportProject) {
  const pages = chunk(project.members, MEMBER_ROWS_PER_SLIDE);
  pages.forEach((rows, page) => {
    const title = `${project.name}${pages.length > 1 ? ` (${page + 1}/${pages.length})` : ""}`;
    contentSlide(doc, assets, title, project.purpose);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(13);
    setText(doc, C.text);
    doc.text(teamLine(project), MARGIN_X - 12, 86);

    autoTable(doc, {
      ...tableBase(doc, assets, title),
      startY: 100,
      head: [["Emp ID", "Name", "Role / Responsibility", "Utilization"]],
      body: rows.map((row) => [row.empId, row.name, row.responsibility, `${row.utilization}%`]),
      bodyStyles: { minCellHeight: 28, fontSize: 10 },
      columnStyles: {
        0: { cellWidth: 56, halign: "center" },
        1: { cellWidth: 120 },
        3: { cellWidth: 100, halign: "center" },
      },
      didParseCell: (data) => utilizationCell(data, 3),
    });
  });
}

function clientSummarySlide(doc: jsPDF, assets: Assets, report: TeamReport) {
  const { client } = report;
  const title = "Executive Summary – Client Projects";
  contentSlide(doc, assets, title);

  cardRow(
    doc,
    [
      { value: String(client.projects.length), label: "Active Client Projects", fill: C.maroon, dark: true },
      { value: formatFte(client.billingFte), label: "Billing FTE", fill: C.lightBlue },
      { value: formatFte(client.supportFte), label: "Support FTE", fill: C.peach },
      { value: formatFte(client.traineeFte), label: "Trainee FTE", fill: C.lavender },
      {
        value: formatFte(client.totalFte),
        label: `Total FTE on Live Projects (${client.headcount} people)`,
        fill: C.mint,
      },
    ],
    ["", "+", "+", "="],
    56
  );

  tableTitleBar(doc, "Client Projects (Billable) – Resource Overview", 120);

  if (client.projects.length === 0) {
    emptyNote(doc, 166, "No active client projects.");
    return;
  }

  const body: RowInput[] = client.projects.map((project) => [
    project.name,
    formatFte(project.approvedBilling),
    formatFte(project.billingFte),
    formatFte(project.supportFte),
    formatFte(project.traineeFte),
    formatFte(project.totalFte),
    String(project.resources),
    project.purpose,
  ]);

  autoTable(doc, {
    ...tableBase(doc, assets, title),
    startY: 142,
    head: [
      [
        "Project",
        "Approved Billing",
        "Billing FTE",
        "Support FTE",
        "Trainee FTE",
        "Total FTE",
        "Team Members",
        "Additional Support / Purpose",
      ],
    ],
    body,
    foot: [
      [
        "TOTAL",
        formatFte(client.approvedBilling),
        formatFte(client.billingFte),
        formatFte(client.supportFte),
        formatFte(client.traineeFte),
        formatFte(client.totalFte),
        String(client.headcount),
        "",
      ],
    ],
    footStyles: { fillColor: C.totalRow, textColor: C.text, fontStyle: "bold", halign: "center" },
    bodyStyles: { fontSize: 9.5, halign: "center" },
    columnStyles: {
      0: { cellWidth: 140, halign: "left", fontStyle: "bold" },
      1: { cellWidth: 82 },
      2: { cellWidth: 78 },
      3: { cellWidth: 78 },
      4: { cellWidth: 78 },
      5: { cellWidth: 72 },
      6: { cellWidth: 72 },
      7: { halign: "left", fontSize: 8.5 },
    },
    didParseCell: (data) => {
      headerTint([null, C.lightBlue, C.mint, C.peach, C.lavender, C.mint, C.lightBlue, null])(data);
      if (data.section === "foot" && data.column.index === 0) data.cell.styles.halign = "left";
    },
  });
}

function presalesSummarySlide(doc: jsPDF, assets: Assets, report: TeamReport) {
  const { presales } = report;
  const title = "Executive Summary – Pre-Sales / Business Development Activity";
  contentSlide(doc, assets, title);

  cardRow(
    doc,
    [
      { value: String(presales.projects.length), label: "Active Opportunities", fill: C.maroon, dark: true },
      { value: `${formatFte(presales.trainedFte)} FTE`, label: "Trained FTE", fill: C.mint },
      { value: `${formatFte(presales.traineeFte)} FTE`, label: "Backup / Trainee FTE", fill: C.lavender },
      { value: `${formatFte(presales.totalFte)} FTE`, label: "Total Allocated FTE", fill: C.lightBlue },
      { value: `${formatFte(presales.approvedBilling)} FTE`, label: "Approved Billing FTE", fill: C.gray },
    ],
    [],
    56
  );

  // Purpose banner
  doc.setDrawColor(235, 220, 240);
  doc.setFillColor(249, 244, 251);
  doc.roundedRect(MARGIN_X - 12, 120, W - 2 * (MARGIN_X - 12), 34, 6, 6, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  setText(doc, C.text);
  doc.text(
    "Purpose: Active resources supporting POC development, solution preparation, hands-on training and readiness for future billing opportunities.",
    W / 2,
    141,
    { align: "center", maxWidth: W - 120 }
  );

  tableTitleBar(doc, "Pre-Sales / Business Development – Opportunity Overview", 166);

  if (presales.projects.length === 0) {
    emptyNote(doc, 212, "No active pre-sales opportunities.");
    return;
  }

  autoTable(doc, {
    ...tableBase(doc, assets, title),
    startY: 188,
    head: [["Project / Opportunity", "Approved Billing FTE", "Trained FTE", "Trainee FTE", "Total Allocated FTE", "Current Purpose"]],
    body: presales.projects.map((project) => [
      project.name,
      formatFte(project.approvedBilling),
      formatFte(round2(project.billingFte + project.supportFte)),
      formatFte(project.traineeFte),
      formatFte(project.totalFte),
      project.purpose,
    ]),
    foot: [
      [
        "Total",
        formatFte(presales.approvedBilling),
        formatFte(presales.trainedFte),
        formatFte(presales.traineeFte),
        formatFte(presales.totalFte),
        "—",
      ],
    ],
    footStyles: { fillColor: C.totalRow, textColor: C.text, fontStyle: "bold", halign: "center" },
    bodyStyles: { fontSize: 9.5, halign: "center" },
    columnStyles: {
      0: { cellWidth: 175, halign: "left", fontStyle: "bold" },
      1: { cellWidth: 110 },
      2: { cellWidth: 110 },
      3: { cellWidth: 110 },
      4: { cellWidth: 115 },
      5: { halign: "left", fontSize: 9 },
    },
    didParseCell: (data) => {
      headerTint([null, C.lightBlue, C.mint, C.lavender, C.mint, null])(data);
      if (data.section === "foot" && data.column.index === 0) data.cell.styles.halign = "left";
    },
  });

  // Key takeaway
  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300;
  if (lastY < H - 90) {
    const y = lastY + 18;
    doc.setDrawColor(240, 228, 190);
    doc.setFillColor(250, 247, 234);
    doc.roundedRect(MARGIN_X - 12, y, W - 2 * (MARGIN_X - 12), 42, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(90, 50, 130);
    doc.text("Key Takeaway", MARGIN_X, y + 25);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    setText(doc, C.text);
    const takeaway =
      presales.approvedBilling > 0
        ? `${formatFte(presales.approvedBilling)} FTE of approved billing is associated with these opportunities; the remaining ${formatFte(
            Math.max(0, round2(presales.totalFte - presales.approvedBilling))
          )} FTE supports pre-sales work, capability building and future project readiness.`
        : "No approved billing is currently associated with these opportunities. Resources are intentionally allocated for active pre-sales work, capability building and future project readiness — not free/unallocated capacity.";
    const lines = doc.splitTextToSize(takeaway, W - 2 * MARGIN_X - 100) as string[];
    doc.text(lines, MARGIN_X + 92, y + 21 - (lines.length - 1) * 5.5 + 3);
  }
}

const round2 = (value: number) => Math.round(value * 100) / 100;

function pageNumbers(doc: jsPDF) {
  const total = doc.getNumberOfPages();
  for (let page = 2; page <= total; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 160);
    doc.text(String(page), W - 30, H - 12, { align: "right" });
  }
}

/** Builds the PDF and starts the download. */
export async function downloadReportPdf(report: TeamReport, fileName: string) {
  const assets = await loadAssets();
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: [W, H] });
  doc.setProperties({ title: report.title, subject: report.subtitle });

  FOOTER = `Team Resource & Allocation — ${report.organisationName} — Confidential`;

  coverSlide(doc, assets, report);
  if (report.sections.length > 0) contentsSlide(doc, assets, report);

  // Only the sections switched on in Settings, numbered in order.
  report.sections.forEach((section, index) => {
    sectionSlide(doc, assets, String(index + 1).padStart(2, "0"), section.name);
    if (section.id === "roster") rosterSlides(doc, assets, report);
    if (section.id === "training") trainingSlides(doc, assets, report);
    if (section.id === "client") {
      clientSummarySlide(doc, assets, report);
      report.client.projects.forEach((project) => teamSlides(doc, assets, project));
    }
    if (section.id === "presales") {
      presalesSummarySlide(doc, assets, report);
      report.presales.projects.forEach((project) => teamSlides(doc, assets, project));
    }
  });

  pageNumbers(doc);
  doc.save(fileName);
}
