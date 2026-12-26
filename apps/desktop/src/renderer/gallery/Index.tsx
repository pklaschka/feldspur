/**
 * Overview of the state gallery: on the left all states by module, on the right the chosen one in its own frame, as the
 * check run opens it individually. Developer page; its texts are not in the catalog.
 */
import { useState } from "react";
import styles from "./Index.module.css";
import { STATES } from "./states.tsx";

const GROUPS = [...new Set(STATES.map((state) => state.group))];

/** Overview of the state gallery: list of all states, next to it the chosen one in its own frame. */
export function Index() {
  const [id, setId] = useState(STATES[0]!.id);
  const [lang, setLang] = useState("de");
  const current = STATES.find((state) => state.id === id)!;
  return (
    <div className={styles.index}>
      <nav aria-label="States" className={styles.states}>
        <h1>Zustandsgalerie</h1>
        <label className={styles.language}>
          Sprache
          <select value={lang} onChange={(event) => setLang(event.target.value)}>
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
        </label>
        {GROUPS.map((group) => (
          <section key={group} aria-label={group}>
            <h2>{group}</h2>
            <ul>
              {STATES.filter((state) => state.group === group).map((state) => (
                <li key={state.id}>
                  <button
                    type="button"
                    data-state={state.id}
                    data-design={state.design}
                    data-shows-loading-placeholder={state.showsLoadingPlaceholder || undefined}
                    aria-pressed={state.id === id}
                    className={styles.state}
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
      <main className={styles.shown}>
        <iframe key={`${id}-${lang}`} title={current.title} src={`?state=${id}&lang=${lang}`} />
      </main>
    </div>
  );
}
