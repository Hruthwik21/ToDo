"use client";

import { useSyncExternalStore } from "react";

type Props = {
  value: string | number | Date | null | undefined;
  options?: Intl.DateTimeFormatOptions;
  fallback?: string;
};

const emptySubscribe = () => () => {};
const getServerSnapshot = () => null;

function format(value: Props["value"], options: Props["options"], fallback: string): string | null {
  if (value == null) return fallback;
  const d = new Date(value);
  return isNaN(d.getTime())
    ? fallback
    : new Intl.DateTimeFormat(undefined, options ?? { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export default function ClientTime({ value, options, fallback = "" }: Props) {
  const text = useSyncExternalStore(
    emptySubscribe,
    () => format(value, options, fallback),
    getServerSnapshot,
  );
  return <time suppressHydrationWarning>{text ?? "\u00A0"}</time>;
}
