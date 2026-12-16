import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../../shared/api.ts";
import { formatDurationShort } from "../../i18n/index.ts";
import { Badge } from "../../ui/index.ts";
import { findBasisFile } from "./fileInspector.ts";
import styles from "./FilePlacement.module.css";

/**
 * Why a file lies where it lies, one sentence per kind of what its place rests on. `other` is the short label of the
 * file it hangs on (“follows”, “part”); the other kinds do not use it.
 */
const PLACEMENT_REASON_TEXT = {
  // lingui-set comment="Sidebar of a file on the time axis, below its time: why the file lies there"
  metadata: () => msg`Die Uhrzeit steht in den Metadaten der Datei.`,
  filename: () => msg`Die Uhrzeit steht im Dateinamen.`,
  spoken: () => msg`Die Uhrzeit wurde in der Aufnahme angesagt oder gezeigt.`,
  anchor: () => msg`Ein Anker legt die Datei an diese Stelle.`,
  manual: () => msg`Die Uhrzeit hast du von Hand eingetragen.`,
  checked: () => msg`Du hast die Lage geprüft.`,
  diary: () => msg`Die Uhrzeit steht als Randnotiz im Tagebuch.`,
  // lingui-reset
  follows: (other) =>
    msg({
      comment:
        "Sidebar of a file on the time axis: why the file lies there; {other}: short label of the recording it continues, like V-01",
      message: `Die Aufnahme schließt an ${other} an und übernimmt deren Uhrzeit.`,
    }),
  part: (other) =>
    msg({
      comment:
        "Sidebar of a file on the time axis: why the file lies there; {other}: short label of the image of the same page",
      message: `Das Bild zeigt dieselbe Seite wie ${other} und liegt mit ihm.`,
    }),
} as const satisfies Record<NonNullable<SourceView["basisKind"]>, (other: string) => MessageDescriptor>;

/**
 * “Lage” in the sidebar of a file: from when to when it lies on the time axis (a photo: when), how sure that is
 * with its tolerance (as the main process rates the place, `SourceView.status`), and in one sentence why it lies
 * there. A file without a time says so; a context file says that it belongs to the whole day instead.
 *
 * @param props.sources The session's files, to name the one this file hangs on.
 */
export function FilePlacement({ source, sources }: { source: SourceView; sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  if (source.status === "context") {
    return (
      <p className={styles.reason}>
        <Trans comment="Sidebar of a file on the time axis, under “Lage”: the file is context (= „Kontext“), kept without a time on purpose">
          Kontext: Die Datei gilt für den ganzen Tag und steht ohne Uhrzeit vor der Zeitachse.
        </Trans>
      </p>
    );
  }
  if (source.startPlainDateTimeMs === null) {
    return (
      <p className={styles.reason}>
        <Trans comment="Sidebar of a file on the time axis, under “Lage”: the file has no time yet">
          Noch ohne Uhrzeit. Die Datei liegt deshalb nicht auf der Zeitachse.
        </Trans>
      </p>
    );
  }
  const startPlainTimeString = toPlainTimeString(source.startPlainDateTimeMs);
  const hasLength = source.endPlainDateTimeMs !== null && source.endPlainDateTimeMs > source.startPlainDateTimeMs;
  const endPlainTimeString = hasLength ? toPlainTimeString(source.endPlainDateTimeMs!) : null;
  const tolerance = source.uncertaintyMs === null ? null : formatDurationShort(source.uncertaintyMs, i18n.locale);
  const basisFileLabel = findBasisFile(source, sources)?.label ?? "";
  return (
    <div className={styles.filePlacement}>
      <p className={styles.times}>
        <strong>{endPlainTimeString ? `${startPlainTimeString} – ${endPlainTimeString}` : startPlainTimeString}</strong>
        <CertaintyBadge isCertain={source.status === "ok"} tolerance={tolerance} />
      </p>
      {source.basisKind && (
        <p className={styles.reason}>{i18n._(PLACEMENT_REASON_TEXT[source.basisKind](basisFileLabel))}</p>
      )}
    </div>
  );
}

/** “sicher · ± 1 Sek.” or “Lage unsicher · ± 5 Min.”; without the tolerance when the view names none. */
function CertaintyBadge({ isCertain, tolerance }: { isCertain: boolean; tolerance: string | null }) {
  if (isCertain) {
    return (
      <Badge tone="good">
        {tolerance === null ? (
          <Trans comment="Badge in the sidebar of a file on the time axis: its place is certain">sicher</Trans>
        ) : (
          <Trans comment="Badge in the sidebar of a file on the time axis: its place is certain; {tolerance}: like “1 Sek.”">
            sicher · ± {tolerance}
          </Trans>
        )}
      </Badge>
    );
  }
  return (
    <Badge tone="warn">
      {tolerance === null ? (
        <Trans comment="Badge in the sidebar of a file on the time axis: Feldspur only assumes its place">
          Lage unsicher
        </Trans>
      ) : (
        <Trans comment="Badge in the sidebar of a file on the time axis: Feldspur only assumes its place; {tolerance}: like “5 Min.”">
          Lage unsicher · ± {tolerance}
        </Trans>
      )}
    </Badge>
  );
}
