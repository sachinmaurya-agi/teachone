import { describe, expect, it } from "vitest";
import { fitsAvailability, generateSlots, validateWindows, zonedParts, zonedToUtc } from "@/lib/time";

describe("timezone conversion", () => {
  it("converts India local time to UTC (UTC+5:30)", () => {
    expect(zonedToUtc("2026-01-05", 18 * 60, "Asia/Kolkata").toISOString()).toBe("2026-01-05T12:30:00.000Z");
  });
  it("handles daylight saving time in London", () => {
    expect(zonedToUtc("2026-07-01", 18 * 60, "Europe/London").toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(zonedToUtc("2026-01-15", 18 * 60, "Europe/London").toISOString()).toBe("2026-01-15T18:00:00.000Z");
  });
  it("reads local weekday and minutes", () => {
    const p = zonedParts(new Date("2026-01-05T12:30:00Z"), "Asia/Kolkata"); // Monday 18:00 IST
    expect(p.weekday).toBe(1);
    expect(p.minutesOfDay).toBe(18 * 60);
    expect(p.dateKey).toBe("2026-01-05");
  });
});

describe("availability (FR-009)", () => {
  const monday6to7 = [{ dayOfWeek: 1, startMinute: 18 * 60, endMinute: 19 * 60, timezone: "Asia/Kolkata", isActive: true }];
  it("accepts a session fully inside a window", () => {
    expect(fitsAvailability(new Date("2026-01-05T12:30:00Z"), 60, monday6to7)).toBe(true);
    expect(fitsAvailability(new Date("2026-01-05T13:00:00Z"), 30, monday6to7)).toBe(true);
  });
  it("rejects sessions that overrun the window, fall on other days or blocked dates", () => {
    expect(fitsAvailability(new Date("2026-01-05T13:00:00Z"), 60, monday6to7)).toBe(false);
    expect(fitsAvailability(new Date("2026-01-06T12:30:00Z"), 30, monday6to7)).toBe(false);
    expect(fitsAvailability(new Date("2026-01-05T12:30:00Z"), 30, monday6to7, ["2026-01-05"])).toBe(false);
  });
  it("generates slots that skip busy intervals and respect notice", () => {
    const from = new Date("2026-01-05T00:00:00Z");
    const slots = generateSlots({
      windows: monday6to7,
      busy: [{ start: new Date("2026-01-05T12:30:00Z"), end: new Date("2026-01-05T13:00:00Z") }],
      from,
      days: 7,
    });
    expect(slots[0]).toEqual({ start: new Date("2026-01-05T13:00:00Z"), maxDuration: 30 });
    expect(slots[1]).toEqual({ start: new Date("2026-01-12T12:30:00Z"), maxDuration: 60 });
  });
  it("validates overlapping windows", () => {
    expect(validateWindows([{ dayOfWeek: 1, startMinute: 600, endMinute: 720 }, { dayOfWeek: 1, startMinute: 690, endMinute: 750 }])).toMatch(/overlap/);
    expect(validateWindows([{ dayOfWeek: 1, startMinute: 600, endMinute: 615 }])).toMatch(/half hour/);
    expect(validateWindows([{ dayOfWeek: 1, startMinute: 600, endMinute: 660 }, { dayOfWeek: 2, startMinute: 600, endMinute: 660 }])).toBeNull();
  });
});
