"use client";

import React, { useState, useEffect } from "react";
import {
  Copy,
  Check,
  Save,
  RefreshCw,
  Database,
  Download,
  RotateCcw,
  Trash2,
  ShieldCheck,
  Clock,
  Calendar,
  AlertTriangle,
  Fingerprint,
  Wifi,
  WifiOff,
  Server
} from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Select from "@/components/ui/Select";
import Spinner from "@/components/shared/Spinner";
import { SkeletonForm, ErrorState, SkeletonTableRows } from "@/components/shared/Skeleton";
import { useFetchStatus, useSubmitLock } from "@/hooks/useFetchStatus";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useToast } from "@/contexts/ToastContext";

export default function HRSettingsView() {
  const confirm = useConfirm();
  const toast = useToast();
  const [copiedKey, setCopiedKey] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [hasSavedDevice, setHasSavedDevice] = useState(false);
  const [isSaving, runSaveLocked] = useSubmitLock();
  const [isSavingSchedule, runScheduleLocked] = useSubmitLock();
  const [hostInfo, setHostInfo] = useState({ hostname: "your-server-ip", port: "80", origin: "", isDomain: false });

  // System & Shift Settings
  const [settings, setSettings] = useState({
    shiftStart: "09:00",
    shiftEnd: "18:00",
    checkInGraceMins: 15,
    checkOutGraceMins: 10,
    overtimeEnabled: true,
    overtimeBufferMins: 30,
    overtimeRatePerHour: 150,
    overtimeRateMode: "flat",
    overtimeHoursPerDay: 8,
    maxOvertimeHoursPerDay: 2,
    biometricSecretKey: "bio_loading...",
  });

  // Biometric Terminal Hardware State
  const [deviceConfig, setDeviceConfig] = useState({
    serial: "",
    label: "Main Entrance MB400",
    transport: "adms",
    status: "active",
    lastSeenAt: null,
    lastPunchAt: null,
    attlogStamp: null,
  });

  // Backup & Recovery State
  const [backups, setBackups] = useState([]);
  const [backupConfig, setBackupConfig] = useState({
    enabled: true,
    frequency: "daily",
    time: "02:00",
    retentionDays: 30,
    lastRunAt: null,
    lastStatus: "idle"
  });
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupMessage, setBackupMessage] = useState("");
  const [backupLoading, setBackupLoading] = useState(false);
  const [restoringFile, setRestoringFile] = useState(null);

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    refetch: fetchSettings,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/settings", { signal });
    if (!res.ok) throw new Error("Failed to load HR settings");
    const data = await res.json();
    const s = data.settings || {};
    setSettings({
      shiftStart: s.shiftStart || "09:00",
      shiftEnd: s.shiftEnd || "18:00",
      checkInGraceMins: s.checkInGraceMins ?? 15,
      checkOutGraceMins: s.checkOutGraceMins ?? 10,
      overtimeEnabled: s.overtimeEnabled !== false,
      overtimeBufferMins: s.overtimeBufferMins ?? 30,
      overtimeRatePerHour: s.overtimeRatePerHour ?? 150,
      overtimeRateMode: s.overtimeRateMode || "flat",
      overtimeHoursPerDay: s.overtimeHoursPerDay ?? 8,
      maxOvertimeHoursPerDay: s.maxOvertimeHoursPerDay ?? 2,
      biometricSecretKey: s.biometricApiKey || s.biometricSecretKey || "qis_biometric_key_2026",
    });

    if (data.device) {
      setHasSavedDevice(Boolean(data.device.serial));
      setDeviceConfig({
        serial: data.device.serial || "",
        label: data.device.label || "Main Entrance MB400",
        transport: data.device.transport || "adms",
        status: data.device.status || "active",
        lastSeenAt: data.device.lastSeenAt || null,
        lastPunchAt: data.device.lastPunchAt || null,
        attlogStamp: data.device.attlogStamp || null,
      });
    }
    return data;
  }, []);

  const fetchBackups = async () => {
    try {
      setBackupLoading(true);
      const res = await fetch("/api/v1/hr/backups");
      if (res.ok) {
        const data = await res.json();
        setBackups(data.backups || []);
        if (data.backupConfig) {
          setBackupConfig(data.backupConfig);
        }
      }
    } catch (err) {
      console.error("Failed to load backups:", err);
    } finally {
      setBackupLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
    if (typeof window !== "undefined") {
      setHostInfo({
        hostname: window.location.hostname || "your-server-ip",
        port: window.location.port || (window.location.protocol === "https:" ? "443 (Auto)" : "80"),
        origin: window.location.origin || "",
        isDomain: Boolean(window.location.hostname && !window.location.hostname.match(/^\d/)),
      });
    }
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(settings.biometricSecretKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();
    if (fetchStatus !== "ready") return;
    await runSaveLocked(async () => {
      try {
        const res = await fetch("/api/v1/hr/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...settings,
            deviceSerial: deviceConfig.serial,
            deviceLabel: deviceConfig.label,
            deviceTransport: deviceConfig.transport,
            deviceStatus: deviceConfig.status,
          }),
        });

        if (res.ok) {
          setSavedSuccess(true);
          if (deviceConfig.serial.trim()) setHasSavedDevice(true);
          toast.success("HR settings saved");
          setTimeout(() => setSavedSuccess(false), 3000);
        } else {
          toast.error("Failed to save settings");
        }
      } catch (err) {
        console.error("Save settings error:", err);
        toast.error("Failed to save settings");
      }
    });
  };

  // Trigger Instant Backup
  const handleTakeBackup = async () => {
    try {
      setIsBackingUp(true);
      setBackupMessage("");
      const res = await fetch("/api/v1/hr/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create" })
      });
      const data = await res.json();
      if (res.ok) {
        setBackupMessage(`Backup generated successfully (${data.backup?.sizeFormatted}, ${data.backup?.totalRecords} records)`);
        toast.success("Database backup created");
        await fetchBackups();
      } else {
        toast.error(data.error || "Failed to create backup");
      }
    } catch (err) {
      console.error("Backup creation error:", err);
      toast.error("Error creating backup");
    } finally {
      setIsBackingUp(false);
    }
  };

  // Save Schedule Config
  const handleSaveSchedule = async () => {
    try {
      const res = await fetch("/api/v1/hr/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_schedule",
          ...backupConfig
        })
      });
      const data = await res.json();
      if (res.ok) {
        setBackupMessage("Backup schedule & retention policy saved!");
        toast.success("Backup schedule saved");
        setTimeout(() => setBackupMessage(""), 4000);
      } else {
        toast.error(data.error || "Failed to save schedule");
      }
    } catch (err) {
      console.error("Save schedule error:", err);
      toast.error("Failed to save schedule");
    }
  };

  // Restore Backup
  const handleRestore = async (filename) => {
    const ok = await confirm({
      title: "Restore Database Backup?",
      message: `Restoring from "${filename}" will overwrite current records with this backup snapshot. Continue?`,
      confirmText: "Restore Backup",
      type: "danger",
    });
    if (!ok) return;
    try {
      setRestoringFile(filename);
      const res = await fetch("/api/v1/hr/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename })
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Database restored! ${data.result?.restoredRecords || 0} records recovered.`);
        setTimeout(() => window.location.reload(), 1200);
      } else {
        toast.error(data.error || "Failed to restore database");
      }
    } catch (err) {
      console.error("Restore error:", err);
      toast.error("Error restoring database");
    } finally {
      setRestoringFile(null);
    }
  };

  // Delete Backup
  const handleDeleteBackup = async (filename) => {
    const ok = await confirm({
      title: "Delete Backup File?",
      message: `Are you sure you want to permanently delete "${filename}"?`,
      confirmText: "Delete",
      type: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/v1/hr/backups/${filename}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setBackups((prev) => prev.filter((b) => b.filename !== filename));
        toast.success("Backup deleted");
      } else {
        toast.error("Failed to delete backup");
      }
    } catch (err) {
      console.error("Delete backup error:", err);
      toast.error("Failed to delete backup");
    }
  };

  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-[1000px] pb-24">
      {/* Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            HR System Settings
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Global shift rules, biometric hardware secret keys, and automated backup & disaster recovery.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={fetchStatus !== "ready" || isSaving}
          className="btn-cta h-[40px] px-6 gap-2 disabled:opacity-60"
        >
          {isSaving ? <Spinner size="xs" className="text-white" /> : <Save size={16} />}
          <span>{isSaving ? "Saving..." : "Save Changes"}</span>
        </button>
      </div>

      {restoringFile && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[10001] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 max-w-sm w-full text-center space-y-3 shadow-2xl">
            <Spinner size="lg" className="mx-auto text-[#7A2FB0]" />
            <h3 className="text-[16px] font-semibold text-[#1B2030]">Restoring Database Snapshot</h3>
            <p className="text-[13px] text-[#667085]">
              Recovering records from <strong className="font-mono text-[#1B2030]">{restoringFile}</strong>. Please do not close this tab.
            </p>
          </div>
        </div>
      )}

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="space-y-6">
            <SkeletonForm fields={4} />
            <SkeletonForm fields={3} />
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load HR settings" message={fetchError} onRetry={fetchSettings} />
      ) : (
      <>
      {savedSuccess && (
        <div className="p-3 bg-[#3F7D1F]/10 border border-[#3F7D1F]/30 text-[#3F7D1F] text-[13px] rounded-[4px] flex items-center gap-2">
          <Check size={16} />
          <span>System shift settings updated successfully!</span>
        </div>
      )}

      {/* Section 1: Standard Shift & Grace Rules */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-6">
        <div>
          <h2 className="text-[18px] font-semibold text-[#1B2030]">Standard Shift & Attendance Thresholds</h2>
          <p className="text-[13px] text-[#667085] mt-1">
            Default working hours, late arrival grace windows, and overtime triggers.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Default Shift Start (HH:MM)
            </label>
            <input
              type="time"
              value={settings.shiftStart}
              onChange={(e) => setSettings({ ...settings, shiftStart: e.target.value })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Default Shift End (HH:MM)
            </label>
            <input
              type="time"
              value={settings.shiftEnd}
              onChange={(e) => setSettings({ ...settings, shiftEnd: e.target.value })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Check-In Grace Time (Minutes)
            </label>
            <input
              type="number"
              min="0"
              max="120"
              value={settings.checkInGraceMins}
              onChange={(e) => setSettings({ ...settings, checkInGraceMins: Number(e.target.value) })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Check-Out Grace Time (Minutes)
            </label>
            <input
              type="number"
              min="0"
              max="120"
              value={settings.checkOutGraceMins}
              onChange={(e) => setSettings({ ...settings, checkOutGraceMins: Number(e.target.value) })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Overtime Buffer (Minutes after Shift End)
            </label>
            <input
              type="number"
              min="0"
              max="240"
              value={settings.overtimeBufferMins}
              onChange={(e) => setSettings({ ...settings, overtimeBufferMins: Number(e.target.value) })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Overtime Rate Mode
            </label>
            <Select
              value={settings.overtimeRateMode}
              onChange={(val) => setSettings({ ...settings, overtimeRateMode: val })}
              options={[
                { value: "flat", label: "Flat Rate (₹ / Hour)" },
                { value: "single_hourly", label: "1× Hourly Rate (Gross ÷ 26 ÷ Hours/Day)" },
                { value: "double_hourly", label: "2× Hourly Rate (Daily ÷ Hours/Day × 2)" },
              ]}
            />
          </div>

          {settings.overtimeRateMode === "flat" ? (
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Overtime Rate (₹ / Hour)
              </label>
              <input
                type="number"
                min="0"
                value={settings.overtimeRatePerHour}
                onChange={(e) => setSettings({ ...settings, overtimeRatePerHour: Number(e.target.value) })}
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                OT Hours / Day (Divisor)
              </label>
              <input
                type="number"
                min="1"
                max="24"
                step="0.5"
                value={settings.overtimeHoursPerDay}
                onChange={(e) => setSettings({ ...settings, overtimeHoursPerDay: Number(e.target.value) })}
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Max Official OT / Day (Hours — extra goes to Other Expenses)
            </label>
            <input
              type="number"
              min="0"
              max="24"
              step="0.5"
              value={settings.maxOvertimeHoursPerDay}
              onChange={(e) => setSettings({ ...settings, maxOvertimeHoursPerDay: Number(e.target.value) })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2.5 pt-1">
            <input
              id="overtime-enabled-toggle"
              type="checkbox"
              checked={Boolean(settings.overtimeEnabled)}
              onChange={(e) => setSettings({ ...settings, overtimeEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#9B51E0] rounded border-[#D5DAE5]"
            />
            <label htmlFor="overtime-enabled-toggle" className="text-[13px] font-medium text-[#1B2030] cursor-pointer">
              Enable Overtime Pay Calculation
            </label>
          </div>
        </div>
      </div>

      {/* Section 2: Biometric Hardware & MB400 Terminal Settings */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Fingerprint size={20} className="text-[#7A2FB0]" />
              <h2 className="text-[18px] font-semibold text-[#1B2030]">Biometric Hardware & MB400 Terminal</h2>
            </div>
            <p className="text-[13px] text-[#667085] mt-1">
              Configure your ZKTeco MB400 fingerprint and face terminal for real-time attendance synchronization.
            </p>
          </div>

          {/* Live Device Connection Status Pill */}
          <div className="shrink-0">
            {deviceConfig.lastSeenAt ? (
              (() => {
                const diffMins = Math.round((Date.now() - new Date(deviceConfig.lastSeenAt).getTime()) / 60000);
                const isOnline = diffMins <= 5;
                return (
                  <div className={`px-3 py-1.5 rounded-[4px] text-[12px] font-medium flex items-center gap-2 border ${
                    isOnline 
                      ? "bg-[#3F7D1F]/10 border-[#3F7D1F]/30 text-[#3F7D1F]" 
                      : "bg-[#F3F4F8] border-[#E6E9F0] text-[#667085]"
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${isOnline ? "bg-[#3F7D1F] animate-pulse" : "bg-[#9CA1B5]"}`} />
                    <span>{isOnline ? "Terminal Online" : "Terminal Offline"}</span>
                    <span className="text-[11px] opacity-75">
                      ({diffMins <= 1 ? "Just now" : `${diffMins}m ago`})
                    </span>
                  </div>
                );
              })()
            ) : (
              <div className="px-3 py-1.5 rounded-[4px] text-[12px] font-medium flex items-center gap-2 bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                <span>Waiting for initial device handshake</span>
              </div>
            )}
          </div>
        </div>

        {/* Device Registration Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Device Serial Number (SN) *
            </label>
            <input
              type="text"
              placeholder="e.g. MB400A1234567"
              value={deviceConfig.serial}
              onChange={(e) => setDeviceConfig({ ...deviceConfig, serial: e.target.value.toUpperCase() })}
              className="w-full h-[40px] px-3 font-mono bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
            />
            <p className="text-[11px] text-[#667085] mt-1">
              From the sticker on the back of the MB400 or in Menu → System Info.
            </p>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#566077] mb-1">
              Terminal Location Label
            </label>
            <input
              type="text"
              placeholder="e.g. Main Entrance"
              value={deviceConfig.label}
              onChange={(e) => setDeviceConfig({ ...deviceConfig, label: e.target.value })}
              className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]"
            />
            <p className="text-[11px] text-[#667085] mt-1">
              Helps identify which physical terminal recorded the punch.
            </p>
          </div>

          <div>
            <Select
              label="Communication Mode"
              value={deviceConfig.transport}
              onChange={async (nextTransport) => {
                if (nextTransport === deviceConfig.transport) return;
                if (hasSavedDevice && deviceConfig.serial.trim()) {
                  const ok = await confirm({
                    title: "Switch Device Communication Mode?",
                    message: `Switching "${deviceConfig.serial}" to ${
                      nextTransport === "adms" ? "Direct Cloud Push (ADMS)" : "Local Network Bridge (Port 4370)"
                    } means the physical terminal must be reconfigured, and punches from the previous mode will be rejected.`,
                    confirmText: "Switch Mode",
                    type: "warning",
                  });
                  if (!ok) return;
                }
                setDeviceConfig({ ...deviceConfig, transport: nextTransport });
              }}
              options={[
                { value: "adms", label: "Direct Cloud Push (ADMS) — Recommended", dot: "#3F7D1F" },
                { value: "lan", label: "Local Network Bridge (Port 4370)", dot: "#3452C8" },
              ]}
            />
            <p className="text-[11px] text-[#667085] mt-1">
              {deviceConfig.transport === "adms" ? "Zero office PC needed; device calls server." : "Requires an office PC running bridge daemon."}
            </p>
          </div>
        </div>

        {/* Mode A: Direct Cloud Push Instructions for MB400 Screen */}
        {deviceConfig.transport === "adms" ? (
          <div className="p-5 bg-[#F7F8FB] rounded-[4px] border border-[#E3E5EA] space-y-3">
            <div className="flex items-center gap-2">
              <Server size={16} className="text-[#7A2FB0]" />
              <h4 className="text-[13px] font-semibold text-[#1B2030]">
                Values to enter on your physical MB400 Screen
              </h4>
            </div>
            <p className="text-[12px] text-[#667085]">
              Press <strong>M/OK</strong> on the MB400 keypad → go to <strong>Comm.</strong> → <strong>Cloud Server Setting</strong> (or <strong>ADMS Setting</strong>), and enter:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 font-mono text-[12px]">
              <div className="p-3 bg-white border border-[#E6E9F0] rounded-[4px]">
                <div className="text-[11px] text-[#667085] font-sans font-medium mb-1">Server Address:</div>
                <div className="text-[#1B2030] font-semibold truncate">
                  {hostInfo.hostname}
                </div>
              </div>

              <div className="p-3 bg-white border border-[#E6E9F0] rounded-[4px]">
                <div className="text-[11px] text-[#667085] font-sans font-medium mb-1">Server Port:</div>
                <div className="text-[#1B2030] font-semibold">
                  {hostInfo.port}
                </div>
              </div>

              <div className="p-3 bg-white border border-[#E6E9F0] rounded-[4px]">
                <div className="text-[11px] text-[#667085] font-sans font-medium mb-1">Enable Domain Name:</div>
                <div className="text-[#7A2FB0] font-semibold">
                  {hostInfo.isDomain ? "ON" : "OFF"}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#667085] pt-1">
              💡 <em>After saving and rebooting the MB400, the cloud icon on the terminal display will turn green, indicating the live connection is established.</em>
            </p>
          </div>
        ) : (
          /* Mode B: Local Network Bridge Key & Instructions */
          <div className="p-5 bg-[#F7F8FB] rounded-[4px] border border-[#E3E5EA] space-y-4">
            <div>
              <h4 className="text-[13px] font-semibold text-[#1B2030]">Local Network Bridge Configuration</h4>
              <p className="text-[12px] text-[#667085] mt-0.5">
                Run the bridge daemon on any PC connected to the same office Wi-Fi as your MB400:
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#566077] mb-1">
                Biometric Authorization Secret Key
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={settings.biometricSecretKey}
                  className="w-full h-[38px] px-3 font-mono text-[12px] bg-white border border-[#D5DAE5] rounded-[4px] text-[#1B2030] select-all"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-[38px] px-4 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F3F4F8] text-[#1B2030] text-[12px] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedKey ? <Check size={14} className="text-[#3F7D1F]" /> : <Copy size={14} />}
                  <span>{copiedKey ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            <div className="text-[12px] text-[#4F586D] space-y-1">
              <p>Target Cloud URL: <code className="text-[#7A2FB0]">{hostInfo.origin}/api/v1/hr/attendance/biometric</code></p>
              <p>Header: <code className="text-[#7A2FB0]">x-biometric-key: {settings.biometricSecretKey}</code></p>
            </div>
          </div>
        )}
      </div>

      {/* Section 3: Automated Backup & Disaster Recovery */}
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Database size={20} className="text-[#7A2FB0]" />
              <h2 className="text-[18px] font-semibold text-[#1B2030]">Backup & Disaster Recovery Center</h2>
            </div>
            <p className="text-[13px] text-[#667085] mt-1">
              Automated database snapshots, retention purge policies, and one-click restore.
            </p>
          </div>

          <button
            type="button"
            onClick={handleTakeBackup}
            disabled={isBackingUp}
            className="h-[40px] px-5 rounded-[4px] bg-[#9B51E0] text-white hover:bg-[#8A3ED0] text-[13px] font-medium flex items-center gap-2 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
          >
            <ShieldCheck size={16} />
            <span>{isBackingUp ? "Creating Snapshot..." : "Take Backup Now"}</span>
          </button>
        </div>

        {backupMessage && (
          <div className="p-3 bg-[#EDE3F8] border border-[#7A2FB0]/30 text-[#7A2FB0] text-[13px] rounded-[4px] flex items-center gap-2">
            <Check size={16} />
            <span>{backupMessage}</span>
          </div>
        )}

        {/* Schedule & Retention Form */}
        <div className="p-5 bg-[#F7F8FB] rounded-[4px] border border-[#E3E5EA] space-y-4">
          <h3 className="text-[14px] font-semibold text-[#1B2030]">Configurable Automated Schedule</h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <Select
                label="Backup Frequency"
                value={backupConfig.frequency}
                onChange={(val) => setBackupConfig({ ...backupConfig, frequency: val })}
                options={[
                  { value: "daily", label: "Daily" },
                  { value: "weekly", label: "Weekly" },
                  { value: "monthly", label: "Monthly" },
                ]}
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#566077] mb-1">
                Execution Time
              </label>
              <input
                type="time"
                value={backupConfig.time}
                onChange={(e) => setBackupConfig({ ...backupConfig, time: e.target.value })}
                className="w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#9B51E0]"
              />
            </div>

            <div>
              <Select
                label="Retention Period"
                value={backupConfig.retentionDays}
                onChange={(val) => setBackupConfig({ ...backupConfig, retentionDays: Number(val) })}
                options={[
                  { value: 7, label: "Keep for 7 Days" },
                  { value: 14, label: "Keep for 14 Days" },
                  { value: 30, label: "Keep for 30 Days (Recommended)" },
                  { value: 60, label: "Keep for 60 Days" },
                  { value: 90, label: "Keep for 90 Days" },
                  { value: 180, label: "Keep for 180 Days" },
                ]}
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handleSaveSchedule}
                className="w-full h-[38px] rounded-[4px] bg-white border border-[#D5DAE5] hover:bg-[#F3F4F8] text-[#1B2030] text-[13px] font-medium transition-colors cursor-pointer"
              >
                Update Schedule
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#667085]">
            * Automatic retention policy: Snapshots older than <strong>{backupConfig.retentionDays} days</strong> are automatically pruned to prevent disk consumption.
          </p>
        </div>

        {/* Existing Backups Table */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[14px] font-semibold text-[#1B2030]">Available Snapshot Archives ({backups.length})</h3>
            <button
              type="button"
              onClick={fetchBackups}
              className="text-[#667085] hover:text-[#1B2030] text-[12px] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} className={backupLoading ? "animate-spin" : ""} />
              <span>Refresh list</span>
            </button>
          </div>

          <div className="border border-[#E6E9F0] rounded-[4px] overflow-hidden">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Backup File</th>
                  <th className="py-2.5 px-4 font-medium">Date & Time</th>
                  <th className="py-2.5 px-4 font-medium">Archive Size</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F2F6]">
                {backupLoading && backups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#667085]">
                      Loading backups...
                    </td>
                  </tr>
                ) : backups.length > 0 ? (
                  backups.map((b) => (
                    <tr key={b.filename} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-2.5 px-4 font-mono font-medium text-[#1B2030]">
                        {b.filename}
                      </td>
                      <td className="py-2.5 px-4 text-[#4F586D] tabular-nums">
                        {new Date(b.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-[#4F586D] tabular-nums">
                        {b.sizeFormatted}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <a
                            href={`/api/v1/hr/backups/${b.filename}`}
                            download={b.filename}
                            className="p-1 text-[#667085] hover:text-[#7A2FB0] transition-colors"
                            title="Download backup file"
                          >
                            <Download size={15} />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRestore(b.filename)}
                            disabled={restoringFile === b.filename}
                            className="p-1 text-[#667085] hover:text-[#D97706] transition-colors cursor-pointer"
                            title="Restore this backup"
                          >
                            <RotateCcw size={15} className={restoringFile === b.filename ? "animate-spin" : ""} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBackup(b.filename)}
                            className="p-1 text-[#667085] hover:text-[#EF4444] transition-colors cursor-pointer"
                            title="Delete backup"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  /* Type C: Inline table */
                  <EmptyState
                    variant="inline"
                    colSpan={4}
                    title="No backup archives taken yet"
                    description="Automated snapshots and manual backups will be listed here."
                  />
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
