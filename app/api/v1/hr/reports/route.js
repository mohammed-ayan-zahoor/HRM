import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { fetchHRReportData, getISTDateStr } from "@/lib/reports/hrReportData";

export async function GET(req) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const todayStr = getISTDateStr();
    const data = await fetchHRReportData({
      instituteId: scope.instituteId,
      type: searchParams.get("type") || "in_out",
      startDateStr: searchParams.get("startDate") || todayStr,
      endDateStr: searchParams.get("endDate") || todayStr,
      departmentId: searchParams.get("department") || "",
      search: searchParams.get("search") || "",
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/v1/hr/reports error:", error);
    return NextResponse.json({ error: error.message || "Failed to generate report" }, { status: error.status || 500 });
  }
}
