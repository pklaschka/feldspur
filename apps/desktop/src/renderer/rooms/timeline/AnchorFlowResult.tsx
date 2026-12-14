import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toMilliseconds } from "@feldspur/core/time";
import { formatDurationDigitsWithDays } from "../../i18n/index.ts";
import { Button, Field, Segmented, TextInput } from "../../ui/index.ts";
import { ANCHOR_PRECISION_MS, type AnchorPrecision } from "./anchorPoints.ts";
import styles from "./AnchorFlowResult.module.css";

/**
 * The smallest offset the sentence names: it speaks in whole seconds (`formatDurationDigitsWithDays` rounds), so less than this
 * reads as a clock that runs right, not as “geht 0:00 nach”.
 */
const SMALLEST_SHOWN_ANCHOR_OFFSET_MS = toMilliseconds({ milliseconds: 500 });

/** Properties of `AnchorFlowResult`. */
export interface AnchorFlowResultProps {
  deviceLabel: string;
  /** How many files of the device move with its clock. */
  fileCount: number;
  /** What follows from the two points; `null` until the moment was shown in the second pane. */
  anchorOffsetMs: number | null;
  anchorPrecision: AnchorPrecision;
  onAnchorPrecisionChange: (anchorPrecision: AnchorPrecision) => void;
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
export function AnchorFlowResult(props: AnchorFlowResultProps) {
  const { t } = useLingui();
  const { anchorOffsetMs, anchorPrecision, isPending } = props;
  const precisionQuestion = t({
    comment: "Label of the choice in “Anker setzen” of how exactly the two points show the same moment",
    message: "Wie genau triffst du den Moment?",
  });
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
      <Field label={precisionQuestion}>
        <Segmented
          size="sm"
          label={precisionQuestion}
          value={anchorPrecision}
          onChange={props.onAnchorPrecisionChange}
          options={
            [
              /* lingui-set comment="Choice in “Anker setzen”: how exactly the two points show the same moment" */
              { value: "second", label: t`auf 1 s` },
              { value: "fiveSeconds", label: t`auf 5 s` },
              { value: "halfMinute", label: t`auf 30 s` },
              /* lingui-reset */
            ] satisfies { value: keyof typeof ANCHOR_PRECISION_MS; label: string }[]
          }
        />
      </Field>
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
          comment="Below the result in “Anker setzen”: the device's files move later; {anchorOffsetDigits}: m:ss"
          value={fileCount}
          one={`# Datei rückt ${anchorOffsetDigits} Min. später.`}
          other={`# Dateien rücken ${anchorOffsetDigits} Min. später.`}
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
          comment="Below the result in “Anker setzen”: the device's files move earlier; {anchorOffsetDigits}: m:ss"
          value={fileCount}
          one={`# Datei rückt ${anchorOffsetDigits} Min. früher.`}
          other={`# Dateien rücken ${anchorOffsetDigits} Min. früher.`}
        />
      </p>
    </>
  );
}
