import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import LeaveRequest from "@/models/LeaveRequest";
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
