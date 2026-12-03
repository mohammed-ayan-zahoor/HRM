import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import LeaveType from "@/models/LeaveType";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        await connectDB();
        let leaveTypes = await LeaveType.find({ institute: instituteId, deletedAt: null })
            .sort({ name: 1 });

        return NextResponse.json({ leaveTypes });
    } catch (error) {
        console.error("Failed to fetch leave types:", error);
        return NextResponse.json({ error: "Failed to fetch leave types" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();
        const { name, code, quota, defaultDaysPerYear, isPaid, paid, allowCarryForward, carryForward } = body;

        if (!name || !name.trim()) {
            return NextResponse.json({ error: "Leave type name is required" }, { status: 400 });
        }

        const leaveCode = (code || name.substring(0, 3)).trim().toUpperCase();
        const maxDays = parseInt(quota || defaultDaysPerYear || 12, 10);
        const paidStatus = paid ? paid === "Paid" : isPaid !== false;
        const carryForwardAllowed = carryForward ? carryForward !== "None" : !!allowCarryForward;

        await connectDB();

        const existing = await LeaveType.findOne({
            institute: instituteId,
            code: leaveCode,
            deletedAt: null
        });

        if (existing) {
            return NextResponse.json({ error: "A leave type with this code already exists" }, { status: 400 });
        }

        const leaveType = await LeaveType.create({
            institute: instituteId,
            name: name.trim(),
            code: leaveCode,
            maxDaysPerYear: maxDays,
            defaultDaysPerYear: maxDays,
            description: name.trim(),
            isPaid: paidStatus,
            allowCarryForward: carryForwardAllowed,
            isActive: true
        });

        return NextResponse.json({ leaveType }, { status: 201 });
    } catch (error) {
        console.error("Failed to create leave type:", error);
        return NextResponse.json({ error: "Failed to create leave type" }, { status: 500 });
    }
}
