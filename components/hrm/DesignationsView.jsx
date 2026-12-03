"use client";

import React, { useState, useEffect } from "react";
import { PlusCircle, X, Trash2, RefreshCw, Pencil } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useEntityOptions } from "@/hooks/useEntityOptions";

export default function DesignationsView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [designations, setDesignations] = useState([]);
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ title: "", department: "", level: "Mid" });

  const {
    options: deptOptions,
    status: deptStatus,
    refetch: refetchDepts,
    emptyState: deptEmptyState,
  } = useEntityOptions("department", {
    enabled: isModalOpen,
    valueKey: "name",
    isDirty: () => Boolean(formData.title.trim()),
    onNavigate: () => setIsModalOpen(false),
  });

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchDesignations,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/designations", { signal });
    if (!res.ok) throw new Error("Failed to load designations");
    const data = await res.json();
    const list = (data.designations || []).map((d) => ({
      id: d._id,
      title: d.name,
      department: d.description || "General",
      level: "Standard",
      status: d.isActive !== false ? "Active" : "Inactive",
    }));
    setDesignations(list);
    return list;
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setFormData({ title: "", department: "", level: "Mid" });
    setIsModalOpen(true);
  };

  const openEditModal = (d) => {
    setEditingId(d.id);
    const deptName = d.department && d.department !== "General" ? d.department.split(" • ")[0] : "";
    setFormData({ title: d.title, department: deptName, level: "Mid" });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    await runSaveLocked(async () => {
      try {
        const url = editingId ? `/api/v1/hr/designations/${editingId}` : "/api/v1/hr/designations";
        const method = editingId ? "PATCH" : "POST";
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.title.trim(),
            department: formData.department,
            level: formData.level,
          }),
        });

        if (res.ok) {
          setIsModalOpen(false);
          setEditingId(null);
          setFormData({ title: "", department: "", level: "Mid" });
          toast.success(editingId ? "Designation updated" : "Designation created");
          await fetchDesignations();
        } else {
          const data = await res.json();
          toast.error(data.error || "Failed to save designation");
        }
      } catch (err) {
        console.error("Save designation error:", err);
        toast.error("Failed to save designation");
      }
    });
  };

  const handleDelete = async (id) => {
    await confirm({
      title: "Delete Designation?",
      message: "Are you sure you want to delete this designation?",
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/hr/designations/${id}`, { method: "DELETE" });
          if (res.ok) {
            setDesignations((prev) => prev.filter((d) => d.id !== id));
            toast.success("Designation deleted");
          } else {
            const data = await res.json();
            toast.error(data.error || "Failed to delete designation");
          }
        } catch (err) {
          console.error("Delete designation error:", err);
          toast.error("Failed to delete designation");
        }
      },
    });
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Designations Master
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Standard job titles, role seniority levels, and department associations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchDesignations}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh designations"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-cta h-[40px] px-5 gap-2"
          >
            <PlusCircle size={16} />
            <span>Add Designation</span>
          </button>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <tbody>
                <SkeletonTableRows rows={4} cols={4} withAvatar={false} />
              </tbody>
            </table>
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load designations" message={fetchError} onRetry={fetchDesignations} />
      ) : designations.length === 0 ? (
        /* Type A: First-run */
        <EmptyState
          variant="first-run"
          eyebrow="NO DESIGNATIONS YET"
          title="No designations yet"
          description="Job titles like QA Lead or Frontend Engineer that you assign to employees."
          action="Add your first designation"
          onAction={() => setIsModalOpen(true)}
          preview={
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                <tr>
                  <th className="py-2 px-3 font-medium">Designation Title</th>
                  <th className="py-2 px-3 font-medium">Department / Level</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="py-2.5 px-3 font-semibold text-[#1B2030]">Frontend Engineer</td>
                  <td className="py-2.5 px-3 text-[#4F586D]">Engineering • Mid</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                      Active
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          }
        />
      ) : (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Designation Title</th>
                <th className="py-2.5 px-4 font-medium">Department / Level</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F6]">
              {designations.map((d) => (
                <tr key={d.id} className="hover:bg-[#F9FAFB]">
                  <td className="py-3 px-4 font-semibold text-[#1B2030]">{d.title}</td>
                  <td className="py-3 px-4 text-[#4F586D]">{d.department}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                      {d.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1">
                    <button
                      onClick={() => openEditModal(d)}
                      className="text-[#667085] hover:text-[#7A2FB0] p-1 transition-colors"
                      title="Edit Designation"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(d.id)}
                      className="text-[#667085] hover:text-[#EF4444] p-1 transition-colors"
                      title="Delete Designation"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[420px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">
                {editingId ? "Edit Designation" : "Add Designation"}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Backend Engineer"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div>
                <Select
                  label="Department"
                  value={formData.department}
                  onChange={(val) => setFormData({ ...formData, department: val })}
                  placeholder="Select department (optional)"
                  status={deptStatus}
                  onRetry={refetchDepts}
                  emptyState={deptEmptyState}
                  searchable={true}
                  options={deptOptions}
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
                  <span>{isSaving ? "Saving..." : "Save Designation"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
