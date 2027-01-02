// The business runs on India time, whatever the server's time zone is.
export const BUSINESS_TZ = "Asia/Kolkata";

export function greetingFor(date: Date): "Good morning" | "Good afternoon" | "Good evening" {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: BUSINESS_TZ }).format(date),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Fri, 18 Dec 2026" */
export function formatDay(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: BUSINESS_TZ,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")}, ${get("day")} ${get("month")} ${get("year")}`;
}

/** "18 Dec 2026", for table cells that must stay on one line. */
export function formatShortDay(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: BUSINESS_TZ }).format(date);
}

/** "2026-12-18" in India time, as date inputs and forms use it. */
export function dayIST(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ }).format(date);
}

/** Today in India time, as "2026-12-18". */
export const todayIST = () => dayIST(new Date());

/** "18 Dec 2026, 4:10 pm" */
export function formatMoment(date: Date): string {
  const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: BUSINESS_TZ }).format(date);
  return `${formatShortDay(date)}, ${time.toLowerCase()}`;
}
