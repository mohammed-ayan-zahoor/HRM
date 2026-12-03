"use client";

import React, { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import { Download, ArrowLeftRight, DoorOpen, ClockAlert, Search, FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";

function getTodayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function formatMins(mins) {
  if (!mins || mins <= 0) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function HRReportsPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [activeTab, setActiveTab] = useState("in_out"); // in_out | movement | late

  const today = getTodayIST();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");

  const [departments, setDepartments] = useState([]);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        type: activeTab,
        startDate,
        endDate,
      });
      if (department) params.set("department", department);
      const q = (search || globalSearch).trim();
      if (q) params.set("search", q);

      const res = await fetch(`/api/v1/hr/reports?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load report");

      setDepartments(data.departments || []);
      setRows(data.rows || []);
      setSummary(data.summary || {});
    } catch (err) {
      setError(err.message || "Error loading report");
    } finally {
      setLoading(false);
    }
  }, [activeTab, startDate, endDate, department, search, globalSearch]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const applyPreset = (preset) => {
    const now = new Date();
    const toStr = getTodayIST();
    if (preset === "today") {
      setStartDate(toStr);
      setEndDate(toStr);
    } else if (preset === "7d") {
      const d = new Date(now.getTime() - 6 * 86400000);
      setStartDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d));
      setEndDate(toStr);
    } else if (preset === "month") {
      const [y, m] = toStr.split("-");
      setStartDate(`${y}-${m}-01`);
      setEndDate(toStr);
    }
  };

  const exportCsv = () => {
    if (!rows.length) return;
    let headers = [];
    let csvRows = [];

    if (activeTab === "in_out") {
      headers = ["Date", "Employee", "Code", "Biometric PIN", "Department", "Shift", "Check In", "Check Out", "Work Hours", "Overtime (m)", "Early Out (m)", "Status", "Source"];
      csvRows = rows.map((r) => [r.date, r.employeeName, r.employeeCode, r.biometricId, r.department, r.shift, r.checkInTime, r.checkOutTime, formatMins(r.workMinutes), r.overtimeMinutes, r.earlyDepartureMinutes, r.status, r.source]);
    } else if (activeTab === "movement") {
      headers = ["Date", "Pass #", "Employee", "Code", "Department", "Category", "Reason", "Departure", "Expected Return", "Duration (m)", "Status"];
      csvRows = rows.map((r) => [r.date, r.passNumber, r.employeeName, r.employeeCode, r.department, r.category, r.reason, r.departureTime, r.expectedReturnTime, r.actualDurationMinutes ?? "", r.status]);
    } else {
      headers = ["Date", "Employee", "Code", "Department", "Shift", "Check In", "Late By (m)", "Status", "Remarks"];
      csvRows = rows.map((r) => [r.date, r.employeeName, r.employeeCode, r.department, r.shift, r.checkInTime, r.lateMinutes, r.status, r.remarks]);
    }

    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(","), ...csvRows.map((row) => row.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hrm-${activeTab}-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    if (!rows.length) return;
    const deptLabel = departments.find((d) => d._id === department)?.name || "All";
    const generatedAt = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date());

    let sheetName, title, subtitle, kpiHeaders, kpiValues, headers, bodyRows, colWidths;

    if (activeTab === "in_out") {
      sheetName = "In & Out";
      title = "IN & OUT ATTENDANCE REPORT";
      subtitle = "Daily Shift Attendance Register — Warehouse Floor & Office Staff";
      kpiHeaders = ["TOTAL RECORDS", "PRESENT COUNT", "HALF DAY + ABSENT", "TOTAL OVERTIME"];
      kpiValues = [summary.totalLogs ?? 0, summary.present ?? 0, (summary.halfDay ?? 0) + (summary.absent ?? 0), `${summary.totalOvertimeMinutes ?? 0} mins (${formatMins(summary.totalOvertimeMinutes)})`];
      headers = ["Date", "Employee Name", "Employee Code", "Biometric PIN", "Department", "Shift", "Check In", "Check Out", "Work Hours", "Overtime (mins)", "Early Departure (mins)", "Status", "Source"];
      bodyRows = rows.map((r) => [r.date, r.employeeName, r.employeeCode, r.biometricId, r.department, r.shift, r.checkInTime, r.checkOutTime, formatMins(r.workMinutes), r.overtimeMinutes, r.earlyDepartureMinutes, r.status, r.source]);
      colWidths = [12, 22, 14, 14, 18, 16, 12, 12, 12, 16, 20, 12, 12];
    } else if (activeTab === "movement") {
      sheetName = "Movement";
      title = "MOVEMENT REPORT (GATE PASS / MID-DAY EXIT LOG)";
      subtitle = "Mid-Shift Exit & Return Tracking — Warehouse & Office Gate Passes";
      kpiHeaders = ["TOTAL GATE PASSES", "CURRENTLY OUT (DEPARTED)", "RETURNED (COMPLETED)", "PENDING APPROVAL"];
      kpiValues = [summary.total ?? 0, summary.departed ?? 0, summary.completed ?? 0, summary.pending ?? 0];
      headers = ["Date", "Pass #", "Employee Name", "Employee Code", "Department", "Category", "Reason", "Departure Time", "Expected Return Time", "Actual Duration (mins)", "Status"];
      bodyRows = rows.map((r) => [r.date, r.passNumber, r.employeeName, r.employeeCode, r.department, r.category, r.reason, r.departureTime, r.expectedReturnTime, r.actualDurationMinutes ?? "", r.status]);
      colWidths = [12, 16, 22, 14, 18, 16, 30, 16, 20, 20, 14];
    } else {
      sheetName = "Late";
      title = "LATE ARRIVAL EXCEPTION REPORT";
      subtitle = "Punctuality & Late-Hour Payroll Deduction Review (lateMinutes > 0)";
      kpiHeaders = ["TOTAL LATE ARRIVALS", "UNIQUE LATE EMPLOYEES", "TOTAL LATE DURATION"];
      kpiValues = [summary.totalLateLogs ?? 0, summary.uniqueEmployees ?? 0, `${summary.totalLateMinutes ?? 0} mins (${formatMins(summary.totalLateMinutes)})`];
      headers = ["Date", "Employee Name", "Employee Code", "Department", "Shift", "Check In Time", "Late By (mins)", "Status", "Remarks"];
      bodyRows = rows.map((r) => [r.date, r.employeeName, r.employeeCode, r.department, r.shift, r.checkInTime, r.lateMinutes, r.status, r.remarks]);
      colWidths = [12, 22, 14, 18, 16, 14, 15, 12, 32];
    }

    const aoa = [
      [title],
      [subtitle],
      ["Date From:", startDate, "Date To:", endDate, "Department:", deptLabel, "Generated At (IST):", generatedAt],
      [],
      kpiHeaders,
      kpiValues,
      [],
      headers,
      ...bodyRows,
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = colWidths.map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `hrm-${activeTab}-report-${startDate}-to-${endDate}.xlsx`);
  };

  const tabs = [
    { id: "in_out", label: "In & Out Report", icon: ArrowLeftRight },
    { id: "movement", label: "Movement Report", icon: DoorOpen },
    { id: "late", label: "Late Report", icon: ClockAlert },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0">
        <Header
          onMenuClick={() => setMobileOpen(true)}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
        />

        <main className="flex-1 p-4 sm:p-8 space-y-6">
          {/* Header + Export */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-semibold text-[#1B2030]">HR Reports</h1>
              <p className="text-[13px] text-[#667085] mt-0.5">
                Daily &amp; date-range In/Out punches, mid-day Gate Pass movement, and Late arrivals.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start">
              <button
                type="button"
                onClick={exportExcel}
                disabled={!rows.length}
                className="h-[38px] px-4 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white text-[13px] font-medium rounded-[4px] flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet size={15} />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={exportCsv}
                disabled={!rows.length}
                className="h-[38px] px-4 bg-[#7A2FB0] hover:bg-[#662296] disabled:opacity-50 text-white text-[13px] font-medium rounded-[4px] flex items-center gap-2 cursor-pointer"
              >
                <Download size={15} />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* 3 Report Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-[#E6E9F0] pb-3">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`h-[38px] px-4 rounded-[4px] text-[13px] font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? "bg-[#EDE3F8] text-[#7A2FB0] border border-[#D4B8F0]"
                      : "bg-white text-[#4F586D] border border-[#E6E9F0] hover:bg-[#F3F4F8]"
                  }`}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#566077] mb-1">From</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#566077] mb-1">To</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030]"
              />
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => applyPreset("today")} className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#4F586D] hover:bg-[#F7F8FB] cursor-pointer">Today</button>
              <button type="button" onClick={() => applyPreset("7d")} className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#4F586D] hover:bg-[#F7F8FB] cursor-pointer">7 Days</button>
              <button type="button" onClick={() => applyPreset("month")} className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#4F586D] hover:bg-[#F7F8FB] cursor-pointer">This Month</button>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#566077] mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-[36px] px-2.5 border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] bg-white"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-medium text-[#566077] mb-1">Search Employee / Code / PIN</label>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, EMP code, or PIN..."
                  className="w-full h-[36px] pl-8 pr-3 border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030]"
                />
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          {activeTab === "in_out" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Total Records</div>
                <div className="text-[20px] font-semibold text-[#1B2030] mt-0.5">{summary.totalLogs ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Present</div>
                <div className="text-[20px] font-semibold text-[#16A34A] mt-0.5">{summary.present ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Half Day / Absent</div>
                <div className="text-[20px] font-semibold text-[#D97706] mt-0.5">{(summary.halfDay ?? 0) + (summary.absent ?? 0)}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Total Overtime</div>
                <div className="text-[20px] font-semibold text-[#7A2FB0] mt-0.5">{formatMins(summary.totalOvertimeMinutes)}</div>
              </div>
            </div>
          )}

          {activeTab === "movement" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Total Gate Passes</div>
                <div className="text-[20px] font-semibold text-[#1B2030] mt-0.5">{summary.total ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Currently Out</div>
                <div className="text-[20px] font-semibold text-[#D97706] mt-0.5">{summary.departed ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Returned / Completed</div>
                <div className="text-[20px] font-semibold text-[#16A34A] mt-0.5">{summary.completed ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Pending Approval</div>
                <div className="text-[20px] font-semibold text-[#4F586D] mt-0.5">{summary.pending ?? 0}</div>
              </div>
            </div>
          )}

          {activeTab === "late" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Late Arrivals</div>
                <div className="text-[20px] font-semibold text-[#D97706] mt-0.5">{summary.totalLateLogs ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Unique Late Staff</div>
                <div className="text-[20px] font-semibold text-[#1B2030] mt-0.5">{summary.uniqueEmployees ?? 0}</div>
              </div>
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-3.5">
                <div className="text-[11px] text-[#667085]">Total Late Duration</div>
                <div className="text-[20px] font-semibold text-[#DC2626] mt-0.5">{formatMins(summary.totalLateMinutes)}</div>
              </div>
            </div>
          )}

          {/* Report Table */}
          <div className="bg-white border border-[#E6E9F0] rounded-[6px] overflow-hidden">
            {error ? (
              <div className="p-6 text-[13px] text-[#DC2626]">{error}</div>
            ) : loading ? (
              <div className="p-6 text-[13px] text-[#667085]">Loading report...</div>
            ) : rows.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#667085]">
                No records found for the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#566077] text-[12px]">
                      {activeTab === "in_out" && (
                        <>
                          <th className="py-2.5 px-4 font-medium">Date</th>
                          <th className="py-2.5 px-4 font-medium">Employee</th>
                          <th className="py-2.5 px-4 font-medium">Department</th>
                          <th className="py-2.5 px-4 font-medium">Check In</th>
                          <th className="py-2.5 px-4 font-medium">Check Out</th>
                          <th className="py-2.5 px-4 font-medium">Work Hours</th>
                          <th className="py-2.5 px-4 font-medium">Overtime</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium">Source</th>
                        </>
                      )}
                      {activeTab === "movement" && (
                        <>
                          <th className="py-2.5 px-4 font-medium">Date</th>
                          <th className="py-2.5 px-4 font-medium">Pass #</th>
                          <th className="py-2.5 px-4 font-medium">Employee</th>
                          <th className="py-2.5 px-4 font-medium">Department</th>
                          <th className="py-2.5 px-4 font-medium">Reason</th>
                          <th className="py-2.5 px-4 font-medium">Out</th>
                          <th className="py-2.5 px-4 font-medium">Expected Return</th>
                          <th className="py-2.5 px-4 font-medium">Duration</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                        </>
                      )}
                      {activeTab === "late" && (
                        <>
                          <th className="py-2.5 px-4 font-medium">Date</th>
                          <th className="py-2.5 px-4 font-medium">Employee</th>
                          <th className="py-2.5 px-4 font-medium">Department</th>
                          <th className="py-2.5 px-4 font-medium">Shift</th>
                          <th className="py-2.5 px-4 font-medium">Check In</th>
                          <th className="py-2.5 px-4 font-medium">Late By</th>
                          <th className="py-2.5 px-4 font-medium">Remarks</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F2F6]">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FAFBFD]">
                        {activeTab === "in_out" && (
                          <>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.date}</td>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-[#1B2030]">{r.employeeName}</div>
                              <div className="text-[11px] text-[#667085]">{r.employeeCode} · PIN {r.biometricId}</div>
                            </td>
                            <td className="py-2.5 px-4 text-[#4F586D]">{r.department}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#1B2030]">{r.checkInTime}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#1B2030]">{r.checkOutTime}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{formatMins(r.workMinutes)}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#7A2FB0]">{formatMins(r.overtimeMinutes)}</td>
                            <td className="py-2.5 px-4 capitalize text-[#1B2030]">{r.status.replace(/_/g, " ")}</td>
                            <td className="py-2.5 px-4 capitalize text-[#667085]">{r.source.replace(/_/g, " ")}</td>
                          </>
                        )}
                        {activeTab === "movement" && (
                          <>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.date}</td>
                            <td className="py-2.5 px-4 font-mono text-[12px] text-[#7A2FB0]">{r.passNumber}</td>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-[#1B2030]">{r.employeeName}</div>
                              <div className="text-[11px] text-[#667085]">{r.employeeCode}</div>
                            </td>
                            <td className="py-2.5 px-4 text-[#4F586D]">{r.department}</td>
                            <td className="py-2.5 px-4 text-[#1B2030] max-w-[220px] truncate" title={r.reason}>{r.reason}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#1B2030]">{r.departureTime}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.expectedReturnTime}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{formatMins(r.actualDurationMinutes)}</td>
                            <td className="py-2.5 px-4 text-[12px] font-medium text-[#1B2030]">{r.status}</td>
                          </>
                        )}
                        {activeTab === "late" && (
                          <>
                            <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.date}</td>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-[#1B2030]">{r.employeeName}</div>
                              <div className="text-[11px] text-[#667085]">{r.employeeCode}</div>
                            </td>
                            <td className="py-2.5 px-4 text-[#4F586D]">{r.department}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#667085]">{r.shift}</td>
                            <td className="py-2.5 px-4 tabular-nums text-[#1B2030]">{r.checkInTime}</td>
                            <td className="py-2.5 px-4 tabular-nums font-semibold text-[#DC2626]">{formatMins(r.lateMinutes)}</td>
                            <td className="py-2.5 px-4 text-[#667085] max-w-[240px] truncate">{r.remarks || "—"}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
