import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Designation from "@/models/Designation";
import User from "@/models/User";
import mongoose from "mongoose";

export async function PATCH(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid designation ID" }, { status: 400 });
        }

        const body = await req.json();
        const name = String(body?.name || "").trim();
        if (!name) {
            return NextResponse.json({ error: "Designation title is required" }, { status: 400 });
        }

        await connectDB();

        const duplicate = await Designation.exists({
            institute: instituteId,
            name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
            deletedAt: null,
            _id: { $ne: id },
        });
        if (duplicate) {
            return NextResponse.json({ error: "A designation with this name already exists" }, { status: 400 });
        }

        const designation = await Designation.findOne({ _id: id, institute: instituteId, deletedAt: null });
        if (!designation) {
            return NextResponse.json({ error: "Designation not found" }, { status: 404 });
        }

        designation.name = name;
        if (body.department !== undefined) {
            designation.description = body.department ? `${body.department}${body.level ? ` • ${body.level}` : ""}` : "";
        }
        await designation.save();

        return NextResponse.json({ designation });
    } catch (error) {
        console.error("Failed to update designation:", error);
        return NextResponse.json({ error: "Failed to update designation" }, { status: 500 });
    }
}

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid designation ID" }, { status: 400 });
        }

        await connectDB();

        const isAssigned = await User.exists({ 
            institute: instituteId, 
            "hrDetails.designation": id,
            deletedAt: null
        });

        if (isAssigned) {
            return NextResponse.json({ error: "Cannot delete designation as it is currently assigned to employees" }, { status: 400 });
        }

        const designation = await Designation.findOne({ _id: id, institute: instituteId });
        if (!designation) {
            return NextResponse.json({ error: "Designation not found" }, { status: 404 });
        }

        designation.deletedAt = new Date();
        await designation.save();

        return NextResponse.json({ message: "Designation deleted successfully" });
    } catch (error) {
        console.error("Failed to delete designation:", error);
        return NextResponse.json({ error: "Failed to delete designation" }, { status: 500 });
    }
}
