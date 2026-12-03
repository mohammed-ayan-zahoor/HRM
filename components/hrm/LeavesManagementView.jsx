"use client";

import React, { useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  List,
  Check,
  X,
  ExternalLink,
  Plus,
  Clock,
  Filter,
  RefreshCw,
} from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Spinner from "@/components/shared/Spinner";
import Select from "@/components/ui/Select";
import DatePicker from "@/components/ui/DatePicker";
import { RefreshBar, SkeletonStatTiles, SkeletonCardGrid, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useEntityOptions } from "@/hooks/useEntityOptions";
import { useToast } from "@/contexts/ToastContext";

const getTodayIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export default function LeavesManagementView() {
  const toast = useToast();
  const [viewMode, setViewMode] = useState("management");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [hoveredLeave, setHoveredLeave] = useState(null);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [decidingId, setDecidingId] = useState(null);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [recordForm, setRecordForm] = useState({
    staffId: "",
    leaveTypeId: "",
    startDate: getTodayIST(),
    endDate: getTodayIST(),
    reason: "",
    approveImmediately: true,
  });
  const [isRecording, runLockedRecord] = useSubmitLock();

  const isRecordDirty = Boolean(
    recordForm.staffId || recordForm.leaveTypeId || recordForm.reason.trim()
  );

  const staffSelect = useEntityOptions("staff", {
    enabled: isRecordOpen,
    isDirty: () => isRecordDirty,
    onNavigate: () => setIsRecordOpen(false),
  });

  const leaveTypeSelect = useEntityOptions("leaveType", {
    enabled: isRecordOpen,
    isDirty: () => isRecordDirty,
    onNavigate: () => setIsRecordOpen(false),
  });

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchLeaves,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/leave-requests", { signal });
    if (!res.ok) throw new Error("Failed to load leave requests");
    const data = await res.json();
    const list = data.leaveRequests || [];
    setLeaveRequests(list);
    return list;
  }, []);

  // Split into pending requests and processed history
  const pendingRequests = leaveRequests.filter((r) => r.status === "PENDING").map((r) => {
    const u = r.user || {};
    const prof = u.profile || {};
    const start = new Date(r.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    const end = new Date(r.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    const daysCount = Math.max(1, Math.round((new Date(r.endDate) - new Date(r.startDate)) / (1000 * 60 * 60 * 24)) + 1);

    return {
      id: r._id,
      employee: {
        id: u._id,
        name: `${prof.firstName || ""} ${prof.lastName || ""}`.trim() || u.email || "Employee",
        role: u.hrDetails?.designation?.name || "Staff",
        avatar: prof.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u._id}`,
      },
      leaveType: r.leaveType?.name || "Leave",
      days: `${daysCount} Day${daysCount > 1 ? "s" : ""}`,
      dateRange: start === end ? start : `${start} – ${end}`,
      reason: r.reason,
      appliedOn: new Date(r.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      status: "pending",
    };
  });

  const history = leaveRequests.filter((r) => r.status !== "PENDING").map((r) => {
    const u = r.user || {};
    const prof = u.profile || {};
    const start = new Date(r.startDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    const end = new Date(r.endDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    const daysCount = Math.max(1, Math.round((new Date(r.endDate) - new Date(r.startDate)) / (1000 * 60 * 60 * 24)) + 1);

    return {
      id: r._id,
      name: `${prof.firstName || ""} ${prof.lastName || ""}`.trim() || u.email || "Employee",
      role: u.hrDetails?.designation?.name || "Staff",
      avatar: prof.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u._id}`,
      leaveType: r.leaveType?.name || "Leave",
      days: `${daysCount} Day${daysCount > 1 ? "s" : ""}`,
      dateRange: start === end ? start : `${start} – ${end}`,
      reason: r.reason,
      status: r.status === "APPROVED" ? "Approved" : "Denied",
    };
  });

  const handleDecision = async (id, newDecision) => {
    if (decidingId === id) return;
    try {
      setDecidingId(id);
      const backendStatus = newDecision === "approved" ? "APPROVED" : "REJECTED";
      const res = await fetch(`/api/v1/hr/leave-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: backendStatus }),
      });
      if (res.ok) {
        toast.success(newDecision === "approved" ? "Leave request approved" : "Leave request denied");
        await fetchLeaves();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to update leave request");
      }
    } catch (err) {
      console.error("Failed to update leave request:", err);
      toast.error("Failed to update leave request");
    } finally {
      setDecidingId(null);
    }
  };

  const handleRecordSubmit = async (e) => {
    e.preventDefault();
    if (!recordForm.staffId || !recordForm.leaveTypeId || !recordForm.reason.trim()) {
      toast.error("Please select an employee, leave type, and enter a reason.");
      return;
    }

    await runLockedRecord(async () => {
      try {
        const res = await fetch("/api/v1/hr/leave-requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            staffId: recordForm.staffId,
            leaveTypeId: recordForm.leaveTypeId,
            startDate: recordForm.startDate,
            endDate: recordForm.endDate,
            reason: recordForm.reason.trim(),
            status: recordForm.approveImmediately ? "APPROVED" : "PENDING",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || "Failed to record leave");
          return;
        }
        toast.success(
          recordForm.approveImmediately
            ? "Leave recorded and approved"
            : "Leave request saved as pending"
        );
        setRecordForm({
          staffId: "",
          leaveTypeId: "",
          startDate: getTodayIST(),
          endDate: getTodayIST(),
          reason: "",
          approveImmediately: true,
        });
        setIsRecordOpen(false);
        await fetchLeaves();
      } catch (err) {
        console.error("Failed to record leave:", err);
        toast.error("Failed to record leave");
      }
    });
  };

  const approvedCount = history.filter((h) => h.status === "Approved").length;
  const pendingCount = pendingRequests.length;
  const deniedCount = history.filter((h) => h.status === "Denied").length;

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* 1. Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1B2030]">
            Leaves Management
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Review time-off requests, balances, and real-time team availability.
          </p>
        </div>

        {/* View Toggle + Sync + Record Leave */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsRecordOpen(true)}
            className="bg-[#E91E63] hover:bg-[#D81B60] text-white font-semibold px-4 py-2 rounded-[4px] flex items-center gap-2 text-[13px] transition-colors cursor-pointer shadow-sm"
          >
            <Plus size={15} />
            <span>Record Leave</span>
          </button>

          <button
            onClick={fetchLeaves}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh requests"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>

          <div className="flex items-center p-1 bg-[#F3F4F8] rounded-[6px] border border-[#E6E9F0]">
            <button
              onClick={() => setViewMode("management")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-[13px] font-medium transition-all ${
                viewMode === "management"
                  ? "bg-white text-[#1B2030] shadow-sm"
                  : "text-[#667085] hover:text-[#1B2030]"
              }`}
            >
              <List size={14} />
              <span>Requests</span>
            </button>
            <button
              onClick={() => setViewMode("calendar")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-[13px] font-medium transition-all ${
                viewMode === "calendar"
                  ? "bg-white text-[#1B2030] shadow-sm"
                  : "text-[#667085] hover:text-[#1B2030]"
              }`}
            >
              <Calendar size={14} />
              <span>Calendar</span>
            </button>
          </div>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="space-y-6">
            <SkeletonStatTiles count={3} />
            <SkeletonCardGrid cards={2} colsClass="grid-cols-1 md:grid-cols-2" />
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
              <table className="w-full text-left text-[13px]">
                <tbody>
                  <SkeletonTableRows rows={4} cols={6} withAvatar={true} />
                </tbody>
              </table>
            </div>
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load leave requests" message={fetchError} onRetry={fetchLeaves} />
      ) : (
      <div className={`space-y-6 transition-opacity duration-150 ${isRefreshing ? "opacity-60" : "opacity-100"}`}>
      {/* 2. Stat Strip (3 blocks with colored left rules) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Pending */}
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden flex items-center justify-between">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#9B51E0]" />
          <div>
            <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
              Pending Requests
            </span>
            <div className="text-[26px] font-bold text-[#1B2030] mt-1 tabular-nums">
              {pendingCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-[6px] bg-[#9B51E0]/10 text-[#9B51E0] flex items-center justify-center">
            <Clock size={20} />
          </div>
        </div>

        {/* Approved This Month */}
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden flex items-center justify-between">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#3F7D1F]" />
          <div>
            <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
              Approved Leaves
            </span>
            <div className="text-[26px] font-bold text-[#1B2030] mt-1 tabular-nums">
              {approvedCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-[6px] bg-[#3F7D1F]/10 text-[#3F7D1F] flex items-center justify-center">
            <Check size={20} />
          </div>
        </div>

        {/* Rejected */}
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 relative overflow-hidden flex items-center justify-between">
          <div className="absolute left-0 top-0 bottom-0 w-[4px] bg-[#EF4444]" />
          <div>
            <span className="text-[12px] font-medium text-[#667085] uppercase tracking-wider">
              Denied Requests
            </span>
            <div className="text-[26px] font-bold text-[#1B2030] mt-1 tabular-nums">
              {deniedCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-[6px] bg-[#EF4444]/10 text-[#EF4444] flex items-center justify-center">
            <X size={20} />
          </div>
        </div>
      </div>

      {/* 3. Conditional View: Management (Requests) vs Calendar */}
      {viewMode === "management" ? (
        <>
          {/* Pending Approval Cards (2-up grid) */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[16px] font-semibold text-[#1B2030]">
                Pending Approvals ({pendingRequests.length})
              </h2>
            </div>

            {pendingRequests.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between transition-all"
                  >
                    <div>
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-[#EDE3F8] shrink-0">
                            <img
                              src={req.employee.avatar}
                              alt={req.employee.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div>
                            <h4 className="text-[14px] font-semibold text-[#1B2030]">
                              {req.employee.name}
                            </h4>
                            <p className="text-[12px] text-[#667085]">{req.employee.role}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-[3px] bg-[#9B51E0]/10 text-[#9B51E0] text-[11px] font-semibold uppercase">
                          {req.leaveType}
                        </span>
                      </div>

                      <div className="bg-[#F7F8FB] rounded-[3px] p-3 text-[12px] space-y-1 mb-4">
                        <div className="flex justify-between text-[#566077]">
                          <span>Duration:</span>
                          <strong className="text-[#1B2030] tabular-nums">{req.dateRange} ({req.days})</strong>
                        </div>
                        <div className="flex justify-between text-[#566077]">
                          <span>Reason:</span>
                          <span className="text-[#1B2030] italic truncate max-w-[220px]">
                            "{req.reason}"
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F0F2F6]">
                      <button
                        type="button"
                        disabled={decidingId === req.id}
                        onClick={() => handleDecision(req.id, "denied")}
                        className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-[4px] border border-[#E3E5EA] text-[#667085] hover:text-[#EF4444] hover:bg-[#FBE3EB] text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {decidingId === req.id && <Spinner size="xs" />}
                        <span>Deny</span>
                      </button>
                      <button
                        type="button"
                        disabled={decidingId === req.id}
                        onClick={() => handleDecision(req.id, "approved")}
                        className="inline-flex items-center gap-1.5 h-[34px] px-4 rounded-[4px] bg-[#3F7D1F] hover:bg-[#346719] text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {decidingId === req.id && <Spinner size="xs" className="text-white" />}
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Type D: Caught up */
              <EmptyState
                variant="caught-up"
                title="Nothing is waiting for your approval."
              />
            )}
          </div>

          {/* Leave History Table */}
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <div className="p-4 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#1B2030]">Leave History & Activity</h3>
              <span className="text-[12px] text-[#667085]">
                {history.length} {history.length === 1 ? "record" : "records"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Employee</th>
                    <th className="py-2.5 px-4 font-medium">Leave Type</th>
                    <th className="py-2.5 px-4 font-medium">Date Range</th>
                    <th className="py-2.5 px-4 font-medium">Days</th>
                    <th className="py-2.5 px-4 font-medium">Reason</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F2F6]">
                  {history.length > 0 ? (
                    history.map((h) => (
                      <tr key={h.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full overflow-hidden bg-[#EDE3F8] shrink-0">
                              <img src={h.avatar} alt={h.name} className="w-full h-full object-cover" />
                            </div>
                            <div>
                              <div className="font-medium text-[#1B2030]">{h.name}</div>
                              <div className="text-[11px] text-[#667085]">{h.role}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#4F586D]">{h.leaveType}</td>
                        <td className="py-3 px-4 tabular-nums text-[#4F586D]">{h.dateRange}</td>
                        <td className="py-3 px-4 tabular-nums text-[#4F586D]">{h.days}</td>
                        <td className="py-3 px-4 text-[#667085] max-w-xs truncate">{h.reason}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            h.status === "Approved"
                              ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                              : "bg-[#EF4444]/10 text-[#EF4444]"
                          }`}>
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    /* Type C: Inline table */
                    <EmptyState
                      variant="inline"
                      colSpan={6}
                      title="No leave decisions yet"
                      description="Approved and denied requests will appear here."
                    />
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Calendar View */
        (() => {
          const year = currentDate.getFullYear();
          const month = currentDate.getMonth();
          const monthName = currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
          const daysInMonth = new Date(year, month + 1, 0).getDate();
          const firstDayWeekday = (new Date(year, month, 1).getDay() + 6) % 7;

          const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
          const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

          return (
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6E9F0] pb-4">
                <h3 className="text-[16px] font-semibold text-[#1B2030]">Team Availability Calendar</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="p-1.5 rounded-[4px] border border-[#E6E9F0] hover:bg-[#F7F8FB] text-[#667085] transition-colors"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-[14px] font-semibold text-[#1B2030] min-w-[130px] text-center">
                    {monthName}
                  </span>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="p-1.5 rounded-[4px] border border-[#E6E9F0] hover:bg-[#F7F8FB] text-[#667085] transition-colors"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* Month Calendar Grid */}
              <div className="border border-[#E6E9F0] rounded-[4px] overflow-hidden">
                <div className="grid grid-cols-7 bg-[#F7F8FB] border-b border-[#E6E9F0] text-center text-[12px] font-semibold text-[#667085] py-2">
                  <div>MON</div>
                  <div>TUE</div>
                  <div>WED</div>
                  <div>THU</div>
                  <div>FRI</div>
                  <div>SAT</div>
                  <div>SUN</div>
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-[#E6E9F0] bg-white text-[12px]">
                  {/* Padding empty slots for month start */}
                  {Array.from({ length: firstDayWeekday }).map((_, idx) => (
                    <div key={`empty-${idx}`} className="min-h-[85px] p-2 bg-[#FAFBFD]" />
                  ))}

                  {/* Days of current month */}
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                    const dayLeaves = leaveRequests.filter((r) => {
                      if (r.status === "REJECTED" || r.status === "CANCELLED" || r.status === "Denied") return false;
                      const s = new Date(r.startDate);
                      const e = new Date(r.endDate);
                      const dayStart = new Date(year, month, day, 0, 0, 0);
                      const dayEnd = new Date(year, month, day, 23, 59, 59);
                      return s <= dayEnd && e >= dayStart;
                    });

                    return (
                      <div key={day} className="min-h-[85px] p-2 flex flex-col justify-between hover:bg-[#F9FAFB] transition-colors">
                        <span className="font-semibold text-[#1B2030] tabular-nums">{day}</span>
                        <div className="space-y-1 mt-1">
                          {dayLeaves.map((dl) => (
                            <div
                              key={dl._id}
                              className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${
                                dl.status === "APPROVED" || dl.status === "Approved"
                                  ? "bg-[#3F7D1F]/15 text-[#3F7D1F]"
                                  : "bg-[#9B51E0]/15 text-[#9B51E0]"
                              }`}
                              title={`${dl.user?.profile?.firstName || dl.user?.name || "Staff"}: ${dl.leaveType?.name || dl.reason}`}
                            >
                              {dl.user?.profile?.firstName || dl.user?.name || "Staff"} ({dl.leaveType?.code || "Leave"})
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()
      )}
      </div>
      )}

      {/* Record Leave Modal */}
      {isRecordOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B2030]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E9F0] rounded-[6px] w-full max-w-[460px] shadow-[0_12px_32px_rgba(0,0,0,0.12)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F0F2F6] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">
                Record Employee Leave
              </h3>
              <button
                type="button"
                onClick={() => setIsRecordOpen(false)}
                className="p-1 text-[#667085] hover:text-[#1B2030] rounded-[4px] transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRecordSubmit} className="p-6 space-y-4">
              <Select
                label="Employee"
                required
                searchable
                placeholder="Select employee"
                value={recordForm.staffId}
                onChange={(val) => setRecordForm({ ...recordForm, staffId: val })}
                options={staffSelect.options}
                status={staffSelect.status}
                onRetry={staffSelect.refetch}
                emptyState={staffSelect.emptyState}
              />

              <Select
                label="Leave Type"
                required
                placeholder="Select leave type"
                value={recordForm.leaveTypeId}
                onChange={(val) =>
                  setRecordForm({ ...recordForm, leaveTypeId: val })
                }
                options={leaveTypeSelect.options}
                status={leaveTypeSelect.status}
                onRetry={leaveTypeSelect.refetch}
                emptyState={leaveTypeSelect.emptyState}
              />

              <div className="grid grid-cols-2 gap-4">
                <DatePicker
                  label="Start Date"
                  value={recordForm.startDate}
                  onChange={(val) =>
                    setRecordForm((prev) => ({
                      ...prev,
                      startDate: val,
                      endDate: prev.endDate < val ? val : prev.endDate,
                    }))
                  }
                />
                <DatePicker
                  label="End Date"
                  value={recordForm.endDate}
                  onChange={(val) =>
                    setRecordForm((prev) => ({
                      ...prev,
                      endDate: val < prev.startDate ? prev.startDate : val,
                    }))
                  }
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">
                  Reason *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Family function, Medical rest"
                  value={recordForm.reason}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, reason: e.target.value })
                  }
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#7A2FB0]"
                />
              </div>

              <label className="flex items-center gap-2 text-[13px] text-[#1B2030] cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={recordForm.approveImmediately}
                  onChange={(e) =>
                    setRecordForm({
                      ...recordForm,
                      approveImmediately: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#7A2FB0] rounded cursor-pointer"
                />
                <span>Approve immediately and mark attendance as on leave</span>
              </label>

              <div className="pt-4 border-t border-[#F0F2F6] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRecordOpen(false)}
                  className="px-4 py-2 text-[13px] font-medium text-[#4F586D] hover:text-[#1B2030] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecording}
                  className="bg-[#E91E63] hover:bg-[#D81B60] text-white font-semibold px-4 py-2 rounded-[4px] flex items-center gap-2 text-[13px] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isRecording ? <Spinner size="xs" /> : <Plus size={15} />}
                  <span>
                    {isRecording
                      ? "Saving..."
                      : recordForm.approveImmediately
                      ? "Record & Approve"
                      : "Save as Pending"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
