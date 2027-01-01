/**
 * The lightbox (“Groß ansehen”) of one file of the session, the same in every room: the `Lightbox` of `ui` with the
 * top line that says which file this is.
 */
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../shared/api/index.ts";
import { formatDate } from "../i18n/index.ts";
import { getShowInFolderLabel } from "../commands/index.ts";
import { ErrorNote } from "../errors/index.ts";
import { useShowSourceInFolderMutation } from "../files/index.ts";
import { SOURCE_KIND_ICON } from "../platform/index.ts";
import { Icon, IconButton, Lightbox, type LightboxProps } from "../ui/index.ts";
import styles from "./FileLightbox.module.css";

/** Properties of `FileLightbox`: those of `Lightbox`, with the file in place of icon, heading and facts. */
export interface FileLightboxProps extends Omit<
  LightboxProps,
  "sourceKindIcon" | "title" | "facts" | "headerAction" | "message" | "className"
> {
  /** The session the file is in. */
  sessionId: string;
  /** The file that is shown; `undefined` while none is (the lightbox is closed then). */
  source: LightboxFile | undefined;
}

/** What the top line of the lightbox says about a file. */
type LightboxFile = Pick<
  SourceView,
  "id" | "label" | "fileName" | "sourceKind" | "deviceLabel" | "startPlainDateTimeMs" | "endPlainDateTimeMs"
>;

/**
 * The lightbox of a file: in its top line the round icon of the file's kind, its short label in the kind's color, its
 * name in the reading face, then the device it is from and when (“Kamera Stativ · 14.09.2026, 10:33:12 bis 10:47:22
 * Uhr”; a file without a place on the time axis names the device alone). Beside the cross is the button that shows the
 * file in the system's file manager; if the file is gone, a note above the stage says so. Everything else is the
 * `Lightbox` of `ui`.
 */
export function FileLightbox({ source, sessionId, ...lightboxProps }: FileLightboxProps) {
  const { i18n } = useLingui();
  const showSourceInFolderMutation = useShowSourceInFolderMutation(sessionId);
  // What went wrong with one file says nothing about the next one, or about the same one opened later.
  const isErrorOfShownFile = showSourceInFolderMutation.variables === source?.id;
  const showInFolderError = isErrorOfShownFile ? showSourceInFolderMutation.error : null;
  return (
    <Lightbox
      {...lightboxProps}
      className={styles.fileLightbox}
      sourceKindIcon={
        source && (
          <span className={styles.sourceKindIcon} data-kind={source.sourceKind} aria-hidden="true">
            <Icon name={SOURCE_KIND_ICON[source.sourceKind]} />
          </span>
        )
      }
      title={
        source && (
          <>
            <strong className={styles.label} data-kind={source.sourceKind}>
              {source.label}
            </strong>{" "}
            {/* plain: the file's name, the second part of the heading; only its face differs from the label's */}
            <span className={styles.fileName}>{source.fileName}</span>
          </>
        )
      }
      facts={source && <FileFacts source={source} />}
      headerAction={
        source && (
          <IconButton
            icon="folder"
            label={i18n._(getShowInFolderLabel())}
            onClick={() => showSourceInFolderMutation.mutate(source.id)}
          />
        )
      }
      message={showInFolderError && <ErrorNote error={showInFolderError} isInsideAlert />}
      onClose={() => {
        showSourceInFolderMutation.reset();
        lightboxProps.onClose();
      }}
    />
  );
}

/** Device and time of a file, as one line: the date, then the time of day, for a recording from when to when. */
function FileFacts({ source }: { source: LightboxFile }) {
  const { i18n } = useLingui();
  const { deviceLabel, startPlainDateTimeMs, endPlainDateTimeMs } = source;
  if (startPlainDateTimeMs === null) return deviceLabel;
  const dateText = formatDate(toPlainDateString(startPlainDateTimeMs), i18n.locale);
  const startPlainTimeString = toPlainTimeString(startPlainDateTimeMs);
  if (endPlainDateTimeMs === null || endPlainDateTimeMs <= startPlainDateTimeMs) {
    return (
      <Trans comment="After the name of a photo or scan in the lightbox: {deviceLabel}: the device it is from, like “Handy Testperson A”; {dateText}: the date, like 14.09.2026; {startPlainTimeString}: the time of day, like 10:12:13">
        {deviceLabel} · {dateText}, {startPlainTimeString} Uhr
      </Trans>
    );
  }
  const endPlainTimeString = toPlainTimeString(endPlainDateTimeMs);
  return (
    <Trans comment="After the name of a recording in the lightbox: {deviceLabel}: the device it is from, like “Kamera Stativ”; {dateText}: the date it starts, like 14.09.2026; {startPlainTimeString}, {endPlainTimeString}: when it starts and ends, like 10:33:12 and 10:47:22">
      {deviceLabel} · {dateText}, {startPlainTimeString} bis {endPlainTimeString} Uhr
    </Trans>
  );
}
