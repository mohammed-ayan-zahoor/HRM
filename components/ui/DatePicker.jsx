"use client";

import React, { useState, useEffect, useId, useMemo } from "react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  useClick,
  useDismiss,
  useRole,
  useInteractions,
  FloatingPortal,
  FloatingFocusManager,
} from "@floating-ui/react";
import { cn } from "@/lib/utils";
import { usePortalRoot } from "@/components/ui/PortalRoot";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function getTodayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function parseYMD(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split("-").map(Number);
  return { y, m, d };
}

function formatYMD(y, m, d) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function formatDisplayDMY(str) {
  const parts = parseYMD(str);
  if (!parts) return "";
  return `${String(parts.d).padStart(2, "0")}/${String(parts.m).padStart(2, "0")}/${parts.y}`;
}

export default function DatePicker({
  value = "",
  onChange,
  label,
  placeholder = "DD/MM/YYYY",
  error,
  disabled = false,
  className,
  id: customId,
}) {
  const generatedId = useId();
  const pickerId = customId || `datepicker-${generatedId}`;
  const errorId = `${pickerId}-error`;
  const shouldReduceMotion = useReducedMotion();
  const portalRoot = usePortalRoot();

  const todayStr = useMemo(() => getTodayIST(), []);
  const initialParts = parseYMD(value) || parseYMD(todayStr);

  const [isOpen, setIsOpen] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [viewYear, setViewYear] = useState(initialParts.y);
  const [viewMonth, setViewMonth] = useState(initialParts.m);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      setIsTouch(window.matchMedia("(pointer: coarse)").matches);
    }
  }, []);

  useEffect(() => {
    const p = parseYMD(value);
    if (p) {
      setViewYear(p.y);
      setViewMonth(p.m);
    }
  }, [value]);

  const { refs, floatingStyles, context, placement } = useFloating({
    open: isOpen,
    onOpenChange: (next) => {
      if (disabled && next) return;
      setIsOpen(next);
    },
    placement: "bottom-start",
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
  });

  const click = useClick(context, { event: "mousedown" });
  const dismiss = useDismiss(context, {
    escapeKey: true,
    outsidePress: true,
    bubbles: { escapeKey: false },
  });
  const role = useRole(context, { role: "dialog" });
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const monthLabel = useMemo(() => {
    const d = new Date(viewYear, viewMonth - 1, 1);
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(d);
  }, [viewYear, viewMonth]);

  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(formatYMD(viewYear, viewMonth, day));
    }
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDate = (ymd) => {
    setIsOpen(false);
    onChange?.(ymd);
  };

  const isFlippedTop = placement.startsWith("top");
  const motionTransition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.09, ease: [0.2, 0, 0, 1] };

  // Keep native OS picker on touch devices
  if (isTouch) {
    return (
      <div className={cn("w-full space-y-1", className)}>
        {label && (
          <label htmlFor={pickerId} className="block text-[12px] font-medium text-[#566077]">
            {label}
          </label>
        )}
        <input
          id={pickerId}
          type="date"
          disabled={disabled}
          value={value || ""}
          onChange={(e) => onChange?.(e.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] text-[13px] text-[#1B2030] focus:outline-none focus:border-[#7A2FB0]",
            error && "border-[#EF4444]"
          )}
        />
        {error && (
          <p id={errorId} className="text-[11px] text-[#EF4444] font-medium mt-1">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn("w-full space-y-1", className)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && isOpen) {
          e.stopPropagation();
          setIsOpen(false);
        }
      }}
    >
      {label && (
        <label htmlFor={pickerId} className="block text-[12px] font-medium text-[#566077]">
          {label}
        </label>
      )}

      <div className="relative">
        <button
          id={pickerId}
          ref={refs.setReference}
          type="button"
          disabled={disabled}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          {...getReferenceProps()}
          className={cn(
            "w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] outline-none text-left flex items-center justify-between gap-2 text-[13px] text-[#1B2030] tabular-nums cursor-pointer",
            !shouldReduceMotion &&
              "transition-[border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.985]",
            isOpen && "border-[#7A2FB0] ring-[3px] ring-[#EDE3F8]",
            !isOpen && "focus-visible:border-[#7A2FB0] focus-visible:ring-[3px] focus-visible:ring-[#EDE3F8]",
            error && "border-[#EF4444] ring-[3px] ring-[#EF4444]/15",
            disabled && "opacity-50 cursor-not-allowed active:scale-100 bg-[#F7F8FB]"
          )}
        >
          <span className={cn(!value && "text-[#667085]")}>
            {value ? formatDisplayDMY(value) : placeholder}
          </span>
          <CalendarIcon size={15} className={cn("shrink-0", isOpen ? "text-[#7A2FB0]" : "text-[#667085]")} />
        </button>

        <FloatingPortal root={portalRoot}>
          <AnimatePresence>
            {isOpen && (
              <FloatingFocusManager context={context} modal={false} returnFocus={true}>
                <div
                  ref={refs.setFloating}
                  style={floatingStyles}
                  {...getFloatingProps({
                    onKeyDown: (e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                        setIsOpen(false);
                      }
                    },
                  })}
                  className="z-[10000] outline-none"
                >
                  <motion.div
                    initial={
                      shouldReduceMotion
                        ? false
                        : { opacity: 0, scale: 0.98, y: isFlippedTop ? 4 : -4 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.98, y: isFlippedTop ? 3 : -3, transition: { duration: 0.06, ease: "easeOut" } }
                    }
                    transition={motionTransition}
                    style={{
                      transformOrigin: isFlippedTop ? "bottom center" : "top center",
                    }}
                    className="w-[272px] bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_10px_28px_rgba(27,32,48,0.12)] p-3 space-y-2.5"
                  >
                    {/* Month / Year Header */}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={prevMonth}
                        aria-label="Previous month"
                        className="p-1.5 rounded-[4px] text-[#667085] hover:text-[#1B2030] hover:bg-[#F3F4F8] cursor-pointer"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="text-[13px] font-semibold text-[#1B2030]">
                        {monthLabel}
                      </span>
                      <button
                        type="button"
                        onClick={nextMonth}
                        aria-label="Next month"
                        className="p-1.5 rounded-[4px] text-[#667085] hover:text-[#1B2030] hover:bg-[#F3F4F8] cursor-pointer"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>

                    {/* Weekday Headers */}
                    <div className="grid grid-cols-7 text-center text-[11px] font-medium text-[#667085]">
                      {WEEKDAYS.map((w) => (
                        <div key={w} className="py-1">
                          {w}
                        </div>
                      ))}
                    </div>

                    {/* Calendar Grid */}
                    <div className="grid grid-cols-7 gap-0.5 text-center">
                      {calendarDays.map((ymd, idx) => {
                        if (!ymd) return <div key={`empty-${idx}`} />;
                        const dayNum = Number(ymd.split("-")[2]);
                        const isSelected = ymd === value;
                        const isToday = ymd === todayStr;
                        return (
                          <button
                            key={ymd}
                            type="button"
                            onClick={() => handleSelectDate(ymd)}
                            className={cn(
                              "h-8 w-full rounded-[4px] text-[12px] tabular-nums transition-colors cursor-pointer",
                              isSelected
                                ? "bg-[#7A2FB0] text-white font-semibold"
                                : isToday
                                ? "bg-[#EDE3F8] text-[#7A2FB0] font-semibold"
                                : "text-[#1B2030] hover:bg-[#F3F4F8]"
                            )}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>

                    {/* Footer: Today shortcut */}
                    <div className="pt-2 border-t border-[#F0F2F6] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleSelectDate(todayStr)}
                        className="text-[12px] font-semibold text-[#7A2FB0] hover:underline cursor-pointer"
                      >
                        Today
                      </button>
                      {value && (
                        <span className="text-[11px] text-[#667085] tabular-nums">
                          {formatDisplayDMY(value)}
                        </span>
                      )}
                    </div>
                  </motion.div>
                </div>
              </FloatingFocusManager>
            )}
          </AnimatePresence>
        </FloatingPortal>
      </div>

      {error && (
        <p id={errorId} className="text-[11px] text-[#EF4444] font-medium mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
