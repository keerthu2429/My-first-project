// Excel export of the Audit Trail (mock mode; the backend builds it at GET /audit-logs/export).

import ExcelJS from "exceljs";
import { formatAuditDate, formatAuditTime, roleLabel, type AuditRecord } from "./auditTrail";

const PURPLE = "FF68438A";
const BORDER = "FFE8E1ED";

export async function buildAuditExcel(records: AuditRecord[], filterText: string): Promise<Blob> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Audit Trail", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const columns = [
    { header: "Date", width: 14 },
    { header: "Time", width: 11 },
    { header: "Changed By", width: 24 },
    { header: "Role", width: 18 },
    { header: "Action", width: 28 },
    { header: "Details", width: 80 },
  ];
  sheet.columns = columns.map((column) => ({ width: column.width }));

  sheet.mergeCells(1, 1, 1, columns.length);
  sheet.getCell(1, 1).value = "Audit Trail";
  sheet.getCell(1, 1).font = { name: "Arial", bold: true, size: 14, color: { argb: PURPLE } };
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell(2, 1).value = `${filterText} · ${records.length} record${records.length === 1 ? "" : "s"} · Downloaded ${new Date().toLocaleString("en-GB")}`;
  sheet.getCell(2, 1).font = { name: "Arial", size: 9, color: { argb: "FF6B7280" } };

  const header = sheet.getRow(4);
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.header;
    cell.font = { name: "Arial", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PURPLE } };
    cell.alignment = { vertical: "middle" };
  });
  header.height = 20;

  records.forEach((record) => {
    const row = sheet.addRow([
      formatAuditDate(record.timestamp),
      formatAuditTime(record.timestamp),
      record.changedBy.name,
      roleLabel(record.changedBy.role),
      record.action,
      record.details,
    ]);
    row.eachCell((cell) => {
      cell.font = { name: "Arial", size: 10 };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.border = { bottom: { style: "thin", color: { argb: BORDER } } };
    });
  });

  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: columns.length } };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
