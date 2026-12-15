const IST_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

export function toISTDateKey(d) {
  if (!d) return "";
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return d.trim();
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "" : IST_FMT.format(dt);
}

export function roundAmount(val, mode = "nearest") {
  const num = Number(val) || 0;
  if (mode === "floor") return Math.floor(num);
  if (mode === "ceil") return Math.ceil(num);
  return Math.round(num);
}

function isEffectiveInMonth(item, monthStartKey, monthEndKey) {
  if (item?.effectiveFrom && item.effectiveFrom > monthEndKey) return false;
  if (item?.effectiveTo && item.effectiveTo < monthStartKey) return false;
  return true;
}

function isComponentApplicable(comp, employee, monthStartKey, monthEndKey) {
  if (!isEffectiveInMonth(comp, monthStartKey, monthEndKey)) return false;
  const scope = comp?.appliesTo?.scope || "all";
  if (scope === "department") {
    const empDept = employee?.departmentId ? String(employee.departmentId) : "";
    const ids = (comp.appliesTo?.departmentIds || []).map((id) => String(id));
    return Boolean(empDept && ids.includes(empDept));
  }
  if (scope === "selected") {
    const empId = employee?._id || employee?.id ? String(employee._id || employee.id) : "";
    const ids = (comp.appliesTo?.employeeIds || []).map((id) => String(id));
    return Boolean(empId && ids.includes(empId));
  }
  return true;
}

function resolveEffectiveBasicSalary(employee, monthEndKey) {
  const revisions = (employee?.salaryRevisions || [])
    .filter((r) => r?.effectiveFrom && r.effectiveFrom <= monthEndKey)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (revisions.length > 0) {
    return Math.max(0, Number(revisions[0].basicSalary) || 0);
  }
  return Math.max(0, Number(employee?.basicSalary) || 0);
}

/**
 * Pure payroll calculator — zero DB calls.
 * Computes attendance summary, proration factor, earnings, deductions, netSalary, and warnings.
 */
