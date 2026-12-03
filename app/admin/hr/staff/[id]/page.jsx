"use client";

import React, { useState, use } from "react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import EmployeeProfileView from "@/components/hrm/EmployeeProfileView";

export default function StaffProfilePage({ params }) {
  const resolvedParams = use(params);
  const employeeId = resolvedParams?.id || "emp-1";

  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      {/* 240px Sidebar */}
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0">
        {/* Header */}
        <Header
          onMenuClick={() => setMobileOpen(true)}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
        />

        {/* Profile Canvas */}
        <main className="flex-1">
          <EmployeeProfileView employeeId={employeeId} />
        </main>
      </div>
    </div>
  );
}
