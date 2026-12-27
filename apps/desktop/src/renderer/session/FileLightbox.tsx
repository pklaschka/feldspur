/**
 * The large view (“Groß ansehen”) of one file of the session, the same in every room: the `Lightbox` of `ui` with the
 * top line that says which file this is.
 */
import { toPlainDateString, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SourceView } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";
import { SOURCE_KIND_ICON } from "../platform/index.ts";
import { Icon, Lightbox, type LightboxProps } from "../ui/index.ts";
import styles from "./FileLightbox.module.css";

/** What the top line of the large view says about a file. */
export type LightboxFile = Pick<
  SourceView,
  "label" | "fileName" | "sourceKind" | "deviceLabel" | "startPlainDateTimeMs" | "endPlainDateTimeMs"
>;

/** Properties of `FileLightbox`: those of `Lightbox`, with the file in place of sign, heading and facts. */
export interface FileLightboxProps extends Omit<LightboxProps, "sign" | "title" | "facts"> {
  /** The file that is shown; `undefined` while none is (the lightbox is closed then). */
  source: LightboxFile | undefined;
  /**
   * The heading in place of the file's short label and name, where the room names something more exact: the diary
   * entry on a scan (“T-02 · 2 · Heft.pdf”).
   */
  title?: ReactNode;
}

/**
 * The lightbox of a file: in its top line the round sign of the file's kind, its short label in the kind's colour, its
 * name in the reading face, then the device it is from and when (“Kamera Stativ · 14.09.2026, 10:33:12 bis 10:47:22
 * Uhr”; a file without a place on the time axis names the device alone). Everything else is the `Lightbox` of `ui`.
 */
export function FileLightbox({ source, title, ...lightboxProps }: FileLightboxProps) {
  return (
    <Lightbox
      {...lightboxProps}
      sign={
        source && (
          <span className={styles.fileLightbox} data-kind={source.sourceKind} aria-hidden="true">
            <Icon name={SOURCE_KIND_ICON[source.sourceKind]} />
          </span>
        )
      }
      title={
        title ??
        (source && (
          <>
            <strong className={styles.label} data-kind={source.sourceKind}>
              {source.label}
            </strong>{" "}
            {/* plain: the file's name, the second part of the heading; only its face differs from the label's */}
            <span className={styles.fileName}>{source.fileName}</span>
          </>
        ))
      }
      facts={source && <FileFacts source={source} />}
    />
  );
}

/** Device and time of a file, as one line: the day, then the time of day, for a recording from when to when. */
function FileFacts({ source }: { source: LightboxFile }) {
  const { i18n } = useLingui();
  const { deviceLabel, startPlainDateTimeMs, endPlainDateTimeMs } = source;
  if (startPlainDateTimeMs === null) return deviceLabel;
  const dateText = formatDate(toPlainDateString(startPlainDateTimeMs), i18n.locale);
  const startPlainTimeString = toPlainTimeString(startPlainDateTimeMs);
  if (endPlainDateTimeMs === null || endPlainDateTimeMs <= startPlainDateTimeMs) {
    return (
      <Trans comment="After the name of a photo or scan shown large: {deviceLabel}: the device it is from, like “Handy Testperson A”; {dateText}: the day, like 14.09.2026; {startPlainTimeString}: the time of day, like 10:12:13">
        {deviceLabel} · {dateText}, {startPlainTimeString} Uhr
      </Trans>
    );
  }
  const endPlainTimeString = toPlainTimeString(endPlainDateTimeMs);
  return (
    <Trans comment="After the name of a recording shown large: {deviceLabel}: the device it is from, like “Kamera Stativ”; {dateText}: the day it starts, like 14.09.2026; {startPlainTimeString}, {endPlainTimeString}: when it starts and ends, like 10:33:12 and 10:47:22">
      {deviceLabel} · {dateText}, {startPlainTimeString} bis {endPlainTimeString} Uhr
    </Trans>
  );
}
