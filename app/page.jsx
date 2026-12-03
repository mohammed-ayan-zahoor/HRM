"use client";

import React, { useState } from "react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import EmployeesDirectory from "@/components/hrm/EmployeesDirectory";

export default function HRMApp() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      {/* 240px Sidebar */}
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />

      {/* Main Content Area (Offset by 240px on lg screens) */}
      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0">
        {/* 72px Header */}
        <Header
          onMenuClick={() => setMobileOpen(true)}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
        />

        {/* Canvas / Employees Screen */}
        <main className="flex-1">
          <EmployeesDirectory globalSearch={globalSearch} />
        </main>
      </div>
    </div>
  );
}
