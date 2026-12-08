import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import StaffAttendance from "@/models/StaffAttendance";
import User from "@/models/User";
import HRSettings from "@/models/HRSettings";
import Department from "@/models/Department";
import { createAuditLog } from "@/services/auditService";
import { parseMinutesOfDay } from "@/lib/timeFormat";
import mongoose from "mongoose";

function getISTDayBounds(dateStr) {
    const clean = String(dateStr || "").trim();
    const dayStart = /^\d{4}-\d{2}-\d{2}$/.test(clean)
        ? new Date(`${clean}T00:00:00.000+05:30`)
        : new Date(clean);
    if (isNaN(dayStart.getTime())) return null;
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    return { dayStart, dayEnd };
}

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();

        const { searchParams } = new URL(req.url);
        const dateStr = searchParams.get('date');
        const staffId = searchParams.get('staff');
        const departmentId = searchParams.get('department');

        await connectDB();

        // 1. If date is provided, return attendance list for all staff members on that IST day
        if (dateStr) {
            const bounds = getISTDayBounds(dateStr);
            if (!bounds) {
                return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
            }
            const { dayStart, dayEnd } = bounds;

            const staffQuery = {
                institute: instituteId,
                role: { $in: ['admin', 'instructor', 'staff'] },
                email: { $ne: 'admin@hrm.local' },
                deletedAt: null
            };

            if (departmentId && mongoose.Types.ObjectId.isValid(departmentId)) {
                staffQuery.department = new mongoose.Types.ObjectId(departmentId);
            }

            // Fetch default institute HR settings for fallback shift timings
            const [hrSettings, staffList, attendanceRecords] = await Promise.all([
                HRSettings.findOne({ institute: instituteId }).lean(),
                User.find(staffQuery)
                    .populate('department', 'name code shiftTimings')
                    .populate('hrDetails.designation', 'name')
                    .select('profile role hrDetails department faceEnrolledAt')
                    .sort({ "profile.firstName": 1 }),
                StaffAttendance.find({
                    institute: instituteId,
                    date: { $gte: dayStart, $lt: dayEnd }
                }).sort({ updatedAt: -1 })
            ]);

            // Map records together with resolved effectiveShift
            const data = staffList.map(member => {
                const record = attendanceRecords.find(r => r.staff.toString() === member._id.toString());
                const deptShift = member.department?.shiftTimings;
                const hasCustomDeptShift = Boolean(deptShift?.useCustomShift);

                const effectiveShift = hasCustomDeptShift ? {
                    isDepartmentShift: true,
                    departmentName: member.department.name,
                    shiftStart: deptShift.shiftStart || "09:00",
                    shiftEnd: deptShift.shiftEnd || "18:00",
                    checkInGraceMins: deptShift.checkInGraceMins ?? 15,
                    checkOutGraceMins: deptShift.checkOutGraceMins ?? 10
                } : {
                    isDepartmentShift: false,
                    departmentName: member.department?.name || null,
                    shiftStart: hrSettings?.shiftStart || "09:00",
                    shiftEnd: hrSettings?.shiftEnd || "18:00",
                    checkInGraceMins: hrSettings?.checkInGraceMins ?? 15,
                    checkOutGraceMins: hrSettings?.checkOutGraceMins ?? 10
                };

                let workingHours = 0;
                if (record?.checkInTime && record?.checkOutTime) {
                    const inM = parseMinutesOfDay(record.checkInTime);
                    const outM = parseMinutesOfDay(record.checkOutTime);
                    if (inM !== null && outM !== null && outM > inM) {
                        workingHours = Number((Math.max(0, outM - inM - (record.midDayOutMinutes || 0)) / 60).toFixed(1));
                    }
                }

                return {
                    staff: member,
                    effectiveShift,
                    status: record ? record.status : 'not_marked',
                    remarks: record ? record.remarks : '',
                    attendanceId: record ? record._id : null,
                    checkInTime: record ? record.checkInTime : '',
                    checkOutTime: record ? record.checkOutTime : '',
                    workingHours,
                    lateMinutes: record ? (record.lateMinutes || 0) : 0,
                    earlyDepartureMinutes: record ? (record.earlyDepartureMinutes || 0) : 0,
                    overtimeMinutes: record ? (record.overtimeMinutes || 0) : 0,
                    midDayOutMinutes: record ? (record.midDayOutMinutes || 0) : 0,
                    source: record ? (record.source || 'manual') : null
                };
            });

            return NextResponse.json({ date: dateStr, records: data });
        }

        // 2. If staffId is provided, return their full attendance history
        if (staffId) {
            const records = await StaffAttendance.find({
                institute: instituteId,
                staff: staffId
            })
            .sort({ date: -1 });

            return NextResponse.json({ records });
        }

        return NextResponse.json({ error: "Missing date or staff query parameter" }, { status: 400 });
    } catch (error) {
        console.error("Failed to fetch staff attendance:", error);
        return NextResponse.json({ error: "Failed to fetch staff attendance" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, session, user } = scope;

        const body = await req.json();
        const { date, records } = body; // date: yyyy-mm-dd, records: [{ staffId, status, remarks, checkInTime, checkOutTime, lateMinutes, earlyDepartureMinutes, overtimeMinutes, midDayOutMinutes }]

        if (!date || !Array.isArray(records)) {
            return NextResponse.json({ error: "Date and records array are required" }, { status: 400 });
        }

        const bounds = getISTDayBounds(date);
        if (!bounds) {
            return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
        }
        const { dayStart, dayEnd } = bounds;

        await connectDB();

        const adminActorId = new mongoose.Types.ObjectId(user?.id || user?._id || session?.user?.id || "6b0666e7396f97a7cd11a509");

        const staffIds = records.map((r) => r.staffId).filter((id) => mongoose.Types.ObjectId.isValid(id));
        const [hrSettings, staffDocs] = await Promise.all([
            HRSettings.findOne({ institute: instituteId }).lean(),
            User.find({ _id: { $in: staffIds } }).populate("department", "shiftTimings").select("department").lean(),
        ]);
        const staffMap = new Map(staffDocs.map((s) => [s._id.toString(), s]));

        const bulkOperations = records.map(rec => {
            let resolvedStatus = rec.status;
            let resolvedLate = rec.lateMinutes !== undefined ? (Number(rec.lateMinutes) || 0) : undefined;

            const cleanIn = typeof rec.checkInTime === "string" && rec.checkInTime.trim() ? rec.checkInTime.trim() : null;
            const cleanOut = typeof rec.checkOutTime === "string" && rec.checkOutTime.trim() ? rec.checkOutTime.trim() : null;

            if (resolvedStatus === "present" && cleanIn && resolvedLate === undefined) {
                const inM = parseMinutesOfDay(cleanIn);
                const member = staffMap.get(String(rec.staffId));
                const deptShift = member?.department?.shiftTimings;
                const shiftStart = deptShift?.enabled ? (deptShift.shiftStart || "09:00") : (hrSettings?.shiftStart || "09:00");
                const grace = deptShift?.enabled ? (deptShift.checkInGraceMins ?? 15) : (hrSettings?.checkInGraceMins ?? 15);
                const shiftM = parseMinutesOfDay(shiftStart);
                if (inM !== null && shiftM !== null && inM > shiftM + grace) {
                    resolvedStatus = "late";
                    resolvedLate = inM - shiftM;
                } else {
                    resolvedLate = 0;
                }
            }

            const updateFields = {
                status: resolvedStatus,
                remarks: rec.remarks || "",
                markedBy: adminActorId
            };

            if (rec.checkInTime !== undefined) updateFields.checkInTime = cleanIn || "";
            if (rec.checkOutTime !== undefined) updateFields.checkOutTime = cleanOut || "";
            if (resolvedLate !== undefined) updateFields.lateMinutes = resolvedLate;
            if (rec.earlyDepartureMinutes !== undefined) updateFields.earlyDepartureMinutes = Number(rec.earlyDepartureMinutes) || 0;
            if (rec.overtimeMinutes !== undefined) updateFields.overtimeMinutes = Number(rec.overtimeMinutes) || 0;
            if (rec.midDayOutMinutes !== undefined) updateFields.midDayOutMinutes = Number(rec.midDayOutMinutes) || 0;
            if (rec.source !== undefined) updateFields.source = rec.source;

            return {
                updateOne: {
                    filter: {
                        institute: instituteId,
                        date: { $gte: dayStart, $lt: dayEnd },
                        staff: rec.staffId
                    },
                    update: {
                        $set: updateFields,
                        $setOnInsert: { date: dayStart }
                    },
                    upsert: true
                }
            };
        });

        await StaffAttendance.bulkWrite(bulkOperations);

        try {
            await createAuditLog({
                actor: adminActorId,
                action: 'hr.attendance.mark',
                resource: { type: 'StaffAttendance' },
                institute: instituteId,
                details: { date, totalRecords: records.length }
            });
        } catch (auditError) {
            console.error('Audit log failed:', auditError);
        }

        return NextResponse.json({ success: true, message: "Staff attendance updated successfully" });
    } catch (error) {
        console.error("Failed to update staff attendance:", error);
        return NextResponse.json({ error: "Failed to update staff attendance" }, { status: 500 });
    }
}
