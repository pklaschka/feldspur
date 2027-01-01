/**
 * How the room shows the words a search found, the same wherever the hit lies: marked in a text one reads, selected in
 * a field one types in (a field cannot hold marks). Both stay until the next key or press (`useSearchMarkEnd`).
 */
import { useEffect, type RefObject } from "react";
import { scrollToFieldSelection } from "./scrollToFieldSelection.ts";
import { transcription } from "../store.ts";
import { findBestSearchedPlace, getHighlightedParts } from "../../../model/index.ts";
import type { TranscriptionPlace } from "../model/index.ts";

/** A text with the searched words marked (`<mark>`); as it is while nothing was searched (`null`). */
export function SearchedText(props: { text: string; searchQuery: string | null }) {
  if (props.searchQuery === null) return props.text;
  return getHighlightedParts(props.text, props.searchQuery).map((textPart, partIndex) =>
    textPart.hit ? <mark key={partIndex}>{textPart.text}</mark> : textPart.text,
  );
}

/** What was searched for, where the opened search hit lies in this place; otherwise `null`. */
export function useSearchQueryAt(place: TranscriptionPlace): string | null {
  const placeKey = getPlaceKey(place);
  return transcription.useValue(({ searchMark }) =>
    searchMark && getPlaceKey(searchMark.foundIn) === placeKey ? searchMark.searchQuery : null,
  );
}

/** Whether a jump has just led to this place, which is then tinted for a moment. */
export function useIsPlaceHighlighted(place: TranscriptionPlace): boolean {
  const placeKey = getPlaceKey(place);
  return transcription.useValue(({ highlight }) => highlight !== null && getPlaceKey(highlight) === placeKey);
}

/**
 * Does `selectSearchedPlace` to a field when a search hit is opened that lies in it. Call it after whatever else puts
 * the text cursor into the field as it opens.
 *
 * @param searchQuery What was searched for (`useSearchQueryAt`); `null` leaves the field as it is.
 */
export function useSearchedPlaceSelection(
  fieldRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  searchQuery: string | null,
): void {
  // Syncs the selection of the field (the page, outside React) with the search hit that was opened.
  useEffect(() => {
    if (fieldRef.current && searchQuery !== null) selectSearchedPlace(fieldRef.current, searchQuery);
  }, [fieldRef, searchQuery]);
}

/**
 * Selects the place in a field where the most searched words stand side by side (`findBestSearchedPlace`), brings it
 * into view and focuses the field. A field without them stays as it is.
 */
export function selectSearchedPlace(field: HTMLInputElement | HTMLTextAreaElement, searchQuery: string): void {
  const searchedPlace = findBestSearchedPlace(field.value, searchQuery);
  if (!searchedPlace) return;
  field.setSelectionRange(searchedPlace.startIndex, searchedPlace.endIndex);
  field.focus({ preventScroll: true });
  scrollToFieldSelection(field);
}

/** One text per place, to compare two of them. */
function getPlaceKey(place: TranscriptionPlace): string {
  return JSON.stringify(Object.entries(place).toSorted());
}
