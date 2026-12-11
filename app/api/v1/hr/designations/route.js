import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Designation from "@/models/Designation";
import { createAuditLog } from "@/services/auditService";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        await connectDB();
        const designations = await Designation.find({ institute: instituteId, deletedAt: null })
            .sort({ name: 1 });

        return NextResponse.json({ designations });
    } catch (error) {
        console.error("Failed to fetch designations:", error);
        return NextResponse.json({ error: "Failed to fetch designations" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user } = scope;
        const body = await req.json();
        const { name, title, description, level, department } = body;

        const desigName = (name || title || "").trim();
        if (!desigName) {
            return NextResponse.json({ error: "Designation title/name is required" }, { status: 400 });
        }

        await connectDB();

        const escapedName = desigName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const existing = await Designation.findOne({
            institute: instituteId,
            name: { $regex: new RegExp(`^${escapedName}$`, 'i') },
        });

        if (existing && !existing.deletedAt) {
            return NextResponse.json({ error: "A designation with this name already exists" }, { status: 400 });
        }

        const nextDesc = description?.trim() || (department ? `Department: ${department} • Level: ${level || 'Mid'}` : "");
        let designation;
        if (existing) {
            existing.deletedAt = null;
            existing.isActive = true;
            if (nextDesc) existing.description = nextDesc;
            designation = await existing.save();
        } else {
            designation = await Designation.create({
                institute: instituteId,
                name: desigName,
                description: nextDesc,
                isActive: true
            });
        }

        return NextResponse.json({ designation }, { status: 201 });
    } catch (error) {
        console.error("Failed to create designation:", error);
        return NextResponse.json({ error: "Failed to create designation" }, { status: 500 });
    }
}
