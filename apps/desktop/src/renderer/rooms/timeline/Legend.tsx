import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, type ReactNode } from "react";
import { HELP_COMMANDS, useCommand, useCommandInfo } from "../../commands/index.ts";
import { Icon, IconButton, LinkButton } from "../../ui/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { ConflictSign } from "./tracks/ConflictSign.tsx";
import styles from "./Legend.module.css";

/**
 * The legend of the time axis (“Zeichenerklärung”): a small sheet that floats below its button and says what the
 * shapes on the axis mean, each with a sample drawn the way the axis draws it. Opened by its button in the bar above
 * the axis (which names it by `id`) and by the command of the same name in the help menu; Esc, its close button and a
 * click elsewhere close it. Its footer leads on to the handbook, at the section of the open room.
 */
export function Legend({ id }: { id: string }) {
  const { t } = useLingui();
  const legend = useRef<HTMLDialogElement>(null);
  useCommand(TIMELINE_COMMANDS.showLegend, () => legend.current?.showPopover());
  const headingId = `${id}-heading`;
  return (
    <dialog
      id={id}
      ref={legend}
      popover="auto"
      aria-labelledby={headingId}
      className={styles.legend}
      tabIndex={-1}
      // Into the sheet on opening, from the button and from the help menu alike, so a screen reader names it and Tab
      // goes on inside; the sheet itself, not its close button, whose tooltip would cover the first line. The browser
      // gives focus back on closing.
      onToggle={(event) => {
        if (event.newState === "open") legend.current?.focus();
      }}
    >
      <header className={styles.head}>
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
      </header>
      <LegendEntries />
      <HandbookLink />
    </dialog>
  );
}

/**
 * The footer of the legend: “Mehr dazu im Handbuch, Abschnitt Zeitachse.” The link runs the help's command “Handbuch”,
 * which opens the handbook at the section of the open room, the time axis.
 */
function HandbookLink() {
  const handbook = useCommandInfo(HELP_COMMANDS.handbook);
  return (
    <p className={styles.footer}>
      <Trans comment="Footer of the legend of the time axis; the part in tags is a link that opens the handbook at the section on the time axis">
        Mehr dazu im{" "}
        <LinkButton disabled={!handbook.active} onClick={handbook.run}>
          Handbuch, Abschnitt Zeitachse
        </LinkButton>
        .
      </Trans>
    </p>
  );
}

/** The entries of the legend, in the order the shapes come on the axis, each with its sample. */
function LegendEntries() {
  const { t } = useLingui();
  return (
    <dl>
      {/* lingui-set comment="Legend of the time axis: name of a shape, or the sentence that explains it" */}
      <LegendEntry
        sample={
          <>
            <i className={styles.barSample} data-kind="audio" />
            <i className={styles.barSample} data-kind="video" />
          </>
        }
        legendTerm={t`Aufnahme`}
      >{t`Grün ist Ton, Blau ist Video. Die Länge ist die Dauer.`}</LegendEntry>
      <LegendEntry
        sample={<i className={styles.barSample} data-kind="video" data-uncertain />}
        legendTerm={t`Vorschlag`}
      >
        {t`Gestrichelt liegt etwas dort, wo Feldspur es vermutet. Fest wird es, wenn die Uhr des Geräts abgeglichen ist.`}
      </LegendEntry>
      <LegendEntry
        sample={
          <>
            <i className={styles.diamondSample} />
            <i className={styles.diamondSample} data-uncertain />
          </>
        }
        legendTerm={t`Foto`}
      >{t`Gefüllt: Lage sicher. Hohl und gestrichelt: Die Lage ist noch zu prüfen.`}</LegendEntry>
      <LegendEntry sample={<i className={styles.entrySample} />} legendTerm={t`Tagebucheintrag`}>
        {t`Der Strich ist die notierte Uhrzeit. Der Verlauf davor zeigt, worauf sich der Eintrag bezieht.`}
      </LegendEntry>
      <LegendEntry sample={<i className={styles.episodeSample} />} legendTerm={t`Episode`}>
        {t`Ein Abschnitt, in dem etwas läuft. Die Enden lassen sich ziehen. Die Zwischenzeiten kann das Montagevideo überspringen.`}
      </LegendEntry>
      <LegendEntry sample={<i className={styles.loudSample} />} legendTerm={t`Laute Stelle`}>
        {t`Zwischen zwei Episoden war es kurz laut. Ein Klick legt dort eine Mini-Episode an.`}
      </LegendEntry>
      <LegendEntry
        sample={
          <i className={styles.anchorSample}>
            <Icon name="anchor" />
          </i>
        }
        legendTerm={t`Anker`}
      >{t`Derselbe Moment in zwei Quellen. Die Linie verbindet beide.`}</LegendEntry>
      <LegendEntry sample={<ConflictSign />} legendTerm={t`Widerspruch`}>
        {t`Zwei Zeitbelege nennen verschiedene Uhrzeiten. Steht unter „Zu entscheiden“.`}
      </LegendEntry>
      <LegendEntry sample={<i className={styles.playheadSample} />} legendTerm={t`Abspielmarke`}>
        {t`Ein Klick in die Zeitachse setzt sie.`}
      </LegendEntry>
      {/* lingui-reset */}
    </dl>
  );
}

/**
 * One line of the legend: the sample in front, then the term and what it means. The sample stands inside the term,
 * because a group in a `<dl>` holds nothing but `<dt>` and `<dd>`.
 */
function LegendEntry(props: { sample: ReactNode; legendTerm: string; children: ReactNode }) {
  return (
    <div className={styles.entry}>
      <dt className={styles.name}>
        <span className={styles.sample} aria-hidden="true">
          {props.sample}
        </span>
        {props.legendTerm}
      </dt>
      <dd className={styles.meaning}>{props.children}</dd>
    </div>
  );
}
