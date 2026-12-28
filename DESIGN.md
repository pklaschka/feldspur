---
name: Feldspur
description: Multimediale Feldaufzeichnungen auf einer Zeitachse. Vom Haufen zur Spur zur Quelle.
colors:
  terrakotta: "#a4441f"
  terrakotta-auf: "#fffaf2"
  terrakotta-sanft: "#f3e1d3"
  salbei: "#e7ebe3"
  papier: "#fcfbf7"
  papier-2: "#f4f5ef"
  mulde: "#dfe4da"
  tinte: "#26241f"
  tinte-2: "#47443c"
  grau: "#5b5d53"
  linie: "#d7dccf"
  linie-2: "#bcc2b3"
  umbra: "#3a281d"
  umbra-tinte: "#f5ecdf"
  umbra-leise: "#c9b7a2"
  umbra-aktiv: "#5c3d2b"
  quelle-video: "#3b5d85"
  quelle-ton: "#44692f"
  quelle-foto: "#7e4877"
  quelle-tagebuch: "#8e5524"
  quelle-sonst: "#66675d"
  gut: "#44692f"
  achtung: "#8f5a07"
  achtung-sanft: "#f6e7c9"
  fehler: "#a3302f"
  grafik-terrakotta: "#a8452c"
  grafik-gruen: "#7f8f5a"
  grafik-creme: "#f3e6d1"
  grafik-sand: "#e8d6b8"
  grafik-papiergrund: "#fbf4e8"
  grafik-hilfslinie: "#e2d6c2"
  grafik-video: "#8c8577"
  grafik-foto: "#c49a6c"
  skala-1: "#eef1e4"
  skala-2: "#c9d1a6"
  skala-3: "#a4b080"
  skala-4: "#7f8f5a"
  skala-5: "#4f5a33"
typography:
  headline:
    fontFamily: "Source Serif 4 Variable, Charter, Georgia, serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.005em"
  title:
    fontFamily: "Source Sans 3 Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Source Sans 3 Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Source Sans 3 Variable, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  zeit:
    fontFamily: "Source Sans 3 Variable, system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    letterSpacing: "0.01em"
    fontFeature: "tnum"
  lesetext:
    fontFamily: "Source Serif 4, Charter, Georgia, serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  grafik-titel:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontWeight: 700
rounded:
  sm: "4px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.terrakotta}"
    textColor: "{colors.terrakotta-auf}"
    rounded: "{rounded.lg}"
    padding: "6px 14px"
  button-default:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.tinte}"
    rounded: "{rounded.lg}"
    padding: "6px 14px"
  button-default-hover:
    backgroundColor: "{colors.papier-2}"
  button-ghost-hover:
    backgroundColor: "{colors.mulde}"
    rounded: "{rounded.lg}"
  pill:
    backgroundColor: "{colors.mulde}"
    textColor: "{colors.tinte-2}"
    rounded: "{rounded.full}"
    padding: "0 8px"
  pill-akzent:
    backgroundColor: "{colors.terrakotta-sanft}"
    textColor: "{colors.terrakotta}"
    rounded: "{rounded.full}"
  panel:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.tinte}"
    rounded: "{rounded.xl}"
    padding: "16px 20px"
  eingabe:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.tinte}"
    rounded: "{rounded.lg}"
    padding: "4px 8px"
  leiste-eintrag-aktiv:
    backgroundColor: "{colors.umbra-aktiv}"
    textColor: "{colors.umbra-tinte}"
    rounded: "{rounded.lg}"
  hinweis:
    backgroundColor: "{colors.terrakotta-sanft}"
    textColor: "{colors.tinte}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
---

# Design System: Feldspur

## Overview

**Creative North Star: "Spuren lesen"**

Feldspur sieht aus wie der Schreibtisch nach dem Feld: Papier, Tinte, Erde. Auf salbeigrünem Grund liegen helle
Blätter, links hält eine dunkle Umbra-Leiste das Projekt zusammen, und ein einziges kräftiges Terrakotta zeigt,
wo es weitergeht. Alles andere tritt zurück, denn die Hauptsache ist das Material: Aufnahmen, Fotos,
Tagebuchseiten. Aus einem Haufen wird eine Spur, der man folgen kann. Dieses Bild trägt Name, Zeitachse (jedes
Gerät hat seine Spur) und Erzählung zugleich.

