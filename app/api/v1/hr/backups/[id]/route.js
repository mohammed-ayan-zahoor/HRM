import { NextResponse } from "next/server";
import fs from "fs";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { getBackupFilePath, deleteBackup } from "@/services/backupService";

export async function GET(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope, ["super_admin", "admin"]);
        if (denied) return denied;
        const resolvedParams = await params;
        const filename = resolvedParams?.id;

        const filePath = getBackupFilePath(filename);
        if (!filePath) {
            return NextResponse.json({ error: "Backup file not found" }, { status: 404 });
        }

        const fileBuffer = fs.readFileSync(filePath);
        return new Response(fileBuffer, {
            status: 200,
            headers: {
                "Content-Type": "application/gzip",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Cache-Control": "no-store, max-age=0"
            }
        });
    } catch (error) {
        console.error("GET /api/v1/hr/backups/[id] error:", error);
        return NextResponse.json({ error: "Failed to download backup" }, { status: 500 });
    }
}

export async function DELETE(req, { params }) {
    try {
        const scope = await getAuthScope();
        const denied = requireRole(scope, ["super_admin", "admin"]);
        if (denied) return denied;
        const resolvedParams = await params;
        const filename = resolvedParams?.id;

        const success = deleteBackup(filename);
        if (!success) {
            return NextResponse.json({ error: "Backup file not found or could not be deleted" }, { status: 404 });
        }

        return NextResponse.json({ success: true, message: "Backup deleted successfully" });
    } catch (error) {
        console.error("DELETE /api/v1/hr/backups/[id] error:", error);
        return NextResponse.json({ error: "Failed to delete backup" }, { status: 500 });
    }
}
