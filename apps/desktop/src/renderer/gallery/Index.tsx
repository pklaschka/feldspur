/**
 * Übersicht der Zustandsgalerie: links alle Zustände nach Modul, rechts der gewählte in einem eigenen Rahmen, so
 * wie ihn der Prüflauf einzeln öffnet. Entwicklerseite; ihre Texte stehen nicht im Katalog.
 */
import { useState } from "react";
import { STATES } from "./states.tsx";

const GROUPS = [...new Set(STATES.map((state) => state.group))];

/** Übersicht der Zustandsgalerie: Liste aller Zustände, daneben der gewählte in einem eigenen Rahmen. */
export function Index() {
  const [id, setId] = useState(STATES[0]!.id);
  const [lang, setLang] = useState("de");
  const current = STATES.find((state) => state.id === id)!;
  return (
    <div className="flex h-screen bg-bg text-ink">
      <nav aria-label="Zustände" className="flex w-72 flex-col gap-3 overflow-auto border-r border-line p-4">
        <h1 className="font-serif text-xl">Zustandsgalerie</h1>
        <label className="flex items-center gap-2">
          Sprache
          <select
            value={lang}
            onChange={(event) => setLang(event.target.value)}
            className="rounded border border-line px-1"
          >
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
        </label>
        {GROUPS.map((group) => (
          <section key={group} aria-label={group}>
            <h2 className="text-ink-2">{group}</h2>
            <ul>
              {STATES.filter((state) => state.group === group).map((state) => (
                <li key={state.id}>
                  <button
                    type="button"
                    data-state={state.id}
                    aria-pressed={state.id === id}
                    className="w-full rounded px-2 py-1 text-left aria-pressed:bg-rail aria-pressed:text-rail-ink"
                    onClick={() => setId(state.id)}
                  >
                    {state.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <main className="flex min-w-0 flex-1">
        <iframe key={`${id}-${lang}`} title={current.title} src={`?state=${id}&lang=${lang}`} className="flex-1" />
      </main>
    </div>
  );
}