Das System spricht in zwei Stimmen aus demselben Mund. In der **Arbeitsfläche** (App und Viewer) ist es leise und
dicht: lange Sitzungen, viel Material, nichts soll rufen. In der **Erzählfläche** (Infografiken, Folien, Handout,
Vorschaubild) ist es kräftig und zeichnerisch: dicke Terrakotta-Linien, gestapelte Dateikarten, harte
Versatzschatten, Mengen zum Nachzählen. Dazwischen steht die **Lesefläche** (Handbuch): Serifenschrift auf Papier,
eine Spalte, erzählt in der Ich-Form. Wer eine neue Fläche gestaltet, entscheidet zuerst, welche der drei Stimmen
spricht.

Die Haltung dahinter: Gewissheit, nicht Jubel. Feldspur feiert nichts und drängt nicht. Wenn etwas an seinen Platz
in der Zeit rückt, wird es kurz salbeigrün und ist dann einfach da.

**Key Characteristics:**

- Warme Erdtöne auf Salbei und Papier, ein einziger kräftiger Akzent (Terrakotta).
- Zwei Schriften aus einer Familie: Source Sans 3 zum Arbeiten, Source Serif 4 zum Lesen und für Überschriften.
- Farbe zeigt Art und Zustand, nie Menge oder Wertung.
- Flach und ruhig in der App, zeichnerisch und kräftig in Grafiken.
- Das Material ist das Bild. Keine Schmuckillustrationen, keine Stockfotos, keine Maskottchen.
- Hell und dunkel sind gleichwertig und folgen dem System.

## Colors

Eine Palette aus Feld und Schreibtisch: Salbei, Papier, Tinte, Umbra, dazu Terrakotta als einzige laute Farbe.

### Primary

