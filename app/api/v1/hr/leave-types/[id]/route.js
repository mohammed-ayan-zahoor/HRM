import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import LeaveType from "@/models/LeaveType";
import mongoose from "mongoose";

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid leave type ID" }, { status: 400 });
        }

        await connectDB();

        const leaveType = await LeaveType.findOne({ _id: id, institute: instituteId, deletedAt: null });
        if (!leaveType) {
            return NextResponse.json({ error: "Leave type not found" }, { status: 404 });
        }

        leaveType.deletedAt = new Date();
        await leaveType.save();

        return NextResponse.json({ message: "Leave type deleted successfully" });
    } catch (error) {
        console.error("Failed to delete leave type:", error);
        return NextResponse.json({ error: "Failed to delete leave type" }, { status: 500 });
    }
}
