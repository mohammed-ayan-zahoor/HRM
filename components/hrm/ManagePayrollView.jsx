"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Coins,
  ChevronDown,
  Search,
  Check,
  FileText,
  FileDown,
  Sparkles,
  X,
  PlusCircle,
  RefreshCw,
} from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonStatTiles, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";

export default function ManagePayrollView() {
  const toast = useToast();
  const router = useRouter();
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [generating, setGenerating] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
  const [payrollRecords, setPayrollRecords] = useState([]);
  const [staffList, setStaffList] = useState([]);

  const months = [
    { num: 1, name: "January" },
    { num: 2, name: "February" },
    { num: 3, name: "March" },
    { num: 4, name: "April" },
    { num: 5, name: "May" },
    { num: 6, name: "June" },
    { num: 7, name: "July" },
    { num: 8, name: "August" },
    { num: 9, name: "September" },
    { num: 10, name: "October" },
    { num: 11, name: "November" },
    { num: 12, name: "December" },
  ];

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchPayrollData,
  } = useFetchStatus(async (signal) => {
    const [payslipsRes, staffRes] = await Promise.all([
      fetch(`/api/v1/hr/payslips?month=${selectedMonth}&year=${selectedYear}`, { signal }),
      fetch("/api/v1/hr/staff", { signal }),
    ]);

    if (!payslipsRes.ok || !staffRes.ok) {
      throw new Error("Failed to load payroll data");
    }

    const [data, staffData] = await Promise.all([payslipsRes.json(), staffRes.json()]);
    const staffById = new Map((staffData.staffMembers || []).map((st) => [st._id, st]));
    const records = (data.payslips || []).map((ps) => {
      const s = ps.staff || {};
      const fullStaff = staffById.get(s._id) || s;
      const p = s.profile || fullStaff.profile || {};
      return {
        id: ps._id,
        staffId: s._id,
        employee: {
          id: s._id,
          name: `${p.firstName || ""} ${p.lastName || ""}`.trim() || s.email || "Employee",
          role:
            s.hrDetails?.designation?.name ||
            fullStaff.hrDetails?.designation?.name ||
            "Staff",
          avatar: p.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${s._id}`,
          department: s.department?.name || fullStaff.department?.name || "General",
        },
        month: `${months.find((m) => m.num === ps.month)?.name || ps.month} ${ps.year}`,
        basic: ps.basicSalary || 0,
        earnings:
          ps.totalEarnings ??
          ((ps.basicSalary || 0) +
            (ps.earnings || []).reduce((sum, e) => sum + (e.amount || 0), 0)),
        deductions:
          ps.totalDeductions ??
          (ps.deductions || []).reduce((sum, d) => sum + (d.amount || 0), 0),
        net: ps.netSalary || 0,
        paymentStatus: ps.paymentStatus || "unpaid",
        status:
          ps.paymentStatus === "paid"
            ? "Paid"
            : ps.paymentStatus === "partial"
            ? "Partial"
            : "Unpaid",
        selected: false,
      };
    });
    setPayrollRecords(records);
    setStaffList(staffData.staffMembers || []);
    return records;
  }, [selectedMonth, selectedYear]);

  // Run Batch Payroll for all active staff with live progress overlay
  const handleGenerateBatch = async () => {
    if (generating) return;
    if (staffList.length === 0) {
      toast.info("No staff members found to run payroll for.");
      return;
    }

    try {
      setGenerating(true);
      setBatchProgress({ current: 0, total: staffList.length });
      let successCount = 0;

      for (let i = 0; i < staffList.length; i++) {
        const staff = staffList[i];
        try {
          const res = await fetch("/api/v1/hr/payslips", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              staffId: staff._id,
              month: Number(selectedMonth),
              year: Number(selectedYear),
              paymentMode: "Bank Transfer",
              paymentStatus: "unpaid",
              includeAttendanceDeduction: true,
            }),
          });
          if (res.ok) successCount++;
        } catch (_) {}
        setBatchProgress({ current: i + 1, total: staffList.length });
      }

      setIsGenerateModalOpen(false);
      await fetchPayrollData();
      toast.success(`Payroll batch completed! Processed ${successCount} payslip(s).`);
    } catch (err) {
      console.error("Batch error:", err);
      toast.error("Error generating payroll batch");
    } finally {
      setGenerating(false);
      setBatchProgress({ current: 0, total: 0 });
    }
  };

  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const handleCycleStatus = async (record) => {
    if (updatingStatusId === record.id) return;
    const order = ["unpaid", "partial", "paid"];
    const next = order[(order.indexOf(record.paymentStatus || "unpaid") + 1) % order.length];
    try {
      setUpdatingStatusId(record.id);
      const res = await fetch(`/api/v1/hr/payslips/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: next }),
      });
      if (res.ok) {
        toast.success(`Marked ${record.employee.name} as ${next}`);
        await fetchPayrollData();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to update payment status");
      }
    } catch (err) {
      console.error("Status update error:", err);
      toast.error("Failed to update payment status");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Calculations for Stat Strip
  const stats = useMemo(() => {
    const totalEmployees = payrollRecords.length;
    const grossTotal = payrollRecords.reduce((sum, r) => sum + r.earnings, 0);
    const deductionsTotal = payrollRecords.reduce((sum, r) => sum + r.deductions, 0);
    const netTotal = payrollRecords.reduce((sum, r) => sum + r.net, 0);
    return { totalEmployees, grossTotal, deductionsTotal, netTotal };
  }, [payrollRecords]);

  const handleToggleSelect = (id) => {
    setPayrollRecords((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r))
    );
  };

  const handleToggleSelectAll = () => {
    const allSelected = payrollRecords.every((r) => r.selected);
    setPayrollRecords((prev) =>
      prev.map((r) => ({ ...r, selected: !allSelected }))
    );
  };

  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return payrollRecords;
    const q = searchQuery.toLowerCase();
    return payrollRecords.filter(
      (r) =>
        r.employee.name.toLowerCase().includes(q) ||
        r.employee.department.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
    );
  }, [payrollRecords, searchQuery]);

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1B2030]">
            Manage Payroll & Payslips
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Calculate gross earnings, statutory PF/tax deductions, and disburse monthly wages.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchPayrollData}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh payroll"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>

          {/* Month Selector */}
          <div className="flex items-center gap-2">
            <div className="w-[140px]">
              <Select
                value={selectedMonth}
                onChange={(val) => setSelectedMonth(Number(val))}
                searchable={false}
                options={months.map((m) => ({
                  value: m.num,
                  label: m.name,
                }))}
              />
            </div>
            <div className="w-[96px]">
              <Select
                value={selectedYear}
                onChange={(val) => setSelectedYear(Number(val))}
                searchable={false}
                options={[2024, 2025, 2026, 2027].map((y) => ({
                  value: y,
                  label: String(y),
                }))}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsGenerateModalOpen(true)}
            className="btn-cta h-[40px] px-5 gap-2"
          >
            <Sparkles size={16} />
            <span>Generate Batch</span>
          </button>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="space-y-6">
            <SkeletonStatTiles count={4} />
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
              <table className="w-full text-left text-[13px]">
                <tbody>
                  <SkeletonTableRows rows={5} cols={7} withAvatar={true} />
                </tbody>
              </table>
            </div>
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load payroll" message={fetchError} onRetry={fetchPayrollData} />
      ) : (
      <div className={`space-y-6 transition-opacity duration-150 ${isRefreshing ? "opacity-60" : "opacity-100"}`}>
      {/* 2. Stat Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#3452C8]" />
          <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
            Total Disbursed
          </span>
          <div className="text-[22px] font-bold text-[#1B2030] mt-1 tabular-nums">
            {stats.totalEmployees} Employees
          </div>
        </div>

        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#3F7D1F]" />
          <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
            Total Gross Earnings
          </span>
          <div className="text-[22px] font-bold text-[#3F7D1F] mt-1 tabular-nums">
            ₹{stats.grossTotal.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#EF4444]" />
          <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
            Statutory Deductions
          </span>
          <div className="text-[22px] font-bold text-[#EF4444] mt-1 tabular-nums">
            -₹{stats.deductionsTotal.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#9B51E0]" />
          <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
            Net Payroll Payout
          </span>
          <div className="text-[22px] font-bold text-[#1B2030] mt-1 tabular-nums">
            ₹{stats.netTotal.toLocaleString()}
          </div>
        </div>
      </div>

      {/* 3. Payroll Register Table */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
        <div className="p-4 border-b border-[#E6E9F0] flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-[#1B2030]">
            Payroll Register — {months.find((m) => m.num === selectedMonth)?.name} {selectedYear}
          </h3>
          <div className="relative w-[220px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              placeholder="Search register..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[34px] pl-8 pr-3 text-[12px] bg-[#F7F8FB] border border-[#E6E9F0] rounded-[4px] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Basic Salary</th>
                <th className="py-2.5 px-4 font-medium">Gross Earnings</th>
                <th className="py-2.5 px-4 font-medium">Deductions</th>
                <th className="py-2.5 px-4 font-medium">Net Payable</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F6]">
              {filteredRecords.length > 0 ? (
                filteredRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full overflow-hidden bg-[#EDE3F8] shrink-0">
                          <img src={r.employee.avatar} alt={r.employee.name} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <div className="font-medium text-[#1B2030]">{r.employee.name}</div>
                          <div className="text-[11px] text-[#667085]">{r.employee.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-[#4F586D]">₹{r.basic.toLocaleString()}</td>
                    <td className="py-3 px-4 tabular-nums font-medium text-[#3F7D1F]">₹{r.earnings.toLocaleString()}</td>
                    <td className="py-3 px-4 tabular-nums text-[#EF4444]">-₹{r.deductions.toLocaleString()}</td>
                    <td className="py-3 px-4 tabular-nums font-bold text-[#1B2030]">₹{r.net.toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleCycleStatus(r)}
                        disabled={updatingStatusId === r.id}
                        title="Click to cycle status (Pending → Partial → Paid)"
                        className={`px-2.5 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 transition-opacity cursor-pointer disabled:opacity-60 ${
                          r.status === "Paid"
                            ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                            : r.status === "Partial"
                            ? "bg-[#FEF3C7] text-[#B45309]"
                            : "bg-[#F3F4F8] text-[#4F586D]"
                        }`}
                      >
                        {updatingStatusId === r.id && <Spinner size="xs" />}
                        <span>{r.status}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/admin/hr/payslips/${r.id}`}
                        className="text-[#7A2FB0] hover:underline font-medium text-[12px] inline-flex items-center gap-1"
                      >
                        <FileText size={14} />
                        <span>View Payslip</span>
                      </Link>
                    </td>
                  </tr>
                ))
              ) : searchQuery.trim() !== "" ? (
                /* Type B: Filtered search yields no results */
                <tr>
                  <td colSpan={7} className="py-6 px-4">
                    <EmptyState
                      variant="no-results"
                      filterQuery={searchQuery}
                      onClearFilters={() => setSearchQuery("")}
                    />
                  </td>
                </tr>
              ) : (
                /* Type C: Inline table for month with 0 payslips */
                <EmptyState
                  variant="inline"
                  colSpan={7}
                  title={`No payslips generated for ${months.find((m) => m.num === selectedMonth)?.name} ${selectedYear}`}
                  description="Run batch generation to calculate gross salaries and statutory deductions for your team."
                />
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}

      {/* Batch Payroll Blocking Progress Overlay */}
      {generating && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[10001] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <Spinner size="lg" className="mx-auto text-[#7A2FB0]" />
            <div>
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Generating Monthly Payroll</h3>
              <p className="text-[13px] text-[#667085] mt-1">
                Processing {batchProgress.current} of {batchProgress.total} employees…
              </p>
            </div>
            <div className="h-2 w-full bg-[#EDE3F8] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#7A2FB0] transition-all duration-200"
                style={{
                  width: `${
                    batchProgress.total > 0
                      ? Math.round((batchProgress.current / batchProgress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Batch Generator Modal */}
      {isGenerateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[460px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Generate Payroll Batch</h3>
              <button onClick={() => setIsGenerateModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4 text-[13px]">
              <p className="text-[#4F586D]">
                This will automatically calculate salaries, statutory PF/PT deductions, and attendance allowances for all <strong>{staffList.length}</strong> active team members for <strong>{months.find((m) => m.num === selectedMonth)?.name} {selectedYear}</strong>.
              </p>
              <div className="bg-[#F7F8FB] p-3 rounded border border-[#E3E5EA] space-y-1 text-[12px] text-[#667085]">
                <div>• Formula: Basic + Allowances - Statutory Deductions - Unpaid Leave</div>
                <div>• Status will be marked as: <strong className="text-[#D97706]">Unpaid</strong></div>
                <div>• Printable payslips will be generated immediately</div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setIsGenerateModalOpen(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[#667085] hover:bg-[#F3F4F8]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerateBatch}
                  className="btn-cta h-[38px] px-5 disabled:opacity-50"
                >
                  {generating ? "Processing Batch..." : "Confirm & Run Batch"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
