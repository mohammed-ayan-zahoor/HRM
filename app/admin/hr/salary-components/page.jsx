"use client";

import React, { useState } from "react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import SalaryComponentsView from "@/components/hrm/SalaryComponentsView";

export default function SalaryComponentsPage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0">
        <Header
          onMenuClick={() => setMobileOpen(true)}
          globalSearch={globalSearch}
          setGlobalSearch={setGlobalSearch}
        />
        <main className="flex-1">
          <SalaryComponentsView />
        </main>
      </div>
    </div>
  );
}
