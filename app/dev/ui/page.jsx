"use client";

import React, { useState, useRef, useMemo } from "react";
import Select from "@/components/ui/Select";
import { PortalRootProvider } from "@/components/ui/PortalRoot";
import { X } from "lucide-react";

export default function DevUiDemoPage() {
  const [statusVal, setStatusVal] = useState("present");
  const [modalVal, setModalVal] = useState("");
  const [largeVal, setLargeVal] = useState("emp-01");
  const [bottomVal, setBottomVal] = useState("adms");
  const [errorVal, setErrorVal] = useState("");
  const [emptyActionFired, setEmptyActionFired] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const modalPortalRef = useRef(null);

  const statusOptions = [
    { value: "present", label: "Present", dot: "#3F7D1F" },
    { value: "late", label: "Late Arrival", dot: "#D97706" },
    { value: "half_day", label: "Half Day", dot: "#3452C8" },
    { value: "absent", label: "Absent", dot: "#EF4444" },
    { value: "on_leave", label: "On Leave", dot: "#7A2FB0" },
  ];

  const largeOptions = useMemo(
    () =>
      Array.from({ length: 55 }, (_, i) => ({
        value: `emp-${String(i + 1).padStart(2, "0")}`,
        label: `Employee ${String(i + 1).padStart(2, "0")} — ${
          ["Aman Gupta", "Priya Nair", "Rahul Sharma", "Neha Verma", "Vikram Rao"][i % 5]
        }`,
        subtitle: `Biometric PIN: ${1000 + i}`,
        dot: i % 3 === 0 ? "#3F7D1F" : "#7A2FB0",
      })),
    []
  );

  const transportOptions = [
    { value: "adms", label: "Direct Cloud Push (ADMS)", dot: "#3F7D1F" },
    { value: "lan", label: "Local Network Bridge (Port 4370)", dot: "#3452C8" },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FB] p-6 sm:p-10 space-y-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-[24px] font-semibold text-[#1B2030]">
            Valueans UI — Select Component Verification
          </h1>
          <p className="text-[13px] text-[#667085] mt-1">
            Verification harness for portal clipping, viewport flip, 50+ search, keyboard/typeahead, error state, and mobile bottom sheet.
          </p>
        </div>

        {/* 1. Status Dots + Typeahead (no search) */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            1. Status Dots + Keyboard Typeahead (5 options, search hidden)
          </h2>
          <Select
            id="demo-status-select"
            label="Attendance Status"
            options={statusOptions}
            value={statusVal}
            onChange={setStatusVal}
          />
        </div>

        {/* 2. 50+ Options with Search + Scroll */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            2. 55 Options with Auto-Search & Subtitles
          </h2>
          <Select
            id="demo-large-select"
            label="Select Employee (55 items)"
            options={largeOptions}
            value={largeVal}
            onChange={setLargeVal}
            placeholder="Choose an employee..."
          />
        </div>

        {/* 3. Error State with aria-invalid */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            3. Validation Error State (noValidate + aria-invalid)
          </h2>
          <Select
            id="demo-error-select"
            label="Department *"
            options={[
              { value: "eng", label: "Engineering" },
              { value: "hr", label: "Human Resources" },
            ]}
            value={errorVal}
            onChange={setErrorVal}
            placeholder="Select Department"
            error={!errorVal ? "Please select a department before saving." : undefined}
          />
        </div>

        {/* 4. Modal with overflow-hidden */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            4. Modal with overflow-hidden + Esc Handling
          </h2>
          <button
            id="open-demo-modal-btn"
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="btn-cta h-[40px] px-5"
          >
            Open overflow-hidden Modal
          </button>
        </div>

        {/* 5. Empty, Loading, Error & Search-Miss States */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            5. Status & Empty-State CTA Matrix
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="demo-loading-select"
              label="Loading State"
              status="loading"
              options={[]}
              placeholder="Select department"
            />
            <Select
              id="demo-load-error-select"
              label="Load Error State"
              status="error"
              options={[]}
              onRetry={() => {}}
              emptyState={{ errorTitle: "Couldn't load departments" }}
              placeholder="Select department"
            />
            <Select
              id="demo-empty-admin-select"
              label="Empty (Admin CTA)"
              status="ready"
              options={[]}
              placeholder="Select department"
              emptyState={{
                title: "No departments yet",
                hint: "Departments set the shift timings used to calculate late arrivals.",
                actionLabel: "+ Add Department",
                onAction: () => setEmptyActionFired((c) => c + 1),
              }}
            />
            <Select
              id="demo-empty-noperm-select"
              label="Empty (No Permission)"
              status="ready"
              options={[]}
              placeholder="Select department"
              emptyState={{
                title: "No departments yet",
                hint: "Ask an admin to add departments.",
              }}
            />
          </div>
          <div id="demo-empty-action-count" className="text-[12px] text-[#667085]">
            CTA fired: {emptyActionFired}
          </div>
        </div>

        {/* Spacer to push next select near bottom of viewport */}
        <div className="h-[340px]" />

        {/* 6. Near-Bottom Viewport Flip */}
        <div className="bg-white border border-[#E6E9F0] rounded-[6px] p-6 space-y-4">
          <h2 className="text-[14px] font-semibold text-[#1B2030]">
            5. Near-Bottom Viewport Flip
          </h2>
          <Select
            id="demo-bottom-select"
            label="Biometric Transport Mode"
            options={transportOptions}
            value={bottomVal}
            onChange={setBottomVal}
          />
        </div>
      </div>

      {/* Modal with overflow-hidden + Escape-to-close */}
      {isModalOpen && (
        <div
          id="demo-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsModalOpen(false);
          }}
        >
          <PortalRootProvider rootRef={modalPortalRef}>
            <div className="relative w-full max-w-[420px]">
              <div className="bg-white border border-[#E6E9F0] rounded-[6px] shadow-xl overflow-hidden">
                <div className="h-[52px] px-5 border-b border-[#E6E9F0] flex items-center justify-between">
                  <span className="text-[15px] font-semibold text-[#1B2030]">
                    Modal (overflow-hidden)
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="p-1 text-[#667085] hover:text-[#1B2030]"
                    aria-label="Close modal"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <p className="text-[12px] text-[#667085]">
                    Pressing Esc while the dropdown is open closes only the dropdown; pressing Esc again closes the modal.
                  </p>
                  <Select
                    id="demo-modal-select"
                    label="Assign Employee"
                    options={largeOptions}
                    value={modalVal}
                    onChange={setModalVal}
                    placeholder="Search 55 employees..."
                  />
                </div>
              </div>
              {/* Portal root inside modal wrapper, outside overflow-hidden card */}
              <div ref={modalPortalRef} />
            </div>
          </PortalRootProvider>
        </div>
      )}
    </div>
  );
}
