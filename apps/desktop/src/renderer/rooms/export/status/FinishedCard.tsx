import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Ref } from "react";
import type { LastSessionExport } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { getNameInPath } from "../../../model/index.ts";
import { usePlatform } from "../../../platform/index.ts";
import { formatBytes, formatDateTime } from "../../../i18n/index.ts";
import { Badge, CommandButton, CommandIconButton, LinkButton, Note } from "../../../ui/index.ts";
import type { CitedMoment } from "../citationText.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { MontageIdText } from "../montageVideo/index.ts";
import type { ExportRoomActions } from "../model/index.ts";
import { formatTookDuration } from "../exportTexts/index.ts";
import { StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";
import styles from "./FinishedCard.module.css";

/** The section of the handbook on citing a moment from the export. */
const CITING_HANDBOOK_ANCHOR = "sec-stelle-zitieren";
/** The section of the handbook on the export, which says how the session transcript gets into f4 and MAXQDA. */
const IMPORT_HANDBOOK_ANCHOR = "sec-ausgeben";

/**
 * The card of a session whose folder is written and current (design `ordner-fertig`), with the offset shadow only
 * this card has: “Der Ordner steht.” with the badge “aktuell”, when, how many files, size and duration; the montage
 * ID with a button that copies it; how a moment is cited, with the citation of the moment looked at last, “Kopieren”
 * and the link into the handbook; how the session transcript gets into f4 and MAXQDA; the main button “Ordner
 * zeigen” and “Im Viewer ansehen”; that the folder can be passed on; and how to export again with other files.
 * Directly after an export a note below the figures names the folder of an earlier one that still lies beside it, or
 * says that this one went into another folder; the cross then closes the card, and the room is about the export
 * folder again.
 *
 * @param props.formerSessionExportFolder The folder an earlier export left beside this one; `null`: none.
 * @param props.isElsewhere The export went into another folder than the export folder this one time.
 * @param props.citation The citation of a moment of the session.
 * @param props.citedMoment Which moment that is; `null`: the citation names none.
 */
export function FinishedCard(props: {
  lastExport: LastSessionExport;
  formerSessionExportFolder: string | null;
  isElsewhere: boolean;
  citation: string;
  citedMoment: CitedMoment | null;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { lastExport, actions } = props;
  const exportFileKindsInFolder = new Set(lastExport.exportFileKindsInFolder);
  return (
    <StatusCard
      className={styles.finishedCard}
      onDismiss={props.isElsewhere ? actions.dismissOutcome : undefined}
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
      <LastExportFigures lastExport={lastExport} />
      {props.isElsewhere && <ExportedElsewhereNote folder={lastExport.folder} />}
      {props.formerSessionExportFolder && (
        <FormerExportFolderNote formerSessionExportFolder={props.formerSessionExportFolder} />
      )}
      <StatusCardSection
        caption={<Trans comment="Room “Ausgabe”: caption above the montage ID of the export">Montage-ID</Trans>}
      >
        <div className={styles.montageId}>
          <MontageIdText montageId={lastExport.montageId} />
          <CommandIconButton command={EXPORT_COMMANDS.copyMontageId} icon="copy" size="sm" variant="ghost" />
        </div>
      </StatusCardSection>
      <CitationSection citation={props.citation} citedMoment={props.citedMoment} actions={actions} />
      <ImportNote hasMontageVideo={exportFileKindsInFolder.has("montageVideo")} actions={actions} />
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.showExportFolder} variant="primary" icon="folder" />
        {exportFileKindsInFolder.has("viewer") && <CommandButton command={EXPORT_COMMANDS.openViewer} icon="eye" />}
      </StatusCardActions>
      <WhatNextNote hasReadme={exportFileKindsInFolder.has("readme")} isElsewhere={props.isElsewhere} />
    </StatusCard>
  );
}

/** “30.11.2026, 14:32 Uhr · 8 Dateien · 2,1 GB · Dauer 19 Min.”: when, how much and how long. */
function LastExportFigures(props: { lastExport: LastSessionExport }) {
  const { i18n } = useLingui();
  const { lastExport } = props;
  const exportedAtText = formatDateTime(lastExport.exportedAt, i18n.locale);
  const { fileCount } = lastExport;
  const totalSize = formatBytes(lastExport.totalSizeBytes, i18n.locale);
  const tookDuration = lastExport.tookDurationMs === null ? null : formatTookDuration(lastExport.tookDurationMs, i18n);
  return (
    <StatusCardNote className={styles.figures}>
      <Trans comment="Room “Ausgabe”, on its own or before further figures: when the last export was made; {exportedAtText}: date and time of day">
        <time dateTime={lastExport.exportedAt}>{exportedAtText}</time> Uhr
      </Trans>{" "}
      ·{" "}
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

/** Set off with a line: how the session transcript gets into f4 and MAXQDA, and the link into the handbook. */
function ImportNote(props: { hasMontageVideo: boolean; actions: ExportRoomActions }) {
  return (
    <aside className={styles.importNote}>
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”: how the session transcript gets into f4 (German transcription software) and MAXQDA; the names in quotation marks are menu entries of MAXQDA">
          Das Einsatztranskript öffnest du direkt in f4 oder importierst es in MAXQDA unter „Transkripte“ als
          „f4/f5-Transkript“.
        </Trans>{" "}
        {props.hasMontageVideo && (
          <>
            <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”, continues the sentence about MAXQDA when there is a montage video">
              MAXQDA fragt dann nach dem Montagevideo.
            </Trans>{" "}
          </>
        )}
        <LinkButton onClick={() => props.actions.openHandbookSection(IMPORT_HANDBOOK_ANCHOR)}>
          <Trans comment="Room “Ausgabe”: link that opens the handbook's section on importing into MAXQDA">
            So geht der Import
          </Trans>
        </LinkButton>
      </StatusCardNote>
    </aside>
  );
}

/**
 * The folder of an earlier export under another name that still lies beside this one, and a link that shows it. It
 * stands out: two folders of the same session side by side are easily mixed up when one is passed on.
 */
function FormerExportFolderNote(props: { formerSessionExportFolder: string }) {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const formerFolderName = getNameInPath(props.formerSessionExportFolder);
  return (
    <Note
      tone="warn"
      title={
        <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”: title of the note when the session's folder got another name since the last export">
          Daneben liegt noch der frühere Ordner
        </Trans>
      }
    >
      <p className={styles.noteText}>
        <Trans comment="Room “Ausgabe”, note on the folder of an earlier export; {formerFolderName}: like “2026-09-14_Wochenmarkt”, set bold">
          <strong>{formerFolderName}</strong> enthält einen älteren Stand. Feldspur löscht ihn nicht. Wenn du ihn nicht
          mehr brauchst, kannst du ihn selbst löschen.
        </Trans>{" "}
        <LinkButton onClick={() => void platform.showInFolder(props.formerSessionExportFolder).catch(showErrorToast)}>
          <Trans comment="Room “Ausgabe”: link that shows the folder of an earlier export in the file manager">
            Früheren Ordner zeigen
          </Trans>
        </LinkButton>
      </p>
    </Note>
  );
}

/** That this export went into another folder than the export folder above, which stays what it is. */
function ExportedElsewhereNote({ folder }: { folder: string }) {
  return (
    <Note
      title={
        <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”: title of the note after “Einmalig in anderen Ordner ausgeben…”">
          Diese Ausgabe liegt in einem anderen Ordner
        </Trans>
      }
    >
      <p className={styles.noteText}>
        <Trans comment="Room “Ausgabe”, note after an export into another folder this one time; {folder}: path of that folder">
          Der Ordner: {folder}. Die nächste Ausgabe geht wieder in den Ausgabeordner oben.
        </Trans>
      </p>
    </Note>
  );
}

/** That the folder can be passed on, and how the button “Erneut ausgeben” comes back for an export with other files. */
function WhatNextNote(props: { hasReadme: boolean; isElsewhere: boolean }) {
  if (!props.hasReadme && props.isElsewhere) return null;
  return (
    <StatusCardNote>
      {props.hasReadme && (
        <>
          <Trans comment="Room “Ausgabe”, card “Der Ordner steht.”, when the folder has a readme that explains it">
            Den Ordner kannst du so weitergeben – er ist selbsterklärend.
          </Trans>{" "}
        </>
      )}
      {!props.isElsewhere && (
        <Trans comment="Room “Ausgabe”, end of the card “Der Ordner steht.”, which has no button to export again while nothing changed: the ticks of the files and the settings of the montage video are to the left of the card; changing one brings the button “Erneut ausgeben”">
          Für eine andere Ausgabe ändere links die Auswahl.
        </Trans>
      )}
    </StatusCardNote>
  );
}
