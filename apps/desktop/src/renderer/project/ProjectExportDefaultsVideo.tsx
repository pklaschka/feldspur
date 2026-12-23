/**
 * The group “Montagevideo” of the page “Vorgaben für die Ausgabe”: how large, smooth and compressed the montage video
 * becomes, what it sounds like and whether it is cut by episodes.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { FRAME_RATES, MONTAGE_QUALITIES, RESOLUTIONS } from "@feldspur/media/layout";
import { useQuery } from "@tanstack/react-query";
import type { ProjectExportDefaults, MontageQuality } from "../../shared/api.ts";
import { formatExportSize } from "../i18n/index.ts";
import { getMontageVideoBytesPerHourQuery, usePlatform } from "../platform/index.ts";
import { FieldGroup, Segmented, Switch } from "../ui/index.ts";
import { ProjectExportDefaultsGroup } from "./ProjectExportDefaultsGroup.tsx";
import styles from "./ProjectExportDefaultsVideo.module.css";

/** What the groups of the page need: the defaults and the call that changes some of them. */
export interface ProjectExportDefaultsGroupProps {
  projectExportDefaults: ProjectExportDefaults;
  onChange: (patch: Partial<ProjectExportDefaults>) => void;
}

/** The names of the quality levels. */
const QUALITY_LABEL = {
  small: msg({ comment: "Quality of the montage video: a small file", message: "Klein" }),
  balanced: msg({ comment: "Quality of the montage video: between small and high", message: "Ausgewogen" }),
  high: msg({ comment: "Quality of the montage video: a sharp picture, a large file", message: "Hoch" }),
} as const satisfies Record<MontageQuality, MessageDescriptor>;

/** The quality levels in the order of the choice. */
const QUALITIES = Object.keys(MONTAGE_QUALITIES) as MontageQuality[];

/** The group “Montagevideo”: resolution, frame rate, quality, sound and cut. */
export function ProjectExportDefaultsVideo(props: ProjectExportDefaultsGroupProps) {
  return (
    <ProjectExportDefaultsGroup
      className={styles.projectExportDefaultsVideo}
      heading={<Trans comment="Defaults for the export: heading of the group on the video">Montagevideo</Trans>}
    >
      <PictureFields {...props} />
      <SoundAndCutFields {...props} />
    </ProjectExportDefaultsGroup>
  );
}

/** Resolution, frame rate and quality, the quality with the size it leads to. */
function PictureFields({ projectExportDefaults, onChange }: ProjectExportDefaultsGroupProps) {
  const { t, i18n } = useLingui();
  const resolutionLabel = t({ comment: "Montage video: label of the choice from 360p to 1080p", message: "Auflösung" });
  const frameRateLabel = t({ comment: "Montage video: label of the frame rate", message: "Bilder je Sekunde" });
  const qualityLabel = t({ comment: "Montage video: label of the quality level", message: "Qualität" });
  return (
    <>
      <FieldGroup layout="row" label={resolutionLabel}>
        <Segmented
          label={resolutionLabel}
          value={String(projectExportDefaults.videoHeight)}
          onChange={(heightText) => onChange({ videoHeight: Number(heightText) })}
          options={RESOLUTIONS.map((height) => ({ value: String(height), label: `${height}p` }))}
        />
      </FieldGroup>
      <FieldGroup layout="row" label={frameRateLabel}>
        <Segmented
          label={frameRateLabel}
          value={String(projectExportDefaults.videoFps)}
          onChange={(frameRateText) => onChange({ videoFps: Number(frameRateText) })}
          options={FRAME_RATES.map((frameRate) => ({ value: String(frameRate), label: String(frameRate) }))}
        />
      </FieldGroup>
      <FieldGroup layout="row" label={qualityLabel}>
        <div className={styles.quality}>
          <Segmented
            label={qualityLabel}
            value={projectExportDefaults.videoQuality}
            onChange={(videoQuality) => onChange({ videoQuality })}
            options={QUALITIES.map((quality) => ({ value: quality, label: i18n._(QUALITY_LABEL[quality]) }))}
          />
          <VideoSizePerHour />
        </div>
      </FieldGroup>
    </>
  );
}

/** “etwa 0,6 GB je Stunde”: how large the video becomes with the defaults; nothing until that is known. */
function VideoSizePerHour() {
  const { i18n } = useLingui();
  const { data: bytesPerHour } = useQuery(getMontageVideoBytesPerHourQuery(usePlatform()));
  // Stays when the size arrives, so that a changed quality has its size announced.
  const sizeText = bytesPerHour === undefined ? undefined : formatExportSize(bytesPerHour, i18n.locale);
  return (
    <span role="status" className={styles.sizePerHour}>
      {sizeText && (
        <Trans comment="How large the montage video becomes; {sizeText}: such as “0,6 GB”">
          etwa {sizeText} je Stunde
        </Trans>
      )}
    </span>
  );
}

/** What the video sounds like, and whether it is cut by episodes. */
function SoundAndCutFields({ projectExportDefaults, onChange }: ProjectExportDefaultsGroupProps) {
  return (
    <>
      <FieldGroup
        layout="row"
        className={styles.switches}
        label={<Trans comment="Montage video: label of the choices on its sound">Ton</Trans>}
      >
        <Switch checked={projectExportDefaults.deviceTracks} onChange={(deviceTracks) => onChange({ deviceTracks })}>
          <Trans comment="Switch: the montage video gets a sound track of its own for every device">
            Zusätzlich eine Tonspur je Gerät
          </Trans>
        </Switch>
        <Switch checked={projectExportDefaults.mixAudio} onChange={(mixAudio) => onChange({ mixAudio })}>
          <Trans comment="Switch: the main sound track mixes all devices instead of using the best one">
            Ton aller Geräte mischen
          </Trans>
        </Switch>
      </FieldGroup>
      <FieldGroup
        layout="row"
        className={styles.switches}
        label={<Trans comment="Montage video: label of the choice on how it is cut">Schnitt</Trans>}
      >
        <Switch
          checked={!projectExportDefaults.realtime}
          onChange={(isCutByEpisodes) => onChange({ realtime: !isCutByEpisodes })}
        >
          <Trans comment="Switch: off, the video runs as long as the session">
            Nach Episoden schneiden, Zwischenzeiten weglassen
          </Trans>
        </Switch>
      </FieldGroup>
    </>
  );
}
