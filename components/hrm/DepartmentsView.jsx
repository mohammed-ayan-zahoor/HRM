"use client";

import React, { useState, useEffect } from "react";
import { PlusCircle, Search, Edit3, Trash2, Clock, X, Building2, RefreshCw } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonCardGrid, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

export default function DepartmentsView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [departments, setDepartments] = useState([]);
  const [deletingId, setDeletingId] = useState(null);
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    shiftStart: "09:00",
    shiftEnd: "18:00",
    graceMins: 15,
  });

  const openAddModal = () => {
    setEditingId(null);
    setFormData({
      name: "",
      code: "",
      shiftStart: "09:00",
      shiftEnd: "18:00",
      graceMins: 15,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (dept) => {
    setEditingId(dept.id);
    setFormData({
      name: dept.name || "",
      code: dept.code || "",
      shiftStart: dept.shiftStart || "09:00",
      shiftEnd: dept.shiftEnd || "18:00",
      graceMins: dept.graceMins ?? 15,
    });
    setIsModalOpen(true);
  };

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchDepartments,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/departments", { signal });
    if (!res.ok) throw new Error("Failed to fetch departments");
    const data = await res.json();
    const list = (data.departments || []).map((d) => ({
      id: d._id,
      name: d.name,
      code: d.code,
      shiftStart: d.shiftTimings?.startTime || d.shiftTimings?.shiftStart || "09:00",
      shiftEnd: d.shiftTimings?.endTime || d.shiftTimings?.shiftEnd || "18:00",
      graceMins: d.shiftTimings?.checkInGraceMins || 15,
      employeeCount: d.facultyCount || 0,
      head: d.hod ? `${d.hod.profile?.firstName || ""} ${d.hod.profile?.lastName || ""}`.trim() : "Unassigned",
      status: d.isActive !== false ? "Active" : "Inactive",
    }));
    setDepartments(list);
    return list;
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim()) return;

    await runSaveLocked(async () => {
      try {
        const url = editingId ? `/api/v1/departments/${editingId}` : "/api/v1/departments";
        const method = editingId ? "PUT" : "POST";
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name.trim(),
            code: formData.code.trim().toUpperCase(),
            shiftTimings: {
              useCustomShift: true,
              shiftStart: formData.shiftStart,
              shiftEnd: formData.shiftEnd,
              checkInGraceMins: Number(formData.graceMins) || 15,
            },
          }),
        });

        if (res.ok) {
          setIsModalOpen(false);
          setEditingId(null);
          setFormData({
            name: "",
            code: "",
            shiftStart: "09:00",
            shiftEnd: "18:00",
            graceMins: 15,
          });
          toast.success(editingId ? "Department updated" : "Department created");
          await fetchDepartments();
        } else {
          const data = await res.json();
          toast.error(data.error || "Failed to save department");
        }
      } catch (err) {
        console.error("Error saving department:", err);
        toast.error("Failed to create department");
      }
    });
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: "Remove Department?",
      message: "Are you sure you want to remove this department?",
      confirmText: "Remove",
      type: "danger",
      onConfirm: async () => {
        setDeletingId(id);
        try {
          const res = await fetch(`/api/v1/departments/${id}`, { method: "DELETE" });
          if (res.ok) {
            setDepartments((prev) => prev.filter((d) => d.id !== id));
            toast.success("Department removed");
          } else {
            toast.error("Failed to delete department");
          }
        } catch (err) {
          console.error("Delete department error:", err);
          toast.error("Failed to delete department");
        } finally {
          setDeletingId(null);
        }
      },
    });
    return ok;
  };

  const filtered = departments.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q);
  });

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Departments & Shifts
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Configure organizational divisions, department codes, and standard working shifts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchDepartments}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh departments"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="btn-cta gap-2"
          >
            <PlusCircle size={16} />
            <span>Add Department</span>
          </button>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {/* Search Toolbar — Hidden when list has never had data */}
      {fetchStatus === "ready" && departments.length > 0 && (
        <div className="h-[56px] px-4 bg-white border border-[#E6E9F0] rounded-[4px] flex items-center justify-between">
          <div className="text-[13px] font-medium text-[#1B2030]">
            Total: <strong className="tabular-nums">{departments.length}</strong> Departments
          </div>
          <div className="relative w-[260px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              placeholder="Search department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[36px] pl-9 pr-3 text-[13px] bg-[#F7F8FB] border border-[#E6E9F0] rounded-[4px] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>
        </div>
      )}

      {/* Grid of Department Cards or Empty States */}
      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <SkeletonCardGrid cards={6} colsClass="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load departments" message={fetchError} onRetry={fetchDepartments} />
      ) : departments.length === 0 ? (
        /* Type A: First-run */
        <EmptyState
          variant="first-run"
          eyebrow="NO DEPARTMENTS YET"
          title="No departments yet"
          description="Departments hold your standard shifts and organise employees into teams. Add one before assigning staff."
          action="Add your first department"
          onAction={() => setIsModalOpen(true)}
          preview={
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[6px] bg-[#EDE3F8] text-[#7A2FB0] flex items-center justify-center font-bold text-[14px]">
                      ENG
                    </div>
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#1B2030] leading-tight">
                        Engineering
                      </h3>
                      <span className="text-[11px] text-[#667085]">Code: ENG</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#F7F8FB] rounded-[4px] p-3 space-y-1.5 text-[12px] my-3">
                  <div className="flex justify-between text-[#566077]">
                    <span className="flex items-center gap-1.5">
                      <Clock size={13} className="text-[#7A2FB0]" />
                      <span>Shift Hours:</span>
                    </span>
                    <strong className="text-[#1B2030] tabular-nums">09:30 – 18:30</strong>
                  </div>
                  <div className="flex justify-between text-[#566077]">
                    <span>Grace Period:</span>
                    <span className="text-[#1B2030] tabular-nums">15 mins</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F0F2F6] flex items-center justify-between text-[12px] text-[#667085]">
                <span>Status: <strong className="text-[#3F7D1F] font-medium">Active</strong></span>
              </div>
            </div>
          }
        />
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((dept) => (
            <div
              key={dept.id}
              className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-[6px] bg-[#EDE3F8] text-[#7A2FB0] flex items-center justify-center font-bold text-[14px]">
                      {dept.code}
                    </div>
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#1B2030] leading-tight">
                        {dept.name}
                      </h3>
                      <span className="text-[11px] text-[#667085]">Code: {dept.code}</span>
                    </div>
                  </div>
          <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(dept)}
                      className="text-[#667085] hover:text-[#7A2FB0] p-1 transition-colors cursor-pointer"
                      title="Edit Department"
                      aria-label={`Edit ${dept.name}`}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(dept.id)}
                      className="text-[#667085] hover:text-[#EF4444] p-1 transition-colors cursor-pointer"
                      title="Delete Department"
                      aria-label={`Delete ${dept.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="bg-[#F7F8FB] rounded-[4px] p-3 space-y-1.5 text-[12px] my-3">
                  <div className="flex justify-between text-[#566077]">
                    <span className="flex items-center gap-1.5">
                      <Clock size={13} className="text-[#7A2FB0]" />
                      <span>Shift Hours:</span>
                    </span>
                    <strong className="text-[#1B2030] tabular-nums">
                      {dept.shiftStart} – {dept.shiftEnd}
                    </strong>
                  </div>
                  <div className="flex justify-between text-[#566077]">
                    <span>Grace Period:</span>
                    <span className="text-[#1B2030] tabular-nums">{dept.graceMins} mins</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F0F2F6] flex items-center justify-between text-[12px] text-[#667085]">
                <span>Status: <strong className="text-[#3F7D1F] font-medium">{dept.status}</strong></span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Type B: No results */
        <EmptyState
          variant="no-results"
          filterQuery={searchQuery}
          onClearFilters={() => setSearchQuery("")}
        />
      )}

      {/* Add / Edit Department Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Edit Department" : "Add New Department"}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-[460px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px_rgba(27,32,48,0.12)] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">
                {editingId ? "Edit Department" : "Add New Department"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="text-[#667085] hover:text-[#1B2030] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">
                  Department Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mobile Engineering"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">
                  Department Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MOB"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] uppercase focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Shift Start</label>
                  <input
                    type="time"
                    value={formData.shiftStart}
                    onChange={(e) => setFormData({ ...formData, shiftStart: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Shift End</label>
                  <input
                    type="time"
                    value={formData.shiftEnd}
                    onChange={(e) => setFormData({ ...formData, shiftEnd: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">Check-in Grace (mins)</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={formData.graceMins}
                  onChange={(e) => setFormData({ ...formData, graceMins: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[13px] text-[#667085] hover:bg-[#F3F4F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-cta h-[38px] px-5 gap-2 disabled:opacity-70"
                >
                  {isSaving && <Spinner size="xs" className="text-white" />}
                  <span>{isSaving ? "Saving..." : "Save Department"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
