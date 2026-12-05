"use client";

import { useEffect, useState } from "react";

/** Suggests the browser timezone if it differs from the saved one. */
export function TimezoneHint({ current }: { current: string }) {
  const [browser, setBrowser] = useState<string | null>(null);
  useEffect(() => {
    try {
      setBrowser(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      setBrowser(null);
    }
  }, []);
  if (!browser || browser === current) return null;
  return <p className="-mt-2 text-xs text-amber-800">Your device is set to {browser}. Choose it above if that&apos;s where you are.</p>;
}
