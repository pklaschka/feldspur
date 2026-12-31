/**
 * The dialog “Details zu V-01” of the room “Material”: what Feldspur knows about one file, on one sheet.
 */
import type { FieldSession } from "@feldspur/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainDateString } from "@feldspur/core/time";
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { acceptsTimeEvidence, EvidenceList, FilePlacement, getFileFormatName } from "../../../files/index.ts";
import { formatBytes, formatDate, formatDurationWithUnit, SOURCE_KIND_NAME } from "../../../i18n/index.ts";
import { hasOpenConflict } from "../../../session/index.ts";
import { Caption, Dialog, LinkButton, PathText, SessionDate } from "../../../ui/index.ts";
import { ConflictBadge } from "../fileRows/ConflictBadge.tsx";
import styles from "./FileDetails.module.css";
import { FILE_LINK_TEXT, getFileLinks } from "./fileLinks.ts";
import { OriginalState } from "../fileRows/OriginalState.tsx";
import { material } from "../store.ts";

/** What every part of the details needs. */
interface FileDetailsPartProps {
  source: SourceView;
  sessionView: SessionView;
}

/**
 * The details of a file, to look something up without leaving the room: its name, kind and device, on which day and at
 * what time it lies and what that rests on (the same words and the same switches as in the sidebar of the time axis),
 * the files it hangs together with, and where its original lies and how it stands. A file without a time says so and
 * offers “Uhrzeit eintragen…”, whose dialog takes the place of this one. Names and paths can be selected. Open while
 * `source` is given.
 *
 * @param props.source The file to show; `undefined` keeps the dialog closed.
 */
export function FileDetails(props: { source: SourceView | undefined; sessionView: SessionView; onClose: () => void }) {
  const { t } = useLingui();
  const { source, sessionView } = props;
  const fileLabel = source?.label ?? "";
  return (
    <Dialog
      className={styles.fileDetails}
      size="lg"
      // Some files have no control in their details, and then only the focus lets the keyboard scroll them.
      isTextOnly
      open={source !== undefined}
      onClose={props.onClose}
      title={t({
        comment: "Heading of the dialog with everything Feldspur knows about a file; {fileLabel}: its short label",
        message: `Details zu ${fileLabel}`,
      })}
    >
      {source && (
        <>
          <FileFacts source={source} />
          <PlacementFacts source={source} sessionView={sessionView} />
          <LinkedFilesFacts source={source} sessionView={sessionView} />
          <OriginalFacts source={source} sessionView={sessionView} />
        </>
      )}
    </Dialog>
  );
}

/** What the file is: name, kind and format, device, and how long or how large its picture is where that is known. */
function FileFacts({ source }: { source: SourceView }) {
  const { i18n } = useLingui();
  const { deviceLabel, personName, durationMs, pictureSize } = source;
  const sourceKindName = i18n._(SOURCE_KIND_NAME[source.sourceKind]);
  const fileFormatName = getFileFormatName(source.fileName);
  return (
    <FactGroup heading={<Trans comment="Details of a file: heading above its name, kind and device">Datei</Trans>}>
      {/* lingui-set comment="Details of a file in the room “Material”: name of a line" */}
      <Fact factName={<Trans>Name</Trans>}>{source.fileName}</Fact>
      <Fact factName={<Trans>Art</Trans>}>
        {fileFormatName ? `${sourceKindName}, ${fileFormatName}` : sourceKindName}
      </Fact>
      {deviceLabel && (
        <Fact factName={<Trans>Gerät</Trans>}>
          {personName ? (
            <Trans comment="Details of a file: its device and who carried it; {deviceLabel}: the device, {personName}: the researcher">
              {deviceLabel}, geführt von {personName}
            </Trans>
          ) : (
            deviceLabel
          )}
        </Fact>
      )}
      {durationMs !== null && <Fact factName={<Trans>Länge</Trans>}>{formatDurationWithUnit(durationMs, i18n)}</Fact>}
      {pictureSize && (
        <Fact factName={<Trans>Auflösung</Trans>}>
          <PictureSizeText widthPx={pictureSize.widthPx} heightPx={pictureSize.heightPx} />
        </Fact>
      )}
      {/* lingui-reset */}
    </FactGroup>
  );
}

/** “3840 × 2160 Pixel”. */
function PictureSizeText({ widthPx, heightPx }: { widthPx: number; heightPx: number }) {
  return (
    <Trans comment="Details of a video: width and height of its picture in pixels">
      {widthPx} × {heightPx} Pixel
    </Trans>
  );
}

