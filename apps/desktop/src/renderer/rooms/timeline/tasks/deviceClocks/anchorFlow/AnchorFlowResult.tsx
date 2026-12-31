import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatDurationDigitsWithDays, formatDurationWithDaysAndUnit } from "../../../../../i18n/index.ts";
import { Button, Field, FieldGroup, Segmented, TextInput } from "../../../../../ui/index.ts";
import { SMALLEST_SHOWN_ANCHOR_OFFSET_MS } from "../../../anchorPoints.ts";
import styles from "./AnchorFlowResult.module.css";

/** Properties of `AnchorFlowResult`. */
export interface AnchorFlowResultProps<Precision extends string> {
  deviceLabel: string;
  /** How many files of the device move with its clock. */
  fileCount: number;
  /** What follows from the two points; `null` until the moment was shown in the second pane. */
  anchorOffsetMs: number | null;
  /**
   * How exactly the moment is hit: the question over the choice, the chosen level, the levels on offer with their
   * words, and the choice. The question fits the levels: how exactly two points meet, or how exactly a time is known.
   */
  precisionQuestion: string;
  precision: Precision;
  precisionOptions: readonly { value: Precision; label: string }[];
  onPrecisionChange: (precision: Precision) => void;
  note: string;
  onNoteChange: (note: string) => void;
  isPending: boolean;
  onSetAnchor: () => void;
  onCancel: () => void;
}

/**
 * The last column of “Anker setzen”: what follows from the two points (how far the clock is off, how far the
 * device's files move), how exactly the moment is hit, a note, and the buttons “Anker setzen” and “Abbrechen”. The
 * sentence is a live region that is always there.
 */
export function AnchorFlowResult<Precision extends string>(props: AnchorFlowResultProps<Precision>) {
  const { t } = useLingui();
  const { anchorOffsetMs, isPending, precisionQuestion } = props;
  return (
    <div className={styles.anchorFlowResult}>
      <div role="status" className={styles.outcome}>
        {anchorOffsetMs === null ? (
          <p className={styles.consequence}>
            <Trans comment="In the last column of “Anker setzen” before the moment was shown in the second pane (step 2)">
              Zeig erst denselben Moment in Schritt 2. Dann steht hier, wie weit die Uhr abweicht.
            </Trans>
          </p>
        ) : (
          <AnchorOffsetSentences
            deviceLabel={props.deviceLabel}
            fileCount={props.fileCount}
            anchorOffsetMs={anchorOffsetMs}
          />
        )}
      </div>
      <FieldGroup label={precisionQuestion}>
        <Segmented
          size="sm"
          label={precisionQuestion}
          value={props.precision}
          onChange={props.onPrecisionChange}
          choices={props.precisionOptions}
        />
      </FieldGroup>
      <Field label={t({ comment: "Label of the field for a note on an anchor set by hand", message: "Notiz" })}>
        <TextInput value={props.note} onChange={(event) => props.onNoteChange(event.target.value)} />
      </Field>
      <div className={styles.actions}>
        <Button
          variant="primary"
          icon="anchor"
          aria-disabled={anchorOffsetMs === null || isPending || undefined}
          onClick={() => {
            if (anchorOffsetMs !== null && !isPending) props.onSetAnchor();
          }}
        >
          <Trans comment="Button that sets the anchor from the two points shown">Anker setzen</Trans>
        </Button>
        <Button onClick={props.onCancel}>
          <Trans comment="Button in “Anker setzen” that leaves without setting an anchor">Abbrechen</Trans>
        </Button>
      </div>
    </div>
  );
}

/** The sentences how far the clock is off and which way, and how far the device's files move because of it. */
function AnchorOffsetSentences(props: { deviceLabel: string; fileCount: number; anchorOffsetMs: number }) {
  const { i18n } = useLingui();
  const { deviceLabel, fileCount, anchorOffsetMs } = props;
  const anchorOffsetDigits = formatDurationDigitsWithDays(anchorOffsetMs, i18n.locale);
  const placementChangeDuration = formatDurationWithDaysAndUnit(anchorOffsetMs, i18n);
  if (Math.abs(anchorOffsetMs) < SMALLEST_SHOWN_ANCHOR_OFFSET_MS) {
    return (
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen” when the two points show the same time, to the second; {deviceLabel}: name of a device">
          {deviceLabel} geht richtig.
        </Trans>
      </p>
    );
  }
  return anchorOffsetMs < 0 ? (
    <>
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen”; {deviceLabel}: name of a device; {anchorOffsetDigits}: m:ss">
          {deviceLabel} geht {anchorOffsetDigits} nach.
        </Trans>
      </p>
      <p className={styles.consequence}>
        <Plural
          comment="Below the result in “Anker setzen”: the device's files move later; {placementChangeDuration}: with its unit, like 0:12 Min."
          value={fileCount}
          one={`Eine Datei rückt ${placementChangeDuration} später.`}
          other={`# Dateien rücken ${placementChangeDuration} später.`}
        />
      </p>
    </>
  ) : (
    <>
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen”; {deviceLabel}: name of a device; {anchorOffsetDigits}: m:ss">
          {deviceLabel} geht {anchorOffsetDigits} vor.
        </Trans>
      </p>
      <p className={styles.consequence}>
        <Plural
          comment="Below the result in “Anker setzen”: the device's files move earlier; {placementChangeDuration}: with its unit, like 0:12 Min."
          value={fileCount}
          one={`Eine Datei rückt ${placementChangeDuration} früher.`}
          other={`# Dateien rücken ${placementChangeDuration} früher.`}
        />
      </p>
    </>
  );
}
