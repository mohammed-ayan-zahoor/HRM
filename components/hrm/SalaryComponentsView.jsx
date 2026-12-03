"use client";

import React, { useState, useEffect } from "react";
import { PlusCircle, X, Trash2, RefreshCw } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useEntityOptions } from "@/hooks/useEntityOptions";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

export default function SalaryComponentsView() {
  const toast = useToast();
  const confirm = useConfirm();
  const [components, setComponents] = useState([]);
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { options: deptOptions } = useEntityOptions("department");
  const initialForm = {
    name: "",
    type: "Earning",
    calculation: "Fixed Amount",
    percentageBasis: "basic",
    val: "1000",
    recurrence: "recurring",
    isTaxable: true,
    proratable: true,
    includeInPFWage: false,
    includeInESIWage: false,
    appliesToScope: "all",
    departmentId: "",
    effectiveFrom: "",
    effectiveTo: "",
  };
  const [formData, setFormData] = useState(initialForm);

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchComponents,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/salary-components", { signal });
    if (!res.ok) throw new Error("Failed to load salary components");
    const data = await res.json();
    const list = (data.salaryComponents || []).map((c) => ({
      id: c._id,
      name: c.name,
      type: c.type === "earning" ? "Earning" : "Deduction",
      calculation: c.calculationType === "percentage" ? `Percentage (${c.defaultValue}%)` : "Fixed Amount",
      val: c.calculationType === "percentage" ? `${c.defaultValue}% of ${c.percentageBasis || "basic"}` : `₹${c.defaultValue?.toLocaleString()}`,
      status: c.isActive !== false ? "Active" : "Inactive",
    }));
    setComponents(list);
    return list;
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    await runSaveLocked(async () => {
      try {
        const isPercent = formData.calculation.includes("Percentage");
        const res = await fetch("/api/v1/hr/salary-components", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name.trim(),
            type: formData.type.toLowerCase(),
            calculationType: isPercent ? "percentage" : "flat",
            percentageBasis: isPercent ? formData.percentageBasis : "basic",
            defaultValue: parseFloat(formData.val.replace(/[^0-9.]/g, "")) || 0,
            recurrence: formData.recurrence,
            isTaxable: formData.isTaxable,
            proratable: formData.proratable,
            includeInPFWage: formData.includeInPFWage,
            includeInESIWage: formData.includeInESIWage,
            appliesTo: {
              scope: formData.appliesToScope,
              departmentIds:
                formData.appliesToScope === "department" && formData.departmentId
                  ? [formData.departmentId]
                  : [],
              employeeIds: [],
            },
            effectiveFrom: formData.effectiveFrom || null,
            effectiveTo: formData.effectiveTo || null,
          }),
        });

        if (res.ok) {
          setIsModalOpen(false);
          setFormData(initialForm);
          toast.success("Salary component created");
          await fetchComponents();
        } else {
          const data = await res.json();
          toast.error(data.error || "Failed to create component");
        }
      } catch (err) {
        console.error("Create component error:", err);
        toast.error("Failed to create component");
      }
    });
  };

  const handleDelete = async (id) => {
    await confirm({
      title: "Delete Salary Component?",
      message: "Are you sure you want to delete this salary component?",
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/hr/salary-components/${id}`, { method: "DELETE" });
          if (res.ok) {
            setComponents((prev) => prev.filter((c) => c.id !== id));
            toast.success("Salary component deleted");
          } else {
            toast.error("Failed to delete component");
          }
        } catch (err) {
          console.error("Delete component error:", err);
          toast.error("Failed to delete component");
        }
      },
    });
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Salary Components (Earnings & Deductions)
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Rules, allowances, statutory deductions, and calculation formulas used in payroll runs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchComponents}
            disabled={isRefreshing}
            className="text-[#667085] hover:text-[#1B2030] p-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh components"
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
            <span>Add Component</span>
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
        <ErrorState title="Couldn't load salary components" message={fetchError} onRetry={fetchComponents} />
      ) : components.length === 0 ? (
        /* Type A: First-run */
        <EmptyState
          variant="first-run"
          eyebrow="NO SALARY COMPONENTS YET"
          title="No salary components yet"
          description="Set up recurring earnings like Basic, HRA, and deductions like PF or Professional Tax for automated payroll calculation."
          action="Add your first component"
          onAction={() => setIsModalOpen(true)}
          preview={
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                <tr>
                  <th className="py-2 px-3 font-medium">Component Name</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Calculation Rule</th>
                  <th className="py-2 px-3 font-medium">Default</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white">
                  <td className="py-2.5 px-3 font-semibold text-[#1B2030]">House Rent Allowance (HRA)</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                      Earning
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[#4F586D]">Percentage of Basic</td>
                  <td className="py-2.5 px-3 tabular-nums text-[#1B2030] font-medium">40%</td>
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
                <th className="py-2.5 px-4 font-medium">Component Name</th>
                <th className="py-2.5 px-4 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium">Calculation Rule</th>
                <th className="py-2.5 px-4 font-medium">Default Value</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F2F6]">
              {components.map((c) => (
                <tr key={c.id} className="hover:bg-[#F9FAFB]">
                  <td className="py-3 px-4 font-semibold text-[#1B2030]">{c.name}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        c.type === "Earning"
                          ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                          : "bg-[#EF4444]/10 text-[#EF4444]"
                      }`}
                    >
                      {c.type}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#4F586D]">{c.calculation}</td>
                  <td className="py-3 px-4 tabular-nums text-[#1B2030] font-medium">{c.val}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#3F7D1F]/10 text-[#3F7D1F]">
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => handleDelete(c.id)}
                      className="text-[#667085] hover:text-[#EF4444] p-1 transition-colors"
                      title="Delete Component"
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
              <h3 className="text-[16px] font-semibold text-[#1B2030]">Add Salary Component</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#667085] hover:text-[#1B2030]">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">Component Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Travel Allowance"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Type"
                  value={formData.type}
                  onChange={(val) => setFormData({ ...formData, type: val })}
                  options={[
                    { value: "Earning", label: "Earning", dot: "#3F7D1F" },
                    { value: "Deduction", label: "Deduction", dot: "#EF4444" },
                  ]}
                />
                <Select
                  label="Calculation"
                  value={formData.calculation}
                  onChange={(val) => setFormData({ ...formData, calculation: val })}
                  options={[
                    { value: "Fixed Amount", label: "Fixed Amount" },
                    { value: "Percentage", label: "Percentage" },
                  ]}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">Default Amount / %</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2000 or 15"
                  value={formData.val}
                  onChange={(e) => setFormData({ ...formData, val: e.target.value })}
                  className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {formData.calculation === "Percentage" && (
                  <Select
                    label="% Basis"
                    value={formData.percentageBasis}
                    onChange={(val) => setFormData({ ...formData, percentageBasis: val })}
                    options={[
                      { value: "basic", label: "Basic Salary" },
                      { value: "gross", label: "Gross Salary" },
                    ]}
                  />
                )}
                <Select
                  label="Recurrence"
                  value={formData.recurrence}
                  onChange={(val) => setFormData({ ...formData, recurrence: val })}
                  options={[
                    { value: "recurring", label: "Recurring" },
                    { value: "variable", label: "Variable" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Applies To"
                  value={formData.appliesToScope}
                  onChange={(val) => setFormData({ ...formData, appliesToScope: val })}
                  options={[
                    { value: "all", label: "All Employees" },
                    { value: "department", label: "Department" },
                  ]}
                />
                {formData.appliesToScope === "department" && (
                  <Select
                    label="Department"
                    value={formData.departmentId}
                    onChange={(val) => setFormData({ ...formData, departmentId: val })}
                    options={deptOptions}
                    placeholder="Select department"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Effective From</label>
                  <input
                    type="date"
                    value={formData.effectiveFrom}
                    onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Effective To</label>
                  <input
                    type="date"
                    value={formData.effectiveTo}
                    onChange={(e) => setFormData({ ...formData, effectiveTo: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[12px] text-[#566077]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isTaxable}
                    onChange={(e) => setFormData({ ...formData, isTaxable: e.target.checked })}
                  />
                  Taxable
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.proratable}
                    onChange={(e) => setFormData({ ...formData, proratable: e.target.checked })}
                  />
                  Proratable (LOP)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.includeInPFWage}
                    onChange={(e) => setFormData({ ...formData, includeInPFWage: e.target.checked })}
                  />
                  Include in PF Wage
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.includeInESIWage}
                    onChange={(e) => setFormData({ ...formData, includeInESIWage: e.target.checked })}
                  />
                  Include in ESI Wage
                </label>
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
                  <span>{isSaving ? "Saving..." : "Save Component"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
