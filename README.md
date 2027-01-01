<!-- Erzeugt aus README.qmd und handbook/ (vp run readme). Bitte dort ändern, nicht hier. -->
<!-- many-files: Git, GitHub, Zenodo und die Werkzeuge suchen ihre Dateien im obersten Ordner. -->
<div align="center">

<img src="packaging/icon.svg" alt="" width="112">

# Feldspur<br><sub><sub><em>Multimediale Feldaufzeichnungen auf einer gemeinsamen Zeitachse zusammenführen</em></sub></sub>

**Zuri Nimca Klaschka** <a href="https://orcid.org/0009-0005-9995-5687"><img src="https://orcid.org/assets/vectors/orcid.logo.icon.svg" width="16" alt="ORCID 0009-0005-9995-5687"></a><br>
Stand: 30. November 2026

[![Handbuch](https://img.shields.io/badge/Handbuch-online-a4441f?labelColor=3a281d)](https://purl.archive.org/feldspur)
[![DOI](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.24289969-5b5d53?labelColor=3a281d)](https://doi.org/10.5281/zenodo.24289969)
[![In Lieferling installieren](https://img.shields.io/badge/macOS-In%20Lieferling%20installieren-a4441f?labelColor=3a281d)](https://pklaschka.github.io/lieferling/?repo=pklaschka/feldspur&install=1)
[![Version](https://img.shields.io/github/package-json/v/pklaschka/feldspur?label=Version&labelColor=3a281d&color=5b5d53)](https://github.com/pklaschka/feldspur/releases)
[![Plattformen](https://img.shields.io/badge/Plattformen-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-5b5d53?labelColor=3a281d)](https://github.com/pklaschka/feldspur/releases)
[![Lizenz](https://img.shields.io/badge/Lizenz-EUPL--1.2%20%C2%B7%20Text%20CC%20BY%204.0-5b5d53?labelColor=3a281d)](LICENSE)
[![CI](https://img.shields.io/github/actions/workflow/status/pklaschka/feldspur/ci.yml?label=CI&labelColor=3a281d&color=44692f)](https://github.com/pklaschka/feldspur/actions/workflows/ci.yml)

</div>

> **Zusammenfassung.** Ethnografische Feldeinsätze hinterlassen im modernen Forschungsfeld Tagebuchseiten, Fotos, Audio- und Videoaufnahmen – oft von vielen Geräten,
> deren Uhren selten übereinstimmen. Wie lässt sich daraus ein Material machen, das sich zeitlich geordnet auswerten
> (und zitieren) lässt? Feldspur ist mein Versuch einer Antwort: ein Open-Source-Programm, das dieses Material nach
> Uhrzeit auf eine gemeinsame Achse legt, jede Zuordnung über sichtbare Zeitbelege nachvollziehbar macht und daraus
> ein Dokument mit Zeitmarken für die Analyse in MAXQDA u. Ä. erzeugt. Im Begleittext beschreibe ich den Auslöser für die Entwicklung, ordne
> Feldspur in bestehende Werkzeuge ein und lege offen, wie es mithilfe generativer KI entstanden ist. Das Handbuch
> führt durch die Arbeit mit dem Programm.
>
> **Schlüsselwörter:** Ethnografie, Feldforschung, qualitative Forschung, Multi-Species-Ethnografie, MAXQDA, Open Science

> [!IMPORTANT]
>
> #### Mit generativer KI entwickelt
>
> Feldspur wird **zu großen Teilen mit generativer KI entwickelt**. Der Großteil des Codes, der Tests und auch der
> Dokumentation wurde von Claude (Anthropic) geschrieben, im Dialog mit mir. Fragestellung, Konzept, Anforderungen und
> Entscheidungen stammen von mir. Feldspur selbst setzt **keine KI** auf Forschungsdaten ein: Es transkribiert nicht
> automatisch, nutzt keine Cloud-Dienste und arbeitet vollständig auf dem eigenen Rechner. Mehr dazu, auch zu meiner
> Haltung zur Nutzung sogenannter KI, im Abschnitt „Entstehung mit generativer KI“.

> [!WARNING]
>
> #### Forschungswerkzeug, (noch) kein Produkt
>
> Feldspur entsteht als Werkzeug für meine eigene ethnografische Forschung. Es richtet sich nach meinen Arbeitsabläufen
> und hat weder stabile Formate noch Support oder Garantien. Projektdateien und Ausgaben können sich zwischen Versionen
> ändern. Wer es ausprobieren möchte, ist herzlich eingeladen. Mit Ecken und Kanten ist aber zu rechnen.
> Fragen, Fehler und Ideen gern in den [Discussions](https://github.com/pklaschka/feldspur/discussions). Wie ich mit
> Beiträgen und Forks umgehe, steht in
> [CONTRIBUTING.md](https://github.com/pklaschka/feldspur/blob/main/CONTRIBUTING.md).

![Zeitachse mit dem erfundenen Testmarkt](docs/zeitachse.png)

Tagebuch abtippen: Rahmen um einen Eintrag ziehen, Notierzeit, Bezugszeitraum und Kurzform oder Volltext eintragen.
Ein Eintrag kann auf einer anderen Seite weitergehen.

![Abtipp-Ansicht mit zwei Einträgen auf einer erfundenen Seite](docs/tagebuch.png)

## Installieren

Am einfachsten installierst du Feldspur mit [Lieferling](https://github.com/pklaschka/lieferling), derzeit nur
unter macOS (Windows und Linux folgen):
**[In Lieferling installieren](https://pklaschka.github.io/lieferling/?repo=pklaschka/feldspur&install=1)**.
Lieferling fragt nach, bevor es Feldspur auf seine Liste setzt, installiert die neueste Version, sucht im Hintergrund
nach Updates und spielt sie mit einem Klick ein. Um die noch nicht signierten Pakete musst du dich dabei nicht kümmern.

Ohne Lieferling liegen die Installationsdateien für Windows, macOS und Linux bei jedem
[Release auf GitHub](https://github.com/pklaschka/feldspur/releases); dort liegt auch das Handbuch als PDF.

Jede Datei einer Release trägt einen signierten Herkunftsnachweis von GitHub: Er belegt, dass sie aus diesem
Repository stammt und dort automatisch gebaut wurde (ab Version 0.4.0). Lieferling prüft ihn selbst. Von Hand geht es mit der
[GitHub CLI](https://cli.github.com):
`gh attestation verify <datei> --repo pklaschka/feldspur --signer-workflow pklaschka/feldspur/.github/workflows/release.yml`.
Der Nachweis zeigt, wo eine Datei gebaut wurde, nicht, dass ihr Code fehlerfrei oder harmlos ist.

## Entstehung mit generativer KI

### Wer was macht

Feldspur wird **zu großen Teilen mit generativer KI entwickelt**. Der Großteil des Codes, der Tests, der Skripte und
der Dokumentation, auch dieses Texts, wurde von Claude (Anthropic) über Claude Code geschrieben, im Dialog mit mir.
Von mir stammen die Fragestellung, das Konzept, die Anforderungen aus der Feldforschung und die Entscheidungen. Ich gebe
die Richtung vor, sehe Ergebnisse durch und probiere sie aus. Jede Zeile Code lese ich allerdings nicht selbst gegen.
Commits, an denen die KI beteiligt war, tragen im Repository eine `Co-Authored-By`-Zeile.

Für die Entwicklung nutze ich ein Claude-Pro-Abo (ca. 21 € im Monat).[^1]
Auch das kann sich nicht jede\*r leisten – es entsteht also ein weiteres diskriminierendes Gefälle in der Forschung.
Und umso wichtiger ist es mir, das Ergebnis als Open Source zur Verfügung zu stellen.

### Was das für die Nutzung heißt

- Der Code kann Fehler enthalten, die weder Tests noch ich bemerkt haben.
- Feldspur ist deshalb bewusst auf Nachvollziehbarkeit gebaut: Originale werden nie verändert und über Prüfsummen
  belegt. Jede Lage auf der Zeitachse wird aus sichtbaren Zeitbelegen berechnet. Automatische Vorschläge (z. B.
  Sync-Anker) zählen erst, wenn sie von Hand bestätigt wurden.
- Feldspur selbst setzt **keine KI** auf Forschungsdaten ein: keine automatische Transkription, keine Cloud-Dienste.
  Alles läuft lokal.

Meine Haltung zur Nutzung sogenannter KI steht ausführlich im
[Begleittext](https://pklaschka.github.io/feldspur/#sec-ki).

## Zitieren und archivieren

Was zitiert wird, hängt davon ab, worauf man sich bezieht. Und weil sich Programm und Text (noch) stark
verändern, gehört zu jeder Angabe die Version oder der Stand.

**Das Programm**, wenn Material mit Feldspur aufbereitet wurde – mit Version oder Commit:

> Klaschka, Z. N. (2026). _Feldspur: Multimediale Feldaufzeichnungen auf einer gemeinsamen Zeitachse zusammenführen_
> (Version 0.5.0) \[Software\]. <https://purl.archive.org/feldspur/repo>

**Diesen Text**, wenn es um Begründung, Einordnung, die Entstehung mit KI oder das Handbuch geht – mit dem Stand,
der oben auf der Seite bzw. auf dem Titelblatt des PDFs steht, z. B.:

> Klaschka, Z. N. (2026). _Feldspur: Multimediale Feldaufzeichnungen auf einer gemeinsamen Zeitachse
> zusammenführen. Begleittext und Handbuch_ (Stand: 30. November 2026). <https://purl.archive.org/feldspur>

**Eine Stelle im eigenen Material**, das mit Feldspur aufbereitet wurde: aus der gesicherten Ausgabe
(Einsatztranskript und Montagevideo), mit der ganzen Montage-ID und der Zeitmarke. Wie das geht, steht im
Handbuch unter „Aus der Ausgabe zitieren“.

Autor\*in: Zuri Nimca Klaschka, ORCID [0009-0005-9995-5687](https://orcid.org/0009-0005-9995-5687).

Die Adressen unter `purl.archive.org` sind dauerhafte Verweise (PURLs). Sie zeigen auf Repository, Webseite und
PDF (`…/feldspur/pdf`) und bleiben gültig, auch wenn diese einmal umziehen. Bitte deshalb diese Adressen nennen
statt der von GitHub. Die Webseite trägt die Zitierangaben mit Stand auch maschinenlesbar, sodass Zotero u. Ä. sie
samt PDF übernehmen können.

Die vollständigen Angaben zum Programm stehen in
[`CITATION.cff`](https://github.com/pklaschka/feldspur/blob/main/CITATION.cff); GitHub bietet daraus „Cite this
repository“ (APA und BibTeX) an. Jedes Release wird auf Zenodo archiviert und erhält dort eine **DOI**. Für das
Programm ist sie die beste Angabe: die **DOI von Version** x (sie steht auf deren Zenodo-Seite), die **DOI für alle
Versionen** [10.5281/zenodo.24289969](https://doi.org/10.5281/zenodo.24289969) (führt immer zur neuesten) nur, wenn
es um Feldspur im Allgemeinen geht. Auch Vorabversionen (etwa 0.3.0-rc.1) erhalten eine eigene DOI. Zenodo archiviert dabei den Quellcode, nicht das PDF dieses Texts. Den Text deshalb mit den Adressen oben und dem
Stand zitieren.

In der App steht die laufende Version unten in der Einsatzliste. **Zitieren…** daneben öffnet den Dialog **Feldspur
zitieren** mit einer fertigen Quellenangabe für genau diese Version, als APA, BibTeX oder nur DOI, und **Zitat
kopieren**. Zunächst steht darin die DOI für alle Versionen. **DOI bei Zenodo nachschlagen** setzt die DOI von
dieser Version ein; erst dann ruft Feldspur die Versionsliste von zenodo.org ab, aus dem Projekt wird nichts
übertragen. Die gefundene DOI merkt sich Feldspur und fragt danach nicht noch einmal.

Feldspur steht unter der [EUPL-1.2](https://eupl.eu/1.2/de/). Dieser Text steht unter
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de).

Für die Spiegelung nach Zenodo ist das Repository dort einmalig zu aktivieren. Danach erzeugt jede veröffentlichte
GitHub-Release automatisch einen Zenodo-Datensatz mit eigener DOI; die Metadaten stehen in [`.zenodo.json`](.zenodo.json),
die Versionsnummer setzt der Release-Workflow (siehe [Releases](#releases)).

## Lizenz

Copyright © 2026 Zuri Nimca Klaschka. Lizenziert unter der **Open-Source-Lizenz für die Europäische Union
(EUPL) v. 1.2**. Der Lizenztext liegt als [`LICENSE`](LICENSE) (englisch) und [`LIZENZ`](LIZENZ) (deutsch) bei;
alle Sprachfassungen sind gleichermaßen verbindlich, siehe auch [eupl.eu/1.2/de](https://eupl.eu/1.2/de/).
Die EUPL ist eine Copyleft-Lizenz: Wer eine veränderte Fassung weitergibt oder als Dienst anbietet, muss den Quellcode
unter der EUPL (oder einer der im Anhang genannten kompatiblen Lizenzen) zugänglich machen.

Mitgelieferte Software Dritter, etwa FFmpeg (LGPL), behält ihre eigenen Lizenzen, siehe
[`packaging/THIRD-PARTY.md`](packaging/THIRD-PARTY.md). Das Installationspaket enthält alle Lizenztexte unter
`resources/licenses`.

## Aufbau

| Paket                              | Inhalt                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [`packages/core`](packages/core)   | Datenmodell (Zod), Zeitbestimmung, Uhrzeiten aus Dateinamen, Projektdatei (SQLite via better-sqlite3 + Drizzle)          |
| [`packages/media`](packages/media) | Einsammeln: Dateiart erkennen, ffprobe/EXIF lesen, SHA-256, Gerätevermutung, Zeitbelege, Import ins Projekt              |
| [`apps/desktop`](apps/desktop)     | Electron-App (React, CSS Modules). Schritte Einsammeln, Abgleichen, Durchsehen (Canvas-Zeitachse), Ansehen, Detailleiste |
| [`scripts`](scripts)               | Entwicklerwerkzeuge                                                                                                      |

Werkzeugkette ist [Vite+](https://viteplus.dev) (`vp`): Vitest, Oxlint, Oxfmt, tsdown, Vite.

Oberfläche: CSS Modules mit den Werten des Designs als Variablen (`apps/desktop/src/renderer/styles`, hell/dunkel),
Bausteine auf HTML-Grundlage (`dialog`, `popover`), Zeitachse auf Canvas (`apps/desktop/src/renderer/rooms/timeline/axis/`) mit einer verborgenen Liste für Tastatur und
Bildschirmleser.

Bewusste Abweichungen vom Tech-Stack-Dokument (mit Zuri abzustimmen):

- **exifr** statt ExifTool: liest Aufnahmezeiten aus JPEG/HEIC ohne Zusatzprogramm. ExifTool kommt dazu, falls RAW
  oder Videos ohne ffprobe-Zeit gebraucht werden.
- **Eigene Lautstärkekurve** statt FFmpeg-silencedetect: dieselbe Hüllkurve liefert Stille, laute Stellen und
  Klatscher für den Abgleich, ein Durchlauf statt zwei.
- **docx** (9.15.0, MIT) schreibt das Einsatztranskript als Word-Datei, mit eingebetteten Bildern. Kein Zusatzprogramm
  nötig; Pandoc oder LibreOffice wären schwerer mitzuliefern.
- **pdf.js** (`pdfjs-dist`, 6.x) für PDF-Scans in der Aufgabe „Tagebuch“ und in der Vorschau; im Hauptprozess zählt es die Seiten.
- **Schriften Source Sans 3 und Source Serif 4** (`@fontsource-variable/…`, SIL OFL 1.1) liegen in der App, damit sie
  auf jedem System gleich aussehen und ohne Netz laden.

## Begriffe im Code

- **Einsatz** (`FieldSession`): ein Feldtag an einem Ort, wird zu einem MAXQDA-Dokument.
- **Gerät** (`Device`): hat eine Uhr. Genau eins pro Einsatz ist die **Referenzuhr**; für die anderen gibt es eine
  **Abweichung** (`clockOffsetMs`, Geräteuhr minus Referenz, positiv = geht vor).
- **Quelle** (`Source`): eine Originaldatei mit Prüfsumme. Kurzzeichen wie im Begleitprotokoll: `V-01`, `A-01`,
  `F-001`, `T-01`. Originale werden nie verändert. Eine Quelle kann **weiteres Bild** einer Seite oder eines Stapels von Fotos sein (`mainImageId`,
  z\. B. Rückseite oder zweiter Scan) und übernimmt dann deren Zeit, oder eine **Folgeaufnahme** (`continuesSourceId`): ein Gerät,
  das in mehrere Dateien teilt, setzt die vorige Datei nahtlos fort. Folgeaufnahmen erkennt Feldspur beim Einsammeln
  (gleiches Gerät, Beginn = Ende der vorigen ± 3 s, oder GoPro-Kapitel); ohne eigene Zeit beginnt sie am Ende der vorigen.
- **Zeitbeleg** (`TimeEvidence`): eine Angabe, wann eine Stelle der Quelle war: Metadaten, Dateiname, angesagte Uhrzeit,
  Anker oder von Hand. Die Lage auf der Achse wird nie gespeichert, sondern immer aus den Belegen berechnet
  (`resolveTimeline`), damit nachvollziehbar bleibt, worauf sie sich stützt.
- **Sync-Anker** (`SyncAnchor`): „dieser Moment in A = dieser Moment in B“ (Klatschen, Tonspur-Vergleich, von Hand).
  Daraus ergibt sich die Abweichung eines Geräts, oder eine Quelle ohne eigene Zeit erbt ihre Lage.
- **Tonspur-Analyse**: Hüllkurve (100 Werte/s), Leerlauf (Stille ab 5 Min.) und laute Stellen darin (Wachhund) werden
  je Quelle in der Projektdatei zwischengespeichert. Daraus schlägt Feldspur Anker vor: per Kreuzkorrelation bei
  überlappenden Aufnahmen, sonst über Klatscher, bei denen alle Clips eines Geräts gemeinsam über die Uhrabweichung
  abstimmen. Vorschläge zählen erst nach Bestätigung.
- **Episode**: Zeitraum, in dem eine Aufnahme läuft und nicht Leerlauf ist (Lücken unter 5 Min. werden verbunden).
  Dazwischen liegen Zwischenzeiten mit Fotos und Tagebucheinträgen.
- **Geräteuhr**: Abweichung zur Referenzuhr (auch Stunden oder Tage, z. B. „+1 Tag 2:00:00“), dazu optional die
  Zeitzone, auf die die Uhr gestellt war. Als UTC markierte Stempel („…Z“) gelten als UTC. Eine von Hand gesetzte
  Zeit in einem Clip kann die Uhr des ganzen Geräts richten; die übrigen Clips rücken dann mit.
- **Mitschrift** (`TranscriptLine`): von Hand mitgetippte Zeilen zu einer Ton- oder Videoquelle, mit Sprecherkürzel.
  Gespeichert wird die Stelle in der Aufnahme; die Uhrzeit folgt aus dem Abgleich. Kein automatisches Transkript.
- **Ausgabe**: ein Ordner pro Einsatz. Das **Einsatztranskript** (.docx) hat je Zeile eine Zeitmarke `#hh:mm:ss-z#` ins
  Montagevideo und die Uhrzeit dahinter, mit Mitschrift, Fotos und Tagebuch-Ausschnitten (auch aus PDFs). Das
  **Montagevideo** enthält Bild und Ton aller Aufnahmen auf der gemeinsamen Zeitachse (auch, was nicht mitgeschrieben ist; das lässt sich
  in MAXQDA direkt im Video codieren) und blendet ein: Uhrzeit, die laufenden Videos (bis zu vier nebeneinander) mit
  Kurzzeichen, Datei und Stelle im Original, die laufenden Tonquellen und eine **Montage-ID**, die auch im Kopf des
  Einsatztranskripts steht. Der Ton aller laufenden Geräte liegt übereinander (abschaltbar: nur die Hauptquelle). Wahlweise
  nach Episoden (Zeit dazwischen als kurze Tafel) oder in Echtzeit am Stück. Die Einblendungen zeichnet die Oberfläche,
  weil die LGPL-Fassung von FFmpeg keine Schrift setzt; der Schritt „Ansehen“ zeigt dieselbe Montage samt Einsatztranskript ohne Rechnen aus den
  Originalen. Dazu **Dokumentvariablen** (.xlsx) für MAXQDA und ein **Begleitprotokoll** (.csv) mit Herkunft und
  Zeitnachweis jeder Datei. Abwählbar kommen dazu: ein **Viewer** (.html), der Video und Einsatztranskript zusammen im
  Browser zeigt, eine **LIESMICH** (.html) mit den Tabellen für den Methodenteil, das Änderungsprotokoll des Einsatzes
  (.csv) und eine Prüfsummenliste (`manifest-sha256.txt`).
- **Übersicht**: die Ebene über den Einsätzen. Der **Feldkalender** legt alle Einsätze des Projekts auf eine
  gemeinsame Uhrzeit-Achse (auch als SVG), die **Kennwerte** fassen Eingang und Ausgabe der gewählten Einsätze als
  Tabellen für den Methodenteil zusammen. Feldspur zählt und misst dort nur und wertet nicht.
- **Tagebucheintrag** (`DiaryEntry`): Rahmen auf einer oder mehreren Scan-Seiten mit Notierzeit. Der
  **Bezugszeitraum** reicht vor die Notierzeit zurück (Standard 15 Min. pro Einsatz). Einsatztranskript, Montage, Mitschrift
  und Suche führen den Eintrag an der Notierzeit; der Bezugszeitraum steht als Hinweis dabei.

Alle Uhrzeiten sind Ortszeit des Einsatzes, intern als `PlainDateTimeMs` (Wanduhrzeit in ms, gelesen als UTC). Unsicherheiten
werden als Wurzel der Quadratsumme kombiniert; „sicher“ heißt ± 2 s oder besser bei bekannter Geräteuhr.

## Entwickeln

Voraussetzungen: [Vite+](https://viteplus.dev) (`vp`, bringt Node und pnpm mit), FFmpeg (`ffmpeg`, `ffprobe`) im PATH.

```sh
vp install
vp run check       # Format, Lint, Typen
vp run test        # Vitest; Medien-Fixtures werden zur Laufzeit mit FFmpeg erzeugt
vp run @feldspur/desktop#native   # better-sqlite3 für Electron holen (einmalig)
vp run desktop     # App bauen und starten
vp run e2e         # Rauchtest der App (Linux ohne Bildschirm: xvfb-run -a vp run e2e)
```

Einen Ordner ohne App durchprobieren, z. B. das erfundene Testpaket:

```sh
vp run probe /pfad/1_Rohquellen --reference ZOOM0004.m4a \
  --anchor ZOOM0004.m4a@80=C0012.MP4@20 --diary Tagebuch_S01.jpg@10:12
```

Abgleich mit dem Begleitprotokoll des Testpakets als Test:
`FELDSPUR_TEST_PACKAGE=/pfad/1_Rohquellen vp run test`.

## Handbuch und README

Begleittext und Handbuch liegen als [Quarto](https://quarto.org)-Manuskript in [`handbook/`](handbook) (Text unter
CC BY 4.0). **Diese README wird aus `README.qmd` und denselben Textbausteinen erzeugt**; Änderungen bitte dort machen.
Bauen mit Quarto 1.9 im PATH:

```sh
quarto render handbook                 # Webseite und PDF nach handbook/_site/ (auch: vp run handbook)
vp run readme                          # README.md aus README.qmd neu erzeugen (quarto render + vp fmt)
```

Das PDF setzt das in Quarto enthaltene Typst, LaTeX ist nicht nötig. Die Webseite lädt nichts von fremden Servern
(keine CDNs, keine Webfonts) und setzt keine Cookies; `handbook/check-external.ts` prüft das nach jedem Rendern. Der Workflow
„Handbuch-Webseite“ prüft außerdem, dass README.md zu den Quellen passt, und veröffentlicht die Seite bei Änderungen
auf main über GitHub Pages (einmalig unter Settings → Pages die Quelle „GitHub Actions“ wählen). Bildschirmfotos in
`handbook/images/` zeigen nur erfundene Daten.

## Installationspaket

Die Installer (Windows NSIS, macOS DMG, Linux AppImage) baut der Workflow „Installationspaket“ in GitHub Actions,
von Hand und als Teil jeder Release für alle Plattformen. Pull Requests, die die Paketierung ändern, bauen nur das
Linux-Paket; alle Plattformen mit dem Label `💻 alle-plattformen`. Die Dateien liegen danach drei Tage als Artefakte am
Lauf. Das App-Symbol liegt als [`packaging/icon.svg`](packaging/icon.svg) (Quelle) und `packaging/icon.png` (1024 px,
daraus erzeugt electron-builder `.icns` und `.ico`). Lokal für die eigene Plattform:

```sh
vp run @feldspur/desktop#build
vp run @feldspur/desktop#native
node scripts/fetch-ffmpeg.mjs          # LGPL-FFmpeg; auf macOS wird aus den Quellen gebaut
node scripts/package-desktop.mjs       # --dir: nur entpackt, ohne Installer
```

Mitgeliefert wird die **LGPL-Fassung** von FFmpeg als eigenständige Programme unter `resources/bin`
(Windows/Linux: BtbN-Builds, macOS: eigener Build ohne GPL-Teile). Lizenztexte und Build-Angaben liegen unter
`resources/licenses`, siehe [`packaging/THIRD-PARTY.md`](packaging/THIRD-PARTY.md). Die App findet die Programme dort
von selbst; `FELDSPUR_FFMPEG`/`FELDSPUR_FFPROBE` überschreiben das. Das Paket ist noch nicht signiert.

**Keine echten Forschungsdaten** ins Repository oder in Tests. Fixtures werden erzeugt oder sind erfunden.

## Releases

Versioniert wird nur die App (Tags `v0.2.0`, `v0.2.0-rc.1`); `packages/*` laufen ohne eigene Releases mit.
Eine Release startet von Hand: **Actions → Release → Run workflow**, Version eintragen.

- **Version:** `0.2.0` für ein Release, `0.2.0-rc.1` (oder `-alpha.N`, `-beta.N`) für eine Vorabversion.
- **Sichtbarkeit:** Standard ist „immer veröffentlichen“. Zenodo archiviert jede veröffentlichte Release mit eigener
  DOI, auch Vorabversionen. „immer als Entwurf“ legt sie nur für Personen mit Schreibrechten an; Zenodo archiviert sie
  erst, wenn der Entwurf unter Releases von Hand veröffentlicht wird.
- **Probelauf:** baut alles und zeigt Changelog und Release-Text in der Zusammenfassung, pusht aber nichts.

**Hotfix** (z. B. `0.2.1`, während `main` schon auf `0.3.0` zugeht): kurzlebigen Branch `claude/hotfix-…` vom letzten
Tag anlegen, die Fixes per Cherry-Pick übernehmen und die Notizen als `.github/release-notes/v<version>.md` beilegen
(Cherry-Picks gehören zu keinem Pull Request, die automatischen Notizen fänden sie nicht). Dann den Workflow auf
diesem Branch starten. Commit und Tag landen auf dem Hotfix-Branch, nicht auf `main`; danach den Branch löschen, der
Tag hält die Commits fest. Den Changelog-Abschnitt per kleinem PR nach `main` holen.

Der Workflow prüft und testet zuerst unter Linux, Windows und macOS (die CI prüft Pull Requests und `main`
sonst nur unter Linux, alle Plattformen mit dem Label `💻 alle-plattformen` oder von Hand), schreibt den Abschnitt in [`CHANGELOG.md`](CHANGELOG.md), setzt die Version in
`package.json`, `apps/desktop/package.json`, `CITATION.cff` und `.zenodo.json`, zieht Version und Stand in den
Zitierbeispielen (`handbook/includes/_zitieren.qmd`) und im README-Kopf (`date` in `README.qmd`, `README.md` gleich mit)
nach, committet „Release vX“ auf `main`, taggt, baut die Installer für alle Plattformen und legt die GitHub-Release
mit Installern, `SHA256SUMS.txt` und dem PDF-Handbuch an. Das Handbuch rendert [`handbook.yml`](.github/workflows/handbook.yml) mit Quarto
und hängt es als `Feldspur-Handbuch-<version>.pdf` an, dazu eine Druckfassung mit 3 mm Beschnitt rundum
(`Feldspur-Handbuch-<version>-Druck.pdf`, 216 × 303 mm, Endformat A4; lokal: `vp run handbook:druck`).

**Unveränderliche Releases:** Im Repository ist „Release immutability“ eingeschaltet (Settings → General →
Releases). Eine veröffentlichte Release lässt sich danach nicht mehr ändern: Tag und Dateien bleiben, wie sie sind,
und GitHub stellt dazu eine prüfbare Bestätigung aus (`gh release verify v<version>`). Der Workflow legt die Release
deshalb zuerst als Entwurf an, lädt alle Dateien hoch, vergleicht GitHubs Prüfsummen mit `SHA256SUMS.txt` und
veröffentlicht erst dann. Fehlt etwas, bleibt der Entwurf liegen; ein neuer Lauf ersetzt ihn. Ein Fehler in einer
veröffentlichten Release lässt sich nur mit einer neuen Version beheben (Vorabversion oder Hotfix). Titel und
Release-Text bleiben bearbeitbar.

**Herkunftsnachweise:** Für jede Datei der Release (Installer, Handbuch, `SHA256SUMS.txt`) erzeugt der Job
„veröffentlichen“ mit [`actions/attest`](https://github.com/actions/attest) einen signierten Herkunftsnachweis (Build
Attestation, SLSA-Provenienz über Sigstore), bevor der Entwurf entsteht, und prüft ihn gleich selbst. Signatur-Workflow
ist immer `.github/workflows/release.yml`, auch wenn die Dateien in `package.yml` oder `handbook.yml` gebaut werden.
Lieferling fragt diesen Nachweis für genau die heruntergeladene Datei ab. Von Hand:
`gh attestation verify <datei> --repo pklaschka/feldspur --signer-workflow pklaschka/feldspur/.github/workflows/release.yml`.
Releases vor 0.4.0 haben keine Herkunftsnachweise.

**Einmalig einrichten:** Der Workflow pusht den Commit „Release vX“ mit einem Deploy-Schlüssel auf `main`, weil die
Regel für `main` Statusprüfungen verlangt und nur Deploy-Schlüssel dort als Ausnahme eingetragen werden können.

1.  Schlüsselpaar erzeugen: `ssh-keygen -t ed25519 -N "" -C feldspur-release -f feldspur-release`
2.  Öffentlichen Teil (`feldspur-release.pub`) unter Settings → Deploy keys → Add deploy key eintragen, Titel
    „Release“, Haken bei **Allow write access**.
3.  Privaten Teil (`feldspur-release`) unter Settings → Secrets and variables → Actions → New repository secret als
    `RELEASE_DEPLOY_KEY` speichern. Danach beide Dateien löschen.
4.  Settings → Rules → Regel für `main` → Bypass list → Add bypass → **Deploy keys** → Always allow.

Das Changelog entsteht aus den **Titeln der zusammengeführten Pull Requests**, deshalb sollten die Titel für
Nutzer\*innen verständlich sein. Die Rubrik ergibt sich aus dem Label: `✨ neu`, `📈 verbessert`, `🐛 behoben`, `📖 doku`,
`🔧 intern`; `🙈 kein-changelog` lässt einen PR weg (siehe [`.github/release.yml`](.github/release.yml)). Direkt auf `main` gepushte
Commits erscheinen nicht. Beim Release fasst das Changelog die Abschnitte der zugehörigen Vorabversionen zusammen.

## Noch offen

- Ausgabe: Resolve-Schnittliste in Resolve selbst erproben.
- Code-Signatur (Windows, macOS-Notarisierung).

[^1]:
    Das gilt bis einschließlich Version 0.1.0. Für die
    Weiterentwicklung danach kamen auch größere Claude-Abonnements zum Einsatz.
