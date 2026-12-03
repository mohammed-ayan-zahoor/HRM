"use client";

import React, { useState, useMemo } from "react";
import { Clock, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import Spinner from "@/components/shared/Spinner";
import { RefreshBar, SkeletonTableRows, ErrorState } from "@/components/shared/Skeleton";
import { useFetchStatus } from "@/hooks/useFetchStatus";

function getWeekDates(weekOffset = 0) {
  const istToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const base = new Date(`${istToday}T00:00:00.000+05:30`);
  const day = base.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  base.setDate(base.getDate() + diffToMon + weekOffset * 7);

  return Array.from({ length: 5 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
    const short = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    return { ymd, short };
  });
}

export default function TimeSheetView() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [staffList, setStaffList] = useState([]);
  const weekDates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);

  const {
    status: fetchStatus,
    error: fetchError,
    showSkeleton,
    isRefreshing,
    refetch: fetchStaff,
  } = useFetchStatus(async (signal) => {
    const dayResponses = await Promise.all(
      weekDates.map((d) => fetch(`/api/v1/hr/attendance?date=${d.ymd}`, { signal }))
    );
    if (dayResponses.some((r) => !r.ok)) throw new Error("Failed to load timesheet");
    const dayPayloads = await Promise.all(dayResponses.map((r) => r.json()));

    const byStaff = new Map();
    const dayKeys = ["monHours", "tueHours", "wedHours", "thuHours", "friHours"];

    dayPayloads.forEach((payload, dayIdx) => {
      (payload.records || []).forEach((rec) => {
        const s = rec.staff;
        if (!s?._id) return;
        if (!byStaff.has(s._id)) {
          byStaff.set(s._id, {
            ...s,
            monHours: null,
            tueHours: null,
            wedHours: null,
            thuHours: null,
            friHours: null,
            _totalNum: 0,
          });
        }
        const entry = byStaff.get(s._id);
        const hrs = Number(rec.workingHours) || 0;
        if (hrs > 0) {
          entry[dayKeys[dayIdx]] = `${hrs}h`;
          entry._totalNum += hrs;
        }
      });
    });

    const list = Array.from(byStaff.values()).map((entry) => ({
      ...entry,
      weeklyTotal: entry._totalNum > 0 ? `${Number(entry._totalNum.toFixed(1))}h` : "—",
    }));
    setStaffList(list);
    return list;
  }, [weekOffset]);

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1B2030] leading-[1.15]">
            Weekly Time Sheet
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Weekly recorded work durations and active project logs across departments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-white border border-[#E6E9F0] rounded-[4px] h-[36px] px-1">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Previous week"
              className="p-1.5 text-[#667085] hover:text-[#1B2030] rounded-[3px] hover:bg-[#F3F4F8] cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="px-2.5 text-[12px] font-medium text-[#1B2030] tabular-nums whitespace-nowrap">
              {weekDates[0].short} – {weekDates[4].short}
            </span>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              disabled={weekOffset >= 0}
              aria-label="Next week"
              className="p-1.5 text-[#667085] hover:text-[#1B2030] rounded-[3px] hover:bg-[#F3F4F8] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          {weekOffset !== 0 && (
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="h-[36px] px-2.5 text-[12px] font-medium text-[#7A2FB0] hover:bg-[#EDE3F8] rounded-[4px] border border-[#E6E9F0] bg-white cursor-pointer"
            >
              This Week
            </button>
          )}
          <button
            onClick={fetchStaff}
            disabled={isRefreshing}
            className="h-[36px] text-[#667085] hover:text-[#1B2030] px-3 rounded-[4px] border border-[#E6E9F0] bg-white transition-colors flex items-center gap-1.5 text-[12px] disabled:opacity-60 cursor-pointer"
            title="Refresh timesheet"
          >
            {isRefreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>
        </div>
      </div>

      <RefreshBar active={isRefreshing} />

      {fetchStatus === "error" ? (
        <ErrorState title="Couldn't load timesheet" message={fetchError} onRetry={fetchStaff} />
      ) : (
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] overflow-hidden">
        <div className="p-4 border-b border-[#E6E9F0] flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1B2030]">
            <Clock size={16} className="text-[#9B51E0]" />
            <span>Active Team Hours Matrix</span>
          </div>
          <span className="text-[12px] text-[#667085]">{staffList.length} Active Members</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-[#F7F8FB] border-b border-[#E6E9F0] text-[#667085]">
              <tr>
                <th className="py-2.5 px-4 font-medium">Employee</th>
                <th className="py-2.5 px-4 font-medium">Department</th>
                <th className="py-2.5 px-4 font-medium">Mon</th>
                <th className="py-2.5 px-4 font-medium">Tue</th>
                <th className="py-2.5 px-4 font-medium">Wed</th>
                <th className="py-2.5 px-4 font-medium">Thu</th>
                <th className="py-2.5 px-4 font-medium">Fri</th>
                <th className="py-2.5 px-4 font-medium text-right">Weekly Total</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#F0F2F6] transition-opacity duration-150 ${isRefreshing ? "opacity-60" : "opacity-100"}`}>
              {fetchStatus === "loading" ? (
                showSkeleton ? <SkeletonTableRows rows={5} cols={8} withAvatar={true} /> : null
              ) : staffList.length > 0 ? (
                staffList.map((s) => {
                  const p = s.profile || {};
                  const name = `${p.firstName || ""} ${p.lastName || ""}`.trim() || s.email;
                  const role = s.hrDetails?.designation?.name || "Staff";
                  const avatar = p.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${s._id}`;
                  const dept = s.department?.name || "General";

                  return (
                    <tr key={s._id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full overflow-hidden bg-[#EDE3F8] shrink-0">
                            <img src={avatar} alt={name} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <div className="font-semibold text-[#1B2030]">{name}</div>
                            <div className="text-[11px] text-[#667085]">{role}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#4F586D]">{dept}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7186]">{s.monHours || "—"}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7186]">{s.tueHours || "—"}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7186]">{s.wedHours || "—"}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7186]">{s.thuHours || "—"}</td>
                      <td className="py-3 px-4 tabular-nums text-[#6B7186]">{s.friHours || "—"}</td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-[#1B2030] text-right">{s.weeklyTotal || "—"}</td>
                    </tr>
                  );
                })
              ) : (
                /* Type C: Inline table */
                <EmptyState
                  variant="inline"
                  colSpan={8}
                  title="No employees enrolled in timesheet tracking"
                  description="Weekly employee working hour summaries will appear once attendance is logged."
                />
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
