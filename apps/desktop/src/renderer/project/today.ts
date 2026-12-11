/** Today's calendar day on this computer, “2026-09-14”: the date a new session starts with. */
export function today(): string {
  return Temporal.Now.plainDateISO().toString();
}
