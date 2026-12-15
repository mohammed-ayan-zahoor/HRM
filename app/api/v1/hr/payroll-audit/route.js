import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Payslip from "@/models/Payslip";
import StaffAttendance from "@/models/StaffAttendance";
import HRSettings from "@/models/HRSettings";
import SalaryComponent from "@/models/SalaryComponent";
import Event from "@/models/Event";
import LeaveRequest from "@/models/LeaveRequest";
import LeaveType from "@/models/LeaveType";
import Department from "@/models/Department";
import User from "@/models/User";
import { calculatePayroll } from "@/lib/payroll/calculate";
import { getActivePayrollSettings, getPayrollSettingsPeriods, toCalculatorSettings } from "@/lib/payroll/settingsLoader";

/**
 * GET /api/v1/hr/payroll-audit?months=2026-09,2026-10,2026-11
 * Read-only difference report comparing issued payslips against effective-dated rules.
 * Never overwrites issued payslips; differences should be posted as adjustments.
 */
export async function GET(req) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope, ["super_admin", "admin"]);
    if (denied) return denied;
    const { instituteId } = scope;

    const { searchParams } = new URL(req.url);
    const monthsParam = searchParams.get("months") || "2026-09,2026-10,2026-11";
    const targets = monthsParam
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}$/.test(s))
      .map((s) => {
        const [y, m] = s.split("-").map(Number);
        return { year: y, month: m, key: s };
      });

    await connectDB();

    const [hrSettingsDoc, components] = await Promise.all([
      HRSettings.findOne({ institute: instituteId }).lean(),
      SalaryComponent.find({ institute: instituteId, isActive: true, deletedAt: null }).lean(),
    ]);
    const hrSettings = hrSettingsDoc || {};

    const diffs = [];
    for (const { year, month, key } of targets) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0, 23, 59, 59, 999);

      const [payslips, activePayrollSettings, pfPeriods, holidayEvents] = await Promise.all([
        Payslip.find({ institute: instituteId, year, month })
          .populate({
            path: "staff",
            select: "profile email employeeCode department hrDetails",
            populate: { path: "department", select: "shiftTimings" },
          })
          .lean(),
        getActivePayrollSettings(instituteId, month, year),
        getPayrollSettingsPeriods(instituteId, month, year),
        Event.find({
          institute: instituteId,
          category: "holiday",
          deletedAt: null,
          startDate: { $lte: endDate },
          endDate: { $gte: startDate },
        }).lean(),
      ]);

      for (const ps of payslips) {
        const staff = ps.staff;
        if (!staff) continue;

        const [attendanceLogs, approvedLeaves] = await Promise.all([
          StaffAttendance.find({ institute: instituteId, staff: staff._id, date: { $gte: startDate, $lte: endDate } }).lean(),
          LeaveRequest.find({
            institute: instituteId,
            user: staff._id,
            status: "APPROVED",
            startDate: { $lte: endDate },
            endDate: { $gte: startDate },
          })
            .populate("leaveType", "isPaid")
            .lean(),
        ]);

        const calc = calculatePayroll({
          employee: {
            _id: staff._id,
            basicSalary: staff.hrDetails?.basicSalary || ps.basicSalary || 0,
            joiningDate: staff.hrDetails?.joiningDate,
            exitDate: staff.hrDetails?.exitDate,
            departmentId: staff.department?._id,
            statutory: staff.hrDetails?.statutory || {},
            overtimeEligible: staff.hrDetails?.overtimeEligible !== false,
            skillGrade: staff.hrDetails?.skillGrade || "",
            wageZone: staff.hrDetails?.wageZone || "",
            hasDisability: Boolean(staff.hrDetails?.hasDisability),
            esiContributionPeriodLockedUntil: staff.hrDetails?.esiContributionPeriodLockedUntil || null,
            salaryRevisions: staff.hrDetails?.salaryRevisions || [],
            earnings: staff.hrDetails?.earnings || [],
            deductions: staff.hrDetails?.deductions || [],
          },
          month,
          year,
          settings: toCalculatorSettings(activePayrollSettings, hrSettings, { pfPeriods }),
          components,
          attendanceLogs,
          holidays: holidayEvents,
          leaveRequests: approvedLeaves,
        });

        const findAmt = (arr, regex) =>
          (arr || []).find((d) => regex.test(String(d.componentName || "")))?.amount || 0;

        const issuedPf = findAmt(ps.deductions, /provident fund|^pf\b/i);
        const recalcPf = findAmt(calc.deductions, /provident fund|^pf\b/i);
        const issuedEsi = findAmt(ps.deductions, /state insurance|\besi\b/i);
        const recalcEsi = findAmt(calc.deductions, /state insurance|\besi\b/i);

        if (issuedPf !== recalcPf || issuedEsi !== recalcEsi || calc.warnings.length > 0) {
          diffs.push({
            period: key,
            payslipId: String(ps._id),
            employeeCode: staff.employeeCode || "—",
            employeeName: `${staff.profile?.firstName || ""} ${staff.profile?.lastName || ""}`.trim() || staff.email,
            issuedPf,
            recalcPf,
            pfDiff: recalcPf - issuedPf,
            issuedEsi,
            recalcEsi,
            esiDiff: recalcEsi - issuedEsi,
            warnings: calc.warnings,
          });
        }
      }
    }

    return NextResponse.json({
      periods: targets.map((t) => t.key),
      differencesCount: diffs.length,
      differences: diffs,
    });
  } catch (error) {
    console.error("GET /api/v1/hr/payroll-audit error:", error);
    return NextResponse.json({ error: "Failed to run payroll difference audit" }, { status: 500 });
  }
}
