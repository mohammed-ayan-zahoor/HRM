"use client";

import React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * EmptyState — Unified unboxed empty state system with 5 variants:
 * 
 * - 'first-run' (Type A): Asymmetric 2-column layout (5/12 text, 6/12 ghost preview),
 *   top-aligned directly on page background, eyebrow label, title, body, tinted secondary CTA,
 *   1px dashed ghost preview card/row with 'Example' badge and bottom fade-out.
 * - 'no-results' (Type B): Single unboxed text block with role="status", primary query line,
 *   active filter details, and a 'Clear filters' text link. No icon, no card, no button.
 * - 'inline' (Type C): Left-aligned table/feed row (about 72px tall), 2 lines (title + body),
 *   no icon, no button, preserves table frame and header.
 * - 'caught-up' (Type D): Single unboxed line under heading with 16px green check icon + sentence.
 * - 'waiting' (Type E): Attendance/date-dependent view inside table frame, left-aligned, supports
 *   neutral future dates, past/today punch prompts with secondary actions, or service offline alerts.
 */
export default function EmptyState({
  variant = "first-run",
  eyebrow,
  icon: EyebrowIcon,
  title,
  description,
  action,              // React node or string
  onAction,            // Optional click handler if action is string
  secondaryAction,     // React node (e.g. text link)
  preview,             // React node: real component with example data (Type A)
  previewLabel = "Example",
  filterQuery,         // For Type B: query string
  filterDetails,       // For Type B: string describing active filters (e.g. "Role: Staff • Dept: ENG")
  onClearFilters,      // For Type B: click handler for "Clear filters"
  statusNotice,        // For Type E: e.g. "Biometric service offline"
  isFutureDate = false,
  className,
  colSpan = 7          // For table inline rows (Type C / E)
}) {
  // Motion: opacity 0 to 1 over 140ms, no translate/bounce
  const transitionClass = "transition-opacity duration-140 motion-reduce:transition-none";

  // --------------------------------------------------------------------------
  // Variant A: First-run (The list has never had data)
  // --------------------------------------------------------------------------
  if (variant === "first-run") {
    return (
      <div
        className={cn(
          "w-full pt-10 pb-16 flex flex-col md:flex-row md:items-start justify-between gap-8 lg:gap-12",
          transitionClass,
          className
        )}
      >
        {/* Left column: 5/12 text, left-aligned */}
        <div className="w-full md:w-5/12 flex flex-col items-start text-left">
          {eyebrow && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9CA1B5] uppercase mb-2.5">
              {EyebrowIcon && <EyebrowIcon size={14} className="text-[#9CA1B5] shrink-0" />}
              <span>{eyebrow}</span>
            </div>
          )}

          <h2 className="text-[20px] font-semibold text-[#1F2337] leading-snug tracking-tight">
            {title}
          </h2>

          {description && (
            <p className="text-[14px] text-[#6B7186] leading-relaxed mt-2.5 max-w-[44ch]">
              {description}
            </p>
          )}

          {/* Action Row: Tinted secondary button + optional text link */}
          {(action || secondaryAction) && (
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {typeof action === "string" ? (
                <button
                  type="button"
                  onClick={onAction}
                  className="h-[36px] px-4 rounded-[6px] bg-[#EEE7F8] hover:bg-[#E3D7F3] text-[#6B3FC4] text-[13px] font-semibold transition-colors flex items-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  {action}
                </button>
              ) : (
                action
              )}

              {secondaryAction && (
                <div className="text-[13px] text-[#6B3FC4] hover:underline font-medium cursor-pointer">
                  {secondaryAction}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right column: 6/12 ghost preview with 1px dashed border & bottom fade */}
        {preview && (
          <div
            aria-hidden="true"
            className="w-full md:w-6/12 hidden sm:block pointer-events-none select-none relative"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA1B5] bg-[#F0F2F6] px-2 py-0.5 rounded-[4px]">
                {previewLabel}
              </span>
            </div>

            <div className="relative rounded-[8px] border border-dashed border-[#D3D8E6] bg-white/60 p-4 opacity-60 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent_100%)]">
              {preview}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Variant B: No results (Filters or search match nothing)
  // --------------------------------------------------------------------------
  if (variant === "no-results") {
    return (
      <div
        role="status"
        className={cn(
          "w-full py-8 text-left text-[14px]",
          transitionClass,
          className
        )}
      >
        <div className="font-medium text-[#1F2337]">
          {filterQuery ? (
            <>
              No results match <span className="font-semibold text-[#1F2337]">“{filterQuery}”</span>
            </>
          ) : (
            title || "No matching results found"
          )}
        </div>

        {(filterDetails || onClearFilters) && (
          <div className="text-[13px] text-[#6B7186] mt-1 flex flex-wrap items-center gap-2">
            {filterDetails && <span>{filterDetails}</span>}
            {filterDetails && onClearFilters && <span>•</span>}
            {onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="text-[#6B3FC4] hover:underline font-medium cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Variant C: Empty table or section (Inline 72px row, left-aligned)
  // --------------------------------------------------------------------------
  if (variant === "inline") {
    return (
      <tr className={cn(transitionClass, className)}>
        <td
          colSpan={colSpan}
          className="h-[72px] py-4 px-4 text-left align-middle"
        >
          <div className="text-[13px] font-medium text-[#1F2337] leading-tight">
            {title || "No records yet"}
          </div>
          {description && (
            <div className="text-[12px] text-[#6B7186] mt-0.5 leading-snug">
              {description}
            </div>
          )}
        </td>
      </tr>
    );
  }

  // --------------------------------------------------------------------------
  // Variant D: Caught up (Single unboxed line with green check)
  // --------------------------------------------------------------------------
  if (variant === "caught-up") {
    return (
      <div
        role="status"
        className={cn(
          "py-3 flex items-center gap-2.5 text-[13px] text-[#1F2337]",
          transitionClass,
          className
        )}
      >
        <div className="w-4 h-4 rounded-full bg-[#E8F2E0] text-[#4B7B2C] flex items-center justify-center shrink-0">
          <Check size={11} strokeWidth={2.5} />
        </div>
        <span className="font-medium text-[#1F2337]">
          {title || "Nothing is waiting for your approval."}
        </span>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // Variant E: Waiting or not applicable (Attendance / Date dependent)
  // --------------------------------------------------------------------------
  if (variant === "waiting") {
    return (
      <tr className={cn(transitionClass, className)}>
        <td
          colSpan={colSpan}
          className="h-[80px] py-4 px-4 text-left align-middle"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium text-[#1F2337]">
                {statusNotice ? (
                  <span className="text-[#D97706] font-semibold">{statusNotice}</span>
                ) : isFutureDate ? (
                  "Upcoming. No punches expected yet."
                ) : (
                  title || "No attendance recorded for this date."
                )}
              </div>
              {description && (
                <div className="text-[12px] text-[#6B7186] mt-0.5">
                  {description}
                </div>
              )}
            </div>

            {/* Action buttons (only for past/today dates without punches, not future) */}
            {!isFutureDate && action && (
              <div className="flex items-center gap-2 shrink-0">
                {action}
              </div>
            )}
          </div>
        </td>
      </tr>
    );
  }

  return null;
}
