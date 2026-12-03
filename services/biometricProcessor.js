import { connectDB } from "../lib/mongodb.js";
import BiometricRawEvent from "../models/BiometricRawEvent.js";
import User from "../models/User.js";
import Payslip from "../models/Payslip.js";
import StaffAttendance from "../models/StaffAttendance.js";
import { recordPunch, getISTDateTime } from "../lib/attendance/recordPunch.js";

let isProcessorRunning = false;

/**
 * Triggers the biometric event processor asynchronously without blocking HTTP response.
 */
export function triggerBiometricProcessor() {
    setImmediate(async () => {
        if (isProcessorRunning) return;
        isProcessorRunning = true;
        try {
            await processPendingRawEvents();
        } catch (err) {
            console.error("[Biometric Processor Fatal]", err);
        } finally {
            isProcessorRunning = false;
        }
    });
}

/**
 * Sweeps expired leases and processes all pending biometric raw events in chronological order.
 */
export async function processPendingRawEvents() {
    await connectDB();

    // 1. Recover expired leases (events stuck in 'processing' > 2 minutes due to unexpected crash)
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
    await BiometricRawEvent.updateMany(
        { state: "processing", processingAt: { $lt: twoMinutesAgo }, attempts: { $lt: 3 } },
        { $set: { state: "pending" } }
    );

    // 2. Sequential worker loop: processes pending events ordered by occurredAt
    while (true) {
        // Atomic lease claim
        const event = await BiometricRawEvent.findOneAndUpdate(
            { state: "pending" },
            { $set: { state: "processing", processingAt: new Date() }, $inc: { attempts: 1 } },
            { sort: { occurredAt: 1 }, returnDocument: "after" }
        );

        if (!event) break; // Queue drained

        try {
            // A. Match Employee by Biometric ID
            const staff = await User.findOne({
                "hrDetails.biometricId": event.pin,
                deletedAt: null
            }).lean();

            if (!staff) {
                await BiometricRawEvent.updateOne(
                    { _id: event._id },
                    { $set: { state: "unmatched", error: `No active employee registered with Biometric ID ${event.pin}` } }
                );
                continue;
            }

            // B. Closed Payroll Guard (anchored in IST)
            const { istDateObj, istDateStr } = getISTDateTime(event.occurredAt);
            const [yearStr, monthStr] = istDateStr.split("-");
            const month = parseInt(monthStr, 10);
            const year = parseInt(yearStr, 10);

            const finalizedPayslip = await Payslip.exists({
                staff: staff._id,
                month,
                year,
                paymentStatus: "paid"
            });

            if (finalizedPayslip) {
                await BiometricRawEvent.updateOne(
                    { _id: event._id },
                    { $set: { state: "needs_review", error: `Punch belongs to finalized/paid payroll month (${month}/${year})` } }
                );
                continue;
            }

            // C. Manual Override Guard: Do not overwrite HR's manual regularizations
            const existingAttendance = await StaffAttendance.findOne({
                staff: staff._id,
                date: istDateObj
            }).lean();

            if (existingAttendance && (existingAttendance.source === "manual" || existingAttendance.markedBy)) {
                await BiometricRawEvent.updateOne(
                    { _id: event._id },
                    { $set: { state: "needs_review", error: "Manual HR attendance record already exists for this date" } }
                );
                continue;
            }

            // D. Execute Core Attendance Engine
            const punchResult = await recordPunch({
                instituteId: staff.institute,
                staffId: staff._id,
                timestamp: event.occurredAt,
                source: "biometric",
                punchId: `bio_${event._id.toString()}`
            });

            await BiometricRawEvent.updateOne(
                { _id: event._id },
                {
                    $set: {
                        state: "applied",
                        attendanceId: punchResult?.attendance?._id || null,
                        error: null
                    }
                }
            );

        } catch (procErr) {
            console.error(`[Biometric Processor Error on Event ${event._id}]`, procErr);
            const newState = event.attempts >= 3 ? "needs_review" : "pending";
            await BiometricRawEvent.updateOne(
                { _id: event._id },
                { $set: { state: newState, error: procErr.message || "Unknown error" } }
            );
        }
    }
}