/** Where the file lies: its day, its time with how sure that is and why, and everything that names a time for it. */
function PlacementFacts({ source, sessionView }: FileDetailsPartProps) {
  const openTimeEntry = () =>
    material.send({ type: "openFileDialog", dialog: { kind: "timeEntryDialog", sourceIds: [source.id] } });
  return (
    <FactGroup heading={<Trans comment="Details of a file: heading above its day and time">Lage</Trans>}>
      <Fact factName={<Trans comment="Details of a file in the room “Material”: name of a line">Datum</Trans>}>
        <FileDate source={source} session={sessionView.session} />
      </Fact>
      <Fact factName={<Trans comment="Details of a file in the room “Material”: name of a line">Uhrzeit</Trans>}>
        <FilePlacement source={source} sources={sessionView.sources} />
        {acceptsTimeEvidence(source) && (
          <LinkButton className={styles.timeEntryLink} onClick={openTimeEntry}>
            <Trans comment="Link in the details of a file: opens the dialog to enter a time of day by hand">
              Uhrzeit eintragen…
            </Trans>
          </LinkButton>
        )}
      </Fact>
      <Fact factName={<Trans comment="Details of a file in the room “Material”: name of a line">Zeitbelege</Trans>}>
        {hasOpenConflict(source) && <ConflictBadge />}
        <EvidenceList source={source} sessionId={sessionView.session.id} />
      </Fact>
    </FactGroup>
  );
}

/**
 * The day a file lies on, or both days of a recording that goes past midnight. Context counts for the session's day.
 * Without a time there is no day, and while nobody knows the session's date (`isDateUnknown`), a time of day
 * does not name one either: the line then says what would.
 */
function FileDate({ source, session }: { source: SourceView; session: FieldSession }) {
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  if (session.isDateUnknown) {
    return (
      <p className={styles.openDate}>
        <Trans comment="Details of a file, line “Datum”: nobody knows yet what day the session was; “Einsatzdaten” is the dialog with the session's date">
          Noch offen, bis eine Datei ein Datum hat oder du es in den Einsatzdaten einträgst.
        </Trans>
      </p>
    );
  }
  if (source.placementStatus === "context") return <SessionDate session={session} />;
  if (startPlainDateTimeMs === null) {
    return (
      <p className={styles.openDate}>
        <Trans comment="Details of a file, line “Datum”: nothing says on which day the file was made">
          Noch unbekannt.
        </Trans>
      </p>
    );
  }
  const startPlainDateString = toPlainDateString(startPlainDateTimeMs);
  const endPlainDateString = toPlainDateString(endPlainDateTimeMs ?? startPlainDateTimeMs);
  return (
    <>
      <FormattedDate plainDateString={startPlainDateString} />
      {endPlainDateString !== startPlainDateString && (
        <>
          {" – "}
          <FormattedDate plainDateString={endPlainDateString} />
        </>
      )}
    </>
  );
}

/** A day as a date in the language of the UI. */
function FormattedDate({ plainDateString }: { plainDateString: string }) {
  const { i18n } = useLingui();
  return <time dateTime={plainDateString}>{formatDate(plainDateString, i18n.locale)}</time>;
}

/** The files this one hangs together with (`getFileLinks`); nothing for a file that stands for itself. */
function LinkedFilesFacts({ source, sessionView }: FileDetailsPartProps) {
  const { i18n } = useLingui();
  const fileLinks = getFileLinks(source, sessionView.sources);
  if (fileLinks.length === 0) return null;
  return (
    <FactGroup
      heading={
        <Trans comment="Details of a file: heading above the files it hangs together with (the recording it continues, the photos of its stack)">
          Verknüpft mit
        </Trans>
      }
    >
      {fileLinks.map(({ fileLinkKind, linkedFiles }) => (
        <Fact key={fileLinkKind} factName={i18n._(FILE_LINK_TEXT[fileLinkKind])}>
          <ul>
            {linkedFiles.map((linkedFile) => (
              <li key={linkedFile.id}>
                <strong>{linkedFile.label}</strong> {linkedFile.fileName}
              </li>
            ))}
          </ul>
        </Fact>
      ))}
    </FactGroup>
  );
}

/** The original file: how it stands, where it lies and how large it is. */
function OriginalFacts({ source, sessionView }: FileDetailsPartProps) {
  const { i18n } = useLingui();
  return (
    <FactGroup
      heading={<Trans comment="Details of a file: heading above the state and place of the original">Original</Trans>}
    >
      {/* lingui-set comment="Details of a file in the room “Material”: name of a line" */}
      <Fact factName={<Trans>Zustand</Trans>}>
        <OriginalState source={source} sessionId={sessionView.session.id} />
      </Fact>
      <Fact factName={<Trans>Ort</Trans>}>
        <PathText path={source.originalPath} />
      </Fact>
      <Fact factName={<Trans>Größe</Trans>}>{formatBytes(source.sizeBytes, i18n.locale)}</Fact>
      {/* lingui-reset */}
    </FactGroup>
  );
}

/** Some facts of one matter under their heading, as a list of names and values. */
function FactGroup(props: { heading: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.factGroup}>
      <Caption as="h2">{props.heading}</Caption>
      <dl className={styles.facts}>{props.children}</dl>
    </section>
  );
}

/** One fact: its name and beside it its value. */
function Fact(props: { factName: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{props.factName}</dt>
      <dd>{props.children}</dd>
    </div>
  );
}