- **Terrakotta** (`terrakotta`): die Farbe des nächsten Schritts. Hauptknopf einer Ansicht, Links, Fokusrahmen,
  Textmarkierung, Schreibmarke. Auf dunklem Grund die helle Fassung (#e48f63).
- **Sanftes Terrakotta** (`terrakotta-sanft`): Fläche für Gewähltes und für Hinweise, nie für Text.
- **Grafik-Terrakotta** (`grafik-terrakotta`): die etwas rötere Fassung der Erzählfläche für Linien, Pfeile,
  Rahmen und eine Akzentfläche. Sie stammt aus Zuris Graphical Abstract. In der App steht sie nicht.

### Secondary

- **Feldspur-Grün** (`grafik-gruen`, in der App `gut`): Ergebnis, Ausgabe, „steht“. In der App die Farbe für
  „belegt“ und für das kurze Aufleuchten, wenn etwas an seinen Platz rückt.

### Tertiary

- **Quellenfarben der Arbeitsfläche** (`quelle-video`, `quelle-ton`, `quelle-foto`, `quelle-tagebuch`,
  `quelle-sonst`): Blau, Grün, Violett, Braun, Grau. Sie müssen sich auf der Zeitachse auf einen Blick
  unterscheiden und als Text auf Papier lesbar bleiben. Immer zusammen mit dem Symbol der Quellenart.
- **Quellenfarben der Erzählfläche** (`grafik-video`, `grafik-gruen`, `grafik-foto`, `grafik-terrakotta`):
  gedämpfte Erdtöne, weil kräftige Farben in Grafiken mit dem Terrakotta streiten.
- **Zustände**: `gut` (belegt), `achtung` (Lage unsicher, Widerspruch), `fehler` (kaputt, nicht lesbar).
- **Grüne Skala** (`skala-1` bis `skala-5`): die einzige Abstufung für „wenig bis viel“, nur in Grafiken.

### Neutral

- **Salbei** (`salbei`): Fenstergrund der App. **Mulde** (`mulde`) für Vertieftes.
- **Papier** (`papier`, `papier-2`): alle Flächen, auf denen gearbeitet und gelesen wird, auch der Grund des
  Handbuchs.
- **Tinte** (`tinte`, `tinte-2`) und **Grau** (`grau`): Schrift, Nebentext. Nie reines Schwarz.
- **Linie** (`linie`, `linie-2`): Rahmen und Trennlinien, salbeigetönt.
- **Umbra** (`umbra` mit `umbra-tinte`, `umbra-leise`, `umbra-aktiv`): die dunkle Leiste der App, Titelband des
  Handbuchs, Fußleisten in Grafiken.
- **Creme, Sand, Papiergrund, Hilfslinie** (`grafik-*`): der wärmere Grund der Erzählfläche.

In der App sind die Neutralfarben eine Helligkeitsleiter auf drei Farbtönen (Salbei, Papier, Umbra), die sanften
Flächen und die Zustände der Leiste werden aus ihrer vollen Farbe berechnet (`tokens.css`). Die Hex-Werte oben sind
die Markenfarben für Handbuch, Grafiken und Folien; die App trifft sie bis auf einen Farbabstand unter ΔE 1 (OKLab).

### Named Rules

**Die Ein-Akzent-Regel.** Terrakotta ist die einzige kräftige Farbe. Je Ansicht gibt es einen Hauptknopf in
Terrakotta, nicht zwei.

**Die Regel „Art und Zustand, nie Menge“.** In der App färbt Farbe, was etwas ist (Quellenart) und wie es um seine
Lage steht (belegt, unsicher, kaputt). Sie färbt nie, wie viel es ist und ob das gut ist. Feldspur zählt und
misst, es bewertet nicht.

**Die Grüne-Skala-Regel.** Abstufungen laufen in Grün, nie von Beige nach Braun. Eine solche Skala liest sich wie
eine Hautfarbenskala.

**Die Farbe-nie-allein-Regel.** Jeder Zustand hat neben der Farbe eine Form oder ein Wort (Punkt, Zeichen,
Schraffur, „Lage unsicher“).

## Typography

**Display Font:** Source Serif 4 (mit Charter, Georgia)
**Body Font:** Source Sans 3 (mit system-ui)
**Label/Mono Font:** keine eigene. Uhrzeiten und Kurzzeichen stehen in Source Sans 3 mit gleich breiten Ziffern.

**Character:** Eine Familie, zwei Rollen. Die Serifenschrift ist die Stimme, die erzählt und überschreibt, die
Serifenlose die Hand, die arbeitet. Zusammen wirkt das wie ein sorgfältig gesetztes Arbeitsheft, nicht wie eine
Software-Oberfläche.

### Hierarchy

Die App kennt sieben Schriftgrößen und keine dazwischen: 12, 13, 14,5, 16, 18,5, 22 und 30 px (nur die Zeile auf
der Startseite). Sie folgen zwei Verhältnissen ab der Grundgröße 14,5 px, auf halbe Pixel gerundet: Text und
Beschriftungen in kleinen Schritten (×1,1), Überschriften in großen (×1,375); der Titel eines Dialogs steht einen
halben großen Schritt (×√1,375) über dem Title. Sie stehen als Variablen `--text-*` in `apps/desktop/src/renderer/styles/tokens.css`, wie alle Werte
dieses Dokuments; die Oberfläche schreibt ihr Aussehen in CSS Modules und nimmt die Werte von dort.

- **Headline** (Source Serif 4, 600, 22 px, eng): Überschrift einer Ansicht. Alle Überschriften in der App in
  Serif, ausgeglichen umbrochen.
- **Title** (Source Sans 3, 600, 16 px): Abschnittsüberschrift innerhalb einer Ansicht.
- **Dialogtitel** (600, 18,5 px): Überschrift eines Dialogs; hebt ihn wie im Entwurf vom Blatt darunter ab.
- **Body** (Source Sans 3, 400, 14,5px, Zeilenhöhe 1,5): Grundschrift der App. Erklärtext höchstens 68 Zeichen
  breit.
- **Label** (Source Sans 3, 13 px; Etiketten 12 px): Nebentext, kleine Knöpfe, Legenden. Nie kleiner als 11px.
- **Zeit** (Source Sans 3, Tabellenziffern): Uhrzeiten, Dauern, Kurzzeichen wie `V-03`, Montage-ID.
- **Lesetext** (Source Serif 4, 17px, Zeilenhöhe 1,6, 68 Zeichen): Fließtext des Handbuchs. Bedienelemente und
  Tasten darin in Source Sans 3.
- **Grafik-Titel** (Source Sans 3 Bold Italic, große Einzelwörter auch Black Italic): Titel in Infografiken und
  auf Folien. Beschriftungen Bold aufrecht, Nebentext Semibold oder Regular. Zitate aus dem Feld in Source Serif 4
  Italic.

### Named Rules

**Die Kursiv-Regel.** Kursiv sind nur Titel, das Wort „Feldspur“ und Zitate. Beschriftungen stehen aufrecht.

**Die Keine-Maschinenschrift-Regel.** Zeiten und Kennungen bekommen gleich breite Ziffern, aber keine
Festbreitenschrift. Feldspur ist ein Forschungswerkzeug, kein Terminal.

## Layout

**Arbeitsfläche.** Links die Umbra-Leiste mit Projekt und Einsätzen, rechts die Arbeit auf Salbei, darin
Papierflächen. Je Ansicht eine Aufgabe und eine Frage, die sie beantwortet. Die Zeitachse ist das Rückgrat: Zeit
läuft waagrecht, jedes Gerät hat seine Spur. Abstände im 4-px-Raster (meist 8, 16, 20), Flächen mit 16 auf 20 px
Polster. Zielgrößen 1080p und 1440p, kleinere Fenster brechen um, statt zu zerbrechen.

**Lesefläche.** Eine Spalte mit höchstens 68 Zeichen, Bilder dürfen breiter werden.

**Erzählfläche.** Alle Maße sind Vielfache einer Einheit E = 0,75 % der Bildbreite (12 px bei 1600 px): Linie
½ E, Versatz 1 E, Abstände 2, 4 und 8 E, Schrift 2, 4 und 6 E. Mehr Stufen gibt es nicht.

## Elevation & Depth

Die App ist flach. Tiefe entsteht durch Ton: Salbei unten, Papier darauf, Mulde darunter. Schatten sind leise und
nur dazu da, eine Fläche vom Grund zu lösen.

### Shadow Vocabulary

- **Hauch** (`0 1px 2px` mit 6 % Deckkraft): Knöpfe, Schalter.
- **Blatt** (`0 1px 3px` mit 8 % und `0 1px 2px` mit 5 %): Papierflächen.
- **Schwebend** (`0 10px 30px -8px` mit 22 % und `0 4px 10px -4px` mit 12 %): Menüs, Dialoge, Tooltips.
- **Versatzschatten** (`6px 6px 0`, hart, nie weichgezeichnet): das Zeichen der Erzählfläche für „Ergebnis“ und
  für den gerade erklärten Schritt. In Grafiken eine Creme-Karte 1 E versetzt.

### Named Rules

**Die Versatzschatten-Regel.** Der harte Versatzschatten trägt die Identität und markiert, worauf es ankommt. Er
liegt nie auf jeder Karte. In der App steht er an genau einer Stelle: auf dem Beleg nach einer frischen Ausgabe,
in Grün.

## Shapes

Sanft gerundet, nie verspielt: Bedienelemente 8 px, Papierflächen 12 px, Listenzeilen 4 px, Etiketten und Symbole
der Quellenarten rund. Rahmen sind 1 px in salbeigetönter Linie. Stille und Zwischenzeiten sind schräg
schraffiert. In der Erzählfläche gilt eine einzige kräftige Strichstärke (½ E, also 6 px bei 1600 px), Radius 4 px
für Karten und 2 E für große Blöcke, und Pfeile sind ein Pfad mit offener Spitze und runden Enden.

Icons sind Linienzeichnungen mit runden Enden, dieselben in App und Grafik. Jede Quellenart hat ihr Zeichen
(Video, Ton, Foto, Tagebuch). Das Fähnchen aus dem App-Symbol markiert, wo man gerade steht.

## Components

### Buttons

Ruhig und eindeutig: ein Hauptknopf sagt, wie es weitergeht, alles andere tritt zurück.

- **Shape:** sanft gerundet (8 px), Polster 6 auf 14 px, klein 2 auf 10 px.
- **Primary:** Terrakotta mit heller Schrift, halbfett. Der Hauptschritt einer Ansicht, gern als Satz („Alles da?
  Weiter zur Zeitachse“).
- **Default:** Papier mit Rand in Linie, Hauch-Schatten. Gewählt: Terrakotta-Rand auf sanftem Terrakotta.
- **Ghost / Link:** ohne Rand für Symbole und Nebenwege, als Link in Terrakotta mit Unterstreichung beim
  Überfahren.
- **Hover / Focus:** Primary wird etwas heller, Default wechselt auf Papier 2. Fokus immer als 2-px-Rahmen in
  Terrakotta. Gesperrt: 40 % Deckkraft.

### Chips

- **Etikett:** rund, 12 px, für Zählungen und Zustände („3 zu prüfen“). Töne: schlicht (Mulde), Akzent (sanftes
  Terrakotta), Achtung, Gut.
- **Filter:** rund, 13 px, sanfter Grund und feiner Rand im selben Ton (75 % der vollen Farbe), bei einem Filter nach
  Quellenart mit ihrem Zeichen davor. Der Rand trägt den Umriss (mindestens 3:1), nicht der Grund: Die sanften Flächen
  sind fast so hell wie Salbei. Farbige Schrift haben nur Filter nach einem Zustand („ohne Uhrzeit“). Gewählt: Tinte
  mit heller, halbfetter Schrift.
- **Quellenzeichen:** rundes Symbol der Quellenart in ihrer Farbe auf 14 % derselben Farbe, 22 oder 26 px.

### Cards / Containers

- **Corner Style:** 12 px.
- **Background:** Papier auf Salbei, Erklärkästen auf Papier 2.
- **Shadow Strategy:** Blatt. Keine Karte in der Karte.
- **Border:** 1 px Linie.
- **Internal Padding:** 16 auf 20 px.

### Inputs / Fields

- **Style:** Papier mit Rand in Linie 2, 8 px Radius, Polster 4 auf 8 px. Platzhalter in Grau.
- **Focus:** 2-px-Rahmen in Terrakotta, Schreibmarke in Terrakotta, markierter Text in vollem Terrakotta.
- **Auswahl:** zusammenhängende Knopfreihe, gewählter Teil auf sanftem Terrakotta. Schalter in Terrakotta.

### Navigation

Die Umbra-Leiste: dunkel, warm, mit heller Schrift. Der aktive Eintrag liegt auf hellerem Umbra und ist halbfett,
beim Überfahren hellt die Zeile leicht auf. Unten die Fußzeile mit dem, was im Hintergrund läuft.

### Zeitachse (Signaturbaustein)

Zeit läuft waagrecht, jedes Gerät hat eine Spur, jede Quelle einen Balken in der Farbe ihrer Art. Lage und Zustand
sind ablesbar: belegt, zu prüfen, Widerspruch. Stille ist schraffiert. Das Fähnchen zeigt, wo man gerade steht. Tagebucheinträge stehen bei
ihrer Notierzeit.

### Beleg (Signaturbaustein)

Die Karte nach einer frischen Ausgabe trägt als einzige in der App den harten Versatzschatten in Grün. Sie sagt:
Das steht jetzt.

### Rückmeldung

Was an seinen Platz rückt, liegt kurz salbeigrün hinterlegt und klingt in etwa einer Sekunde aus. Keine Häkchen,
die hüpfen, kein Konfetti. Mit `prefers-reduced-motion` bleibt nur das Wort („Gespeichert“).

### Bausteine der Erzählfläche

Dateikarten (weiß, Terrakotta-Rand, gern gestapelt), Pfeile als ein Pfad, Skalen in Grün, Zeitachse als Band.
Vorlagen liegen im Infografik-Kit (`bausteine.svg`, D2-Thema).

## Do's and Don'ts

### Do:

- **Do** mit dem Material beginnen: Bildschirmausschnitte, Dateikarten, Tagebuchseiten und Zeitachsen sind die
  Bilder von Feldspur.
- **Do** Mengen in Grafiken spürbar machen: 708 zählbare Zeichen, Stapel, Haufen, statt nur der Zahl.
- **Do** je Ansicht eine Aufgabe zeigen und ihr einen Leitsatz geben.
- **Do** Terrakotta für genau einen nächsten Schritt je Ansicht aufheben.
- **Do** Zustände mit Farbe und Form oder Wort zeigen.
- **Do** hell und dunkel gleich sorgfältig gestalten.
- **Do** in Grafiken eine Strichstärke und das E-Raster halten.
- **Do** für Bilder und Beispiele erfundene Daten verwenden.

### Don't:

- **Don't** Farbe für Mengen oder Wertungen in der App verwenden.
- **Don't** eine Fortschrittsleiste zeigen, die sich füllt, und kein Startbild.
- **Don't** Erfolg feiern: kein Konfetti, keine Ausrufezeichen, kein Lob. Gewissheit, nicht Jubel.
- **Don't** den Versatzschatten auf jede Karte legen oder weichzeichnen.
- **Don't** Haarlinien, Grau in Grau oder mehrere Strichstärken in Grafiken.
- **Don't** knallige Signalfarben in Grafiken und keine Beige-bis-Braun-Skala.
- **Don't** alles kursiv setzen und keine Festbreitenschrift für Zeiten.
- **Don't** Stockfotos, Schmuckillustrationen oder niedliche Tiere als Dekoration. Der Otter ist Akteur der
  Forschung, kein Maskottchen.
- **Don't** Uni-Farben und Inclusive Sans UW außerhalb des Uni-Kontexts verwenden (Folien, Poster mit Uni-Logo).
- **Don't** echte Forschungsdaten in Bildern zeigen.
