/**
 * Fortschritt einer laufenden Ausgabe im Schritt „Ausgeben“. Den Stand (`ExportJob`) hält
 * `apps/desktop/src/renderer/exportState.tsx` oberhalb der Schritte, damit er einen Wechsel des Schritts oder des
 * Einsatzes übersteht.
 */
import { CHECK_STEP, ORIGINALS_STEP, remainingMs, remainingText, type ExportJob } from "../exportState.tsx";
import type { ExportFileProgress, ExportProgress as Progress } from "../../shared/api.ts";
import { hm } from "../format.ts";
import { Button, cx } from "../ui.tsx";
import { checkedText, copiedText, roleOf } from "./text.ts";

/** Laufende Ausgabe: Schritt, Rest, Fortschrittsbalken und Abbrechen. */
export function ExportProgress({ job, onCancel }: { job: ExportJob; onCancel: () => void }) {
  const progress = job.progress;
  const pct = job.percent;
  return (
    <div data-testid="export-progress">
      <div className="mb-1 flex items-center gap-3 text-[0.9rem]">
        <span>{job.cancelling ? "Bricht ab…" : (progress?.step ?? "Vorbereiten")}</span>
        <span className="flex-1" />
        <span className="text-muted tabular-nums">
          {progress?.step === "Montagevideo" && !job.cancelling && `${remainingText(remainingMs(job))} · `}
          {progress?.step === CHECK_STEP && !job.cancelling && `${checkedText(progress)} · `}
          {progress?.step === ORIGINALS_STEP && !job.cancelling && `${copiedText(progress)} · `}
          {pct} %
        </span>
        <Button size="sm" disabled={job.cancelling} onClick={onCancel} data-testid="export-cancel">
          Abbrechen
        </Button>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-sunken"
        role="progressbar"
        aria-label="Ausgabe"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${progress?.step ?? "Vorbereiten"}, ${pct} %`}
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <FileList progress={progress} />
      <p className="mt-2 text-[0.85rem] text-muted">
        {progress?.step === CHECK_STEP || !progress
          ? "Zuerst prüft Feldspur, ob die Originale noch dieselben sind wie beim Einsammeln (schon geprüfte merkt es sich). "
          : ""}
        Du kannst weiterarbeiten oder den Schritt wechseln, die Ausgabe läuft weiter. Änderungen ab jetzt kommen in die
        nächste Ausgabe.
      </p>
    </div>
  );
}

/** Zeichen und Wort je Stand; das Wort steht für Screenreader statt des Zeichens. */
const MARK: Record<ExportFileProgress["state"], { glyph: string; word: string; className: string }> = {
  done: { glyph: "✓", word: "fertig", className: "text-good" },
  kept: { glyph: "✓", word: "unverändert übernommen", className: "text-good" },
  active: { glyph: "●", word: "entsteht gerade", className: "text-accent" },
  pending: { glyph: "○", word: "steht noch aus", className: "text-muted" },
};

/**
 * Dateien der laufenden Ausgabe (Issue #199): fertig (✓), in Arbeit (●), ausstehend (○), mit denselben Beschreibungen
 * wie im Ergebnis. Die erste Zeile ist die Prüfung der Originale. Reihenfolge und Stand meldet der Hauptprozess
 * (`exportSession` in `packages/media/src/export.ts`), so wie die Ausgabe wirklich arbeitet.
 */
function FileList({ progress }: { progress: Progress | null }) {
  const checking = !progress || progress.step === CHECK_STEP;
  const rows: { key: string; state: ExportFileProgress["state"]; name: string; role: string; aside?: string }[] = [
    {
      key: "check",
      state: checking ? "active" : "done",
      name: checking ? "Originale prüfen" : "Originale geprüft",
      role: "gleiche Prüfsumme wie beim Einsammeln",
    },
    ...(progress?.files ?? []).map((f) => {
      const montage = f.state === "active" && f.name.endsWith(".mp4") ? progress?.montage : undefined;
      return {
        key: f.name,
        state: f.state,
        name: f.name,
        role:
          f.state === "kept"
            ? "unverändert übernommen"
            : montage
              ? `Montagevideo, Abschnitt ${montage.part} von ${montage.parts}`
              : roleOf(f.name),
        aside: montage ? `${hm(montage.clockMs)} von ${hm(montage.endClockMs)} Uhr` : undefined,
      };
    }),
  ];
  return (
    <ul
      className="mt-3 grid gap-1 text-[0.88rem]"
      aria-label="Dateien dieser Ausgabe"
      data-testid="export-progress-files"
    >
      {rows.map((r) => (
        <li key={r.key} className="flex min-w-0 items-baseline gap-2.5" data-state={r.state}>
          <span aria-hidden className={cx("w-4 flex-none text-center", MARK[r.state].className)}>
            {MARK[r.state].glyph}
          </span>
          <span className="sr-only">{MARK[r.state].word}:</span>
          <span className={cx("min-w-0 truncate", r.state === "pending" && "text-muted")} title={r.name}>
            <span className={cx(r.state !== "pending" && "font-medium")}>{r.name}</span>
            {r.role && <span className="text-muted"> · {r.role}</span>}
          </span>
          {r.aside && (
            <span className="ml-auto flex-none text-muted tabular-nums" data-testid="export-montage-clock">
              {r.aside}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
