import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Segmented } from "../../ui/index.ts";
import { getOfferedFilters, type FilterId } from "./filter.ts";
import { material } from "./store.ts";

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

/**
 * The filters above the list of files in the room “Material”: all files, one kind of file, files without a time of
 * day, and files whose original is not at its place, each with its count. Only filters that have a file are offered.
 * Choosing one narrows every device's table; the choice is kept in the room's store until the session switches.
 *
 * @param props.counts How many files each filter lets through (`countFilterMatches`).
 */
export function Filters(props: { counts: Record<FilterId, number> }) {
  const { i18n, t } = useLingui();
  const chosen = material.useValue((state) => state.filter);
  return (
    <Segmented
      size="sm"
      label={t({ comment: "Name of the group of filters above the list of files", message: "Dateien filtern" })}
      value={chosen}
      onChange={(filter) => material.send({ type: "setFilter", filter })}
      options={getOfferedFilters(props.counts, chosen).map((id) => ({
        value: id,
        label: i18n._(FILTER_LABEL[id]),
        count: props.counts[id],
      }))}
    />
  );
}
