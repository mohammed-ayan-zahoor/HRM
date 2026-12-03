/**
 * Parse a time string ("09:25", "09:25 AM", or "2026-11-29T09:25:00") into minutes since midnight.
 * Returns null for empty or malformed values (such as "2026-11-29T:00").
 */
export function parseMinutesOfDay(val) {
  if (!val || typeof val !== "string") return null;
  const s = val.trim();
  const iso = s.match(/T(\d{2}):(\d{2})/);
  if (iso) {
    const h = parseInt(iso[1], 10);
    const m = parseInt(iso[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
    return null;
  }
  const match = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const mer = match[3]?.toUpperCase();
  if (mer === "PM" && h < 12) h += 12;
  if (mer === "AM" && h === 12) h = 0;
  if (h < 0 || h > 23 || mins < 0 || mins > 59) return null;
  return h * 60 + mins;
}

/**
 * Format a stored attendance time ("09:25", "2026-11-29T09:25:00", or Date) as "09:25 AM".
 * Returns "—" for empty or malformed strings.
 */
export function formatTimeDisplay(val) {
  if (!val) return "—";
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toLocaleTimeString("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const mins = parseMinutesOfDay(String(val));
  if (mins === null) return "—";
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const mer = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${mer}`;
}
