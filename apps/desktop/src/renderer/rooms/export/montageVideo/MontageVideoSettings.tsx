import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState, type ReactNode } from "react";
import { MONTAGE_QUALITIES } from "@feldspur/core/montage";
import { FRAME_RATES, RESOLUTIONS } from "@feldspur/media/layout";
import type { ProjectExportDefaults, MontageQuality } from "../../../../shared/api/index.ts";
import { formatBytes, formatVideoHeight, MONTAGE_QUALITY_TEXT } from "../../../i18n/index.ts";
import { getInvokerProps, getTooltipProps, LinkButton, Segmented, Tooltip } from "../../../ui/index.ts";
import { MontageAudioMenu } from "./MontageAudioMenu.tsx";
import { formatMontageAudio, formatMontageCut, formatMontageVideoSettings } from "../exportTexts/index.ts";
import styles from "./MontageVideoSettings.module.css";

/** What the video settings need to know. */
export interface MontageVideoSettingsProps {
  projectExportDefaults: ProjectExportDefaults;
  /** Estimated size of the montage video with these settings, in bytes. */
  montageVideoSizeBytes: number;
  /** Whether the session forms episodes; without them “Nach Episoden” cannot be chosen. */
  formsEpisodes: boolean;
  /** Open from the start and not to be folded: before the first export. */
  isAlwaysOpen: boolean;
  onChangeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => void;
}

/** The two cuts of the montage as values of a choice. */
const MONTAGE_CUTS = {
  /** As long as the session. */
  realtime: true,
  /** Skips the time between episodes. */
  byEpisodes: false,
} as const satisfies Record<string, boolean>;
/** A cut of the montage (`MONTAGE_CUTS`). */
type MontageCut = keyof typeof MONTAGE_CUTS;

/**
 * The settings of the montage video, below its row in the list of files. Before the first export they stand open
 * (design `ordner-erste`): resolution, frames per second, quality and cut as choices, the size they give, the sound
 * with the menu “Ton ändern”, and the note that they apply to all sessions of the project. Afterwards they are one
 * line (design `ordner`) with the link “Ändern”, which opens the choices below it; “Einklappen” closes them again.
 * Every choice saves at once into the project's defaults.
 */
export function MontageVideoSettings(props: MontageVideoSettingsProps) {
  const { i18n } = useLingui();
  const [isOpenedByChange, setIsOpenedByChange] = useState(false);
  const settingsId = useId();
  const summaryId = useId();
  const { projectExportDefaults } = props;
  if (props.isAlwaysOpen)
    return (
      <section className={styles.montageVideoSettings}>
        <OpenSettings {...props} />
        <p className={styles.appliesToAll}>
          <Trans comment="Room “Ausgabe”, below the open video settings before the first export">
            Was du hier einstellst, gilt ab jetzt für alle Einsätze des Projekts.
          </Trans>
        </p>
      </section>
    );
  const isRealtime = projectExportDefaults.realtime || !props.formsEpisodes;
  return (
    <section className={styles.montageVideoSettings}>
      <div className={styles.summary}>
        <p id={summaryId}>{formatMontageVideoSettings(projectExportDefaults, isRealtime, i18n)}</p>
        <LinkButton
          aria-expanded={isOpenedByChange}
          aria-controls={settingsId}
          // Read out alone, “Ändern” does not say what; the line before it does.
          aria-describedby={summaryId}
          onClick={() => setIsOpenedByChange(!isOpenedByChange)}
        >
          {isOpenedByChange ? (
            <Trans comment="Room “Ausgabe”, video settings: link that folds the choices away again">Einklappen</Trans>
          ) : (
            <Trans comment="Room “Ausgabe”, video settings: link that opens the choices below the line of settings">
              Ändern
            </Trans>
          )}
        </LinkButton>
      </div>
      <p className={styles.appliesToAll}>
        <EstimatedSize montageVideoSizeBytes={props.montageVideoSizeBytes} />
        {" · "}
        <Trans comment="Room “Ausgabe”, below the line of video settings, continues “ergibt etwa 2,1 GB · ”">
          gilt für alle Einsätze des Projekts
        </Trans>
      </p>
      <div id={settingsId} hidden={!isOpenedByChange}>
        {isOpenedByChange && <OpenSettings {...props} />}
      </div>
    </section>
  );
}

