import { Fragment } from "react";
import { toPlainTimeString } from "@feldspur/core/time";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../shared/api.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { getHighlightedParts } from "../../../platform/index.ts";
import { transcription } from "../store.ts";
import { ListRowLink } from "./ListRowLink.tsx";
import { MAX_SEARCH_HIT_COUNT, searchTranscription, type TranscriptionSearchHit } from "./transcriptionSearch.ts";
import styles from "./SearchHitList.module.css";

/**
 * The hits of “Im Transkript suchen”, in the place of the list's sections: a line that counts them (“7 Treffer”, read
 * out as it changes), then one link per hit with the label of where it was found, its time, and the sentence with the
 * words marked, by time. A hit opens its recording at the line's point (paused) or its diary entry, and the room
 * points out the line or note for a moment. With no hit, the line says so; beyond 200 it asks to type more exactly.
 *
 * @param props.searchText The text searched for; the list reads it deferred, so typing does not wait for the search.
 */
export function SearchHitList(props: { sessionView: SessionView; searchText: string }) {
  const { t } = useLingui();
  const { hits, hitCount } = searchTranscription(props.sessionView, props.searchText);
  const searchText = props.searchText.trim();
  return (
    <section className={styles.searchHitList}>
      {/* One element that stays while its text changes: a live region put in with its text is often not read out. */}
      <output className={styles.status}>
        {hitCount === 0
          ? t({
              comment:
                "Room “Transkription”, below the search field of the list when nothing matched; {searchText}: what was typed",
              message: `Nichts gefunden für „${searchText}“.`,
            })
          : t({
              comment:
                "Room “Transkription”, heading of the hits below the search field of the list; {hitCount}: how many",
              message: plural(hitCount, { one: "# Treffer", other: "# Treffer" }),
            })}
      </output>
      {hits.map((hit) => (
        <SearchHitLink key={hit.id} hit={hit} sessionId={props.sessionView.session.id} searchText={searchText} />
      ))}
      {hitCount > MAX_SEARCH_HIT_COUNT && (
        <p className={styles.more}>
          {t({
            comment:
              "Room “Transkription”, below the hits of the search in the list when more matched than are shown; {MAX_SEARCH_HIT_COUNT}: how many are shown",
            message: `Mehr als ${MAX_SEARCH_HIT_COUNT} Treffer. Tipp genauer.`,
          })}
        </p>
      )}
    </section>
  );
}

/**
 * The time a hit shows behind its label: the time of day with seconds for what lies on the time axis, the point in
 * the recording (“8:22”) for a line of a recording without a place, nothing for a diary entry or context item (their
 * label says which).
 */
function getHitTimeText(hit: TranscriptionSearchHit): string | null {
  if (hit.atMediaMs === null) return null;
  return hit.plainDateTimeMs === null ? formatDurationDigits(hit.atMediaMs) : toPlainTimeString(hit.plainDateTimeMs);
}

/** One hit as a link: label and time in the first line, the sentence with marked words below, two lines at most. */
function SearchHitLink(props: { hit: TranscriptionSearchHit; sessionId: string; searchText: string }) {
  const { hit } = props;
  const hitTimeText = getHitTimeText(hit);
  const isPlainTime = hit.plainDateTimeMs !== null;
  return (
    <ListRowLink
      to="/session/$sessionId/$room"
      params={{ sessionId: props.sessionId, room: "transcription" }}
      search={hit.subjectSearch}
      isOpen={false}
      className={styles.hit}
      onClick={() => hit.highlight && transcription.send({ type: "showHighlight", highlight: hit.highlight })}
    >
      <span className={styles.place}>
        <b>{hit.label}</b>
        {hitTimeText !== null && (
          <span className={styles.time}>
            {isPlainTime ? <time dateTime={hitTimeText}>{hitTimeText}</time> : hitTimeText}
          </span>
        )}
      </span>
      <span className={styles.text}>
        {hit.speaker && <b className={styles.speaker}>{hit.speaker}</b>}
        {getHighlightedParts(hit.text, props.searchText).map((textPart, partIndex) =>
          textPart.hit ? (
            <mark key={partIndex}>{textPart.text}</mark>
          ) : (
            <Fragment key={partIndex}>{textPart.text}</Fragment>
          ),
        )}
      </span>
    </ListRowLink>
  );
}
