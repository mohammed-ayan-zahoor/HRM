"use client";

import React from "react";
import { cn } from "@/lib/utils";

export default function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[4px] bg-[#E6E9F0]/80 animate-pulse motion-reduce:animate-none",
        className
      )}
      {...props}
    />
  );
}

export function RefreshBar({ active }) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-label="Refreshing data"
      className="h-[2px] w-full bg-[#EDE3F8] overflow-hidden rounded-full"
    >
      <div className="h-full w-1/3 bg-[#7A2FB0] animate-[pulse_1s_ease-in-out_infinite] motion-reduce:animate-none" />
    </div>
  );
}

export function SkeletonStatTiles({ count = 4, colsClass }) {
  const gridCols =
    colsClass ||
    (count === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4");
  return (
    <div aria-busy="true" className={cn("grid gap-4 sm:gap-6", gridCols)}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 sm:p-6 flex items-start justify-between"
        >
          <div className="space-y-2.5 flex-1">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-32 mt-2" />
          </div>
          <Skeleton className="w-10 h-10 rounded-[6px] shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonCardGrid({
  cards = 8,
  colsClass = "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4",
}) {
  return (
    <div aria-busy="true" className={cn("grid gap-6", colsClass)}>
      {Array.from({ length: cards }).map((_, i) => (
        <div
          key={i}
          className="bg-white border border-[#E6E9F0] rounded-[4px] p-5 space-y-4"
        >
          <div className="flex flex-col items-center space-y-3 pt-2">
            <Skeleton className="w-14 h-14 rounded-full" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
          <div className="bg-[#F7F8FB] rounded-[4px] p-3 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonTableRows({ rows = 5, cols = 6, withAvatar = true }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} aria-busy="true" className="bg-white">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="py-3 px-4">
              {cIdx === 0 && withAvatar ? (
                <div className="flex items-center gap-3">
                  <Skeleton className="w-8 h-8 rounded-full shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-2.5 w-20" />
                  </div>
                </div>
              ) : (
                <Skeleton className={cn("h-3.5", cIdx === cols - 1 ? "w-16 ml-auto" : "w-20")} />
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function SkeletonForm({ fields = 4 }) {
  return (
    <div
      aria-busy="true"
      className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 space-y-5"
    >
      <div className="space-y-2">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3.5 w-72" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonProfile() {
  return (
    <div aria-busy="true" className="p-4 sm:p-8 space-y-6">
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-6 flex flex-col sm:flex-row items-center gap-6">
        <Skeleton className="w-20 h-20 rounded-full shrink-0" />
        <div className="space-y-2.5 flex-1 w-full">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-64" />
        </div>
      </div>
      <SkeletonForm fields={6} />
    </div>
  );
}

export function SkeletonPayslip() {
  return (
    <div aria-busy="true" className="p-4 sm:p-8 max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-[#E6E9F0] rounded-[4px] p-8 space-y-6">
        <div className="flex justify-between items-start border-b border-[#E6E9F0] pb-6">
          <div className="space-y-2">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-3.5 w-60" />
          </div>
          <Skeleton className="h-8 w-28" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <SkeletonForm fields={4} />
          <SkeletonForm fields={4} />
        </div>
      </div>
    </div>
  );
}

export function SkeletonCard({ className }) {
  return (
    <div className={cn("p-5 bg-white rounded-[4px] border border-[#E6E9F0] space-y-4", className)}>
      <div className="flex justify-between">
        <Skeleton className="w-10 h-10 rounded-[6px]" />
        <Skeleton className="w-16 h-5 rounded-[4px]" />
      </div>
      <div className="space-y-2">
        <Skeleton className="w-3/4 h-5" />
        <Skeleton className="w-full h-3.5" />
      </div>
    </div>
  );
}

export function SkeletonBanner() {
  return (
    <div className="w-full h-40 rounded-[4px] bg-[#F7F8FB] border border-[#E6E9F0] p-6 flex flex-col justify-end space-y-3">
      <Skeleton className="w-48 h-7" />
      <Skeleton className="w-32 h-4" />
    </div>
  );
}

export function ErrorState({ title = "Couldn't load data", message, onRetry }) {
  return (
    <div
      role="alert"
      className="bg-white border border-[#FECACA] rounded-[4px] p-8 text-center space-y-3"
    >
      <div className="text-[15px] font-semibold text-[#1B2030]">{title}</div>
      {message && <p className="text-[13px] text-[#667085]">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center h-[36px] px-4 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FB] text-[13px] font-medium text-[#1B2030] cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}
