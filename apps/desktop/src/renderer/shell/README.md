# Modul `shell`

**Wofür:** Der Rahmen der App. Hält den Router (der Ort als Adresse), die Leiste mit den fünf Räumen und setzt
Räume und Projekt zusammen. Nur dieses Modul kennt alle anderen.

**Nach außen** (`index.ts`): `App`, die Wurzel der Oberfläche.

**Zustände:** Start (`/`), Raum eines Einsatzes (`/session/<Einsatz>/<Raum>`), lädt, Fehler, nicht gefunden.

Leiste, Kopf, Reiter, Rückgängig, Suche, Hilfe-Menü und Hinweise entstehen in Stufe 2 des Umsetzungsplans (#251).
