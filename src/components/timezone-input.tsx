"use client";

import { useEffect, useState } from "react";

/** Hidden input carrying the browser's IANA timezone. */
export function TimezoneInput({ name = "timezone", fallback = "UTC" }: { name?: string; fallback?: string }) {
  const [tz, setTz] = useState(fallback);
  useEffect(() => {
    try {
      setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || fallback);
    } catch {
      /* keep fallback */
    }
  }, [fallback]);
  return <input type="hidden" name={name} value={tz} />;
}
