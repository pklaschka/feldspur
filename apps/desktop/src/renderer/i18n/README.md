# Modul `i18n`

**Wofür:** Die Sprache der Oberfläche. Deutsch ist die Quelle, Englisch die Übersetzung. Die Bibliothek ist Lingui
(entschieden am 02.12.2026 nach einem Vergleich mit Paraglide).

**Nach außen** (`index.ts`): `I18nRoot` (stellt den Katalog bereit), `setLocale`, `LOCALES`, `Locale`,
`APP_NAME` für Namen, die nie übersetzt werden, `SOURCE_KIND_COUNT` und `SOURCE_KINDS` für die Zählwörter der Arten von Dateien
(„5 Fotos“), die mehrere Module gleich schreiben (das Symbol je Art ist `SOURCE_KIND_ICON` in `platform`), die Wörter
des Änderungsprotokolls aus `changeLogTexts.ts` (`formatStepName`, `formatRowChange`, `formatFieldName`,
`formatChangeLogValue`; „Projekt und Datensatz“ und „Ausgabe“ schreiben sie gleich) und die Formate aus `format.ts`: `formatDate` für einen Kalendertag in der
Sprache der Oberfläche, `formatDurationDigits` für eine Dauer wie auf einer Uhr („19:04“, „1:19:04“) und
`formatDurationWithUnit` für dieselbe Dauer mit ihrer Einheit in einem Satz („19:04 Min.“, ab einer Stunde „1:19:04
Std.“; mit Tagen davor `formatDurationWithDaysAndUnit`). Eine Einheit hinter Ziffern schreibt nur diese Funktion.
Ausnahme sind Sekunden unter der Genauigkeit einer Uhr: `formatSecondsDigits` schreibt nur die Zahl („0,1“, „+0,30“),
das „s“ dahinter steht im Satz, weil `Intl` „Sek.“ schriebe, wo der Entwurf „s“ hat. Wie genau eine Zeit bekannt
ist, schreibt nur `uncertainty.ts`: `formatUncertainty` für ein ± mit Einheit („0,1 s“, „1 s“, „5 Min.“) und
`formatPrecisionChoice`/`getPrecisionChoices` für die Wahl der Genauigkeit („auf 1 s“, „auf 5 Min.“), gleich in
Material und Zeitachse.

Die Oberfläche startet vorerst immer deutsch, gleich welche Sprache das System hat. Eine Sprachwahl bietet die App
derzeit nicht an, und nichts wird gemerkt: Ein gemerktes „Englisch“ ließe ohne Wahl keinen Weg zurück. Die englischen
Texte bleiben vollständig, nur Galerie und Tests schalten um (`setLocale`).

Native Datumsfelder (`<input type="date">`) schreiben das Datum in der Sprache, mit der Chromium startet („14.09.2026“
statt „09/14/2026“), nicht nach `lang`. Darum meldet die Oberfläche ihre Sprache dem Hauptprozess (`NativeMenu` in
`shell`, `rememberUILocale`), der sie für den nächsten Start behält und Chromium darin startet (`main/window/ui-locale.ts`).
Nach einem Wechsel der Sprache folgen die Datumsfelder deshalb erst beim nächsten Start.

## Text schreiben

Jeder Text der Oberfläche steht in einem Makro von Lingui. Der deutsche Text steht dabei im Code, nicht hinter
einem Schlüssel; so bleibt eine Komponente lesbar.

```tsx
import { Plural, Trans, useLingui } from "@lingui/react/macro";

const { t } = useLingui();
<h1 title={t`Raum Material`}>
  <Trans>Material</Trans>
</h1>
<Plural value={count} one="# Datei" other="# Dateien" />
```

Text außerhalb einer Komponente (Listen, Befehle) wird mit `msg` nur beschrieben und beim Anzeigen übersetzt:
`label: msg`Zeitachse`` und später `t(room.label)`. Siehe `shell/rooms.ts`.

Die Lint-Regel `feldspur/no-fixed-text` meldet Text und lesbare Attribute (`title`, `aria-label`, `placeholder` …)
außerhalb eines Makros.

## Kommentare für die Übersetzung

Wer übersetzt, sieht nur den Text, nicht das Fenster. Kurze oder mehrdeutige Texte (Knopf, Name einer Taste,
Überschrift), Sätze, die sich auf den Satz davor beziehen, und Platzhalter mit nichtssagendem Namen bekommen deshalb
einen `comment`: wo der Text steht und was gemeint ist, auf Englisch (wie aller Code), unter etwa 80 Zeichen. Ganze, selbsterklärende
Sätze bleiben ohne Kommentar, sonst liest ihn niemand mehr.

```tsx
<Trans comment="Button: copies the technical details of the error to the clipboard">Einzelheiten kopieren</Trans>;
msg({ comment: "{given}: what was typed in", message: `Unbekannte Zeitzone „${given}“.` });
// lingui-set comment="Name of a key as printed on the keyboard"
… ein Block gleichartiger Texte …
// lingui-reset
```

Regeln und Beispiele dazu stehen in den Lingui-Skills (`.agents/skills/lingui-best-practices`,
`enhanced-message-context`, `find-unwrapped-strings`); siehe `AGENTS.md`, Abschnitt „Lingui und Übersetzung“.

## Katalog

- `locales/de.po` und `locales/en.po`. `vp run i18n` zieht beide aus dem Code und räumt Verwaistes weg.
- `vp run check` prüft mit `i18n:check` zweierlei und schreibt nichts: dass der Katalog zum Code passt
  (`lingui check sync --clean`) und dass keine englische Übersetzung fehlt (`lingui check missing --mode catalog`).
  Nach einer Textänderung also `vp run i18n` laufen lassen, die neuen Einträge in `en.po` übersetzen und beide
  `.po`-Dateien mit committen.
- Fehlt eine englische Übersetzung, erscheint in der englischen Oberfläche der deutsche Text. Deshalb lässt die
  Prüfung keine Lücke durch (seit 13.12.2026; vorher stand nach Stufe 3 ein Sprachmix im Fenster).
- Begriffe: `GLOSSAR.md`. Erst dort nachsehen, dann übersetzen.

## Was noch kommt

- Zahlen, Datum und Dauer über `Intl` mit der gewählten Sprache (mit den ersten Bausteinen, die sie brauchen).
- Ein zweiter, eigener Katalog im Hauptprozess für die Texte der Ausgabe. Deren Sprache hängt am Projekt, nicht
  an der Oberfläche (Entscheidung vom 01.12.2026).
- Rückgängig speichert künftig Schlüssel und Werte statt fertiger Sätze.
- Mit dem React Compiler müssen die Makros vor ihm laufen (Babel-Presets von hinten nach vorn:
  `[reactCompilerPreset(), linguiTransformerBabelPreset()]`), sonst steht die Kennung im Fenster.
