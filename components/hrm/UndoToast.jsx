"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

export default function UndoToast({ count, onUndo, onClose }) {
  if (!count) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-[#1B2030] text-white px-4 py-3 rounded-[4px] border border-[#2B3147] shadow-[0_8px_24px_rgba(27,32,48,0.20)] text-[14px]">
      <span>
        {count} {count === 1 ? "employee" : "employees"} archived
      </span>
      <span className="text-[#667085]">·</span>
      <button
        type="button"
        onClick={onUndo}
        className="flex items-center gap-1.5 text-[#EF4D7E] hover:text-[#DB2F68] font-semibold active:scale-95 transition-all cursor-pointer"
      >
        <RotateCcw size={14} />
        Undo
      </button>
    </div>
  );
}
