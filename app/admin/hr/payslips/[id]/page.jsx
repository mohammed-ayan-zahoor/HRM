"use client";

import React, { useState, use } from "react";
import Sidebar from "@/components/hrm/Sidebar";
import Header from "@/components/hrm/Header";
import PayslipDocumentView from "@/components/hrm/PayslipDocumentView";

export default function PayslipDetailPage({ params }) {
  const resolvedParams = use(params);
  const slipId = resolvedParams?.id || "PS-2026-04-01";

  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  return (
    <div className="min-h-screen bg-[#F7F8FB] flex">
      {/* 240px Sidebar (hidden during window.print()) */}
      <div className="print:hidden">
        <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0 print:pl-0">
        {/* Header (hidden during print) */}
        <div className="print:hidden">
          <Header
            onMenuClick={() => setMobileOpen(true)}
            globalSearch={globalSearch}
            setGlobalSearch={setGlobalSearch}
          />
        </div>

        {/* Payslip Document Canvas */}
        <main className="flex-1">
          <PayslipDocumentView slipId={slipId} />
        </main>
      </div>
    </div>
  );
}
