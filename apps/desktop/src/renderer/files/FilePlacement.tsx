import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../shared/api/index.ts";
import { formatUncertainty } from "../i18n/index.ts";
import { Badge } from "../ui/index.ts";
import { findBasisFile } from "../model/index.ts";
import styles from "./FilePlacement.module.css";

/**
 * Why a file is where it is on the time axis, one sentence per kind of basis for its place. `linkedFileLabel` is the
 * short label of the file it hangs on (`follows`, `mainImage`); the other kinds do not use it.
 */
const PLACEMENT_REASON_TEXT = {
  // lingui-set comment="Details of a file (sidebar on the time axis, dialog in “Material”), below its time: why the file lies there"
  metadata: () => msg`Die Uhrzeit steht in den Metadaten der Datei.`,
  filename: () => msg`Die Uhrzeit steht im Dateinamen.`,
  spoken: () => msg`Die Uhrzeit wurde in der Aufnahme angesagt oder gezeigt.`,
  anchor: () => msg`Ein Anker legt die Datei an diese Stelle.`,
  manual: () => msg`Die Uhrzeit hast du von Hand eingetragen.`,
  checked: () => msg`Du hast die Lage geprüft.`,
  diary: () => msg`Die Uhrzeit steht im Tagebuch als Notierzeit der Einträge.`,
  // lingui-reset
  follows: (linkedFileLabel) =>
    msg({
      comment:
        "Details of a file (sidebar on the time axis, dialog in “Material”): why the file lies there; {linkedFileLabel}: short label of the recording it continues, like V-01",
      message: `Die Aufnahme schließt an ${linkedFileLabel} an und übernimmt deren Uhrzeit.`,
    }),
  mainImage: (linkedFileLabel) =>
    msg({
      comment:
        "Details of a file (sidebar on the time axis, dialog in “Material”): why the file lies there; {linkedFileLabel}: short label of the image of the same page, or of the photo that shows the same",
      message: `Das Bild zeigt dasselbe wie ${linkedFileLabel} und liegt mit ihm.`,
    }),
} as const satisfies Record<
  NonNullable<SourceView["placementBasisKind"]>,
  (linkedFileLabel: string) => MessageDescriptor
>;

/**
 * Where a file is placed, as shown in the sidebar of the time axis and in the room “Material” (“Details zu …”): from
 * when to when it is on the time axis (a photo: when), how sure that is with its ± uncertainty (as the main process
 * rates the place, `SourceView.placementStatus`), and in one sentence why it is there. A file without a time says so; a
 * context file says that it belongs to the whole day instead.
 *
 * @param props.sources The session's files, to name the one this file hangs on.
 */
export function FilePlacement({ source, sources }: { source: SourceView; sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  if (source.placementStatus === "context") {
    return (
      <p className={styles.reason}>
        <Trans comment="Details of a file (sidebar on the time axis, dialog in “Material”), under “Lage”: the file is context (= „Kontext“), kept without a time on purpose">
          Kontext: Die Datei gilt für den ganzen Tag und steht ohne Uhrzeit vor der Zeitachse.
        </Trans>
      </p>
    );
  }
  if (source.startPlainDateTimeMs === null) {
    return (
      <p className={styles.reason}>
        <Trans comment="Details of a file (sidebar on the time axis, dialog in “Material”), under “Lage”: the file has no time yet">
          Noch ohne Uhrzeit. Die Datei liegt deshalb nicht auf der Zeitachse.
        </Trans>
      </p>
    );
  }
  const startPlainTimeString = toPlainTimeString(source.startPlainDateTimeMs);
  const hasLength = source.endPlainDateTimeMs !== null && source.endPlainDateTimeMs > source.startPlainDateTimeMs;
  const endPlainTimeString = hasLength ? toPlainTimeString(source.endPlainDateTimeMs!) : null;
  const uncertainty = source.uncertaintyMs === null ? null : formatUncertainty(source.uncertaintyMs, i18n);
  const basisFileLabel = findBasisFile(source, sources)?.label ?? "";
  return (
    <div className={styles.filePlacement}>
      <p className={styles.times}>
        <strong>
          <time dateTime={startPlainTimeString}>{startPlainTimeString}</time>
          {endPlainTimeString && (
            <>
              {" – "}
              <time dateTime={endPlainTimeString}>{endPlainTimeString}</time>
            </>
          )}
        </strong>
        <CertaintyBadge isCertain={source.placementStatus === "ok"} uncertainty={uncertainty} />
      </p>
      {source.placementBasisKind && (
        <p className={styles.reason}>{i18n._(PLACEMENT_REASON_TEXT[source.placementBasisKind](basisFileLabel))}</p>
      )}
    </div>
  );
}

/** “sicher · ± 1 s” or “Lage unsicher · ± 5 Min.”; without the uncertainty when the view names none. */
function CertaintyBadge({ isCertain, uncertainty }: { isCertain: boolean; uncertainty: string | null }) {
  if (isCertain) {
    return (
      <Badge tone="good">
        {uncertainty === null ? (
          <Trans comment="Badge in the details of a file: its place is certain">sicher</Trans>
        ) : (
          <Trans comment="Badge in the details of a file: its place is certain; {uncertainty}: like “1 s”">
            sicher · ± {uncertainty}
          </Trans>
        )}
      </Badge>
    );
  }
  return (
    <Badge tone="warn">
      {uncertainty === null ? (
        <Trans comment="Badge in the details of a file: Feldspur only assumes its place">Lage unsicher</Trans>
      ) : (
        <Trans comment="Badge in the details of a file: Feldspur only assumes its place; {uncertainty}: like “5 Min.”">
          Lage unsicher · ± {uncertainty}
        </Trans>
      )}
    </Badge>
  );
}
