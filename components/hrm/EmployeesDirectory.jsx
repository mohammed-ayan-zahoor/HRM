"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Trash2,
  PlusCircle,
  ChevronDown,
  Users as UsersIcon,
  RefreshCw,
  Archive,
  RotateCcw,
} from "lucide-react";
import EmployeeCard from "./EmployeeCard";
import AddEmployeeModal from "./AddEmployeeModal";
import UndoToast from "./UndoToast";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonCardGrid, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { HRM_ROUTES, useCanManageOrg } from "@/hooks/useEntityOptions";

export default function EmployeesDirectory({ globalSearch = "" }) {
  const toast = useToast();
  const canManageOrg = useCanManageOrg();
  const router = useRouter();
  const [employees, setEmployees] = useState([]);
  const [archivedList, setArchivedList] = useState([]);
  const [undoToastInfo, setUndoToastInfo] = useState({ count: 0, timerId: null });

  // Filters & Search state
  const [selectedRole, setSelectedRole] = useState("All");
  const [selectedDept, setSelectedDept] = useState("All");
  const [gridSearch, setGridSearch] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [prefillPin, setPrefillPin] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [archivedEmployees, setArchivedEmployees] = useState([]);
  const [loadingArchived, setLoadingArchived] = useState(false);

  const fetchArchived = async () => {
    setLoadingArchived(true);
    try {
      const res = await fetch("/api/v1/hr/staff?archived=true");
      if (res.ok) {
        const data = await res.json();
        setArchivedEmployees(data.staffMembers || []);
      }
    } finally {
      setLoadingArchived(false);
    }
  };

  const handleRestoreOne = async (empId) => {
    try {
      const res = await fetch(`/api/v1/hr/staff/${empId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      });
      if (res.ok) {
        toast.success("Employee restored");
        await Promise.all([fetchArchived(), fetchStaff()]);
      } else {
        const d = await res.json();
        toast.error(d.error || "Failed to restore employee");
      }
    } catch {
      toast.error("Failed to restore employee");
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const pin = params.get("pin");
    if (pin) {
      setPrefillPin(pin);
      setIsAddModalOpen(true);
    }
  }, []);

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchStaff,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/staff", { signal });
    if (!res.ok) throw new Error("Failed to fetch staff directory");
    const data = await res.json();
    const mapped = (data.staffMembers || [])
      .filter((s) => s.role !== "super_admin")
      .map((s) => ({
        id: s._id,
        name: s.fullName || `${s.profile?.firstName || ""} ${s.profile?.lastName || ""}`.trim() || s.email,
        role: s.hrDetails?.designation?.name || (s.role === "admin" ? "HR Admin" : "Staff Member"),
        department: s.department?.name || "General",
        email: s.email,
        phone: s.profile?.phone || "—",
        avatar: s.profile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${s._id}`,
        dateHired: s.hrDetails?.joiningDate ? new Date(s.hrDetails.joiningDate).toLocaleDateString("en-GB") : "—",
        biometricId: s.hrDetails?.biometricId || null,
        selected: false,
        raw: s,
      }));
    setEmployees(mapped);
    return mapped;
  }, []);

  // Derive unique roles and departments from live data
  const roles = useMemo(() => {
    const set = new Set(employees.map((e) => e.role).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [employees]);

  const departments = useMemo(() => {
    const set = new Set(employees.map((e) => e.department).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [employees]);

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (selectedRole !== "All" && emp.role !== selectedRole) {
        return false;
      }
      if (selectedDept !== "All" && emp.department !== selectedDept) {
        return false;
      }
      if (gridSearch.trim()) {
        const query = gridSearch.toLowerCase();
        const matchesName = emp.name.toLowerCase().includes(query);
        const matchesRole = emp.role.toLowerCase().includes(query);
        const matchesDept = emp.department.toLowerCase().includes(query);
        const matchesEmail = emp.email.toLowerCase().includes(query);
        if (!matchesName && !matchesRole && !matchesDept && !matchesEmail) {
          return false;
        }
      }
      if (globalSearch.trim()) {
        const query = globalSearch.toLowerCase();
        const matchesName = emp.name.toLowerCase().includes(query);
        const matchesEmail = emp.email.toLowerCase().includes(query);
        if (!matchesName && !matchesEmail) {
          return false;
        }
      }
      return true;
    });
  }, [employees, selectedRole, selectedDept, gridSearch, globalSearch]);

  const selectedCount = useMemo(() => {
    return employees.filter((e) => e.selected).length;
  }, [employees]);

  const handleToggleSelect = (id) => {
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === id ? { ...emp, selected: !emp.selected } : emp
      )
    );
  };

  // Archive selected
  const handleArchiveSelected = async () => {
    const toArchive = employees.filter((e) => e.selected);
    if (toArchive.length === 0) return;

    for (const emp of toArchive) {
      try {
        await fetch(`/api/v1/hr/staff/${emp.id}`, { method: "DELETE" });
      } catch (err) {
        console.error("Delete failed for:", emp.id, err);
      }
    }

    setArchivedList(toArchive);
    setEmployees((prev) => prev.filter((e) => !e.selected));

    if (undoToastInfo.timerId) clearTimeout(undoToastInfo.timerId);
    const timerId = setTimeout(() => {
      setUndoToastInfo({ count: 0, timerId: null });
      setArchivedList([]);
    }, 8000);

    setUndoToastInfo({ count: toArchive.length, timerId });
  };

  // Archive single employee
  const handleArchiveSingle = async (id) => {
    const toArchive = employees.filter((e) => e.id === id);
    if (toArchive.length === 0) return;

    try {
      await fetch(`/api/v1/hr/staff/${id}`, { method: "DELETE" });
    } catch (err) {
      console.error("Delete failed for:", id, err);
    }

    setArchivedList(toArchive);
    setEmployees((prev) => prev.filter((e) => e.id !== id));

    if (undoToastInfo.timerId) clearTimeout(undoToastInfo.timerId);
    const timerId = setTimeout(() => {
      setUndoToastInfo({ count: 0, timerId: null });
      setArchivedList([]);
    }, 8000);

    setUndoToastInfo({ count: 1, timerId });
  };

  // Restore archived employee(s) on Undo
  const handleUndoArchive = async () => {
    if (archivedList.length === 0) return;
    try {
      for (const emp of archivedList) {
        await fetch(`/api/v1/hr/staff/${emp.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restore: true }),
        });
      }
      if (undoToastInfo.timerId) clearTimeout(undoToastInfo.timerId);
      setUndoToastInfo({ count: 0, timerId: null });
      setArchivedList([]);
      await fetchStaff();
    } catch (err) {
      console.error("Undo restore failed:", err);
    }
  };

  // Add new employee via POST
  const handleAddEmployee = async (newEmpData) => {
    try {
      const { avatarFile, ...payload } = newEmpData;
      const res = await fetch("/api/v1/hr/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = await res.json();
        const staffId = created?.staff?._id || created?.staff?.id;
        if (avatarFile && staffId) {
          const fd = new FormData();
          fd.append("avatar", avatarFile);
          await fetch(`/api/v1/hr/staff/${staffId}/avatar`, {
            method: "POST",
            body: fd,
          }).catch(() => {});
        }
        toast.success("Employee added");
        await fetchStaff();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to add employee");
      }
    } catch (err) {
      console.error("Add employee error:", err);
    }
  };

  const handleViewProfile = (employee) => {
    router.push(`/admin/hr/staff/${employee.id}`);
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* 1. Title Row: Page Title + Pink Count Chip */}
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1B2030]">
            Employees
          </h1>
          <div className="h-[28px] px-2.5 bg-[#FBE3EB] rounded-[3px] flex items-center justify-center text-[14px] font-semibold text-[#4A4A5A] tabular-nums">
            {employees.length}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canManageOrg && (
            <button
              type="button"
              onClick={() => {
                const next = !showArchived;
                setShowArchived(next);
                if (next) fetchArchived();
              }}
              className={`px-3 py-1.5 rounded-[4px] border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                showArchived
                  ? "bg-[#1B2030] text-white border-[#1B2030]"
                  : "bg-white text-[#566077] border-[#E6E9F0] hover:text-[#1B2030]"
              }`}
            >
              <Archive size={13} />
              <span>{showArchived ? "Active Directory" : "View Archived"}</span>
            </button>
          )}
          <button
            onClick={() => (showArchived ? fetchArchived() : fetchStaff())}
            disabled={isRefreshing || loadingArchived}
            className="text-[#667085] hover:text-[#1B2030] p-1.5 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh employees"
          >
            {isRefreshing || loadingArchived ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing || loadingArchived ? "Syncing..." : "Sync"}</span>
          </button>
        </div>
      </div>

      {/* 2. Filter Toolbar (Height 64, white, 1px border #E6E9F0, 4px radius) — Hidden when list has never had data */}
      {fetchStatus === "ready" && employees.length > 0 && (
        <div className="min-h-[64px] py-3 px-5 bg-white border border-[#E6E9F0] rounded-[4px] flex flex-wrap items-center justify-between gap-4 shadow-none">
          {/* Left cluster: "Filters" label + Selects */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <span className="text-[15px] font-semibold text-[#1B2030]">
              Filters
            </span>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              {/* Role Select Dropdown */}
              <div className="w-[170px] sm:w-[190px]">
                <Select
                  value={selectedRole}
                  onChange={setSelectedRole}
                  searchable={roles.length > 8}
                  options={roles.map((r) => ({
                    value: r,
                    label: r === "All" ? "Select Role" : r,
                  }))}
                  footerAction={
                    canManageOrg
                      ? {
                          label: "Manage Designations →",
                          onAction: () => router.push(HRM_ROUTES.designations),
                        }
                      : undefined
                  }
                />
              </div>

              {/* Department Select Dropdown */}
              <div className="w-[170px] sm:w-[190px]">
                <Select
                  value={selectedDept}
                  onChange={setSelectedDept}
                  searchable={departments.length > 8}
                  options={departments.map((d) => ({
                    value: d,
                    label: d === "All" ? "Department" : d,
                  }))}
                  footerAction={
                    canManageOrg
                      ? {
                          label: "Manage Departments →",
                          onAction: () => router.push(HRM_ROUTES.departments),
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>

          {/* Right cluster: Selection status + Delete + Add Employee */}
          <div className="flex items-center gap-3 sm:gap-4 ml-auto">
            {selectedCount > 0 && (
              <>
                <span className="text-[14px] font-normal text-[#667085] tabular-nums">
                  {selectedCount} Selected
                </span>

                {/* Trash Icon Button: 40x40 tinted purple box */}
                <button
                  type="button"
                  onClick={handleArchiveSelected}
                  className="w-[40px] h-[40px] rounded-[4px] bg-[#F3EEF9] text-[#7A2FB0] hover:bg-[#EAE0F5] transition-colors flex items-center justify-center border-none"
                  aria-label="Archive selected employees"
                >
                  <Trash2 size={18} />
                </button>
              </>
            )}

            {/* Primary CTA: "+ Add new Employee" */}
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="btn-cta gap-2"
            >
              <PlusCircle size={18} />
              <span>Add new Employee</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. Search Bar above Grid — Hidden when list has never had data */}
      {fetchStatus === "ready" && employees.length > 0 && (
        <div className="flex justify-end">
          <div className="relative w-full max-w-[280px]">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]"
            />
            <input
              type="text"
              placeholder="Search"
              value={gridSearch}
              onChange={(e) => setGridSearch(e.target.value)}
              className="w-full h-[44px] pl-10 pr-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[14px] font-normal text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#7A2FB0]"
            />
          </div>
        </div>
      )}

      <RefreshBar active={isRefreshing} />

      {/* 4. Archived View OR Active Employee Card Grid */}
      {showArchived ? (
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E6E9F0] flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#1B2030]">
              Archived Employees ({archivedEmployees.length})
            </h2>
          </div>
          {loadingArchived ? (
            <div className="p-8 text-center text-[13px] text-[#667085]">Loading archived employees...</div>
          ) : archivedEmployees.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#667085]">No archived employees.</div>
          ) : (
            <div className="divide-y divide-[#F0F2F6]">
              {archivedEmployees.map((emp) => (
                <div key={emp._id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[14px] font-semibold text-[#1B2030]">
                      {emp.fullName || `${emp.profile?.firstName || ""} ${emp.profile?.lastName || ""}`.trim() || emp.email}
                    </div>
                    <div className="text-[12px] text-[#667085]">
                      {emp.employeeCode || emp.enrollmentNumber || "—"} • {emp.department?.name || "General"} • Archived{" "}
                      {emp.deletedAt ? new Date(emp.deletedAt).toLocaleDateString("en-GB") : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreOne(emp._id)}
                    className="h-[34px] px-3 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FC] text-[12px] font-semibold text-[#7A2FB0] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>Restore</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : fetchStatus === "loading" ? (
        showSkeleton ? <SkeletonCardGrid cards={8} /> : null
      ) : fetchStatus === "error" ? (
        <ErrorState
          title="Couldn't load employees"
          message={fetchError}
          onRetry={fetchStaff}
        />
      ) : employees.length === 0 ? (
        /* Type A: First-run */
        <EmptyState
          variant="first-run"
          eyebrow="NO EMPLOYEES REGISTERED YET"
          title="Welcome to your Staff Directory"
          description="Register your first employee to track attendance punches, manage leave approvals, and process monthly payroll."
          action="Register your first employee"
          onAction={() => setIsAddModalOpen(true)}
          preview={
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5">
              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-[#EDE3F8] shrink-0 border border-[#E6E9F0]">
                  <img
                    src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"
                    alt="Alex Morgan"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h3 className="text-[16px] font-semibold text-[#1B2030] leading-tight">
                    Alex Morgan
                  </h3>
                  <div className="text-[12px] text-[#667085] mt-0.5">Senior Software Engineer</div>
                  <div className="text-[11px] font-mono text-[#7A2FB0] mt-0.5">EMP-1042 • Biometric: 1042</div>
                </div>
              </div>
              <div className="pt-3 border-t border-[#F0F2F6] flex items-center justify-between text-[12px] text-[#667085]">
                <span>Dept: <strong className="text-[#1B2030] font-medium">Engineering</strong></span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                  Active
                </span>
              </div>
            </div>
          }
        />
      ) : filteredEmployees.length > 0 ? (
        <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 transition-opacity duration-150 ${isRefreshing ? "opacity-60" : "opacity-100"}`}>
          {filteredEmployees.map((employee) => (
            <EmployeeCard
              key={employee.id}
              employee={employee}
              onToggleSelect={handleToggleSelect}
              onArchive={handleArchiveSingle}
              onViewProfile={handleViewProfile}
            />
          ))}
        </div>
      ) : (
        /* Type B: No results */
        <EmptyState
          variant="no-results"
          filterQuery={gridSearch || globalSearch}
          filterDetails={[
            selectedRole !== "All" && `Role: ${selectedRole}`,
            selectedDept !== "All" && `Department: ${selectedDept}`
          ].filter(Boolean).join(" • ")}
          onClearFilters={() => {
            setGridSearch("");
            setSelectedRole("All");
            setSelectedDept("All");
          }}
        />
      )}

      {/* Add Employee Modal */}
      <AddEmployeeModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setPrefillPin("");
        }}
        onAdd={handleAddEmployee}
        initialBiometricId={prefillPin}
      />

      {/* Undo Toast */}
      <UndoToast
        count={undoToastInfo.count}
        onUndo={handleUndoArchive}
        onClose={() => {
          if (undoToastInfo.timerId) clearTimeout(undoToastInfo.timerId);
          setUndoToastInfo({ count: 0, timerId: null });
          setArchivedList([]);
        }}
      />
    </div>
  );
}
