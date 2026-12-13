import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, type ReactNode } from "react";
import { useCommand } from "../../commands/index.ts";
import { IconButton } from "../../ui/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import styles from "./Legend.module.css";

/**
 * The legend of the time axis (“Zeichenerklärung”): a small sheet that floats below its button and says what the
 * shapes on the axis mean, each with a sample drawn the way the axis draws it. Opened by its button in the bar above
 * the axis (which names it by `id`) and by the command of the same name in the help menu; Esc, its close button and a
 * click elsewhere close it.
 */
export function Legend({ id }: { id: string }) {
  const { t } = useLingui();
  const legend = useRef<HTMLDivElement>(null);
  useCommand(TIMELINE_COMMANDS.showLegend, () => legend.current?.showPopover());
  const headingId = `${id}-heading`;
  return (
    <div id={id} ref={legend} popover="auto" role="dialog" aria-labelledby={headingId} className={styles.legend}>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          <Trans comment="Heading of the small sheet that explains the shapes on the time axis">Zeichenerklärung</Trans>
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({ comment: "Name of the button that closes the legend of the time axis", message: "Schließen" })}
          onClick={() => legend.current?.hidePopover()}
        />
      </div>
      <dl>
        {/* lingui-set comment="Legend of the time axis: name of a shape, or the sentence that explains it" */}
        <LegendEntry
          sample={
            <>
              <i className={styles.barSample} data-kind="audio" />
              <i className={styles.barSample} data-kind="video" />
            </>
          }
          name={t`Aufnahme`}
        >{t`Grün ist Ton, Blau ist Video. Die Länge ist die Dauer.`}</LegendEntry>
        <LegendEntry
          sample={
            <>
              <i className={styles.diamondSample} />
              <i className={styles.diamondSample} data-check />
            </>
          }
          name={t`Foto`}
        >{t`Gefüllt: Lage sicher. Hohl und gestrichelt: Die Lage ist noch zu prüfen.`}</LegendEntry>
        <LegendEntry sample={<i className={styles.entrySample} />} name={t`Tagebucheintrag`}>
          {t`Der Strich ist die notierte Uhrzeit. Der Verlauf davor zeigt, worauf sich der Eintrag bezieht.`}
        </LegendEntry>
        <LegendEntry sample={<i className={styles.episodeSample} />} name={t`Episode`}>
          {t`Ein Abschnitt, in dem etwas läuft. Die Enden lassen sich ziehen. Die Zwischenzeiten kann das Montagevideo überspringen.`}
        </LegendEntry>
        <LegendEntry sample={<i className={styles.loudSample} />} name={t`Laute Stelle`}>
          {t`Zwischen zwei Episoden war es kurz laut. Ein Klick legt dort eine Mini-Episode an.`}
        </LegendEntry>
        <LegendEntry sample={<i className={styles.playheadSample} />} name={t`Abspielmarke`}>
          {t`Ein Klick in die Zeitachse setzt sie.`}
        </LegendEntry>
      </dl>
    </div>
  );
}

/** One line of the legend: the sample in front, then the shape's name and what it means. */
function LegendEntry(props: { sample: ReactNode; name: string; children: ReactNode }) {
  return (
    <div className={styles.entry}>
      <span className={styles.sample} aria-hidden="true">
        {props.sample}
      </span>
      <dt className={styles.name}>{props.name}</dt>
      <dd className={styles.meaning}>{props.children}</dd>
    </div>
  );
}
