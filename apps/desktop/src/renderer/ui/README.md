# Modul `ui`

**Wofür:** Bausteine, die darstellen und nichts vom Fach wissen: kein Einsatz, keine Zeitbelege, kein
Hauptprozess. So lässt sich das Modul später als eigenes Paket herauslösen, etwa für den Viewer.

**Nach außen** (`index.ts`): bisher nur `Placeholder` für Bereiche, die es noch nicht gibt.

**Regeln:** Jeder Baustein trägt Rolle, Name, Fokus und Tastaturbedienung selbst. Bewegung, Farben und Abstände
kommen aus Variablen (`styles.css`, `DESIGN.md`). Vor jedem Baustein Modern Web Guidance befragen (`AGENTS.md`).

Die Bausteine (Knopf, Umschalter, Marke, Blatt, Dialog, Menü, Hinweis, Tabelle, Feld, Taste) entstehen in Stufe 1
des Umsetzungsplans (#251).
