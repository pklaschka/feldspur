import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SourceKind } from "@feldspur/core";
import { SOURCE_KIND_ICON } from "../../platform/index.ts";
import { FilterChips, type FilterChipTone } from "../../ui/index.ts";
import { getOfferedFilters, type FilterId } from "./filter.ts";
import { material } from "./store.ts";
import styles from "./Filters.module.css";

const FILTER_LABEL = {
  // lingui-set comment="Filter above the list of a session's files; a count follows the word"
  all: msg`Alle`,
  video: msg`Video`,
  audio: msg`Ton`,
  photo: msg`Fotos`,
  diary: msg`Tagebuch`,
  other: msg`Weiteres`,
  untimed: msg`ohne Uhrzeit`,
  originalMissing: msg`Original fehlt`,
  originalChanged: msg`Original verändert`,
  // lingui-reset
} as const satisfies Record<FilterId, MessageDescriptor>;

/** The filters that show what needs attention, each with the tone of its chip (design: `material`). */
const FILTER_TONE: Partial<Record<FilterId, FilterChipTone>> = {
  untimed: "warn",
  originalMissing: "bad",
  originalChanged: "warn",
};

/** The filters that show one kind of file, each with the kind whose icon and colours its chip carries. */
const FILTER_SOURCE_KIND = {
  video: "video",
  audio: "audio",
  photo: "photo",
  diary: "diary",
  other: "other",
} as const satisfies Partial<Record<FilterId, SourceKind>>;

/** A filter that shows one kind of file. */
type KindFilterId = keyof typeof FILTER_SOURCE_KIND;

/**
 * The filters above the list of files in the room “Material”, as a row of chips (design: `material`): all files, one
 * kind of file, files without a time of day, and files whose original is not at its place, each with its count
 * (“Fotos 14”). A kind of file carries its icon and a soft ground in its colour, as at the device below; “ohne Uhrzeit” and the filters for
 * originals are tinted like the badges in the rows they find. Only filters that have a file are offered. Choosing one
 * narrows every device's table; the choice is kept in the room's store until the session switches. The row takes the room the buttons beside it leave and wraps
 * its chips where that is narrow.
 *
 * @param props.counts How many files each filter lets through (`countFilterMatches`).
 */
export function Filters(props: { counts: Record<FilterId, number> }) {
  const { i18n, t } = useLingui();
  const chosenFilterId = material.useValue((state) => state.filter);
  return (
    <FilterChips
      className={styles.filters}
      label={t({ comment: "Name of the group of filters above the list of files", message: "Dateien filtern" })}
      value={chosenFilterId}
      onChange={(filter) => material.send({ type: "setFilter", filter })}
      chips={getOfferedFilters(props.counts, chosenFilterId).map((filterId) => {
        const sourceKind = filterId in FILTER_SOURCE_KIND ? FILTER_SOURCE_KIND[filterId as KindFilterId] : undefined;
        return {
          value: filterId,
          label: `${i18n._(FILTER_LABEL[filterId])} ${props.counts[filterId]}`,
          tone: FILTER_TONE[filterId],
          sourceKind,
          icon: sourceKind && SOURCE_KIND_ICON[sourceKind],
        };
      })}
    />
  );
}
