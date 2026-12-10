import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import HRSettings from "@/models/HRSettings";
import BiometricDevice from "@/models/BiometricDevice";
import crypto from "crypto";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        await connectDB();

        let settings = await HRSettings.findOne({ institute: instituteId });
        if (!settings) {
            settings = await HRSettings.create({
                institute: instituteId,
                shiftStart: '09:00',
                shiftEnd: '18:00',
                checkInGraceMins: 15,
                checkOutGraceMins: 10,
                overtimeEnabled: true,
                overtimeBufferMins: 30,
                overtimeRatePerHour: 150,
                overtimeRateMode: 'flat',
                maxOvertimeHoursPerDay: 2,
                biometricApiKey: `bio_${crypto.randomBytes(16).toString('hex')}`
            });
        }

        const device = await BiometricDevice.findOne().sort({ updatedAt: -1 }).lean();

        return NextResponse.json({ settings, device });
    } catch (error) {
        console.error("Failed to fetch HR settings:", error);
        return NextResponse.json({ error: "Failed to fetch HR settings" }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope, ["super_admin", "admin"]);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();

        await connectDB();

        const updateData = {};
        if (body.shiftStart !== undefined) updateData.shiftStart = String(body.shiftStart).trim() || "09:00";
        if (body.shiftEnd !== undefined) updateData.shiftEnd = String(body.shiftEnd).trim() || "18:00";
        if (body.checkInGraceMins !== undefined) updateData.checkInGraceMins = Math.max(0, Number(body.checkInGraceMins) || 0);
        if (body.checkOutGraceMins !== undefined) updateData.checkOutGraceMins = Math.max(0, Number(body.checkOutGraceMins) || 0);
        if (body.overtimeEnabled !== undefined) updateData.overtimeEnabled = Boolean(body.overtimeEnabled);
        if (body.overtimeBufferMins !== undefined) updateData.overtimeBufferMins = Math.max(0, Number(body.overtimeBufferMins) || 0);
        if (body.overtimeRatePerHour !== undefined) updateData.overtimeRatePerHour = Math.max(0, Number(body.overtimeRatePerHour) || 0);
        if (body.overtimeRateMode !== undefined) {
            updateData.overtimeRateMode = ["flat", "single_hourly", "double_hourly"].includes(body.overtimeRateMode)
                ? body.overtimeRateMode
                : "flat";
        }
        if (body.overtimeHoursPerDay !== undefined) {
            updateData.overtimeHoursPerDay = Math.min(24, Math.max(1, Number(body.overtimeHoursPerDay) || 8));
        }
        if (body.maxOvertimeHoursPerDay !== undefined) {
            updateData.maxOvertimeHoursPerDay = Math.max(0, Number(body.maxOvertimeHoursPerDay) || 0);
        }
        if (body.deductionRatePerHour !== undefined) updateData.deductionRatePerHour = Math.max(0, Number(body.deductionRatePerHour) || 0);
        if (body.attendanceDeductionEnabled !== undefined) updateData.attendanceDeductionEnabled = Boolean(body.attendanceDeductionEnabled);
        if (body.midDayOutEnabled !== undefined) updateData.midDayOutEnabled = Boolean(body.midDayOutEnabled);
        if (body.biometricApiKey !== undefined) updateData.biometricApiKey = body.biometricApiKey;
        if (body.regenerateBiometricApiKey) {
            updateData.biometricApiKey = `bio_${crypto.randomBytes(16).toString('hex')}`;
        }

        let device = null;
        if (body.deviceSerial !== undefined) {
            const cleanSerial = body.deviceSerial.trim().toUpperCase();
            if (cleanSerial) {
                device = await BiometricDevice.findOneAndUpdate(
                    { serial: cleanSerial },
                    {
                        $set: {
                            serial: cleanSerial,
                            label: body.deviceLabel?.trim() || "Main Entrance MB400",
                            transport: body.deviceTransport || "adms",
                            status: body.deviceStatus || "active",
                            timezone: "Asia/Kolkata"
                        },
                        $setOnInsert: {
                            ingestFrom: new Date()
                        }
                    },
                    { upsert: true, returnDocument: "after" }
                );
                updateData.biometricDeviceSerial = cleanSerial;
            } else {
                // If serial was cleared
                await BiometricDevice.updateMany({}, { $set: { status: "disabled" } });
                updateData.biometricDeviceSerial = "";
            }
        }

        const settings = await HRSettings.findOneAndUpdate(
            { institute: instituteId },
            { $set: updateData },
            { new: true, upsert: true }
        );

        if (!device) {
            device = await BiometricDevice.findOne().sort({ updatedAt: -1 }).lean();
        }

        return NextResponse.json({ success: true, settings, device });
    } catch (error) {
        console.error("Failed to update HR settings:", error);
        return NextResponse.json({ error: "Failed to update HR settings" }, { status: 500 });
    }
}
