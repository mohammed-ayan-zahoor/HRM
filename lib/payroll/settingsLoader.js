import PayrollSettings, { DEFAULT_PAYROLL_SETTINGS } from "@/models/PayrollSettings";

/**
 * Resolve the active PayrollSettings document for an institute and target (month, year).
 * Picks the latest version whose effectiveFrom <= last day of (month, year).
 * Seeds v1 from DEFAULT_PAYROLL_SETTINGS if the institute has none yet.
 */
export async function getActivePayrollSettings(instituteId, month, year) {
  const count = await PayrollSettings.countDocuments({ institute: instituteId });
  if (count === 0) {
    const created = await PayrollSettings.create({
      institute: instituteId,
      version: 1,
      ...DEFAULT_PAYROLL_SETTINGS,
    });
    return created.toObject();
  }

  let effectiveCutoff = null;
  if (month && year) {
    const daysInMo = new Date(year, month, 0).getDate();
    effectiveCutoff = `${year}-${String(month).padStart(2, "0")}-${String(daysInMo).padStart(2, "0")}`;
  }

  const query = { institute: instituteId };
  if (effectiveCutoff) {
    query.effectiveFrom = { $lte: effectiveCutoff };
  }

  let doc = await PayrollSettings.findOne(query)
    .sort({ effectiveFrom: -1, version: -1 })
    .lean();

  if (!doc) {
    doc = await PayrollSettings.findOne({ institute: instituteId })
      .sort({ version: 1 })
      .lean();
  }
  return doc;
}

/**
 * Flatten PayrollSettings + HRSettings into the settings shape expected by calculatePayroll().
 */
export function toCalculatorSettings(payrollSettings, hrSettings = {}, overrides = {}) {
  const att = payrollSettings?.attendancePolicy || {};
  const pp = payrollSettings?.payPeriod || {};
  return {
    statutory: payrollSettings?.statutory || {},
    components: payrollSettings?.components || {},
    weeklyOffDays: att.weeklyOffDays ?? [0],
    halfDayWeight: att.halfDayWeight ?? 0.5,
    attendanceDeductionEnabled:
      overrides.attendanceDeductionEnabled ??
      att.attendanceDeductionEnabled ??
      hrSettings?.attendanceDeductionEnabled ??
      true,
    overtimeEnabled: att.overtimeEnabled ?? hrSettings?.overtimeEnabled ?? true,
    overtimeBufferMins: att.overtimeBufferMins ?? hrSettings?.overtimeBufferMins ?? 30,
    overtimeRatePerHour: att.overtimeRatePerHour ?? hrSettings?.overtimeRatePerHour ?? 150,
    overtimeRateMode: hrSettings?.overtimeRateMode || att.overtimeRateMode || "flat",
    overtimeHoursPerDay: hrSettings?.overtimeHoursPerDay ?? att.overtimeHoursPerDay ?? 8,
    maxOvertimeHoursPerDay: hrSettings?.maxOvertimeHoursPerDay ?? att.maxOvertimeHoursPerDay ?? 2,
    deductionRatePerHour: att.deductionRatePerHour ?? hrSettings?.deductionRatePerHour ?? 100,
    checkInGraceMins:
      overrides.checkInGraceMins ?? att.checkInGraceMins ?? hrSettings?.checkInGraceMins ?? 15,
    checkOutGraceMins:
      overrides.checkOutGraceMins ?? att.checkOutGraceMins ?? hrSettings?.checkOutGraceMins ?? 10,
    midDayOutEnabled: att.midDayOutEnabled ?? hrSettings?.midDayOutEnabled ?? true,
    daysBasis: pp.daysBasis || "calendar",
    rounding: pp.rounding || "nearest",
  };
}
