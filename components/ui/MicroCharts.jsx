"use client";

import { useId } from "react";

/**
 * Micro-charts for dashboard tiles.
 * Rule for both: render nothing unless there is something true to show.
 * The tile's text (value + context line) must carry the meaning on its own.
 */

export const ATTENDANCE_COLORS = {
  present: "#7A2FB0",
  late: "#D97706",
  leave: "#7C8DB5",
  notIn: "#C9CFDD", // drawn as stripes, see SegmentedBar
};

const n = (v) => Math.round(v * 100) / 100;

/**
 * Sparkline: 1.5px line, optional soft area, end-point dot. No axes, no labels.
 * Fixed pixel size (viewBox === rendered size), so the stroke is never stretched.
 *
 * values   number[]  oldest -> newest
 * step     boolean   true for stock values such as headcount (holds, then jumps)
 */
export function Sparkline({
  values,
  step = false,
  width = 120,
  height = 36,
  color = "#7A2FB0",
  minPoints = 4,
  label,
}) {
  const uid = useId().replace(/:/g, "");
  const all = (values ?? []).filter(Number.isFinite);
  // Drop the flat run before the first change: "nothing happened yet" is not a
  // trend, and a single late point would otherwise draw as a cliff.
  let from = 0;
  while (from < all.length - 1 && all[from + 1] === all[0]) from++;
  const data = all.slice(from);
  if (data.length < minPoints) return null;

  const min = Math.min(...data);
  const max = Math.max(...data);
  if (min === max) return null; // a flat line says nothing

  const padX = 4; // room for the dot and stroke so nothing clips
  const padY = 5;
  const last = data.length - 1;
  const x = (i) => padX + (i * (width - padX * 2)) / last;
  const y = (v) => padY + (1 - (v - min) / (max - min)) * (height - padY * 2);

  let line = `M${n(x(0))},${n(y(data[0]))}`;
  for (let i = 1; i < data.length; i++) {
    line += step
      ? `H${n(x(i))}V${n(y(data[i]))}`
      : `L${n(x(i))},${n(y(data[i]))}`;
  }
  const area = `${line}L${n(x(last))},${height}L${n(x(0))},${height}Z`;
  const aria = label ?? `Trend from ${data[0]} to ${data[last]}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={aria}
      className="shrink-0"
      style={{ display: "block", overflow: "visible" }}
    >
      <defs>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.14" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid}g)`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={n(x(last))}
        cy={n(y(data[last]))}
        r="3"
        fill={color}
      />
    </svg>
  );
}

/**
 * SegmentedBar: parts of one whole (e.g. today's attendance).
 * Always sums to 100%, so "0 present, 1 not in yet" is a full striped bar,
 * never an empty-looking progress track.
 *
 * segments  { key, label, value, color, striped? }[]
 */
export function SegmentedBar({ segments, height = 6, gap = 2, label }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (!total) return null;

  const aria =
    label ?? segments.map((s) => `${s.value} ${s.label}`).join(", ");

  return (
    <div
      role="img"
      aria-label={aria}
      style={{ display: "flex", gap, height, width: "100%" }}
    >
      {segments
        .filter((s) => s.value > 0)
        .map((s) => (
          <div
            key={s.key}
            style={{
              flex: `${s.value} 1 0`,
              minWidth: 4, // a tiny segment must still be visible
              borderRadius: height / 2,
              background: s.striped
                ? `repeating-linear-gradient(135deg, ${s.color} 0 2px, #EDF0F6 2px 5px)`
                : s.color,
            }}
          />
        ))}
    </div>
  );
}
