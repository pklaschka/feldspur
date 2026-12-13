import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { formatBytes, formatDurationDigits } from "../../i18n/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Disclosure, Icon, IconButton } from "../../ui/index.ts";
import { EvidenceList } from "./EvidenceList.tsx";
import { FilePlacement } from "./FilePlacement.tsx";
import styles from "./FileInspector.module.css";

/** How the original of a file stands, in the words of the line “Datei und Prüfsumme”. */
const ORIGINAL_STATE_TEXT = {
  // lingui-set comment="Sidebar of a file on the time axis, line “Datei und Prüfsumme”: how the original file stands"
  ok: msg`Original unverändert`,
  unchecked: msg`Original noch nicht geprüft`,
  changed: msg`Original verändert`,
  missing: msg`Original fehlt`,
  unreadable: msg`Original nicht lesbar`,
  // lingui-reset
} as const satisfies Record<SourceRow["file"], MessageDescriptor>;

/** Properties of `FileInspector`. */
export interface FileInspectorProps {
  /** The file the sidebar is about: the one selected on the time axis. */
  row: SourceRow;
  view: SessionView;
  /** Closes the sidebar, which unselects the file. */
  onClose: () => void;
}

/**
 * The sidebar of the file that is selected on the time axis: its short label and name, its device and length, its
 * picture, then “Lage” (`FilePlacement`: where it lies and why), “Zeitbelege” (`EvidenceList`: what names a time
 * for it, each with its switch) and, folded, the original file with its checksum. A region of its own beside the
 * time axis; closing it unselects the file. Its heading takes the focus when it opens for another file, so a
 * screen reader says which.
 */
export function FileInspector({ row, view, onClose }: FileInspectorProps) {
  const { t, i18n } = useLingui();
  const heading = useRef<HTMLHeadingElement>(null);
  const deviceLabel = view.allDevices.find((device) => device.id === row.deviceId)?.label ?? null;
  return (
    <aside
      className={styles.fileInspector}
      aria-label={t({
        comment: "Name of the sidebar that shows the file selected on the time axis",
        message: "Ausgewählte Datei",
      })}
    >
      <div className={styles.head}>
        <b className={styles.label} data-kind={row.kind}>
          {row.label}
        </b>
        <h2 ref={heading} tabIndex={-1} className={styles.fileName} title={row.fileName}>
          {row.fileName}
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({ comment: "Name of the button that closes the sidebar of a file", message: "Schließen" })}
          onClick={onClose}
        />
      </div>
      <FileSummary deviceLabel={deviceLabel} durationMs={row.durationMs} />
      <FilePicture row={row} />
      <h3 className={styles.sectionHeading}>
        <Trans comment="Heading in the sidebar of a file: where the file lies on the time axis">Lage</Trans>
      </h3>
      <FilePlacement row={row} rows={view.rows} />
      <h3 className={styles.sectionHeading}>
        <Trans comment="Heading in the sidebar of a file: everything that names a time for the file">Zeitbelege</Trans>
      </h3>
      <EvidenceList row={row} sessionId={view.session.id} />
      <div className={styles.disclosures}>
        <Disclosure
          label={
            <Trans comment="Line in the sidebar of a file that unfolds its path, size and checksum">
              Datei und Prüfsumme
            </Trans>
          }
          summary={i18n._(ORIGINAL_STATE_TEXT[row.file])}
        >
          <OriginalFile row={row} />
        </Disclosure>
      </div>
    </aside>
  );
}

/** “Kamera Stativ · 19:04 Min.” under the file's name: its device and, for a recording, its length. */
function FileSummary({ deviceLabel, durationMs }: { deviceLabel: string | null; durationMs: number | null }) {
  const duration = durationMs === null ? null : formatDurationDigits(durationMs);
  if (deviceLabel === null && duration === null) return null;
  return (
    <p className={styles.summary}>
      {deviceLabel !== null && duration !== null ? (
        <Trans comment="Under a file's name in its sidebar: its device and its length; {duration}: minutes and seconds like 19:04">
          {deviceLabel} · {duration} Min.
        </Trans>
      ) : duration !== null ? (
        <Trans comment="Under a file's name in its sidebar: its length; {duration}: minutes and seconds like 19:04">
          {duration} Min.
        </Trans>
      ) : (
        deviceLabel
      )}
    </p>
  );
}

/** The file's picture: a photo or scan itself, the first picture of a video, a sign for sound and everything else. */
function FilePicture({ row }: { row: SourceRow }) {
  const getMediaAddress = useMediaAddress();
  const picture = useRef<HTMLVideoElement>(null);
  const mediaAddress = getMediaAddress(row.id);
  // A picture only: the time axis plays the recordings, the sidebar stays silent.
  useEffect(() => picture.current?.pause(), [mediaAddress]);
  return (
    <figure className={styles.picture}>
      {row.previewable && !row.isPdf ? (
        <img src={mediaAddress} alt="" />
      ) : row.kind === "video" ? (
        <video ref={picture} src={mediaAddress} preload="metadata" muted playsInline />
      ) : (
        <Icon name={row.kind === "audio" ? "mic" : "file"} />
      )}
    </figure>
  );
}

/** Where the original lies, how large it is and its checksum, as collected. */
function OriginalFile({ row }: { row: SourceRow }) {
  const { i18n } = useLingui();
  return (
    <dl className={styles.originalFile}>
      {/* lingui-set comment="Sidebar of a file, unfolded “Datei und Prüfsumme”: name of a line" */}
      <dt>
        <Trans>Pfad</Trans>
      </dt>
      <dd>{row.originalPath}</dd>
      <dt>
        <Trans>Größe</Trans>
      </dt>
      <dd>{formatBytes(row.sizeBytes, i18n.locale)}</dd>
      <dt>
        <Trans>SHA-256</Trans>
      </dt>
      <dd>{row.sha256}</dd>
      {/* lingui-reset */}
    </dl>
  );
}
