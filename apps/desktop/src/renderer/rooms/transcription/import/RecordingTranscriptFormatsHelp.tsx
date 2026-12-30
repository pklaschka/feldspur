import { Trans } from "@lingui/react/macro";
import { useId } from "react";
import { ExplanationPopover, getInvokerProps, LinkButton } from "../../../ui/index.ts";
import styles from "./RecordingTranscriptFormatsHelp.module.css";

/**
 * “Welche Formate gehen?” at the start of the import dialog's footer (`explanationLink` of the `Dialog`): a link that
 * opens a small sheet above it with the formats of transcript files that can be imported.
 */
export function RecordingTranscriptFormatsHelp() {
  const formatsSheetId = useId();
  return (
    <>
      <LinkButton {...getInvokerProps(formatsSheetId, "toggle-popover")}>
        <Trans comment="Link in the import dialog: opens a small sheet with the formats of transcript files that can be imported">
          Welche Formate gehen?
        </Trans>
      </LinkButton>
      <ExplanationPopover
        id={formatsSheetId}
        heading={
          <Trans comment="Heading of the small sheet behind “Welche Formate gehen?” in the import dialog; the list of file formats follows">
            Unterstützte Formate
          </Trans>
        }
      >
        <ul className={styles.recordingTranscriptFormatsHelp}>
          <li>
            <Trans comment="Supported format of a transcript file: file types in bold, then what they are">
              <b>SRT und VTT</b>, also Untertitel
            </Trans>
          </li>
          <li>
            <Trans comment="Supported format of a transcript file: file type in bold, then where it comes from">
              <b>JSON</b> aus Whisper
            </Trans>
          </li>
          <li>
            <Trans comment="Supported format of a transcript file: file type in bold, then its columns">
              <b>TSV</b> mit den Spalten Start, Ende und Text
            </Trans>
          </li>
        </ul>
        <p>
          <Trans comment="Below the supported formats of a transcript file: what the times in the file count from">
            Zeiten zählen ab dem Anfang der Aufnahme.
          </Trans>
        </p>
      </ExplanationPopover>
    </>
  );
}
