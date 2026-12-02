# Modul `platform`

**Wofür:** Die Naht der Oberfläche nach außen. Alles, was von außerhalb kommt (Hauptprozess, Dateidialoge,
Medienwerkzeuge), läuft hier durch, und nur hier steht `window.feldspur`.

**Nach außen** (`index.ts`):

- `bridge()`: die echte Schnittstelle, für `main.tsx`.
- `PlatformProvider`, `usePlatform()`: stellt sie bereit und holt sie.
- `fakePlatform(aufrufe)`: Attrappe für Tests und die Zustandsgalerie. Ein nicht vorgesehener Aufruf wirft.
- `createQueryClient()`, `projectQuery()`, `setProject()`: der Projektstand im Zwischenspeicher von TanStack Query.

**Regeln:**

- Der Hauptprozess hält die Wahrheit. Nach jeder Änderung schickt er eine fertige Ansicht zurück; die wird
  eingesetzt, nicht nachgeladen. Nur dieses Modul schreibt in den Zwischenspeicher.
- Über die Brücke gehen Zahlen und Texte, keine `Temporal`-Objekte (sie überstehen IPC nicht).
