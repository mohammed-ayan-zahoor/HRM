import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import LeaveRequest from "@/models/LeaveRequest";
import LeaveType from "@/models/LeaveType";
import User from "@/models/User";
import { parseISTDate, markLeaveAttendance } from "@/lib/leaveAttendance";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        const { searchParams } = new URL(req.url);
        const status = searchParams.get('status');

        await connectDB();

        const query = { institute: instituteId };
        if (status && status !== 'all') {
            query.status = status.toUpperCase();
        }

        const requests = await LeaveRequest.find(query)
            .populate('leaveType', 'name code defaultDaysPerYear')
            .populate('user', 'profile.firstName profile.lastName profile.avatar email department hrDetails')
            .populate('approvedBy', 'profile.firstName profile.lastName')
            .sort({ createdAt: -1 });

        return NextResponse.json({ success: true, leaveRequests: requests });
    } catch (error) {
        console.error("GET /api/v1/hr/leave-requests error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user, session } = scope;
        const body = await req.json();
        const { leaveTypeId, staffId, userId, startDate, endDate, reason, status } = body;

        const targetUserId = staffId || userId;
        if (!targetUserId || !leaveTypeId || !startDate || !endDate || !reason?.trim()) {
            return NextResponse.json(
                { error: "Employee, leave type, start date, end date, and reason are required" },
                { status: 400 }
            );
        }

        if (!mongoose.Types.ObjectId.isValid(targetUserId) || !mongoose.Types.ObjectId.isValid(leaveTypeId)) {
            return NextResponse.json({ error: "Invalid employee or leave type" }, { status: 400 });
        }

        const start = parseISTDate(startDate);
        const end = parseISTDate(endDate);
        if (!start || !end || start > end) {
            return NextResponse.json({ error: "Invalid start or end dates" }, { status: 400 });
        }

        const resolvedStatus = status === "APPROVED" ? "APPROVED" : "PENDING";

        await connectDB();

        const [leaveTypeDoc, targetStaff] = await Promise.all([
            LeaveType.findOne({ _id: leaveTypeId, institute: instituteId, deletedAt: null }).lean(),
            User.findOne({ _id: targetUserId, institute: instituteId, deletedAt: null }).select("profile.gender profile.dateOfBirth").lean(),
        ]);

        if (!leaveTypeDoc) {
            return NextResponse.json({ error: "Leave type not found" }, { status: 404 });
        }
        if (leaveTypeDoc.genderRestriction && leaveTypeDoc.genderRestriction !== "all") {
            const g = String(targetStaff?.profile?.gender || "").toLowerCase().trim();
            if (g !== leaveTypeDoc.genderRestriction) {
                return NextResponse.json(
                    { error: `${leaveTypeDoc.name} is restricted to ${leaveTypeDoc.genderRestriction} employees.` },
                    { status: 400 }
                );
            }
        }
        if (leaveTypeDoc.minAge !== null && leaveTypeDoc.minAge !== undefined || leaveTypeDoc.maxAge !== null && leaveTypeDoc.maxAge !== undefined) {
            const dob = targetStaff?.profile?.dateOfBirth ? new Date(targetStaff.profile.dateOfBirth) : null;
            if (dob && !isNaN(dob.getTime())) {
                const age = Math.floor((start.getTime() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
                if (leaveTypeDoc.minAge != null && age < leaveTypeDoc.minAge) {
                    return NextResponse.json({ error: `${leaveTypeDoc.name} requires minimum age ${leaveTypeDoc.minAge}.` }, { status: 400 });
                }
                if (leaveTypeDoc.maxAge != null && age > leaveTypeDoc.maxAge) {
                    return NextResponse.json({ error: `${leaveTypeDoc.name} applies up to age ${leaveTypeDoc.maxAge}.` }, { status: 400 });
                }
            }
        }
        if (leaveTypeDoc.monthlyLimit && leaveTypeDoc.monthlyLimit > 0) {
            const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
            const monthEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 23, 59, 59, 999));
            const existingInMonth = await LeaveRequest.countDocuments({
                institute: instituteId,
                user: targetUserId,
                leaveType: leaveTypeId,
                status: { $in: ["PENDING", "APPROVED"] },
                startDate: { $lte: monthEnd },
                endDate: { $gte: monthStart },
            });
            const reqDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
            if (existingInMonth + reqDays > leaveTypeDoc.monthlyLimit) {
                return NextResponse.json(
                    { error: `${leaveTypeDoc.name} is limited to ${leaveTypeDoc.monthlyLimit} day(s) per month.` },
                    { status: 400 }
                );
            }
        }

        const payload = {
            institute: instituteId,
            user: targetUserId,
            leaveType: leaveTypeId,
            startDate: start,
            endDate: end,
            reason: reason.trim(),
            status: resolvedStatus,
        };

        const actorId = user?.id || user?._id || session?.user?.id;
        if (resolvedStatus === "APPROVED") {
            payload.approvedAt = new Date();
            if (actorId && mongoose.Types.ObjectId.isValid(actorId)) {
                payload.approvedBy = new mongoose.Types.ObjectId(actorId);
            }
        }

        const request = await LeaveRequest.create(payload);

        if (resolvedStatus === "APPROVED") {
            await markLeaveAttendance({
                instituteId,
                staffId: targetUserId,
                startDate: start,
                endDate: end,
                markedBy: actorId,
                reason: reason.trim(),
            });
        }

        return NextResponse.json({ success: true, leaveRequest: request }, { status: 201 });
    } catch (error) {
        console.error("POST /api/v1/hr/leave-requests error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
