"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import { Camera, Save, Lock, User as UserIcon, CheckCircle2, AlertCircle, Eye, EyeOff } from "lucide-react";

export default function ProfilePage() {
  const { update: updateSession } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/v1/hr/profile");
        if (!res.ok) throw new Error("Failed to load profile");
        const data = await res.json();
        const p = data.profile || {};
        setFirstName(p.firstName || "");
        setLastName(p.lastName || "");
        setEmail(p.email || "");
        setPhone(p.phone || "");
        setRole(p.role || "");
        setAvatarUrl(p.avatar || null);
      } catch (err) {
        setMessage({ type: "error", text: err.message || "Could not load profile" });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage({ type: "error", text: "Please choose a JPG, PNG, or WEBP image." });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "error", text: "Image must be smaller than 2 MB." });
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setMessage({ type: "", text: "" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: "", text: "" });

    if (newPassword) {
      if (newPassword.length < 8) {
        setMessage({ type: "error", text: "New password must be at least 8 characters." });
        return;
      }
      if (newPassword !== confirmPassword) {
        setMessage({ type: "error", text: "New passwords do not match." });
        return;
      }
      if (!currentPassword) {
        setMessage({ type: "error", text: "Enter your current password to set a new one." });
        return;
      }
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("firstName", firstName);
      formData.append("lastName", lastName);
      formData.append("email", email);
      formData.append("phone", phone);
      if (avatarFile) formData.append("avatar", avatarFile);
      if (newPassword) {
        formData.append("currentPassword", currentPassword);
        formData.append("newPassword", newPassword);
      }

      const res = await fetch("/api/v1/hr/profile", {
        method: "PATCH",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile");
      }

      const updated = data.profile;
      setAvatarUrl(updated.avatar || null);
      setAvatarFile(null);
      setAvatarPreview(null);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      await updateSession({
        name: updated.name,
        email: updated.email,
        profile: {
          firstName: updated.firstName,
          lastName: updated.lastName,
          phone: updated.phone,
          avatar: updated.avatar,
        },
      });

      setMessage({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Update failed" });
    } finally {
      setSaving(false);
    }
  };

  const displayAvatar = avatarPreview || avatarUrl;
  const initials = `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase() || "A";

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0">
        <Header
          onMenuClick={() => setMobileOpen(true)}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
        />

        <main className="flex-1 p-4 sm:p-8 max-w-3xl w-full mx-auto">
          <div className="mb-6">
            <h1 className="text-[22px] font-semibold text-[#1B2030]">My Profile &amp; Security</h1>
            <p className="text-[13px] text-[#667085] mt-1">
              Update your account details, profile photo, and login password.
            </p>
          </div>

          {message.text && (
            <div
              className={`mb-5 px-4 py-3 rounded-[6px] border flex items-center gap-2.5 text-[13px] ${
                message.type === "success"
                  ? "bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]"
                  : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
              }`}
            >
              {message.type === "success" ? (
                <CheckCircle2 size={16} className="shrink-0" />
              ) : (
                <AlertCircle size={16} className="shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-8 text-[13px] text-[#667085]">
              Loading profile...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Photo + Identity */}
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[#F0F2F6]">
                  <div className="relative w-20 h-20 shrink-0">
                    {displayAvatar ? (
                      <img
                        src={displayAvatar}
                        alt="Profile avatar"
                        className="w-20 h-20 rounded-full object-cover border border-[#E6E9F0]"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#7A2FB0] to-[#9B51E0] text-white text-xl font-semibold flex items-center justify-center">
                        {initials}
                      </div>
                    )}
                    <label
                      htmlFor="avatar-upload"
                      className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-white border border-[#D5DAE5] shadow-sm flex items-center justify-center cursor-pointer hover:bg-[#F7F8FB]"
                      title="Change photo"
                    >
                      <Camera size={14} className="text-[#4F586D]" />
                    </label>
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>
                  <div>
                    <div className="text-[15px] font-semibold text-[#1B2030]">
                      {`${firstName} ${lastName}`.trim() || email}
                    </div>
                    <div className="text-[12px] text-[#667085] uppercase tracking-wide mt-0.5">
                      {role.replace(/_/g, " ")}
                    </div>
                    <p className="text-[12px] text-[#667085] mt-1.5">
                      Click the camera icon to upload a JPG, PNG, or WEBP photo (max 2 MB).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030]">
                  <UserIcon size={16} className="text-[#7A2FB0]" />
                  <span>Account Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Last Name
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Login Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                    />
                  </div>
                </div>
              </div>

              {/* Password Change */}
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1B2030]">
                  <Lock size={16} className="text-[#7A2FB0]" />
                  <span>Change Password</span>
                </div>
                <p className="text-[12px] text-[#667085]">
                  Leave blank if you do not want to change your password.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Current Password
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrentPwd ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-[40px] pl-3 pr-10 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPwd((v) => !v)}
                        aria-label={showCurrentPwd ? "Hide current password" : "Show current password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#1B2030] cursor-pointer"
                      >
                        {showCurrentPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      New Password (min 8 chars)
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPwd ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-[40px] pl-3 pr-10 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPwd((v) => !v)}
                        aria-label={showNewPwd ? "Hide new password" : "Show new password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#1B2030] cursor-pointer"
                      >
                        {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[#566077] mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPwd ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-[40px] pl-3 pr-10 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPwd((v) => !v)}
                        aria-label={showConfirmPwd ? "Hide confirm password" : "Show confirm password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] hover:text-[#1B2030] cursor-pointer"
                      >
                        {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[40px] px-5 bg-[#7A2FB0] hover:bg-[#662296] disabled:opacity-60 text-white text-[13px] font-medium rounded-[4px] flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Save size={15} />
                  <span>{saving ? "Saving..." : "Save Profile"}</span>
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
