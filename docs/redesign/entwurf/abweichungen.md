# Wo die App bewusst vom Entwurf abweicht

Stand 27.12.2026, nach dem Abgleich von Entwurf und App in Stufe 8.5. Zuri ist dafür jede bekannte Abweichung einzeln
durchgegangen. **Was hier steht, gilt so, wie es in der App ist:** Die Attrappe zeigt an diesen Stellen den älteren Stand
und wird dort nicht nachgezeichnet. Alles, was hier fehlt, folgt der Attrappe.

Die Zahl vor jedem Eintrag ist seine Nummer in der Bestandsliste. Der Name in Klammern hinter einem Bildschirm ist der
für `mock.html?s=…`. Weicht die App künftig an einer weiteren Stelle bewusst ab, kommt der Eintrag im selben PR hierher.

**Große Ansicht für Bilder und Videos (382):** Dafür gibt es keinen Bildschirm in der Attrappe. Es gilt die große Ansicht
der Zeitachse („Groß ansehen“): eingepasst ins Fenster, vergrößern mit der Lupe (Taste L), ‹ und › durch alle Bilder einer
Seite, eines Stapels oder eines PDF. Im Raum „Material“ steht sie im Menü jedes Fotos, Scans und Videos (Taste F), auch
wenn das Original fehlt oder nicht lesbar ist: Dann sagt sie das selbst. Solange sie offen ist, hat das Fenster hinter
der Seite die Farbe der dunklen Bühne, damit beim Ändern der Größe am Rand nichts hell aufblitzt.

