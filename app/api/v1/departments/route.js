import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import Department from "@/models/Department";
import Course from "@/models/Course";
import User from "@/models/User";
import mongoose from "mongoose";

/**
 * @route   GET /api/v1/departments
 * @desc    Get all active departments with HOD details, course/faculty counts & eligible HOD list
 */
export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();

        await connectDB();
        if (!instituteId) {
            return NextResponse.json({ departments: [], instructors: [] });
        }

        const [departments, instructors, courseCounts, facultyCounts] = await Promise.all([
            Department.find({ institute: instituteId, deletedAt: null })
                .populate("hod", "profile.firstName profile.lastName profile.avatar email profile.phone")
                .sort({ name: 1 })
                .lean(),
            User.find({
                institute: instituteId,
                role: { $in: ["instructor", "staff", "admin"] },
                deletedAt: null
            })
                .select("profile.firstName profile.lastName profile.avatar email role")
                .sort({ "profile.firstName": 1 })
                .lean(),
            Course.aggregate([
                { $match: { institute: instituteId, deletedAt: null, department: { $ne: null } } },
                { $group: { _id: "$department", count: { $sum: 1 } } }
            ]),
            User.aggregate([
                { $match: { institute: instituteId, deletedAt: null, department: { $ne: null } } },
                { $group: { _id: "$department", count: { $sum: 1 } } }
            ])
        ]);

        const courseCountMap = new Map(courseCounts.map(c => [c._id.toString(), c.count]));
        const facultyCountMap = new Map(facultyCounts.map(f => [f._id.toString(), f.count]));

        const enrichedDepartments = departments.map(dept => ({
            ...dept,
            courseCount: courseCountMap.get(dept._id.toString()) || 0,
            facultyCount: facultyCountMap.get(dept._id.toString()) || 0
        }));

        return NextResponse.json({
            departments: enrichedDepartments,
            instructors
        });

    } catch (error) {
        console.error("[DEPARTMENTS_GET_ERROR]", error);
        return NextResponse.json({ error: "Failed to fetch departments" }, { status: 500 });
    }
}

/**
 * @route   POST /api/v1/departments
 * @desc    Create a new department
 */
export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId, user } = scope;

        await connectDB();
        const body = await req.json();

        if (!body.name?.trim() || !body.code?.trim()) {
            return NextResponse.json({ error: "Department Name and Code are required." }, { status: 400 });
        }

        const normalizedCode = body.code.trim().toUpperCase();

        const existing = await Department.findOne({
            institute: instituteId,
            code: normalizedCode,
            deletedAt: null
        }).lean();

        if (existing) {
            return NextResponse.json({ error: `Department code '${normalizedCode}' already exists.` }, { status: 409 });
        }

        let hodId = null;
        if (body.hod && mongoose.Types.ObjectId.isValid(body.hod)) {
            hodId = new mongoose.Types.ObjectId(body.hod);
        }

        const shiftTimingsPayload = body.shiftTimings ? {
            useCustomShift: Boolean(body.shiftTimings.useCustomShift),
            shiftStart: body.shiftTimings.shiftStart || "09:00",
            shiftEnd: body.shiftTimings.shiftEnd || "18:00",
            checkInGraceMins: Number(body.shiftTimings.checkInGraceMins) >= 0 ? Number(body.shiftTimings.checkInGraceMins) : 15,
            checkOutGraceMins: Number(body.shiftTimings.checkOutGraceMins) >= 0 ? Number(body.shiftTimings.checkOutGraceMins) : 10
        } : undefined;

        const newDepartment = await Department.create({
            institute: instituteId,
            name: body.name.trim(),
            code: normalizedCode,
            description: body.description?.trim() || "",
            hod: hodId,
            establishedYear: body.establishedYear ? Number(body.establishedYear) : undefined,
            contactEmail: body.contactEmail?.trim()?.toLowerCase() || "",
            contactPhone: body.contactPhone?.trim() || "",
            isActive: body.isActive !== false,
            shiftTimings: shiftTimingsPayload,
            createdBy: new mongoose.Types.ObjectId(user?.id || user?._id || "000000000000000000000001")
        });

        if (hodId) {
            await User.findByIdAndUpdate(hodId, { department: newDepartment._id });
        }

        const populated = await Department.findById(newDepartment._id)
            .populate("hod", "profile.firstName profile.lastName profile.avatar email profile.phone")
            .lean();

        return NextResponse.json({
            message: "Department created successfully",
            department: { ...populated, courseCount: 0, facultyCount: 0 }
        }, { status: 201 });

    } catch (error) {
        console.error("[DEPARTMENTS_POST_ERROR]", error);
        return NextResponse.json({ error: error.message || "Failed to create department" }, { status: 500 });
    }
}
