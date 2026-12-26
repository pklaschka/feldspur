# Modul `errors`

**Wofür:** Fehler so zeigen, dass Menschen an der App etwas damit anfangen können, und der Entwicklung getrennt
davon sagen, wo sie suchen muss.

Ein Fehler in Feldspur (`FeldspurError`, `packages/core/src/errors.ts`) trägt eine feste Kennung (`code`), sein
Modul (`origin`), eine Art (`kind`) und Werte (`errorParams`), aber keinen Satz für Menschen. Den Satz schlägt dieses
Modul unter der Kennung nach, in der Sprache der Oberfläche.

**Nach außen** (`index.ts`):

- `ErrorNote`: die Meldung an der Stelle, an der der Fehler auftrat. Nimmt, was ein `catch`, eine Abfrage
  (`mutation.error`) oder der Router liefert.
- `getShownError(error, i18n)`: Titel und Hinweis als Text, für eine eigene Stelle (am Feld, in einer Zeile).
- `useErrorToast()`: die Funktion, die einen Fehler als kurze Meldung (`showToast` aus `ui`) zeigt, für `onError`
  einer Mutation und `catch` in einem Handler, wo kein `ErrorNote` Platz hat. Titel und Hinweis stehen darin in
  einer Zeile. `useErrorToast({ persistent: true })` für eine Meldung, die bleibt, bis man sie schließt. Im Rahmen
  eines offenen Projekts zeigt sie keine Meldung für eine Änderung, die die Projektdatei nicht annahm
  (`core/db/save.changeNotSaved`): die sagt das Band „Nicht gespeichert“ des Rahmens, mit „Erneut versuchen“.
- `UnsavedChangesBandContext`: wahr innerhalb des Rahmens, dessen Band solche Änderungen meldet; `shell` setzt ihn.

## Der Weg eines Fehlers

1. Ein Modul meldet seine Fehler an und wirft sie: `const E = defineErrors("main/session", { dateFormat:
   defineInputError<{ given: string }>() })`, dann `throw E.dateFormat({ given })`. Die Kennung ist `main/session.dateFormat`.
2. Der Hauptprozess fängt ihn im Helfer `handle` (`apps/desktop/src/main/ipc/handle.ts`) und antwortet im Umschlag.
3. `platform/bridge.ts` macht daraus wieder einen `FeldspurError`, jetzt mit dem IPC-Kanal. Jeder Aufruf der
   Schnittstelle wirft damit einen `FeldspurError`.
4. `ErrorNote` zeigt den Text zur Kennung.

Mit dem Fehler reisen seine ganze **Ursachenkette** (`causeChain`: `cause` mit dessen `cause`, bei `AggregateError`
auch `errors`; höchstens `CAUSE_DEPTH` Glieder) und, bei einem Sammelfehler, die **Einzelfehler** (`errors`). Beides
steht in den Einzelheiten.

## Gestalt

Die Meldung ist ein `Note` aus `ui`: Eingabe, „läuft gerade“ und „passt nicht zum Stand“ als Warnung, alles andere
als Fehler. „Kopiert“ sagt die gemeinsame Ansagestelle an (`announce`).

## Sammelfehler

Ein Vorgang mit vielen Schritten (Einsammeln, Tonspuren analysieren) bricht bei einem kaputten Schritt nicht ab. Er
sammelt je gescheitertem Schritt einen eigenen Fehler (etwa `media/import.fileUnreadable` mit dem Fehler des Systems
als `cause`) und meldet am Ende einen Sammelfehler mit Anzahl und Gesamtzahl:
`E.filesSkipped({ count, total }, { errors })`. Der Titel sagt „3 von 40 …“, darunter listet `ErrorNote` je
Einzelfehler seinen Titel. Einzelheiten gibt es, sobald der Sammelfehler oder einer darin `outside` oder `createBugError` ist.
Beispiele: `main/ipc/sessions.filesSkipped`, `main/ipc/sync.sourcesNotAnalyzed`.

## Einen neuen Fehler anlegen

1. Im werfenden Modul bei `defineErrors` eintragen; die Art wählen (Tabelle unten).
2. Hat das Modul noch keine Anmeldung, seinen Typ (`export type …Errors = ErrorsOf<typeof E>`) in die Liste
   seines Pakets aufnehmen: `packages/core/src/error-codes.ts`, `packages/media/src/error-codes.ts` oder
   `apps/desktop/src/shared/error-codes.ts`.
3. Den Text in `texts/` eintragen. TypeScript verlangt ihn; `apps/desktop/test/error-texts.test.tsx` prüft, dass
   keine Anmeldung in den Listen fehlt.
4. `vp run i18n` zieht den Text in den Katalog.

| Art              | Wann                                                                  | Die Meldung zeigt              |
| ---------------- | --------------------------------------------------------------------- | ------------------------------ |
| `input`          | Eine Eingabe passt nicht                                              | Titel, selten einen Hinweis    |
| `state`          | Die Handlung passt nicht zum Stand                                    | Titel und Hinweis              |
| `busy`           | Etwas anderes läuft gerade                                            | Titel und Hinweis              |
| `missing`        | Etwas ist nicht mehr da                                               | Titel und Hinweis              |
| `outside`        | Die Umgebung spielt nicht mit (Laufwerk, ffmpeg, Netz)                | dazu Einzelheiten zum Kopieren |
| `createBugError` | Damit hat der Code nicht gerechnet (`createBugError("<modul>", "…")`) | allgemeiner Text, Einzelheiten |

## Regeln für die Texte

- **`title` sagt, was los ist,** in einem ganzen Satz mit Punkt. **`hint` sagt, was sich tun lässt.** Jeder
  Gedanke steht einmal; sagt der Titel schon alles, gibt es keinen Hinweis.
- Keine Schuld („Du hast …“), keine Kennungen, keine Technik im Text. Technik steht in den Einzelheiten.
- Nichts versprechen, was die App nicht weiß: keine vermutete Ursache, kein „deine Daten sind sicher“.
- Ganze Sätze mit benannten Werten (`${given}`), nichts aus Stücken zusammensetzen; Mehrzahl mit `plural`.
- Dieselben Wörter wie überall (`i18n/GLOSSAR.md`).
- Die Einzelheiten (`formatDetails`) sind für die Entwicklung und werden nicht übersetzt.

## Noch offen

- Sätze, die als Ergebnis reisen statt als Fehler (Hinweise zu gelesenen Dateien beim Einsammeln, Befunde der Prüfung der Originale,
  Gründe), sind noch fest deutsch. Sie bekommen dieselbe Form (Kennung und Werte), wenn der jeweilige Raum
  entsteht. Bis dahin stecken sie teils als Wert in einem Fehlertext (`problem`, `reason`).
- Der Hauptprozess hat noch keinen eigenen Katalog. Die wenigen Sätze, die er selbst zeigt (`openErrorText` in
  `apps/desktop/src/main/main.ts`), stehen dort auf Deutsch.
