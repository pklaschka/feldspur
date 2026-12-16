import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { formatBytes, formatDurationDigits } from "../../i18n/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { useEscapeCommand } from "../../commands/index.ts";
import { Caption, CommandIconButton, Disclosure, Icon } from "../../ui/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { EvidenceList } from "./EvidenceList.tsx";
import { FileActions } from "./FileActions.tsx";
import { acceptsTimeEvidence } from "./fileInspector.ts";
import { FilePlacement } from "./FilePlacement.tsx";
import { SpokenTimeEntry } from "./SpokenTimeEntry.tsx";
import { VOLUME_MODE_TEXT, VolumeControl } from "./VolumeControl.tsx";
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
} as const satisfies Record<SourceView["file"], MessageDescriptor>;

/** Properties of `FileInspector`. */
export interface FileInspectorProps {
  /** The file the sidebar is about: the one selected on the time axis. */
  source: SourceView;
  sessionView: SessionView;
  /** Closes the sidebar, which unselects the file. */
  onClose: () => void;
  /**
   * Closes the sidebar after its file was taken out of the session (“⋯”, “Aus dem Einsatz nehmen”): the file's item
   * on the axis goes too, so the focus needs another place.
   */
  onRemoved: (removedFileId: string) => void;
}

/**
 * The sidebar of the file that is selected on the time axis: its short label and name, its device and length, its
 * picture and actions (`FileActions`), then “Lage” (`FilePlacement`: where it lies and why), “Zeitbelege” (`EvidenceList`: what names a time
 * for it, each with its switch, and `SpokenTimeEntry` for a time said or shown) and, folded, the volume in the
 * montage video (`VolumeControl`) and the original file with its checksum. A region of its own beside the
 * time axis; its close button or Esc (when nothing lies on top) closes it, which unselects the file. Opening it leaves the focus where it is (on the axis, where the arrow
 * keys lead from item to item); `onClose` and `onRemoved` decide where the focus goes after closing.
 */
export function FileInspector({ source, sessionView, onClose, onRemoved }: FileInspectorProps) {
  const { t } = useLingui();
  useEscapeCommand(TIMELINE_COMMANDS.closeFileInspector, onClose);
  const deviceLabel = source.deviceLabel || null;
  return (
    <aside
      className={styles.fileInspector}
      aria-label={t({
        comment: "Name of the sidebar that shows the file selected on the time axis",
        message: "Ausgewählte Datei",
      })}
    >
      <div className={styles.head}>
        <strong className={styles.label} data-kind={source.kind}>
          {source.label}
        </strong>
        <h2 className={styles.fileName} title={source.fileName}>
          {source.fileName}
        </h2>
        <CommandIconButton command={TIMELINE_COMMANDS.closeFileInspector} icon="close" variant="ghost" size="sm" />
      </div>
      <FileSummary deviceLabel={deviceLabel} durationMs={source.durationMs} />
      <FilePreview source={source} />
      <FileActions source={source} sessionId={sessionView.session.id} onRemoved={() => onRemoved(source.id)} />
      <Caption as="h3" className={styles.sectionHeading}>
        <Trans comment="Heading in the sidebar of a file: where the file lies on the time axis">Lage</Trans>
      </Caption>
      <FilePlacement source={source} sources={sessionView.sources} />
      <Caption as="h3" className={styles.sectionHeading}>
        <Trans comment="Heading in the sidebar of a file: everything that names a time for the file">Zeitbelege</Trans>
      </Caption>
      <EvidenceList source={source} sessionId={sessionView.session.id} />
      {acceptsTimeEvidence(source) && (
        <SpokenTimeEntry key={source.id} source={source} sessionId={sessionView.session.id} />
      )}
      <FileDisclosures source={source} sessionId={sessionView.session.id} />
    </aside>
  );
}

/** The folded lines at the foot of the sidebar: the volume of a recording, and the original file. */
function FileDisclosures({ source, sessionId }: { source: SourceView; sessionId: string }) {
  const { i18n } = useLingui();
  return (
    <div className={styles.disclosures}>
      {source.volume && (
        <Disclosure
          label={
            <Trans comment="Line in the sidebar of a recording that unfolds its volume setting">
              Lautstärke im Montagevideo
            </Trans>
          }
          summary={i18n._(VOLUME_MODE_TEXT[source.volume.setting.mode])}
        >
          <VolumeControl sourceId={source.id} sessionId={sessionId} volume={source.volume} />
        </Disclosure>
      )}
      <Disclosure
        label={
          <Trans comment="Line in the sidebar of a file that unfolds its path, size and checksum">
            Datei und Prüfsumme
          </Trans>
        }
        summary={i18n._(ORIGINAL_STATE_TEXT[source.file])}
      >
        <OriginalFile source={source} />
      </Disclosure>
    </div>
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

/**
 * The file's picture: a photo or scan itself, the first picture of a video, a sign for sound and everything else.
 * Hidden from screen readers: the heading names the file, and the picture says nothing they could read. A video
 * without `autoplay` and `controls` stays a still picture; the time axis plays the recordings.
 */
function FilePreview({ source }: { source: SourceView }) {
  const getMediaAddress = useMediaAddress();
  const mediaAddress = getMediaAddress(source.id);
  return (
    <div className={styles.picture} aria-hidden="true">
      {source.previewable && !source.isPdf ? (
        <img src={mediaAddress} alt="" />
      ) : source.kind === "video" ? (
        <video src={mediaAddress} preload="metadata" muted playsInline />
      ) : (
        <Icon name={source.kind === "audio" ? "mic" : "file"} />
      )}
    </div>
  );
}

/** Where the original lies, how large it is and its checksum, as collected. */
function OriginalFile({ source }: { source: SourceView }) {
  const { i18n } = useLingui();
  return (
    <dl className={styles.originalFile}>
      {/* lingui-set comment="Sidebar of a file, unfolded “Datei und Prüfsumme”: name of a line" */}
      <dt>
        <Trans>Pfad</Trans>
      </dt>
      <dd>{source.originalPath}</dd>
      <dt>
        <Trans>Größe</Trans>
      </dt>
      <dd>{formatBytes(source.sizeBytes, i18n.locale)}</dd>
      <dt>
        <Trans>SHA-256</Trans>
      </dt>
      <dd>{source.sha256}</dd>
      {/* lingui-reset */}
    </dl>
  );
}
