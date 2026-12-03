import { NextResponse } from "next/server";
import { getAuthScope } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Department from "@/models/Department";
import LeaveType from "@/models/LeaveType";
import LeaveRequest from "@/models/LeaveRequest";
import StaffAttendance from "@/models/StaffAttendance";
import Payslip from "@/models/Payslip";
import BiometricDevice from "@/models/BiometricDevice";
import BiometricRawEvent from "@/models/BiometricRawEvent";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { instituteId } = await getAuthScope();
    await connectDB();

    // Anchor today in Asia/Kolkata
    const now = new Date();
    const istDateStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(now);
    const todayMidnight = new Date(`${istDateStr}T00:00:00.000+05:30`);
    const [yearStr, monthStr] = istDateStr.split("-");
    const currentYear = parseInt(yearStr, 10);
    const currentMonth = parseInt(monthStr, 10);

    const monthStart = new Date(
      `${yearStr}-${monthStr}-01T00:00:00.000+05:30`
    );

    const staffQuery = {
      institute: instituteId,
      role: { $in: ["admin", "instructor", "staff"] },
      email: { $ne: "admin@hrm.local" },
    };

    const [
      allStaff,
      todayAttendance,
      pendingLeaves,
      monthPayslips,
      deptCount,
      leaveTypeCount,
      deviceCount,
      unmatchedPunchCount,
    ] = await Promise.all([
      User.find(staffQuery)
        .populate("hrDetails.designation", "name")
        .select("profile role hrDetails deletedAt createdAt email")
        .lean(),
      StaffAttendance.find({
        institute: instituteId,
        date: todayMidnight,
      })
        .populate("staff", "profile email hrDetails")
        .lean(),
      LeaveRequest.find({
        institute: instituteId,
        status: "PENDING",
      })
        .populate("user", "profile email")
        .sort({ createdAt: 1 })
        .lean(),
      Payslip.find({
        institute: instituteId,
        month: currentMonth,
        year: currentYear,
      })
        .select("paymentStatus netSalary")
        .lean(),
      Department.countDocuments({ institute: instituteId, deletedAt: null }),
      LeaveType.countDocuments({ institute: instituteId, deletedAt: null }),
      BiometricDevice.countDocuments({ status: "active" }),
      BiometricRawEvent.countDocuments({
        state: { $in: ["unmatched", "needs_review"] },
      }),
    ]);

    const activeStaff = allStaff.filter((s) => !s.deletedAt);
    const headcount = activeStaff.length;
    const missingPinCount = activeStaff.filter(
      (s) => !s.hrDetails?.biometricId
    ).length;

    // 1. Headcount 12-month sparkline & this-month delta (IST-anchored)
    const sparkline = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(currentYear, currentMonth - 1 - i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const endOfMonth = new Date(
        `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}T23:59:59.999+05:30`
      );
      const countAtMonthEnd = allStaff.filter((s) => {
        const joined = new Date(s.hrDetails?.joiningDate || s.createdAt);
        const left = s.deletedAt ? new Date(s.deletedAt) : null;
        return joined <= endOfMonth && (!left || left > endOfMonth);
      }).length;
      sparkline.push(countAtMonthEnd);
    }

    const joinedThisMonth = allStaff.filter((s) => {
      const joined = new Date(s.hrDetails?.joiningDate || s.createdAt);
      return joined >= monthStart && joined <= now;
    }).length;
    const leftThisMonth = allStaff.filter((s) => {
      return s.deletedAt && new Date(s.deletedAt) >= monthStart;
    }).length;

    // 2. Today's Attendance Breakdown
    const activeIds = new Set(activeStaff.map((s) => s._id.toString()));
    const activeAttendance = todayAttendance.filter(
      (r) => r.staff && activeIds.has((r.staff._id || r.staff).toString())
    );
    const lateCount = activeAttendance.filter(
      (r) => r.status === "late" || (r.lateMinutes || 0) > 0
    ).length;
    const onLeaveCount = activeAttendance.filter(
      (r) => r.status === "on_leave"
    ).length;
    const presentCount = activeAttendance.filter(
      (r) => r.status === "present" && (r.lateMinutes || 0) === 0
    ).length;
    const accountedIn = presentCount + lateCount;
    const notInYetCount = Math.max(
      0,
      headcount - accountedIn - onLeaveCount
    );

    const recentPunches = activeAttendance
      .filter((r) => r.checkInTime)
      .slice(0, 6)
      .map((r) => {
        const s = r.staff || {};
        const p = s.profile || {};
        const name =
          `${p.firstName || ""} ${p.lastName || ""}`.trim() ||
          s.email ||
          "Employee";
        const initials = name
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        return {
          name,
          initials,
          time: r.checkInTime,
          status:
            (r.lateMinutes || 0) > 0 || r.status === "late"
              ? "Late"
              : r.status === "on_leave"
              ? "On Leave"
              : "Present",
          avatar: p.avatar || null,
        };
      });

    // 3. Pending Leaves + Avatar Stack + Oldest Waiting Days
    const oldestLeave = pendingLeaves[0] || null;
    const oldestWaitingDays = oldestLeave
      ? Math.max(
          0,
          Math.floor(
            (now.getTime() - new Date(oldestLeave.createdAt).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        )
      : 0;
    const leaveRequesters = pendingLeaves.slice(0, 4).map((lr) => {
      const u = lr.user || {};
      const p = u.profile || {};
      const name =
        `${p.firstName || ""} ${p.lastName || ""}`.trim() || u.email || "Staff";
      return {
        name,
        initials: name
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
        avatar: p.avatar || null,
      };
    });

    // 4. Monthly Payroll Status & Payday Countdown
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    const todayDay = parseInt(istDateStr.split("-")[2], 10);
    const daysUntilPayday = Math.max(0, daysInMonth - todayDay);
    const totalPayrollNet = monthPayslips.reduce(
      (sum, ps) => sum + (ps.netSalary || 0),
      0
    );
    const paidCount = monthPayslips.filter(
      (ps) => ps.paymentStatus === "paid"
    ).length;

    let payrollStatus = "Not started";
    if (monthPayslips.length > 0) {
      if (paidCount === monthPayslips.length) {
        payrollStatus = "Paid";
      } else if (paidCount > 0) {
        payrollStatus = "Partial";
      } else {
        payrollStatus = "Draft";
      }
    }

    const monthLabel = new Intl.DateTimeFormat("en-US", {
      month: "short",
      year: "numeric",
    }).format(monthStart);
    const payDateLabel = `${new Intl.DateTimeFormat("en-US", {
      month: "short",
    }).format(monthStart)} ${daysInMonth}`;

    // 5. Needs Attention Inbox (real items only)
    const attentionItems = [];
    if (pendingLeaves.length > 0) {
      attentionItems.push({
        id: "leaves",
        label: `${pendingLeaves.length} leave ${
          pendingLeaves.length === 1 ? "request" : "requests"
        } awaiting approval`,
        meta:
          oldestWaitingDays > 0
            ? `Oldest waiting ${oldestWaitingDays}d`
            : "Submitted today",
        severity: oldestWaitingDays >= 2 ? "warning" : "neutral",
        href: "/admin/hr/leave-requests",
        cta: "Review",
      });
    }
    if (unmatchedPunchCount > 0) {
      attentionItems.push({
        id: "unmatched",
        label: `${unmatchedPunchCount} unmatched biometric ${
          unmatchedPunchCount === 1 ? "punch" : "punches"
        }`,
        meta: "Unknown terminal PINs need linking",
        severity: "warning",
        href: "/admin/hr/attendance",
        cta: "Link PINs",
      });
    }
    if (headcount > 0 && missingPinCount > 0) {
      attentionItems.push({
        id: "pins",
        label: `${missingPinCount} ${
          missingPinCount === 1 ? "employee" : "employees"
        } without a biometric PIN`,
        meta: "Required for MB400 terminal sync",
        severity: "neutral",
        href: "/",
        cta: "Assign PINs",
      });
    }
    if (headcount > 0 && payrollStatus !== "Paid" && daysUntilPayday <= 7) {
      attentionItems.push({
        id: "payroll",
        label: `Payroll due in ${daysUntilPayday} ${
          daysUntilPayday === 1 ? "day" : "days"
        }`,
        meta: `${monthLabel} · ${monthPayslips.length}/${headcount} generated`,
        severity: daysUntilPayday <= 2 ? "warning" : "neutral",
        href: "/admin/hr/payslips",
        cta: "Open payroll",
      });
    }

    // 6. Setup Checklist (shown when headcount === 0)
    const setupChecklist = [
      {
        id: "departments",
        title: "Add departments & shift timings",
        description: "Define shift start, end, and late grace windows.",
        done: deptCount > 0,
        href: "/admin/departments",
        cta: "Add departments",
      },
      {
        id: "employees",
        title: "Register your first employee",
        description: "Create employee profiles and assign biometric PINs.",
        done: headcount > 0,
        href: "/",
        cta: "Register employee",
      },
      {
        id: "device",
        title: "Connect ZKTeco MB400 terminal",
        description: "Register your terminal serial and ADMS or LAN mode.",
        done: deviceCount > 0,
        href: "/admin/hr/settings",
        cta: "Configure device",
      },
      {
        id: "leaves",
        title: "Set leave types & quotas",
        description: "Configure Casual, Sick, or Earned leave allowances.",
        done: leaveTypeCount > 0,
        href: "/admin/hr/leave-types",
        cta: "Add leave types",
      },
    ];

    return NextResponse.json({
      updatedAt: now.toISOString(),
      headcount: {
        total: headcount,
        joinedThisMonth,
        leftThisMonth,
        sparkline,
      },
      attendance: {
        present: presentCount,
        late: lateCount,
        onLeave: onLeaveCount,
        notInYet: notInYetCount,
        accountedIn,
        recentPunches,
      },
      leaves: {
        pendingCount: pendingLeaves.length,
        oldestWaitingDays,
        requesters: leaveRequesters,
      },
      payroll: {
        status: payrollStatus,
        netTotal: totalPayrollNet,
        monthLabel,
        payDateLabel,
        daysUntilPayday,
      },
      attentionItems,
      setupChecklist,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard summary" },
      { status: 500 }
    );
  }
}
