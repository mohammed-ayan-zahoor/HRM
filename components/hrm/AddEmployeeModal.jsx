"use client";

import React, { useState, useEffect } from "react";
import { X, Plus, Camera } from "lucide-react";
import Select from "@/components/ui/Select";
import DatePicker from "@/components/ui/DatePicker";
import Spinner from "@/components/shared/Spinner";
import { useEntityOptions } from "@/hooks/useEntityOptions";
import { useSubmitLock } from "@/hooks/useFetchStatus";

export default function AddEmployeeModal({ isOpen, onClose, onAdd, initialBiometricId = "" }) {
  const getTodayIST = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  const initialForm = {
    name: "",
    role: "",
    department: "",
    dateHired: getTodayIST(),
    biometricId: initialBiometricId || "",
    basicSalary: "",
    email: "",
    phone: "",
    avatar: "",
    dob: "",
    gender: "",
    bloodGroup: "",
    employmentType: "full_time",
    workLocation: "",
    panNumber: "",
    uanNumber: "",
    esiNumber: "",
    overtimeEligible: true,
    overtimeExemptReason: "",
  };

  const [formData, setFormData] = useState(initialForm);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [designations, setDesignations] = useState([]);
  const [isSubmitting, runLockedSubmit] = useSubmitLock();

  const {
    options: deptOptions,
    status: deptStatus,
    refetch: refetchDepts,
    emptyState: deptEmptyState,
  } = useEntityOptions("department", {
    enabled: isOpen,
    isDirty: () =>
      Boolean(
        formData.name.trim() ||
          formData.role.trim() ||
          formData.email.trim() ||
          formData.phone.trim() ||
          formData.biometricId.trim()
      ),
    onNavigate: onClose,
  });

  useEffect(() => {
    if (initialBiometricId) {
      setFormData((prev) => ({ ...prev, biometricId: initialBiometricId }));
    }
  }, [initialBiometricId]);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/v1/hr/designations")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setDesignations(d.designations || []);
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) return;

    await runLockedSubmit(async () => {
      await onAdd({
        ...formData,
        department: formData.department || undefined,
        designation: formData.role,
        biometricId: formData.biometricId ? formData.biometricId.trim() : undefined,
        basicSalary:
          formData.basicSalary !== "" ? Number(formData.basicSalary) : undefined,
        avatarFile,
      });
      setFormData(initialForm);
      setAvatarFile(null);
      setAvatarPreview("");
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
      <div
        className="w-full max-w-[500px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px_rgba(27,32,48,0.12)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="h-[56px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-[#1B2030]">
            Add New Employee
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#667085] hover:text-[#1B2030] rounded-[4px] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Optional Photo Upload (illustration used as fallback) */}
          <div className="flex items-center gap-4 pb-2 border-b border-[#F0F2F6]">
            <div className="relative w-14 h-14 shrink-0">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Preview"
                  className="w-14 h-14 rounded-full object-cover border border-[#E6E9F0]"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#EDE3F8] text-[#7A2FB0] flex items-center justify-center border border-[#E6E9F0]">
                  <Camera size={20} />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <label
                htmlFor="add-emp-avatar"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#D5DAE5] text-[12px] font-medium text-[#1B2030] hover:bg-[#F7F8FB] cursor-pointer"
              >
                <Camera size={13} />
                <span>{avatarFile ? "Change Photo" : "Upload Photo (Optional)"}</span>
              </label>
              <input
                id="add-emp-avatar"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
                    return;
                  }
                  setAvatarFile(file);
                  setAvatarPreview(URL.createObjectURL(file));
                }}
                className="hidden"
              />
              <p className="text-[11px] text-[#667085] mt-1">
                JPG, PNG, or WEBP up to 2 MB. Illustration used if skipped.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Nahid Hasan"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Role / Job Title *
              </label>
              <input
                type="text"
                required
                list="designations-list"
                placeholder={designations.length > 0 ? "Select or type a role" : "e.g. QA Engineer"}
                value={formData.role}
                onChange={(e) =>
                  setFormData({ ...formData, role: e.target.value })
                }
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
              {designations.length > 0 && (
                <datalist id="designations-list">
                  {designations.map((d) => (
                    <option key={d._id} value={d.name} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <Select
                label="Department"
                value={formData.department}
                onChange={(val) =>
                  setFormData({ ...formData, department: val })
                }
                placeholder="Select department"
                status={deptStatus}
                onRetry={refetchDepts}
                emptyState={deptEmptyState}
                searchable={true}
                options={deptOptions}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Work Email *
              </label>
              <input
                type="email"
                required
                placeholder="e.g. employee@hrm.local"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <DatePicker
              label="Date Hired"
              value={formData.dateHired}
              onChange={(val) =>
                setFormData({ ...formData, dateHired: val })
              }
            />

            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Biometric PIN / Machine User ID
              </label>
              <input
                type="text"
                placeholder="e.g. 1042"
                value={formData.biometricId}
                onChange={(e) =>
                  setFormData({ ...formData, biometricId: e.target.value })
                }
                className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Base Salary (₹)
              </label>
              <input
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="Optional (e.g. 45000)"
                value={formData.basicSalary}
                onChange={(e) =>
                  setFormData({ ...formData, basicSalary: e.target.value })
                }
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
            <Select
              label="Employment Type"
              value={formData.employmentType}
              onChange={(val) => setFormData({ ...formData, employmentType: val })}
              options={[
                { value: "full_time", label: "Full Time" },
                { value: "part_time", label: "Part Time" },
                { value: "contract", label: "Contract" },
                { value: "intern", label: "Intern" },
              ]}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">DOB</label>
              <input
                type="date"
                value={formData.dob}
                onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                className="w-full h-[40px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
            <Select
              label="Gender"
              value={formData.gender}
              onChange={(val) => setFormData({ ...formData, gender: val })}
              placeholder="Select"
              options={[
                { value: "Male", label: "Male" },
                { value: "Female", label: "Female" },
                { value: "Other", label: "Other" },
              ]}
            />
            <Select
              label="Blood Group"
              value={formData.bloodGroup}
              onChange={(val) => setFormData({ ...formData, bloodGroup: val })}
              placeholder="Select"
              options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => ({
                value: bg,
                label: bg,
              }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">Work Location</label>
              <input
                type="text"
                placeholder="e.g. Bengaluru HQ"
                value={formData.workLocation}
                onChange={(e) => setFormData({ ...formData, workLocation: e.target.value })}
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">PAN Number</label>
              <input
                type="text"
                placeholder="ABCDE1234F"
                value={formData.panNumber}
                onChange={(e) => setFormData({ ...formData, panNumber: e.target.value.toUpperCase() })}
                className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">UAN Number (12 digits)</label>
              <input
                type="text"
                placeholder="100123456789"
                value={formData.uanNumber}
                onChange={(e) => setFormData({ ...formData, uanNumber: e.target.value })}
                className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">ESI Number (17 digits)</label>
              <input
                type="text"
                placeholder="17-digit ESI IP number"
                value={formData.esiNumber}
                onChange={(e) => setFormData({ ...formData, esiNumber: e.target.value })}
                className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 text-[12px] font-medium text-[#566077] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(formData.overtimeEligible)}
                onChange={(e) => setFormData({ ...formData, overtimeEligible: e.target.checked })}
                className="rounded border-[#D5DAE5] text-[#9B51E0] focus:ring-[#9B51E0]"
              />
              <span>Overtime (OT) Eligible</span>
            </label>
            {!formData.overtimeEligible && (
              <input
                type="text"
                required
                placeholder="Exempt role / legal reason (e.g. Managerial / Supervisor)"
                value={formData.overtimeExemptReason}
                onChange={(e) => setFormData({ ...formData, overtimeExemptReason: e.target.value })}
                className="w-full h-[36px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#1B2030]"
              />
            )}
          </div>

          {/* Form Actions */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E6E9F0]">
            <button
              type="button"
              onClick={onClose}
              className="h-[40px] px-4 rounded-[6px] text-[13px] font-semibold text-[#667085] hover:bg-[#F3F4F8] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-cta gap-2 disabled:opacity-70"
            >
              {isSubmitting ? <Spinner size="xs" className="text-white" /> : <Plus size={16} />}
              <span>{isSubmitting ? "Adding..." : "Add Employee"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
