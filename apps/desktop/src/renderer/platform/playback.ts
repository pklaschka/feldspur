/**
 * Die Wiedergabe: Abspielposition und ob gerade abgespielt wird. Sie gehört dem Player und ändert sich bis zu
 * 60-mal je Sekunde, deshalb liegt sie außerhalb von React in einem eigenen Store. Zeitachse, Transkription und
 * Vorschau teilen ihn, ohne einander zu kennen. Wer zeichnet (die Canvas-Zeitachse), abonniert die Position
 * direkt mit `onPosition`; Komponenten lesen mit `usePlayback` und einem Selektor, der sich selten ändert.
 *
 * Nach außen gibt es nur benannte Aktionen (`playback.seek`), nie `setState`.
 */
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

/** Stand der Wiedergabe, den alle Räume eines Einsatzes teilen. */
export interface PlaybackState {
  /** Abspielposition als lokale Zeit des Einsatzes in Millisekunden (`LocalMs` im Kern); `null` ohne Position. */
  positionMs: number | null;
  playing: boolean;
}

const START: PlaybackState = { positionMs: null, playing: false };

const store = createStore<PlaybackState>()(() => START);

/** Handlungen an der gemeinsamen Wiedergabe; gelesen wird mit `usePlayback`. */
export const playback = {
  /** Springt an eine Stelle; die Wiedergabe läuft weiter oder bleibt stehen, wie sie war. */
  seek: (positionMs: number) => store.setState({ positionMs }),
  /** Meldung des Players, dass die Wiedergabe weitergelaufen ist. */
  tick: (positionMs: number) => store.setState({ positionMs }),
  play: () => store.setState({ playing: true }),
  pause: () => store.setState({ playing: false }),
  /** Vergisst Position und Lauf, etwa beim Wechsel des Einsatzes. */
  reset: () => store.setState(START),
  get: (): PlaybackState => store.getState(),
};

/** Liest aus der Wiedergabe; die Komponente zeichnet nur neu, wenn sich das Gewählte ändert. */
export function usePlayback<T>(select: (state: PlaybackState) => T): T {
  return useStore(store, select);
}

/** Meldet jede Änderung der Position, ohne React; gibt die Funktion zum Abmelden zurück. */
export function onPosition(listener: (positionMs: number | null) => void): () => void {
  return store.subscribe((state, before) => {
    if (state.positionMs !== before.positionMs) listener(state.positionMs);
  });
}
