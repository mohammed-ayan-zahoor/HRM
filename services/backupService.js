import fs from "fs";
import path from "path";
import zlib from "zlib";
import { connectDB } from "@/lib/mongodb";
import Institute from "@/models/Institute";
import User from "@/models/User";
import Department from "@/models/Department";
import Designation from "@/models/Designation";
import LeaveType from "@/models/LeaveType";
import LeaveRequest from "@/models/LeaveRequest";
import SalaryComponent from "@/models/SalaryComponent";
import StaffAttendance from "@/models/StaffAttendance";
import Payslip from "@/models/Payslip";
import HRSettings from "@/models/HRSettings";

const BACKUP_DIR = path.join(process.cwd(), "backups");

function ensureBackupDir() {
    if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
    }
}

function formatBytes(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Creates an instant compressed snapshot of the database for the given institute.
 */
export async function createBackup(instituteId) {
    ensureBackupDir();
    await connectDB();

    const query = { institute: instituteId };

    const [
        institute,
        users,
        departments,
        designations,
        leaveTypes,
        leaveRequests,
        salaryComponents,
        attendance,
        payslips,
        hrSettings
    ] = await Promise.all([
        Institute.findById(instituteId).lean(),
        User.find(query).lean(),
        Department.find(query).lean(),
        Designation.find(query).lean(),
        LeaveType.find(query).lean(),
        LeaveRequest.find(query).lean(),
        SalaryComponent.find(query).lean(),
        StaffAttendance.find(query).lean(),
        Payslip.find(query).lean(),
        HRSettings.findOne(query).lean()
    ]);

    const totalRecords =
        users.length +
        departments.length +
        designations.length +
        leaveTypes.length +
        leaveRequests.length +
        salaryComponents.length +
        attendance.length +
        payslips.length;

    const backupPayload = {
        metadata: {
            version: "1.0",
            instituteId: instituteId.toString(),
            instituteName: institute?.name || "HRM Organization",
            createdAt: new Date().toISOString(),
            totalRecords,
            summary: {
                users: users.length,
                attendance: attendance.length,
                leaves: leaveRequests.length,
                payslips: payslips.length,
                departments: departments.length,
                designations: designations.length,
                salaryComponents: salaryComponents.length
            }
        },
        data: {
            institute,
            users,
            departments,
            designations,
            leaveTypes,
            leaveRequests,
            salaryComponents,
            attendance,
            payslips,
            hrSettings
        }
    };

    const jsonStr = JSON.stringify(backupPayload);
    const compressed = zlib.gzipSync(jsonStr);

    const now = new Date();
    const timestampStr = now.toISOString().replace(/[:.]/g, "-");
    const filename = `hrm-backup-${timestampStr}.json.gz`;
    const filePath = path.join(BACKUP_DIR, filename);

    fs.writeFileSync(filePath, compressed);
    const stats = fs.statSync(filePath);

    // Update HRSettings last backup run info & trigger retention prune
    if (hrSettings) {
        const retentionDays = hrSettings.backupConfig?.retentionDays || 30;
        await HRSettings.findOneAndUpdate(
            { institute: instituteId },
            {
                $set: {
                    "backupConfig.lastRunAt": now,
                    "backupConfig.lastStatus": "success"
                }
            }
        );
        cleanOldBackups(retentionDays);
    }

    return {
        filename,
        sizeBytes: stats.size,
        sizeFormatted: formatBytes(stats.size),
        totalRecords,
        summary: backupPayload.metadata.summary,
        createdAt: now.toISOString()
    };
}

/**
 * Lists all existing backup files in the backup directory.
 */
export function listBackups() {
    ensureBackupDir();
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith(".json.gz") || f.endsWith(".json"));

    const backups = files.map((filename) => {
        const filePath = path.join(BACKUP_DIR, filename);
        const stats = fs.statSync(filePath);
        return {
            filename,
            sizeBytes: stats.size,
            sizeFormatted: formatBytes(stats.size),
            createdAt: stats.mtime.toISOString(),
            mtimeMs: stats.mtimeMs
        };
    });

    // Newest first
    backups.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return backups;
}

/**
 * Returns the path to a verified backup file.
 */
export function getBackupFilePath(filename) {
    ensureBackupDir();
    // Prevent directory traversal
    const safeName = path.basename(filename);
    const filePath = path.join(BACKUP_DIR, safeName);
    if (!fs.existsSync(filePath)) {
        return null;
    }
    return filePath;
}

/**
 * Deletes a specific backup file.
 */
export function deleteBackup(filename) {
    const filePath = getBackupFilePath(filename);
    if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        return true;
    }
    return false;
}

/**
 * Cleans backups older than the configured retention days.
 */
export function cleanOldBackups(retentionDays = 30) {
    ensureBackupDir();
    const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    const files = fs.readdirSync(BACKUP_DIR);
    let deletedCount = 0;

    for (const f of files) {
        const filePath = path.join(BACKUP_DIR, f);
        const stats = fs.statSync(filePath);
        if (stats.mtimeMs < cutoffMs) {
            fs.unlinkSync(filePath);
            deletedCount++;
        }
    }
    return deletedCount;
}

/**
 * Restores database from a given backup file.
 */
export async function restoreBackup(filename, instituteId) {
    const filePath = getBackupFilePath(filename);
    if (!filePath) {
        throw new Error("Backup file not found");
    }

    const buffer = fs.readFileSync(filePath);
    let jsonStr;
    if (filename.endsWith(".gz")) {
        jsonStr = zlib.gunzipSync(buffer).toString("utf-8");
    } else {
        jsonStr = buffer.toString("utf-8");
    }

    const payload = JSON.parse(jsonStr);
    const { data } = payload;
    if (!data) {
        throw new Error("Invalid backup format: missing data payload");
    }

    await connectDB();
    const query = { institute: instituteId };

    // Clean existing records
    await Promise.all([
        User.deleteMany(query),
        Department.deleteMany(query),
        Designation.deleteMany(query),
        LeaveType.deleteMany(query),
        LeaveRequest.deleteMany(query),
        SalaryComponent.deleteMany(query),
        StaffAttendance.deleteMany(query),
        Payslip.deleteMany(query)
    ]);

    // Restore collections
    const restoreTasks = [];
    if (data.users?.length) restoreTasks.push(User.insertMany(data.users));
    if (data.departments?.length) restoreTasks.push(Department.insertMany(data.departments));
    if (data.designations?.length) restoreTasks.push(Designation.insertMany(data.designations));
    if (data.leaveTypes?.length) restoreTasks.push(LeaveType.insertMany(data.leaveTypes));
    if (data.leaveRequests?.length) restoreTasks.push(LeaveRequest.insertMany(data.leaveRequests));
    if (data.salaryComponents?.length) restoreTasks.push(SalaryComponent.insertMany(data.salaryComponents));
    if (data.attendance?.length) restoreTasks.push(StaffAttendance.insertMany(data.attendance));
    if (data.payslips?.length) restoreTasks.push(Payslip.insertMany(data.payslips));

    await Promise.all(restoreTasks);

    return {
        success: true,
        restoredRecords: payload.metadata?.totalRecords || 0,
        summary: payload.metadata?.summary || {}
    };
}
