/**
 * Meldung nach dem Einsammeln (Issue #197): Zahlen über die eben übernommenen Quellen, so wie der Einsatz sie jetzt
 * zeigt. Gerechnet aus der fertigen Ansicht statt aus dem Importplan, damit Nachschärfen der Clipzeiten, die
 * Einstellung „Zeitstempel sind UTC“ und ein schon bestehender Abgleich genau so gelten wie danach in der Zeitachse.
 * Aufgerufen von `apps/desktop/src/main/ipc/sessions.ts`, getestet in `apps/desktop/test/import-tally.test.ts`.
 */
import type { SourceKind } from "@feldspur/core/model";
import type { ScanTally, SourceRow } from "../shared/api.ts";

/** Arten mit eigenem Gerät; Tagebuch und Notizen hängen an Sammelgeräten und zählen nicht als Gerät. */
const DEVICE_KINDS = new Set<SourceKind>(["video", "audio", "photo", "gps"]);

/** Zusammenfassung über die Quellen `ids` (nur die neu übernommenen) aus den Zeilen der Ansicht. */
export function tallyRows(rows: readonly SourceRow[], ids: ReadonlySet<string>): ScanTally {
  const kinds: Partial<Record<SourceKind, number>> = {};
  const devices = new Set<string>();
  let fromMs: number | null = null;
  let toMs: number | null = null;
  let durationMs = 0;
  for (const r of rows) {
    if (!ids.has(r.id)) continue;
    kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
    if (r.deviceId && DEVICE_KINDS.has(r.kind)) devices.add(r.deviceId);
    if (r.kind === "audio" || r.kind === "video") durationMs += r.durationMs ?? 0;
    if (r.startMs === null) continue;
    fromMs = fromMs === null ? r.startMs : Math.min(fromMs, r.startMs);
    const end = r.endMs ?? r.startMs;
    toMs = toMs === null ? end : Math.max(toMs, end);
  }
  return { kinds, devices: devices.size, fromMs, toMs, durationMs };
}
