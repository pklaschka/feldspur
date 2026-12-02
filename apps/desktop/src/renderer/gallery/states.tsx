/**
 * Alle Zustände der Zustandsgalerie. Ein Zustand zeigt einen Baustein oder die ganze App an einer Stelle, mit
 * einer Attrappe statt des Hauptprozesses (`fakePlatform`) und den Beispieldaten aus `fixtures.ts`. Die Seite
 * (`Index.tsx`) listet sie, der Prüflauf (`apps/desktop/test/gallery.a11y.ts`) öffnet jeden einzeln.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { fakePlatform, type Platform } from "../platform/index.ts";
import { App } from "../shell/index.ts";
import { Placeholder } from "../ui/index.ts";
import { PROJECT, SESSION_ID } from "./fixtures.ts";

/** Ein Baustein allein steht in `main`, damit die Seite wie in der App einen Hauptbereich hat. */
export interface GalleryState {
  /** Teil der Adresse: `gallery.html?state=<id>`. */
  id: string;
  /** Modul, zu dem der Zustand gehört; gliedert die Liste. */
  group: string;
  title: string;
  render: () => ReactNode;
}

/** Die ganze App an einer Adresse, mit den Antworten, die der Hauptprozess in diesem Zustand gäbe. */
function app(at: string, calls: Partial<Platform> = { currentProject: async () => PROJECT }): () => ReactNode {
  return () => <App platform={fakePlatform(calls)} history={createMemoryHistory({ initialEntries: [at] })} />;
}

const ROOM_TITLES = {
  material: "Material",
  timeline: "Zeitachse",
  transcription: "Transkription",
  preview: "Vorschau",
  output: "Ausgabe",
};

/** Alle Zustände der Galerie in der Reihenfolge der Übersicht. */
export const STATES: readonly GalleryState[] = [
  {
    id: "ui-platzhalter",
    group: "ui",
    title: "Platzhalter",
    render: () => (
      <main>
        <Placeholder title="Zeitachse">Hier entsteht die Zeitachse.</Placeholder>
      </main>
    ),
  },
  {
    id: "start-ohne-projekt",
    group: "project",
    title: "Start ohne Projekt",
    render: app("/", { currentProject: async () => null }),
  },
  { id: "start-mit-projekt", group: "project", title: "Start mit Projekt und drei Einsätzen", render: app("/") },
  {
    id: "start-laedt",
    group: "shell",
    title: "Projekt lädt noch",
    render: app("/", { currentProject: () => new Promise(() => {}) }),
  },
  {
    id: "start-fehler",
    group: "shell",
    title: "Projekt lässt sich nicht lesen",
    render: app("/", { currentProject: () => Promise.reject(new Error("Die Projektdatei ist beschädigt.")) }),
  },
  { id: "raum-unbekannt", group: "shell", title: "Adresse ohne Raum", render: app(`/einsatz/${SESSION_ID}/keller`) },
  ...Object.entries(ROOM_TITLES).map(([room, title]) => ({
    id: `raum-${room}`,
    group: `rooms/${room}`,
    title: `Raum „${title}“ im Gerüst`,
    render: app(`/einsatz/${SESSION_ID}/${room}`),
  })),
];
