import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import HRSettings from "@/models/HRSettings";
import { createBackup, listBackups } from "@/services/backupService";

export async function GET(req) {
    try {
        const { instituteId } = await getAuthScope();
        await connectDB();

        const hrSettings = await HRSettings.findOne({ institute: instituteId }).lean();
        const backups = listBackups();

        const backupConfig = hrSettings?.backupConfig || {
            enabled: true,
            frequency: "daily",
            time: "02:00",
            retentionDays: 30,
            lastRunAt: null,
            lastStatus: "idle"
        };

        return NextResponse.json({
            backups,
            backupConfig
        });
    } catch (error) {
        console.error("GET /api/v1/hr/backups error:", error);
        return NextResponse.json({ error: "Failed to fetch backups" }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope, ["super_admin", "admin"]);
        if (denied) return denied;
        const { instituteId } = scope;
        await connectDB();
        const body = await req.json();

        // 1. Manual Immediate Backup Creation
        if (body.action === "create" || !body.action) {
            const backupInfo = await createBackup(instituteId);
            return NextResponse.json({
                success: true,
                message: "Backup created successfully",
                backup: backupInfo
            });
        }

        // 2. Update Backup Schedule & Retention Policy
        if (body.action === "update_schedule") {
            const { enabled, frequency, time, retentionDays } = body;

            const updatedSettings = await HRSettings.findOneAndUpdate(
                { institute: instituteId },
                {
                    $set: {
                        "backupConfig.enabled": Boolean(enabled),
                        "backupConfig.frequency": frequency || "daily",
                        "backupConfig.time": time || "02:00",
                        "backupConfig.retentionDays": Number(retentionDays) || 30
                    }
                },
                { new: true, upsert: true }
            );

            return NextResponse.json({
                success: true,
                message: "Backup configuration updated",
                backupConfig: updatedSettings.backupConfig
            });
        }

        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    } catch (error) {
        console.error("POST /api/v1/hr/backups error:", error);
        return NextResponse.json({ error: error.message || "Failed to process backup request" }, { status: 500 });
    }
}
