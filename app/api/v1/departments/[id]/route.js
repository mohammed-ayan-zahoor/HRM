import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Department from "@/models/Department";
import User from "@/models/User";
import mongoose from "mongoose";

export async function GET(req, { params }) {
    try {
        const { instituteId } = await getAuthScope();
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid Department ID" }, { status: 400 });
        }

        await connectDB();
        const department = await Department.findOne({
            _id: new mongoose.Types.ObjectId(id),
            institute: instituteId,
            deletedAt: null
        }).populate("hod", "profile.firstName profile.lastName profile.avatar email profile.phone").lean();

        if (!department) {
            return NextResponse.json({ error: "Department not found" }, { status: 404 });
        }

        return NextResponse.json({ department });
    } catch (error) {
        console.error("[DEPARTMENT_GET_BY_ID_ERROR]", error);
        return NextResponse.json({ error: "Failed to fetch department" }, { status: 500 });
    }
}

export async function PUT(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid Department ID" }, { status: 400 });
        }

        await connectDB();
        const body = await req.json();
        const deptId = new mongoose.Types.ObjectId(id);

        const currentDept = await Department.findOne({
            _id: deptId,
            institute: instituteId,
            deletedAt: null
        });

        if (!currentDept) {
            return NextResponse.json({ error: "Department not found" }, { status: 404 });
        }

        if (body.name !== undefined) currentDept.name = body.name.trim();
        if (body.code !== undefined) currentDept.code = body.code.trim().toUpperCase();
        if (body.description !== undefined) currentDept.description = body.description.trim();
        if (body.shiftTimings !== undefined) currentDept.shiftTimings = body.shiftTimings;
        if (body.isActive !== undefined) currentDept.isActive = body.isActive;

        await currentDept.save();
        return NextResponse.json({ department: currentDept });
    } catch (error) {
        console.error("[DEPARTMENT_PUT_ERROR]", error);
        return NextResponse.json({ error: "Failed to update department" }, { status: 500 });
    }
}

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid Department ID" }, { status: 400 });
        }

        await connectDB();
        const deptId = new mongoose.Types.ObjectId(id);

        const department = await Department.findOne({
            _id: deptId,
            institute: instituteId,
            deletedAt: null
        });

        if (!department) {
            return NextResponse.json({ error: "Department not found" }, { status: 404 });
        }

        department.deletedAt = new Date();
        department.isActive = false;
        await department.save();

        return NextResponse.json({ message: "Department deleted successfully" });
    } catch (error) {
        console.error("[DEPARTMENT_DELETE_ERROR]", error);
        return NextResponse.json({ error: "Failed to delete department" }, { status: 500 });
    }
}
