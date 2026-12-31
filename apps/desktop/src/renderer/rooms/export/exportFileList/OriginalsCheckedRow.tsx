import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ExportProgress, OriginalsCheckCounts } from "../../../../shared/api/index.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { ExportFileProgressMarkSign } from "./ExportFileProgressMarkSign.tsx";
import { ExportFileRow } from "./ExportFileRow.tsx";

/**
 * The first row of the list of files during and directly after an export: “Originale geprüft” with how many files
 * are unchanged and, after “Trotzdem ausgeben”, how many are missing or changed; while the check still runs,
 * “Originale werden geprüft” with how much is read.
 *
 * @param props.originalsCheckCounts What the check found; `null` while it runs.
 * @param props.exportProgress The running step, for how much is read; `null` after the export.
 */
export function OriginalsCheckedRow(props: {
  originalsCheckCounts: OriginalsCheckCounts | null;
  exportProgress: ExportProgress | null;
}) {
  const { i18n, t } = useLingui();
  const { originalsCheckCounts, exportProgress } = props;
  if (!originalsCheckCounts) {
    if (exportProgress?.exportStep !== "originalsCheck") return null;
    const readSize = formatBytes(exportProgress.done, i18n.locale);
    const wholeSize = formatBytes(exportProgress.total, i18n.locale);
    return (
      <ExportFileRow
        lead={<ExportFileProgressMarkSign exportFileProgressMark="beingWritten" label={t`wird gerade geprüft`} />}
        icon="shield"
        rowTitle={t({
          comment: "Room “Ausgabe”, first row of the list while the originals are checked",
          message: "Originale werden geprüft",
        })}
        fileEnding={null}
        purpose={
          <Trans comment="Room “Ausgabe”, while the originals are checked; {readSize}, {wholeSize}: sizes like “120 MB”">
            {readSize} von {wholeSize}
          </Trans>
        }
      />
    );
  }
  return (
    <ExportFileRow
      lead={<ExportFileProgressMarkSign exportFileProgressMark="inFolder" label={t`geprüft`} />}
      icon="shield"
      rowTitle={t({
        comment: "Room “Ausgabe”, first row of the list once the originals are checked",
        message: "Originale geprüft",
      })}
      fileEnding={null}
      purpose={<OriginalsCheckCountsText originalsCheckCounts={originalsCheckCounts} />}
    />
  );
}

/** “21 Dateien unverändert”, and after “Trotzdem ausgeben” how many are missing or changed. */
function OriginalsCheckCountsText(props: { originalsCheckCounts: OriginalsCheckCounts }) {
  const { unchangedCount, missingCount, changedCount } = props.originalsCheckCounts;
  return (
    <>
      <Plural
        comment="Room “Ausgabe”, row “Originale geprüft”; #: number of original files"
        value={unchangedCount}
        one="# Datei unverändert"
        other="# Dateien unverändert"
      />
      {missingCount > 0 && (
        <Plural
          comment="Room “Ausgabe”, row “Originale geprüft”, continues “21 Dateien unverändert”; #: number of original files"
          value={missingCount}
          one=", eine fehlt und steht so im Begleitprotokoll"
          other=", # fehlen und stehen so im Begleitprotokoll"
        />
      )}
      {changedCount > 0 && (
        <Plural
          comment="Room “Ausgabe”, row “Originale geprüft”, continues “21 Dateien unverändert”; #: number of original files"
          value={changedCount}
          one=", eine geändert und steht so im Begleitprotokoll"
          other=", # geändert und stehen so im Begleitprotokoll"
        />
      )}
    </>
  );
}
