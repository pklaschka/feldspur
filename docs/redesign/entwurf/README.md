# Entwurf der neuen Oberfläche (Attrappe)

Die klickbare Attrappe aus dem Redesign (#251), von Zuri abgesegnet (30.11./01.12.2026). Sie ist **maßgeblich für
Bedienkonzept und Layout** der neuen Oberfläche: welche Bedienelemente es gibt, wo sie sitzen und wie Abläufe
aussehen. Größen, Abstände und Farben kommen dagegen aus `apps/desktop/src/renderer/styles/tokens.css`; pixelgenau muss
nichts sein. Regeln: AGENTS.md, „Entwurf umsetzen“.

**Ausnahmen:** Wo die App nach User-Tests und dem Abgleich in Stufe 8.5 bewusst anders ist, gilt die App. Diese Stellen
stehen in [`abweichungen.md`](abweichungen.md).

**Ansehen:** `mock.html?s=<Bildschirm>` im Browser öffnen (direkt als Datei, ohne Server), `&dark=1` für dunkel.
Gezeichnet für 1440 × 900. Neben die Galerie legen: `FELDSPUR_DESIGN_COMPARE=<Ordner> xvfb-run -a vp run gallery` in
`apps/desktop`.

**Ändern:** Quellen sind `part_*.js` und `mock.css`; `build.sh` setzt daraus `mock.js` zusammen (mit committen).
Ändert sich der Entwurf, ändert sich diese Attrappe im selben PR oder vorher, nach Zuris Zustimmung. Schriften und
Symbol kommen aus `handbuch/schriften/` und `packaging/icon.svg`.

## Bildschirme

- **Start, Übersicht, Rahmen (Stufe 2):** `speichern-fehler`, `neu`, `uebersicht`, `start`, `einsatzdaten`, `einsatz-menue`, `einsatz-geloescht`, `suche`, `suche-leer`, `zeichenerklaerung`, `zitieren`, `alle-ausgeben`, `hilfe-menue`, `tasten`, `offen-leer`, `speichern-wieder`, `start-leer`
- **Projekt und Datensatz:** `projekt-sicherung-kopie`, `projekt`, `projekt-forschende`, `projekt-vorgaben`, `projekt-sicherungen`, `projekt-protokoll`, `projekt-originale`
- **Material (Stufe 3):** `material-unlesbar`, `material`, `material-menue`, `material-tage`, `material-import`, `material-fertig`, `material-auswahl`, `leer`, `uhrzeit-eintragen`
- **Zeitachse (Stufen 4 und 5):** `zeitachse`, `zeitachse-pruefen`, `zeitachse-tagebuch`, `zeitachse-wiedergabe`, `zeitachse-datei`, `zeitachse-anker`, `zeitachse-fein`, `zeitachse-tagebuch-rechts`, `zeitachse-tagebuch-lupe`, `zeitachse-anker-gesetzt`, `zeitachse-offen`, `zeitachse-uebernommen`, `zeitachse-fertig`, `zeitachse-zukunft`, `seitenzaehlung`, `zeitachse-kein-treffer`, `anker-detail`, `zeitachse-unsicher`, `zeitachse-tagebuch-zurueck`, `zeitachse-hilfe`, `zeitachse-uhr-menue`, `zeitachse-abweichung`
- **Transkription (Stufe 6):** `text-mitschreiben`, `text-zeile`, `text-leer`, `text-tagebuch`, `text-tagebuch-seite`, `text-import`, `text-abgetippt`
- **Vorschau (Stufe 7):** `vorschau`, `vorschau-kontext`, `vorschau-beispiel`
- **Ausgabe (Stufe 8):** `ordner-erste`, `ordner`, `ordner-laeuft`, `ordner-fertig`, `ordner-fehler`, `ordner-nur-text`, `ordner-ohne-video`
