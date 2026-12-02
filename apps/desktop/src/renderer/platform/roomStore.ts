/**
 * Bauform für den Store eines Raums. Der Zustand eines Raums (Auswahl, laufende Abläufe wie Ziehen oder ein
 * offener Schritt) hat genau einen Ort, und der Ablauf steht als reine Funktion daneben: aus Zustand und Ereignis
 * wird der nächste Zustand. Der Store selbst ist nur die Hülle, die den Zustand hält, das Ereignis durchreicht und
 * beim Wechsel des Einsatzes geleert wird.
 *
 * ```ts
 * // rooms/material/store.ts
 * export const material = createRoomStore("material", START, step);
 * // Komponente
 * const ids = material.use(selectIds);
 * material.send({ type: "select", id });
 * ```
 *
 * `step` darf den Zustand wie einen Entwurf ändern (Immer) oder einen neuen zurückgeben. Lesen läuft über
 * Selektoren, reine Funktionen mit eigenem Test in einer Datei je Raum.
 */
import { createDraft, finishDraft, type Draft } from "immer";
import { useStore } from "zustand";
import { devtools } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { playback } from "./playback.ts";

/** Store eines Raums: Zustand lesen und Ereignisse melden. */
export interface RoomStore<State, Event> {
  /** Meldet dem Raum ein Ereignis; der einzige Weg, seinen Zustand zu ändern. */
  send: (event: Event) => void;
  /** Liest in einer Komponente über einen Selektor. */
  use: <T>(select: (state: State) => T) => T;
  /** Liest außerhalb von React, etwa in einer Handlung eines Befehls. */
  get: () => State;
}

const resets: (() => void)[] = [];

/**
 * Legt den Store eines Raums an. Ereignisse brauchen ein Feld `type`; unter diesem Namen erscheinen sie im
 * Entwicklermodus in den Redux-Devtools, als Protokoll dessen, was im Raum geschah.
 */
export function createRoomStore<State extends object, Event extends { type: string }>(
  name: string,
  start: State,
  step: (state: Draft<State>, event: Event) => State | void,
): RoomStore<State, Event> {
  const store = createStore<State>()(devtools(() => start, { name: `feldspur/${name}`, enabled: import.meta.env.DEV }));
  resets.push(() => store.setState(start, true, { type: "reset" }));
  // Der Ablauf ändert entweder den Entwurf oder gibt einen ganz neuen Zustand zurück; dann zählt der neue.
  const next = (state: State, event: Event): State => {
    const draft = createDraft(state);
    return step(draft, event) ?? (finishDraft(draft) as State);
  };
  return {
    send: (event) => store.setState((state) => next(state, event), true, event),
    use: (select) => useStore(store, select),
    get: () => store.getState(),
  };
}

/** Leert alle Raum-Stores und die Wiedergabe; die Shell ruft das beim Wechsel des Einsatzes, an einer Stelle. */
export function resetRoomStores(): void {
  for (const reset of resets) reset();
  playback.reset();
}
