import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import BiometricRawEvent from "@/models/BiometricRawEvent";
import User from "@/models/User";
import { triggerBiometricProcessor } from "@/services/biometricProcessor";

export const dynamic = "force-dynamic";

export async function GET(req) {
    try {
        await getAuthScope();
        await connectDB();

        const punches = await BiometricRawEvent.find({
            state: { $in: ["unmatched", "needs_review"] }
        })
        .sort({ occurredAt: -1 })
        .limit(50)
        .lean();

        return NextResponse.json({ punches });
    } catch (error) {
        console.error("Failed to fetch unmatched biometric punches:", error);
        return NextResponse.json({ error: "Failed to fetch unmatched punches" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();
        const { action, rawEventId, staffId } = body;

        await connectDB();

        const rawEvent = await BiometricRawEvent.findById(rawEventId);
        if (!rawEvent) {
            return NextResponse.json({ error: "Biometric raw event not found" }, { status: 404 });
        }

        if (action === "assign") {
            if (!staffId) {
                return NextResponse.json({ error: "Please select an employee to link" }, { status: 400 });
            }

            const staff = await User.findOne({ _id: staffId, institute: instituteId, deletedAt: null });
            if (!staff) {
                return NextResponse.json({ error: "Selected staff member not found" }, { status: 404 });
            }

            // Check if PIN is already assigned to someone else
            const existingWithBio = await User.findOne({
                _id: { $ne: staff._id },
                institute: instituteId,
                "hrDetails.biometricId": rawEvent.pin,
                deletedAt: null
            });

            if (existingWithBio) {
                return NextResponse.json({
                    error: `Biometric PIN ${rawEvent.pin} is already assigned to ${existingWithBio.fullName || existingWithBio.email}`
                }, { status: 400 });
            }

            // Assign PIN to employee
            if (!staff.hrDetails) staff.hrDetails = {};
            staff.hrDetails.biometricId = rawEvent.pin;
            await staff.save();

            // Re-queue all pending/unmatched events with this PIN
            await BiometricRawEvent.updateMany(
                { pin: rawEvent.pin, state: { $in: ["unmatched", "needs_review"] } },
                { $set: { state: "pending", error: null } }
            );

            // Trigger processor to immediately apply punches
            triggerBiometricProcessor();

            return NextResponse.json({
                success: true,
                message: `Successfully linked PIN ${rawEvent.pin} to ${staff.profile?.firstName || staff.email}`
            });
        } else if (action === "dismiss") {
            rawEvent.state = "rejected";
            await rawEvent.save();
            return NextResponse.json({ success: true, message: "Punch dismissed" });
        }

        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    } catch (error) {
        console.error("Failed to process unmatched punch:", error);
        return NextResponse.json({ error: "Failed to process punch" }, { status: 500 });
    }
}
