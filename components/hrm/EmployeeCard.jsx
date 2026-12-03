"use client";

import React, { useState, useRef, useEffect } from "react";
import { Check, Mail, Phone, MoreHorizontal } from "lucide-react";

export default function EmployeeCard({
  employee,
  onToggleSelect,
  onArchive,
  onViewProfile,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Close menu on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuOpen]);

  return (
    <div
      onClick={() => onViewProfile && onViewProfile(employee)}
      className="emp-card relative flex flex-col items-center justify-between min-h-[330px] cursor-pointer"
    >
      {/* Top row: Checkbox at left, Kebab menu at right */}
      <div className="w-full flex items-center justify-between mb-2">
        {/* Checkbox: 16x16 inside 32x32 hit area */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(employee.id);
          }}
          className="w-[32px] h-[32px] -ml-2 -mt-2 flex items-center justify-center cursor-pointer select-none"
        >
          <div
            className={`w-[16px] h-[16px] rounded-[3px] flex items-center justify-center transition-colors duration-100 ${
              employee.selected
                ? "bg-[#EF4D7E] border border-[#EF4D7E]"
                : "border-[1.5px] border-[#D5DAE5] bg-white hover:border-[#667085]"
            }`}
          >
            {employee.selected && (
              <Check size={12} strokeWidth={3} className="text-white" />
            )}
          </div>
        </div>

        {/* Kebab menu trigger */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(!menuOpen);
            }}
            className="w-[32px] h-[32px] -mr-2 -mt-2 flex items-center justify-center text-[#667085] hover:text-[#1B2030] rounded-[4px] transition-colors"
            aria-label="More options"
          >
            <MoreHorizontal size={16} />
          </button>

          {/* Popover menu (the only element with shadow-overlay) */}
          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-8 z-20 w-[140px] bg-white border border-[#E6E9F0] rounded-[6px] py-1 shadow-[0_8px_24px_rgba(27,32,48,0.10)] text-[13px] text-[#1B2030]"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onViewProfile && onViewProfile(employee);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#F3F4F8] transition-colors"
              >
                View Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onArchive && onArchive(employee.id);
                }}
                className="w-full px-3 py-1.5 text-left text-[#EF4444] hover:bg-[#F3F4F8] transition-colors"
              >
                Archive
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Avatar (72px circle, no ring) */}
      <div className="w-[72px] h-[72px] rounded-full overflow-hidden shrink-0 bg-[#EDE3F8] mb-3">
        <img
          src={employee.avatar}
          alt={employee.name}
          className="w-full h-full object-cover"
          onError={(e) => {
            // Fallback initials if image fails
            e.target.style.display = "none";
          }}
        />
      </div>

      {/* Name (16px / 600, centered) */}
      <h3 className="text-[16px] font-semibold leading-[1.25] text-[#1B2030] text-center tracking-[-0.005em]">
        {employee.name}
      </h3>

      {/* Role (13px / 400, centered, 2px below name) */}
      <p className="text-[13px] font-normal leading-[1.3] text-[#667085] text-center mt-[2px] mb-4">
        {employee.role}
      </p>

      {/* Contact Panel (tinted, 3px radius, 1px border #DCE3F4) */}
      <div
        className={`emp-panel w-full transition-colors duration-150 ${
          employee.selected ? "is-active" : ""
        }`}
      >
        {/* Row 1: Department (left) & Biometric PIN (right) */}
        <div className="flex items-start justify-between mb-2.5">
          <div>
            <div className="text-[11px] font-medium leading-[1.2] text-[#566077]">
              Department
            </div>
            <div className="text-[12px] font-semibold leading-[1.3] text-[#1B2030] mt-[2px]">
              {employee.department}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-medium leading-[1.2] text-[#566077]">
              Biometric PIN
            </div>
            <div className="text-[12px] font-semibold leading-[1.3] text-[#7A2FB0] mt-[2px] tabular-nums font-mono">
              {employee.biometricId || "—"}
            </div>
          </div>
        </div>

        {/* Row 2: Email */}
        <div className="flex items-center gap-2 text-[12px] font-normal leading-[1.3] text-[#566077] mb-1.5 truncate">
          <Mail size={14} className="shrink-0 text-[#566077]" />
          <span className="truncate">{employee.email}</span>
        </div>

        {/* Row 3: Phone */}
        <div className="flex items-center gap-2 text-[12px] font-normal leading-[1.3] text-[#566077] tabular-nums truncate">
          <Phone size={14} className="shrink-0 text-[#566077]" />
          <span className="truncate">{employee.phone}</span>
        </div>
      </div>
    </div>
  );
}
