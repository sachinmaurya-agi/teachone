import { db } from "./db";

/** Platform settings configurable by administrators (FR-004 jurisdiction rules etc.). */
export const SETTING_DEFAULTS = {
  minimumIndependentAge: "18",
  // Empty until an administrator sets them; pages hide the line when empty.
  supportEmail: "",
  safeguardingContact: "",
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const rows = await db.platformSetting.findMany();
  const out: Record<string, string> = { ...SETTING_DEFAULTS };
  for (const r of rows) if (r.key in SETTING_DEFAULTS) out[r.key] = r.value;
  return out as Record<SettingKey, string>;
}

export async function getSetting(key: SettingKey) {
  const row = await db.platformSetting.findUnique({ where: { key } });
  return row?.value ?? SETTING_DEFAULTS[key];
}

