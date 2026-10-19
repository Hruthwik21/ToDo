import { RRule } from "rrule";
import { fromZonedTime, toZonedTime } from "date-fns-tz";

const pad = (n: number) => String(n).padStart(2, "0");

const toFloating = (d: Date, tz: string) => {
  const z = toZonedTime(d, tz);
  return new Date(Date.UTC(z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes(), z.getSeconds()));
};

const fromFloating = (f: Date, tz: string) =>
  fromZonedTime(
    `${f.getUTCFullYear()}-${pad(f.getUTCMonth() + 1)}-${pad(f.getUTCDate())}` +
      `T${pad(f.getUTCHours())}:${pad(f.getUTCMinutes())}:${pad(f.getUTCSeconds())}`,
    tz,
  );

export function expandRecurrence(rruleStr: string, startAt: Date, tz: string, from: Date, to: Date): Date[] {
  const rule = new RRule({ ...RRule.fromString(rruleStr).origOptions, dtstart: toFloating(startAt, tz) });
  return rule.between(toFloating(from, tz), toFloating(to, tz), true).map((f) => fromFloating(f, tz));
}
