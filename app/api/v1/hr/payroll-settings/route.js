import { NextResponse } from "next/server";
import { getAuthScope, requireRole } from "@/lib/getAuthScope";
import { connectDB } from "@/lib/mongodb";
import PayrollSettings, { DEFAULT_PAYROLL_SETTINGS } from "@/models/PayrollSettings";
import { getActivePayrollSettings, getPayrollSettingsPeriods } from "@/lib/payroll/settingsLoader";
import AuditLog from "@/models/AuditLog";
import { createAuditLog } from "@/services/auditService";

function validateSettingsPayload(body) {
  if (body.effectiveFrom && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.effectiveFrom).trim())) {
    return "effectiveFrom must be YYYY-MM-DD";
  }
  const pf = body.statutory?.pf;
  if (pf) {
    if (pf.employeeRate < 0 || pf.employeeRate > 100 || pf.employerRate < 0 || pf.employerRate > 100) {
      return "PF rates must be between 0 and 100";
    }
    if (pf.wageCeiling < 0) return "PF wage ceiling must be 0 or greater";
  }
  const esi = body.statutory?.esi;
  if (esi) {
    if (esi.employeeRate < 0 || esi.employeeRate > 100 || esi.employerRate < 0 || esi.employerRate > 100) {
      return "ESI rates must be between 0 and 100";
    }
    if (esi.grossCeiling < 0) return "ESI gross ceiling must be 0 or greater";
  }
  const tds = body.statutory?.tds;
  if (tds && (tds.flatRate < 0 || tds.flatRate > 100)) {
    return "TDS flat rate must be between 0 and 100";
  }
  return null;
}

export async function GET(req) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope);
    if (denied) return denied;

    await connectDB();
    const { searchParams } = new URL(req.url);
    const month = parseInt(searchParams.get("month"), 10) || null;
    const year = parseInt(searchParams.get("year"), 10) || null;
    const versionParam = parseInt(searchParams.get("version"), 10) || null;

    let settings;
    if (versionParam) {
      settings = await PayrollSettings.findOne({ institute: scope.instituteId, version: versionParam }).lean();
    } else if (month && year) {
      settings = await getActivePayrollSettings(scope.instituteId, month, year);
    } else {
      settings =
        (await PayrollSettings.findOne({ institute: scope.instituteId }).sort({ version: -1 }).lean()) ||
        (await getActivePayrollSettings(scope.instituteId, null, null));
    }
    const versions = await PayrollSettings.find({ institute: scope.instituteId })
      .sort({ version: -1 })
      .limit(10)
      .select("version effectiveFrom createdAt")
      .lean();

    const auditLogs = await AuditLog.find({
      institute: scope.instituteId,
      "resource.type": "PayrollSettings",
    })
      .populate("actor", "profile email")
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    const targetMonths = [
      { key: "2026-09", year: 2026, month: 9 },
      { key: "2026-10", year: 2026, month: 10 },
      { key: "2026-11", year: 2026, month: 11 },
      { key: "2026-12", year: 2026, month: 12 },
    ];
    const monthResolution = await Promise.all(
      targetMonths.map(async ({ key, year: y, month: m }) => {
        const periods = await getPayrollSettingsPeriods(scope.instituteId, m, y);
        return {
          period: key,
          versions: periods.map((p) => ({
            startDay: p.startDay,
            endDay: p.endDay,
            version: p.settings?.version,
            effectiveFrom: p.settings?.effectiveFrom,
            pfEnabled: p.settings?.statutory?.pf?.enabled !== false,
            pfCeiling: p.settings?.statutory?.pf?.wageCeiling ?? 0,
            lwfEnabled: Boolean(p.settings?.statutory?.lwf?.enabled),
            lwfMonth: p.settings?.statutory?.lwf?.deductionMonth ?? 12,
          })),
        };
      })
    );

    return NextResponse.json({ settings, versions, monthResolution, auditLogs });
  } catch (error) {
    console.error("GET /api/v1/hr/payroll-settings error:", error);
    return NextResponse.json({ error: "Failed to load payroll settings" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const scope = await getAuthScope();
    const denied = requireRole(scope, ["super_admin", "admin"]);
    if (denied) return denied;

    const body = await req.json();
    await connectDB();

    const prev = await PayrollSettings.findOne({ institute: scope.instituteId })
      .sort({ version: -1 })
      .lean();

    const nextVersion = (prev?.version || 0) + 1;
    const payload = body.resetDefaults
      ? {
          ...DEFAULT_PAYROLL_SETTINGS,
          effectiveFrom:
            body.effectiveFrom ||
            new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
        }
      : {
          effectiveFrom:
            body.effectiveFrom ||
            prev?.effectiveFrom ||
            DEFAULT_PAYROLL_SETTINGS.effectiveFrom,
          statutory: body.statutory ?? prev?.statutory ?? DEFAULT_PAYROLL_SETTINGS.statutory,
          minimumWages: body.minimumWages ?? prev?.minimumWages ?? [],
          components: body.components ?? prev?.components ?? DEFAULT_PAYROLL_SETTINGS.components,
          attendancePolicy:
            body.attendancePolicy ??
            prev?.attendancePolicy ??
            DEFAULT_PAYROLL_SETTINGS.attendancePolicy,
          payPeriod: body.payPeriod ?? prev?.payPeriod ?? DEFAULT_PAYROLL_SETTINGS.payPeriod,
        };

    const err = validateSettingsPayload(payload);
    if (err) {
      return NextResponse.json({ error: err }, { status: 400 });
    }

    const created = await PayrollSettings.create({
      institute: scope.instituteId,
      version: nextVersion,
      ...payload,
      updatedBy: scope.user._id,
    });

    try {
      await createAuditLog({
        actor: scope.user._id,
        action: body.resetDefaults ? "hr.payroll_settings.reset" : "hr.payroll_settings.update",
        resource: { type: "PayrollSettings", id: created._id },
        institute: scope.instituteId,
        details: {
          version: nextVersion,
          effectiveFrom: created.effectiveFrom,
          oldValue: prev
            ? {
                version: prev.version,
                effectiveFrom: prev.effectiveFrom,
                statutory: prev.statutory,
                payPeriod: prev.payPeriod,
              }
            : null,
          newValue: {
            version: created.version,
            effectiveFrom: created.effectiveFrom,
            statutory: created.statutory,
            payPeriod: created.payPeriod,
          },
        },
      });
    } catch (auditErr) {
      console.error("Audit log failed:", auditErr);
    }

    return NextResponse.json({ settings: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/v1/hr/payroll-settings error:", error);
    return NextResponse.json({ error: "Failed to save payroll settings" }, { status: 500 });
  }
}

export async function PUT(req) {
  return POST(req);
}
