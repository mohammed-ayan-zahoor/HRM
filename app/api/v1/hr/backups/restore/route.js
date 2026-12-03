import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { restoreBackup } from "@/services/backupService";

export async function POST(req) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope, ["super_admin", "admin"]);
        if (denied) return denied;
        const { instituteId } = scope;
        const body = await req.json();
        const { filename } = body;

        if (!filename) {
            return NextResponse.json({ error: "Backup filename is required" }, { status: 400 });
        }

        const result = await restoreBackup(filename, instituteId);
        return NextResponse.json({
            success: true,
            message: "Database restored successfully from backup",
            result
        });
    } catch (error) {
        console.error("POST /api/v1/hr/backups/restore error:", error);
        return NextResponse.json({ error: error.message || "Failed to restore backup" }, { status: 500 });
    }
}
