# Modul `platform`

**Wofür:** Die Naht der Oberfläche nach außen. Alles, was von außerhalb kommt (Hauptprozess, Dateidialoge,
Medienwerkzeuge), läuft hier durch, und nur hier steht `window.feldspur`. Dazu der Zustand, den Räume teilen oder
der sie überdauert: die Wiedergabe und die Bauform für den Store eines Raums.

**Nach außen** (`index.ts`):

- `bridge()`: die echte Schnittstelle, für `main.tsx`.
- `PlatformProvider`, `usePlatform()`: stellt sie bereit und holt sie.
- `fakePlatform(aufrufe)`: Attrappe für Tests und die Zustandsgalerie. Ein nicht vorgesehener Aufruf wirft.
- `createQueryClient()`, `projectQuery()`, `setProject()`: der Projektstand im Zwischenspeicher von TanStack Query.
  `setProject()` wirft bei einem anderen Projekt alles weg, was zum alten gehörte.
- `historyQuery()`: die Schritte, die Rückgängig und Wiederholen als Nächstes träfen. Wird als Einziges nach jeder
  Mutation neu gefragt, weil keine Antwort es mitbringt. `sessionViewQuery()` holt die Ansicht eines Einsatzes, `setSessionView()` setzt sie ein.
- `staleOtherSessions()`: nach einem Schritt, der über den offenen Einsatz hinausreicht (Dateien in einen anderen
  Einsatz, Rückgängig), gelten die Ansichten der anderen Einsätze als veraltet.
- `collectingQuery()`: das laufende Einsammeln (Fortschritt, „bricht ab“); `collectedQuery()`: wie das letzte
  Einsammeln eines Einsatzes ausging. Beides wird nie geholt. `collectMutation()` ist das Einsammeln selbst für
  `useMutation` und schreibt als Einziges mit, was der Hauptprozess meldet; `cancelCollecting()` bricht ab,
  `dismissCollected()` räumt die gelesene Notiz weg, `keepOtherDay()` die Frage nach einem anderen Tag.
- `originalsRunQuery()`, `setOriginalsRun()`: was an den Originalen eines Einsatzes läuft (prüfen, suchen) mit
  Fortschritt; `originalsOutcomeQuery()`, `setOriginalsOutcome()`: wie der letzte Lauf endete;
  `projectOriginalsRunQuery()`, `setProjectOriginalsRun()`: dasselbe für das ganze Projekt.
- `projectOriginalsQuery()`, `setProjectOriginals()`, `invalidateProjectOriginals()`: wie die Originale des ganzen
  Projekts stehen (Seite „Originaldateien“).
- `researchersQuery()`, `setResearchers()`: die Forschenden des Projekts mit ihren Geräten.
- `recentProjectsQuery()`, `citationQuery()`: zuletzt geöffnete Projekte und die Version der laufenden App.
- `readStored()`, `writeStored()`: was sich die Oberfläche auf diesem Rechner merkt (`localStorage`); ohne Speicher
  gelten die Vorgaben.
- `playback`, `usePlayback()`, `onPosition()`: die Wiedergabe (Position, läuft oder steht), außerhalb von React.
- `useMediaAddress()`, `MediaAddressProvider`: die Adresse eines Originals für `<img>`, `<audio>`, `<video>`; die
  Zustandsgalerie setzt dort ein Ersatzbild ein.
- `createRoomStore()`, `resetRoomStores()`: Store eines Raums aus Anfangszustand und reiner Ablauf-Funktion.

**Regeln:**

- Der Hauptprozess hält die Wahrheit. Nach jeder Änderung schickt er eine fertige Ansicht zurück; die wird
  eingesetzt, nicht nachgeladen. Nur dieses Modul schreibt in den Zwischenspeicher.
- Über die Brücke gehen Zahlen und Texte, keine `Temporal`-Objekte (sie überstehen IPC nicht).
- Zustand (die Bibliothek) und Immer stehen nur hier und in den `store.ts` der Räume
  (Lint: `feldspur/library-homes`). Ein Store zeigt nach außen benannte Aktionen oder `send`, nie `setState`.
