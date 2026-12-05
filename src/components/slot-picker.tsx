"use client";

import { useMemo, useState } from "react";
import { Select } from "./ui";

export interface SlotOption {
  iso: string;
  label: string; // already formatted in the viewer's timezone
  day: string;
  maxDuration: 30 | 60;
}

/** Choose a duration, then one of the tutor's real available slots. */
export function SlotPicker({ slots, defaultDuration }: { slots: SlotOption[]; defaultDuration: 30 | 60 }) {
  const [duration, setDuration] = useState<30 | 60>(defaultDuration);
  const available = useMemo(() => slots.filter((s) => s.maxDuration >= duration), [slots, duration]);
  const byDay = useMemo(() => {
    const map = new Map<string, SlotOption[]>();
    for (const s of available) map.set(s.day, [...(map.get(s.day) ?? []), s]);
    return [...map.entries()];
  }, [available]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Duration<span className="text-danger" aria-hidden> *</span></legend>
        <div className="flex gap-2">
          {[30, 60].map((d) => (
            <label key={d} className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-white p-3 text-sm font-medium has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input
                type="radio"
                name="durationMinutes"
                value={d}
                checked={duration === d}
                onChange={() => setDuration(d as 30 | 60)}
                className="accent-[#3730a3]"
              />
              {d} minutes
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="start" className="text-sm font-medium">
          Date and time<span className="text-danger" aria-hidden> *</span>
        </label>
        {available.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-3 text-sm text-muted">
            No {duration}-minute slots are open in the next three weeks. Try the other duration or another tutor.
          </p>
        ) : (
          <Select id="start" name="start" required defaultValue="">
            <option value="" disabled>Choose an available time…</option>
            {byDay.map(([day, items]) => (
              <optgroup key={day} label={day}>
                {items.map((s) => (
                  <option key={s.iso} value={s.iso}>{s.label}</option>
                ))}
              </optgroup>
            ))}
          </Select>
        )}
        <p className="text-xs text-muted">Shown in your local time. Only times the tutor has marked as available are listed.</p>
      </div>
    </div>
  );
}
