/**
 * Filter chips (design: the chips above the change log, “Alle Einsätze”, “14.09. Wochenmarkt”, …): a row of round
 * choices that narrows a list, of which one is chosen. For screen readers and the keyboard they are native radio
 * buttons in a `<fieldset>` (Modern Web Guidance, “forms”): one tab stop, arrow keys change the choice. Unlike
 * `Segmented`, the chips are spaced apart and wrap onto further lines, so the row may hold as many choices as the list
 * has kinds (one per session). A chip that stands for a state rather than a kind may carry a tone (design: “ohne
 * Uhrzeit” and “Original fehlt” above the files of a session); one that stands for a kind of file its icon and a soft
 * ground in the color of that kind. A border in the same hue sets every chip off from the ground of the room.
 */
import type { SourceKind } from "@feldspur/core";
import { useId } from "react";
import { cx } from "../cx.ts";
import { Icon, type IconName } from "../Icon.tsx";
import styles from "./FilterChips.module.css";

/** Properties of `FilterChips`. */
export interface FilterChipsProps<T extends string> {
  /** Name of the group for screen readers: what the list is narrowed by (“Einsatz”). */
  label: string;
  /** The chosen chip. */
  value: T;
  onChange: (value: T) => void;
  chips: readonly FilterChip<T>[];
  className?: string;
}

/** One choice of a `FilterChips` row. */
interface FilterChip<T extends string> {
  value: T;
  label: string;
  /**
   * Colors the chip while it is not chosen, for a filter that shows what needs attention. The label still has to say
   * it: the tone only repeats it, and the chosen chip is dark like every other.
   */
  tone?: FilterChipTone;
  /** Before the label, for a filter that shows one kind of thing. */
  icon?: IconName;
  /** Colors icon, ground and border like the kind of source it stands for, wherever the UI shows that kind. */
  sourceKind?: SourceKind;
}

/** The tones a chip can have, each with its class in `FilterChips.module.css`, set beside `.chip`. */
const TONES = {
  /** Waits for a look or a decision (“ohne Uhrzeit”). */
  warn: styles.warn,
  /** Failed or missing (“Original fehlt”). */
  bad: styles.bad,
} as const satisfies Record<string, string>;

/** Tone of a filter chip: what kind of state its filter shows. */
export type FilterChipTone = keyof typeof TONES;

/**
 * The kinds of sources a chip can stand for, each with its class in `FilterChips.module.css`, set beside `.chip`;
 * without a class, the chip has the colors of `.chip` itself.
 */
const SOURCE_KIND_LOOKS = {
  video: styles.video,
  audio: styles.audio,
  photo: styles.photo,
  diary: styles.diary,
  note: undefined,
  gps: undefined,
  other: styles.other,
} as const satisfies Record<SourceKind, string | undefined>;

/** A row of chips that narrows a list, one of them chosen; the row wraps when the chips do not fit. */
export function FilterChips<T extends string>(props: FilterChipsProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx(styles.filterChips, props.className)}>
      <legend data-visually-hidden>{props.label}</legend>
      {props.chips.map((chip) => (
        <label
          key={chip.value}
          className={cx(
            styles.chip,
            chip.tone && TONES[chip.tone],
            chip.sourceKind && SOURCE_KIND_LOOKS[chip.sourceKind],
          )}
          // Says of which kind the chip is to whoever reads the page's structure; the look comes from the classes.
          data-source-kind={chip.sourceKind}
        >
          <input
            type="radio"
            data-visually-hidden
            name={name}
            checked={chip.value === props.value}
            onChange={() => props.onChange(chip.value)}
          />
          {chip.icon && <Icon name={chip.icon} />}
          <span className={styles.label} data-text={chip.label}>
            {chip.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
