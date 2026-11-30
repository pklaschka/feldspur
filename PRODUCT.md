# Product

<!-- impeccable:product-schema 1 -->

> Feldspur in einem Satz: Wer ins Feld geht, soll alles mitnehmen dürfen, was das Feld hergibt, ohne schon dort
> Angst vor der Auswertung zu haben.
>
> Diese Datei hält fest, was Feldspur ist, für wen und in welchem Ton. An ihr richten sich Oberfläche, Handbuch,
> Folien, Grafiken und alles Künftige aus. Wie Feldspur aussieht, steht in `DESIGN.md`.
> Stand 30.11.2026, zusammengestellt aus Handbuch, Oberfläche, Infografik-Leitfaden, Folien und Zuris
> Entscheidungen im Projekt.

## Platform

web

(Electron-Desktop-App für Windows, macOS und Linux. Dazu gehören als eigene Flächen: der ausgegebene Viewer als
einzelne HTML-Datei, das Handbuch als Website und PDF, das Tastenkürzel-Spickblatt, Folien, Handout und
Infografiken.)

## Users

**Die Forschende am Schreibtisch.** Ethnograf\*innen und andere qualitativ Forschende aus Kulturwissenschaft,
Europäischer Ethnologie und verwandten Fächern, die multimodal arbeiten: Feldtagebuch, Fotos, Ton, Video, oft auf
mehreren Geräten und manchmal zu mehreren. Besonders dort, wo sich das Feld nicht einfach aufschreiben lässt, etwa
in der Multi-Spezies-Ethnografie, wo ein Otter nichts in ein Mikrofon sagt und trotzdem alles zählt, was er tut.

Sie sitzt nach dem Feld tagelang in langen, konzentrierten Sitzungen am Laptop oder Monitor und wertet von Hand
aus: ansehen, anhören, mitschreiben, abtippen, später codieren. Sie ist fachlich versiert, aber keine Technikerin
und keine Cutterin. Ihre Arbeit ist nicht linear, sie springt zwischen Ordnen, Prüfen und Schreiben hin und her.
Was sie mitbringt, ist kein Datensatz, sondern ein Haufen, und die leise Sorge, sich mit diesem Haufen übernommen
zu haben.

**Die Lesenden.** Betreuende, Interpretationsgruppen, Seminare und Archive bekommen einen Ausgabeordner. Sie lesen
im Viewer, im Einsatztranskript oder in der LIESMICH und haben Feldspur selbst nie geöffnet.

## Product Purpose

Die Geschichte, aus der Feldspur kommt und die es jedes Mal neu erzählt, hat drei Teile.

**Im Feld.** Vier Forschungstage bei den Ottern im Zoo, September 2026, eine Seminararbeit in der
Multi-Spezies-Ethnografie. Danach liegen 708 Forschungsartefakte auf dem Tisch: 479 Videos, 30 Tonaufnahmen,
76 Fotos und 123 Tagebucheinträge auf 90 Seiten. Niemand hat sich zurückgehalten, und genau so soll es sein. Das
Feld gibt, was es gibt, und wer forscht, soll hinsehen, mitschneiden und notieren dürfen, statt schon vor Ort zu
rechnen, wie viel sich später noch auswerten lässt.

**Am Schreibtisch.** Alles trägt einen Zeitstempel, und trotzdem ist es ein Haufen. Jede Uhr geht anders, das
Tagebuch wurde oft erst nach dem Geschehen geschrieben, und kein vorhandenes Werkzeug legt einen ganzen Feldtag
aus vielen Geräten nebeneinander. Feldspur legt Video, Ton, Fotos, Feldtagebuch und Notizen eines Einsatzes anhand
ihrer Uhrzeiten auf eine gemeinsame Zeitachse. Aus dem Haufen wird eine Spur, der man folgen kann: Was geschah
wann, und was lief gleichzeitig?

**Danach.** Die Auswertung bleibt Handarbeit, und das ist kein Mangel, sondern die Methode. Feldspur macht große
Mengen von Hand auswertbar, es wertet nicht aus. Am Ende steht eine zitierfähige Quelle: ein Einsatztranskript
(.docx mit Zeitmarken für MAXQDA), ein Montagevideo und die Nachweise dazu (Begleitprotokoll, Prüfsummen, LIESMICH,
Metadaten). Codiert wird in MAXQDA oder einem vergleichbaren Programm, nicht in Feldspur.

Erfolg heißt: Jede Stelle liegt belegbar zur richtigen Uhrzeit, die Ausgabe lässt sich archivieren und mit einer
Montage-ID zitieren, und beim nächsten Feldaufenthalt hält sich niemand zurück.

