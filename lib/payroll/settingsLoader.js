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
 * Resolve split PayrollSettings sub-periods within (month, year) when a statutory change
 * (e.g. 2026-09-17 PF ₹25,000 ceiling) takes effect mid-month.
 */
export async function getPayrollSettingsPeriods(instituteId, month, year) {
  const daysInMo = new Date(year, month, 0).getDate();
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(daysInMo).padStart(2, "0")}`;

  const activeDoc = await getActivePayrollSettings(instituteId, month, year);
  const midDocs = await PayrollSettings.find({
    institute: instituteId,
    effectiveFrom: { $gt: monthStart, $lte: monthEnd },
  })
    .sort({ effectiveFrom: 1, version: 1 })
    .lean();

  if (!midDocs.length) {
    return [{ startDay: 1, endDay: daysInMo, weight: 1, settings: activeDoc }];
  }

  let startDoc = await PayrollSettings.findOne({
    institute: instituteId,
    effectiveFrom: { $lte: monthStart },
  })
    .sort({ effectiveFrom: -1, version: -1 })
    .lean();

  if (!startDoc) startDoc = activeDoc;

  // Deduplicate by effectiveFrom day, keeping latest version per day
  const byDay = new Map();
  for (const d of midDocs) {
    const day = Number(d.effectiveFrom.slice(8, 10));
    byDay.set(day, d);
  }
  const changeDays = [...byDay.keys()].sort((a, b) => a - b);

  const periods = [];
  let cursorDay = 1;
  let cursorSettings = startDoc;
  for (const changeDay of changeDays) {
    if (changeDay > cursorDay) {
      const span = changeDay - cursorDay;
      periods.push({
        startDay: cursorDay,
        endDay: changeDay - 1,
        weight: span / daysInMo,
        settings: cursorSettings,
      });
    }
    cursorDay = changeDay;
    cursorSettings = byDay.get(changeDay);
  }
  if (cursorDay <= daysInMo) {
    const span = daysInMo - cursorDay + 1;
    periods.push({
      startDay: cursorDay,
      endDay: daysInMo,
      weight: span / daysInMo,
      settings: cursorSettings,
    });
  }
  return periods;
}

/**
 * Flatten PayrollSettings + HRSettings into the settings shape expected by calculatePayroll().
 */
export function toCalculatorSettings(payrollSettings, hrSettings = {}, overrides = {}) {
  const att = payrollSettings?.attendancePolicy || {};
  const pp = payrollSettings?.payPeriod || {};
  return {
    statutory: payrollSettings?.statutory || {},
    minimumWages: payrollSettings?.minimumWages || [],
    pfPeriods: overrides.pfPeriods || null,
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
    overtimeRounding: att.overtimeRounding || hrSettings?.overtimeRounding || "floor_hour",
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
