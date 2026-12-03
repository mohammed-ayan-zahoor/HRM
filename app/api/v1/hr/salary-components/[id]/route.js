import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import SalaryComponent from "@/models/SalaryComponent";
import mongoose from "mongoose";

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const { id } = await params;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ error: "Invalid component ID" }, { status: 400 });
        }

        await connectDB();

        const component = await SalaryComponent.findOne({ _id: id, institute: instituteId, deletedAt: null });
        if (!component) {
            return NextResponse.json({ error: "Salary component not found" }, { status: 404 });
        }

        component.deletedAt = new Date();
        await component.save();

        return NextResponse.json({ message: "Salary component deleted successfully" });
    } catch (error) {
        console.error("Failed to delete salary component:", error);
        return NextResponse.json({ error: "Failed to delete salary component" }, { status: 500 });
    }
}
