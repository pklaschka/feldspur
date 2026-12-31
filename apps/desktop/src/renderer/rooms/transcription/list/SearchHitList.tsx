import { toPlainTimeString } from "@feldspur/core/time";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../shared/api/index.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { LineClampedText } from "../../../ui/index.ts";
import { SearchedText } from "../textFields/index.ts";
import { transcription } from "../store.ts";
import { ListRowLink } from "./ListRowLink.tsx";
import { MAX_SEARCH_HIT_COUNT, searchTranscription, type TranscriptionSearchHit } from "./transcriptionSearch.ts";
import styles from "./SearchHitList.module.css";

/** How many lines of a hit's sentence the list shows at most. */
const HIT_TEXT_MAX_LINE_COUNT = 2;

/**
 * The hits of “Im Transkript suchen”, in the place of the list's sections: a line that counts them (“7 Treffer”, read
 * out as it changes), then one link per hit with the label of where it was found, its time, and the sentence with the
 * words marked, by time. A hit opens its recording at the line's point (paused) or its diary entry, and the room
 * points out the place for a moment, with the words found marked or selected in it. With no hit, the line says so;
 * beyond 200 it asks to type more exactly.
 *
 * @param props.searchQuery The text searched for; the list reads it deferred, so typing does not wait for the search.
 */
export function SearchHitList(props: { sessionView: SessionView; searchQuery: string }) {
  const { t } = useLingui();
  const { hits, hitCount } = searchTranscription(props.sessionView, props.searchQuery);
  const searchQuery = props.searchQuery.trim();
  return (
    <section className={styles.searchHitList}>
      {/* One element that stays while its text changes: a live region put in with its text is often not read out. */}
      <output className={styles.status}>
        {hitCount === 0
          ? t({
              comment:
                "Room “Transkription”, below the search field of the list when nothing matched; {searchQuery}: what was typed",
              message: `Nichts gefunden für „${searchQuery}“.`,
            })
          : t({
              comment:
                "Room “Transkription”, heading of the hits below the search field of the list; {hitCount}: how many",
              message: plural(hitCount, { one: "# Treffer", other: "# Treffer" }),
            })}
      </output>
      {hits.map((hit) => (
        <SearchHitLink key={hit.id} hit={hit} sessionId={props.sessionView.session.id} searchQuery={searchQuery} />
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

/** One hit as a link: label and time in the first line, the sentence with marked words below, two lines at most. */
function SearchHitLink(props: { hit: TranscriptionSearchHit; sessionId: string; searchQuery: string }) {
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
      onClick={() =>
        transcription.send({
          type: "showSearchHit",
          searchMark: { foundIn: hit.foundIn, searchQuery: props.searchQuery },
        })
      }
    >
      <span className={styles.place}>
        <b>{hit.label}</b>
        {hitTimeText !== null && (
          <span className={styles.time}>
            {isPlainTime ? <time dateTime={hitTimeText}>{hitTimeText}</time> : hitTimeText}
          </span>
        )}
      </span>
      <LineClampedText maxLineCount={HIT_TEXT_MAX_LINE_COUNT}>
        {hit.speaker && <b className={styles.speaker}>{hit.speaker}</b>}
        <SearchedText text={hit.text} searchQuery={props.searchQuery} />
      </LineClampedText>
    </ListRowLink>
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