## Positioning

Feldspur setzt vor dem Codieren an. QDA-Programme verknüpfen ein Transkript mit einer Mediendatei,
Annotationswerkzeuge untersuchen einzelne Aufnahmen sehr genau, Schnittprogramme kennen keine Feldnotizen. Einen
ganzen Feldtag aus vielen Geräten auf einer Achse gibt es dort nicht.

Drei Dinge unterscheiden Feldspur:

- **Die Zeit ist belegt, nicht behauptet.** Die Lage jeder Quelle wird nie gespeichert, sondern aus sichtbaren
  Zeitbelegen berechnet (Metadaten, Dateiname, Ansage, Anker, Handeingabe) und bleibt damit nachvollziehbar.
- **Feldspur zählt und misst, es deutet nicht.** Kein Urteil über Mengen, Qualität oder Bedeutung. Die Deutung
  gehört der forschenden Person.
- **Feldspur selbst bleibt KI-frei.** Keine automatische Transkription, kein Modell, kein Dienst. Wer ein fertiges
  automatisches Transkript mitbringt, kann es einlesen.

Feldspur ist Zuris eigenes Forschungswerkzeug und (noch) kein Produkt. Es entsteht offen (EUPL-1.2), ist zitierbar
archiviert und geht transparent damit um, dass es mit starker KI-Unterstützung gebaut wird.

## Operating Context

- Ein Projekt (`.feldspur`-Datei) enthält Einsätze. Ein Einsatz ist ein Feldtag an einem Ort und wird ein Dokument
  in MAXQDA.
- Originaldateien bleiben, wo sie sind, und werden nie verändert. Das Projekt merkt sich Pfad und Prüfsumme.
- Die Arbeit an einem Einsatz folgt einer Erzählung mit fünf Fragen: Was habe ich? Wann war was? Was steht und
  klingt darin? Wie fügt es sich zusammen? Was gebe ich weiter? Dahinter stehen: Material einsammeln und Geräten
  zuordnen, Uhren abgleichen, Tagebuch einordnen, Lagen prüfen und Widersprüche entscheiden, Aufnahmen
  mitschreiben, Tagebuch abtippen, Kontext führen, das Ergebnis in der Vorschau ansehen, ausgeben.
- Am Projekt: Übersicht über alle Einsätze, Kennwerte für den Methodenteil, Angaben zum Datensatz, alle Einsätze
  ausgeben, Suche, Sicherungen, Änderungsprotokoll.
- Lange Vorgänge (Einsammeln mit Prüfsummen, Tonspur-Analyse, Montagevideo) laufen im Hintergrund weiter.
- Gearbeitet wird am Schreibtisch, an 1080p bis 1440p, hell oder dunkel, über Stunden.

## Capabilities and Constraints

- Die Begriffe sind festgelegt (Handbuch, Anhang „Begriffe“): Einsatz (nicht „Feldtag“), Quelle, Gerät,
  Referenzuhr, Abweichung, Anker, Zeitbeleg, Widerspruch, Episode, Kontext, Notierzeit, Bezugszeitraum, Transkript,
  Einsatztranskript, Montagevideo, Montage-ID, Begleitprotokoll. Ein Begriff, ein Wort, überall.
