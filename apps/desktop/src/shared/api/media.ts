/**
 * Adressen, unter denen die Oberfläche Originale anzeigen und abspielen darf.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */

/**
 * Eigenes Protokoll, über das die Oberfläche Originale anzeigen und abspielen darf: nur lesend, nur Quellen des offenen
 * Projekts, nur Bild-, PDF-, Ton- und Videodateien (`apps/desktop/src/main/media-response.ts`).
 */
export const MEDIA_SCHEME = "feldspur-media";

/** Adresse einer Quelle für `<img>`, `<audio>`, `<video>` und pdf.js. */
export const mediaUrl = (sourceId: string) => `${MEDIA_SCHEME}://source/${encodeURIComponent(sourceId)}`;