export function calculatePayroll({
  employee = {},
  month,
  year,
  settings = {},
  components = [],
  attendanceLogs = [],
  holidays = [],
  leaveRequests = [],
  monthInputs = {},
  loans = [],
}) {
  const warnings = [];
  const totalDaysInMonth = new Date(year, month, 0).getDate();
  const monthStartKey = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEndKey = `${year}-${String(month).padStart(2, "0")}-${String(totalDaysInMonth).padStart(2, "0")}`;
  const baseSalary = resolveEffectiveBasicSalary(employee, monthEndKey);

  const weeklyOffDays = Array.isArray(settings.weeklyOffDays) ? settings.weeklyOffDays : [0];
  const halfDayWeight = settings.halfDayWeight ?? 0.5;
  const daysBasis = settings.daysBasis || "calendar";
  const rounding = settings.rounding || "nearest";
  const shouldDeductAttendance = settings.attendanceDeductionEnabled ?? true;

  // Build holiday set ('YYYY-MM-DD')
  const holidaySet = new Set();
  for (const h of holidays) {
    if (typeof h === "string") {
      const k = toISTDateKey(h);
      if (k) holidaySet.add(k);
    } else if (h?.startDate && h?.endDate) {
      const cur = new Date(toISTDateKey(h.startDate) + "T00:00:00.000+05:30");
      const end = new Date(toISTDateKey(h.endDate) + "T00:00:00.000+05:30");
      while (cur <= end) {
        holidaySet.add(toISTDateKey(cur));
        cur.setDate(cur.getDate() + 1);
      }
    }
  }

  // Build leave-paid map by 'YYYY-MM-DD' from approved leaveRequests
  const leavePaidByDate = new Map();
  for (const lr of leaveRequests) {
    if (lr.status && lr.status !== "APPROVED") continue;
    const isPaid = lr.leaveType?.isPaid !== false;
    const cur = new Date(toISTDateKey(lr.startDate) + "T00:00:00.000+05:30");
    const end = new Date(toISTDateKey(lr.endDate) + "T00:00:00.000+05:30");
    while (cur <= end) {
      leavePaidByDate.set(toISTDateKey(cur), isPaid);
      cur.setDate(cur.getDate() + 1);
    }
  }

  // Map attendance logs by 'YYYY-MM-DD'
  const logByDate = new Map();
  for (const log of attendanceLogs) {
    const k = toISTDateKey(log.date);
    if (k) logByDate.set(k, log);
  }

  // Determine active employment window inside [1..totalDaysInMonth]
  const joinKey = toISTDateKey(employee.joiningDate);
  const exitKey = toISTDateKey(employee.exitDate);

  const effectiveStartKey = joinKey && joinKey > monthStartKey ? joinKey : monthStartKey;
  const effectiveEndKey = exitKey && exitKey < monthEndKey ? exitKey : monthEndKey;

  const attendanceSummary = {
    present: 0,
    absent: 0,
    halfDay: 0,
    onLeave: 0,
    unpaidLeave: 0,
    holiday: 0,
  };

  let activeCalendarDays = 0;
  let workingDaysInMonth = 0;
  let totalLateHours = 0;
  let totalEarlyHours = 0;
  let totalMidDayHours = 0;
  let totalOvertimeHours = 0;
  let totalOverflowOvertimeHours = 0;
  const maxOtPerDay = settings.maxOvertimeHoursPerDay ?? 2;

  const checkInGrace = settings.checkInGraceMins ?? 15;
  const checkOutGrace = settings.checkOutGraceMins ?? 10;

  for (let d = 1; d <= totalDaysInMonth; d++) {
    const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayOfWeek = new Date(`${dateKey}T12:00:00.000Z`).getUTCDay();
    const isWeeklyOff = weeklyOffDays.includes(dayOfWeek);
    const isHoliday = holidaySet.has(dateKey);

    if (!isWeeklyOff && !isHoliday) {
      workingDaysInMonth++;
    }

    if (dateKey < effectiveStartKey || dateKey > effectiveEndKey) {
      continue;
    }
    activeCalendarDays++;

    const log = logByDate.get(dateKey);
    if (log) {
      const st = log.status;
      if (st === "present" || st === "late") {
        attendanceSummary.present++;
      } else if (st === "half_day") {
        attendanceSummary.halfDay++;
      } else if (st === "on_leave") {
        const isPaid = leavePaidByDate.has(dateKey) ? leavePaidByDate.get(dateKey) : true;
        if (isPaid) attendanceSummary.onLeave++;
        else attendanceSummary.unpaidLeave++;
      } else if (st === "holiday") {
        attendanceSummary.holiday++;
      } else if (st === "absent") {
        if ((isWeeklyOff || isHoliday) && !log.checkInTime && !log.checkOutTime) {
          attendanceSummary.holiday++;
        } else {
          attendanceSummary.absent++;
        }
      }

      if (log.lateMinutes && log.lateMinutes > checkInGrace) {
        totalLateHours += Math.ceil(log.lateMinutes / 60);
      }
      if (log.earlyDepartureMinutes && log.earlyDepartureMinutes > checkOutGrace) {
        totalEarlyHours += Math.ceil(log.earlyDepartureMinutes / 60);
      }
      if (settings.midDayOutEnabled && log.midDayOutMinutes && log.midDayOutMinutes > 0) {
        totalMidDayHours += Math.ceil(log.midDayOutMinutes / 60);
      }
      if (settings.overtimeEnabled && employee.overtimeEligible !== false && log.overtimeMinutes && log.overtimeMinutes > (settings.overtimeBufferMins || 0)) {
        const netOtMins = log.overtimeMinutes - (settings.overtimeBufferMins || 0);
        let otHrs = 0;
        if (settings.overtimeRounding === "karnataka_draft") {
          const whole = Math.floor(netOtMins / 60);
          const rem = netOtMins % 60;
          otHrs = whole + (rem > 30 ? 1 : rem >= 15 ? 0.5 : 0);
        } else if (settings.overtimeRounding === "exact") {
          otHrs = Number((netOtMins / 60).toFixed(2));
        } else {
          otHrs = Math.floor(netOtMins / 60);
        }
        if (otHrs > 0) {
          if (maxOtPerDay > 0 && otHrs > maxOtPerDay) {
            totalOvertimeHours += maxOtPerDay;
            totalOverflowOvertimeHours += otHrs - maxOtPerDay;
          } else {
            totalOvertimeHours += otHrs;
          }
        }
      }
    } else if (isWeeklyOff || isHoliday) {
      attendanceSummary.holiday++;
    } else if (leavePaidByDate.has(dateKey)) {
      if (leavePaidByDate.get(dateKey)) attendanceSummary.onLeave++;
      else attendanceSummary.unpaidLeave++;
    }
    // Unmarked working days are NOT marked absent unless attendanceDeductionEnabled + explicit absent
  }

  // Compute proration factor
  let basisDays = totalDaysInMonth;
  if (daysBasis === "fixed_30") basisDays = 30;
  else if (daysBasis === "fixed_26") basisDays = 26;
  else if (daysBasis === "working") basisDays = Math.max(1, workingDaysInMonth);

  const unpaidDays = shouldDeductAttendance
    ? Math.max(
        0,
        attendanceSummary.absent +
          attendanceSummary.unpaidLeave +
          attendanceSummary.halfDay * (1 - halfDayWeight)
      )
    : 0;

  let paidDays;
  if (daysBasis === "working") {
    const activeWorkingDays = Math.max(0, activeCalendarDays - attendanceSummary.holiday);
    paidDays = Math.max(0, activeWorkingDays - unpaidDays);
  } else {
    const periodSpan = activeCalendarDays === totalDaysInMonth ? basisDays : activeCalendarDays;
    paidDays = Math.max(0, periodSpan - unpaidDays);
  }

  const prorationFactor = basisDays > 0 ? Math.min(1, Math.max(0, paidDays / basisDays)) : 0;
  const proratedBasic = roundAmount(baseSalary * prorationFactor, rounding);

  // Map employee overrides (with effective dates + flat/percentage mode; 0 = excluded)
  const staffEarningsMap = new Map();
  for (const e of employee.earnings || []) {
    if (!isEffectiveInMonth(e, monthStartKey, monthEndKey)) continue;
    const entry = { mode: e.mode || "flat", amount: Number(e.amount) || 0 };
    const cid = e.component?._id ? e.component._id.toString() : e.component ? String(e.component) : null;
    const cname = e.component?.name
      ? e.component.name.toLowerCase().trim()
      : typeof e.component === "string"
        ? e.component.toLowerCase().trim()
        : null;
    if (cid) staffEarningsMap.set(cid, entry);
    if (cname) staffEarningsMap.set(cname, entry);
  }

  const earnings = [];
  const earningMaster = (components || []).filter(
    (c) =>
      c.isActive !== false &&
      c.type === "earning" &&
      c.recurrence !== "variable" &&
      !["basic", "basic salary"].includes(String(c.name || "").trim().toLowerCase()) &&
      isComponentApplicable(c, employee, monthStartKey, monthEndKey)
  );

  const computeEarningItem = (comp, grossBasisVal = 0) => {
    const cid = comp._id ? String(comp._id) : "";
    const cname = String(comp.name || "").toLowerCase().trim();
    const override = staffEarningsMap.get(cid) ?? staffEarningsMap.get(cname);
    const isProratable = comp.proratable !== false;

    let amount = 0;
    let excluded = false;
    if (override !== undefined) {
      if (override.amount === 0) {
        amount = 0;
        excluded = true;
      } else if (override.mode === "percentage") {
        const basisVal =
          comp.percentageBasis === "gross" ? grossBasisVal : isProratable ? proratedBasic : baseSalary;
        amount = (basisVal * override.amount) / 100;
      } else {
        amount = isProratable ? override.amount * prorationFactor : override.amount;
      }
    } else if (comp.calculationType === "percentage" && comp.defaultValue > 0) {
      const basisVal =
        comp.percentageBasis === "gross" ? grossBasisVal : isProratable ? proratedBasic : baseSalary;
      amount = (basisVal * comp.defaultValue) / 100;
    } else if (comp.calculationType === "flat" && comp.defaultValue > 0) {
      amount = isProratable ? comp.defaultValue * prorationFactor : comp.defaultValue;
    }
    earnings.push({
      componentName: comp.name,
      amount: roundAmount(amount, rounding),
      source: override !== undefined ? (excluded ? "excluded" : "override") : "master",
    });
  };

  for (const comp of earningMaster.filter((c) => c.percentageBasis !== "gross")) {
    computeEarningItem(comp);
  }

  // Custom employee earnings not in master
  for (const e of employee.earnings || []) {
    if (!isEffectiveInMonth(e, monthStartKey, monthEndKey)) continue;
    const name = e.component?.name;
    if (
      name &&
      !["basic", "basic salary"].includes(name.trim().toLowerCase()) &&
      !earnings.some((x) => x.componentName.toLowerCase() === name.trim().toLowerCase())
    ) {
      const amt = Number(e.amount) || 0;
      const val = e.mode === "percentage" ? (proratedBasic * amt) / 100 : amt * prorationFactor;
      earnings.push({
        componentName: name.trim(),
        amount: roundAmount(val, rounding),
        source: amt === 0 ? "excluded" : "override",
      });
    }
  }

  // Overtime (official up to maxOtPerDay/day) & Other Expenses (overflow > maxOtPerDay/day)
  let fullMonthlyGross = baseSalary;
  if (settings.overtimeRateMode === "single_hourly" || settings.overtimeRateMode === "double_hourly") {
    let fullNonGrossEarnings = 0;
    for (const comp of earningMaster.filter((c) => c.percentageBasis !== "gross")) {
      const cid = comp._id ? String(comp._id) : "";
      const cname = String(comp.name || "").toLowerCase().trim();
      const override = staffEarningsMap.get(cid) ?? staffEarningsMap.get(cname);
      let amt = 0;
      if (override !== undefined) {
        amt = override.amount === 0 ? 0 : override.mode === "percentage" ? (baseSalary * override.amount) / 100 : override.amount;
      } else if (comp.calculationType === "percentage" && comp.defaultValue > 0) {
        amt = (baseSalary * comp.defaultValue) / 100;
      } else if (comp.calculationType === "flat" && comp.defaultValue > 0) {
        amt = comp.defaultValue;
      }
      fullNonGrossEarnings += roundAmount(amt, rounding);
    }
    for (const e of employee.earnings || []) {
      if (!isEffectiveInMonth(e, monthStartKey, monthEndKey)) continue;
      const name = e.component?.name;
      if (
        name &&
        !["basic", "basic salary"].includes(name.trim().toLowerCase()) &&
        !earningMaster.some((c) => String(c.name || "").toLowerCase().trim() === name.trim().toLowerCase())
      ) {
        const amt = Number(e.amount) || 0;
        fullNonGrossEarnings += roundAmount(e.mode === "percentage" ? (baseSalary * amt) / 100 : amt, rounding);
      }
    }
    const fullPreGross = baseSalary + fullNonGrossEarnings;
    let fullGrossBasisEarnings = 0;
    for (const comp of earningMaster.filter((c) => c.percentageBasis === "gross")) {
      const cid = comp._id ? String(comp._id) : "";
      const cname = String(comp.name || "").toLowerCase().trim();
      const override = staffEarningsMap.get(cid) ?? staffEarningsMap.get(cname);
      let amt = 0;
      if (override !== undefined) {
        amt = override.amount === 0 ? 0 : override.mode === "percentage" ? (fullPreGross * override.amount) / 100 : override.amount;
      } else if (comp.calculationType === "percentage" && comp.defaultValue > 0) {
        amt = (fullPreGross * comp.defaultValue) / 100;
      } else if (comp.calculationType === "flat" && comp.defaultValue > 0) {
        amt = comp.defaultValue;
      }
      fullGrossBasisEarnings += roundAmount(amt, rounding);
    }
    fullMonthlyGross = fullPreGross + fullGrossBasisEarnings;
  }

  const otDivisorHours = Math.max(1, Number(settings.overtimeHoursPerDay) || 8);
  const otRate =
    settings.overtimeRateMode === "single_hourly"
      ? (fullMonthlyGross / 26) / otDivisorHours
      : settings.overtimeRateMode === "double_hourly"
        ? ((fullMonthlyGross / 26) / otDivisorHours) * 2
        : (settings.overtimeRatePerHour ?? 0);
  if (totalOvertimeHours > 0 && otRate > 0) {
    earnings.push({
      componentName: `Overtime (${totalOvertimeHours} hrs @ ₹${roundAmount(otRate, rounding)}/hr)`,
      amount: roundAmount(totalOvertimeHours * otRate, rounding),
      source: "overtime",
    });
  }
  if (totalOverflowOvertimeHours > 0 && otRate > 0) {
    earnings.push({
      componentName: `Other Expenses (${totalOverflowOvertimeHours} hrs extra OT)`,
      amount: roundAmount(totalOverflowOvertimeHours * otRate, rounding),
      source: "other_expenses",
    });
  }

  // Monthly variable earnings
  for (const ce of monthInputs.customEarnings || []) {
    const amt = parseFloat(ce.amount);
    if (ce.componentName && amt > 0) {
      earnings.push({
        componentName: ce.componentName.trim(),
        amount: roundAmount(amt, rounding),
        source: "variable",
      });
    }
  }

  // Second pass: gross-basis earnings (calculated on non-gross-basis gross to avoid circularity)
  const preGrossBasisTotal = proratedBasic + earnings.reduce((s, e) => s + e.amount, 0);
  for (const comp of earningMaster.filter((c) => c.percentageBasis === "gross")) {
    computeEarningItem(comp, preGrossBasisTotal);
  }

  const grossEarnings = proratedBasic + earnings.reduce((s, e) => s + e.amount, 0);

  // Deductions
  const staffDeductionsMap = new Map();
  for (const d of employee.deductions || []) {
    if (!isEffectiveInMonth(d, monthStartKey, monthEndKey)) continue;
    const entry = { mode: d.mode || "flat", amount: Number(d.amount) || 0 };
    const cid = d.component?._id ? d.component._id.toString() : d.component ? String(d.component) : null;
    const cname = d.component?.name
      ? d.component.name.toLowerCase().trim()
      : typeof d.component === "string"
        ? d.component.toLowerCase().trim()
        : null;
    if (cid) staffDeductionsMap.set(cid, entry);
    if (cname) staffDeductionsMap.set(cname, entry);
  }

  const deductions = [];
  const deductionMaster = (components || []).filter(
    (c) =>
      c.isActive !== false &&
      c.type === "deduction" &&
      c.recurrence !== "variable" &&
      isComponentApplicable(c, employee, monthStartKey, monthEndKey)
  );

  for (const comp of deductionMaster) {
    const cid = comp._id ? String(comp._id) : "";
    const cname = String(comp.name || "").toLowerCase().trim();
    const override = staffDeductionsMap.get(cid) ?? staffDeductionsMap.get(cname);
    const isProratable = comp.proratable === true;

    let amount = 0;
    let excluded = false;
    if (override !== undefined) {
      if (override.amount === 0) {
        amount = 0;
        excluded = true;
      } else if (override.mode === "percentage") {
        const basisVal = comp.percentageBasis === "gross" ? grossEarnings : proratedBasic;
        amount = (basisVal * override.amount) / 100;
      } else {
        amount = isProratable ? override.amount * prorationFactor : override.amount;
      }
    } else if (comp.calculationType === "percentage" && comp.defaultValue > 0) {
      const basisVal = comp.percentageBasis === "gross" ? grossEarnings : proratedBasic;
      amount = (basisVal * comp.defaultValue) / 100;
    } else if (comp.calculationType === "flat" && comp.defaultValue > 0) {
      amount = isProratable ? comp.defaultValue * prorationFactor : comp.defaultValue;
    }
    deductions.push({
      componentName: comp.name,
      amount: roundAmount(amount, rounding),
      source: override !== undefined ? (excluded ? "excluded" : "override") : "master",
    });
  }

  for (const d of employee.deductions || []) {
    if (!isEffectiveInMonth(d, monthStartKey, monthEndKey)) continue;
    const name = d.component?.name;
    if (name && !deductions.some((x) => x.componentName.toLowerCase() === name.trim().toLowerCase())) {
      const amt = Number(d.amount) || 0;
      const val = d.mode === "percentage" ? (proratedBasic * amt) / 100 : amt;
      deductions.push({
        componentName: name.trim(),
        amount: roundAmount(val, rounding),
        source: amt === 0 ? "excluded" : "override",
      });
    }
  }

  // Timing penalties
  const totalTimingHours = totalLateHours + totalEarlyHours + totalMidDayHours;
  const dedRate = settings.deductionRatePerHour ?? 0;
  if (totalTimingHours > 0 && dedRate > 0) {
    deductions.push({
      componentName: `Timing & Penalty Deduction (${totalTimingHours} hrs @ ₹${dedRate}/hr)`,
      amount: roundAmount(totalTimingHours * dedRate, rounding),
      source: "timing",
    });
  }

  // Monthly variable deductions
  for (const cd of monthInputs.customDeductions || []) {
    const amt = parseFloat(cd.amount);
    if (cd.componentName && amt > 0) {
      deductions.push({
        componentName: cd.componentName.trim(),
        amount: roundAmount(amt, rounding),
        source: "variable",
      });
    }
  }

  // Active loan EMIs (used in Phase 7)
  for (const loan of loans || []) {
    if (loan.balance > 0 && loan.emi > 0) {
      const emiAmt = Math.min(loan.balance, loan.emi);
      deductions.push({
        componentName: loan.label || "Loan EMI Recovery",
        amount: roundAmount(emiAmt, rounding),
        source: "loan",
      });
    }
  }

  // Statutory Engine (reads settings.statutory; zero hardcoded rates)
  const employerContributions = [];
  const statutoryCfg = settings.statutory || {};
  const empStat = employee.statutory || {};

  // Separate OT earnings from regular earnings for 50% wage rule & ESI non-duplication
  const otEarningsTotal = earnings
    .filter((e) => e.source === "overtime" || e.source === "other_expenses")
    .reduce((s, e) => s + (e.amount || 0), 0);

  let basePfWage = proratedBasic;
  let baseEsiNonOtWage = proratedBasic;
  for (const e of earnings) {
    if (e.source === "overtime" || e.source === "other_expenses") continue;
    const masterComp = (components || []).find(
      (c) => String(c.name || "").toLowerCase().trim() === e.componentName.toLowerCase().trim()
    );
    if (masterComp?.includeInPFWage) {
      basePfWage += e.amount;
    }
    if (masterComp?.includeInESIWage !== false) {
      baseEsiNonOtWage += e.amount;
    }
  }

  // 50% Wage Rule (Code on Wages): if excluded allowances + OT > 50% of total remuneration, add excess back
  let fiftyRuleAddBack = 0;
  if (statutoryCfg.fiftyPercentWageRule !== false && grossEarnings > 0) {
    const excludedTotal = Math.max(0, grossEarnings - basePfWage);
    if (excludedTotal > grossEarnings * 0.5) {
      fiftyRuleAddBack = roundAmount(excludedTotal - grossEarnings * 0.5, rounding);
    }
  }
  const pfWageBeforeCap = basePfWage + fiftyRuleAddBack;

  // 1. Provident Fund (PF) — supports mid-month split periods (e.g. Sep 1–16 vs 17–30)
  const pfCfg = statutoryCfg.pf;
  if (pfCfg?.enabled && grossEarnings > 0) {
    if (empStat.pfApplicable === false) {
      if (pfWageBeforeCap > 15000 && pfWageBeforeCap <= 25000) {
        warnings.push(
          `PF enrolment check: PF wage ₹${pfWageBeforeCap} falls in ₹15,001–₹25,000 while employee is marked PF-exempt; verify mandatory enrolment from 17 Sep 2026.`
        );
      }
    } else if (pfWageBeforeCap > 0) {
      const periods = Array.isArray(settings.pfPeriods) && settings.pfPeriods.length > 0
        ? settings.pfPeriods
        : [{ weight: 1, settings: { statutory: { pf: pfCfg } } }];

      let pfEmp = 0;
      let pfEr = 0;
      for (const p of periods) {
        const pPf = p.settings?.statutory?.pf || pfCfg;
        if (!pPf?.enabled) continue;
        const subWage = pfWageBeforeCap * (p.weight ?? 1);
        const subCap = pPf.capEnabled && pPf.wageCeiling > 0 ? pPf.wageCeiling * (p.weight ?? 1) : subWage;
        const cappedSubWage = Math.min(subWage, subCap);
        pfEmp += roundAmount((cappedSubWage * (pPf.employeeRate || 0)) / 100, rounding);
        pfEr += roundAmount((cappedSubWage * (pPf.employerRate || 0)) / 100, rounding);
      }

      if (pfEmp > 0 && !deductions.some((d) => d.componentName.toLowerCase().includes("provident fund"))) {
        deductions.push({
          componentName: "Provident Fund (PF)",
          amount: pfEmp,
          source: "statutory",
        });
      }
      if (pfEr > 0) {
        employerContributions.push({
          componentName: "Employer PF Contribution",
          amount: pfEr,
        });
      }
    }
  }

  // 2. Employee State Insurance (ESI)
  // Ignore overtime when testing eligibility; keep covered until 6-month period ends; ceil rounding; never double-count OT
  const esiCfg = statutoryCfg.esi;
  if (esiCfg?.enabled && empStat.esiApplicable !== false && grossEarnings > 0) {
    const esiEligibilityWage = baseEsiNonOtWage;
    const esiCeiling = employee.hasDisability
      ? (esiCfg.disabilityGrossCeiling ?? 25000)
      : (esiCfg.grossCeiling ?? 21000);
    const lockedInPeriod = Boolean(
      employee.esiContributionPeriodLockedUntil && employee.esiContributionPeriodLockedUntil >= monthStartKey
    );
    const withinCeiling = !esiCeiling || esiEligibilityWage <= esiCeiling || lockedInPeriod;

    if (withinCeiling && esiEligibilityWage > 0) {
      const esiWageWithOt = baseEsiNonOtWage + (esiCfg.includeOvertimeInESIWage ? otEarningsTotal : 0);
      // Apply 50% add-back floor on non-OT components without double-counting OT
      const nonOtAddBackFloor = basePfWage + Math.max(0, grossEarnings - otEarningsTotal - basePfWage - (grossEarnings - otEarningsTotal) * 0.5);
      const esiWage = Math.max(esiWageWithOt, nonOtAddBackFloor);
      const esiEmp = Math.ceil((esiWage * (esiCfg.employeeRate || 0)) / 100);
      const esiEr = Math.ceil((esiWage * (esiCfg.employerRate || 0)) / 100);
      if (esiEmp > 0) {
        deductions.push({
          componentName: "Employee State Insurance (ESI)",
          amount: esiEmp,
          source: "statutory",
        });
      }
      if (esiEr > 0) {
        employerContributions.push({
          componentName: "Employer ESI Contribution",
          amount: esiEr,
        });
      }
    }
  }

  // 3. Professional Tax (PT)
  const ptCfg = statutoryCfg.pt;
  if (ptCfg?.enabled && empStat.ptApplicable !== false && grossEarnings > 0) {
    const slab = (ptCfg.slabs || []).find(
      (s) => grossEarnings >= s.min && (s.max === null || s.max === undefined || grossEarnings <= s.max)
    );
    if (slab) {
      const exc = (slab.monthExceptions || []).find((ex) => Number(ex.month) === Number(month));
      const ptAmt = roundAmount(exc ? exc.amount : slab.amount, rounding);
      if (ptAmt > 0) {
        deductions.push({
          componentName: "Professional Tax (PT)",
          amount: ptAmt,
          source: "statutory",
        });
      }
    }
  }

  // 3b. Labour Welfare Fund (LWF)
  const lwfCfg = statutoryCfg.lwf;
  if (lwfCfg?.enabled && Number(month) === Number(lwfCfg.deductionMonth || 12) && grossEarnings > 0) {
    const lwfEmp = roundAmount(lwfCfg.employeeAmount ?? 50, rounding);
    const lwfEr = roundAmount(lwfCfg.employerAmount ?? 100, rounding);
    if (lwfEmp > 0) {
      deductions.push({
        componentName: "Labour Welfare Fund (LWF)",
        amount: lwfEmp,
        source: "statutory",
      });
    }
    if (lwfEr > 0) {
      employerContributions.push({
        componentName: "Employer LWF Contribution",
        amount: lwfEr,
      });
    }
  }

  // Minimum Wage Compliance Check (supports daily & monthly rates by zone & skillGrade)
  const mwRules = (settings.minimumWages || [])
    .filter((r) => (!r.effectiveFrom || r.effectiveFrom <= monthEndKey))
    .sort((a, b) => ((a.effectiveFrom || "") < (b.effectiveFrom || "") ? 1 : -1));
  if (mwRules.length > 0 && grossEarnings > 0) {
    const empZone = String(employee.wageZone || "").toLowerCase().trim();
    const empGrade = String(employee.skillGrade || "").toLowerCase().trim();
    const matchedRule =
      mwRules.find(
        (r) =>
          (!empZone || String(r.zone || "").toLowerCase().trim() === empZone) &&
          (!empGrade || String(r.skillGrade || "").toLowerCase().trim() === empGrade)
      ) || mwRules[0];

    if (matchedRule && matchedRule.amount > 0) {
      const eligibleNames = (matchedRule.eligibleComponents || []).map((n) => String(n).toLowerCase().trim());
      let mwPay = proratedBasic;
      if (eligibleNames.length > 0) {
        mwPay = eligibleNames.includes("basic") || eligibleNames.includes("basic salary") ? proratedBasic : 0;
        for (const e of earnings) {
          if (eligibleNames.includes(e.componentName.toLowerCase().trim())) {
            mwPay += e.amount;
          }
        }
      } else {
        mwPay = grossEarnings - otEarningsTotal;
      }
      const requiredMw =
        matchedRule.rateType === "daily"
          ? matchedRule.amount * Math.max(0, paidDays)
          : matchedRule.amount * prorationFactor;
      if (mwPay + 0.01 < requiredMw) {
        warnings.push(
          `Minimum wage alert (${matchedRule.zone} / ${matchedRule.skillGrade}): Eligible pay ₹${roundAmount(mwPay, rounding)} is below required ₹${roundAmount(requiredMw, rounding)}.`
        );
      }
    }
  }

  // 4. TDS (Income Tax)
  const tdsCfg = statutoryCfg.tds;
  if (tdsCfg?.enabled && empStat.tdsApplicable !== false && grossEarnings > 0) {
    let tdsAmt = 0;
    if (tdsCfg.mode === "manual") {
      tdsAmt = roundAmount(empStat.tdsAmount || 0, rounding);
    } else if (tdsCfg.mode === "flat") {
      tdsAmt = roundAmount((grossEarnings * (tdsCfg.flatRate || 0)) / 100, rounding);
    } else if (tdsCfg.mode === "slab") {
      const tSlab = (tdsCfg.slabs || []).find(
        (s) => grossEarnings >= s.min && (s.max === null || s.max === undefined || grossEarnings <= s.max)
      );
      if (tSlab) tdsAmt = roundAmount((grossEarnings * (tSlab.rate || 0)) / 100, rounding);
    }
    if (tdsAmt > 0) {
      deductions.push({
        componentName: "TDS (Income Tax)",
        amount: tdsAmt,
        source: "statutory",
      });
    }
  }

  const totalDeductions = deductions.reduce((s, d) => s + d.amount, 0);
  const rawNet = grossEarnings - totalDeductions;
  if (rawNet < 0) {
    warnings.push(`Deductions (₹${totalDeductions}) exceed gross earnings (₹${grossEarnings}); net pay clamped to ₹0.`);
  }
  const netSalary = Math.max(0, rawNet);

  return {
    basicSalary: proratedBasic,
    fullBasicSalary: baseSalary,
    prorationFactor: Number(prorationFactor.toFixed(6)),
    payableDays: basisDays,
    paidDays,
    unpaidDays,
    attendanceSummary: {
      present: attendanceSummary.present,
      absent: attendanceSummary.absent,
      halfDay: attendanceSummary.halfDay,
      onLeave: attendanceSummary.onLeave,
      holiday: attendanceSummary.holiday,
    },
    earnings: earnings.map(({ componentName, amount }) => ({ componentName, amount })),
    deductions: deductions.map(({ componentName, amount }) => ({ componentName, amount })),
    employerContributions,
    earningsDetailed: earnings,
    deductionsDetailed: deductions,
    grossEarnings,
    totalDeductions,
    netSalary,
    warnings,
  };
}
