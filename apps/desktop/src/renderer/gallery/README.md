# gallery

Die Zustandsgalerie: eine Entwicklerseite, die jeden Baustein und jeden Raum in seinen Zuständen zeigt, gespeist
aus festen Beispieldaten statt aus einem Projekt. Sie gehört nicht zur ausgelieferten App (eigener Einstieg
`gallery.html`, eigener Build nach `out/gallery`).

Sie dient dreimal:

- **Entwickeln ohne echtes Projekt.** `vp dev` in `apps/desktop`, dann `http://localhost:5173/gallery.html`.
- **Prüfen.** `vp run gallery` baut die Galerie, öffnet jeden Zustand in Electron (dieselbe Chromium-Fassung wie
  die App), hell und dunkel, deutsch und englisch, und lässt axe darüber laufen (WCAG 2.2 A und AA). Dazu misst er drei Dinge
  am Layout (`findLayoutProblems`): den freien Platz für den Rollbalken, den Einzug in Menüs ohne Zeichen und ob
  in einer Tabellenzelle ein einzelnes Zeichen auf der letzten Zeile steht, und den Kontrast des Umrisses der Filter zum Grund dahinter
  (`findFaintChips`, mindestens 3:1). Ein Befund
  bricht den Lauf; die CI führt ihn aus. Mit `FELDSPUR_GALLERY_SHOTS=<Ordner>` legt der Lauf von jedem Zustand ein
  Bild ab, als Bildvergleich gegen den Entwurf. Der Lauf prüft in bis zu vier Fenstern nebeneinander (eins je Kern,
  `FELDSPUR_GALLERY_WINDOWS=<Zahl>` stellt es ein). `FELDSPUR_GALLERY_ONLY=material-,project-` prüft nur die
  Zustände, deren Kennung so beginnt: beim Arbeiten an einem Raum reicht das, die CI prüft weiter alle.
- **Eingang für den Impeccable-Detektor**, der die gebauten Zustände einzeln ansieht (ab Stufe 1).

## Einen Zustand ergänzen

Ein Zustand ist ein Eintrag in `states.tsx`: Kennung, Gruppe, Titel und eine Funktion, die ihn zeichnet. Die
Zustände der Bausteine aus `ui` stehen in eigenen Dateien (`ui/ui-*.tsx`, Rahmen dafür in `stage/`). Wer einen
Baustein oder einen Zustand eines Raums baut, trägt ihn dort im selben PR ein. Was vom Hauptprozess käme, liefert
`createMockPlatform` mit Beispieldaten aus `fixtures/session-fixture.ts`; die Daten sind erfunden und bleiben klein und fest, damit
Bilder vergleichbar bleiben.

Zur Ausgabe gehören `export/export-room.tsx` (die Bildschirme `ordner*` und was der Entwurf nicht zeigt),
`export/export-ended.tsx` (wie eine Ausgabe enden kann), `export/export-stale.tsx` (was eine veraltete Ausgabe sonst noch
sagt), `project/project-export.tsx` (Vorgaben und „Alle Einsätze ausgeben“) und `preview/montage-overlay.tsx` (die Leisten des
Montagevideos); ihre Beispieldaten stehen in `export/export-fixture.ts`.

Setzt ein Zustand einen Bildschirm des Entwurfs um, nennt `design` ihn (`docs/redesign/entwurf/mock.html?s=<design>`).
Mit `FELDSPUR_DESIGN_COMPARE=<Ordner>` legt `vp run gallery` statt der Prüfung je solchem Zustand ein Bild „Entwurf |
Galerie“ ab (deutsch, hell, 1440 × 900). Wozu und was dabei zählt: AGENTS.md, „Entwurf umsetzen“.

Ist ein Zustand der Ladehinweis „Lädt …“ selbst, sagt er es mit `showsLoadingPlaceholder`: Der Prüflauf wartet dann
auf den Hinweis. In jedem anderen Zustand wartet er, bis der Hinweis weg ist, und meldet einen, der bleibt.

Einzeln aufrufen: `gallery.html?state=<Kennung>`, dazu `&lang=en` für Englisch. Hell oder dunkel folgt dem System.

## Was axe nicht sieht

Canvas-Flächen (die Zeitachse) und alles, was erst nach einer Handlung erscheint. Offene Dialoge, Menüs und
Fehlermeldungen brauchen deshalb je einen eigenen Zustand, der sie schon offen zeigt.

## Regeln

Die Galerie darf alle Module über ihre Türen einbinden, kein Modul bindet die Galerie ein. Ihre eigenen Texte
(Titel der Zustände) sind Entwicklertexte auf Englisch und stehen nicht im Katalog.
