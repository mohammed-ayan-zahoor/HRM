import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Payslip from "@/models/Payslip";
import User from "@/models/User";
import Collector from "@/models/Collector";
import StaffAttendance from "@/models/StaffAttendance";
import HRSettings from "@/models/HRSettings";
import SalaryComponent from "@/models/SalaryComponent";
import Department from "@/models/Department";
import Event from "@/models/Event";
import LeaveRequest from "@/models/LeaveRequest";
import { calculatePayroll } from "@/lib/payroll/calculate";
import { getActivePayrollSettings, getPayrollSettingsPeriods, toCalculatorSettings } from "@/lib/payroll/settingsLoader";
import { createAuditLog } from "@/services/auditService";
import mongoose from "mongoose";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();

        const { searchParams } = new URL(req.url);
        const now = new Date();
        const monthStr = searchParams.get('month');
        const yearStr = searchParams.get('year');
        const staffId = searchParams.get('staffId') || searchParams.get('staff');

        const month = monthStr ? parseInt(monthStr) : (now.getMonth() + 1);
        const year = yearStr ? parseInt(yearStr) : now.getFullYear();

        await connectDB();
        const query = { institute: instituteId };
        if (monthStr || !staffId) query.month = month;
        if (yearStr || !staffId) query.year = year;
        if (staffId && mongoose.Types.ObjectId.isValid(staffId)) query.staff = new mongoose.Types.ObjectId(staffId);

        const payslips = await Payslip.find(query)
            .populate('staff', 'profile role hrDetails')
            .sort({ createdAt: -1 });

        return NextResponse.json({ payslips });
    } catch (error) {
        console.error("Failed to fetch payslips:", error);
        return NextResponse.json({ error: "Failed to fetch payslips" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, session, user } = scope;

        const body = await req.json();
        const { staffId, month, year, paymentMode, paymentStatus, notes, includeAttendanceDeduction } = body;

        if (!staffId || !month || !year) {
            return NextResponse.json({ error: "Staff ID, Month, and Year are required" }, { status: 400 });
        }

        await connectDB();

        // Check if payslip already exists
        const exists = await Payslip.exists({ institute: instituteId, staff: staffId, month, year });
        if (exists) {
            return NextResponse.json({ error: "A payslip for this staff member already exists for the chosen month and year" }, { status: 400 });
        }

        // Fetch staff details with department
        const staffMember = await User.findOne({ _id: staffId, institute: instituteId, deletedAt: null })
            .populate('department')
            .populate('hrDetails.earnings.component')
            .populate('hrDetails.deductions.component');

        if (!staffMember) {
            return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
        }

        const basicSalary = staffMember.hrDetails?.basicSalary || 0;

        // Calculate date range of the selected month anchored in IST
        const daysInMo = new Date(year, month, 0).getDate();
        const startDate = new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00.000+05:30`);
        const endDate = new Date(`${year}-${String(month).padStart(2, "0")}-${String(daysInMo).padStart(2, "0")}T23:59:59.999+05:30`);

        const [attendanceLogs, holidayEvents, approvedLeaves, hrSettingsDoc, instituteComponents, activePayrollSettings] = await Promise.all([
            StaffAttendance.find({
                institute: instituteId,
                staff: staffId,
                date: { $gte: startDate, $lte: endDate }
            }).lean(),
            Event.find({
                institute: instituteId,
                category: 'holiday',
                deletedAt: null,
                startDate: { $lte: endDate },
                endDate: { $gte: startDate }
            }).lean(),
            LeaveRequest.find({
                institute: instituteId,
                user: staffId,
                status: 'APPROVED',
                startDate: { $lte: endDate },
                endDate: { $gte: startDate }
            }).populate('leaveType', 'isPaid').lean(),
            HRSettings.findOne({ institute: instituteId }).lean(),
            SalaryComponent.find({
                institute: instituteId,
                isActive: true,
                deletedAt: null
            }).sort({ name: 1 }).lean(),
            getActivePayrollSettings(instituteId, month, year),
            getPayrollSettingsPeriods(instituteId, month, year),
        ]);

        const hrSettings = hrSettingsDoc || {
            shiftStart: "09:00",
            shiftEnd: "18:00",
            checkInGraceMins: 15,
            checkOutGraceMins: 10,
            deductionRatePerHour: 100,
            attendanceDeductionEnabled: true,
            midDayOutEnabled: true,
            overtimeEnabled: true,
            overtimeBufferMins: 30,
            overtimeRatePerHour: 150
        };

        const shouldDeductAttendance = typeof includeAttendanceDeduction === 'boolean'
            ? includeAttendanceDeduction
            : (hrSettings.attendanceDeductionEnabled ?? true);

        const deptShift = staffMember.department?.shiftTimings;
        const hasCustomDeptShift = Boolean(deptShift?.useCustomShift);
        const effectiveCheckInGrace = hasCustomDeptShift
            ? (deptShift.checkInGraceMins ?? 15)
            : (hrSettings.checkInGraceMins ?? 15);
        const effectiveCheckOutGrace = hasCustomDeptShift
            ? (deptShift.checkOutGraceMins ?? 10)
            : (hrSettings.checkOutGraceMins ?? 10);

        const calc = calculatePayroll({
            employee: {
                _id: staffMember._id,
                basicSalary,
                joiningDate: staffMember.hrDetails?.joiningDate,
                exitDate: staffMember.hrDetails?.exitDate,
                departmentId: staffMember.department?._id,
                statutory: staffMember.hrDetails?.statutory || {},
                overtimeEligible: staffMember.hrDetails?.overtimeEligible !== false,
                skillGrade: staffMember.hrDetails?.skillGrade || "",
                wageZone: staffMember.hrDetails?.wageZone || "",
                hasDisability: Boolean(staffMember.hrDetails?.hasDisability),
                esiContributionPeriodLockedUntil: staffMember.hrDetails?.esiContributionPeriodLockedUntil || null,
                salaryRevisions: staffMember.hrDetails?.salaryRevisions || [],
                earnings: staffMember.hrDetails?.earnings || [],
                deductions: staffMember.hrDetails?.deductions || [],
            },
            month,
            year,
            settings: toCalculatorSettings(activePayrollSettings, hrSettings, {
                attendanceDeductionEnabled: shouldDeductAttendance,
                checkInGraceMins: effectiveCheckInGrace,
                checkOutGraceMins: effectiveCheckOutGrace,
                pfPeriods,
            }),
            components: instituteComponents,
            attendanceLogs,
            holidays: holidayEvents,
            leaveRequests: approvedLeaves,
            monthInputs: {
                customEarnings: body.customEarnings,
                customDeductions: body.customDeductions,
            },
        });

        const payslip = await Payslip.create({
            institute: instituteId,
            staff: staffId,
            month,
            year,
            attendanceSummary: calc.attendanceSummary,
            attendanceDeductionEnabled: shouldDeductAttendance,
            basicSalary: calc.basicSalary,
            earnings: calc.earnings,
            deductions: calc.deductions,
            employerContributions: calc.employerContributions,
            settingsVersion: activePayrollSettings?.version || 1,
            netSalary: calc.netSalary,
            paymentStatus: paymentStatus || 'unpaid',
            paymentDate: paymentStatus === 'paid' ? new Date() : null,
            paymentMode: paymentStatus === 'paid' ? (paymentMode || 'Cash') : null,
            notes: notes?.trim() || "",
            generatedBy: new mongoose.Types.ObjectId(user?.id || user?._id || session?.user?.id || "6b0666e7396f97a7cd11a509")
        });

        try {
            await createAuditLog({
                actor: new mongoose.Types.ObjectId(user?.id || user?._id || session?.user?.id || "6b0666e7396f97a7cd11a509"),
                action: 'hr.payslip.generate',
                resource: { type: 'Payslip', id: payslip._id },
                institute: instituteId,
                details: { staffName: staffMember.fullName, month, year, netSalary: calc.netSalary }
            });
        } catch (auditError) {
            console.error('Audit log failed:', auditError);
        }

        return NextResponse.json({ payslip });
    } catch (error) {
        console.error("Failed to generate payslip:", error);
        return NextResponse.json({ error: "Failed to generate payslip" }, { status: 500 });
    }
}