/** The four choices (resolution, frames per second, quality, cut), the size they give, and the sound. */
function OpenSettings(props: MontageVideoSettingsProps) {
  const { i18n, t } = useLingui();
  const { projectExportDefaults, formsEpisodes } = props;
  const qualities = Object.keys(MONTAGE_QUALITIES) as MontageQuality[];
  const captions = {
    resolution: t({ comment: "Room “Ausgabe”, video settings: caption of a choice", message: "Auflösung" }),
    frameRate: t({ comment: "Room “Ausgabe”, video settings: caption of a choice", message: "Bilder je Sekunde" }),
    quality: t({ comment: "Room “Ausgabe”, video settings: caption of a choice", message: "Qualität" }),
    cut: t({ comment: "Room “Ausgabe”, video settings: caption of a choice", message: "Schnitt" }),
  };
  return (
    <div className={styles.openSettings}>
      <SettingGroup caption={captions.resolution}>
        <Segmented
          size="sm"
          label={captions.resolution}
          value={String(projectExportDefaults.videoHeight)}
          onChange={(videoHeight) => props.onChangeProjectExportDefaults({ videoHeight: Number(videoHeight) })}
          choices={RESOLUTIONS.map((height) => ({ value: String(height), label: formatVideoHeight(height) }))}
        />
      </SettingGroup>
      <SettingGroup caption={captions.frameRate}>
        <Segmented
          size="sm"
          label={captions.frameRate}
          value={String(projectExportDefaults.videoFps)}
          onChange={(videoFps) => props.onChangeProjectExportDefaults({ videoFps: Number(videoFps) })}
          choices={FRAME_RATES.map((frameRate) => ({ value: String(frameRate), label: String(frameRate) }))}
        />
      </SettingGroup>
      <SettingGroup caption={captions.quality} hint={t`Klein: zum Weitergeben. Hoch: wenn Details im Bild zählen.`}>
        <Segmented
          size="sm"
          label={captions.quality}
          value={projectExportDefaults.videoQuality}
          onChange={(videoQuality) => props.onChangeProjectExportDefaults({ videoQuality })}
          choices={qualities.map((quality) => ({ value: quality, label: t(MONTAGE_QUALITY_TEXT[quality]) }))}
        />
      </SettingGroup>
      <CutChoice {...props} caption={captions.cut} />
      <output className={styles.estimate}>
        {!projectExportDefaults.realtime && !formsEpisodes && (
          <>
            <Trans comment="Room “Ausgabe”, video settings: the project's default is “Nach Episoden”, but this session forms none and gets real time">
              (Vorgabe: nach Episoden)
            </Trans>{" "}
          </>
        )}
        <EstimatedSize montageVideoSizeBytes={props.montageVideoSizeBytes} />
      </output>
      <div className={styles.audio}>
        <p>{formatMontageAudio(projectExportDefaults, i18n)}</p>
        <MontageAudioMenu
          projectExportDefaults={projectExportDefaults}
          onChangeProjectExportDefaults={props.onChangeProjectExportDefaults}
        />
      </div>
    </div>
  );
}

/**
 * One choice of the settings with its small caption above, which names the group (`<fieldset>` with its `<legend>`).
 * With a hint the caption is a button that shows it as a tooltip, on hovering, on focus and on a press.
 */
function SettingGroup(props: { caption: string; hint?: string; children: ReactNode }) {
  const tooltipId = useId();
  return (
    <fieldset className={styles.settingGroup}>
      <legend className={styles.caption}>
        {props.hint ? (
          <button
            type="button"
            className={styles.hintButton}
            {...getTooltipProps(tooltipId, true)}
            {...getInvokerProps(tooltipId, "toggle-popover")}
          >
            {props.caption}
          </button>
        ) : (
          props.caption
        )}
      </legend>
      {/* Outside the legend: while it shows, its text would otherwise become part of the group's name. */}
      {props.hint && (
        <Tooltip id={tooltipId} describes>
          {props.hint}
        </Tooltip>
      )}
      {props.children}
    </fieldset>
  );
}

/** “ergibt etwa 2,1 GB”: the estimated size of the montage video, the number in ink. */
function EstimatedSize(props: { montageVideoSizeBytes: number }) {
  const { i18n } = useLingui();
  const estimatedSize = formatBytes(props.montageVideoSizeBytes, i18n.locale);
  return (
    <Trans comment="Room “Ausgabe”, video settings: estimated size of the montage video; {estimatedSize}: like “2,1 GB”, set bold">
      ergibt etwa <strong className={styles.estimatedSize}>{estimatedSize}</strong>
    </Trans>
  );
}

/**
 * The choice “Schnitt”: “Echtzeit” or “Nach Episoden”. Without episodes in the session the second cannot be chosen,
 * and the session shows real time whatever the project's default says.
 */
function CutChoice(props: MontageVideoSettingsProps & { caption: string }) {
  const { i18n, t } = useLingui();
  const { formsEpisodes } = props;
  const isRealtime = props.projectExportDefaults.realtime || !formsEpisodes;
  const cuts = Object.keys(MONTAGE_CUTS) as MontageCut[];
  return (
    <SettingGroup
      caption={props.caption}
      hint={
        formsEpisodes
          ? t`Echtzeit: ungeschnitten, so lang wie der Einsatz. Nach Episoden: überspringt die Zwischenzeiten.`
          : t`Dieser Einsatz bildet keine Episoden. Einschalten kannst du sie auf der Zeitachse.`
      }
    >
      <Segmented
        size="sm"
        label={props.caption}
        value={isRealtime ? "realtime" : "byEpisodes"}
        onChange={(montageCut: MontageCut) =>
          props.onChangeProjectExportDefaults({ realtime: MONTAGE_CUTS[montageCut] })
        }
        choices={cuts.map((montageCut) => ({
          value: montageCut,
          label: formatMontageCut(MONTAGE_CUTS[montageCut], i18n),
          disabled: montageCut === "byEpisodes" && !formsEpisodes,
        }))}
      />
    </SettingGroup>
  );
}
