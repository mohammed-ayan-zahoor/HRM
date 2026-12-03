"use client";

import React from "react";
import Link from "next/link";
import { RefreshCw, Check } from "lucide-react";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonStatTiles, SkeletonForm, ErrorState } from "@/components/shared/Skeleton";
import { Sparkline, SegmentedBar, ATTENDANCE_COLORS } from "@/components/ui/MicroCharts";
import { formatTimeDisplay } from "@/lib/timeFormat";
import { useFetchStatus } from "@/hooks/useFetchStatus";

const PAYROLL_PILL = {
  "Not started": "bg-[#F3F4F8] text-[#4F586D]",
  Draft: "bg-[#FEF3C7] text-[#B45309]",
  Partial: "bg-[#E8EDFA] text-[#3452C8]",
  Paid: "bg-[#3F7D1F]/10 text-[#3F7D1F]",
};

export default function DashboardView() {
  const {
    data,
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchDashboardData,
  } = useFetchStatus(async (signal) => {
    const res = await fetch("/api/v1/hr/dashboard", { signal });
    if (!res.ok) throw new Error("Failed to load dashboard overview");
    return res.json();
  }, []);

  const updatedLabel = data?.updatedAt
    ? `Updated ${new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(data.updatedAt))}`
    : "Loading summary…";

  const headcount = data?.headcount || { total: 0, joinedThisMonth: 0, leftThisMonth: 0, sparkline: [] };
  const attendance = data?.attendance || { present: 0, late: 0, onLeave: 0, notInYet: 0, accountedIn: 0, recentPunches: [] };
  const leaves = data?.leaves || { pendingCount: 0, oldestWaitingDays: 0, requesters: [] };
  const payroll = data?.payroll || { status: "Not started", netTotal: 0, monthLabel: "", payDateLabel: "", daysUntilPayday: 0 };
  const attentionItems = data?.attentionItems || [];
  const setupChecklist = data?.setupChecklist || [];

  const leaveOverdue = leaves.pendingCount > 0 && leaves.oldestWaitingDays >= 2;

  const headcountContext =
    headcount.joinedThisMonth > 0 || headcount.leftThisMonth > 0
      ? `+${headcount.joinedThisMonth} joined, ${headcount.leftThisMonth} left this month`
      : "No change this month";

  const attendanceSegments = [
    { key: "ontime", label: "on time", value: attendance.present, color: ATTENDANCE_COLORS.present },
    { key: "late", label: "late", value: attendance.late, color: ATTENDANCE_COLORS.late },
    { key: "leave", label: "on leave", value: attendance.onLeave, color: ATTENDANCE_COLORS.leave },
    { key: "notIn", label: "not in yet", value: attendance.notInYet, color: ATTENDANCE_COLORS.notIn, striped: true },
  ];

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            HR Overview
          </h1>
          <p className="text-[13px] text-[#667085] mt-1 tabular-nums">
            {updatedLabel}
          </p>
        </div>

        <button
          onClick={fetchDashboardData}
          disabled={isRefreshing}
          className="text-[#667085] hover:text-[#1B2030] px-3 py-2 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] font-medium disabled:opacity-60 cursor-pointer self-start sm:self-auto"
          title="Refresh dashboard"
        >
          {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
          <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
        </button>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "loading" ? (
        showSkeleton ? (
          <div className="space-y-6">
            <SkeletonStatTiles count={4} />
            <SkeletonForm fields={4} />
          </div>
        ) : null
      ) : fetchStatus === "error" ? (
        <ErrorState title="Couldn't load dashboard" message={fetchError} onRetry={fetchDashboardData} />
      ) : headcount.total === 0 ? (
        /* Brand-new organization: Setup Checklist instead of 4 empty zero tiles */
        <div
          className={`bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-5 transition-opacity duration-150 ${
            isRefreshing ? "opacity-60" : "opacity-100"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F0F2F6] pb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#1B2030]">
                Set up your workspace
              </h2>
              <p className="text-[13px] text-[#667085] mt-0.5">
                Complete these steps to start tracking attendance, leaves, and monthly payroll.
              </p>
            </div>
            <span className="text-[12px] font-medium text-[#667085] tabular-nums">
              {setupChecklist.filter((s) => s.done).length} of {setupChecklist.length} complete
            </span>
          </div>

          <div className="divide-y divide-[#F0F2F6]">
            {setupChecklist.map((step, idx) => (
              <div
                key={step.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`w-6 h-6 rounded-full text-[12px] font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                      step.done
                        ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                        : "bg-[#F3F4F8] text-[#4F586D]"
                    }`}
                  >
                    {step.done ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
                  </span>
                  <div>
                    <div
                      className={`text-[14px] font-medium ${
                        step.done ? "text-[#667085] line-through" : "text-[#1B2030]"
                      }`}
                    >
                      {step.title}
                    </div>
                    <div className="text-[12px] text-[#667085] mt-0.5">
                      {step.description}
                    </div>
                  </div>
                </div>
                {!step.done && (
                  <Link
                    href={step.href}
                    className="text-[13px] font-semibold text-[#7A2FB0] hover:underline shrink-0 self-start sm:self-center"
                  >
                    {step.cta} →
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          className={`space-y-6 transition-opacity duration-150 ${
            isRefreshing ? "opacity-60" : "opacity-100"
          }`}
        >
          {/* 4 Metric Tiles — Data visuals only, zero decorative icon boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Tile 1: Headcount + 12-month Sparkline */}
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[12px] font-medium text-[#667085]">
                    Headcount
                  </span>
                  <div className="text-[30px] font-bold text-[#1B2030] mt-1 tabular-nums leading-none">
                    {headcount.total}
                  </div>
                </div>
                <Sparkline values={headcount.sparkline} step label="Headcount, last 12 months" />
              </div>
              <div className="mt-4 pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#667085] truncate tabular-nums">{headcountContext}</span>
                <Link href="/" className="text-[#7A2FB0] font-medium hover:underline shrink-0">
                  Directory →
                </Link>
              </div>
            </div>

            {/* Tile 2: Present Today + Thin Stacked Breakdown Bar */}
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between">
              <div>
                <span className="text-[12px] font-medium text-[#667085]">
                  Present today
                </span>
                <div className="mt-1 flex items-baseline gap-1.5 leading-none">
                  <span className="text-[30px] font-bold text-[#1B2030] tabular-nums">
                    {attendance.accountedIn}
                  </span>
                  <span className="text-[14px] text-[#667085] tabular-nums">
                    of {headcount.total}
                  </span>
                </div>
                <div className="mt-3">
                  <SegmentedBar segments={attendanceSegments} />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-[#667085] tabular-nums leading-snug">
                  {attendance.late} late · {attendance.onLeave} leave · {attendance.notInYet} not in
                </span>
                <Link
                  href="/admin/hr/attendance"
                  className="text-[#7A2FB0] font-medium hover:underline shrink-0"
                >
                  Attendance →
                </Link>
              </div>
            </div>

            {/* Tile 3: Pending Leaves + Requester Avatar Stack */}
            <div
              className={`bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between ${
                leaveOverdue ? "border-l-[3px] border-l-[#D97706]" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[12px] font-medium text-[#667085]">
                    Pending leaves
                  </span>
                  <div
                    className={`text-[30px] font-bold mt-1 tabular-nums leading-none ${
                      leaveOverdue ? "text-[#B45309]" : "text-[#1B2030]"
                    }`}
                  >
                    {leaves.pendingCount}
                  </div>
                </div>
                {leaves.requesters.length > 0 && (
                  <div className="flex -space-x-2 pt-1">
                    {leaves.requesters.map((req, idx) => (
                      <div
                        key={idx}
                        title={req.name}
                        className="w-7 h-7 rounded-full border-2 border-white bg-[#EDE3F8] text-[#7A2FB0] text-[10px] font-semibold flex items-center justify-center overflow-hidden"
                      >
                        {req.avatar ? (
                          <img src={req.avatar} alt={req.name} className="w-full h-full object-cover" />
                        ) : (
                          req.initials
                        )}
                      </div>
                    ))}
                    {leaves.pendingCount > leaves.requesters.length && (
                      <div className="w-7 h-7 rounded-full border-2 border-white bg-[#F3F4F8] text-[#4F586D] text-[10px] font-semibold flex items-center justify-center tabular-nums">
                        +{leaves.pendingCount - leaves.requesters.length}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="mt-4 pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#667085] truncate tabular-nums">
                  {leaves.pendingCount === 0
                    ? "No requests waiting"
                    : leaves.oldestWaitingDays > 0
                    ? `Oldest waiting ${leaves.oldestWaitingDays}d`
                    : "Submitted today"}
                </span>
                <Link
                  href="/admin/hr/leave-requests"
                  className="text-[#7A2FB0] font-medium hover:underline shrink-0"
                >
                  Review →
                </Link>
              </div>
            </div>

            {/* Tile 4: Monthly Payroll + Status Pill */}
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[12px] font-medium text-[#667085]">
                    Payroll · {payroll.monthLabel}
                  </span>
                  <div className="text-[26px] font-bold text-[#1B2030] mt-1 tabular-nums leading-none">
                    {payroll.netTotal > 0
                      ? `₹${payroll.netTotal.toLocaleString("en-IN")}`
                      : payroll.payDateLabel}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold shrink-0 ${
                    PAYROLL_PILL[payroll.status] || PAYROLL_PILL["Not started"]
                  }`}
                >
                  {payroll.status}
                </span>
              </div>
              <div className="mt-4 pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#667085] truncate tabular-nums">
                  Pay date {payroll.payDateLabel} · in {payroll.daysUntilPayday}d
                </span>
                <Link
                  href="/admin/hr/payslips"
                  className="text-[#7A2FB0] font-medium hover:underline shrink-0"
                >
                  Payroll →
                </Link>
              </div>
            </div>
          </div>

          {/* Lower Split: Today's Punches + Needs Attention Inbox */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 cols: Recent Check-ins */}
            <div className="lg:col-span-2 bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#1B2030]">
                  Today&apos;s check-ins
                </h2>
                <Link
                  href="/admin/hr/attendance"
                  className="text-[13px] text-[#7A2FB0] font-medium hover:underline"
                >
                  View all →
                </Link>
              </div>

              <div className="divide-y divide-[#F0F2F6]">
                {attendance.recentPunches.length > 0 ? (
                  attendance.recentPunches.map((p, i) => (
                    <div
                      key={i}
                      className="py-3 flex items-center justify-between text-[13px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-[#EDE3F8] text-[#7A2FB0] text-[11px] font-semibold flex items-center justify-center overflow-hidden shrink-0">
                          {p.avatar ? (
                            <img src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            p.initials
                          )}
                        </div>
                        <span className="font-medium text-[#1B2030] truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <span className="tabular-nums text-[#4F586D]">{formatTimeDisplay(p.time)}</span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium ${
                            p.status === "Present"
                              ? "bg-[#3F7D1F]/10 text-[#3F7D1F]"
                              : p.status === "Late"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : "bg-[#EDE3F8] text-[#7A2FB0]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.status === "Present"
                                ? "bg-[#3F7D1F]"
                                : p.status === "Late"
                                ? "bg-[#D97706]"
                                : "bg-[#7A2FB0]"
                            }`}
                          />
                          {p.status}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-[13px] text-[#667085]">
                    No check-ins recorded for today yet.
                  </div>
                )}
              </div>
            </div>

            {/* Right col: Needs Attention Inbox */}
            <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#1B2030]">
                  Needs attention
                </h2>
                {attentionItems.length > 0 && (
                  <span className="text-[12px] font-semibold text-[#B45309] tabular-nums">
                    {attentionItems.length}
                  </span>
                )}
              </div>

              {attentionItems.length > 0 ? (
                <div className="divide-y divide-[#F0F2F6]">
                  {attentionItems.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            item.severity === "warning"
                              ? "bg-[#D97706]"
                              : "bg-[#98A2B3]"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[#1B2030]">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[#667085] mt-0.5">
                            {item.meta}
                          </div>
                        </div>
                      </div>
                      <Link
                        href={item.href}
                        className="text-[12px] font-semibold text-[#7A2FB0] hover:underline shrink-0 mt-0.5"
                      >
                        {item.cta} →
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-[13px] text-[#667085]">
                  All caught up — no pending HR actions.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
