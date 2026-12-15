import { NextResponse } from "next/server";
import { getAuthScope, requireRole, requireSelfOrRole } from "@/lib/getAuthScope";
import { validateStaffFields, maskSensitiveStaffData } from "@/lib/hrValidation";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Membership from "@/models/Membership";
import Payslip from "@/models/Payslip";
import StaffAttendance from "@/models/StaffAttendance";
import LeaveRequest from "@/models/LeaveRequest";
import SalaryComponent from "@/models/SalaryComponent";
import Designation from "@/models/Designation";
import { createAuditLog } from "@/services/auditService";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

export async function GET(req, { params }) {
    try {
        const scope = await getAuthScope();
        const { instituteId } = scope;

        const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
        const id = resolvedParams?.id;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
        }

        const selfDenied = requireSelfOrRole(scope, id);
        if (selfDenied) return selfDenied;

        await connectDB();

        const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null })
            .populate('department', 'name code shiftTimings')
            .populate('hrDetails.designation', 'name')
            .populate('hrDetails.reportingManager', 'profile.firstName profile.lastName employeeCode')
            .populate('hrDetails.earnings.component', 'name type calculationType percentageBasis defaultValue isActive')
            .populate('hrDetails.deductions.component', 'name type calculationType percentageBasis defaultValue isActive')
            .select('-passwordHash -faceDescriptor');

        if (!staff) {
            return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
        }

        // Fetch attendance metrics for requested or current month
        const searchParams = new URL(req.url).searchParams;
        const now = new Date();
        const reqMonth = parseInt(searchParams.get('month'), 10);
        const reqYear = parseInt(searchParams.get('year'), 10);

        const year = (!isNaN(reqYear) && reqYear >= 2000 && reqYear <= 2100) ? reqYear : now.getFullYear();
        const month = (!isNaN(reqMonth) && reqMonth >= 1 && reqMonth <= 12) ? reqMonth - 1 : now.getMonth();

        const startOfMonth = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
        const endOfMonth = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

        const currentMonthLogs = await StaffAttendance.find({
            institute: instituteId,
            staff: id,
            date: { $gte: startOfMonth, $lte: endOfMonth }
        }).sort({ date: 1 });

        const attendanceSummary = {
            present: 0,
            absent: 0,
            halfDay: 0,
            onLeave: 0,
            holiday: 0,
            totalLateHours: 0,
            totalOvertimeHours: 0
        };

        const hrSettings = await (await import("@/models/HRSettings")).default.findOne({ institute: instituteId }).lean();
        const checkInGrace = hrSettings?.checkInGraceMins ?? 15;
        const otBuffer = hrSettings?.overtimeBufferMins ?? 30;
        const otEnabled = hrSettings?.overtimeEnabled !== false && staff.hrDetails?.overtimeEligible !== false;

        currentMonthLogs.forEach(log => {
            if (log.status === 'present') attendanceSummary.present++;
            else if (log.status === 'absent') attendanceSummary.absent++;
            else if (log.status === 'half_day') attendanceSummary.halfDay++;
            else if (log.status === 'on_leave') attendanceSummary.onLeave++;
            else if (log.status === 'holiday') attendanceSummary.holiday++;

            if (log.lateMinutes && log.lateMinutes > checkInGrace) {
                attendanceSummary.totalLateHours += Math.ceil(log.lateMinutes / 60);
            }
            if (otEnabled && log.overtimeMinutes && log.overtimeMinutes > otBuffer) {
                attendanceSummary.totalOvertimeHours += Math.floor((log.overtimeMinutes - otBuffer) / 60);
            }
        });

        // Fetch payslips history
        const payslips = await Payslip.find({ institute: instituteId, staff: id })
            .sort({ year: -1, month: -1 });

        // Fetch active salary components for master selection
        const availableComponents = await SalaryComponent.find({
            institute: instituteId,
            isActive: true,
            deletedAt: null
        }).sort({ type: 1, name: 1 });

        return NextResponse.json({
            staff: maskSensitiveStaffData(staff, scope.role),
            attendanceMetrics: {
                summary: attendanceSummary,
                currentMonthLogs,
                month: month + 1,
                year
            },
            payslips,
            availableComponents
        });
    } catch (error) {
        console.error("Error fetching staff member profile:", error);
        return NextResponse.json({ error: "Failed to fetch staff member profile" }, { status: 500 });
    }
}

