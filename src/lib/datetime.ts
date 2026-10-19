import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export function toLocalInput(iso: string | null | undefined, tz: string, withTime = true): string {
  if (!iso) return "";
  return formatInTimeZone(iso, tz, withTime ? "yyyy-MM-dd'T'HH:mm" : "yyyy-MM-dd");
}

export function fromLocalInput(value: string, tz: string): string {
  return fromZonedTime(value, tz).toISOString();
}

export function fromLocalDateEnd(value: string, tz: string): string {
  return fromZonedTime(`${value}T23:59:00`, tz).toISOString();
}

export function formatItemTime(iso: string | null | undefined, tz: string, pattern = "EEE, MMM d · HH:mm"): string {
  if (!iso) return "";
  return formatInTimeZone(iso, tz, pattern);
}

export function localDateKey(iso: string | null | undefined, tz: string): string {
  if (!iso) return "";
  return formatInTimeZone(iso, tz, "yyyy-MM-dd");
}
