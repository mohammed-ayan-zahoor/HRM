import { connectDB } from "@/lib/mongodb";
import StaffAttendance from "@/models/StaffAttendance";
import GatePass from "@/models/GatePass";
import HRSettings from "@/models/HRSettings";
import Department from "@/models/Department";
import mongoose from "mongoose";

export function getISTDateStr(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
}

export function formatDurationMinutes(checkInAt, checkOutAt, checkInTime, checkOutTime) {
  if (checkInAt && checkOutAt) {
    return Math.max(0, Math.round((new Date(checkOutAt) - new Date(checkInAt)) / 60000));
  }
  const toMins = (t) => {
    if (!t) return null;
    const m = String(t).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const mer = m[3]?.toUpperCase();
    if (mer === "PM" && h < 12) h += 12;
    if (mer === "AM" && h === 12) h = 0;
    return h * 60 + min;
  };
  const a = toMins(checkInTime);
  const b = toMins(checkOutTime);
  if (a !== null && b !== null && b >= a) return b - a;
  return 0;
}

export async function fetchHRReportData({
  instituteId,
  type = "in_out",
  startDateStr,
  endDateStr,
  departmentId = "",
  search = "",
}) {
  const startDate = new Date(`${startDateStr}T00:00:00.000+05:30`);
  const endDate = new Date(`${endDateStr}T23:59:59.999+05:30`);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    const err = new Error("Invalid date range");
    err.status = 400;
    throw err;
  }

  await connectDB();

  const [hrSettings, departments] = await Promise.all([
    HRSettings.findOne({ institute: instituteId }).lean(),
    Department.find({ institute: instituteId, deletedAt: null }).select("name code").sort({ name: 1 }).lean(),
  ]);

  const defaultShift = `${hrSettings?.shiftStart || "09:00"} – ${hrSettings?.shiftEnd || "18:00"}`;
  const q = search.trim().toLowerCase();

  if (type === "movement") {
    const passes = await GatePass.find({
      institute: instituteId,
      recipientType: "staff",
      requestDate: { $gte: startDate, $lte: endDate },
    })
      .populate({
        path: "user",
        select: "profile employeeCode department hrDetails.biometricId",
        populate: { path: "department", select: "name" },
      })
      .sort({ requestDate: -1, createdAt: -1 })
      .lean();

    const rows = passes
      .filter((p) => {
        if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
          if (String(p.user?.department?._id || p.user?.department || "") !== departmentId) return false;
        }
        if (q) {
          const name = (p.recipientName || `${p.user?.profile?.firstName || ""} ${p.user?.profile?.lastName || ""}`).toLowerCase();
          const code = (p.user?.employeeCode || "").toLowerCase();
          const passNo = (p.passNumber || "").toLowerCase();
          if (!name.includes(q) && !code.includes(q) && !passNo.includes(q)) return false;
        }
        return true;
      })
      .map((p) => ({
        id: p._id.toString(),
        date: getISTDateStr(new Date(p.requestDate)),
        passNumber: p.passNumber,
        employeeName:
          `${p.user?.profile?.firstName || ""} ${p.user?.profile?.lastName || ""}`.trim() ||
          p.recipientName ||
          "Staff",
        employeeCode: p.user?.employeeCode || "—",
        department: p.user?.department?.name || "—",
        category: p.category || "other",
        reason: p.reason || "—",
        departureTime: p.departureTime || "—",
        expectedReturnTime: p.expectedReturnTime || "—",
        actualDurationMinutes: p.actualDurationMinutes ?? null,
        status: p.status || "PENDING",
      }));

    return {
      type,
      departments,
      rows,
      summary: {
        total: rows.length,
        completed: rows.filter((r) => r.status === "COMPLETED").length,
        departed: rows.filter((r) => r.status === "DEPARTED").length,
        pending: rows.filter((r) => r.status === "PENDING").length,
      },
    };
  }

  const attQuery = {
    institute: instituteId,
    date: { $gte: startDate, $lte: endDate },
  };
  if (type === "late") {
    attQuery.lateMinutes = { $gt: 0 };
  }

  const logs = await StaffAttendance.find(attQuery)
    .populate({
      path: "staff",
      select: "profile email employeeCode department hrDetails.biometricId deletedAt",
      populate: { path: "department", select: "name shiftTimings" },
    })
    .sort({ date: -1, checkInAt: -1 })
    .lean();

  const rows = logs
    .filter((l) => {
      if (!l.staff) return false;
      if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
        if (String(l.staff.department?._id || l.staff.department || "") !== departmentId) return false;
      }
      if (q) {
        const name = `${l.staff.profile?.firstName || ""} ${l.staff.profile?.lastName || ""}`.toLowerCase();
        const code = (l.staff.employeeCode || "").toLowerCase();
        const pin = (l.staff.hrDetails?.biometricId || "").toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !pin.includes(q)) return false;
      }
      return true;
    })
    .map((l) => {
      const deptShift = l.staff.department?.shiftTimings;
      const shiftStr = deptShift?.useCustomShift
        ? `${deptShift.shiftStart || "09:00"} – ${deptShift.shiftEnd || "18:00"}`
        : defaultShift;
      const workMins = formatDurationMinutes(l.checkInAt, l.checkOutAt, l.checkInTime, l.checkOutTime);

      return {
        id: l._id.toString(),
        date: getISTDateStr(new Date(l.date)),
        employeeName:
          `${l.staff.profile?.firstName || ""} ${l.staff.profile?.lastName || ""}`.trim() ||
          l.staff.email ||
          "Employee",
        employeeCode: l.staff.employeeCode || "—",
        biometricId: l.staff.hrDetails?.biometricId || "—",
        department: l.staff.department?.name || "—",
        shift: shiftStr,
        checkInTime: l.checkInTime || "—",
        checkOutTime: l.checkOutTime || "—",
        workMinutes: workMins,
        lateMinutes: l.lateMinutes || 0,
        earlyDepartureMinutes: l.earlyDepartureMinutes || 0,
        overtimeMinutes: l.overtimeMinutes || 0,
        midDayOutMinutes: l.midDayOutMinutes || 0,
        status: l.status || "present",
        source: l.source || "manual",
        remarks: l.remarks || "",
      };
    });

  const summary =
    type === "late"
      ? {
          totalLateLogs: rows.length,
          totalLateMinutes: rows.reduce((sum, r) => sum + (r.lateMinutes || 0), 0),
          uniqueEmployees: new Set(rows.map((r) => r.employeeCode + r.employeeName)).size,
        }
      : {
          totalLogs: rows.length,
          present: rows.filter((r) => r.status === "present").length,
          halfDay: rows.filter((r) => r.status === "half_day").length,
          absent: rows.filter((r) => r.status === "absent").length,
          totalOvertimeMinutes: rows.reduce((sum, r) => sum + (r.overtimeMinutes || 0), 0),
        };

  return { type, departments, rows, summary };
}
