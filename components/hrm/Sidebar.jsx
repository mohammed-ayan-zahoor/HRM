"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Users,
  Plane,
  Clock,
  CalendarCheck,
  FileBarChart2,
  CircleDollarSign,
  Building2,
  ChevronDown,
} from "lucide-react";

export default function Sidebar({ mobileOpen, setMobileOpen }) {
  const pathname = usePathname() || "";

  const isDashboard = pathname === "/dashboard";
  const isEmployees = pathname === "/" || pathname.startsWith("/admin/hr/staff");
  const isLeaves = pathname.startsWith("/admin/hr/leave-requests");
  const isTimeTracking = pathname.startsWith("/admin/hr/time-tracking");
  const isAttendance = pathname.startsWith("/admin/hr/attendance");
  const isReports = pathname.startsWith("/admin/hr/reports");
  const isPayroll =
    pathname.startsWith("/admin/hr/payslips") ||
    pathname.startsWith("/admin/hr/salary-components") ||
    pathname.startsWith("/admin/hr/payroll-settings");
  const isOrg =
    pathname.startsWith("/admin/departments") ||
    pathname.startsWith("/admin/hr/designations") ||
    pathname.startsWith("/admin/hr/leave-types") ||
    pathname.startsWith("/admin/hr/settings");

  const [payrollExpanded, setPayrollExpanded] = useState(isPayroll);
  const [orgExpanded, setOrgExpanded] = useState(isOrg);

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-[240px] bg-white border-r border-[#E6E9F0] flex flex-col shrink-0 select-none transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand Logo */}
        <div className="h-[72px] px-6 flex items-center gap-3 border-b border-[#E6E9F0]">
          <Link href="/" className="flex items-center gap-2.5">
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0"
            >
              <defs>
                <linearGradient
                  id="logoGrad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#F0457A" />
                  <stop offset="100%" stopColor="#7B2FBE" />
                </linearGradient>
              </defs>
              <polygon
                points="4,6 18,32 32,6 24,6 18,20 12,6"
                fill="url(#logoGrad)"
              />
              <polygon
                points="13,6 18,17 23,6"
                fill="#F0457A"
                opacity="0.3"
              />
            </svg>
            <span className="text-[20px] font-bold tracking-tight text-[#1B2030] font-sans">
              Valueans
            </span>
          </Link>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {/* Dashboard */}
          <Link
            href="/dashboard"
            aria-current={isDashboard ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isDashboard
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <LayoutGrid
              size={20}
              className={`shrink-0 ${isDashboard ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isDashboard ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isDashboard ? "font-semibold" : "font-medium"}`}>
              Dashboard
            </span>
          </Link>

          {/* Employees */}
          <Link
            href="/"
            aria-current={isEmployees ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isEmployees
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <Users
              size={20}
              className={`shrink-0 ${isEmployees ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isEmployees ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isEmployees ? "font-semibold" : "font-medium"}`}>
              Employees
            </span>
          </Link>

          {/* Leaves */}
          <Link
            href="/admin/hr/leave-requests"
            aria-current={isLeaves ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isLeaves
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <Plane
              size={20}
              className={`shrink-0 ${isLeaves ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isLeaves ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isLeaves ? "font-semibold" : "font-medium"}`}>
              Leaves
            </span>
          </Link>

          {/* Time Tracking */}
          <Link
            href="/admin/hr/time-tracking"
            aria-current={isTimeTracking ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isTimeTracking
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <Clock
              size={20}
              className={`shrink-0 ${isTimeTracking ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isTimeTracking ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isTimeTracking ? "font-semibold" : "font-medium"}`}>
              Time Tracking
            </span>
          </Link>

          {/* Attendance */}
          <Link
            href="/admin/hr/attendance"
            aria-current={isAttendance ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isAttendance
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <CalendarCheck
              size={20}
              className={`shrink-0 ${isAttendance ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isAttendance ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isAttendance ? "font-semibold" : "font-medium"}`}>
              Attendance
            </span>
          </Link>

          {/* Reports */}
          <Link
            href="/admin/hr/reports"
            aria-current={isReports ? "page" : undefined}
            className={`h-[44px] px-[14px] flex items-center gap-3 rounded-[4px] transition-colors ${
              isReports
                ? "bg-[#EDE3F8] text-[#7A2FB0]"
                : "text-[#2B3147] hover:bg-[#F3F4F8]"
            }`}
          >
            <FileBarChart2
              size={20}
              className={`shrink-0 ${isReports ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
              strokeWidth={isReports ? 2.2 : 2}
            />
            <span className={`text-[15px] leading-[1.3] ${isReports ? "font-semibold" : "font-medium"}`}>
              Reports
            </span>
          </Link>

          {/* Payroll (Collapsible) */}
          <div>
            <button
              type="button"
              onClick={() => setPayrollExpanded(!payrollExpanded)}
              className={`w-full h-[44px] px-[14px] flex items-center justify-between rounded-[4px] transition-colors ${
                isPayroll
                  ? "bg-[#EDE3F8] text-[#7A2FB0]"
                  : "text-[#2B3147] hover:bg-[#F3F4F8]"
              }`}
            >
              <div className="flex items-center gap-3">
                <CircleDollarSign
                  size={20}
                  className={`shrink-0 ${isPayroll ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
                  strokeWidth={isPayroll ? 2.2 : 2}
                />
                <span className={`text-[15px] leading-[1.3] ${isPayroll ? "font-semibold" : "font-medium"}`}>
                  Payroll
                </span>
              </div>
              <ChevronDown
                size={16}
                className={`text-[#667085] transition-transform duration-200 ${
                  payrollExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {payrollExpanded && (
              <div className="pt-1 pb-1 pl-[46px] space-y-0.5">
                <Link
                  href="/admin/hr/payslips"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname === "/admin/hr/payslips"
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Manage payroll
                </Link>
                <Link
                  href="/admin/hr/salary-components"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname === "/admin/hr/salary-components"
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Salary components
                </Link>
                <Link
                  href="/admin/hr/payroll-settings"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname === "/admin/hr/payroll-settings"
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Payroll settings
                </Link>
              </div>
            )}
          </div>

          {/* Organization (Section B4: accordion placed last) */}
          <div>
            <button
              type="button"
              onClick={() => setOrgExpanded(!orgExpanded)}
              className={`w-full h-[44px] px-[14px] flex items-center justify-between rounded-[4px] transition-colors ${
                isOrg
                  ? "bg-[#EDE3F8] text-[#7A2FB0]"
                  : "text-[#2B3147] hover:bg-[#F3F4F8]"
              }`}
            >
              <div className="flex items-center gap-3">
                <Building2
                  size={20}
                  className={`shrink-0 ${isOrg ? "text-[#8E3FC4]" : "text-[#4F5B93]"}`}
                  strokeWidth={isOrg ? 2.2 : 2}
                />
                <span className={`text-[15px] leading-[1.3] ${isOrg ? "font-semibold" : "font-medium"}`}>
                  Organization
                </span>
              </div>
              <ChevronDown
                size={16}
                className={`text-[#667085] transition-transform duration-200 ${
                  orgExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {orgExpanded && (
              <div className="pt-1 pb-1 pl-[46px] space-y-0.5">
                <Link
                  href="/admin/departments"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname.startsWith("/admin/departments")
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Departments & Shifts
                </Link>
                <Link
                  href="/admin/hr/designations"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname.startsWith("/admin/hr/designations")
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Designations
                </Link>
                <Link
                  href="/admin/hr/leave-types"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname.startsWith("/admin/hr/leave-types")
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  Leave types
                </Link>
                <Link
                  href="/admin/hr/settings"
                  className={`h-[36px] flex items-center text-[14px] transition-colors ${
                    pathname.startsWith("/admin/hr/settings")
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#2B3147] font-normal hover:text-[#7A2FB0]"
                  }`}
                >
                  HR settings
                </Link>
              </div>
            )}
          </div>
        </nav>
      </aside>
    </>
  );
}
