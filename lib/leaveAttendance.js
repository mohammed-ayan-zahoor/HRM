import mongoose from "mongoose";
import StaffAttendance from "@/models/StaffAttendance";

const IST_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a date string into an IST midnight Date object.
 */
export function parseISTDate(val) {
  if (!val) return null;
  if (typeof val === "string" && IST_DATE_RE.test(val.trim())) {
    return new Date(`${val.trim()}T00:00:00.000+05:30`);
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Mark StaffAttendance as 'on_leave' for every day in [startDate, endDate] (inclusive).
 */
export async function markLeaveAttendance({
  instituteId,
  staffId,
  startDate,
  endDate,
  markedBy,
  reason,
}) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const markerId =
    markedBy && mongoose.Types.ObjectId.isValid(markedBy)
      ? new mongoose.Types.ObjectId(markedBy)
      : new mongoose.Types.ObjectId("6b0666e7396f97a7cd11a509");

  const current = new Date(start);
  while (current <= end) {
    const startOfDay = new Date(current);
    startOfDay.setHours(0, 0, 0, 0);

    await StaffAttendance.findOneAndUpdate(
      { institute: instituteId, staff: staffId, date: startOfDay },
      {
        status: "on_leave",
        markedBy: markerId,
        remarks: `Leave Approved: ${reason}`,
      },
      { upsert: true, new: true }
    );

    current.setDate(current.getDate() + 1);
  }
}
