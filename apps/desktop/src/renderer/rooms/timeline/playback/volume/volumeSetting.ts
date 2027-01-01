/** What the volume control of a file shows and sends as values. Pure functions. */
import type { VolumeSetting } from "@feldspur/core/volume";
import { toIntlLocale } from "../../../../i18n/index.ts";

/** A gain in words: “+4,5 dB”, “−3 dB”, “0 dB”. */
export function formatGainDb(gainDb: number, locale: string): string {
  const digits = new Intl.NumberFormat(toIntlLocale(locale), { signDisplay: "exceptZero", maximumFractionDigits: 1 });
  return `${digits.format(gainDb)} dB`;
}

/** The volume setting of a file with some of its three parts changed, as `setVolumeSetting` takes it. */
export function getVolumeSettingWith(setting: VolumeSetting, change: Partial<VolumeSetting>): VolumeSetting {
  return { ...setting, ...change };
}