export async function PATCH(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;

        const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
        const id = resolvedParams?.id;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
        }

        const body = await req.json();
        const validationErr = validateStaffFields(body);
        if (validationErr) {
            return NextResponse.json({ error: validationErr }, { status: 400 });
        }
        await connectDB();

        // Restore soft-deleted / archived staff member
        if (body.restore === true) {
            const staffToRestore = await User.findOne({ _id: id, institute: instituteId });
            if (!staffToRestore) {
                return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
            }
            staffToRestore.deletedAt = null;
            staffToRestore.deletedBy = null;
            staffToRestore.isActive = true;
            if (!staffToRestore.hrDetails) staffToRestore.hrDetails = {};
            if (staffToRestore.hrDetails.employmentStatus === 'archived') {
                staffToRestore.hrDetails.employmentStatus = 'active';
            }
            await staffToRestore.save();
            try {
                await createAuditLog({
                    actor: scope.user?.id || scope.user?._id || "system",
                    action: 'hr.staff.restore',
                    resource: { type: 'User', id: staffToRestore._id },
                    institute: instituteId,
                    details: { name: `${staffToRestore.profile?.firstName} ${staffToRestore.profile?.lastName}` }
                });
            } catch (auditError) {
                console.error('Audit log failed:', auditError);
            }
            return NextResponse.json({ message: "Staff member restored successfully", staff: staffToRestore });
        }

        const staff = await User.findOne({ _id: id, institute: instituteId, deletedAt: null }).select("+passwordHash");
        if (!staff) {
            return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
        }

        const sensitiveChanged = [];
        const prevSnap = {
            email: staff.email,
            dob: staff.profile?.dateOfBirth ? new Date(staff.profile.dateOfBirth).toISOString().slice(0, 10) : "",
            basicSalary: staff.hrDetails?.basicSalary || 0,
            panNumber: staff.hrDetails?.panNumber || "",
            bankAccount: staff.hrDetails?.bankDetails?.accountNumber || "",
            employmentStatus: staff.hrDetails?.employmentStatus || "active",
        };

        // 1. Profile fields
        if (!staff.profile) staff.profile = {};
        if (body.name !== undefined && body.firstName === undefined) {
            const parts = String(body.name).trim().split(/\s+/);
            if (parts[0]) staff.profile.firstName = parts[0];
            staff.profile.lastName = parts.slice(1).join(" ");
        }
        if (body.firstName !== undefined) staff.profile.firstName = body.firstName.trim();
        if (body.lastName !== undefined) staff.profile.lastName = body.lastName.trim();
        if (body.phone !== undefined) staff.profile.phone = body.phone.trim();
        if (body.avatar !== undefined) staff.profile.avatar = body.avatar;
        if (body.gender !== undefined) staff.profile.gender = body.gender;
        if (body.bloodGroup !== undefined) staff.profile.bloodGroup = body.bloodGroup;
        if (body.dob !== undefined) {
            const nextDob = body.dob ? new Date(body.dob).toISOString().slice(0, 10) : "";
            if (nextDob !== prevSnap.dob) sensitiveChanged.push("dateOfBirth");
            staff.profile.dateOfBirth = body.dob ? new Date(body.dob) : null;
        }
        if (body.address !== undefined) staff.profile.address = body.address;
        if (body.emergencyContact !== undefined) {
            staff.profile.emergencyContact = {
                name: body.emergencyContact?.name?.trim() || "",
                phone: body.emergencyContact?.phone?.trim() || "",
                relation: body.emergencyContact?.relation?.trim() || "",
            };
        }

        // 1b. Employee Code (HR)
        const rawEmpCode = body.employeeCode !== undefined ? body.employeeCode : body.employeeId;
        if (rawEmpCode !== undefined && rawEmpCode !== null) {
            const trimmedCode = rawEmpCode.toString().trim().toUpperCase();
            if (trimmedCode && trimmedCode !== staff.employeeCode) {
                const existingEmp = await User.findOne({
                    _id: { $ne: staff._id },
                    institute: instituteId,
                    employeeCode: trimmedCode,
                    deletedAt: null
                });
                if (existingEmp) {
                    return NextResponse.json({ error: "Employee code is already in use by another staff member" }, { status: 400 });
                }
                staff.employeeCode = trimmedCode;
            }
        }

        // 2. Email & Password updates
        if (body.email !== undefined && body.email !== null) {
            const newEmail = body.email.trim().toLowerCase();
            if (newEmail !== staff.email) {
                if (!/^\S+@\S+\.\S+$/.test(newEmail)) {
                    return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
                }
                const existingUser = await User.findOne({
                    _id: { $ne: staff._id },
                    email: newEmail,
                    deletedAt: null
                });
                if (existingUser) {
                    return NextResponse.json({ error: "A user with this email address already exists" }, { status: 400 });
                }
                staff.email = newEmail;
            }
        }

        // Password updates are restricted to POST /api/v1/hr/staff/[id]/password (admin-only).
        if (body.password !== undefined) {
            return NextResponse.json(
                { error: "Password changes must use the admin password reset endpoint" },
                { status: 400 }
            );
        }

        // 3. Role & Login Access & Department
        if (body.role && ['admin', 'instructor', 'staff'].includes(body.role)) {
            staff.role = body.role;
            await Membership.findOneAndUpdate(
                { user: staff._id, institute: instituteId },
                { role: body.role, isActive: true },
                { upsert: true }
            );
        } else {
            await Membership.findOneAndUpdate(
                { user: staff._id, institute: instituteId },
                { $setOnInsert: { role: staff.role, isActive: true } },
                { upsert: true }
            );
        }

        if (body.allowLogin !== undefined) {
            staff.allowLogin = !!body.allowLogin;
        }

        // Guard: cannot enable login access if email is still an internal synthetic placeholder
        if (staff.allowLogin && staff.email?.endsWith("@ims.internal")) {
            return NextResponse.json({
                error: "Please assign a valid email address before enabling portal login."
            }, { status: 400 });
        }

        if (body.permissions !== undefined && Array.isArray(body.permissions)) {
            staff.permissions = body.permissions;
        }
        if (body.department !== undefined) {
            staff.department = (body.department && mongoose.Types.ObjectId.isValid(body.department))
                ? new mongoose.Types.ObjectId(body.department)
                : null;
        }

        // 3. HR details
        if (!staff.hrDetails) staff.hrDetails = {};
        if (body.biometricId !== undefined) {
            const cleanBioId = body.biometricId ? body.biometricId.trim() : null;
            if (cleanBioId && cleanBioId !== staff.hrDetails?.biometricId) {
                const existingBio = await User.findOne({
                    _id: { $ne: staff._id },
                    institute: instituteId,
                    "hrDetails.biometricId": cleanBioId,
                    deletedAt: null
                });
                if (existingBio) {
                    return NextResponse.json({
                        error: `Biometric PIN ${cleanBioId} is already assigned to ${existingBio.fullName || existingBio.email}`
                    }, { status: 400 });
                }
            }
            staff.hrDetails.biometricId = cleanBioId;
        }
        if (body.designation !== undefined) {
            staff.hrDetails.designation = (body.designation && mongoose.Types.ObjectId.isValid(body.designation)) ? body.designation : null;
        }
        if (body.qualification !== undefined) staff.hrDetails.qualification = body.qualification.trim();
        const parseIST = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "").trim()) ? new Date(`${String(v).trim()}T00:00:00.000+05:30`) : new Date(v));
        if (body.joiningDate !== undefined) staff.hrDetails.joiningDate = body.joiningDate ? parseIST(body.joiningDate) : null;
        else if (body.dateHired !== undefined) staff.hrDetails.joiningDate = body.dateHired ? parseIST(body.dateHired) : null;
        if (body.exitDate !== undefined) staff.hrDetails.exitDate = body.exitDate ? parseIST(body.exitDate) : null;
        if (body.probationEndDate !== undefined) staff.hrDetails.probationEndDate = body.probationEndDate ? parseIST(body.probationEndDate) : null;
        if (body.employmentType !== undefined) staff.hrDetails.employmentType = body.employmentType;
        if (body.employmentStatus !== undefined) {
            if (body.employmentStatus !== prevSnap.employmentStatus) sensitiveChanged.push("employmentStatus");
            staff.hrDetails.employmentStatus = body.employmentStatus;
        }
        if (body.reportingManager !== undefined) {
            staff.hrDetails.reportingManager = (body.reportingManager && mongoose.Types.ObjectId.isValid(body.reportingManager))
                ? new mongoose.Types.ObjectId(body.reportingManager)
                : null;
        }
        if (body.workLocation !== undefined) staff.hrDetails.workLocation = body.workLocation?.trim() || "";
        if (body.basicSalary !== undefined) {
            const newBasic = Math.max(0, parseFloat(body.basicSalary) || 0);
            if (newBasic !== (staff.hrDetails.basicSalary || 0)) {
                sensitiveChanged.push("basicSalary");
                const eff =
                    body.effectiveFrom ||
                    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
                if (!Array.isArray(staff.hrDetails.salaryRevisions)) {
                    staff.hrDetails.salaryRevisions = [];
                }
                staff.hrDetails.salaryRevisions.push({
                    basicSalary: newBasic,
                    effectiveFrom: eff,
                    reason: body.revisionReason?.trim() || "Profile update",
                    updatedBy: scope.user._id,
                    updatedAt: new Date(),
                });
            }
            staff.hrDetails.basicSalary = newBasic;
        }

        if (body.overtimeEligible !== undefined) {
            const nextOt = Boolean(body.overtimeEligible);
            const nextReason = body.overtimeExemptReason !== undefined
                ? String(body.overtimeExemptReason || "").trim()
                : (staff.hrDetails?.overtimeExemptReason || "");
            if (!nextOt && !nextReason) {
                return NextResponse.json(
                    { error: "A documented exempt role or reason is required when disabling Overtime (OT) eligibility." },
                    { status: 400 }
                );
            }
            staff.hrDetails.overtimeEligible = nextOt;
            staff.hrDetails.overtimeExemptReason = nextOt ? "" : nextReason;
        } else if (body.overtimeExemptReason !== undefined) {
            staff.hrDetails.overtimeExemptReason = String(body.overtimeExemptReason || "").trim();
        }
        if (body.skillGrade !== undefined) staff.hrDetails.skillGrade = String(body.skillGrade || "").trim();
        if (body.wageZone !== undefined) staff.hrDetails.wageZone = String(body.wageZone || "").trim();
        if (body.hasDisability !== undefined) staff.hrDetails.hasDisability = Boolean(body.hasDisability);

        if (body.statutory !== undefined && typeof body.statutory === "object") {
            const cur = staff.hrDetails.statutory || {};
            staff.hrDetails.statutory = {
                pfApplicable: body.statutory.pfApplicable ?? cur.pfApplicable ?? true,
                esiApplicable: body.statutory.esiApplicable ?? cur.esiApplicable ?? true,
                ptApplicable: body.statutory.ptApplicable ?? cur.ptApplicable ?? true,
                tdsApplicable: body.statutory.tdsApplicable ?? cur.tdsApplicable ?? true,
                tdsAmount: Math.max(0, Number(body.statutory.tdsAmount ?? cur.tdsAmount ?? 0) || 0),
            };
        }

        // 4. Statutory numbers & Bank details
        if (body.panNumber !== undefined) {
            const nextPan = body.panNumber.trim().toUpperCase();
            if (nextPan !== prevSnap.panNumber) sensitiveChanged.push("panNumber");
            staff.hrDetails.panNumber = nextPan;
        }
        if (body.uanNumber !== undefined) staff.hrDetails.uanNumber = body.uanNumber.trim();
        if (body.esiNumber !== undefined) staff.hrDetails.esiNumber = body.esiNumber.trim();
        if (body.bankDetails !== undefined) {
            const nextAcct = body.bankDetails.accountNumber?.trim() || "";
            if (nextAcct !== prevSnap.bankAccount) sensitiveChanged.push("bankDetails");
            staff.hrDetails.bankDetails = {
                accountName: body.bankDetails.accountName?.trim() || "",
                accountNumber: nextAcct,
                bankName: body.bankDetails.bankName?.trim() || "",
                ifscCode: body.bankDetails.ifscCode?.trim()?.toUpperCase() || "",
                branch: body.bankDetails.branch?.trim() || ""
            };
        }

        // 5. Salary Structure: Earnings Array (supports flat/percentage mode + effective dates; 0 = excluded)
        if (Array.isArray(body.earnings)) {
            for (const e of body.earnings) {
                const amt = Number(e.amount);
                if (isNaN(amt) || amt < 0 || (e.mode === "percentage" && amt > 100)) {
                    return NextResponse.json({ error: "Invalid earning override value" }, { status: 400 });
                }
            }
            staff.hrDetails.earnings = body.earnings
                .filter(e => e.component && mongoose.Types.ObjectId.isValid(e.component))
                .map(e => ({
                    component: e.component,
                    mode: e.mode === "percentage" ? "percentage" : "flat",
                    amount: Math.max(0, parseFloat(e.amount) || 0),
                    effectiveFrom: e.effectiveFrom || null,
                    effectiveTo: e.effectiveTo || null,
                }));
        }

        // 6. Deductions Array
        if (Array.isArray(body.deductions)) {
            for (const d of body.deductions) {
                const amt = Number(d.amount);
                if (isNaN(amt) || amt < 0 || (d.mode === "percentage" && amt > 100)) {
                    return NextResponse.json({ error: "Invalid deduction override value" }, { status: 400 });
                }
            }
            staff.hrDetails.deductions = body.deductions
                .filter(d => d.component && mongoose.Types.ObjectId.isValid(d.component))
                .map(d => ({
                    component: d.component,
                    mode: d.mode === "percentage" ? "percentage" : "flat",
                    amount: Math.max(0, parseFloat(d.amount) || 0),
                    effectiveFrom: d.effectiveFrom || null,
                    effectiveTo: d.effectiveTo || null,
                }));
        }

        await staff.save();

        if (staff.email !== prevSnap.email) sensitiveChanged.push("email");

        try {
            await createAuditLog({
                actor: scope.user?.id || scope.user?._id || "system",
                action: 'hr.staff.update',
                resource: { type: 'User', id: staff._id },
                institute: instituteId,
                details: {
                    name: `${staff.profile?.firstName} ${staff.profile?.lastName}`,
                    role: staff.role,
                    sensitiveFieldsChanged: sensitiveChanged,
                }
            });
        } catch (auditError) {
            console.error('Audit log failed:', auditError);
        }

        const updatedStaff = await User.findById(id)
            .populate('department', 'name code shiftTimings')
            .populate('hrDetails.designation', 'name')
            .populate('hrDetails.reportingManager', 'profile.firstName profile.lastName employeeCode')
            .populate('hrDetails.earnings.component', 'name type calculationType percentageBasis defaultValue isActive')
            .populate('hrDetails.deductions.component', 'name type calculationType percentageBasis defaultValue isActive')
            .select('-passwordHash -faceDescriptor');

        return NextResponse.json({ staff: updatedStaff, message: "Staff profile updated successfully" });
    } catch (error) {
        console.error("Error updating staff member:", error);
        return NextResponse.json({ error: error.message || "Failed to update staff member" }, { status: 500 });
    }
}

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user } = scope;

        const resolvedParams = await (params instanceof Promise ? params : Promise.resolve(params));
        const id = resolvedParams?.id;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid staff ID" }, { status: 400 });
        }

        const permanent = new URL(req.url).searchParams.get("permanent") === "true";

        await connectDB();

        const staff = await User.findOne({ _id: id, institute: instituteId });
        if (!staff) {
            return NextResponse.json({ error: "Staff member not found" }, { status: 404 });
        }

        if (permanent) {
            const [hasPayslip, hasAttendance, hasLeave] = await Promise.all([
                Payslip.exists({ institute: instituteId, staff: id }),
                StaffAttendance.exists({ institute: instituteId, staff: id }),
                LeaveRequest.exists({ institute: instituteId, staff: id }),
            ]);
            if (hasPayslip || hasAttendance || hasLeave) {
                return NextResponse.json(
                    { error: "Cannot permanently delete employee with attendance, leave, or payslip history. Archive instead." },
                    { status: 409 }
                );
            }
            await User.deleteOne({ _id: id, institute: instituteId });
            return NextResponse.json({ message: "Staff member permanently deleted" });
        }

        if (staff.deletedAt) {
            return NextResponse.json({ error: "Staff member is already archived" }, { status: 400 });
        }

        staff.deletedAt = new Date();
        staff.deletedBy = user?.id;
        staff.isActive = false;
        if (!staff.hrDetails) staff.hrDetails = {};
        staff.hrDetails.employmentStatus = 'archived';
        await staff.save();

        try {
            await createAuditLog({
                actor: user?.id || user?._id || "system",
                action: 'hr.staff.archive',
                resource: { type: 'User', id: staff._id },
                institute: instituteId,
                details: { name: `${staff.profile?.firstName} ${staff.profile?.lastName}`, role: staff.role }
            });
        } catch (auditError) {
            console.error('Audit log failed:', auditError);
        }

        return NextResponse.json({ message: "Staff member archived successfully" });
    } catch (error) {
        console.error("Error deleting staff member:", error);
        return NextResponse.json({ error: "Failed to delete staff member" }, { status: 500 });
    }
}
