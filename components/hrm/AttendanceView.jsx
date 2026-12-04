"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import DatePicker from "@/components/ui/DatePicker";
import Spinner from "@/components/shared/Spinner";
import { formatTimeDisplay } from "@/lib/timeFormat";
import { SkeletonTableRows } from "@/components/shared/Skeleton";
import {
  ChevronLeft,
  ChevronRight,
  Upload,
  UserCheck,
  Search,
  Filter,
  CheckCircle,
  Clock,
  Calendar as CalendarIcon,
  X,
  FileSpreadsheet,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { HRM_ROUTES, useCanManageOrg } from "@/hooks/useEntityOptions";

export default function AttendanceView() {
  const router = useRouter();
  const toast = useToast();
  const canManageOrg = useCanManageOrg();
  const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [centerDate, setCenterDate] = useState(todayStr);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [unmatchedPunches, setUnmatchedPunches] = useState([]);
  const [biometricDevice, setBiometricDevice] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [linkingStaffId, setLinkingStaffId] = useState({});
  const [reviewLoading, setReviewLoading] = useState(false);
  const centeringTimerRef = useRef(null);

  // Manual Punch Form
  const [manualForm, setManualForm] = useState({
    staffId: "",
    status: "present",
    checkInTime: "09:00",
    checkOutTime: "18:00",
    remarks: "",
  });

  // Biometric file import state
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  // 7-day strip centered on centerDate: 3 days before, centerDate at center (index 3), 3 days after
  const weekDays = useMemo(() => {
    const list = [];
    const base = new Date(centerDate);
    for (let offset = -3; offset <= 3; offset++) {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      const iso = d.toISOString().split("T")[0];
      list.push({
        iso,
        dayNumber: d.getDate(),
        dateStr: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
        weekday: d.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase(),
        isToday: iso === todayStr,
        isSelected: iso === selectedDate,
        isCenter: iso === centerDate,
      });
    }
    return list;
  }, [centerDate, selectedDate, todayStr]);

  const handleSelectDate = (isoDate) => {
    setSelectedDate(isoDate);

    if (isoDate === centerDate) return;

    if (centeringTimerRef.current) {
      clearTimeout(centeringTimerRef.current);
    }

    // After the card selection transition completes (~320ms), smoothly bring selected date to the middle
    centeringTimerRef.current = setTimeout(() => {
      setCenterDate(isoDate);
    }, 320);
  };

  useEffect(() => {
    return () => {
      if (centeringTimerRef.current) clearTimeout(centeringTimerRef.current);
    };
  }, []);

  const handlePrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    handleSelectDate(d.toISOString().split("T")[0]);
  };

  const handleNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    handleSelectDate(d.toISOString().split("T")[0]);
  };

  const handleGoToday = () => {
    handleSelectDate(todayStr);
  };

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/v1/hr/attendance?date=${selectedDate}`);
      if (res.ok) {
        const data = await res.json();
        const records = (data.records || []).map((r) => {
          const s = r.staff || {};
          const p = s.profile || {};
          return {
            id: r._id || s._id,
            staffId: s._id,
            employee: {
              id: s._id,
              name: `${p.firstName || ""} ${p.lastName || ""}`.trim() || s.email || "Employee",
              role: s.hrDetails?.designation?.name || "Staff",
              avatar: p.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${s._id}`,
              department: s.department?.name || "General",
            },
            biometricId: s.hrDetails?.biometricId || "—",
            checkIn: formatTimeDisplay(r.checkInTime),
            checkOut: formatTimeDisplay(r.checkOutTime),
            workHours: r.workingHours ? `${r.workingHours}h` : "—",
            overtime: r.overtimeMinutes ? `${r.overtimeMinutes}m` : "–",
            status: r.status || "not_marked",
          };
        });
        setAttendanceRecords(records);
      }

      // Also fetch staff list, unmatched punches, and biometric device status
      const [staffRes, unmatchedRes, settingsRes] = await Promise.all([
        fetch("/api/v1/hr/staff"),
        fetch("/api/v1/hr/attendance/unmatched"),
        fetch("/api/v1/hr/settings"),
      ]);

      if (staffRes.ok) {
        const staffData = await staffRes.json();
        setStaffList(staffData.staffMembers || []);
        if (staffData.staffMembers?.length > 0 && !manualForm.staffId) {
          setManualForm((prev) => ({ ...prev, staffId: staffData.staffMembers[0]._id }));
        }
      }

      if (unmatchedRes.ok) {
        const unmatchedData = await unmatchedRes.json();
        setUnmatchedPunches(unmatchedData.punches || []);
      }

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setBiometricDevice(settingsData.device || null);
      }
    } catch (err) {
      console.error("Failed to load attendance:", err);
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [selectedDate]);

  // Filtered rows
  const filteredRecords = useMemo(() => {
    return attendanceRecords.filter((rec) => {
      if (statusFilter !== "all" && rec.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = rec.employee.name.toLowerCase().includes(q);
        const bioMatch = rec.biometricId.toLowerCase().includes(q);
        if (!nameMatch && !bioMatch) return false;
      }
      return true;
    });
  }, [attendanceRecords, statusFilter, searchQuery]);

  // Inline quick status update (without opening modal)
  const [savingRowId, setSavingRowId] = useState(null);
  const handleInlineStatusChange = async (staffId, newStatus) => {
    if (!staffId || !newStatus || newStatus === "not_marked") return;
    setSavingRowId(staffId);
    try {
      const isWorking = newStatus === "present" || newStatus === "half_day";
      const payload = {
        date: selectedDate,
        records: [
          {
            staffId,
            status: newStatus,
            checkInTime: isWorking ? "09:00 AM" : null,
            checkOutTime: isWorking ? "06:00 PM" : null,
          },
        ],
      };
      const res = await fetch("/api/v1/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success("Attendance updated");
        await fetchAttendance();
      } else {
        toast.error("Failed to update attendance");
      }
    } catch (err) {
      console.error("Inline attendance error:", err);
      toast.error("Failed to update attendance");
    } finally {
      setSavingRowId(null);
    }
  };

  // Save manual attendance
  const handleSaveManualAttendance = async (e) => {
    e.preventDefault();
    if (!manualForm.staffId) return;

    try {
      const payload = {
        date: selectedDate,
        records: [
          {
            staffId: manualForm.staffId,
            status: manualForm.status,
            checkInTime:
              manualForm.status !== "absent" && manualForm.status !== "on_leave" && manualForm.checkInTime?.trim()
                ? manualForm.checkInTime.trim()
                : null,
            checkOutTime:
              manualForm.status !== "absent" && manualForm.status !== "on_leave" && manualForm.checkOutTime?.trim()
                ? manualForm.checkOutTime.trim()
                : null,
            remarks: manualForm.remarks,
          },
        ],
      };

      const res = await fetch("/api/v1/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsManualModalOpen(false);
        toast.success("Attendance saved");
        await fetchAttendance();
      } else {
        toast.error("Failed to save attendance");
      }
    } catch (err) {
      console.error("Error saving manual attendance:", err);
      toast.error("Failed to save attendance");
    }
  };

  // Upload Biometric File
  const handleImportBiometricFile = async (e) => {
    e.preventDefault();
    if (!importFile) return;

    try {
      setImporting(true);
      const formData = new FormData();
      formData.append("file", importFile);

      const res = await fetch("/api/v1/hr/attendance/import", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        toast.success("Biometric file imported and processed successfully!");
        setIsImportModalOpen(false);
        setImportFile(null);
        await fetchAttendance();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to import attendance file");
      }
    } catch (err) {
      console.error("Import error:", err);
      toast.error("Error uploading file");
    } finally {
      setImporting(false);
    }
  };

  // Link an unmatched punch PIN to an employee
  const handleLinkPunch = async (rawEventId) => {
    const staffId = linkingStaffId[rawEventId];
    if (!staffId) {
      toast.info("Please choose an employee to assign this PIN to.");
      return;
    }

    try {
      setReviewLoading(true);
      const res = await fetch("/api/v1/hr/attendance/unmatched", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assign", rawEventId, staffId }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("PIN linked and attendance updated");
        await fetchAttendance();
      } else {
        toast.error(data.error || "Failed to link punch to employee");
      }
    } catch (err) {
      console.error("Link punch error:", err);
      toast.error("Failed to link punch to employee");
    } finally {
      setReviewLoading(false);
    }
  };

  // Dismiss an unmatched punch
  const handleDismissPunch = async (rawEventId) => {
    try {
      setReviewLoading(true);
      const res = await fetch("/api/v1/hr/attendance/unmatched", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "dismiss", rawEventId }),
      });
      if (res.ok) {
        setUnmatchedPunches((prev) => prev.filter((p) => p._id !== rawEventId));
        toast.success("Unmatched punch dismissed");
      } else {
        toast.error("Failed to dismiss punch");
      }
    } catch (err) {
      console.error("Dismiss punch error:", err);
    } finally {
      setReviewLoading(false);
    }
  };

  const presentCount = attendanceRecords.filter((r) => r.status === "present" || r.status === "late").length;
  const lateCount = attendanceRecords.filter((r) => r.status === "late").length;
  const absentCount = attendanceRecords.filter((r) => r.status === "absent").length;
  const onLeaveCount = attendanceRecords.filter((r) => r.status === "on_leave").length;

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* 1. Page Title & Action Cluster */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1B2030]">
            Staff Attendance
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Real-time biometric punch sync, manual entry, and daily shift reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchAttendance}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px]"
            title="Refresh attendance"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="h-[40px] px-4 rounded-[6px] bg-[#EDE3F8] text-[#7A2FB0] hover:bg-[#E2D2F2] text-[13px] font-medium flex items-center gap-2 transition-colors"
          >
            <Upload size={16} />
            <span>Import Biometric Log</span>
          </button>

          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="btn-cta h-[40px] gap-2"
          >
            <UserCheck size={16} />
            <span>Mark Manual</span>
          </button>
        </div>
      </div>

      {/* 2. Live Biometric Device Status Banner */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
        <div className="flex items-center gap-3">
          {!biometricDevice?.serial ? (
            <>
              <div className="w-2.5 h-2.5 rounded-full bg-[#98A2B3]" />
              <span className="font-semibold text-[#1B2030]">Biometric Terminal: Not Configured</span>
              <span className="text-[#667085] hidden sm:inline">·</span>
              <a href="/admin/hr/settings" className="text-[#7A2FB0] hover:underline font-medium">
                Configure in HR Settings
              </a>
            </>
          ) : (() => {
            const lastSeen = biometricDevice.lastSeenAt ? new Date(biometricDevice.lastSeenAt).getTime() : 0;
            const isOnline = lastSeen > 0 && (Date.now() - lastSeen) < 5 * 60 * 1000;
            const dotClass = !biometricDevice.lastSeenAt
              ? "bg-[#D97706]"
              : isOnline
              ? "bg-[#3F7D1F] animate-pulse"
              : "bg-[#98A2B3]";
            const statusText = !biometricDevice.lastSeenAt
              ? "Waiting for handshake"
              : isOnline
              ? "Online"
              : "Offline";
            const modeText = biometricDevice.transport === "lan"
              ? "LAN Bridge (Port 4370)"
              : "Cloud Push (ADMS)";
            return (
              <>
                <div className={`w-2.5 h-2.5 rounded-full ${dotClass}`} />
                <span className="font-semibold text-[#1B2030]">
                  {biometricDevice.label || biometricDevice.serial}: {statusText}
                </span>
                <span className="text-[#667085] hidden sm:inline">·</span>
                <span className="text-[#667085]">{modeText}</span>
              </>
            );
          })()}
        </div>
        <div className="text-[#667085] flex items-center gap-4 text-[12px]">
          <span>Date: <strong className="text-[#1B2030] tabular-nums">{selectedDate}</strong></span>
          <span>Present: <strong className="text-[#3F7D1F] tabular-nums">{presentCount}</strong></span>
          <span>Absent: <strong className="text-[#EF4444] tabular-nums">{absentCount}</strong></span>
          <span>On Leave: <strong className="text-[#7A2FB0] tabular-nums">{onLeaveCount}</strong></span>
        </div>
      </div>

      {/* 2b. Unmatched Biometric Punches Review Banner */}
      {unmatchedPunches.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[4px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
          <div className="flex items-center gap-3 text-[#92400E]">
            <AlertCircle size={20} className="shrink-0 text-[#D97706]" />
            <div>
              <div className="font-semibold">
                {unmatchedPunches.length} Unmatched Biometric Punch{unmatchedPunches.length > 1 ? "es" : ""} Awaiting Review
              </div>
              <div className="text-[12px] text-[#78350F] mt-0.5">
                Punches were received from User IDs / PINs on the MB400 terminal that are not yet assigned to any employee profile.
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsReviewModalOpen(true)}
            className="px-4 py-2 rounded-[4px] bg-[#D97706] hover:bg-[#B45309] text-white text-[12px] font-semibold flex items-center gap-2 shrink-0 transition-colors shadow-sm cursor-pointer"
          >
            <span>Review & Link Punches ({unmatchedPunches.length})</span>
          </button>
        </div>
      )}

      {/* 3. 7-Day Date Strip with Fluid Card Transition & Auto-Centering */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1B2030]">
            <CalendarIcon size={14} className="text-[#7A2FB0]" />
            <span>
              {weekDays[0]?.dateStr} – {weekDays[6]?.dateStr}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) handleSelectDate(e.target.value);
              }}
              aria-label="Jump to date"
              className="h-[26px] px-2 rounded-[4px] border border-[#E6E9F0] bg-white text-[11px] font-medium text-[#1B2030] focus:outline-none focus:border-[#7A2FB0] cursor-pointer"
            />
            <button
              type="button"
              onClick={handlePrevDay}
              className="p-1 rounded-[4px] border border-[#E6E9F0] bg-white hover:bg-[#F3F4F8] text-[#667085] transition-colors cursor-pointer"
              title="Previous Day"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="px-2.5 py-0.5 rounded-[4px] border border-[#E6E9F0] bg-white hover:bg-[#F3F4F8] text-[11px] font-medium text-[#4F586D] transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextDay}
              className="p-1 rounded-[4px] border border-[#E6E9F0] bg-white hover:bg-[#F3F4F8] text-[#667085] transition-colors cursor-pointer"
              title="Next Day"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 overflow-hidden">
          {weekDays.map((d) => (
            <motion.button
              key={d.iso}
              layout
              transition={{
                layout: {
                  type: "spring",
                  stiffness: 350,
                  damping: 30,
                  mass: 0.8,
                },
              }}
              type="button"
              onClick={() => handleSelectDate(d.iso)}
              className="relative py-3 px-2 rounded-[4px] text-center border border-[#E6E9F0] bg-white transition-colors cursor-pointer overflow-hidden group focus:outline-none"
            >
              {d.isSelected && (
                <motion.div
                  layoutId="activeDayPill"
                  className="absolute inset-0 bg-[#9B51E0] shadow-sm z-0"
                  transition={{
                    type: "spring",
                    stiffness: 450,
                    damping: 32,
                  }}
                />
              )}
              <div
                className={`relative z-10 text-[11px] font-semibold tracking-wider transition-colors duration-200 ${
                  d.isSelected ? "text-white/80" : "text-[#667085] group-hover:text-[#1B2030]"
                }`}
              >
                {d.weekday}
              </div>
              <div
                className={`relative z-10 text-[18px] font-bold mt-0.5 tabular-nums transition-colors duration-200 ${
                  d.isSelected ? "text-white" : "text-[#1B2030]"
                }`}
              >
                {d.dayNumber}
              </div>
              <div
                className={`relative z-10 text-[10px] mt-0.5 transition-colors duration-200 ${
                  d.isSelected ? "text-white/70" : "text-[#7E84A3]"
                }`}
              >
                {d.dateStr}
              </div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* 4. Filter & Search Toolbar */}
      <div className="min-h-[56px] py-2 px-4 bg-white border border-[#E6E9F0] rounded-[4px] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[13px]">
          <span className="text-[#667085] font-medium">Status:</span>
          {["all", "present", "late", "absent", "on_leave"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-[3px] text-[12px] font-medium capitalize transition-colors ${
                statusFilter === st
                  ? "bg-[#1B2030] text-white"
                  : "text-[#667085] hover:bg-[#F3F4F8]"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            placeholder="Search employee or ID"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-[36px] pl-8 pr-3 text-[12px] bg-[#F7F8FB] border border-[#E6E9F0] rounded-[4px] focus:outline-none focus:border-[#9B51E0]"
          />
        </div>
      </div>

      {/* 5. Dense Attendance Table */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden relative">
        {/* Subtle top loading pulse when switching day */}
        {loading && (
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#EDE3F8] overflow-hidden z-20">
            <div className="h-full bg-[#9B51E0] animate-pulse w-full" />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Biometric ID</th>
                <th className="py-2.5 px-4 font-medium">Check In</th>
                <th className="py-2.5 px-4 font-medium">Check Out</th>
                <th className="py-2.5 px-4 font-medium">Work Hours</th>
                <th className="py-2.5 px-4 font-medium">Overtime</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <AnimatePresence mode="wait">
              <motion.tbody
                key={selectedDate}
                initial={{ opacity: 0.5, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.5, y: -4 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className={`divide-y divide-[#F0F2F6] ${loading ? "opacity-75" : "opacity-100"} transition-opacity duration-150`}
              >
                {initialLoading ? (
                  <SkeletonTableRows rows={5} cols={7} withAvatar={true} />
                ) : filteredRecords.length > 0 ? (
                  filteredRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-2.5 px-4">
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
                      <td className="py-2.5 px-4 font-mono text-[12px] text-[#4F586D]">{r.biometricId}</td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.checkIn}</td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.checkOut}</td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.workHours}</td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">{r.overtime}</td>
                      <td className="py-2.5 px-4">
                        <select
                          value={r.status === "late" ? "present" : r.status}
                          disabled={savingRowId === r.id}
                          onChange={(e) => handleInlineStatusChange(r.id, e.target.value)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold capitalize border border-transparent focus:outline-none focus:border-[#7A2FB0] cursor-pointer disabled:opacity-60 ${
                            r.status === "present"
                              ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                              : r.status === "late"
                              ? "bg-[#D97706]/10 text-[#D97706]"
                              : r.status === "on_leave"
                              ? "bg-[#7A2FB0]/10 text-[#7A2FB0]"
                              : r.status === "half_day"
                              ? "bg-[#3452C8]/10 text-[#3452C8]"
                              : r.status === "not_marked"
                              ? "bg-[#F3F4F8] text-[#667085]"
                              : "bg-[#EF4444]/10 text-[#EF4444]"
                          }`}
                        >
                          {r.status === "not_marked" && (
                            <option value="not_marked" disabled>
                              Not marked
                            </option>
                          )}
                          <option value="present">Present</option>
                          <option value="half_day">Half Day</option>
                          <option value="absent">Absent</option>
                          <option value="on_leave">On Leave</option>
                          <option value="holiday">Holiday</option>
                        </select>
                      </td>
                    </tr>
                  ))
                ) : searchQuery.trim() !== "" || statusFilter !== "all" ? (
                  /* Type B: Filtered search / status yields no results */
                  <tr>
                    <td colSpan={7} className="py-6 px-4">
                      <EmptyState
                        variant="no-results"
                        filterQuery={searchQuery}
                        filterDetails={statusFilter !== "all" ? `Status: ${statusFilter}` : undefined}
                        onClearFilters={() => {
                          setSearchQuery("");
                          setStatusFilter("all");
                        }}
                      />
                    </td>
                  </tr>
                ) : (
                  /* Type E: Waiting or date-dependent */
                  <EmptyState
                    variant="waiting"
                    colSpan={7}
                    isFutureDate={selectedDate > todayStr}
                    title={`No attendance recorded for ${new Date(selectedDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}.`}
                    description={
                      selectedDate > todayStr
                        ? undefined
                        : "Punches can be synchronized from the biometric device or entered manually."
                    }
                    action={
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsImportModalOpen(true)}
                          className="h-[32px] px-3 rounded-[4px] bg-[#EEE7F8] hover:bg-[#E3D7F3] text-[#6B3FC4] text-[12px] font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload size={13} />
                          <span>Import Biometric Log</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsManualModalOpen(true)}
                          className="h-[32px] px-3 rounded-[4px] bg-[#F7F8FB] hover:bg-[#EEF0F5] border border-[#E6E9F0] text-[#1B2030] text-[12px] font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserCheck size={13} />
                          <span>Mark Manual</span>
                        </button>
                      </div>
                    }
                  />
                )}
              </motion.tbody>
            </AnimatePresence>
          </table>
        </div>
      </div>

      {/* Manual Mark Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[480px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px_rgba(27,32,48,0.12)] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Mark Manual Attendance</h3>
              <button onClick={() => setIsManualModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            {staffList.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="text-[15px] font-semibold text-[#1B2030]">
                  No employees registered yet
                </div>
                <p className="text-[13px] text-[#667085]">
                  Register at least one employee in the Staff Directory before recording manual attendance.
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(false)}
                    className="h-[38px] px-4 rounded-[4px] border border-[#D5DAE5] text-[13px] text-[#667085] hover:bg-[#F7F8FB]"
                  >
                    Close
                  </button>
                  {canManageOrg && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualModalOpen(false);
                        router.push(HRM_ROUTES.employees);
                      }}
                      className="btn-cta h-[38px] px-5"
                    >
                      + Register Employee
                    </button>
                  )}
                </div>
              </div>
            ) : (
            <form onSubmit={handleSaveManualAttendance} className="p-6 space-y-4">
              <div>
                <Select
                  label="Select Employee *"
                  value={manualForm.staffId}
                  onChange={(val) => setManualForm({ ...manualForm, staffId: val })}
                  placeholder="Select Employee..."
                  searchable={true}
                  options={staffList.map((s) => ({
                    value: s._id,
                    label: s.fullName || `${s.profile?.firstName || ""} ${s.profile?.lastName || ""}`.trim() || s.email,
                    subtitle: s.hrDetails?.designation?.name || "Staff",
                  }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Select
                    label="Status"
                    value={manualForm.status}
                    onChange={(val) => setManualForm({ ...manualForm, status: val })}
                    options={[
                      { value: "present", label: "Present", dot: "#3F7D1F" },
                      { value: "late", label: "Late Arrival", dot: "#D97706" },
                      { value: "half_day", label: "Half Day", dot: "#3452C8" },
                      { value: "absent", label: "Absent", dot: "#EF4444" },
                      { value: "on_leave", label: "On Leave", dot: "#7A2FB0" },
                    ]}
                  />
                </div>
                <DatePicker
                  label="Date"
                  value={selectedDate}
                  onChange={setSelectedDate}
                />
              </div>

              {manualForm.status !== "absent" && manualForm.status !== "on_leave" && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">Check In Time</label>
                    <input
                      type="time"
                      value={manualForm.checkInTime}
                      onChange={(e) => setManualForm({ ...manualForm, checkInTime: e.target.value })}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">Check Out Time</label>
                    <input
                      type="time"
                      value={manualForm.checkOutTime}
                      onChange={(e) => setManualForm({ ...manualForm, checkOutTime: e.target.value })}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[13px] text-[#667085] hover:bg-[#F3F4F8]"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-cta h-[38px] px-5">
                  Save Attendance
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}

      {/* Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[480px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Import Biometric Punch Log</h3>
              <button onClick={() => setIsImportModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleImportBiometricFile} className="p-6 space-y-4">
              <div className="p-6 border-2 border-dashed border-[#D5DAE5] rounded-[6px] text-center bg-[#F7F8FB]">
                <FileSpreadsheet className="w-10 h-10 mx-auto text-[#7A2FB0] mb-2" />
                <p className="text-[13px] font-medium text-[#1B2030]">Choose Biometric Machine File</p>
                <p className="text-[11px] text-[#667085] mt-1">Supports ZKTeco / eSSL / Realtime CSV, DAT, or TXT</p>
                <input
                  type="file"
                  required
                  accept=".csv,.txt,.dat"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="mt-4 text-[12px] text-[#667085] mx-auto block"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[13px] text-[#667085] hover:bg-[#F3F4F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!importFile || importing}
                  className="btn-cta h-[38px] px-5 disabled:opacity-50"
                >
                  {importing ? "Processing..." : "Upload & Sync"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Review Unmatched Biometric Punches Modal */}
      {isReviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[650px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px_rgba(27,32,48,0.12)] overflow-hidden flex flex-col max-h-[85vh]">
            <div className="h-[56px] px-6 border-b border-[#E6E9F0] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-[16px] font-semibold text-[#1B2030]">
                  Unmatched Biometric Punches ({unmatchedPunches.length})
                </h3>
                <p className="text-[11px] text-[#667085]">
                  Assign hardware PINs to employee profiles or dismiss invalid scans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReviewModalOpen(false)}
                className="text-[#667085] hover:text-[#1B2030] p-1 rounded"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {unmatchedPunches.length === 0 ? (
                <div className="py-8 text-center text-[#667085] text-[13px]">
                  All biometric punches have been successfully matched and linked!
                </div>
              ) : (
                unmatchedPunches.map((punch) => {
                  const occurredDate = new Date(punch.occurredAt);
                  const formattedTime = !isNaN(occurredDate.getTime())
                    ? occurredDate.toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })
                    : punch.deviceLocalTime;

                  return (
                    <div
                      key={punch._id}
                      className="p-4 rounded-[4px] border border-[#E6E9F0] bg-[#F7F8FB] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#7A2FB0]/10 text-[#7A2FB0] font-mono text-[12px] font-bold">
                            PIN: {punch.pin}
                          </span>
                          <span className="text-[12px] font-medium text-[#1B2030] tabular-nums">
                            {formattedTime}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#667085] mt-1">
                          Device: <span className="font-mono">{punch.deviceId}</span> · Source: {punch.source === "adms" ? "Cloud Push" : "LAN Bridge"}
                        </div>
                        {punch.error && (
                          <div className="text-[11px] text-[#D97706] mt-0.5 font-medium">
                            {punch.error}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-[210px]">
                          <Select
                            value={linkingStaffId[punch._id] || ""}
                            onChange={(val) =>
                              setLinkingStaffId({ ...linkingStaffId, [punch._id]: val })
                            }
                            placeholder="Select Employee to Link..."
                            searchable={true}
                            buttonClassName="h-[36px] text-[12px]"
                            options={staffList.map((s) => ({
                              value: s._id,
                              label: s.name || s.fullName || `${s.profile?.firstName || ""} ${s.profile?.lastName || ""}`.trim(),
                              subtitle: s.department?.name || (typeof s.department === "string" ? s.department : "General"),
                            }))}
                            emptyState={{
                              title: "No employees registered yet",
                              hint: canManageOrg
                                ? `Register an employee with PIN ${punch.pin}, or add staff first to link.`
                                : "Ask an admin to register employees.",
                              actionLabel: canManageOrg ? `+ Register Employee (PIN ${punch.pin})` : undefined,
                              onAction: canManageOrg
                                ? () => {
                                    setIsReviewModalOpen(false);
                                    router.push(`${HRM_ROUTES.employees}?pin=${encodeURIComponent(punch.pin)}`);
                                  }
                                : undefined,
                            }}
                            footerAction={
                              canManageOrg && staffList.length > 0
                                ? {
                                    label: `+ Register New Employee (PIN ${punch.pin})`,
                                    onAction: () => {
                                      setIsReviewModalOpen(false);
                                      router.push(`${HRM_ROUTES.employees}?pin=${encodeURIComponent(punch.pin)}`);
                                    },
                                  }
                                : undefined
                            }
                          />
                        </div>

                        <button
                          type="button"
                          disabled={reviewLoading || !linkingStaffId[punch._id]}
                          onClick={() => handleLinkPunch(punch._id)}
                          className="h-[36px] px-3 rounded-[4px] bg-[#7A2FB0] hover:bg-[#682498] text-white text-[12px] font-medium disabled:opacity-50 transition-colors"
                        >
                          Link & Apply
                        </button>

                        <button
                          type="button"
                          disabled={reviewLoading}
                          onClick={() => handleDismissPunch(punch._id)}
                          className="h-[36px] px-2.5 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F3F4F8] text-[#667085] hover:text-[#EF4444] text-[12px] transition-colors"
                          title="Dismiss punch"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-[#E6E9F0] flex items-center justify-between text-[12px] text-[#667085] shrink-0 bg-white">
              <span>Linking a PIN automatically applies all past and future punches for that employee.</span>
              <button
                type="button"
                onClick={() => setIsReviewModalOpen(false)}
                className="h-[36px] px-4 rounded-[4px] border border-[#D5DAE5] hover:bg-[#F3F4F8] text-[#1B2030] font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
