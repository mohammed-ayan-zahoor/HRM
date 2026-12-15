"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Spinner from "@/components/shared/Spinner";
import Select from "@/components/ui/Select";
import { SkeletonProfile } from "@/components/shared/Skeleton";
import { useEntityOptions } from "@/hooks/useEntityOptions";
import { useSubmitLock } from "@/hooks/useFetchStatus";
import { useToast } from "@/contexts/ToastContext";
import { formatTimeDisplay } from "@/lib/timeFormat";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Camera,
  PlusCircle,
  FileDown,
  ChevronDown,
  CheckCircle,
  Clock,
  Calendar,
  AlertCircle,
  RefreshCw,
  Mail,
  Phone,
  CreditCard,
  Building,
  X,
  FileText,
  Upload,
  Trash2,
  UserCheck,
} from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";

export default function EmployeeProfileView({ employeeId }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [calendarMonth, setCalendarMonth] = useState("Current Month");
  const [payslips, setPayslips] = useState([]);

  // Edit Profile Modal State
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editSaving, runEditLocked] = useSubmitLock();
  const [managerOptions, setManagerOptions] = useState([]);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("ID Proof");
  const [docFile, setDocFile] = useState(null);
  const [docUploading, setDocUploading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Please choose a JPG, PNG, or WEBP photo");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Photo must be under 2 MB");
      return;
    }
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await fetch(`/api/v1/hr/staff/${employeeId}/avatar`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload photo");
      setEmployee((prev) => (prev ? { ...prev, avatar: data.avatar } : prev));
      toast.success("Employee photo updated");
    } catch (err) {
      toast.error(err.message || "Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    dateHired: "",
    dob: "",
    gender: "",
    bloodGroup: "",
    street: "",
    city: "",
    state: "",
    pincode: "",
    emergencyName: "",
    emergencyPhone: "",
    emergencyRelation: "",
    employmentType: "full_time",
    employmentStatus: "active",
    exitDate: "",
    probationEndDate: "",
    reportingManager: "",
    workLocation: "",
    basicSalary: "",
    phone: "",
    department: "",
    designation: "",
    panNumber: "",
    uanNumber: "",
    esiNumber: "",
    accountName: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    branch: "",
  });

  const deptSelect = useEntityOptions("department", {
    enabled: isEditOpen,
    onNavigate: () => setIsEditOpen(false),
  });
  const desigSelect = useEntityOptions("designation", {
    enabled: isEditOpen,
    onNavigate: () => setIsEditOpen(false),
  });

  useEffect(() => {
    if (!isEditOpen) return;
    fetch("/api/v1/hr/staff")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.staffMembers) {
          setManagerOptions(
            d.staffMembers
              .filter((m) => String(m._id) !== String(employeeId))
              .map((m) => ({
                value: m._id,
                label: m.fullName || `${m.profile?.firstName || ""} ${m.profile?.lastName || ""}`.trim() || m.email,
              }))
          );
        }
      })
      .catch(() => {});
  }, [isEditOpen, employeeId]);

  const openEditProfile = () => {
    if (!employee) return;
    setEditForm({
      name: employee.name || "",
      email: employee.email || "",
      dateHired: employee.dateHiredISO || "",
      dob: employee.dobISO || "",
      gender: employee.gender || "",
      bloodGroup: employee.bloodGroup || "",
      street: employee.address?.street || "",
      city: employee.address?.city || "",
      state: employee.address?.state || "",
      pincode: employee.address?.pincode || "",
      emergencyName: employee.emergencyContact?.name || "",
      emergencyPhone: employee.emergencyContact?.phone || "",
      emergencyRelation: employee.emergencyContact?.relation || "",
      employmentType: employee.employmentType || "full_time",
      employmentStatus: employee.employmentStatus || "active",
      exitDate: employee.exitDateISO || "",
      probationEndDate: employee.probationEndDateISO || "",
      reportingManager: employee.reportingManagerId || "",
      workLocation: employee.workLocation && employee.workLocation !== "—" ? employee.workLocation : "",
      basicSalary: employee.basicSalary > 0 ? String(employee.basicSalary) : "",
      overtimeEligible: employee.overtimeEligible !== false,
      overtimeExemptReason: employee.overtimeExemptReason || "",
      skillGrade: employee.skillGrade || "",
      wageZone: employee.wageZone || "",
      hasDisability: Boolean(employee.hasDisability),
      phone: employee.phone && employee.phone !== "—" ? employee.phone : "",
      department: employee.departmentId || "",
      designation: employee.designationId || "",
      panNumber: employee.panNumber && employee.panNumber !== "—" ? employee.panNumber : "",
      uanNumber: employee.uanNumber && employee.uanNumber !== "—" ? employee.uanNumber : "",
      esiNumber: employee.esiNumber && employee.esiNumber !== "—" ? employee.esiNumber : "",
      accountName: employee.bankDetails?.accountName || employee.name || "",
      bankName: employee.bankDetails?.bankName || "",
      accountNumber: employee.bankDetails?.accountNumber || "",
      ifscCode: employee.bankDetails?.ifscCode || "",
      branch: employee.bankDetails?.branch || "",
    });
    setIsEditOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await runEditLocked(async () => {
      try {
        const res = await fetch(`/api/v1/hr/staff/${employeeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editForm.name.trim(),
            email: editForm.email.trim(),
            dateHired: editForm.dateHired || null,
            dob: editForm.dob || null,
            gender: editForm.gender,
            bloodGroup: editForm.bloodGroup,
            address: {
              street: editForm.street.trim(),
              city: editForm.city.trim(),
              state: editForm.state.trim(),
              pincode: editForm.pincode.trim(),
            },
            emergencyContact: {
              name: editForm.emergencyName.trim(),
              phone: editForm.emergencyPhone.trim(),
              relation: editForm.emergencyRelation.trim(),
            },
            employmentType: editForm.employmentType,
            employmentStatus: editForm.employmentStatus,
            exitDate: editForm.exitDate || null,
            probationEndDate: editForm.probationEndDate || null,
            reportingManager: editForm.reportingManager || null,
            workLocation: editForm.workLocation.trim(),
            basicSalary: editForm.basicSalary === "" ? 0 : Number(editForm.basicSalary),
            overtimeEligible: Boolean(editForm.overtimeEligible),
            overtimeExemptReason: editForm.overtimeEligible ? "" : (editForm.overtimeExemptReason || "").trim(),
            skillGrade: (editForm.skillGrade || "").trim(),
            wageZone: (editForm.wageZone || "").trim(),
            hasDisability: Boolean(editForm.hasDisability),
            phone: editForm.phone.trim(),
            department: editForm.department || null,
            designation: editForm.designation || null,
            panNumber: editForm.panNumber.trim().toUpperCase(),
            uanNumber: editForm.uanNumber.trim(),
            esiNumber: editForm.esiNumber.trim(),
            bankDetails: {
              accountName: editForm.accountName.trim(),
              bankName: editForm.bankName.trim(),
              accountNumber: editForm.accountNumber.trim(),
              ifscCode: editForm.ifscCode.trim().toUpperCase(),
              branch: editForm.branch.trim(),
            },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(data.error || "Failed to update employee profile");
          return;
        }
        toast.success("Employee profile updated");
        setIsEditOpen(false);
        await fetchEmployeeData();
      } catch (err) {
        console.error("Failed to update employee profile:", err);
        toast.error("Failed to update employee profile");
      }
    });
  };

  // Biometric PIN Edit State
  const [editingBioId, setEditingBioId] = useState(false);
  const [bioInput, setBioInput] = useState("");
  const [bioSaving, setBioSaving] = useState(false);
  const [bioError, setBioError] = useState("");

  const handleSaveBiometricId = async (e) => {
    e?.preventDefault();
    try {
      setBioSaving(true);
      setBioError("");
      const res = await fetch(`/api/v1/hr/staff/${employeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ biometricId: bioInput.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setEmployee((prev) => ({
          ...prev,
          biometricId: bioInput.trim() || "Not assigned",
        }));
        setEditingBioId(false);
      } else {
        setBioError(data.error || "Failed to update Biometric PIN");
      }
    } catch (err) {
      setBioError("Failed to update Biometric PIN");
    } finally {
      setBioSaving(false);
    }
  };

  // Fetch real employee details
  const fetchEmployeeData = async () => {
    if (!employeeId) return;
    try {
      setLoading(true);
      const [staffRes, payslipsRes] = await Promise.all([
        fetch(`/api/v1/hr/staff/${employeeId}`),
        fetch(`/api/v1/hr/payslips?staffId=${employeeId}`)
      ]);

      if (staffRes.ok) {
        const data = await staffRes.json();
        const s = data.staff || data.staffMember || data;
        const toISO = (v) =>
          v ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(v)) : "";
        const rm = s.hrDetails?.reportingManager;
        setEmployee({
          id: s._id,
          employeeCode: s.employeeCode || s.enrollmentNumber || "—",
          name: s.fullName || `${s.profile?.firstName || ""} ${s.profile?.lastName || ""}`.trim() || s.email,
          firstName: s.profile?.firstName || "",
          lastName: s.profile?.lastName || "",
          email: s.email,
          phone: s.profile?.phone || "—",
          dob: s.profile?.dateOfBirth ? new Date(s.profile.dateOfBirth).toLocaleDateString("en-GB") : (s.profile?.dateOfBirthMasked || "—"),
          dobISO: toISO(s.profile?.dateOfBirth),
          gender: s.profile?.gender || "",
          bloodGroup: s.profile?.bloodGroup || "",
          address: s.profile?.address || {},
          emergencyContact: s.profile?.emergencyContact || {},
          avatar: s.profile?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${s._id}`,
          role: s.hrDetails?.designation?.name || (s.role === "admin" ? "HR Admin" : "Staff Member"),
          designationId: s.hrDetails?.designation?._id || "",
          department: s.department?.name || "General",
          departmentId: s.department?._id || "",
          dateHired: s.hrDetails?.joiningDate ? new Date(s.hrDetails.joiningDate).toLocaleDateString('en-GB') : "—",
          dateHiredISO: toISO(s.hrDetails?.joiningDate),
          exitDate: s.hrDetails?.exitDate ? new Date(s.hrDetails.exitDate).toLocaleDateString('en-GB') : "—",
          exitDateISO: toISO(s.hrDetails?.exitDate),
          probationEndDate: s.hrDetails?.probationEndDate ? new Date(s.hrDetails.probationEndDate).toLocaleDateString('en-GB') : "—",
          probationEndDateISO: toISO(s.hrDetails?.probationEndDate),
          employmentType: s.hrDetails?.employmentType || "full_time",
          employmentStatus: s.hrDetails?.employmentStatus || "active",
          reportingManager: rm ? `${rm.profile?.firstName || ""} ${rm.profile?.lastName || ""}`.trim() : "—",
          reportingManagerId: rm?._id || "",
          workLocation: s.hrDetails?.workLocation || "—",
          documents: s.hrDetails?.documents || [],
          basicSalary: s.hrDetails?.basicSalary || 0,
          overtimeEligible: s.hrDetails?.overtimeEligible !== false,
          overtimeExemptReason: s.hrDetails?.overtimeExemptReason || "",
          skillGrade: s.hrDetails?.skillGrade || "",
          wageZone: s.hrDetails?.wageZone || "",
          hasDisability: Boolean(s.hrDetails?.hasDisability),
          biometricId: s.hrDetails?.biometricId || "Not assigned",
          panNumber: s.hrDetails?.panNumber || "—",
          uanNumber: s.hrDetails?.uanNumber || "—",
          esiNumber: s.hrDetails?.esiNumber || "—",
          bankDetails: s.hrDetails?.bankDetails || {},
          earnings: s.hrDetails?.earnings || [],
          deductions: s.hrDetails?.deductions || [],
          attendanceSummary: data.attendanceMetrics?.summary || data.attendanceSummary || {
            present: 0,
            absent: 0,
            halfDay: 0,
            onLeave: 0,
            totalLateHours: 0,
            totalOvertimeHours: 0,
          },
          currentMonthLogs: data.attendanceMetrics?.currentMonthLogs || data.currentMonthLogs || []
        });
      }

      if (payslipsRes.ok) {
        const pData = await payslipsRes.json();
        setPayslips(pData.payslips || []);
      }
    } catch (err) {
      console.error("Failed to load employee:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeeData();
  }, [employeeId]);

  const tabs = [
    { id: "profile", label: "Profile" },
    { id: "salary", label: "Salary & Earnings" },
    { id: "deductions", label: "Deductions" },
    { id: "attendance", label: "Attendance" },
    { id: "payslips", label: "Payslips" },
    { id: "documents", label: "Documents" },
  ];

  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!docFile) {
      toast.error("Please select a file");
      return;
    }
    setDocUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      fd.append("title", docTitle.trim() || docFile.name);
      fd.append("category", docCategory);
      const res = await fetch(`/api/v1/hr/staff/${employeeId}/documents`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Upload failed");
        return;
      }
      toast.success("Document uploaded");
      setDocTitle("");
      setDocFile(null);
      await fetchEmployeeData();
    } catch {
      toast.error("Upload failed");
    } finally {
      setDocUploading(false);
    }
  };

  const handleDeleteDocument = async (docId) => {
    try {
      const res = await fetch(`/api/v1/hr/staff/${employeeId}/documents/${docId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Document removed");
        await fetchEmployeeData();
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Failed to delete document");
      }
    } catch {
      toast.error("Failed to delete document");
    }
  };

  if (loading) {
    return <SkeletonProfile />;
  }

  if (!employee) {
    return (
      <div className="p-8 text-center bg-white border border-[#E6E9F0] rounded-[6px] m-8">
        <AlertCircle size={40} className="mx-auto text-[#EF4444] mb-3" />
        <h3 className="text-[16px] font-semibold text-[#1B2030]">Employee Not Found</h3>
        <p className="text-[13px] text-[#667085] mt-1 mb-4">
          The requested employee record could not be found or has been removed.
        </p>
        <Link href="/" className="btn-cta inline-flex">
          Return to Employees Directory
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* 1. Breadcrumb Title Row */}
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-2">
          <Link
            href="/"
            className="text-[24px] font-semibold text-[#1B2030] hover:text-[#7A2FB0] transition-colors"
          >
            Employee
          </Link>
          <span className="text-[24px] font-semibold text-[#667085]">/</span>
          <span className="text-[20px] font-normal text-[#667085]">
            {activeTab === "profile"
              ? "Profile / Employment History"
              : tabs.find((t) => t.id === activeTab)?.label}
          </span>
        </div>

        <button
          onClick={fetchEmployeeData}
          className="text-[#667085] hover:text-[#1B2030] p-1.5 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px]"
          title="Refresh profile"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          <span>Sync</span>
        </button>
      </div>

      {/* 2. Profile Header Panel */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
          <div className="relative w-[120px] h-[120px] shrink-0">
            <div className="w-[120px] h-[120px] rounded-full overflow-hidden bg-[#EDE3F8] border border-[#E6E9F0]">
              <img
                src={employee.avatar}
                alt={employee.name}
                className="w-full h-full object-cover"
              />
            </div>
            <label
              htmlFor="employee-avatar-upload"
              className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-white border border-[#D5DAE5] shadow-sm flex items-center justify-center cursor-pointer hover:bg-[#F7F8FB] transition-colors"
              title="Upload employee photo"
            >
              {uploadingPhoto ? <Spinner size="xs" /> : <Camera size={15} className="text-[#4F586D]" />}
            </label>
            <input
              id="employee-avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarUpload}
              disabled={uploadingPhoto}
              className="hidden"
            />
          </div>
          <div>
            <h1 className="text-[24px] font-semibold text-[#1B2030] leading-[1.2]">
              {employee.name}
            </h1>
            <p className="text-[16px] font-medium text-[#7A2FB0] mt-1">
              {employee.role}
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 mt-3 text-[13px] text-[#566077]">
              <span>Department: <strong className="text-[#1B2030]">{employee.department}</strong></span>
              <span>·</span>
              <span>Hired: <strong className="text-[#1B2030] tabular-nums">{employee.dateHired}</strong></span>
              <span>·</span>
              <span className="flex items-center gap-1.5">
                Biometric PIN: <strong className="text-[#7A2FB0] tabular-nums font-mono">{employee.biometricId}</strong>
                <button
                  type="button"
                  onClick={() => {
                    setBioInput(employee.biometricId === "Not assigned" ? "" : employee.biometricId);
                    setEditingBioId(true);
                    setBioError("");
                  }}
                  className="text-[#7A2FB0] hover:text-[#5B1E87] p-1 rounded hover:bg-[#F3EBF9] transition-colors"
                  title="Edit Biometric PIN"
                >
                  <Edit3 size={13} />
                </button>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-[4px] bg-[#F3F4F8] text-[13px] text-[#4F586D] border border-[#E3E5EA]">
            Base Salary:{" "}
            <strong className="text-[#1B2030] font-semibold">
              {employee.basicSalary > 0 ? `₹${employee.basicSalary.toLocaleString("en-IN")}` : "Not set"}
            </strong>
          </div>
          <button
            type="button"
            onClick={openEditProfile}
            className="h-[38px] px-3.5 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FB] text-[13px] font-medium text-[#1B2030] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Edit3 size={14} className="text-[#7A2FB0]" />
            <span>Edit Profile</span>
          </button>
        </div>
      </div>

      {/* 3. Navigation Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-[#E6E9F0] pb-2">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-[38px] px-5 rounded-[4px] text-[14px] font-medium transition-all ${
                isActive
                  ? "bg-[#FD6D8E] text-white shadow-sm"
                  : "bg-white text-[#667085] hover:text-[#1B2030] border border-[#E6E9F0]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 4. Tab Content Panels */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Contact Details */}
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-4">
            <h3 className="text-[16px] font-semibold text-[#1B2030] flex items-center gap-2">
              <Mail size={18} className="text-[#7A2FB0]" />
              <span>Contact & Identity</span>
            </h3>
            <div className="space-y-3 text-[13px]">
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Email Address:</span>
                <span className="font-medium text-[#1B2030]">{employee.email}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Phone:</span>
                <span className="font-medium text-[#1B2030] tabular-nums">{employee.phone}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Biometric Machine PIN:</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#7A2FB0] tabular-nums font-mono">{employee.biometricId}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setBioInput(employee.biometricId === "Not assigned" ? "" : employee.biometricId);
                      setEditingBioId(true);
                      setBioError("");
                    }}
                    className="text-[#7A2FB0] hover:text-[#5B1E87] p-1 rounded hover:bg-[#F3EBF9] transition-colors"
                    title="Change Biometric PIN"
                  >
                    <Edit3 size={13} />
                  </button>
                </div>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Employee Code:</span>
                <span className="font-mono font-semibold text-[#1B2030]">{employee.employeeCode}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">PAN Number:</span>
                <span className="font-medium text-[#1B2030]">{employee.panNumber}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">UAN / PF Number:</span>
                <span className="font-medium text-[#1B2030]">{employee.uanNumber}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">ESI Number:</span>
                <span className="font-medium text-[#1B2030]">{employee.esiNumber}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Date of Birth:</span>
                <span className="font-medium text-[#1B2030]">{employee.dob}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Gender / Blood Group:</span>
                <span className="font-medium text-[#1B2030]">
                  {[employee.gender, employee.bloodGroup].filter(Boolean).join(" • ") || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Employment:</span>
                <span className="font-medium text-[#1B2030] capitalize">
                  {employee.employmentType.replace("_", " ")} • {employee.employmentStatus}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Work Location / Manager:</span>
                <span className="font-medium text-[#1B2030]">
                  {employee.workLocation} • {employee.reportingManager}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Probation / Exit Date:</span>
                <span className="font-medium text-[#1B2030]">
                  {employee.probationEndDate} / {employee.exitDate}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Address:</span>
                <span className="font-medium text-[#1B2030] text-right">
                  {[employee.address?.street, employee.address?.city, employee.address?.state, employee.address?.pincode]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#667085]">Emergency Contact:</span>
                <span className="font-medium text-[#1B2030] text-right">
                  {employee.emergencyContact?.name
                    ? `${employee.emergencyContact.name} (${employee.emergencyContact.relation || "Contact"}) • ${employee.emergencyContact.phone || ""}`
                    : "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Bank Account */}
          <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-4">
            <h3 className="text-[16px] font-semibold text-[#1B2030] flex items-center gap-2">
              <Building size={18} className="text-[#7A2FB0]" />
              <span>Bank & Disbursement Details</span>
            </h3>
            <div className="space-y-3 text-[13px]">
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Bank Name:</span>
                <span className="font-medium text-[#1B2030]">{employee.bankDetails?.bankName || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Account Number:</span>
                <span className="font-medium text-[#1B2030] tabular-nums">{employee.bankDetails?.accountNumber || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">IFSC Code:</span>
                <span className="font-medium text-[#1B2030]">{employee.bankDetails?.ifscCode || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#F0F2F6]">
                <span className="text-[#667085]">Account Holder:</span>
                <span className="font-medium text-[#1B2030]">{employee.bankDetails?.accountName || employee.name}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#667085]">Branch:</span>
                <span className="font-medium text-[#1B2030]">{employee.bankDetails?.branch || "—"}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "salary" && (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-semibold text-[#1B2030]">Configured Salary & Allowances</h3>
            <span className="text-[13px] text-[#667085]">Monthly base: ₹{employee.basicSalary.toLocaleString()}</span>
          </div>
          {employee.earnings.length > 0 ? (
            <div className="divide-y divide-[#F0F2F6]">
              {employee.earnings.map((e, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#1B2030]">{e.component?.name || "Allowance"}</span>
                  <span className="font-semibold text-[#3F7D1F] tabular-nums">+₹{e.amount?.toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-[#667085] text-[13px]">
              No extra earnings configured. Base salary of ₹{employee.basicSalary.toLocaleString()} applies.
            </div>
          )}
        </div>
      )}

      {activeTab === "deductions" && (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-semibold text-[#1B2030]">Configured Deductions</h3>
          </div>
          {employee.deductions.length > 0 ? (
            <div className="divide-y divide-[#F0F2F6]">
              {employee.deductions.map((d, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#1B2030]">{d.component?.name || "Deduction"}</span>
                  <span className="font-semibold text-[#EF4444] tabular-nums">-₹{d.amount?.toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-[#667085] text-[13px]">
              No individual deductions configured. Standard PF & Professional Tax will apply during payroll calculation.
            </div>
          )}
        </div>
      )}

      {activeTab === "attendance" && (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-[4px] bg-[#F7F8FB] border border-[#E3E5EA]">
              <span className="text-[12px] text-[#667085]">Days Present</span>
              <div className="text-[20px] font-bold text-[#3F7D1F] mt-1 tabular-nums">
                {employee.attendanceSummary.present}
              </div>
            </div>
            <div className="p-4 rounded-[4px] bg-[#F7F8FB] border border-[#E3E5EA]">
              <span className="text-[12px] text-[#667085]">Days Absent</span>
              <div className="text-[20px] font-bold text-[#EF4444] mt-1 tabular-nums">
                {employee.attendanceSummary.absent}
              </div>
            </div>
            <div className="p-4 rounded-[4px] bg-[#F7F8FB] border border-[#E3E5EA]">
              <span className="text-[12px] text-[#667085]">On Leave</span>
              <div className="text-[20px] font-bold text-[#7A2FB0] mt-1 tabular-nums">
                {employee.attendanceSummary.onLeave}
              </div>
            </div>
            <div className="p-4 rounded-[4px] bg-[#F7F8FB] border border-[#E3E5EA]">
              <span className="text-[12px] text-[#667085]">Half Days</span>
              <div className="text-[20px] font-bold text-[#D97706] mt-1 tabular-nums">
                {employee.attendanceSummary.halfDay}
              </div>
            </div>
          </div>

          <div className="border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">In Time</th>
                  <th className="py-2.5 px-4 font-medium">Out Time</th>
                  <th className="py-2.5 px-4 font-medium">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F6]">
                {employee.currentMonthLogs.length > 0 ? (
                  employee.currentMonthLogs.map((log, i) => (
                    <tr key={i} className="hover:bg-[#F9FAFB]">
                      <td className="py-2.5 px-4 font-medium text-[#1B2030] tabular-nums">
                        {new Date(log.date).toLocaleDateString('en-GB')}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize ${
                          log.status === "present"
                            ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                            : log.status === "on_leave"
                            ? "bg-[#7A2FB0]/10 text-[#7A2FB0]"
                            : "bg-[#EF4444]/10 text-[#EF4444]"
                        }`}>
                          {log.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">
                        {formatTimeDisplay(log.checkInTime || log.inTime)}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">
                        {formatTimeDisplay(log.checkOutTime || log.outTime)}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-[#4F586D]">
                        {log.workingHours ? `${log.workingHours}h` : "—"}
                      </td>
                    </tr>
                  ))
                ) : (
                  /* Type C: Inline table */
                  <EmptyState
                    variant="inline"
                    colSpan={5}
                    title="No punch records logged for this month yet"
                    description="Daily check-in and check-out timestamps will appear here."
                  />
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "payslips" && (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-semibold text-[#1B2030]">Generated Payslip History</h3>
          </div>
          {payslips.length > 0 ? (
            <div className="divide-y divide-[#F0F2F6]">
              {payslips.map((ps) => (
                <div key={ps._id} className="py-3 flex items-center justify-between text-[13px]">
                  <div>
                    <span className="font-medium text-[#1B2030]">
                      Payslip for {ps.month}/{ps.year}
                    </span>
                    <span className="ml-3 text-[12px] text-[#667085]">
                      Net: ₹{ps.netSalary?.toLocaleString()}
                    </span>
                  </div>
                  <Link
                    href={`/admin/hr/payslips/${ps._id}`}
                    className="text-[#7A2FB0] hover:underline font-medium"
                  >
                    View / Print
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-left">
              <div className="text-[13px] font-medium text-[#1F2337]">
                No payslips have been processed for this employee yet
              </div>
              <div className="text-[12px] text-[#6B7186] mt-0.5">
                Processed monthly salary slips will appear here once payroll is run.
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "documents" && (
        <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-[#1B2030] flex items-center gap-2">
              <FileText size={18} className="text-[#7A2FB0]" />
              <span>Employee Documents</span>
            </h3>
            <span className="text-[12px] text-[#667085]">PDF, JPG, PNG, WEBP, DOCX • Max 5 MB</span>
          </div>

          <form onSubmit={handleUploadDocument} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end p-4 bg-[#F9FAFB] border border-[#E6E9F0] rounded-[4px]">
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">Document Title</label>
              <input
                type="text"
                placeholder="e.g. Aadhaar / Offer Letter"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="w-full h-[38px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
              />
            </div>
            <Select
              label="Category"
              value={docCategory}
              onChange={setDocCategory}
              options={[
                { value: "ID Proof", label: "ID Proof" },
                { value: "Offer Letter", label: "Offer Letter" },
                { value: "Tax / Statutory", label: "Tax / Statutory" },
                { value: "Other", label: "Other" },
              ]}
            />
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">File</label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="w-full text-[12px] text-[#566077]"
              />
            </div>
            <button
              type="submit"
              disabled={docUploading}
              className="btn-cta h-[38px] px-4 gap-2 justify-center disabled:opacity-60"
            >
              <Upload size={14} />
              <span>{docUploading ? "Uploading..." : "Upload"}</span>
            </button>
          </form>

          {employee.documents?.length > 0 ? (
            <div className="divide-y divide-[#F0F2F6]">
              {employee.documents.map((doc) => (
                <div key={doc._id} className="py-3 flex items-center justify-between gap-4 text-[13px]">
                  <div>
                    <div className="font-medium text-[#1B2030]">{doc.title}</div>
                    <div className="text-[12px] text-[#667085]">
                      {doc.category} • {doc.fileName} • {Math.round((doc.size || 0) / 1024)} KB
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href={`/api/v1/hr/staff/${employeeId}/documents/${doc._id}`}
                      className="text-[#7A2FB0] hover:underline font-medium flex items-center gap-1"
                    >
                      <FileDown size={14} />
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(doc._id)}
                      className="text-[#EF4444] hover:text-[#B91C1C] p-1"
                      title="Delete document"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-4 text-[13px] text-[#667085]">No documents uploaded yet.</div>
          )}
        </div>
      )}

      {/* Edit Biometric PIN Modal */}
      {editingBioId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-[420px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_8px_24px_rgba(27,32,48,0.12)] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">
                Assign Biometric PIN
              </h3>
              <button
                type="button"
                onClick={() => setEditingBioId(false)}
                className="text-[#667085] hover:text-[#1B2030]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveBiometricId} className="p-6 space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[#566077] mb-1">
                  Biometric User ID / PIN on MB400 Terminal
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 1042"
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[14px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                />
                <p className="text-[11px] text-[#667085] mt-1">
                  Must match the numeric User ID registered for {employee.name} on the physical ZKTeco MB400 keypad.
                </p>
              </div>

              {bioError && (
                <div className="p-2.5 bg-[#EF4444]/10 border border-[#EF4444]/30 rounded text-[12px] text-[#EF4444]">
                  {bioError}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setEditingBioId(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[13px] text-[#667085] hover:bg-[#F3F4F8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bioSaving}
                  className="btn-cta h-[38px] px-5"
                >
                  {bioSaving ? "Saving..." : "Save PIN"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Profile Modal */}
      {isEditOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Employee Profile"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-[520px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_12px_32px_rgba(27,32,48,0.14)] overflow-hidden">
            <div className="h-[52px] px-6 border-b border-[#E6E9F0] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1B2030]">
                Edit Employee Profile
              </h3>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                aria-label="Close modal"
                className="text-[#667085] hover:text-[#1B2030] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Date Hired</label>
                  <input
                    type="date"
                    value={editForm.dateHired}
                    onChange={(e) => setEditForm({ ...editForm, dateHired: e.target.value })}
                    className="w-full h-[40px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={editForm.dob}
                    onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                    className="w-full h-[40px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <Select
                  label="Gender"
                  value={editForm.gender}
                  onChange={(val) => setEditForm({ ...editForm, gender: val })}
                  placeholder="Select"
                  options={[
                    { value: "Male", label: "Male" },
                    { value: "Female", label: "Female" },
                    { value: "Other", label: "Other" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Select
                  label="Blood Group"
                  value={editForm.bloodGroup}
                  onChange={(val) => setEditForm({ ...editForm, bloodGroup: val })}
                  placeholder="Select"
                  options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => ({ value: bg, label: bg }))}
                />
                <Select
                  label="Employment Type"
                  value={editForm.employmentType}
                  onChange={(val) => setEditForm({ ...editForm, employmentType: val })}
                  options={[
                    { value: "full_time", label: "Full Time" },
                    { value: "part_time", label: "Part Time" },
                    { value: "contract", label: "Contract" },
                    { value: "intern", label: "Intern" },
                  ]}
                />
                <Select
                  label="Status"
                  value={editForm.employmentStatus}
                  onChange={(val) => setEditForm({ ...editForm, employmentStatus: val })}
                  options={[
                    { value: "active", label: "Active" },
                    { value: "probation", label: "Probation" },
                    { value: "resigned", label: "Resigned" },
                    { value: "terminated", label: "Terminated" },
                  ]}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Probation End</label>
                  <input
                    type="date"
                    value={editForm.probationEndDate}
                    onChange={(e) => setEditForm({ ...editForm, probationEndDate: e.target.value })}
                    className="w-full h-[40px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Exit Date</label>
                  <input
                    type="date"
                    value={editForm.exitDate}
                    onChange={(e) => setEditForm({ ...editForm, exitDate: e.target.value })}
                    className="w-full h-[40px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Work Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru HQ"
                    value={editForm.workLocation}
                    onChange={(e) => setEditForm({ ...editForm, workLocation: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Reporting Manager"
                  searchable
                  placeholder="Select manager"
                  value={editForm.reportingManager}
                  onChange={(val) => setEditForm({ ...editForm, reportingManager: val })}
                  options={managerOptions}
                />
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 98765 43210"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">
                    Basic Salary (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    placeholder="Optional (e.g. 45000)"
                    value={editForm.basicSalary}
                    onChange={(e) => setEditForm({ ...editForm, basicSalary: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                  />
                  <div className="mt-2 flex flex-col gap-1.5">
                    <label className="inline-flex items-center gap-2 text-[12px] text-[#566077] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(editForm.overtimeEligible)}
                        onChange={(e) => setEditForm({ ...editForm, overtimeEligible: e.target.checked })}
                        className="rounded border-[#D5DAE5] text-[#7A2FB0] focus:ring-[#7A2FB0]"
                      />
                      <span>Overtime (OT) Eligible</span>
                    </label>
                    {!editForm.overtimeEligible && (
                      <input
                        type="text"
                        required
                        placeholder="Exempt role / reason (e.g. Managerial)"
                        value={editForm.overtimeExemptReason || ""}
                        onChange={(e) => setEditForm({ ...editForm, overtimeExemptReason: e.target.value })}
                        className="h-[34px] px-2.5 bg-white border border-[#D5DAE5] rounded-[4px] text-[12px] text-[#1B2030]"
                      />
                    )}
                    <label className="inline-flex items-center gap-2 text-[12px] text-[#566077] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(editForm.hasDisability)}
                        onChange={(e) => setEditForm({ ...editForm, hasDisability: e.target.checked })}
                        className="rounded border-[#D5DAE5] text-[#7A2FB0] focus:ring-[#7A2FB0]"
                      />
                      <span>Person with Disability (₹25k ESI ceiling)</span>
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">PAN Number</label>
                  <input
                    type="text"
                    placeholder="ABCDE1234F"
                    value={editForm.panNumber}
                    onChange={(e) => setEditForm({ ...editForm, panNumber: e.target.value.toUpperCase() })}
                    className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Skill Grade</label>
                  <input
                    type="text"
                    placeholder="e.g. unskilled, skilled"
                    value={editForm.skillGrade || ""}
                    onChange={(e) => setEditForm({ ...editForm, skillGrade: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Wage Zone</label>
                  <input
                    type="text"
                    placeholder="e.g. Zone 3"
                    value={editForm.wageZone || ""}
                    onChange={(e) => setEditForm({ ...editForm, wageZone: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">UAN Number</label>
                  <input
                    type="text"
                    placeholder="12 digits"
                    value={editForm.uanNumber}
                    onChange={(e) => setEditForm({ ...editForm, uanNumber: e.target.value })}
                    className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">ESI Number</label>
                  <input
                    type="text"
                    placeholder="17 digits"
                    value={editForm.esiNumber}
                    onChange={(e) => setEditForm({ ...editForm, esiNumber: e.target.value })}
                    className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Street Address</label>
                  <input
                    type="text"
                    value={editForm.street}
                    onChange={(e) => setEditForm({ ...editForm, street: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">City</label>
                    <input
                      type="text"
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                      className="w-full h-[40px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">State</label>
                    <input
                      type="text"
                      value={editForm.state}
                      onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                      className="w-full h-[40px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">Pincode</label>
                    <input
                      type="text"
                      value={editForm.pincode}
                      onChange={(e) => setEditForm({ ...editForm, pincode: e.target.value })}
                      className="w-full h-[40px] px-2 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="Name"
                    value={editForm.emergencyName}
                    onChange={(e) => setEditForm({ ...editForm, emergencyName: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Emergency Phone</label>
                  <input
                    type="text"
                    placeholder="Phone"
                    value={editForm.emergencyPhone}
                    onChange={(e) => setEditForm({ ...editForm, emergencyPhone: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#566077] mb-1">Relation</label>
                  <input
                    type="text"
                    placeholder="e.g. Spouse"
                    value={editForm.emergencyRelation}
                    onChange={(e) => setEditForm({ ...editForm, emergencyRelation: e.target.value })}
                    className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Department"
                  searchable
                  placeholder="Select department"
                  value={editForm.department}
                  onChange={(val) => setEditForm({ ...editForm, department: val })}
                  options={deptSelect.options}
                  status={deptSelect.status}
                  onRetry={deptSelect.refetch}
                  emptyState={deptSelect.emptyState}
                />
                <Select
                  label="Designation"
                  searchable
                  placeholder="Select designation"
                  value={editForm.designation}
                  onChange={(val) => setEditForm({ ...editForm, designation: val })}
                  options={desigSelect.options}
                  status={desigSelect.status}
                  onRetry={desigSelect.refetch}
                  emptyState={desigSelect.emptyState}
                />
              </div>

              <div className="pt-2 border-t border-[#F0F2F6]">
                <div className="text-[12px] font-semibold text-[#1B2030] mb-3">
                  Bank & Disbursement Details
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Account Holder Name
                    </label>
                    <input
                      type="text"
                      placeholder="Account holder name"
                      value={editForm.accountName}
                      onChange={(e) => setEditForm({ ...editForm, accountName: e.target.value })}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC Bank"
                      value={editForm.bankName}
                      onChange={(e) => setEditForm({ ...editForm, bankName: e.target.value })}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Account Number
                    </label>
                    <input
                      type="text"
                      placeholder="Account number"
                      value={editForm.accountNumber}
                      onChange={(e) => setEditForm({ ...editForm, accountNumber: e.target.value })}
                      className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC0001234"
                      value={editForm.ifscCode}
                      onChange={(e) => setEditForm({ ...editForm, ifscCode: e.target.value })}
                      className="w-full h-[40px] px-3 font-mono uppercase bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Branch
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Koramangala"
                      value={editForm.branch}
                      onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#E6E9F0]">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="h-[38px] px-4 rounded-[6px] text-[13px] text-[#667085] hover:bg-[#F3F4F8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="bg-[#E91E63] hover:bg-[#D81B60] text-white font-semibold h-[38px] px-5 rounded-[4px] text-[13px] flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {editSaving && <Spinner size="xs" className="text-white" />}
                  <span>{editSaving ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
