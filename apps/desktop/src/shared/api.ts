/**
 * Schnittstelle zwischen Oberfläche (Renderer) und Hauptprozess. Alles hier muss sich per IPC übertragen lassen
 * (nur JSON-artige Daten). Diese Datei ist die Tür; der Inhalt liegt nach den Bereichen der Oberfläche geteilt
 * im Ordner `api/` daneben:
 *
 * - `api/project.ts`: Projekt, Sicherungen, Zitieren, Übersicht
 * - `api/session.ts`: `SessionView`, der ganze Einsatz, wie ihn die Oberfläche zeigt, und der Verlauf
 * - `api/material.ts`: Quellen, Geräte, Zeitbelege, Abgleich, Einsammeln, Originale
 * - `api/transcription.ts`: Mitschrift, Tagebuch, Kontext, Notizen
 * - `api/timeline.ts`: Episoden und Zwischenzeiten
 * - `api/output.ts`: Vorschau und Ausgabe
 * - `api/bridge.ts`: `FeldspurApi`, alle Aufrufe hinter `window.feldspur`, je Bereich eine Teil-Schnittstelle
 * - `api/ipc.ts`: `IPC`, die Kanalnamen dazu; dort steht, welche Datei unter `apps/desktop/src/main/ipc/` welchen
 *   Kanal beantwortet
 * - `api/media.ts`: Adressen für das Anzeigen und Abspielen der Originale
 *
 * Die `…Row`-Typen sind Zeilen der Ansicht, die `…Input`- und `…Patch`-Typen das, was die Oberfläche zurückschickt.
 * Eingebunden wird immer diese Datei, nicht eine einzelne aus `api/`.
 */
export * from "./api/project.ts";
export * from "./api/session.ts";
export * from "./api/material.ts";
export * from "./api/transcription.ts";
export * from "./api/timeline.ts";
export * from "./api/output.ts";
export * from "./api/bridge.ts";
export * from "./api/ipc.ts";
export * from "./api/media.ts";
