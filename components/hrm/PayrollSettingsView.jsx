"use client";

import React, { useState, useEffect } from "react";
import { Shield, RotateCcw, Save, History, Plus, Trash2 } from "lucide-react";
import Spinner from "@/components/shared/Spinner";
import DatePicker from "@/components/ui/DatePicker";
import Select from "@/components/ui/Select";
import { SkeletonForm, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

export default function PayrollSettingsView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [monthResolution, setMonthResolution] = useState([]);
  const [versionInfo, setVersionInfo] = useState({ version: 1 });
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [auditDiffs, setAuditDiffs] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);

  const runPayrollAudit = async () => {
    setAuditLoading(true);
    try {
      const res = await fetch("/api/v1/hr/payroll-audit?months=2026-09,2026-10,2026-11");
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Audit failed");
      } else {
        setAuditDiffs(data);
        toast.success(`Audit complete: ${data.differencesCount} difference(s) found`);
      }
    } catch {
      toast.error("Failed to run audit");
    } finally {
      setAuditLoading(false);
    }
  };

  const addMinWageRule = () => {
    setForm((prev) => ({
      ...prev,
      minimumWages: [
        ...(prev.minimumWages || []),
        { zone: "Zone 3", skillGrade: "unskilled", rateType: "monthly", amount: 20350, effectiveFrom: "2026-05-22", eligibleComponents: [] },
      ],
    }));
  };

  const { status, error, showSkeleton, refetch } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/payroll-settings", { signal });
    if (!res.ok) throw new Error("Failed to load payroll settings");
    const data = await res.json();
    setForm(data.settings);
    setAuditLogs(data.auditLogs || []);
    setMonthResolution(data.monthResolution || []);
    setVersionInfo({ version: data.settings?.version || 1 });
    return data;
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: `Save Payroll Settings (v${(versionInfo.version || 1) + 1})?`,
      message: `Changes take effect from ${form.effectiveFrom} and will apply to all new payroll runs for that period onward. Existing finalized/paid payslips are never altered.`,
      confirmText: "Save New Version",
      type: "warning",
    });
    if (!ok) return;

    await runSaveLocked(async () => {
      try {
        const res = await fetch("/api/v1/hr/payroll-settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || "Failed to save payroll settings");
          return;
        }
        toast.success(`Saved Payroll Settings v${data.settings.version}`);
        await refetch();
      } catch (err) {
        toast.error("Failed to save payroll settings");
      }
    });
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: "Reset Payroll Settings to Defaults?",
      message: "Creates a new settings version using default PF (12%, ₹15,000 cap), ESI (0.75% / 3.25%, ₹21,000 ceiling), and Calendar Days.",
      confirmText: "Reset to Defaults",
      type: "danger",
    });
    if (!ok) return;

    await runSaveLocked(async () => {
      const res = await fetch("/api/v1/hr/payroll-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetDefaults: true }),
      });
      if (res.ok) {
        toast.success("Reset payroll settings to defaults");
        await refetch();
      } else {
        toast.error("Failed to reset settings");
      }
    });
  };

  const addPtSlab = () => {
    setForm((prev) => ({
      ...prev,
      statutory: {
        ...prev.statutory,
        pt: {
          ...prev.statutory.pt,
          slabs: [...(prev.statutory.pt.slabs || []), { min: 0, max: null, amount: 200, monthExceptions: [] }],
        },
      },
    }));
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Payroll Settings
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Versioned statutory rates, ceilings, PT slabs, attendance policy, and pay period rules (Active: v{versionInfo.version}).
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={isSaving || !form}
          className="h-[38px] px-3.5 rounded-[4px] border border-[#E6E9F0] bg-white hover:bg-[#F7F8FB] text-[13px] font-medium text-[#4F586D] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <RotateCcw size={14} />
          <span>Reset to Defaults</span>
        </button>
      </div>

      {status === "loading" && showSkeleton ? (
        <SkeletonForm fields={8} />
      ) : status === "error" ? (
        <ErrorState title="Couldn't load payroll settings" message={error} onRetry={refetch} />
      ) : form ? (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="w-full sm:w-64">
              <DatePicker
                label="Effective From"
                value={form.effectiveFrom}
                onChange={(val) => setForm({ ...form, effectiveFrom: val })}
              />
            </div>
            <button
              type="submit"
              disabled={isSaving}
              className="bg-[#E91E63] hover:bg-[#D81B60] text-white font-semibold h-[40px] px-5 rounded-[4px] flex items-center gap-2 text-[13px] cursor-pointer disabled:opacity-60"
            >
              {isSaving ? <Spinner size="xs" /> : <Save size={15} />}
              <span>{isSaving ? "Saving..." : "Save Settings"}</span>
            </button>
          </div>

          {/* 1. Statutory */}
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-5">
            <h2 className="text-[16px] font-semibold text-[#1B2030] flex items-center gap-2">
              <Shield size={16} className="text-[#7A2FB0]" />
              <span>1. Statutory Deductions (PF, ESI, PT, TDS)</span>
            </h2>

            {/* PF */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <label className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.statutory?.pf?.enabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: { ...form.statutory, pf: { ...form.statutory.pf, enabled: e.target.checked } },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Provident Fund (PF)</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employee Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.statutory?.pf?.employeeRate ?? 12}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          pf: { ...form.statutory.pf, employeeRate: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employer Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.statutory?.pf?.employerRate ?? 12}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          pf: { ...form.statutory.pf, employerRate: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Wage Ceiling (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.statutory?.pf?.wageCeiling ?? 15000}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          pf: { ...form.statutory.pf, wageCeiling: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <label className="flex items-center gap-2 text-[13px] text-[#1B2030] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.statutory?.pf?.capEnabled)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: { ...form.statutory, pf: { ...form.statutory.pf, capEnabled: e.target.checked } },
                      })
                    }
                    className="w-4 h-4 accent-[#7A2FB0]"
                  />
                  <span>Cap PF wage at ceiling</span>
                </label>
              </div>
              <label className="flex items-center gap-2 text-[12px] text-[#566077] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.statutory?.fiftyPercentWageRule !== false}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: { ...form.statutory, fiftyPercentWageRule: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Apply 50% Wage Rule (add back allowances exceeding 50% of total pay to PF/ESI wages)</span>
              </label>
            </div>

            {/* ESI */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <label className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.statutory?.esi?.enabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: { ...form.statutory, esi: { ...form.statutory.esi, enabled: e.target.checked } },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Employee State Insurance (ESI)</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employee Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.statutory?.esi?.employeeRate ?? 0.75}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          esi: { ...form.statutory.esi, employeeRate: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employer Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.statutory?.esi?.employerRate ?? 3.25}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          esi: { ...form.statutory.esi, employerRate: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Gross Ceiling (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.statutory?.esi?.grossCeiling ?? 21000}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          esi: { ...form.statutory.esi, grossCeiling: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Disability Ceiling (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.statutory?.esi?.disabilityGrossCeiling ?? 25000}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          esi: { ...form.statutory.esi, disabilityGrossCeiling: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-[12px] text-[#566077] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.statutory?.esi?.includeOvertimeInESIWage)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: {
                        ...form.statutory,
                        esi: { ...form.statutory.esi, includeOvertimeInESIWage: e.target.checked },
                      },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Include paid Overtime in ESI contribution (OT is always ignored when testing eligibility ceiling)</span>
              </label>
            </div>

            {/* LWF */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <label className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.statutory?.lwf?.enabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: {
                        ...form.statutory,
                        lwf: { ...(form.statutory.lwf || { employeeAmount: 50, employerAmount: 100, deductionMonth: 12 }), enabled: e.target.checked },
                      },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Labour Welfare Fund (LWF)</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employee Share (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.statutory?.lwf?.employeeAmount ?? 50}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          lwf: { ...(form.statutory.lwf || {}), employeeAmount: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Employer Share (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.statutory?.lwf?.employerAmount ?? 100}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          lwf: { ...(form.statutory.lwf || {}), employerAmount: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#566077] mb-1">Deduction Month (1–12)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={form.statutory?.lwf?.deductionMonth ?? 12}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: {
                          ...form.statutory,
                          lwf: { ...(form.statutory.lwf || {}), deductionMonth: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>
            </div>

            {/* Minimum Wage Rules */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1B2030]">Minimum Wage Rules</h3>
                  <p className="text-[11px] text-[#667085]">Daily or monthly minimum rates by zone &amp; skill grade (flags underpaid staff in payroll).</p>
                </div>
                <button
                  type="button"
                  onClick={addMinWageRule}
                  className="text-[12px] font-medium text-[#7A2FB0] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Minimum Wage</span>
                </button>
              </div>
              {(form.minimumWages || []).map((mw, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end bg-[#FAFBFD] p-2.5 rounded-[4px] border border-[#E6E9F0]">
                  <div>
                    <label className="block text-[11px] text-[#566077] mb-1">Zone</label>
                    <input
                      type="text"
                      value={mw.zone || ""}
                      onChange={(e) => {
                        const next = [...(form.minimumWages || [])];
                        next[idx] = { ...next[idx], zone: e.target.value };
                        setForm({ ...form, minimumWages: next });
                      }}
                      className="w-full h-[34px] px-2 border border-[#D5DAE5] rounded-[4px] text-[12px] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#566077] mb-1">Skill Grade</label>
                    <input
                      type="text"
                      value={mw.skillGrade || ""}
                      onChange={(e) => {
                        const next = [...(form.minimumWages || [])];
                        next[idx] = { ...next[idx], skillGrade: e.target.value };
                        setForm({ ...form, minimumWages: next });
                      }}
                      className="w-full h-[34px] px-2 border border-[#D5DAE5] rounded-[4px] text-[12px] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#566077] mb-1">Basis</label>
                    <select
                      value={mw.rateType || "monthly"}
                      onChange={(e) => {
                        const next = [...(form.minimumWages || [])];
                        next[idx] = { ...next[idx], rateType: e.target.value };
                        setForm({ ...form, minimumWages: next });
                      }}
                      className="w-full h-[34px] px-2 border border-[#D5DAE5] rounded-[4px] text-[12px] bg-white"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="daily">Daily</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#566077] mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={mw.amount ?? 0}
                      onChange={(e) => {
                        const next = [...(form.minimumWages || [])];
                        next[idx] = { ...next[idx], amount: Number(e.target.value) };
                        setForm({ ...form, minimumWages: next });
                      }}
                      className="w-full h-[34px] px-2 border border-[#D5DAE5] rounded-[4px] text-[12px] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#566077] mb-1">Effective From</label>
                    <input
                      type="date"
                      value={mw.effectiveFrom || ""}
                      onChange={(e) => {
                        const next = [...(form.minimumWages || [])];
                        next[idx] = { ...next[idx], effectiveFrom: e.target.value };
                        setForm({ ...form, minimumWages: next });
                      }}
                      className="w-full h-[34px] px-2 border border-[#D5DAE5] rounded-[4px] text-[12px] bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (form.minimumWages || []).filter((_, i) => i !== idx);
                      setForm({ ...form, minimumWages: next });
                    }}
                    className="h-[34px] px-2 text-[#EF4444] hover:bg-red-50 rounded-[4px] text-[12px] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* Sep-Nov 2026 Audit Difference Report */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1B2030]">Sep–Nov 2026 Statutory Audit</h3>
                  <p className="text-[11px] text-[#667085]">Compare issued payslips against the 17 Sep 2026 split PF ceiling without overwriting issued slips.</p>
                </div>
                <button
                  type="button"
                  onClick={runPayrollAudit}
                  disabled={auditLoading}
                  className="h-[34px] px-3 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FB] text-[12px] font-medium text-[#1B2030] cursor-pointer disabled:opacity-60"
                >
                  {auditLoading ? "Auditing..." : "Run Sep–Nov Difference Report"}
                </button>
              </div>
              {monthResolution.length > 0 && (
                <div className="overflow-x-auto text-[12px] bg-[#FAFBFD] border border-[#E6E9F0] rounded-[4px] p-2.5">
                  <div className="font-medium text-[#1B2030] mb-1.5">Active Settings Version by Month (Sep–Dec 2026)</div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E6E9F0] text-[#566077]">
                        <th className="py-1 pr-3">Month</th>
                        <th className="py-1 pr-3">Days</th>
                        <th className="py-1 pr-3">Version</th>
                        <th className="py-1 pr-3">Effective From</th>
                        <th className="py-1 pr-3">PF</th>
                        <th className="py-1">LWF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthResolution.flatMap((m) =>
                        m.versions.map((v, idx) => (
                          <tr key={`${m.period}-${idx}`} className="border-b border-[#F0F2F6]">
                            <td className="py-1 pr-3 font-mono">{m.period}</td>
                            <td className="py-1 pr-3 font-mono">{v.startDay}–{v.endDay}</td>
                            <td className="py-1 pr-3 font-semibold">v{v.version}</td>
                            <td className="py-1 pr-3 font-mono">{v.effectiveFrom}</td>
                            <td className="py-1 pr-3">{v.pfEnabled ? `₹${Number(v.pfCeiling).toLocaleString()}` : "Disabled"}</td>
                            <td className="py-1">{v.lwfEnabled ? `Month ${v.lwfMonth}` : "Off"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              {auditDiffs && (
                <div className="text-[12px] bg-[#FAFBFD] border border-[#E6E9F0] rounded-[4px] p-3">
                  {auditDiffs.differencesCount === 0 ? (
                    <p className="text-[#16A34A] font-medium">No differences found across Sep–Nov 2026 payslips.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E6E9F0] text-[#566077]">
                            <th className="py-1.5 pr-3">Period</th>
                            <th className="py-1.5 pr-3">Employee</th>
                            <th className="py-1.5 pr-3">PF Diff</th>
                            <th className="py-1.5 pr-3">ESI Diff</th>
                            <th className="py-1.5">Alerts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {auditDiffs.differences.map((d, i) => (
                            <tr key={i} className="border-b border-[#F0F2F6]">
                              <td className="py-1.5 pr-3 font-mono">{d.period}</td>
                              <td className="py-1.5 pr-3">{d.employeeName} ({d.employeeCode})</td>
                              <td className="py-1.5 pr-3 font-mono">{d.pfDiff >= 0 ? `+₹${d.pfDiff}` : `-₹${Math.abs(d.pfDiff)}`}</td>
                              <td className="py-1.5 pr-3 font-mono">{d.esiDiff >= 0 ? `+₹${d.esiDiff}` : `-₹${Math.abs(d.esiDiff)}`}</td>
                              <td className="py-1.5 text-[#B45309]">{(d.warnings || []).join("; ") || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* PT */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.statutory?.pt?.enabled)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        statutory: { ...form.statutory, pt: { ...form.statutory.pt, enabled: e.target.checked } },
                      })
                    }
                    className="w-4 h-4 accent-[#7A2FB0]"
                  />
                  <span>Professional Tax (PT Slabs)</span>
                </label>
                <button
                  type="button"
                  onClick={addPtSlab}
                  className="text-[12px] font-medium text-[#7A2FB0] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Slab</span>
                </button>
              </div>
              {(form.statutory?.pt?.slabs || []).map((slab, idx) => (
                <div key={idx} className="grid grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Min Gross (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={slab.min}
                      onChange={(e) => {
                        const slabs = [...form.statutory.pt.slabs];
                        slabs[idx] = { ...slabs[idx], min: Number(e.target.value) };
                        setForm({ ...form, statutory: { ...form.statutory, pt: { ...form.statutory.pt, slabs } } });
                      }}
                      className="w-full h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Max Gross (blank = ∞)</label>
                    <input
                      type="number"
                      min="0"
                      value={slab.max ?? ""}
                      onChange={(e) => {
                        const slabs = [...form.statutory.pt.slabs];
                        slabs[idx] = { ...slabs[idx], max: e.target.value === "" ? null : Number(e.target.value) };
                        setForm({ ...form, statutory: { ...form.statutory, pt: { ...form.statutory.pt, slabs } } });
                      }}
                      className="w-full h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#667085] mb-1">Monthly PT (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={slab.amount}
                      onChange={(e) => {
                        const slabs = [...form.statutory.pt.slabs];
                        slabs[idx] = { ...slabs[idx], amount: Number(e.target.value) };
                        setForm({ ...form, statutory: { ...form.statutory, pt: { ...form.statutory.pt, slabs } } });
                      }}
                      className="w-full h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const slabs = form.statutory.pt.slabs.filter((_, i) => i !== idx);
                      setForm({ ...form, statutory: { ...form.statutory, pt: { ...form.statutory.pt, slabs } } });
                    }}
                    className="h-[36px] px-2 text-[#EF4444] hover:bg-[#FEF2F2] rounded-[4px] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* TDS */}
            <div className="border border-[#F0F2F6] rounded-[4px] p-4 space-y-3">
              <label className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.statutory?.tds?.enabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      statutory: { ...form.statutory, tds: { ...form.statutory.tds, enabled: e.target.checked } },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>TDS (Income Tax)</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="TDS Mode"
                  value={form.statutory?.tds?.mode || "manual"}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      statutory: { ...form.statutory, tds: { ...form.statutory.tds, mode: val } },
                    })
                  }
                  options={[
                    { value: "manual", label: "Manual per employee" },
                    { value: "flat", label: "Flat % of Gross" },
                    { value: "slab", label: "Slab-based" },
                  ]}
                />
                {form.statutory?.tds?.mode === "flat" && (
                  <div>
                    <label className="block text-[12px] text-[#566077] mb-1">Flat TDS Rate (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={form.statutory?.tds?.flatRate ?? 0}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          statutory: {
                            ...form.statutory,
                            tds: { ...form.statutory.tds, flatRate: Number(e.target.value) },
                          },
                        })
                      }
                      className="w-full h-[40px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2. Components & 3. Attendance Policy & 4. Pay Period */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#1B2030]">2. Components</h2>
              <label className="flex items-center gap-2 text-[13px] text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.components?.defaultProrateEarnings !== false}
                  onChange={(e) =>
                    setForm({ ...form, components: { ...form.components, defaultProrateEarnings: e.target.checked } })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Prorate earnings by LOP by default</span>
              </label>
            </div>

            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#1B2030]">3. Attendance Policy</h2>
              <label className="flex items-center gap-2 text-[13px] text-[#1B2030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.attendancePolicy?.attendanceDeductionEnabled)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      attendancePolicy: { ...form.attendancePolicy, attendanceDeductionEnabled: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0]"
                />
                <span>Enable LOP deduction</span>
              </label>
              <Select
                label="Overtime Rounding"
                value={form.attendancePolicy?.overtimeRounding || "floor_hour"}
                onChange={(val) =>
                  setForm({
                    ...form,
                    attendancePolicy: { ...form.attendancePolicy, overtimeRounding: val },
                  })
                }
                options={[
                  { value: "floor_hour", label: "Floor Whole Hour" },
                  { value: "karnataka_draft", label: "Karnataka Draft (15–30m = 0.5h, >30m = 1h)" },
                  { value: "exact", label: "Exact Minutes (Decimal)" },
                ]}
              />
              <div>
                <label className="block text-[12px] text-[#566077] mb-1">Half-Day Weight</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="1"
                  value={form.attendancePolicy?.halfDayWeight ?? 0.5}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      attendancePolicy: { ...form.attendancePolicy, halfDayWeight: Number(e.target.value) },
                    })
                  }
                  className="w-full h-[38px] px-3 border border-[#D5DAE5] rounded-[4px] text-[13px]"
                />
              </div>
            </div>

            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 space-y-3">
              <h2 className="text-[15px] font-semibold text-[#1B2030]">4. Pay Period</h2>
              <Select
                label="Days Basis"
                value={form.payPeriod?.daysBasis || "calendar"}
                onChange={(val) => setForm({ ...form, payPeriod: { ...form.payPeriod, daysBasis: val } })}
                options={[
                  { value: "calendar", label: "Calendar Days (28–31)" },
                  { value: "fixed_30", label: "Fixed 30 Days" },
                  { value: "fixed_26", label: "Fixed 26 Days" },
                  { value: "working", label: "Working Days Only" },
                ]}
              />
              <Select
                label="Rounding Rule"
                value={form.payPeriod?.rounding || "nearest"}
                onChange={(val) => setForm({ ...form, payPeriod: { ...form.payPeriod, rounding: val } })}
                options={[
                  { value: "nearest", label: "Nearest Rupee" },
                  { value: "floor", label: "Round Down (Floor)" },
                  { value: "ceil", label: "Round Up (Ceil)" },
                ]}
              />
            </div>
          </div>

          {/* Audit History */}
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 space-y-3">
            <h2 className="text-[15px] font-semibold text-[#1B2030] flex items-center gap-2">
              <History size={16} className="text-[#7A2FB0]" />
              <span>Settings Audit Log</span>
            </h2>
            {auditLogs.length > 0 ? (
              <div className="divide-y divide-[#F0F2F6] text-[12px]">
                {auditLogs.map((log) => (
                  <div key={log._id} className="py-2 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-semibold text-[#1B2030]">{log.action}</span>
                      <span className="text-[#667085] ml-2">
                        by {log.actor?.email || "Admin"} · v{log.details?.newValue?.version || "?"} (effective {log.details?.effectiveFrom})
                      </span>
                    </div>
                    <span className="text-[#667085] tabular-nums shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#667085]">No settings changes logged yet.</p>
            )}
          </div>
        </form>
      ) : null}
    </div>
  );
}
