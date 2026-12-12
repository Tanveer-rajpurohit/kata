import type { IsoDateTime, Paise } from "./api/types";

// Fixed zone and locale: server and client must format identically, or React
// reports a hydration mismatch. Kata sells Indian events, so IST.
const ZONE = "Asia/Kolkata";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const dayMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: ZONE });
const weekdayDate = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: ZONE });
const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONE });
const day = new Intl.DateTimeFormat("en-IN", { day: "2-digit", timeZone: ZONE });
const month = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: ZONE });
const monthYear = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: ZONE });

/** 150000 -> "₹1,500". */
export const formatPaise = (paise: Paise) => rupees.format(paise / 100);
/** "20 Dec" */
export const formatDayMonth = (iso: IsoDateTime) => dayMonth.format(new Date(iso));
/** "Sat, 20 Dec" */
export const formatWeekdayDate = (iso: IsoDateTime) => weekdayDate.format(new Date(iso));
/** "19:30" */
export const formatTime = (iso: IsoDateTime) => time.format(new Date(iso));
/** { day: "20", month: "Dec" } for the big date numeral on cards and tickets. */
export const dateParts = (iso: IsoDateTime) => ({ day: day.format(new Date(iso)), month: month.format(new Date(iso)) });
/** "December 2026" */
export const formatMonthYear = (iso: IsoDateTime) => monthYear.format(new Date(iso));

/** "5:00", "0:07" */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
