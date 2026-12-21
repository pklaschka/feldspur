/**
 * The time zones a session or the clock of a device can be set to: every zone the system knows (IANA names such as “Europe/Berlin”), each with
 * its offset from UTC on the day of the session, because that is what decides how a UTC timestamp reads on site.
 */

/**
 * All time zones the system knows, sorted by name.
 *
 * @param current The zone that is set now; it is listed even if the system does not know it (a project from another
 *   computer), so that opening the dialog never changes it.
 */
export function getTimeZones(current: string): string[] {
  const zones = Intl.supportedValuesOf("timeZone");
  return zones.includes(current) ? zones : [current, ...zones];
}

/**
 * The offset of a zone from UTC on a day, as “UTC+2” or “UTC−3:30”.
 *
 * @param zone IANA name of the zone.
 * @param plainDateString Calendar day, “2026-09-14”; noon of that day decides between summer and winter time.
 * @returns The offset, or an empty text for a zone or a day the system cannot read.
 */
export function formatUTCOffset(zone: string, plainDateString: string): string {
  try {
    const noon = Temporal.PlainDate.from(plainDateString).toZonedDateTime({ timeZone: zone, plainTime: "12:00" });
    // “+02:00” reads as “UTC+2”, “-03:30” as “UTC−3:30”, with a real minus sign.
    const [, sign, hours, minutes] = /^([+-])(\d\d):(\d\d)/.exec(noon.offset) ?? [];
    if (!sign) return "";
    return `UTC${sign === "-" ? "−" : "+"}${Number(hours)}${minutes === "00" ? "" : `:${minutes}`}`;
  } catch {
    return "";
  }
}

/**
 * A zone as a list of zones names it: “Europe/Berlin · UTC+2”, with the offset on a day.
 *
 * @param plainDateString Calendar day, “2026-09-14”, usually the day of the session.
 */
export function formatZoneName(zone: string, plainDateString: string): string {
  return [zone.replaceAll("_", " "), formatUTCOffset(zone, plainDateString)].filter(Boolean).join(" · ");
}
