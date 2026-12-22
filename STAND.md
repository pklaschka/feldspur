# Stand Runde 2, Teil D (Treue zum Entwurf), Zweig stufe7-c

Fertig (je eigener Commit, nichts gepusht):

1. Schildchen im Bild statt gezeichneter Leisten (`page/montageStage.ts`, `page/stageTags.css`); das Zeichnen der Leisten ist
   in einem eigenen Commit entfernt und liegt als Patch in `/mnt/project-files/stufe-7/fuer-stufe-8/`.
2. Kurze Zeilen in der App (`packages/media/src/viewer/short-line.ts`), Verweis „→ K 2 Name“.
3. Galerie: Standbild als Video, Bilder der anderen Räume, Zustand `preview-picture-unreadable`; kein Fokusring auf
   Überschrift und ✕.
4. Menü „Ansicht“: Befehle des Raums von Hand wie bei den anderen Räumen, Ziffern der Spuren nicht einzeln.
5. Beim Abgleich gefunden und behoben: zwei Sprünge zu einer Zeile zogen den Text hin und her (`runtime.ts`); Vollbild war im
   Rahmen der gebauten App nicht erlaubt; schmale Köpfe brachen unglücklich um; „Ende: Ende der Montage“.

Bildpaare: `/mnt/project-files/stufe-7/abgleich/` (12). Abweichungen: `/mnt/project-files/stufe-7/abweichungen.md` (gekürzt).
Bericht: `/mnt/project-files/stufe-7/aufgaben/stand-runde2-d.md`.

## Neue Namen

- `MontageStage.show` (vorher `draw`), `formatRecordingTag`; Klassen `stage-tags`, `stage-shot`, `stage-tag`,
  `stage-plain-time-tag`, `stage-montage-id-tag`, `stage-cell`, `stage-recording-tag`, `stage-recordings`, `stage-notice`,
  `stage-message`, `stage-message-title`, `stage-message-text`; Maße `--stage-tag-*`.
- `getShortLine`, `ShortLine`, `SHORT_LABEL_KINDS`, `ShortLabelKind` (beide nur im Modul); `ViewerOptions.diaryEntryLabelById`; Klassen
  `source-video`, `source-audio`, `source-photo`, `source-diary`.
- `Command.isOneOfKeySeries` (vorher `isLeftOffKeySheet`).
- Galerie: Zustand `preview-picture-unreadable`, `recording-still.webm`, `getAddressWithUnreadablePictures`,
  `RECORDING_KIND_BY_ID`.
- `isHTMLElement` (`loadEmbeddedViewer.ts`), `lastScrollLineRun` und Parameter `wasSuperseded` (`runtime.ts`).

## Außerhalb der genannten Dateien geändert (nötig)

`main/session-preview.ts` (Kurzzeichen der Tagebucheinträge), `session/montage/**` und `styles/tokens.css` (Leisten
entfernt), `assets.d.ts` (`?inline`), `shell/menu.ts`, `shell/help.ts`, `commands/define.ts` (Menü), Tests dazu.
