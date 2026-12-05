"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { DAYS } from "@/lib/constants";
import { minutesToLabel } from "@/lib/time";
import { Button, Select } from "./ui";

type Window = { dayOfWeek: number; startMinute: number; endMinute: number };

const TIMES = Array.from({ length: 49 }, (_, i) => i * 30);

/** Weekly availability editor; serialises windows to a hidden JSON input. */
export function AvailabilityEditor({ initial, timezone }: { initial: Window[]; timezone: string }) {
  const [rows, setRows] = useState<Window[]>(initial.length ? initial : [{ dayOfWeek: 1, startMinute: 18 * 60, endMinute: 19 * 60 }]);
  const update = (i: number, patch: Partial<Window>) => setRows((r) => r.map((w, idx) => (idx === i ? { ...w, ...patch } : w)));

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="windows" value={JSON.stringify(rows)} />
      <input type="hidden" name="timezone" value={timezone} />
      <p className="text-sm text-muted">
        Times are in your timezone: <strong>{timezone}</strong>. Learners see them converted to their own local time.
      </p>
      <ul className="flex flex-col gap-2">
        {rows.map((w, i) => (
          <li key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2 rounded-xl border border-line bg-white p-2 sm:gap-3 sm:p-3">
            <Select aria-label={`Day for window ${i + 1}`} value={w.dayOfWeek} onChange={(e) => update(i, { dayOfWeek: Number(e.target.value) })}>
              {DAYS.map((d, idx) => (
                <option key={d} value={idx}>{d}</option>
              ))}
            </Select>
            <Select aria-label={`Start time for window ${i + 1}`} value={w.startMinute} onChange={(e) => update(i, { startMinute: Number(e.target.value) })}>
              {TIMES.slice(0, -1).map((t) => (
                <option key={t} value={t}>{minutesToLabel(t)}</option>
              ))}
            </Select>
            <Select aria-label={`End time for window ${i + 1}`} value={w.endMinute} onChange={(e) => update(i, { endMinute: Number(e.target.value) })}>
              {TIMES.slice(1).map((t) => (
                <option key={t} value={t}>{t === 1440 ? "12:00 AM (midnight)" : minutesToLabel(t)}</option>
              ))}
            </Select>
            <Button type="button" variant="ghost" size="sm" aria-label={`Remove window ${i + 1}`} onClick={() => setRows((r) => r.filter((_, idx) => idx !== i))}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRows((r) => [...r, { dayOfWeek: 6, startMinute: 10 * 60, endMinute: 11 * 60 }])}
        >
          <Plus /> Add a time window
        </Button>
      </div>
    </div>
  );
}