- Tagebucheinträge erscheinen zu ihrer Notierzeit, auch wenn ihr Bezugszeitraum davor liegt.
- Fast alles lässt sich rückgängig machen. Deshalb fragt Feldspur vor dem Löschen meist nicht nach.
- Die Arbeit ist nie „zu 60 % fertig“. Kein Startbild, keine Fortschrittsleiste, die sich füllt (Zuri, 22.11.2026).
- Schwierige Formate (HEVC, HEIC, RAW und Ähnliches) werden dokumentiert, nicht gesondert unterstützt.
- Die Ausgabe beschreibt sich selbst und bleibt ohne Feldspur lesbar.
- Keine echten Forschungsdaten in Bildern, Tests, Entwürfen oder Beispielen. Beispiele sind erfunden.
- Vorgemerkt, noch nicht gebaut: Anonymisierung von Forschungsdaten, lokale Schnittstelle für eigene Werkzeuge
  (#187), Uhrentafel als Zeitbeleg (#129), Ortsspur mit Karte (#128).

## Brand Commitments

**Name und Zeichen.** „Feldspur“: die Spur, die im Feld entsteht und der man später folgt. App-Symbol und
Datei-Icon bleiben. Auf der Zeitachse hat jedes Gerät seine Spur. Das Wort trägt also Bild, Methode und Oberfläche
zugleich.

**Der Aufhänger.** Jede Erzählung über Feldspur beginnt bei den 708 Forschungsartefakten aus nur vier Tagen im Zoo.
Die Zahl wird nie nackt genannt, sondern als Menge spürbar gemacht: 708 Zeichen, Stapel, Haufen. Und sie wird
immer als kleine Forschung eingeordnet. Wenn schon eine Seminararbeit so viel hergibt, was dann erst ein großes
Projekt?

**Die zwei Sätze, auf die alles zuläuft.**

1. Sich im Feld nicht zurückhalten müssen, aus Angst, wie man das auswerten soll.
2. Händische qualitative Auswertung von großen Datenmengen.

Der erste ist das Versprechen, der zweite der Weg dorthin. Feldspur verspricht nie, Arbeit abzunehmen, sondern
sie möglich zu machen.

**Erzählerisch.** Feldspur erklärt sich als Geschichte, nicht als Funktionsliste: vom Haufen zur Spur zur Quelle.
Das gilt für die Oberfläche (jeder Bereich beantwortet eine Frage, Übergänge sind Sätze), für das Handbuch
(Zuri erzählt in der Ich-Form aus der eigenen Forschung) und für Vorträge. Erzählt wird in der Sprache des Fachs:
Feld, Einsatz, Feldtagebuch, Material, Quelle, Beleg, Transkript. Nicht in der Sprache von Software: keine
„Assets“, „Workflows“, „Pipelines“ oder „Daten-Uploads“.

**Ton.** Ruhig, genau, auf Augenhöhe. Die Oberfläche spricht in der Du-Form und auf Deutsch. Leitsatz für alles,
was Feldspur zurückmeldet: „Dinge rücken an ihren Platz in der Zeit: Gewissheit, nicht Jubel.“ Feldspur lobt
nicht, drängt nicht und bewertet weder Menge noch Fleiß. Es nimmt Material und Forschende ernst, auch das
Nicht-Menschliche im Material: ein Otter ist Akteur, kein Maskottchen.

**Wissenschaftlich redlich.** Offen, zitierbar, belegt. PURL für die Dokumentation, DOI für die Software, eine
Montage-ID für jede Ausgabe. Aussagen über andere Werkzeuge und über Literatur sind nachgewiesen.

## Evidence on Hand

- Die eigene Forschung als Ausgangsfall: „Mehr-als-menschliche Kommunikation – von (und mit?) Ottern im Kontext
  Zoo“, vier Tage, 708 Artefakte (Handbuch, Kapitel „Motivation“).
- Handbuch (`handbuch/`), mit Einordnung gegenüber QDA-Programmen, Annotation und Schnitt samt Literatur.
- Vortrag am Lehrstuhl für Europäische Ethnologie / Empirische Kulturwissenschaft der Uni Würzburg, 26.11.2026,
  Folien und Handout (Repo `feldspur-slides`).
- Infografik-Leitfaden und Graphical Abstract (Projektdateien, `feldspur-design/infografik`).
- Erfundene Beispieldaten in Tests und Handbuchbildern.

## Product Principles

1. **Nimm alles mit.** Menge ist kein Problem, das man im Feld löst. Feldspur ist dafür da, dass sie am
   Schreibtisch keines wird.
2. **Die Zeit ist das Ordnungsprinzip.** Alles hat seinen Platz auf der Zeitachse oder ist bewusst Kontext.
3. **Jede Lage ist belegt, jede Entscheidung nachvollziehbar.**
4. **Handarbeit wird leicht gemacht, nicht ersetzt.** Feldspur schlägt vor, die forschende Person entscheidet.
5. **Es muss sich erzählen lassen.** Was sich nicht in einem Satz der Geschichte unterbringen lässt, gehört nicht
   nach vorn.
6. **Die Ausgabe ist die Quelle.** Sie beschreibt sich selbst, lässt sich archivieren und zitieren.

## Accessibility & Inclusion

Vollständige Tastaturbedienung, Kontrast von mindestens 4,5:1 für Fließtext, helles und dunkles Erscheinungsbild
nach dem System, verstellbare Fenstergrößen, `prefers-reduced-motion`. Zustände nie nur über Farbe, sondern immer
auch über Form oder Wort. Gendern mit Sternchen (Ethnograf\*innen). Abstufungen in Grafiken nie von Beige nach
Braun, weil sich das wie eine Hautfarbenskala liest, sondern in der grünen Skala.
