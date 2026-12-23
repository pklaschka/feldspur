import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Ref } from "react";
import type { LastSessionExport } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { usePlatform } from "../../../platform/index.ts";
import { formatBytes, formatDateTime } from "../../../i18n/index.ts";
import { Badge, CommandButton, CommandIconButton, LinkButton } from "../../../ui/index.ts";
import type { CitedMoment } from "../citationText.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { MontageIdText } from "../MontageIdText.tsx";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { formatTookMinutes } from "../exportTexts.ts";
import { StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";
import styles from "./FinishedCard.module.css";

/** The section of the handbook on citing a moment from the export. */
const CITING_HANDBOOK_ANCHOR = "sec-stelle-zitieren";
/** The section of the handbook on the export, which says how the session transcript gets into MAXQDA. */
const IMPORT_HANDBOOK_ANCHOR = "sec-ausgeben";

/** “30.11.2026, 14:32 · 8 Dateien · 2,1 GB · Dauer 19 Min.”: when, how much and how long. */
function LastExportFigures(props: { lastExport: LastSessionExport }) {
  const { i18n } = useLingui();
  const { lastExport } = props;
  const exportedAtText = formatDateTime(lastExport.exportedAt, i18n.locale);
  const { fileCount } = lastExport;
  const totalSize = formatBytes(lastExport.totalSizeBytes, i18n.locale);
  const tookDuration = lastExport.tookDurationMs === null ? null : formatTookMinutes(lastExport.tookDurationMs, i18n);
  return (
    <StatusCardNote>
      {exportedAtText} ·{" "}
      <Plural
        comment="Room “Ausgabe”, card “Der Ordner steht.”: number of files of the last export"
        value={fileCount}
        one="# Datei"
        other="# Dateien"
      />{" "}
      · {totalSize}
      {tookDuration && (
        <>
          {" · "}
          <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”: how long the export took; {tookDuration}: like “19 Min.”">
            Dauer {tookDuration}
          </Trans>
        </>
      )}
    </StatusCardNote>
  );
}

/** How a moment is cited: the citation of one moment, “Kopieren” and the link into the handbook. */
function CitationSection(props: { citation: string; citedMoment: CitedMoment | null; actions: ExportRoomActions }) {
  return (
    <StatusCardSection
      caption={
        <Trans comment="Room “Ausgabe”: caption above the citation of a place of the session">
          So zitierst du eine Stelle
        </Trans>
      }
      captionDetail={
        props.citedMoment === "lastViewedInPreview" ? (
          <Trans comment="Room “Ausgabe”, behind “So zitierst du eine Stelle”: which place the citation shows">
            hier die zuletzt angesehene
          </Trans>
        ) : props.citedMoment === "firstSessionTranscriptLine" ? (
          <Trans comment="Room “Ausgabe”, behind “So zitierst du eine Stelle”: which place the citation shows">
            hier die erste Zeile
          </Trans>
        ) : undefined
      }
    >
      <p className={styles.citation}>{props.citation}</p>
      <div className={styles.citationActions}>
        <CommandButton command={EXPORT_COMMANDS.copyCitation} icon="copy" size="sm">
          <Trans comment="Room “Ausgabe”: button that copies the citation shown above">Kopieren</Trans>
        </CommandButton>
        <LinkButton onClick={() => props.actions.openHandbookSection(CITING_HANDBOOK_ANCHOR)}>
          <Trans comment="Room “Ausgabe”: link that opens the handbook's section on citing from the export">
            Handbuch: Aus der Ausgabe zitieren
          </Trans>
        </LinkButton>
      </div>
    </StatusCardSection>
  );
}

/** Set off with a line: how the session transcript gets into MAXQDA, and the link into the handbook. */
function ImportNote(props: { hasMontageVideo: boolean; actions: ExportRoomActions }) {
  return (
    <div className={styles.importNote}>
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”: how the session transcript gets into MAXQDA">
          Das Einsatztranskript importierst du in MAXQDA als Dokument, die Zeitmarken kommen mit.
        </Trans>{" "}
        {props.hasMontageVideo && (
          <>
            <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”, continues the sentence about MAXQDA when there is a montage video">
              Das Montagevideo ordnest du dem Dokument dort zu.
            </Trans>{" "}
          </>
        )}
        <LinkButton onClick={() => props.actions.openHandbookSection(IMPORT_HANDBOOK_ANCHOR)}>
          <Trans comment="Room “Ausgabe”: link that opens the handbook's section on importing into MAXQDA">
            So geht der Import
          </Trans>
        </LinkButton>
      </StatusCardNote>
    </div>
  );
}

/** The folder of an earlier export under another name that still lies beside this one, and a link that shows it. */
function FormerExportDirNote(props: { formerSessionExportDir: string }) {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const formerFolderName = props.formerSessionExportDir.split(/[\\/]/).at(-1);
  return (
    <StatusCardNote>
      <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”, when the session's folder got another name since the last export; {formerFolderName}: like “2026-09-14_Wochenmarkt”">
        Der frühere Ordner {formerFolderName} liegt noch daneben. Feldspur löscht ihn nicht.
      </Trans>{" "}
      <LinkButton onClick={() => void platform.showInFolder(props.formerSessionExportDir).catch(showErrorToast)}>
        <Trans comment="Room “Ausgabe”: link that shows the folder of an earlier export in the file manager">
          Früheren Ordner zeigen
        </Trans>
      </LinkButton>
    </StatusCardNote>
  );
}

/**
 * The card of a session whose folder is written and current (design `ordner-fertig`), with the offset shadow only
 * this card has: “Der Ordner steht.” with the badge “aktuell”, when, how many files, size and duration; the montage
 * ID with a button that copies it; how a moment is cited, with the citation of the moment looked at last, “Kopieren”
 * and the link into the handbook; how the session transcript gets into MAXQDA; the main button “Ordner zeigen” and “Im
 * Viewer ansehen”; that the folder explains itself; and, directly after an export, the folder of an
 * earlier one that still lies beside it.
 *
 * @param props.formerSessionExportDir The folder an earlier export left beside this one; `null`: none.
 * @param props.citation The citation of a moment of the session.
 * @param props.citedMoment Which moment that is; `null`: the citation names none.
 */
export function FinishedCard(props: {
  lastExport: LastSessionExport;
  formerSessionExportDir: string | null;
  citation: string;
  citedMoment: CitedMoment | null;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { lastExport, actions } = props;
  const kindsInFolder = new Set(lastExport.fileKindsInFolder);
  return (
    <StatusCard
      className={styles.finishedCard}
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card when the folder is written and current">
          Der Ordner steht.
        </Trans>
      }
      badge={
        <Badge tone="good">
          <Trans comment="Room “Ausgabe”: badge at “Der Ordner steht.”: the export matches the session">aktuell</Trans>
        </Badge>
      }
    >
      <div className={styles.figures}>
        <LastExportFigures lastExport={lastExport} />
      </div>
      <StatusCardSection
        caption={<Trans comment="Room “Ausgabe”: caption above the montage ID of the export">Montage-ID</Trans>}
      >
        <div className={styles.montageId}>
          <MontageIdText montageId={lastExport.montageId} />
          <CommandIconButton command={EXPORT_COMMANDS.copyMontageId} icon="copy" size="sm" variant="ghost" />
        </div>
      </StatusCardSection>
      <CitationSection citation={props.citation} citedMoment={props.citedMoment} actions={actions} />
      <ImportNote hasMontageVideo={kindsInFolder.has("montageVideo")} actions={actions} />
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.showExportDir} variant="primary" icon="folder" />
        {kindsInFolder.has("viewer") && <CommandButton command={EXPORT_COMMANDS.openViewer} icon="eye" />}
      </StatusCardActions>
      {kindsInFolder.has("readme") && (
        <StatusCardNote>
          <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”, when the folder has a readme">
            Der Ordner erklärt sich selbst. Du kannst ihn so weitergeben.
          </Trans>
        </StatusCardNote>
      )}
      {props.formerSessionExportDir && <FormerExportDirNote formerSessionExportDir={props.formerSessionExportDir} />}
    </StatusCard>
  );
}
