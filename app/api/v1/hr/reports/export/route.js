import { NextResponse } from "next/server";
import path from "path";
import ExcelJS from "exceljs";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { fetchHRReportData, getISTDateStr } from "@/lib/reports/hrReportData";

const TEMPLATE_PATH = path.join(process.cwd(), "templates", "reports", "hr_reports_template.xlsx");

const SHEET_BY_TYPE = {
  in_out: "In & Out Report",
  movement: "Movement Report",
  late: "Late Report",
};

function toExcelDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "";
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toExcelTime(timeStr) {
  if (!timeStr || timeStr === "—") return null;
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return timeStr; // e.g. "End of Day"
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const mer = m[3]?.toUpperCase();
  if (mer === "PM" && h < 12) h += 12;
  if (mer === "AM" && h === 12) h = 0;
  return new Date(Date.UTC(1899, 11, 30, h, min, 0));
}

function formatMins(mins) {
  if (!mins || mins <= 0) return "-";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

function formatGeneratedAtIST() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} IST`;
}

function cloneStyle(style) {
  return style ? JSON.parse(JSON.stringify(style)) : {};
}

function snapshotRow(ws, rowNum, maxCol) {
  const row = ws.getRow(rowNum);
  const cells = [];
  for (let c = 1; c <= maxCol; c++) {
    const cell = row.getCell(c);
    cells.push({
      style: cloneStyle(cell.style),
      value: cell.value,
    });
  }
  return { height: row.height, cells };
}

export async function GET(req) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "in_out";
    const sheetName = SHEET_BY_TYPE[type] || SHEET_BY_TYPE.in_out;
    const todayStr = getISTDateStr();
    const startDateStr = searchParams.get("startDate") || todayStr;
    const endDateStr = searchParams.get("endDate") || todayStr;
    const departmentId = searchParams.get("department") || "";
    const search = searchParams.get("search") || "";

    const { departments, rows, summary } = await fetchHRReportData({
      instituteId: scope.instituteId,
      type,
      startDateStr,
      endDateStr,
      departmentId,
      search,
    });

    const deptLabel = departments.find((d) => String(d._id) === departmentId)?.name || "All";
    const generatedAt = formatGeneratedAtIST();

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(TEMPLATE_PATH);

    // Keep only the requested report sheet
    for (const ws of [...wb.worksheets]) {
      if (ws.name !== sheetName) {
        wb.removeWorksheet(ws.id);
      }
    }

    const ws = wb.getWorksheet(sheetName);
    if (!ws) {
      return NextResponse.json({ error: "Report template sheet not found" }, { status: 500 });
    }

    const maxCol = type === "in_out" ? 14 : type === "movement" ? 12 : 10;
    const dataTemplate = snapshotRow(ws, 10, maxCol);
    const footerTemplate = snapshotRow(ws, 18, maxCol);

    // Clear sample rows 10..18 before writing real data
    for (let r = 10; r <= 18; r++) {
      const row = ws.getRow(r);
      row.height = undefined;
      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        cell.value = null;
        cell.style = {};
      }
    }

    // Metadata Row 3
    ws.getCell("C3").value = toExcelDate(startDateStr);
    if (type === "late") {
      ws.getCell("E3").value = toExcelDate(endDateStr);
      ws.getCell("G3").value = deptLabel;
      ws.getCell("I3").value = generatedAt;
    } else if (type === "movement") {
      ws.getCell("F3").value = toExcelDate(endDateStr);
      ws.getCell("I3").value = deptLabel;
      ws.getCell("K3").value = generatedAt;
    } else {
      ws.getCell("F3").value = toExcelDate(endDateStr);
      ws.getCell("I3").value = deptLabel;
      ws.getCell("L3").value = generatedAt;
    }

    const startRow = 10;
    const endRow = rows.length > 0 ? startRow + rows.length - 1 : startRow;

    // Write data rows
    rows.forEach((r, idx) => {
      const rowNum = startRow + idx;
      const row = ws.getRow(rowNum);
      row.height = dataTemplate.height;

      for (let c = 1; c <= maxCol; c++) {
        row.getCell(c).style = cloneStyle(dataTemplate.cells[c - 1].style);
      }

      if (type === "in_out") {
        row.getCell(2).value = toExcelDate(r.date);
        row.getCell(3).value = r.employeeName;
        row.getCell(4).value = r.employeeCode;
        row.getCell(5).value = /^\d+$/.test(String(r.biometricId)) ? Number(r.biometricId) : r.biometricId;
        row.getCell(6).value = r.department;
        row.getCell(7).value = r.shift;
        row.getCell(8).value = toExcelTime(r.checkInTime);
        row.getCell(9).value = toExcelTime(r.checkOutTime);
        row.getCell(10).value = {
          formula: `IF(OR(H${rowNum}="",I${rowNum}=""),"-",TEXT(INT((I${rowNum}-H${rowNum})*24),"0")&"h "&TEXT(MOD(ROUND((I${rowNum}-H${rowNum})*1440,0),60),"00")&"m")`,
          result: formatMins(r.workMinutes),
        };
        row.getCell(11).value = Number(r.overtimeMinutes || 0);
        row.getCell(12).value = Number(r.earlyDepartureMinutes || 0);
        row.getCell(13).value = r.status;
        row.getCell(14).value = r.source;
      } else if (type === "movement") {
        row.getCell(2).value = toExcelDate(r.date);
        row.getCell(3).value = r.passNumber;
        row.getCell(4).value = r.employeeName;
        row.getCell(5).value = r.employeeCode;
        row.getCell(6).value = r.department;
        row.getCell(7).value = r.category;
        row.getCell(8).value = r.reason;
        row.getCell(9).value = toExcelTime(r.departureTime);
        row.getCell(10).value = toExcelTime(r.expectedReturnTime);
        row.getCell(11).value = r.actualDurationMinutes !== null && r.actualDurationMinutes !== undefined ? Number(r.actualDurationMinutes) : null;
        row.getCell(12).value = r.status;
      } else {
        row.getCell(2).value = toExcelDate(r.date);
        row.getCell(3).value = r.employeeName;
        row.getCell(4).value = r.employeeCode;
        row.getCell(5).value = r.department;
        row.getCell(6).value = r.shift;
        row.getCell(7).value = toExcelTime(r.checkInTime);
        row.getCell(8).value = Number(r.lateMinutes || 0);
        row.getCell(9).value = r.status;
        row.getCell(10).value = r.remarks || "";
      }
    });

    // Update KPI Row 7 & Footer Summary Row
    const footerRowNum = rows.length > 0 ? endRow + 1 : startRow + 1;
    const footerRow = ws.getRow(footerRowNum);
    footerRow.height = footerTemplate.height;
    for (let c = 1; c <= maxCol; c++) {
      footerRow.getCell(c).style = cloneStyle(footerTemplate.cells[c - 1].style);
    }

    if (type === "in_out") {
      const totalOt = summary.totalOvertimeMinutes ?? 0;
      const halfAbsent = (summary.halfDay ?? 0) + (summary.absent ?? 0);
      ws.getCell("B7").value = { formula: `COUNTA(D10:D${endRow})`, result: rows.length };
      ws.getCell("E7").value = { formula: `COUNTIF(M10:M${endRow}, "present")`, result: summary.present ?? 0 };
      ws.getCell("H7").value = { formula: `COUNTIF(M10:M${endRow}, "half_day")+COUNTIF(M10:M${endRow}, "absent")`, result: halfAbsent };
      ws.getCell("K7").value = {
        formula: `SUM(K10:K${endRow})&" mins ("&INT(SUM(K10:K${endRow})/60)&"h "&MOD(SUM(K10:K${endRow}),60)&"m)"`,
        result: `${totalOt} mins (${Math.floor(totalOt / 60)}h ${totalOt % 60}m)`,
      };

      footerRow.getCell(2).value = "TOTAL / SUMMARY";
      footerRow.getCell(3).value = { formula: `COUNTA(D10:D${endRow})&" Records"`, result: `${rows.length} Records` };
      footerRow.getCell(6).value = { formula: `"Present: "&COUNTIF(M10:M${endRow},"present")`, result: `Present: ${summary.present ?? 0}` };
      footerRow.getCell(8).value = {
        formula: `"Half Day + Absent: "&(COUNTIF(M10:M${endRow},"half_day")+COUNTIF(M10:M${endRow},"absent"))`,
        result: `Half Day + Absent: ${halfAbsent}`,
      };
      footerRow.getCell(10).value = "Overtime / Early:";
      footerRow.getCell(11).value = { formula: `SUM(K10:K${endRow})`, result: totalOt };
      footerRow.getCell(12).value = {
        formula: `SUM(L10:L${endRow})`,
        result: rows.reduce((s, r) => s + (r.earlyDepartureMinutes || 0), 0),
      };
      footerRow.getCell(13).value = {
        formula: `INT(SUM(K10:K${endRow})/60)&"h "&MOD(SUM(K10:K${endRow}),60)&"m OT"`,
        result: `${Math.floor(totalOt / 60)}h ${totalOt % 60}m OT`,
      };
    } else if (type === "movement") {
      const totalDur = rows.reduce((s, r) => s + (r.actualDurationMinutes || 0), 0);
      ws.getCell("B7").value = { formula: `COUNTA(C10:C${endRow})`, result: rows.length };
      ws.getCell("E7").value = { formula: `COUNTIF(L10:L${endRow}, "DEPARTED")`, result: summary.departed ?? 0 };
      ws.getCell("H7").value = { formula: `COUNTIF(L10:L${endRow}, "COMPLETED")`, result: summary.completed ?? 0 };
      ws.getCell("J7").value = { formula: `COUNTIF(L10:L${endRow}, "PENDING")`, result: summary.pending ?? 0 };

      footerRow.getCell(2).value = "TOTAL / SUMMARY";
      footerRow.getCell(3).value = { formula: `COUNTA(C10:C${endRow})&" Passes"`, result: `${rows.length} Passes` };
      footerRow.getCell(6).value = { formula: `"Out: "&COUNTIF(L10:L${endRow},"DEPARTED")`, result: `Out: ${summary.departed ?? 0}` };
      footerRow.getCell(7).value = { formula: `"Returned: "&COUNTIF(L10:L${endRow},"COMPLETED")`, result: `Returned: ${summary.completed ?? 0}` };
      footerRow.getCell(8).value = { formula: `"Pending: "&COUNTIF(L10:L${endRow},"PENDING")`, result: `Pending: ${summary.pending ?? 0}` };
      footerRow.getCell(10).value = "Total Duration:";
      footerRow.getCell(11).value = { formula: `SUM(K10:K${endRow})`, result: totalDur };
      footerRow.getCell(12).value = {
        formula: `INT(SUM(K10:K${endRow})/60)&"h "&MOD(SUM(K10:K${endRow}),60)&"m"`,
        result: `${Math.floor(totalDur / 60)}h ${totalDur % 60}m`,
      };
    } else {
      const totalLate = summary.totalLateMinutes ?? 0;
      const uniqueEmp = summary.uniqueEmployees ?? 0;
      ws.getCell("B7").value = { formula: `COUNTA(D10:D${endRow})`, result: rows.length };
      ws.getCell("E7").value = uniqueEmp;
      ws.getCell("H7").value = {
        formula: `SUM(H10:H${endRow})&" mins ("&INT(SUM(H10:H${endRow})/60)&"h "&MOD(SUM(H10:H${endRow}),60)&"m)"`,
        result: `${totalLate} mins (${Math.floor(totalLate / 60)}h ${totalLate % 60}m)`,
      };

      footerRow.getCell(2).value = "TOTAL / SUMMARY";
      footerRow.getCell(3).value = { formula: `COUNTA(D10:D${endRow})&" Late Arrivals"`, result: `${rows.length} Late Arrivals` };
      footerRow.getCell(4).value = `${uniqueEmp} Unique`;
      footerRow.getCell(7).value = "Total Late:";
      footerRow.getCell(8).value = { formula: `SUM(H10:H${endRow})`, result: totalLate };
      footerRow.getCell(9).value = {
        formula: `INT(SUM(H10:H${endRow})/60)&"h "&MOD(SUM(H10:H${endRow}),60)&"m"`,
        result: `${Math.floor(totalLate / 60)}h ${totalLate % 60}m`,
      };
    }

    const buffer = await wb.xlsx.writeBuffer();
    const filename = `hrm-${type}-report-${startDateStr}-to-${endDateStr}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/v1/hr/reports/export error:", error);
    return NextResponse.json({ error: error.message || "Failed to export Excel report" }, { status: error.status || 500 });
  }
}