**„Im Finder zeigen“ an jeder Datei (#423):** Der Entwurf zeichnet es nirgends. Die App zeigt jede Datei, die sie nennt, auf
Wunsch im Dateimanager des Systems (Windows „Im Explorer zeigen“, Linux „Im Dateimanager zeigen“). Als Eintrag im
Projektmenü und im Menü „Datei“ („Projektdatei im Finder zeigen“), im Menü einer Datei in „Material“ und unter „⋯“ in der
Seitenleiste der Zeitachse. Als Link unter „Ort“ in den Details einer Datei. Als Knopf mit Ordnerzeichen am Ende der
Zeile in „Zuletzt geöffnet“ (nicht, wenn die Datei fehlt), „Sicherungen“ und der Ordnertabelle von „Originaldateien“, im
Kopf von Aufnahme, Foto und Kontext und unter dem Scan in „Transkription“ und neben dem Kreuz der großen Ansicht. Als
Knopf mit Text bei einer veränderten Datei in „Originaldateien“, nach dem Speichern des Feldkalenders und wenn eine Datei
die Ausgabe aufhält (361). Gibt es die Datei nicht mehr, sagt eine Meldung, wo sie lag. Ein Knopf mit Text, der einen
ganzen Ordner zeigt (Sicherungen, Ausgabe), heißt weiter „Ordner zeigen“.

## Start und Übersicht

### Start (`start`)

- **4 · „Zuletzt geöffnet“: Pfad in eigener Zeile.** Entwurf: Je Projekt zwei Zeilen: Name mit Pfad daneben, darunter „zuletzt: …“. Kopfzeile der Liste klein in Großbuchstaben. App: Drei Zeilen: Name, Pfad, „zuletzt: …“. Überschrift „Zuletzt geöffnet“ in der Titelschrift.
- **5 · Kreuz zum Entfernen und „Datei nicht gefunden“.** Entwurf: Zeilen ohne Bedienelement, kein verschwundenes Projekt. App: Jede Zeile hat rechts ein Kreuz, das sie aus der Liste nimmt. Ein Projekt, dessen Datei fehlt, steht grau mit „Datei nicht gefunden“ da.
- **7 · „Handbuch im Browser öffnen“ statt „Handbuch“.** Entwurf: Link „Handbuch“. App: Link „Handbuch im Browser öffnen“.

### Übersicht (`uebersicht`)

- **9 · Zeichenerklärung des Feldkalenders unter der Kopfzeile.** Entwurf: Zeichenerklärung des Feldkalenders steht in der Kopfzeile. App: Sie steht am Fuß der Karte unter dem Kalender und nennt dazu das Tagebuch.
- **11 · Suche hinter Rückgängig/Wiederholen.** Entwurf: Kopfleiste der Übersicht: Suche vor Rückgängig. App: Überall Rückgängig vor Suche.
- **12 · Zeile „Im Feld dabei“ unter den Kennwerten.** Entwurf: nicht gezeichnet. App: Unter der Eingangstabelle steht „Im Feld dabei: 14.09.: TA, TB“, sobald jemand eingetragen ist.
- **15 · Erklärsatz unter dem Titel statt daneben.** Entwurf: „Ein Klick in eine Spur öffnet den Einsatz an dieser Uhrzeit.“ steht neben „Feldkalender“ in der Kopfzeile. App: Der Satz steht unter dem Titel; unter dem Kalender zusätzlich „Einsätze mit Häkchen gehen in Kennwerte und Grafik ein.“

### Neuer Einsatz (`neu`)

- **„Datum aus dem Material“ statt eines Tages** (Testrunde vom 27.12.2026). Entwurf: nicht gezeichnet. App: Solange keine Datei sagt, welcher Tag es war, steht dort „Datum aus dem Material“, auch wenn an Aufnahmen schon Uhrzeiten eingetippt sind: Eine Uhrzeit nennt keinen Tag. Kommt der Tag aus einer Datei oder von Hand, ziehen die Uhrzeiten auf ihn mit. Ausgeben lässt sich der Einsatz erst mit Datum; der Raum „Ausgabe“ führt dafür zu den Einsatzdaten.
- **19 · Kopf des Einsatzes an der Grundlinie.** Entwurf: Kopf des Einsatzes mittig ausgerichtet. App: An der Grundlinie ausgerichtet.
- **20 · Kopf zeigt schon alle Knöpfe.** Entwurf: Im neuen Einsatz stehen im Kopf nur Namensfeld, Datum, Ort, Erklärsatz, Suche und Hilfe. App: Dazu „Nichts offen“, Rückgängig und Wiederholen und „Weiter zur Zeitachse“; das Namensfeld ist deutlich schmaler. Dasselbe gilt für das leere Material eines bestehenden Einsatzes.
- **22 · „einsammeln…“ statt „wählen…“.** Entwurf: Knöpfe „Dateien wählen…“ und „Ordner wählen…“; Satz „Feldspur kopiert und verändert nichts.“ App: „Dateien einsammeln…“ und „Ordner einsammeln…“; Satz „Feldspur liest die Dateien nur und lässt sie, wo sie sind.“

### Einsatzdaten (`einsatzdaten`)

- **26 · Zeitzone als „Europe/Berlin · UTC+2“.** Entwurf: „Europe/Berlin · MESZ, 2 Std. vor UTC“. App: „Europe/Berlin · UTC+2“. „UTC+2“ statt „vor UTC“, das klänge nach früher als UTC. Das Kürzel „MESZ“ darf dazu.

### Suche (`suche`)

- **28 · Suche: Kürzel der sprechenden Person im Treffer.** Entwurf: Treffer zeigen Kurzzeichen, Uhrzeit und Text. App: Dazu das Kürzel der Person („B2“); die Gruppen nennen das Datum mit Jahr; der Hinweis zur Uhrzeit steht rechts unten. Dazu wechselt Tab im Suchfeld zwischen „Dieser Einsatz“ und „Alle Einsätze“.

### Hilfe-Menü (`hilfe-menue`)

- **29 · „Prüfsummen einer Ausgabe prüfen…“ in den Menüs.** Entwurf: nicht gezeichnet. App: Steht im Hilfe-Menü und im Menü „Datei“.
- **31 · „Wie funktioniert das?“ fehlt im Hilfe-Menü.** Entwurf: Eintrag „Wie funktioniert das?“ mit dem Zusatz „Erklärung am Ort“. App: Fehlt im Menü. In der Zeitachse steht „Wie funktioniert das?“ als Link im Arbeitsbereich.

### Alle Tasten (`tasten`)

- **33 · „Einfach lostippen“ im Tastenblatt.** Entwurf: nicht gezeichnet. App: Zeile ohne Taste am Ende der Tasten des Raums.
- **Gruppen im Tastenblatt (#422, ohne Nummer).** Entwurf: 760 px breit, Gruppennamen in Großbuchstaben, Zeilen ohne Linie, flache Tasten. App: breiter, damit weniger Zeilen umbrechen; Gruppennamen in der Serifenschrift, feine Linien zwischen den Zeilen, Tasten in Tinte mit Unterkante; in schmalen Fenstern steht „Überall“ unter den Tasten des Raums. Der Dialog „Tastenkürzel“ der HTML-Datei sieht ebenso aus.
- **„oder“ und Komma zwischen Tasten (Zuri, 27.12.2026, ohne Nummer).** Entwurf: Tasten stehen ohne Wort nebeneinander. App: „F8 oder F3“ bei Tasten, die dasselbe tun, „Strg Z, Strg Umschalt Z“ bei verschiedenen Befehlen einer Zeile. Grund: Nebeneinander sahen sie aus wie eine Kombination.

### Zeichenerklärung (`zeichenerklaerung`)

- **37 · Zeichenerklärung nennt „Laute Stelle“.** Entwurf: Zeichenerklärung nennt die laute Stelle nicht. App: Eigener Eintrag „Laute Stelle“. Grund: Der Strich ist anklickbar und sonst nirgends erklärt.
- **38 · „Abspielmarke“ statt „Abspielstelle“.** Entwurf: „Abspielstelle“. App: „Abspielmarke“. Grund: Wort aus dem Glossar (#387).

### Feldspur zitieren (`zitieren`)

- **40 · Zitat nennt den ganzen Titel.** Entwurf: Das Zitat lautet „Klaschka, Zuri Nimca (2026). Feldspur (Version 0.6.0) [Software]. Zenodo.“ mit DOI. App: Das Zitat nennt den ganzen Titel mit Untertitel und „Klaschka, Z. N.“, wie es in der Zitierdatei steht. Aufbau und Knöpfe des Dialogs sind wie im Entwurf.

### Nicht gespeichert (`speichern-fehler`)

- **42 · Band „Nicht gespeichert“ nur mit „Erneut versuchen“.** Entwurf: Band sagt „stehen nur in diesem Fenster“ und bietet „Kopie speichern unter…“ und „Jetzt sichern“. App: Band nennt die nicht gespeicherte Änderung und den Grund; nur „Erneut versuchen“, danach grün „Wieder gespeichert.“ Grund: Die App schreibt jede Änderung sofort in die Datei und hält nichts vor.

## Projekt und Datensatz

### Angaben zum Datensatz (`projekt`)

- **44 · Abschnitt „Später“ fehlt.** Entwurf: Abschnitt „Später“ mit „Schutz und Pseudonyme“ und „Eigene Werkzeuge anschließen“. App: Der Abschnitt fehlt. Kommt, sobald es die Funktionen dahinter gibt (#436, #187).
- **46 · Feld „Rolle“ bei Mitwirkenden.** Entwurf: nicht gezeichnet. App: Freiwilliges Feld „Rolle“ zwischen Name und ORCID iD; Urheber*innen haben es nicht.
- **48 · Hilfetext unter jedem Feld.** Entwurf: Felder ohne Hilfetext; Abschnitte klein in Großbuchstaben („INHALT“, „PERSONEN“, „NUTZUNG“). App: Unter jedem Feld ein Satz; Abschnitte in der Titelschrift. Die Seite wird dadurch gut doppelt so lang.
- **49 · „Gehört zu“ steht unter „Inhalt“.** Entwurf: „Gehört zu“ ist das letzte Feld unter „Nutzung“. App: Steht unter „Inhalt“ nach den Schlagworten.
- **50 · Sieben Lizenzvorschläge statt drei.** Entwurf: Drei Vorschläge: CC BY 4.0, CC BY-NC-ND 4.0, Alle Rechte vorbehalten. App: Sieben, dazu CC BY-SA, CC BY-NC, CC BY-NC-SA und CC0.
- **51 · Suche im Kopf von „Projekt und Datensatz“.** Entwurf: Im Kopf nur Rückgängig, Wiederholen und Hilfe. App: Dazu das Feld „In allen Einsätzen suchen“.

### Forschende (`projekt-forschende`)

- **52 · Link „Gerät zuordnen“ fehlt.** Entwurf: Bei einer Person ohne Gerät steht „kein Gerät zugeordnet“ und der Link „Gerät zuordnen“. App: Nur „kein Gerät zugeordnet“. Zuordnen geht im Raum „Material“.

### Vorgaben für die Ausgabe (`projekt-vorgaben`)

- **54 · Montagevideo abwählbar.** Entwurf: Montagevideo fest an. App: Wählbar, überall dieselbe Einstellung; ist es aus, steht am Viewer „Der Viewer braucht das Montagevideo.“ Grund: Frage 3, Empfehlung A.
- **55 · Schalter „Ton aller Geräte mischen“.** Entwurf: nicht gezeichnet. App: Zusätzlicher Schalter.

### Sicherungen (`projekt-sicherungen`)

- **57 · Zeile „Zuletzt automatisch gesichert“.** Entwurf: nicht gezeichnet. App: In der Karte „So sichert Feldspur“ steht, wann zuletzt automatisch gesichert wurde.

### Sicherung als Kopie (`projekt-sicherung-kopie`)

- **58 · Kopie einer Sicherung ersetzt das offene Projekt.** Entwurf: Kopie einer Sicherung öffnet in einem eigenen Fenster. App: Sie ersetzt das offene Projekt. Grund: Die App kennt genau ein offenes Projekt.

### Änderungsprotokoll (`projekt-protokoll`)

- **59 · Änderungsprotokoll: Spalte „Was“ nennt den Schritt.** Entwurf: Spalte „Was“ zeigt „Bereich · Objekt“. App: Sie zeigt den Namen des Schritts. Grund: Der Schritt ist, was gespeichert ist.
- **60 · Änderungsprotokoll in Schritten zu 100.** Entwurf: nicht gezeichnet. App: Je Schritt 100 Änderungen, dann „Weitere Änderungen zeigen (noch N)“.
- **61 · Feldname „Importierte Zeile noch nicht gelesen“.** Entwurf: Konzept 3.1: „Importierte Zeile gelesen“. App: „Importierte Zeile noch nicht gelesen“. Grund: Das Feld ist wahr, solange ungelesen; sonst stünde beim Lesen „gelesen: 1 → 0“.
- **62 · Änderungen zum Aufklappen.** Entwurf: Je Änderung eine Zeile mit einem Satz („Vorschlag übernommen: geht 0:12 vor“). App: Spalte „Änderung“ zeigt „1 Änderung“ zum Aufklappen, darin Feld für Feld die Werte vorher und nachher. Das Aussehen der Tabelle ist Thema der Politur.

### Alle Einsätze ausgeben (`alle-ausgeben`)

- **64 · Ergebnis-Dialog von „Alle Einsätze ausgeben“.** Entwurf: nicht gezeichnet. App: Ergebnis-Dialog und Meldung auf anderen Seiten; „Trotzdem ausgeben“ je Zeile, „Erneut ausgeben“ im Fuß, „Ausgabeordner ändern…“.
- **65 · Summe ohne Größe.** Entwurf: Summe mit Größe. App: Ohne Montagevideo und Originale fehlt die Größe („1 Einsatz, etwa 30 Sek.“). Grund: Vorher stand dort „etwa 0 kB“.
- **66 · Leerer Einsatz nennt seinen Grund.** Entwurf: „noch kein Material“. App: Nennt den Grund (kein Material, nichts hat eine Uhrzeit, nur Kontext, nichts gehört zu einer Episode).
- **67 · Fremde Gesamtausgabe im Ordner.** Entwurf: nicht gezeichnet. App: „Alle Einsätze ausgeben“ lehnt ab und verändert nichts; ein einzelner Einsatz geht weiter.
- **68 · Satz zum Löschen in „Alle Einsätze ausgeben“.** Entwurf: nicht gezeichnet. App: „Aus den Ordnern der Einsätze löscht Feldspur die Dateien, die in den Vorgaben kein Häkchen mehr haben (2,1 GB).“; Zeile „löscht 2,1 GB an Dateien ohne Häkchen“.
- **69 · „Einsätze ausgeben“ gesperrt ohne Ordner.** Entwurf: nicht gezeichnet. App: Fehlt der Ausgabeordner oder ist er schreibgeschützt, ist der Knopf gesperrt; ist keiner gewählt, fragt er danach.

## Material

### Material (`material`)

- **74 · Bild mit Einträgen nicht als weiteres Bild.** Entwurf: nicht gezeichnet. App: Ein Bild mit umrahmten Einträgen lässt sich nicht als weiteres Bild an eine Seite hängen.
- **76 · Dritter Knopf „Ordner einsammeln…“.** Entwurf: Werkzeugleiste mit „Originale prüfen“ und „+ Dateien wählen…“. App: Drei Knöpfe: „Originale prüfen“, „Ordner einsammeln…“, „Dateien einsammeln…“.

- **Filter nach Art mit Zeichen in der Farbe der Art** (Testrunde vom 27.12.2026). Entwurf: Nur „ohne Uhrzeit“ und „Original fehlt“ sind farbig, „Video“, „Ton“, „Fotos“ und „Tagebuch“ grau ohne Zeichen. App: Vor dem Wort steht das Zeichen der Art in ihrer Farbe, und der Grund ist sanft in dieser Farbe getönt (`--kind-…-soft`), wie auf den Karten der Geräte und auf der Achse. Um jeden Filter liegt ein feiner Rand im selben Ton, denn der sanfte Grund ist fast so hell wie der Raumgrund und verschwämme mit ihm, am stärksten das Grün von „Ton“ (Testrunde 3 vom 27.12.2026). Der Rand gilt für alle Filterreihen, auch in „Entscheiden“ und im Änderungsprotokoll, dort in Grau. „Weiteres“ bleibt grau. Damit „ohne Uhrzeit“ und „Original fehlt“ weiter auffallen, ist nur bei ihnen auch die Schrift farbig; der gewählte Filter ist wie bisher dunkel.
- **Aufnahmen aneinanderhängen** (#410). Ergänzung ohne Entwurf. App: Sind in der Auswahlleiste mindestens zwei Aufnahmen einer Art von einem Gerät gewählt, steht dort „Aneinanderhängen“: Jede setzt danach die davor fort. Sind sie schon eine Kette, steht dort „Voneinander lösen“. Feldspur verknüpft von selbst nur noch GoPro-Kapitel.
- **Details einer Datei** (Testrunde vom 27.12.2026). Ergänzung ohne Entwurf. App: Das Kurzzeichen in der Zeile und „Details…“ im Menü „⋯“ öffnen einen Dialog mit Name, Art, Gerät, Länge, Auflösung, Datum und Uhrzeit samt Zeitbelegen, Verknüpfungen und Original. „Lage“ und „Zeitbelege“ sind dieselben Bausteine wie in der Seitenleiste der Datei auf der Zeitachse (`zeitachse-datei`).

### Material, leer (`leer`)

- **77 · Arbeitsbereich auch im leeren Einsatz.** Entwurf: nicht gezeichnet. App: Unter „Noch liegt nichts auf der Zeitachse.“ steht der Arbeitsbereich mit den drei Aufgaben; „+ Eintrag ohne Scan“ sofort erreichbar.
- **78 · „Uhren“ ohne Gerät: Satz statt Tabelle.** Entwurf: nicht gezeichnet. App: Der Satz der Aufgabe sagt, dass noch kein Gerät da ist, die Tabelle fehlt; „Die Zeitachse steht.“ erscheint nicht.
- **79 · Arbeitsbereich bei jeder leeren Achse.** Entwurf: nicht gezeichnet. App: Gilt auch, wenn Dateien da sind, aber keine eine Uhrzeit hat.

### Menü des Geräts (`material-menue`)

- **80 · Gerätemenü mit zwei weiteren Einträgen.** Entwurf: Sieben Einträge; hinter „Zeitzone der Geräteuhr…“ steht der Wert („MESZ“). App: Dazu „Als Referenzuhr nehmen“ und „Bestätigung entfernen (1 Datei)“. Der Wert der Zeitzone fehlt.

### Einsammeln läuft (`material-import`)

- **84 · Band beim Einsammeln zweizeilig.** Entwurf: Eine Zeile: „Feldspur sammelt 5 neue Dateien ein. 3 von 5 · gerade … · Art, Länge, Uhrzeit, Prüfsumme“. App: Zwei Zeilen, dazu die gelesene Menge („1,8 GB von 3 GB“) und der Satz, dass erst am Ende alles auf einmal in den Einsatz kommt. Die Knöpfe zum Einsammeln sind solange gesperrt.

### Uhrzeit eintragen (`uhrzeit-eintragen`)

- **85 · „Uhrzeit eintragen“ bei „Keine der beiden“.** Entwurf: Hauptknopf heißt „Entscheidung festhalten“; Fall nicht gezeigt. App: Bei „Keine der beiden“ heißt er „Uhrzeit eintragen“ und öffnet den Dialog. Grund: Entwurf zeigt den Fall nicht.
- **„Schon eingetragen“ mit „Löschen“** (Testrunde vom 27.12.2026). Entwurf: nicht gezeichnet. App: Hat die Datei schon eingetragene Uhrzeiten, stehen sie über dem Feld, jede mit „Löschen“. Das wirkt sofort, schließt den Dialog und lässt sich rückgängig machen.

## Zeitachse

### Zeitachse, Uhren (`zeitachse`)

- **88 · Wiedergabe hält am Ende und beim Verlassen an.** Entwurf: nicht gezeichnet. App: Die Wiedergabe hält am Ende des Inhalts an; wer den Raum verlässt, hält sie an.
- **89 · Hover-Karte an Dateien der Achse.** Entwurf: Hover-Karte nicht gezeichnet. App: Karte nach dem Stand von v0.5.0 als Tooltip. Grund: Funktion steht in der Bestandsliste.
- **90 · Erklärtexte nicht als Tooltip.** Entwurf: Erklärtexte als title an Schalter „Episoden zeigen“ und Zeilenname. App: Sie stehen in der Zeichenerklärung. Grund: Ein Tooltip an Text ohne Bedienelement ist mit der Tastatur nicht erreichbar.
- **94 · „Alle eindeutigen übernehmen“.** Entwurf: nicht gezeichnet. App: Knopf im Kopf neben der Suche.
- **97 · Kontext-Zeile über der Zeitachse entfällt.** Entwurf: Kontext-Zeile über der Zeitachse. App: Entfällt. Grund: Kontext steht in Transkription und Vorschau.
- **98 · Zeile „Episoden“ ohne Episoden.** Entwurf: nicht gezeichnet. App: „Für die Episoden misst Feldspur zuerst alle Tonspuren.“ mit „Alle Dateien messen“ und Fortschritt; in der Vorschau ein Verweis dorthin.
- **99 · Zweite Zeile unter den Episoden.** Entwurf: nicht gezeichnet. App: „6 von 7 Aufnahmen sind noch nicht gemessen. Die Episoden können sich noch ändern.“ mit „Alle Dateien messen“.
- **410 · Satz der Aufgabe immer unter dem Kopf.** Entwurf: Bei „Tagebuch“ und bei „Die Zeitachse steht.“ steht der Satz im Kopf neben den Reitern, bei „Uhren“ und „Zu entscheiden“ darunter. App: Immer darunter, in jedem Zustand; die Knöpfe bleiben im Kopf, auch die Suche nach Vorschlägen. Ist nur diese Aufgabe getan, sagt der Satz das und führt zu dem, was offen ist. Grund: Der Kopf sprang von Zustand zu Zustand.
- **411 · Achse über Monate und Jahre.** Entwurf: nicht gezeichnet. App: Ganz herausgezoomt passt die ganze Achse ins Bild, das Lineal nennt dann Jahre, Monate, Wochen oder Tage; ganz nah auch halbe Minuten. Bei mehreren Tagen steht hinter „Gerät und Uhr“ der Tag am linken Rand („ab 14.09.2026“), und an Mitternacht der Tag statt „00:00“. Die Minimap nennt höchstens acht Tage, mit Jahr. Eine getippte Uhrzeit meint den Tag der Abspielmarke. Aufnahmen, die kürzer als ein Pixel sind, bleiben als Strich in voller Farbe zu sehen. Hineingezoomt rollt die Achse nur wenig über die erste und die letzte Datei hinaus. Grund: Sonst fehlt auf langen Achsen das Datum.
- **395 · Abspielmarke erst nach dem ersten Abspielen.** Entwurf: Die rote Abspielmarke steht von Anfang an auf der Achse, und das Feld daneben zeigt ihre Uhrzeit. App: Bis zum ersten Abspielen oder Springen gibt es keine Marke, und das Feld zeigt „hh:mm:ss“.

### Wiedergabe (`zeitachse-wiedergabe`)

- **100 · „Noch einmal anhören“.** Entwurf: nicht gezeichnet. App: Zusätzlicher Knopf im Bereich „Zur Kontrolle anhören“. Grund: Sonst führt kein Weg zurück an den Anfang.
- **102 · Anhören einer reinen Tonaufnahme ohne Bild.** Entwurf: nicht gezeichnet. App: Kein Bild, nur der Text. Grund: Nichts zu zeigen.

### Seitenleiste der Datei (`zeitachse-datei`)

- **104 · „Alle Dateien messen“ in der Seitenleiste.** Entwurf: nicht gezeichnet. App: Knopf „Alle Dateien messen“ mit Balken und „Aufnahme 2 von 3 · Datei“. Grund: Pegel gab es nur je Datei, die Automatik war nicht erkennbar.
- **105 · „Gerät sagt“ statt „Kamera sagt“.** Entwurf: „Kamera sagt 10:35:59“. App: „Gerät sagt …“. Grund: Der Beleg kennt die Art des Geräts nicht.
- **107 · „Folgeaufnahme“ als Satz unter „Lage“.** Entwurf: Zeile „Folgeaufnahme“ unter den Zeitbelegen. App: Der Satz „Die Aufnahme schließt an … an und übernimmt deren Uhrzeit.“ steht unter „Lage“; unter den Zeitbelegen gibt es keine Zeile dafür. Grund: Eine Folgeaufnahme hat keinen eigenen Beleg in der Ansicht.
- **108 · Menü „⋯“ der Datei mit zwei Einträgen.** Entwurf: „⋯“ nennt Umbenennen, anderes Gerät, als Tagebuchseite führen, entfernen. App: Nur „Im Material zeigen“ und „Aus dem Einsatz nehmen“. Grund: Das Übrige erledigt das Menü im Material.
- **109 · „Uhrzeit eintragen…“ als Formular an der Stelle.** Entwurf: Link ohne aufgeklappten Zustand. App: Formular an der Stelle des Links. Grund: Der Entwurf zeigt nur den Link.
- **110 · Zeitbelege als Schalter statt Auswahl.** Entwurf: Zeitbelege als Auswahl (Optionsfelder): einer gilt. App: Schalter je Beleg mit „gilt ± …“ / „–“ / „aus“.
- **Eingetragene Uhrzeit löschen** (Testrunde vom 27.12.2026). Entwurf: nicht gezeichnet. App: Neben einer von Hand eingetragenen oder angesagten Uhrzeit steht ein Papierkorb, auch in „Details…“ im Raum „Material“. Gelesene Zeitbelege lassen sich nur abschalten.
- **111 · „Groß ansehen“ mit Lightbox und Lupe.** Entwurf: Kein solcher Knopf. App: Knopf unten rechts am Bild (Foto, Scan auch PDF, Video); Lightbox nach dem Entwurf „Großansicht“: dunkle Bühne, Kopfzeile der Datei, „Lupe“ (L), Leiste kleiner Bilder; Esc beendet zuerst die Lupe.
- **112 · Video läuft in der Seitenleiste stumm mit.** Entwurf: Standbild. App: Das Video läuft stumm mit, solange abgespielt wird und die Abspielmarke auf ihm liegt.
- **113 · PDF-Scan in der Seitenleiste.** Entwurf: nicht gezeichnet. App: Zeigt die erste Scanseite über pdf.js mit „Groß ansehen“ und „Lupe“; andere PDFs zeigen das Datei-Zeichen.
- **114 · Video in „Groß ansehen“ mit Abspielknopf.** Entwurf: nicht gezeichnet. App: Unter dem Video stehen der Streifen der Aufnahme und „Abspielen“/„Anhalten“ (F4, Leertaste), „− 5 s“ (F8, F3), „+ 5 s“ (F9, F5); auf der Zeitachse und im Material ruht „Tempo“, weil es das nur in der Transkription gibt. „Ton hören von“ ist auf der Zeitachse wählbar: „allen Aufnahmen“ (voreingestellt), „dieser Aufnahme“ oder eine andere, die zur selben Zeit läuft, allein; nach dem Schließen spielt die Achse wieder alle. Im Material ruht es. Grund: Im offenen Dialog ließ sich das Video nicht anhalten.

### Menü der Uhr (`zeitachse-uhr-menue`)

- **115 · „Abweichung von Hand ändern“ bei Anker gesperrt.** Entwurf: Eintrag auch bei Geräten mit Anker wählbar. App: Eintrag steht da, ist aber nicht wählbar („Anker gehen vor“). Grund: Seit #213 geht ein Anker der Handeingabe vor; die Eingabe bliebe wirkungslos.
- **116 · „Anker setzen…“ im Menü bei „stimmt“/„von Hand“.** Entwurf: nicht gezeichnet. App: „Anker setzen…“ steht auch im Menü dieser Uhren, mit „ersetzt die Angabe von Hand“. Grund: Sonst war kein Anker mehr setzbar.

### Abweichung eintragen (`zeitachse-abweichung`)

- **117 · „Dateien“ statt „Fotos“ im Satz zum Rücken.** Entwurf: „Die 9 Fotos rücken dann 1:03 Min. später.“ App: „Die 9 Dateien rücken dann 1:03 später.“ Grund: Ein Satz für alle Gerätearten.
- **118 · Leeres Feld nimmt Abweichung zurück.** Entwurf: nicht gezeichnet. App: Leeres Feld und „Festhalten“ nimmt eine von Hand eingetragene Abweichung wieder weg (wie v0.5.0).

### Vorschlag übernommen (`zeitachse-uebernommen`)

- **120 · Nach Sammel-Übernehmen abgesetzte Uhr.** Entwurf: Fall nicht gezeichnet. App: Abgesetzt ist die erste eben abgeglichene Uhr, nicht der nächste schwache Vorschlag.

### Kein Vorschlag (`zeitachse-kein-treffer`)

- **413 · Meldung, wenn nichts zu vergleichen war.** Entwurf: nicht gezeichnet. App: Die Meldung nennt den Grund und was hilft, etwa „A-01 hat noch keine Uhrzeit. Trag eine ungefähre ein, dann kann Feldspur vergleichen.“
- **414 · Vorschlag neben einer geschätzten Uhr.** Entwurf: nicht gezeichnet. App: Neben „von Hand“ steht „Vorschlag: 0:12 vor“ mit „Übernehmen“ und „Anhören“. Grund: Auch geschätzte Uhren sollen gesucht werden können. Ein schwacher Vorschlag steht dort nur, wenn er höchstens eine Minute neben der Schätzung liegt.
- **123 · Satz bei „kein Vorschlag“.** Entwurf: „Kein gemeinsamer Ton mit A-01.“ App: „Kein gemeinsamer Ton mit einer anderen Aufnahme.“ Grund: Die Suche vergleicht mit allen Aufnahmen.
- **397 · Ganzer Bereich rollt statt nur der Aufgabe.** Entwurf: Die Achse steht fest. Reicht die Höhe nicht, rollt nur der Inhalt des Aufgabenbereichs darunter. App: Leiste, Achse und Aufgabenbereich rollen gemeinsam; der Rollbalken steht am rechten Fensterrand. Grund: In niedrigen Fenstern soll nichts gequetscht oder abgeschnitten werden.

### Anker setzen (`zeitachse-anker`)

- **124 · Knopfreihe der Dateien rollt seitlich.** Entwurf: Knopfreihe zeigt sieben Dateien und „+3“. App: Knopfreihe rollt seitlich. Grund: Alle Dateien bleiben mit Tastatur erreichbar.
- **125 · Ergebnis erst nach Zeigen in Schritt 2.** Entwurf: Ergebnis steht sofort da. App: Erst wenn in Schritt 2 etwas gezeigt wurde; bis dahin Hinweis, „Anker setzen“ ruht. Grund: Kein Anker mit Abweichung 0 aus Versehen.
- **126 · Zustand „Uhrzeit ist zu sehen oder zu hören“.** Entwurf: Nur der Reiter gezeichnet, kein eigener Zustand. App: Kleinste Fassung: dieselben drei Spalten, Feld „Uhrzeit an dieser Stelle“ an der Stelle der zweiten Datei.
- **127 · Frage „Zu sehen oder zu hören?“.** Entwurf: Kein Bedienelement. App: Frage „Zu sehen oder zu hören?“ bei Video mit sichtbarer/gehörter Uhrzeit. Grund: Nur so lässt sich festhalten, was es war.

### Anker gesetzt (`zeitachse-anker-gesetzt`)

- **129 · Eine Marke für Anker auf einer Spur.** Entwurf: nicht gezeichnet. App: Eine Marke, wenn beide Stellen im selben Moment (0,5 s) auf einer Spur liegen. Grund: Sonst lägen zwei Marken übereinander.

### Karte des Ankers (`anker-detail`)

- **130 · „Anker löschen“ in derselben Zeile.** Entwurf: „Anker löschen“ steht in einer eigenen Zeile unter „Anhören“ und „Fein abgleichen“. App: „Anker löschen“ steht in derselben Zeile wie „Anhören“ und „Fein abgleichen“, rechts abgesetzt.
- **131 · Notizzeile auf der Karte des Ankers.** Entwurf: Keine Notizzeile. App: Zeile „3 kurze, laute Geräusche passen zusammen“. Grund: Die Notiz gab es schon; sie kommt jetzt aus Werten.
- **Kein Klatschen mehr** (entschieden am 28.12.2026). Entwurf: Die Erklärung hinter „Wie funktioniert das?“ nennt als Beispiel für einen Anker ein Klatschen und hat zwei Absätze. App: Sie nennt einen Satz oder eine Tür, die zufällt, und endet mit einem dritten Absatz, dem Tipp für den nächsten Einsatz. Die Karte sagt von jedem gefundenen Anker „an gleichen Geräuschen erkannt“. Grund: Feldspur erkennt jedes kurze, laute Geräusch.
- **132 · Bereich zum Anhören eines gesetzten Ankers.** Entwurf: Nur die Einstiege gezeichnet. App: Bereich wie „Zur Kontrolle anhören“ des Vorschlags, mit „Fertig“ statt „Übernehmen/Verwerfen“.

### Feinabgleich (`zeitachse-fein`)

- **133 · Regler „Skala“ im Feinabgleich.** Entwurf: Unter den Wellen steht nur die Auswahl „Ausschnitt“. App: Daneben steht zusätzlich die Auswahl „Skala“ mit „dB“ und „linear“.
- **135 · „sitzt dann“ statt „sitzt“.** Entwurf: „sitzt“. App: „sitzt dann“. Grund: Das Ergebnis gilt erst nach „Übernehmen“.
- **137 · Feinabgleich: Wellen in einer Fläche.** Entwurf: Zwei Streifen untereinander. App: Eine gemeinsame Fläche, beide Wellen um dieselbe Mittellinie: die stehende gefüllt, die gezogene als Umrisslinie darüber. Der Hinweis heißt „Zieh die Umrisslinie auf den Rand der grauen Welle.“ Grund: Mit übereinanderliegenden Wellen (v0.5) ging es leichter; eine Welle nach oben und eine nach unten hat verwirrt.
- **138 · Wellen in der Farbe ihrer Rolle.** Entwurf: Wellen in der Farbe ihrer Art. App: Die stehende Welle ist grau, die gezogene terrakotta; die Art steht nur noch am Etikett. Die Linie des Ankerpunkts ist in Tintenfarbe.
- **412 · Feinabgleich: Wo eine Aufnahme beginnt oder endet.** Entwurf: nicht gezeichnet. App: Der Teil des Ausschnitts ohne Aufnahme ist schraffiert, die Beschriftung sagt „Aufnahme beginnt erst hier“ bzw. „Aufnahme endet hier“. Grund: Eine leere Hälfte sah aus wie fehlender Ton.
- **139 · Vierte Ausschnitt-Stufe „0,2 s“.** Entwurf: Kleinste Stufe 1 s. App: Zusätzliche Stufe „0,2 s“. Grund: 1 s ist zu groß.
- **415 · Zeitmarken unter den Wellen im Feinabgleich.** Entwurf: nicht gezeichnet. App: Unter der Fläche stehen Striche mit der Stelle in der stehenden Aufnahme („6:10,0“), im Abstand passend zum Ausschnitt. Grund: Wie in der alten Oberfläche; ohne sie ist nicht zu sehen, wie viel Zeit man vor sich hat.
- **140 · Abspielstelle beim Anhören im Feinabgleich.** Entwurf: nicht gezeichnet. App: Laufende Linie über beiden Wellen. Grund: Beim Anhören fehlte die Abspielstelle.
- **Andere Stelle für den Anker (Testrunde vom 27.12.2026).** Entwurf: nicht gezeichnet. App: Über den Wellen liegt ein Streifen der ganzen Überschneidung beider Aufnahmen mit Rahmen, Ankermarke und ‹ ›; ein Klick wählt eine andere Stelle, die Aufnahmen bleiben zueinander, wie sie liegen. Die rechte Spalte nennt die Stelle, die bisherige und den Weg zurück. Grund: Ein Anker sitzt oft an einem schlechten Ort zum Abgleichen, etwa am Anfang einer Aufnahme.
- **Genauigkeit nach einem nicht eindeutigen Fund (Testrunde vom 27.12.2026).** Entwurf: nicht gezeichnet. App: „Solange das nicht sicher ist, gilt der Anker nur auf 0,14 s genau.“ statt „auf zwei Hundertstelsekunden genau“; so wird er auch gespeichert. Grund: „Nicht eindeutig“ und „auf zwei Hundertstelsekunden genau“ widersprachen sich.

### Tagebuch (`zeitachse-tagebuch`)

- **141 · „kein Eintrag“-Link nur ohne Rahmen.** Entwurf: Link „Auf dieser Scanseite steht kein Eintrag“ auch unter drei Einträgen. App: Erscheint nur, solange die Scanseite keinen Rahmen hat.
- **142 · Kein Tooltip am Umschalter „Art des Eintrags“.** Entwurf: Tooltip erklärt alle drei Arten auf einmal. App: Kein Tooltip; die Erklärzeile darunter sagt, was die gewählte Art bedeutet. Grund: Ein Tooltip braucht einen Knopf oder Link, der Umschalter ist eine Gruppe von Optionsfeldern.
- **143 · Acht Griffe am Rahmen.** Entwurf: Vier Griffe. App: Acht Griffe (Ecken und Kanten); fortgesetzter Rahmen unten offen, untere Griffe bleiben.
- **144 · Fähnchen ist Griff, Inneres zieht neue Rahmen.** Entwurf: Verschieben nicht festgelegt. App: Das Fähnchen wählt, verschiebt und nimmt Tasten; im Inneren lassen sich weitere Rahmen aufziehen, kein Verschieben durch Ziehen im Inneren. Grund: Damit sich im Rahmen weitere Rahmen aufziehen lassen.
- **145 · „Gespeichert“ erst nach erstem Speichern.** Entwurf: Karte zeigt „Gespeichert“. App: Erscheint erst nach dem ersten Speichern; Verschieben eines Rahmens meldet es nicht.
- **146 · Gruppe „Ohne Scan“ in der Liste.** Entwurf: nicht gezeichnet. App: Gruppe „Ohne Scan“ am Ende der Liste mit Satz an der Stelle des Scans und „+ Eintrag ohne Scan“.
- **147 · × „Eintrag löschen“ an Karte ohne Scan.** Entwurf: nicht gezeichnet. App: Karte ohne Scan hat × „Eintrag löschen“.
- **148 · Satz für Einsatz ohne Tagebuch.** Entwurf: nicht gezeichnet. App: Eigener Satz für einen Einsatz ganz ohne Tagebuch.
- **149 · Fähnchen und Frage, wenn die nächste Seitenzahl fehlt.** Entwurf: Fähnchen und Frage nennen immer die Seitenzahl: „↪ S. 4?“ und „Geht der Eintrag auf S. 4 weiter?“. App: Mit Seitenzahl wie im Entwurf. Nur wenn die nächste Scanseite keine Seitenzahl hat, steht dort „↪ weiter?“ und „auf der nächsten Scanseite“.
- **150 · Status „Fortsetzung“ einer Scanseite.** Entwurf: nicht gezeichnet. App: Status „Fortsetzung“ für eine Scanseite, auf der nur fortgesetzt wird.
- **151 · „Hängt an“ nur bei mehreren Einträgen.** Entwurf: nicht gezeichnet. App: „Hängt an“ erscheint nur bei mehreren möglichen Einträgen.
- **152 · Lage des fortgesetzten Rahmens.** Entwurf: nicht gezeichnet. App: „Ja, Rahmen auf S. 4 fortsetzen“ legt ihn oben auf die linke Seite der nächsten Doppelseite, spaltenbreit, ein Viertel hoch.
- **153 · Zoom des Scans ohne Knöpfe.** Entwurf: Der Entwurf zeichnet über dem Scan nur „Lupe“ und den Knopf zum Drehen, keine Knöpfe zum Vergrößern. App: Auch die App hat dafür keine Knöpfe. Vergrößern geht zusätzlich über die Tasten Plus, Minus und Null und über Strg oder ⌘ mit dem Mausrad.
- **154 · Rücktaste löscht den Rahmen.** Entwurf: nicht gezeichnet. App: Rücktaste als Befehl „Rahmen löschen“; Entf wirkt am Fähnchen trotzdem. Grund: Entf gehört im Raum dem Anker.
- **155 · „Weiteren Rahmen ziehen“.** Entwurf: nicht gezeichnet. App: Link an der Karte des Eintrags; danach Satz über der Scanseite mit „Rahmen einsetzen“ und „Abbrechen“. Grund: Zweiter Rahmen desselben Eintrags auf derselben Scanseite war sonst nicht anlegbar.
- **156 · Esc bei „Weiteren Rahmen ziehen“ kein Befehl.** Entwurf: nicht gezeichnet. App: Esc bricht ab, steht aber nicht im Blatt „Alle Tasten“.
- **158 · Marke „3 Scanseiten offen“ ohne Tooltip.** Entwurf: Tooltip „3 Scanseiten sind noch nicht eingeordnet“. App: Marke ohne Tooltip. Grund: Eine Marke ist nicht fokussierbar.
- **160 · „kein Eintrag mit Uhrzeit“ in der Liste.** Entwurf: Fall fehlt. App: Scanseite nur mit Kontext oder Randnotizen sagt „kein Eintrag mit Uhrzeit“.
- **161 · Spur „Ohne Gerät“ bleibt im Tagebuch-Modus.** Entwurf: nicht gezeichnet. App: Ein Eintrag ohne Scan mit Uhrzeit steht auf der Spur „Ohne Gerät“, die im Tagebuch-Modus stehen bleibt. Grund: Vorher fiel sie weg, die Achse zeigte keinen Eintrag.
- **162 · Randnotiz vor dem ersten Eintrag.** Entwurf: nicht gezeichnet. App: Eine Randnotiz vor jedem Eintrag mit Uhrzeit hängt am nächsten (statt Fehler).

### Tagebuch, Lupe (`zeitachse-tagebuch-lupe`)

- **163 · Lupe ohne Zeiger nur am Rahmen mit Tastaturfokus.** Entwurf: Die Linse steht am Zeiger, im Bild weiter oben auf der rechten Seite. App: Mit Zeiger über dem Bild wie im Entwurf, schon beim Einschalten. Steht der Zeiger nicht über dem Bild, gibt es keine Linse (Zuri, 27.12.2026, dritte Testrunde; vorher stand sie dann auf dem gewählten Eintrag). Einzige Ausnahme: Steht die Tastatur auf dem Fähnchen eines Rahmens (sichtbarer Fokus), steht die Linse auf diesem Rahmen, bis der Zeiger über das Bild fährt. Dasselbe gilt in der großen Ansicht, die keine solche Stelle der Tastatur hat.
- **Lupe mit Taste im Knopf und Esc (Zuri, 27.12.2026, ohne Nummer).** Entwurf: Die Taste L steht im Tooltip, Esc ist nicht gezeichnet. App: L steht im Knopf „Lupe“. Esc schaltet die Lupe aus, bevor es ein Feld zurücksetzt oder etwas schließt; nur ein offener Dialog, ein Menü oder ein Blatt geht vor.

### Tagebuch, zurück zur Transkription (`zeitachse-tagebuch-zurueck`)

- **166 · Satz ohne Eintrag in der Adresse.** Entwurf: „Zurück zum Abtippen“. App: Steht kein Eintrag in der Adresse, heißt der Satz „Rück den Rahmen zurecht, dein Text bleibt.“

### Seitenzählung (`seitenzaehlung`)

- **167 · Kästchen „Doppelseite“ statt Freitext.** Entwurf: Dritte Spalte ist freier Text („Doppelseite, Start“, „Anhang“). App: Kästchen „Doppelseite“; Spalte mit nur vorgelesener Überschrift.
- **168 · „In den folgenden Scans weiterzählen“.** Entwurf: nicht gezeichnet. App: Zusätzlicher Befehl, nur wenn Scans desselben Geräts folgen; zwei Schritte im Verlauf.
- **169 · „Fortlaufend ab S. 2 zählen“ nur bedingt.** Entwurf: Steht da. App: Erscheint nur bei mehr als einer Scanseite und einer Zahl auf der ersten.
- **170 · Weitergezählte Seitenzahlen als Platzhalter.** Entwurf: Alle Zahlen stehen fett. App: Felder ohne eigenes Label zeigen das Weitergezählte grau als Platzhalter.
- **171 · Blatt schließt bei Klick daneben.** Entwurf: nicht gezeichnet. App: Klick daneben oder Esc schließt das Blatt und verwirft (Popover, kein modaler Dialog).

### Zu entscheiden (`zeitachse-pruefen`)

- **172 · Folge je Wahl in eigenen Worten.** Entwurf: „dann deckt sich der Ton mit A-01“ / „dann liegt der Ton 7:28 Min. neben dem von A-01“. App: „dann bleibt V-03, wo es jetzt liegt“ / „dann rückt V-03 um 7:28 Min. nach hinten“. Grund: Ob sich der Ton deckt, kennt die Ansicht nicht.
- **173 · Warnzeichen am Kasten „Wahrscheinliche Ursache“.** Entwurf: Kasten ohne Zeichen. App: Kasten trägt das Warnzeichen von ui/Note. Grund: Ein Ton nie nur als Farbe.
- **174 · „Uhr von … stimmt“ in „wartet auf die Uhr“.** Entwurf: Zeile ohne diesen Knopf. App: Zusätzlich „Uhr von … stimmt“; der Satz bricht bei 1440 px um.
- **177 · Band der Uhrzeiten bei mehr als zwei Belegen.** Entwurf: Zwei Marken (6 % und 54 %); mehr als zwei Belege nicht gezeichnet. App: Marken in Zeitreihenfolge mit festen Schritten, nicht maßstäblich; mehr als zwei Belege untereinander. Grund: Fall fehlt im Entwurf.
- **178 · Filter „unsichere Lage“.** Entwurf: Kein solcher Punkt. App: Filter erscheint zusätzlich, sobald es solche Punkte gibt.
- **179 · Zustand „Entschieden“.** Entwurf: nicht gezeichnet. App: Marke, „… gilt: Beginn …“, Begründung, „Entscheidung zurücknehmen“.
- **180 · Zustand „Neu prüfen“.** Entwurf: nicht gezeichnet. App: Hinweis, was sich geändert hat.
- **181 · Gruppe gleichartiger Widersprüche.** Entwurf: nicht gezeichnet. App: „Dasselbe bei 39 Videos mehr von …“ mit Kästchen „Für alle … gleich entscheiden“.
- **182 · Taste N entfällt im schmalen Kopf.** Entwurf: Link läuft bei 1280 px mit Seitenleiste über den Rand. App: Unter 40rem entfällt die Taste N neben „Nächster Punkt“ (steht im Tooltip); sonst bricht „Wie funktioniert das?“ um. Grund: Kopf bleibt einzeilig.

### Liste „Offen“ (`zeitachse-offen`)

- **185 · Art „Lage unsicher“ in der Liste „Offen“.** Entwurf: nicht gezeichnet. App: Zeile „# Lage unsicher, …“ mit „Lage prüfen“.
- **186 · Uhr mit Vorschlag getrennt in „Offen“.** Entwurf: nicht gezeichnet. App: „Vorschlag 0:12 vor“ → „Vorschlag prüfen“, getrennt von „nicht abgeglichen“ → „Anker setzen“.
- **187 · „veraltet“ zählt nur Version, Inhalt, Quellen.** Entwurf: nicht gezeichnet. App: Geänderte Einstellungen oder fehlende Originale machen eine Ausgabe nicht „veraltet“; gefragt wird mit Video. Grund: Die Liste kennt die gewählten Ausgabe-Teile nicht.
- **188 · Abgehakte Notiz bleibt in „Offen“ stehen.** Entwurf: Notizzeile mit Kästchen und „Öffnen“. Was nach dem Abhaken geschieht, ist nicht festgelegt. App: Zeile wie im Entwurf. Eine abgehakte Notiz bleibt stehen, bis die Liste schließt. Grund: Sonst springt die Zeile unter dem Zeiger weg.
- **189 · Tooltip mit F6 am Knopf „N offen“.** Entwurf: Knopf ohne Tooltip. App: Tooltip mit F6.
- **190 · Gruppe von Widersprüchen als ein Punkt.** Entwurf: Nur ein einzelner Widerspruch gezeichnet. App: Eigener Punkt „1 Widerspruch, 40 Videos von …“ mit „Für alle 40 entscheiden“; zählt einmal.

### Uhrzeit in der Zukunft (`zeitachse-zukunft`)

- **398 · Vorschau auf eine Ortsspur fehlt.** Entwurf: Unter den Spuren liegt eine weitere, gestrichelte Zeile „Ortsspur · später“ als Ausblick auf eine spätere Funktion. App: Die App zeigt keine solche Zeile. Eine Ortsspur gibt es nicht.

## Transkription

### Mitschreiben (`text-mitschreiben`)

- **192 · Kein eigenes Ladeskelett.** Entwurf: Konzept 5.3: Gerüst mit grauen Platzhaltern, Fehler in der Fläche. App: Route zeigt „Lädt …“ und Fehlermeldung mittig wie in jedem Raum. Grund: Der Raum selbst sieht den Einsatz nie ausstehend.
- **193 · F6 wandert nicht durch Landmarken.** Entwurf: Konzept: F6 wandert durch die Bereiche. App: F6 öffnet die Liste „Offen“; Liste und Fläche sind nur benannt. Grund: Den Mechanismus gibt es in shell nicht.
- **198 · Punkt für ungelesene Importzeilen in der Liste.** Entwurf: nicht gezeichnet. App: Punkt hinter dem Stand.
- **199 · Stift-Marke für offene Notizen in der Liste.** Entwurf: nicht gezeichnet. App: Stift-Marke hinter dem Stand. Grund: „Zugabe“.
- **200 · Scans ohne Einträge fehlen in der Liste.** Entwurf: Der Entwurf zeigt unter „Tagebuch“ nur Scans mit Einträgen und sagt nichts zu Scans ohne Einträge. App: Ein Scan, auf dem noch kein Eintrag umrahmt ist, steht nicht in der Liste. Ein Scan mit Einträgen ohne Text steht mit „noch nichts“ da.
- **202 · Felder einer Notiz.** Entwurf: Nur der Link ist gezeichnet. App: Felder „Von: hier“, „Bis: hier“, „Anlegen“; „Bis“ ist aus, bis „Von“ gesetzt ist; × an „Von“ entfernt beides. Grund: Ohne „Von“ gilt die Notiz der ganzen Datei (wie v0.5).
- **203 · Notiz bleibt offen bei Fokus in der Spalte.** Entwurf: nicht gezeichnet. App: Verlassen speichert; die Felder bleiben offen, solange der Fokus in der Wiedergabespalte ist. Grund: Sonst schlösse „Abspielen“ die Notiz, bevor „Bis: hier“ gesetzt ist.
- **204 · Esc in der Notiz.** Entwurf: nicht gezeichnet. App: Esc bricht nur im Textfeld ab; F4 spielt im Feld und auf den Zeitknöpfen ab und hält an. Grund: Damit eine Spanne ohne Maus geht.
- **205 · Notizspanne mit Sekunden.** Entwurf: nicht gezeichnet. App: Eine Spanne innerhalb einer Minute zeigt Sekunden.
- **206 · Entwurf einer neuen Notiz bleibt erhalten.** Entwurf: nicht gezeichnet. App: Entwurf bleibt je Aufnahme erhalten; Satz „Ohne das Original gibt es keine Stelle zu hören.“; geleerter Text gilt als nicht geändert.
- **207 · „Notiz löschen“ mit Papierkorb.** Entwurf: nicht gezeichnet. App: „Notiz löschen“ zeigt den Papierkorb wie „Zeile löschen“.
- **208 · Mehrere offene Notizfelder nach Fehler.** Entwurf: Eine Notiz als Feld. App: Scheitert das Speichern, bleibt die Notiz offen, auch wenn schon eine andere offen ist.
- **209 · „Abspielen“/„Anhalten“ wechselt Beschriftung.** Entwurf: Knopf mit gedrücktem Zustand. App: Beschriftung und Zeichen wechseln, kein aria-pressed. Grund: Ein Knopf, dessen Name sich ändert, soll nicht zusätzlich „gedrückt“ melden.
- **210 · Wellenform als eigener Regler.** Entwurf: nicht gezeichnet. App: role=slider mit wanderndem Ausschnitt, Marke fest bei einem Viertel; ← → 1 s, mit Umschalt 5 s, Pos1, Ende. Grund: Der Zeiger greift in einen wandernden Ausschnitt.
- **211 · „Leises anheben“ ist die gespeicherte Einstellung.** Entwurf: Vom Entwurf offengelassen. App: Schaltet den gespeicherten Kompressor der gehörten Aufnahme; wirkt auch in Vorschau und Montage; aus, wenn keine Lautstärke-Einstellung. Grund: Frage 3, Empfehlung gebaut.
- **212 · „Ton hören von“ nur überschneidende Aufnahmen.** Entwurf: nicht gezeichnet. App: Bietet nur überschneidende Aufnahmen mit Original an; sonst Satz „A-01 läuft hier nicht. Du hörst V-02.“
- **213 · Flaches Bild bei Tonaufnahme.** Entwurf: Nur Video gezeichnet. App: Bild einer Tonaufnahme flacher (16:5, Mikrofon).
- **216 · Pfeiltasten der Minimap auf Lücken.** Entwurf: nicht gezeichnet. App: → springt zum Anfang der nächsten Aufnahme, ← eine Minute vor das Ende der vorigen; Pos1/Ende zur ersten und letzten Aufnahme.
- **217 · Minimap über Mitternacht.** Entwurf: nicht gezeichnet. App: Tage stehen bei Anfang, Ende und Mitternacht.
- **218 · Zeitmarke friert beim ersten Zeichen ein.** Entwurf: Vom Entwurf offengelassen. App: Die Zeitmarke der neuen Zeile friert beim ersten Zeichen ein und läuft wieder mit, sobald das Feld leer ist; Leerzeichen allein zählen als leer.
- **219 · Importzeile gilt als gelesen nach Bearbeiten.** Entwurf: Vom Entwurf offengelassen. App: Gelesen, sobald man sie in Arbeit hatte und verlässt; der Streifen ist ein Knopf „Als gelesen markieren“. Grund: Frage 5, Empfehlung.
- **220 · „Zur Stelle“.** Entwurf: nicht gezeichnet. App: Erscheint unten rechts, wenn die Wiedergabe läuft und man selbst gerollt hat; schaltet das Mitlaufen wieder ein.
- **223 · Neue Zeile sofort gedämpft sichtbar.** Entwurf: nicht gezeichnet. App: Enter zeigt die Zeile gedämpft und legt sie an; schlägt das fehl, steht der Text wieder im Feld mit Grund darüber.
- **224 · Spalten in Fenstern unter 1440 px.** Entwurf: Für 1440 gezeichnet. App: Bei 1280 Pixeln sind Liste und Wiedergabespalte schmaler. „Tempo“ und „Leises anheben“ rutschen in eine eigene Zeile, „Zeile anlegen“ zeigt die Taste Enter nicht, und ein Tastenhinweis entfällt. Grund: Sonst bleibt dem Textfeld kein Platz.
- **225 · Tastenleiste lässt unpassende Hinweise weg.** Entwurf: Bei 1440 fehlt „Esc fertig“ ebenso. App: Hinweise, die nicht passen, fallen ganz weg; „Alle Tasten“ bleibt.
- **227 · Fenster schmaler als 1280 px.** Entwurf: nicht gezeichnet. App: Zeichen der Aufnahmeart entfallen, Überschriften brechen um, Textfeld unter Zeit und Sprecher, im Tagebuch Scan über dem Text.
- **228 · Meldung nach gescheitertem Speichern einer Zeile.** Entwurf: nicht gezeichnet. App: „Eine Zeile von V-02 ist nicht gespeichert.“ mit „Zur Zeile“; neue Zeilen kommen mit Leerzeichen ins Feld zurück.
- **229 · „Einfach lostippen“ außerhalb des Raums.** Entwurf: nicht gezeichnet. App: Geht auch, wenn der Fokus auf der Seite um den Raum liegt; nicht auf Knöpfen in Leiste und Kopf.
- **230 · Angefangene Zeile übersteht den Neustart.** Entwurf: nicht gezeichnet. App: Der angefangene Text einer neuen Zeile bleibt über den Neustart (auf diesem Rechner).
- **231 · „Aufnahme beginnt“ in „Andere Spuren“.** Entwurf: „Andere Spuren“ kennt nur Zeilen, Fotos und Tagebuch. App: Zeigt auch „Aufnahme beginnt“ mit Kürzel und Uhrzeit. Grund: Ein Video ohne eigene Zeilen war sonst nicht zu sehen.
- **232 · Zeitmarke 1,5 s vor dem ersten Zeichen.** Entwurf: Zeitmarke genau am ersten Zeichen. App: 1,5 s (mal Tempo) davor.
- **233 · Große Fenster: Video und Scan wachsen mit.** Entwurf: Feste Spaltenbreite. App: Über 1440 px wachsen Wiedergabespalte (Video) und Scan mit; bis 1440 px wie im Entwurf.
- **234 · „Zurück zu …“ nach Sprung in andere Aufnahme.** Entwurf: nicht gezeichnet. App: Am Ziel steht „Zurück zu A-01 bei 10:41:34“, auch über dem Tagebuch-Blatt.
- **235 · „Läuft gleichzeitig“.** Entwurf: nicht gezeichnet. App: Leiste über den Zeilen nennt „Läuft gleichzeitig: A-01“; Klick öffnet diese Aufnahme im selben Moment.
- **236 · Gestrichelte Einfügemarke in der Wellenform.** Entwurf: nicht gezeichnet. App: Gestrichelte Marke zeigt, wo die nächste Zeile beginnt.
- **237 · „: “ leert den Sprecher.** Entwurf: nicht gezeichnet. App: Doppelpunkt und Leertaste am Zeilenanfang leeren das Sprecherfeld.
- **238 · Uhrzeit groß unter dem Video.** Entwurf: Kleine Marke auf dem Bild. App: Uhrzeit groß unter dem Video bzw. im Feld der Tonaufnahme.
- **239 · Aktive Zeile auch ohne Abspielen markiert.** Entwurf: Gehörte Zeile nur beim Abspielen markiert. App: Die Zeile an der Stelle der Wiedergabe ist auch im Stillstand markiert.
- **240 · Wellenform endet mit der Datei.** Entwurf: nicht gezeichnet. App: Ist die Datei kürzer als der Ausschnitt, endet die Wellenform mit ihr; dahinter leere Fläche.
- **241 · „Fotos“ in der Liste aufklappbar.** Entwurf: „Fotos“ ist eine Textzeile. App: Aufklappbare Zeile („14 Motive, 3 beschrieben“) mit einer Zeile je Motiv. Grund: Gehört zum Foto-Blatt.
- **242 · Fotozeile öffnet das Blatt.** Entwurf: Fotozeile zwischen den Zeilen öffnet die Großansicht. App: Sie öffnet das Foto-Blatt und zeigt die Beschreibung. Grund: Gehört zum Foto-Blatt.
- **243 · Breite Wiedergabespalte: Teile nebeneinander.** Entwurf: Untereinander. App: In breiter Spalte stehen „Ton hören von“ neben den Knöpfen und „Fertiges Transkript?“ neben den Notizen; bei 1440 px wie im Entwurf. Grund: Damit bei Videos nichts scrollt.
- **244 · Liste: „S. 2–A1“ ohne „Heft“.** Entwurf: „Heft, S. 2–A1“. App: „S. 2–A1“; einzelne Doppelseite „S. 8–9“. Grund: „Heft“ war nie abgesprochen.
- **245 · Tempo zusätzlich 2,0×.** Entwurf: Auswahl endet bei 1,5×. App: Zusätzlich 2,0×.

### Zeile bearbeiten (`text-zeile`)

- **246 · „Zeile löschen“ an der Zeile in Arbeit.** Entwurf: Knopf nicht gezeichnet. App: Knopf mit neuem Symbol Papierkorb.
- **247 · Geleerte Zeile behält alten Text.** Entwurf: nicht gezeichnet. App: Wird der Text einer Zeile in Arbeit geleert, bleibt der alte Text. Grund: Leere Zeilen gibt es nicht; löschen geht über den Knopf.
- **249 · Abspielen während Zeile in Arbeit.** Entwurf: „Abspielen“ gilt während einer Zeile in Arbeit. App: Wie im Entwurf; zusätzlich beenden „Tempo“, „Ton hören von“ und die Minimap die Zeile (und speichern sie).
- **250 · „Zeit hierher“ auch an geschlossenen Zeilen.** Entwurf: „Zeit hierher“ nur an der Zeile in Arbeit. App: Uhr-Knopf neben der Zeit jeder Zeile; danach hat der Knopf der nächsten Zeile den Fokus.
- **251 · „Zeit hierher“ ohne Kürzel Strg T.** Entwurf: Kürzel Strg T, steht in der Tastenleiste. App: Kein Kürzel, nicht in der Tastenleiste; der Knopf an der Zeile bleibt.
- **400 · Sprecher der Zeile in Arbeit ist ein Feld.** Entwurf: An der Zeile in Arbeit ist nur der Text ein Feld, das Sprecherkürzel bleibt einfacher Text. App: Auch das Sprecherkürzel ist ein Feld und lässt sich an der Zeile ändern.

### Noch ohne Zeilen (`text-leer`)

- **252 · Text bei leerer Aufnahme angepasst.** Entwurf: Text der Attrappe. App: Text bei leerer Aufnahme angepasst.

### Transkript importieren (`text-import`)

- **254 · Warnzeichen am gelben Hinweis im Import.** Entwurf: Gelber Hinweis ohne Zeichen. App: Gelb wie im Entwurf, mit Warnzeichen des Bausteins Note. Grund: Zeichen gehört zum Baustein.
- **256 · Datei ohne brauchbare Zeile.** Entwurf: nicht gezeichnet. App: Satz „In … steht keine Zeile für V-02.“
- **257 · Rückfrage vor dem Ersetzen beim Import.** Entwurf: nicht gezeichnet. App: Rückfrage, bevor Zeilen ersetzt werden.
- **258 · Hinweis auf ausgelassene Zeilen.** Entwurf: nicht gezeichnet. App: „2 Zeilen der Datei haben keine lesbare Zeit und werden ausgelassen.“ in der Vorschau.

### Tagebuch abtippen (`text-tagebuch`)

- **259 · „Zum nächsten ohne Text“.** Entwurf: nicht gezeichnet. App: Link in der Leiste über dem Blatt, solange etwas offen ist.
- **260 · „Groß ansehen“ über dem Scan.** Entwurf: nicht gezeichnet. App: Knopf erscheint bei Zeiger oder Fokus; Klick auf den Scan tut dasselbe.
- **261 · „+ Verweis auf Kontext“ als Menüknopf.** Entwurf: Link. App: Menüknopf „Verweis auf Kontext“ mit Pluszeichen und Pfeil. Er steht bei 1440 Pixeln in einer eigenen Zeile unter den Chips statt daneben.
- **263 · Taste auf dem Hauptknopf.** Entwurf: „Enter“ ausgeschrieben, nach dem Pfeil. App: „Nächster Eintrag [Strg ↵] →“: Taste vor dem Pfeil, als Zeichen ↵. Grund: Bausteine Button und Kbd.
- **264 · Kein Zurücknehmen von „abgetippt“.** Entwurf: nicht gezeichnet. App: Kein eigenes Bedienelement; wer „Nur Scan“ oder „Volltext“ ohne Text wählt, nimmt „abgetippt“ zurück.
- **265 · Leerer neuer Kontext wird entfernt.** Entwurf: nicht gezeichnet. App: Ein nie geöffnetes, leeres Kontextstück aus „Neuen Kontext schreiben…“ wird beim Verlassen des Raums entfernt.
- **267 · „Abgetippt“ nur nach bewusster Entscheidung.** Entwurf: Vom Entwurf offengelassen. App: Ein Eintrag ist abgetippt, wenn man sich bewusst entscheidet.
- **268 · Meldung nach gescheitertem Speichern eines Tagebuchtexts.** Entwurf: nicht gezeichnet. App: Text bleibt als Entwurf; „Der Text von … ist nicht gespeichert.“ mit „Zum Text“.
- **269 · Hinweis: Eintrag ohne Uhrzeit fehlt im Einsatztranskript.** Entwurf: nicht gezeichnet. App: Blatt: „Ohne Uhrzeit fehlt der Eintrag im Einsatztranskript.“; Bilanz: „1 Eintrag ohne Uhrzeit fehlt dort.“
- **270 · Bild lädt nicht: „Erneut laden“.** Entwurf: nicht gezeichnet. App: Satz an der Stelle des Bilds und „Erneut laden“.
- **271 · „Weiteres Bild der Seite“.** Entwurf: nicht gezeichnet. App: Einträge auf einem weiteren Bild stehen bei ihrem Scan mit „Weiteres Bild der Seite · der Eintrag ist umrahmt“.
- **272 · Großansicht zeigt gedrehte Scanseite.** Entwurf: nicht gezeichnet. App: Die Großansicht zeigt die Scanseite so gedreht wie die App sonst.
- **273 · Ziehen am Griff im Kontext.** Entwurf: nicht gezeichnet. App: Ziehen setzt nach der Stelle, an der losgelassen wird.
- **Suchtreffer in der anderen Form (Zuri, 27.12.2026, ohne Nummer).** Entwurf: nicht gezeichnet. App: Steht das gesuchte Wort im Volltext, während „Kurzform“ oder „Nur Scan“ gewählt ist (oder umgekehrt), zeigt ein Hinweis über dem Textfeld die Stelle; „Volltext wählen“ wechselt und markiert das Wort. Grund: Die Form bestimmt, was im Einsatztranskript steht, und wechselt deshalb nicht von selbst.
- **274 · Vorgabe der Form neuer Einträge.** Entwurf: nicht gezeichnet. App: Frisch umrahmte Einträge stehen auf „Nur Scan“ statt „Kurzform“, Einträge ohne Scan auf „Volltext“.
- **275 · Satz unter „Volltext“.** Entwurf: „… im Einsatztranskript.“ App: „Der ganze Text steht im Einsatztranskript, dazu der Scan-Ausschnitt.“; Einträge ohne Scan behalten den Satz.
- **276 · Kachelstreifen über dem Abtippblatt.** Entwurf: Kein Kachelstreifen. App: Je Eintrag des Scans eine Kachel, gefüllt nach Form; Klick speichert und öffnet, ← → wandern.
- **277 · Abtippblatt mit festem Format 11 : 9.** Entwurf: Blatt richtet sich nach dem Bild. App: Festes Blatt 11 : 9 (höchstens 1560 px); hoher Ausschnitt rollt in seiner Hälfte; „Danach:“ und Knöpfe immer am unteren Rand. Grund: „Danach“ und Bilanz müssen sichtbar sein.
- **278 · Notierzeit groß vor der Leiste.** Entwurf: Notierzeit klein. App: Notierzeit groß vor der Leiste über dem Abtippblatt.
- **279 · Schmale Kacheln ab 51 Einträgen.** Entwurf: nicht gezeichnet. App: Ab 51 Einträgen schmale Kacheln in Zeilen zu 50.
- **280 · Bild auf / Bild ab blättern.** Entwurf: nicht gezeichnet. App: Blättern beim Abtippen und bei der Bildbeschreibung; Bild ab bestätigt „Nur Scan“ nicht und endet beim letzten Eintrag.

### Ohne Bildschirm im Entwurf

- **281 · Kontextblätter.** Entwurf: nicht gezeichnet. App: Folgen text-tagebuch: Text ohne Scan mit „Text ohne Scan.“ links; Datei als Kontext mit Bild links, „Titel“/„Entstanden“ rechts.
- **282 · „Text löschen…“ am Kontext ohne Scan.** Entwurf: nicht gezeichnet. App: Zusätzlicher Befehl „Text löschen…“.
- **283 · Foto-Blatt „Bildbeschreibung“.** Entwurf: nicht gezeichnet. App: Eigenes Blatt je Foto, folgt text-tagebuch: links das Bild, rechts das Feld; Strg Enter geht zum nächsten Motiv.
- **285 · „Beschreibung von F-002 übernehmen“.** Entwurf: nicht gezeichnet. App: Unter dem Feld „Bildbeschreibung“ steht das Motiv davor als kleines Bild mit dem Anfang seiner Beschreibung („Ganz zeigen“ klappt sie auf), darunter in derselben Fläche die Angebote: stapeln und, solange das Feld leer ist, die Beschreibung übernehmen. Neben jedem Knopf steht, was daraus wird (ein Motiv, oder nur der Text kopiert).
- **286 · Bildstapel („Mit F-002 stapeln“).** Entwurf: nicht gezeichnet. App: Echte Bildstapel im Foto-Blatt und im Material („Auf ein anderes Foto stapeln…“, „Stapeln“); folgt dem „weiteren Bild“ einer Tagebuchseite.
- **287 · „Motiv“ und „Foto“ als Zählwörter.** Entwurf: nicht gezeichnet. App: „Motiv 3 von 14 · Foto 2 von 3“, „Nächstes Motiv“, „Voriges Motiv“.

## Vorschau

### Vorschau (`vorschau`)

- **289 · Form vor dem Wortlaut der Tagebuchzeile.** Entwurf: Nur der Wortlaut. App: „Kurzform: …“, „Randnotiz: …“, „nur Scan“ stehen davor; „Volltext:“ entfällt (bleibt in HTML-Datei und .docx). Grund: Sonst wäre eine Kurzform nicht von einem Volltext zu unterscheiden.
- **290 · Tagebuchzeit ohne Sekunden.** Entwurf: „10:56:00“. App: „10:56“; „ca.“ vor geschätzten Zeiten nur im Tooltip. Grund: Tagebuch kennt nur Minuten.
- **291 · Lage des Tagebuch-Scans in der Zeile.** Entwurf: Scan links vom Text. App: Links nur, wenn es genau einer ist und die Zeile mindestens 380 px breit ist, sonst darunter; Fotos höchstens 170 × 128.
- **292 · Zeilen ohne Gegenstück.** Entwurf: nicht gezeichnet. App: „Vorlauf bis 10:02“, „Ende Episode 3 · Nachlauf bis 13:42“, „Leerlauf bis …“, „Video … beginnt“, „Ende der Montage“. Fehlt eine Aufnahme ganz oder an ihrem Anfang im Montagevideo, steht der Grund in einer zweiten Zeile darunter.
- **293 · Band der Episode mit Lagekarte.** Entwurf: „Episode 1 · 10:02 – 10:58“, Zwischenzeiten schraffiert. App: Dazu die Lagekarte; Zwischenzeiten gedimmt; Quellen der Episode im Tooltip.
- **294 · Bild kleiner, dafür ohne Rollen.** Entwurf: Das Bild ist so breit wie die linke Spalte; Zeitleiste und Angaben darunter erreicht man bei 1440 × 900 nur durch Rollen. App: Das Bild nimmt nur die Höhe, die Abspielleiste und Zeitleiste übrig lassen, und steht mittig. Dafür ist die ganze linke Spalte ohne Rollen zu sehen.
- **296 · Mehrere Aufnahmen teilen sich das Bild.** Entwurf: Fall nicht gezeigt. App: Kacheln mit je einem Schildchen; ohne Bild „Nur Ton“ bzw. „Keine Aufnahme an dieser Stelle“; bei Zwischenzeit eine Tafel („≈ 10:58“).
- **297 · Zeitleiste mit Wellenform.** Entwurf: 6-px-Balken; Episodenbalken und S/M kleiner (22 × 19). App: Spuren 20 px mit Wellenform und Kurzzeichen; Episodenbalken 14 px; S/M 24 × 24; Fähnchen als Abspielmarke.
- **298 · „Echtzeit“ statt „ungeschnitten“.** Entwurf: „ungeschnitten“. App: „Echtzeit“; Stundenbeschriftung nach Logik des Viewers.
- **299 · Angaben unter der Zeitleiste.** Entwurf: Angaben wie gezeichnet; verschwinden unter 780 px Höhe. App: Je eine Zeile mit Auslassung, zusätzlich „Forschende“; verschwinden unter etwa 845 px Höhe, nicht mehr bei offenem Kontext. Ob die Angaben wegfallen, richtet sich nach dem Platz im Fenster, nicht danach, ob der Kontext offen ist.
- **301 · Tempo mit zwei Nachkommastellen.** Entwurf: nicht gezeichnet. App: 0,75 und 1,25 mit zwei Nachkommastellen.
- **302 · Offenes Suchfeld in eigener Zeile.** Entwurf: Lupenknopf neben „läuft mit“; das Feld klappt an seiner Stelle auf. App: Der Lupenknopf sitzt wie im Entwurf. Aufgeklappt steht das Suchfeld in einer eigenen Zeile unter „Einsatztranskript“. Grund: Neben der Trefferzahl blieben bei 1440 px sonst rund sechs Buchstaben.
- **303 · Seite im Rahmen fest deutsch.** Entwurf: nicht gezeichnet. App: Zeilen, Schildchen und Hinweise im Rahmen sind deutsch, auch bei englischer Oberfläche. Die Übersetzung der Ausgabe kommt in einem Schritt mit der Übersetzung der Oberfläche.
- **304 · Menü „Ansicht“ des Viewers entfällt.** Entwurf: Menü „Ansicht“ in der Vorschau. App: Entfällt in der App.
- **305 · Befehl „Abspielen oder anhalten“.** Entwurf: nicht gezeichnet. App: Befehl der Leertaste heißt „Abspielen oder anhalten“.
- **306 · „Auf der Zeitachse prüfen“ statt „Uhr abgleichen“.** Entwurf: „Uhr abgleichen“. App: Ohne Uhr als Grund steht „Auf der Zeitachse prüfen“.
- **307 · Fokus auf der Überschrift des Raums.** Entwurf: nicht gezeichnet. App: Die Überschrift bekommt den Fokus nur, wenn er mit dem verlassenen Ort verloren ging; nach „Zurück“ vom Stift liegt er auf der Zeile.
- **308 · Uhrzeit ohne Sekunden im Uhrzeitfeld.** Entwurf: nicht gezeichnet. App: Eine Uhrzeit ohne Sekunden meint auch die erste Minute; getippte Uhrzeit springt auf die Zeile, die in dieser Sekunde beginnt.
- **310 · Stift auch an Einträgen ohne Scan.** Entwurf: nicht gezeichnet. App: Stift auch an Tagebucheinträgen ohne Scan.
- **311 · Hinweis: Original lässt sich nicht abspielen.** Entwurf: nicht gezeichnet. App: Schildchen in der Kachel und zusätzlich Zeile über dem Viewer.
- **312 · Mehr als vier Videos zugleich.** Entwurf: nicht gezeichnet. App: Vier stehen im Bild, zu hören sind alle; in der Bildmitte „Nicht im Bild: V-05“ mit Erklärung. Mehr als vier Videos: #439.
- **313 · Marke „Episoden vorläufig“.** Entwurf: nicht gezeichnet. App: Marke in der Kopfzeile, solange die Zeitachse noch keine Episoden zeigt.
- **314 · Hinweis bei gescheitertem Neubau.** Entwurf: nicht gezeichnet. App: Hinweis über dem Viewer, dass der vorige Stand zu sehen ist, mit „Erneut versuchen“.
- **315 · Spanne unter der Zeitleiste mit Tagen/Sekunden.** Entwurf: nicht gezeichnet. App: Über Mitternacht mit Tagen, innerhalb einer Minute mit Sekunden; auch in der ausgegebenen Datei.
- **316 · „Zwischenzeiten überspringen“ wartet nicht.** Entwurf: Konzept 6.1: wartet auf die Tonanalyse. App: Der Schalter wartet nicht; gesperrt nur ohne Episoden.
- **317 · Gehaltene Tasten.** Entwurf: nicht gezeichnet. App: Umschalter wirken einmal je Druck, Sprünge und Schritte laufen weiter.
- **318 · Einstellungen bleiben über Neubau und Raumwechsel.** Entwurf: nicht gezeichnet. App: Lautstärke, Tempo, Solo, Stumm, Suchtext und Ausschnitt bleiben; Solo/Stumm enden mit dem Einsatz, alles mit dem Neustart.
- **319 · Suche ohne Akzente.** Entwurf: nicht gezeichnet. App: Findet wie die übrigen Suchen: ohne Akzente, „ss“ für „ß“.
- **320 · Strg F beendet zuerst das Vollbild.** Entwurf: nicht gezeichnet. App: Strg F im Vollbild beendet das Vollbild zuerst; nach F1 oder Strg K kehrt der Fokus in den Rahmen zurück.
- **321 · Datum am zweiten Tag.** Entwurf: nicht gezeichnet. App: Über der ersten Zeile jedes Tages steht das Datum, auf der Zeitleiste bei Mitternacht; auch in der HTML-Datei, nicht im .docx.
- **322 · Meldungen mittig am oberen Rand.** Entwurf: Die Attrappe zeigt keine Meldung, und das Konzept legt ihren Ort nicht fest. App: Mittig am oberen Rand des Viewers.
- **323 · Alt + ← gibt es nicht.** Entwurf: Konzept 4.1/4.3: Alt + ← führt zurück. App: Nicht belegt; zurück geht es über „Vorschau“ oder Strg 4.
- **402 · Schildchen im Bild mit Datum und Zeitzone.** Entwurf: Oben links im Bild steht nur die Uhrzeit: „10:41:07“. App: Dort steht „14.09.2026, 10:41:07 Uhr MESZ“, wie in der oberen Leiste des Montagevideos.

### Vorschau mit Kontext (`vorschau-kontext`)

- **324 · Angaben unter dem Kontext-Titel.** Entwurf: „T-02, S. 2 · erwähnt in T-02 · 2 um 10:56“. App: Angaben des Viewers: „Tagebuch T-02 S. 2 (Testperson A) · erwähnt um 10:56“, „Text ohne Scan · entstanden: am Vorabend“.
- **325 · Aufteilung bei offenem Kontext.** Entwurf: 400 / 252 px; läuft bei 1280 waagrecht über. App: Kontext nimmt Platz vom Bild, Lautstärke bleibt; unter 1250 px Bild und Transkript nebeneinander, Leisten darunter, Kontext an der Stelle des Bilds.
- **326 · Zeitangabe der Abspielleiste entfällt schmal.** Entwurf: Entfällt unter 1300 px. App: Entfällt, wenn die Spalte schmaler als 560 px ist (Kontext offen).

### Beispielprojekt (`vorschau-beispiel`)

- **327 · Beispielprojekt samt Band fehlt.** Entwurf: Vorschau am Beispielprojekt mit Band. App: Fehlt; kommt später mit #279.

## Ausgabe

### Erste Ausgabe (`ordner-erste`)

- **328 · Größenspalte vor der ersten Ausgabe leer.** Entwurf: Zeigt schon Größen. App: Leer, solange der Hauptprozess keine Größe kennt; Montagevideo nur „ergibt etwa 2,1 GB“.
- **329 · Satz ohne gelernte Dauer.** Entwurf: „Dauert etwa 20 Minuten …“. App: „Das Montagevideo braucht am längsten. Du kannst währenddessen weiterarbeiten.“
- **331 · „In diesen Ordner noch nicht ausgegeben.“.** Entwurf: nicht gezeichnet. App: Bei neuem Ausgabeordner Hinweis, wo die letzte Ausgabe liegt; Feldspur merkt sich die Ausgabe je Ordner.

### Ausgabe veraltet (`ordner`)

- **335 · Hinweis „Es läuft schon eine Ausgabe“.** Entwurf: nicht gezeichnet. App: Unter den gesperrten Knöpfen steht „Es läuft schon eine Ausgabe: …“. Grund: Ein Tooltip am gesperrten Knopf erschien in der gebauten App nicht.
- **336 · Ergebnis von „Ordner prüfen…“.** Entwurf: nicht gezeichnet. App: Im Raum „Ausgabe“ als Dialog, sonst als Meldung mit „Ansehen“.
- **337 · „gelöscht“ statt „genommen“.** Entwurf: „wird aus dem Ordner genommen“. App: „wird aus dem Ordner gelöscht“, dazu ein Satz mit der Größe. Grund: Es geht um Forschungsdaten; Löschen muss Löschen heißen.
- **339 · Fehlende Dateien mit Namen.** Entwurf: nicht gezeichnet. App: Fehlende Dateien der letzten Ausgabe stehen mit Namen da; fehlen alle, sagt die Karte das.
- **340 · Karte für Einsatz nur aus Pausen.** Entwurf: nicht gezeichnet. App: Sagt die Karte und führt zur Zeitachse (nur noch, wenn Episoden von Hand weggenommen sind).
- **341 · Satz unter der Montage-ID folgt der Wirklichkeit.** Entwurf: Fester Satz. App: „Nur der dritte Block …“ und „das Montagevideo bleibt liegen“ stehen nur da, wenn es stimmt.
- **342 · Textvorschau des Einsatztranskripts entfällt.** Entwurf: Vorschau des Einsatztranskripts im Raum „Ausgabe“. App: Entfällt.
- **343 · Zustand „Einmalig in einen anderen Ordner“.** Entwurf: nicht gezeichnet. App: Nach der Ordnerwahl steht „Einmaliger Ordner“ mit Pfad und „Doch in den Ausgabeordner“, rechts Karte mit „Ausgeben“; vorher startete die Ausgabe sofort.
- **344 · „Einmalig in anderen Ordner ausgeben…“.** Entwurf: „In anderen Ordner ausgeben…“. App: „Einmalig in anderen Ordner ausgeben…“; Hinweis auf der Karte, dass diese Ausgabe woanders liegt.
- **345 · „Prüfsummen einer Ausgabe prüfen…“ immer sichtbar.** Entwurf: Verweis als Teil der Karte. App: Steht immer unter der Karte, nicht als Teil der Karte.
- **346 · Geänderte Datei hält die Ausgabe an.** Entwurf: nicht gezeichnet. App: Hat jemand eine Datei der letzten Ausgabe geändert, hält die Ausgabe an und nennt sie.

### Ausgabe läuft (`ordner-laeuft`)

- **347 · Frage beim Schließen während einer Ausgabe.** Entwurf: nicht gezeichnet. App: Sagt, dass fertige Dateien bleiben und halb geschriebene gelöscht werden.
- **348 · Restzeit fett rechts in der Zeile.** Entwurf: Restzeit unter der Überschrift. App: Fett rechts in der Zeile „3 von 10 Dateien liegen im Ordner“; sonst „Restzeit noch unbekannt“; „der Rechner bleibt wach“ im Hinweis unten.
- **349 · Zeile „Montagevideo“ während der Ausgabe.** Entwurf: „rechnet gerade 10:41 Uhr“. App: „Abschnitt 14 von 46 · Stelle im Einsatztag: 10:41 Uhr“.
- **350 · Kurze Dauern in Sekunden.** Entwurf: Minutenangaben. App: Geschätzte Dauer unter einer Minute in Fünferschritten („etwa 40 Sekunden“); gebrauchte Dauer kurz („13 Sek.“).

### Ausgabe fertig (`ordner-fertig`)

- **351 · Hinweis auf früheren Ordner.** Entwurf: nicht gezeichnet. App: Gelber Hinweis oben auf der Karte: „Der frühere Ordner … liegt noch daneben.“ mit „Früheren Ordner zeigen“. Grund: Vorher grauer Satz unten.
- **352 · Nach der Ausgabe bleibt alles änderbar.** Entwurf: Nach einer Ausgabe nur noch Zeichen, keine Häkchen; Optionen fest. App: Dateiauswahl und Videoeinstellungen bleiben änderbar; gesperrt ist nur die laufende Ausgabe.
- **353 · Weniger Rand unten, anderer Hinweis zum Import.** Entwurf: 24 px Rand. App: 12 px Rand. Der Hinweis nennt jetzt f4 und MAXQDA („… öffnest du direkt in f4 oder importierst es in MAXQDA …“) und ist nicht mehr kürzer als im Entwurf. Grund: Damit bei 1280 × 800 kein Rollbalken entsteht.

### Ausgabe gescheitert (`ordner-fehler`)

- **355 · Fehlender Ausgabeordner wird nicht angelegt.** Entwurf: Konzept 9.4 erlaubte das Anlegen. App: Die Ausgabe hält an und legt den Ordner nicht neu an. Grund: Auf dem Mac besteht /Volumes immer; die Ausgabe landete sonst auf der Systemplatte.
- **356 · Original im Ordner hält die Ausgabe an.** Entwurf: nicht gezeichnet. App: Liegt im Ordner ein Original unter dem Namen einer Ausgabedatei, hält die Ausgabe an.
- **358 · Fehlerkarte bei vollem Systemlaufwerk.** Entwurf: nicht gezeichnet. App: Nennt den Ort und bietet „In anderen Ordner ausgeben…“ nicht an; scheitert das Video in 540p, wird 360p angeboten. Grund: Ein anderer Ordner hilft dort nicht.
- **359 · Ordner verschwindet während der Ausgabe.** Entwurf: nicht gezeichnet. App: Der Fehler sagt das und bietet neuen Versuch und anderen Ordner an.
- **360 · „liegen schon im Ordner“ ohne „und bleiben dort“.** Entwurf: „… und bleiben dort“. App: „6 von 8 Dateien liegen schon im Ordner.“ Grund: Darunter kann stehen, was die nächste Ausgabe löscht.
- **361 · „Im Finder zeigen“ (Windows „Im Explorer zeigen“, Linux „Im Dateimanager zeigen“).** Entwurf: nicht gezeichnet. App: Knopf, wenn eine Datei im Weg liegt oder noch offen ist; auch in „Alle Einsätze ausgeben“.

### Ohne Bildschirm im Entwurf

- **363 · HTML-Datei am Handy unter 440 px.** Entwurf: nicht gezeichnet. App: „Tempo“ und „Tonspuren“ stehen nur als Zeichen bzw. Zahl da. Grund: Damit die Uhrzeit Platz hat.
- **364 · Leisten des Montagevideos.** Entwurf: nicht gezeichnet. App: Oben links „TT.MM.JJJJ, HH:MM:SS MEZ“ statt festem Datum hinter dem Einsatznamen; bei Enge entfällt erst der Gerätename; „Echtzeit“/„Episoden“ stehen immer ganz da. Das Kürzel der Zeitzone ist hier in Ordnung.
- **365 · Ordnerdialoge des Systems.** Entwurf: nicht gezeichnet. App: „Ausgabeordner wählen“ mit „Diesen Ordner nehmen“ bzw. „Hier ausgeben“; „Wohin soll der Projektordner?“ entfällt.
- **366 · Sätze zum nicht gefundenen Ausgabeordner.** Entwurf: nicht gezeichnet. App: „Feldspur findet den Ausgabeordner … nicht.“ und „Es wird schon ein Ausgabeordner geprüft.“ je mit Rat.
- **367 · HTML-Datei ohne Schildchen über dem Video.** Entwurf: Konzept 8.5 nennt Schildchen. App: Keine Schildchen; Uhrzeit im Feld der Abspielleiste, Montage-ID unter der Zeitleiste. Grund: Das Montagevideo trägt die Angaben in seiner oberen Leiste.
- **368 · HTML-Datei behält vollen Wortlaut der Zeilen.** Entwurf: Vorschau zeigt die Kurzform. App: Die Datei behält den vollen Wortlaut; Stift, „Lage unsicher“ und „Uhr abgleichen“ gibt es nur in der App.
- **369 · Teile nur in der HTML-Datei.** Entwurf: Ohne Bild im Entwurf. App: Eigener Kopf, Menü „Ansicht“, „Stelle kopieren“, Vollbild, Tastenkürzel-Dialog, „Erweiterte Tonspurkontrolle“ als Punktreihe, Zeile „Tonspuren“. Grund: Im Kleid der App gebaut.
- **370 · Kopf des Einsatztranskripts in der HTML-Datei.** Entwurf: nicht gezeichnet. App: Wie in der Vorschau: Überschrift, Lupe statt offenem Suchfeld, „läuft mit“, „Kontext · ohne Uhrzeit“.
- **371 · HTML-Datei in schmalen Fenstern.** Entwurf: Konzept: eine Spalte unter 860 px. App: Eine Spalte unter 600 px (Seite rollt, Video haftet oben); 600 bis 1034 px Bild und Transkript nebeneinander. Grund: So bleibt der Text neben dem Bild im Blick.
- **372 · Wortlaut für Außenstehende in der HTML-Datei.** Entwurf: nicht gezeichnet. App: „Echtzeit (ungeschnitten, so lang wie der Einsatz)“, „Zwischenzeit (Zeit zwischen den Episoden)“, „Aufnahmebeginn, Zwischenzeiten“ im Menü.
- **373 · Begleitprotokoll: zwei neue Spalten.** Entwurf: nicht gezeichnet. App: „Original bei der Ausgabe“ und „Offene Punkte“; Spalte „Art“ deutsch; Dauern als h:mm:ss. Grund: Damit stimmen die Sätze aus dem Entwurf („stehen so im Begleitprotokoll“).
- **374 · Namen bei gleichem Tag und Titel.** Entwurf: nicht gezeichnet. App: Der spätere Einsatz heißt in Ordner und Dateien „…_Wochenmarkt-2“.
- **375 · Ganzer Ton als Pause: Echtzeit.** Entwurf: nicht gezeichnet. App: Zählt bei „Nach Episoden“ der ganze Ton als Pause, läuft der Einsatz in Echtzeit.
- **376 · Begleitprotokoll ohne Rechnerpfad.** Entwurf: Voller Pfad. App: „Originalpfad (letzter Ordner und Datei)“ im Begleit- und Änderungsprotokoll der Ausgabe; in der App bleibt der volle Pfad.
- **377 · Schnittliste behält volle Pfade.** Entwurf: nicht gezeichnet. App: Die Schnittliste behält den vollen Pfad; die LIESMICH weist darauf hin. Grund: DaVinci Resolve öffnet die Originale von dort.
- **378 · Tonspur-Assistent in Safari kürzer.** Entwurf: nicht gezeichnet. App: Wo der Browser die Tonspuren selbst umschaltet, fehlen „Video freigeben“ und „Warum ein Extra-Schritt?“; Knopf „Video freigeben…“ im letzten Schritt.
- **379 · Freigabe öffnet sich von selbst.** Entwurf: nicht gezeichnet. App: Sind mehrere, aber nicht alle Geräte gewählt, öffnet sich die Freigabe; bis dahin „Zu hören: Mischung, das Video ist nicht freigegeben“.
- **380 · Viewer meldet nicht abspielbare Spuren.** Entwurf: nicht gezeichnet. App: Meldet nach fünf Sekunden und kehrt zur Mischung zurück.
- **381 · Kopfzeile der HTML-Datei auf Grundlinie.** Entwurf: nicht gezeichnet. App: Titel, Datum und „Feldspur“ stehen auf einer Grundlinie statt Mittellinie.

## Überall

### In der ganzen App

- **Abspielen mit F4 statt Esc (Zuri, 27.12.2026, ohne Nummer).** Entwurf: In der Transkription spielt Esc ab und hält an (Tastenleiste, „Alle Tasten“, Hilfe bei leerer Aufnahme). App: Esc spielt nirgends ab, es schließt, bricht ab und beendet eine Zeile in Arbeit. F4 spielt in jedem Raum ab und hält an, auch beim Tippen und in der großen Ansicht. F8 und F9 springen in jedem Raum 5 s zurück und vor, F3 und F5 ebenso (nur in „Alle Tasten“ genannt). Leertaste und Pfeiltasten bleiben in Zeitachse und Vorschau. Die ausgegebene HTML-Datei behält ihre Tasten. Grund: Esc hatte zwei Bedeutungen, und F3, F4, F5 sind aus dem Programm f4 vertraut.
- **Esc verlässt Textfelder, der Text bleibt (Zuri, 27.12.2026, ohne Nummer).** Entwurf: nicht gezeichnet. App: In der Transkription verlässt Esc auf den Blättern Foto, Tagebuch und Kontext jedes Textfeld, in der Zeitachse den „Titel“ eines Kontext-Eintrags und die „Begründung“ in „Zu entscheiden“. Der Text wird gespeichert, der Fokus geht auf den Bereich um das Feld. Felder für Uhrzeiten und Notizen zur Datei verwerfen mit Esc wie bisher. Grund: Danach gelten die Buchstabentasten des Raums.
- **Suchtreffer wählt die ganze Stelle aus (Zuri, 27.12.2026, ohne Nummer).** Entwurf: nicht gezeichnet. App: Stehen mehrere Suchwörter im Text beisammen, ist nach dem Öffnen des Treffers die ganze Stelle ausgewählt, sonst die Stelle mit den meisten Wörtern nebeneinander.
- **383 · Meldung mit Schließen-Kreuz.** Entwurf: Meldung ohne Schließen-Kreuz. App: Meldung mit Kreuz. Grund: Tastaturbedienung.
- **384 · Mac-Menü ohne Leertaste, Entf, Esc.** Entwurf: Tasten stehen neben ihren Menüeinträgen. App: Auf dem Mac stehen Leertaste, Entf und Esc nicht mehr im Menü; sie stehen an Knöpfen und in der Tastenübersicht.
- **385 · Esc bei offenem Tooltip.** Entwurf: nicht gezeichnet. App: Esc wirkt sofort auf den Befehl und schließt den Tooltip nebenbei; gilt in allen Räumen.
- **386 · Meldung „Rückgängig“ verschwindet mit nächstem Schritt.** Entwurf: nicht gezeichnet. App: Höchstens eine solche Meldung steht da; gilt in allen Räumen.
- **387 · „Kontext gelöscht“ als Schritt im Verlauf.** Entwurf: nicht gezeichnet. App: Eigener Schritt im Verlauf; Fotos im Kontext zählen nicht mehr in der Zeile „Fotos“.
- **388 · Rückfrage beim Schließen mit Ungespeichertem.** Entwurf: nicht gezeichnet. App: Systemdialog „Nicht alles Getippte ist gespeichert.“ mit „Zurück“ und „Trotzdem schließen“; gilt in allen Räumen.
- **389 · Rückfrage beim Öffnen eines anderen Projekts.** Entwurf: Fall nicht im Entwurf. App: Getipptes wird zuerst gesichert; gelingt das nicht, fragt derselbe Dialog mit „Trotzdem öffnen“.
- **390 · Kürzel der Tagebucheinträge zählen je Scan.** Entwurf: nicht gezeichnet. App: „T-02 · 2“ zählt je Scan ab 1, Einträge ohne Scan zusammen („T · 1“); gilt überall.
- **391 · Englisch: „export“ und „field session“.** Entwurf: Älterer Glossareintrag „output“. App: „export“ für Ausgabe und „field session“ für Einsatz, überall.
- **403 · Leiste links zeigt den Stand der Einsätze nicht.** Entwurf: In der Leiste links steht neben jedem Einsatz ein Zeichen: ein Häkchen, wenn er fertig ausgegeben ist, ein gelber Punkt, wenn noch etwas offen ist. App: Die Einsätze stehen ohne Zeichen da. Den Stand sieht man nur im Feldkalender der Übersicht. Die Zeichen im Entwurf sind nicht selbsterklärend und stören das Menü „⋯“.

## Beim Angleichen in 8.5 anders gebaut

Diese Punkte folgen dem Entwurf bis auf das Genannte.

- **73 · Bild am Dateinamen.** Statt einer Lupe zeigt der Dateiname eines Fotos oder Bildscans das Bild größer, solange der Zeiger darauf ruht oder die Auswahlbox der Zeile den Fokus hat.
- **81 · Hinweis der Auswahlleiste.** Er steht rechts in derselben Zeile, nicht in einer zweiten. Eine zweite Zeile verschöbe die Liste.
- **83 · Geräte beim Ziehen.** Jedes Gerät zeigt nur seine ersten drei Dateien und darunter „noch 4 Videos“, auch das, aus dem gezogen wird (#446; im Entwurf nur Geräte ohne gezogene Datei). So sieht man, was darin steckt, und beim Überfahren springt nichts. Geräte mit höchstens drei Dateien bleiben ganz.
- **36, 75 · Hinweise.** Sie tragen ein Warnzeichen, damit der Ton nicht nur an der Farbe hängt.
- **195 · Reihenfolge der Aufnahmen.** Der Entwurf sortiert nach Kürzel und bietet keine Wahl. Die App hat über der Liste die Wahl „Reihenfolge“ mit „nach Zeit“ (Vorgabe) und „nach Kürzel“.
- **332 · Größen.** Dateigrößen stehen als „kB“ mit kleinem k, das ist die richtige Einheit.
- **333 · „Seitdem geändert“ bei Uhren über Anker.** Die App nennt, wie viele Anker neu oder gelöscht sind, nicht den Versatz vorher und nachher.
- **333 · „Seitdem geändert“ bei Dateien.** Die App nennt, was an welchen Dateien anders ist („Lautstärke von A-01“). Arbeitsnotizen nennt sie nicht, denn sie stehen in keiner Ausgabe.
- **338, 357 · Knopf zum Schließen auf den Karten der Ausgabe.** Der Entwurf zeichnet auf der Fehlerkarte keinen. In der App ist „Abbrechen“ der letzte Knopf der Fehler- und der Haltekarte. Auf der Karte „Ausgabe abgebrochen.“ heißt er „Verstanden“ (Zuri, Runde 2): Dort ging nichts auf, also schließt sich auch nichts.
- **354 · Satz unter „Der Ordner steht.“** Statt „Der Ordner erklärt sich selbst. Du kannst ihn so weitergeben.“ steht dort „Den Ordner kannst du so weitergeben – er ist selbsterklärend. Für eine andere Ausgabe ändere links die Auswahl.“

## Offen für die Politur (Stufe 9)

Diese Stellen dürfen sich in Stufe 9 noch ändern, frei vom Entwurf.

- **1 · „Beispielprojekt öffnen“ fehlt auf dem Start.** Entwurf: Start bietet „Beispielprojekt öffnen“ an. App: Fehlt. Grund: Ein Beispielprojekt gibt es noch nicht (Issue #279).
- **3 · Start und Verlauf nennen den Scan.** Entwurf: nicht gezeichnet. App: „Transkription von T-02“: genannt wird der Scan, nicht der Eintrag.
- **8 · „Beispielprojekt öffnen“ fehlt auf leerem Start.** Entwurf: Leerer Start bietet „Beispielprojekt öffnen“ an. App: Fehlt. Grund: Ein Beispielprojekt gibt es noch nicht (Issue #279).
- **17 · Kopf eines neuen Einsatzes.** Entwurf: Kopf des neuen Einsatzes wie in der Attrappe. App: Kopf mit Name, Datum und Ort als drei Felder auf einer Zeile.
- **23 · Einsatzdaten: Dialog länger, rollt.** Entwurf: Ein Dialog, der ganz ins Fenster passt: Name, Datum, Ort, Zeitzone, „Dabei waren“, Angaben zum Datensatz. App: Dazu „Tagebuch reicht zurück“ und „Weitere Angaben“, unter jedem Feld ein Hilfetext. Der Dialog füllt die Fensterhöhe und rollt.
- **30 · Eintrag „Handbuch“ nennt die Stelle nicht.** Entwurf: Erster Eintrag „Handbuch: Zeitachse, Uhren“ mit dem Zusatz „öffnet an dieser Stelle“. App: Der Eintrag heißt „Handbuch im Browser öffnen“ und nennt keine Stelle. Das Handbuch öffnet trotzdem am Abschnitt des offenen Raums.
- **34 · Ziffern für Spuren nicht einzeln im Tastenblatt.** Entwurf: nicht gezeichnet. App: Ziffern 1 … 9 und 0 stehen weder einzeln im Tastenblatt noch im Menü; „Bearbeiten“ und „Suchen“ des Raums im Menü „Bearbeiten“.
- **86 · Uhrzeitfeld höher als „Abspielen“.** Entwurf: Uhrzeitfeld so hoch wie der Knopf „Abspielen“. App: Feld etwas höher (Baustein PlainTimeInput).
- **92 · Laufende Suche nach Vorschlägen.** Entwurf: Laufende Suche nicht gezeichnet. App: Zähler, Balken und „Abbrechen“ an der Stelle des Knopfs. Grund: Bleibt im Kopf, nichts springt.
- **96 · Schild „rückt … später“ kann ein Foto verdecken.** Entwurf: Wie gebaut, ohne Überdeckung gezeichnet. App: Das Schild „rückt 1:03 Min. später“ auf der Spur kann bei dicht liegenden Dateien ein Foto verdecken.
- **119 · „Am Beispielprojekt üben“ fehlt.** Entwurf: „Wie funktioniert das?“ bietet „Am Beispielprojekt üben“. App: Fehlt („Im Handbuch weiterlesen“ ist da). Grund: Ein Beispielprojekt gibt es noch nicht.
- **134 · Hinweis auf Pfeiltasten im Feinabgleich.** Entwurf: Kein Hinweis auf Tasten. App: Hinweis „Mit ← und →“. Grund: Sonst ist der Tastaturweg nicht zu finden.
- **175 · Seitenleiste rollt bei 1440 × 900.** Entwurf: Zeile mit den Tasten ist sichtbar. App: Die Tastenzeile liegt knapp unter dem Rand, die Leiste rollt. Grund: Schrift und Abstände aus den Tokens sind größer als im Entwurf.
- **226 · Wiedergabespalte rollt bei 1440 × 900.** Entwurf: Die ganze Wiedergabespalte passt ohne Rollen auf den Bildschirm, bis hinunter zu „Transkript importieren…“. App: Die Spalte rollt. Mit zwei Notizen liegt „Fertiges Transkript?“ mit „Transkript importieren…“ unter dem Rand.
- **399 · Kleine Fenster: abgeschnittene und umbrechende Texte.** Entwurf: Für Fenster unter 1280 Pixeln gibt es keinen Bildschirm im Entwurf. App: Das Fenster ist mindestens 1280 × 720 groß (Zuris Wahl). Dort und bei 125 % Zoom (1024 × 576) ist nichts abgeschnitten oder überlagert. Bei 1024 × 576 bricht „Kontext schreiben, ohne Scan“ in zwei Zeilen, Tabellen in „Projekt und Datensatz“ zeigen jede Zeile als Block, und Tastenhinweise, die nicht passen, fallen ganz weg.
- **262 · Chips unter „Verweist auf“.** Entwurf: Chips in der Farbe der Art, kleiner. App: Tintenfarbe, Höhe gleich Mindestziel. Grund: Kontrast auf dem Chip-Grund.
- **401 · „Auf der Zeitachse ändern“ bleibt unter der Bilanz.** Entwurf: Unter dem Blatt steht nur noch „Das Tagebuch ist abgetippt.“ mit der Bilanz. App: Unter der Bilanz steht weiter die Zeile „Stimmt eine Uhrzeit oder ein Rahmen nicht?“ mit „Auf der Zeitachse ändern“.
- **334 · Verweise unter der Karte brechen um.** Entwurf: Einzeilig. App: Bei 1440 px wie im Entwurf: zwei Verweise in einer Zeile, der dritte darunter. Unter 1280 px und bei langen Namen brechen sie früher um.
