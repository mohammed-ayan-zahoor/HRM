import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { validateComponentInput } from "@/lib/hrValidation";
import { connectDB } from "@/lib/mongodb";
import SalaryComponent from "@/models/SalaryComponent";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        await connectDB();
        const salaryComponents = await SalaryComponent.find({ institute: instituteId, deletedAt: null })
            .sort({ type: 1, name: 1 });

        return NextResponse.json({ salaryComponents });
    } catch (error) {
        console.error("Failed to fetch salary components:", error);
        return NextResponse.json({ error: "Failed to fetch salary components" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();
        const {
            name,
            type,
            description,
            calculationType,
            calculation,
            val,
            defaultValue,
            percentageBasis,
            recurrence,
            isTaxable,
            proratable,
            includeInPFWage,
            includeInESIWage,
            appliesTo,
            effectiveFrom,
            effectiveTo,
        } = body;

        if (!name || !name.trim()) {
            return NextResponse.json({ error: "Component name is required" }, { status: 400 });
        }

        const normalizedType = (type || "").toLowerCase().includes("deduction") ? "deduction" : "earning";
        const isPct = (calculationType || calculation || "").toLowerCase().includes("percent");
        const calcType = isPct ? "percentage" : "flat";
        const rawVal = defaultValue !== undefined ? defaultValue : val;
        const parsedVal = rawVal !== undefined && rawVal !== "" ? Number(rawVal) : 0;
        const valErr = validateComponentInput({ calculationType: calcType, value: parsedVal });
        if (valErr) {
            return NextResponse.json({ error: valErr }, { status: 400 });
        }
        const normalizedRecurrence = recurrence === "variable" ? "variable" : "recurring";

        await connectDB();

        const existing = await SalaryComponent.findOne({
            institute: instituteId,
            name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
            deletedAt: null
        });

        if (existing) {
            return NextResponse.json({ error: "A salary component with this name already exists" }, { status: 400 });
        }

        const component = await SalaryComponent.create({
            institute: instituteId,
            name: name.trim(),
            type: normalizedType,
            description: description?.trim() || "",
            calculationType: calcType,
            percentageBasis: percentageBasis || "basic",
            defaultValue: parsedVal,
            recurrence: normalizedRecurrence,
            proratable: proratable !== undefined ? Boolean(proratable) : true,
            isTaxable: isTaxable !== undefined ? Boolean(isTaxable) : true,
            includeInPFWage: Boolean(includeInPFWage),
            includeInESIWage: includeInESIWage !== undefined ? Boolean(includeInESIWage) : true,
            appliesTo: appliesTo || { scope: "all", departmentIds: [], employeeIds: [] },
            effectiveFrom: effectiveFrom || null,
            effectiveTo: effectiveTo || null,
            isActive: true
        });

        return NextResponse.json({ salaryComponent: component }, { status: 201 });
    } catch (error) {
        console.error("Failed to create salary component:", error);
        return NextResponse.json({ error: "Failed to create salary component" }, { status: 500 });
    }
}
