# Stand Paket V: die ausgegebene HTML-Datei im Kleid der Vorschau (Zweig stufe8-v, Worktree /home/user/wt/v)

Stand 23.12.2026, 21:45 UTC. Lokal committet, nicht gepusht. Basis 004954ca, elf Commits bis zum letzten („Viewer: …“).

## Fertig

- EIN Aussehen an einer Stelle: `packages/media/src/viewer/style.ts` baut `VIEWER_CSS` aus `skeleton.css` (Schicht `skeleton`: Aufbau, Zustände, Dialoge) und `style/*.css` (Schicht `dress`: die elf Dateien aus `rooms/preview/embeddedViewer/page/`, per `git mv`, plus `standalone.css`). Die Vorschau (`viewerStyle.ts`) und die Datei (`html.ts`) setzen denselben Text ein; `embeddedViewer.css` ist weg. Was nur einer zeigt, hängt an `data-viewer-host="file"|"app"` am `<html>`.
- Tokens: Kopie `packages/media/src/viewer/tokens.css`, ein Test hält sie gleich mit `styles/tokens.css`. Für die Datei (`VIEWER_FILE_TOKENS_CSS`): dunkel nach System UND nach Menü „Ansicht“ (`data-theme`), auf Papier immer hell, Schriften auf die fünf eingebetteten Schnitte. Die alten Farbtafeln der Datei sind gelöscht.
- Datei: eigener Kopf (Symbol, Titel, Datum · Ort, „Feldspur“), Kopf des Einsatztranskripts und Kontext wie in der Vorschau, Menü „Ansicht“, Tastenkürzel, „Erweiterte Tonspurkontrolle“, „Videodatei wählen…“ im Kleid der App; Druck als Dokument (Kopf, Angaben, Zeilen, Kontext; 4 Seiten beim Beispiel); „Schriftgröße“ und „Zeit am Rand“ wirken weiter.
- `scripts/viewer-example.ts <Ordner>`: Beispieldatei mit gezeichnetem Video (ffmpeg), mit und ohne Video.
- Tests ergänzt (`packages/media/test/viewer.test.ts`: gleiche Regeln in App und Datei, Tokens gleich, nichts wird nachgeladen, Kopf nur in der Datei); `vite.config.ts` lässt den Testlauf die Stile lesen (sonst sind `?raw`-Stile dort leer).

## Geprüft (mit Ergebnis)

- `vp run check`: 7/7 successful. Betroffene Tests: 9 Dateien, 261 bestanden; davor 12 Dateien, 310 bestanden (mit export.test.ts).
- Vorschau unverändert: (1) berechnete Stile jedes Elements, altes gegen neues Kleid auf dem Gerüst der App, 2 Zustände × 4 Breiten × Kontext auf/zu, hell (dunkel bei 1300 px): 0 Unterschiede. (2) Galerie aus Basis und Zweig im selben Chromium, 8 Bilder: 5 pixelgleich, 1 mit 1 Pixel; die 2 mit Kontext schwanken, auch auf der Basis (Kontext geht dort in 3 von 8 Aufrufen nicht auf, im Zweig in 5 von 8: Wettlauf im Galeriezustand `preview-room-context` über http, nicht aus diesem Paket). (3) `vp run gallery` für `preview-`: 76 Ansichten ohne Befund, vorher und nachher.
- Datei selbst angesehen: 390, 768, 1024, 1280, 1440, 2560 px hell und dunkel, Kontext, Menü, Suche, Dialoge, ohne Video, ohne Skript, 200 % (720 × 450), Druck-PDF. axe in fünf Zuständen: keine Befunde. Tasten G, J, L, N, ?, C, T, / in Chromium: gehen. Impeccable `detect`: nur Tastenrand (wie in der App) und zwei Fehlmeldungen zum Kontrast, die die Schichten nicht auflösen. modern-web-guidance legacy-scan: ein Fund (alte Dunkel-Sonderfälle), entfernt.
- Größe der Regeln in der Datei: vorher 50,8 KB, jetzt 84,9 KB (+34 KB, Grenze 40 KB); Schriften unverändert 135,8 KB. Beispieldatei gesamt 660 KB.
- Bilder: `/mnt/project-files/stufe-8/abgleich/v-*.png`, `v-druck.pdf`, zwei Vergleiche Vorschau | Datei.

## Nicht geprüft

- Firefox und Safari (nur Chromium vorhanden). Die Datei braucht jetzt CSS-Verschachtelung, `light-dark()`, relative Farben (`oklch(from …)`), `round()`/`pow()`: Chrome ≥ 125, Firefox ≥ 128, Safari ≥ 18 (Stand Mitte 2024). Ältere Browser zeigen falsche Farben und Größen.
- `embedded-viewer.e2e.ts` scheitert nach 30 s an „Noch kein Einsatz“, also vor dem Viewer; ob die Basis (WIP-Stand P0) das auch tut, ist nicht geprüft. Übrige e2e und die ganze Testsuite nicht gelaufen.
- Echte Ausgabe mit echtem Montagevideo, Einzelspuren nach Freigabe (S/M an den Spuren), Bildschirmleser.

## Offen

- Schildchen über dem Video NICHT gebaut (Konzept 8.5): das Montagevideo trägt Datum, Uhrzeit und Montage-ID in der eigenen Leiste, das Schildchen läge darauf. Entscheidung von Zuri nötig.
- `skeleton.css` (2 560 Zeilen) enthält weiter Größen und Abstände des alten Aussehens, die das Kleid überdeckt; entfernt sind nur die Farbtafeln und Dunkel-Sonderfälle. Zeile für Zeile ausdünnen gehört zum Aufteilen (#418).
- Kein Galerie-Eintrag für die Datei (die Galerie zeigt React-Zustände); stattdessen das Beispielskript.
- In der Galerie steht bei Fotos „[Bild lässt sich hier nicht zeigen …]“, auch auf der Basis (dort beim Aufnehmen oft noch leer). Nicht aus diesem Paket.

## Abweichungen

Stehen in `/mnt/project-files/stufe-8/abweichungen.md`, Abschnitt „Paket V“.

## Neue Namen (für die Namens-App)

`VIEWER_FILE_TOKENS_CSS`, `formatViewerHeadHtml`, Attribut `data-viewer-host` (`file`, `app`), Schichten `skeleton` und `dress`, Dateien `skeleton.css`, `style/standalone.css`, `viewer/tokens.css`, `scripts/viewer-example.ts`, Variablen `--text-body-unscaled`, `--line-time-mark-width`, `--facts-label-min-width`.

## Für das Zusammenführen

- `package.json` (`lint:css`-Pfad), `vite.config.ts` (`test.css.include`), die fünf `gallery/preview-fixture*.json` (neu erzeugt: der Kopf steht nicht mehr im Gerüst der App). Nach dem Zusammenführen `vpx --import ./scripts/raw-imports.mjs scripts/gallery-preview-fixture.ts` neu laufen lassen.
- Wer `styles/tokens.css` ändert, kopiert sie nach `packages/media/src/viewer/tokens.css` (Test schlägt sonst fehl).
