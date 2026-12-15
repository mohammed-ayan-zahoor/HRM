"use client";

import React, { useState, useEffect } from "react";
import { PlusCircle, X, Trash2, RefreshCw } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

export default function LeaveTypesView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    quota: 12,
    carryForward: "None",
    paid: "Paid",
    genderRestriction: "all",
    minAge: "",
    maxAge: "",
    monthlyLimit: "",
  });

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchLeaveTypes,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/leave-types", { signal });
    if (!res.ok) throw new Error("Failed to load leave types");
    const data = await res.json();
    const list = (data.leaveTypes || []).map((lt) => ({
      id: lt._id,
      name: lt.name,
      code: lt.code,
      quota: lt.maxDaysPerYear ?? lt.defaultDaysPerYear ?? 12,
      carryForward: lt.allowCarryForward || lt.code === "EL" ? "Allowed" : "None",
      paid: lt.isPaid !== undefined ? (lt.isPaid ? "Paid" : "Unpaid") : (lt.code === "LWP" ? "Unpaid" : "Paid"),
      status: lt.isActive !== false ? "Active" : "Inactive",
    }));
    setLeaveTypes(list);
    return list;
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    await runSaveLocked(async () => {
      try {
        const res = await fetch("/api/v1/hr/leave-types", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name.trim(),
            code: (formData.code || formData.name.substring(0, 3)).toUpperCase(),
            quota: Number(formData.quota) || 12,
            isPaid: formData.paid === "Paid",
            allowCarryForward: formData.carryForward !== "None",
            genderRestriction: formData.genderRestriction || "all",
            minAge: formData.minAge !== "" ? Number(formData.minAge) : null,
            maxAge: formData.maxAge !== "" ? Number(formData.maxAge) : null,
            monthlyLimit: formData.monthlyLimit !== "" ? Number(formData.monthlyLimit) : null,
          }),
        });

        if (res.ok) {
          setIsModalOpen(false);
          setFormData({ name: "", code: "", quota: 12, carryForward: "None", paid: "Paid" });
          toast.success("Leave type created");
          await fetchLeaveTypes();
        } else {
          const data = await res.json();
          toast.error(data.error || "Failed to create leave type");
        }
      } catch (err) {
        console.error("Create leave type error:", err);
        toast.error("Failed to create leave type");
      }
    });
  };

  const handleDelete = async (id) => {
    await confirm({
      title: "Delete Leave Type?",
      message: "Are you sure you want to delete this leave type?",
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/hr/leave-types/${id}`, { method: "DELETE" });
          if (res.ok) {
            setLeaveTypes((prev) => prev.filter((lt) => lt.id !== id));
            toast.success("Leave type deleted");
          } else {
            toast.error("Failed to delete leave type");
          }
        } catch (err) {
          console.error("Delete leave type error:", err);
          toast.error("Failed to delete leave type");
        }
      },
    });
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Leave Types & Policies
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Annual leave allowances, carry-forward quotas, and paid/unpaid status.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchLeaveTypes}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh leave types"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="btn-cta h-[40px] px-5 gap-2"
          >
            <PlusCircle size={16} />
            <span>Add Leave Type</span>
          </button>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <tbody>
                <SkeletonTableRows rows={4} cols={5} withAvatar={false} />
              </tbody>
            </table>
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load leave types" message={fetchError} onRetry={fetchLeaveTypes} />
      ) : leaveTypes.length === 0 ? (
        /* Type A: First-run */
        <EmptyState
          variant="first-run"
          eyebrow="NO LEAVE TYPES YET"
          title="No leave types yet"
          description="Define leave quotas such as Casual Leave, Sick Leave, or Maternity Leave before employees apply."
          action="Add your first leave type"
          onAction={() => setIsModalOpen(true)}
          preview={
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                <tr>
                  <th className="py-2 px-3 font-medium">Leave Policy Name</th>
                  <th className="py-2 px-3 font-medium">Code</th>
                  <th className="py-2 px-3 font-medium">Annual Quota</th>
                  <th className="py-2 px-3 font-medium">Payment</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="py-2.5 px-3 font-semibold text-[#1B2030]">Casual Leave</td>
                  <td className="py-2.5 px-3 font-mono text-[12px] text-[#4F586D]">CL</td>
                  <td className="py-2.5 px-3 tabular-nums text-[#1B2030] font-medium">12 Days</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                      Paid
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
                <th className="py-2.5 px-4 font-medium">Leave Policy Name</th>
                <th className="py-2.5 px-4 font-medium">Code</th>
                <th className="py-2.5 px-4 font-medium">Annual Quota</th>
                <th className="py-2.5 px-4 font-medium">Carry Forward</th>
                <th className="py-2.5 px-4 font-medium">Payment Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F6]">
              {leaveTypes.map((lt) => (
                <tr key={lt.id} className="hover:bg-[#F9FAFB]">
                  <td className="py-3 px-4 font-semibold text-[#1B2030]">{lt.name}</td>
                  <td className="py-3 px-4 font-mono text-[12px] text-[#4F586D]">{lt.code}</td>
                  <td className="py-3 px-4 tabular-nums text-[#1B2030] font-medium">{lt.quota} Days</td>
                  <td className="py-3 px-4 text-[#4F586D]">{lt.carryForward}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        lt.paid === "Paid"
                          ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                          : "bg-[#667085]/10 text-[#667085]"
                      }`}
                    >
                      {lt.paid}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleDelete(lt.id)}
                      className="text-[#667085] hover:text-[#EF4444] p-1 transition-colors"
                      title="Delete Leave Type"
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
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Add Leave Type</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              <div className="flex items-center justify-between bg-[#FAF5FF] border border-[#E9D5FF] rounded-[4px] px-3 py-2">
                <span className="text-[11px] text-[#6B21A8]">Quick preset: Karnataka Menstrual Leave (Female, 18–52, 1/mo)</span>
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      name: "Menstrual Leave",
                      code: "ML",
                      quota: 12,
                      carryForward: "None",
                      paid: "Paid",
                      genderRestriction: "female",
                      minAge: "18",
                      maxAge: "52",
                      monthlyLimit: "1",
                    })
                  }
                  className="text-[11px] font-semibold text-[#7A2FB0] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Apply Preset
                </button>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">Leave Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Parental Leave"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Code</label>
                  <input
                    type="text"
                    placeholder="e.g. PAR"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] uppercase focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Annual Days</label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={formData.quota}
                    onChange={(e) => setFormData({ ...formData, quota: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Payment"
                  value={formData.paid}
                  onChange={(val) => setFormData({ ...formData, paid: val })}
                  options={[
                    { value: "Paid", label: "Paid", dot: "#3F7D1F" },
                    { value: "Unpaid", label: "Unpaid", dot: "#D97706" },
                  ]}
                />
                <Select
                  label="Carry Forward"
                  value={formData.carryForward}
                  onChange={(val) => setFormData({ ...formData, carryForward: val })}
                  options={[
                    { value: "None", label: "None" },
                    { value: "Allowed", label: "Allowed", dot: "#7A2FB0" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Gender</label>
                  <select
                    value={formData.genderRestriction}
                    onChange={(e) => setFormData({ ...formData, genderRestriction: e.target.value })}
                    className="w-full h-[38px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#1B2030]"
                  >
                    <option value="all">All</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Min Age</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={formData.minAge}
                    onChange={(e) => setFormData({ ...formData, minAge: e.target.value })}
                    className="w-full h-[38px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Max Age</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={formData.maxAge}
                    onChange={(e) => setFormData({ ...formData, maxAge: e.target.value })}
                    className="w-full h-[38px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Monthly Limit</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="None"
                    value={formData.monthlyLimit}
                    onChange={(e) => setFormData({ ...formData, monthlyLimit: e.target.value })}
                    className="w-full h-[38px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px]"
                  />
                </div>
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
                  <span>{isSaving ? "Saving..." : "Save Leave Type"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
