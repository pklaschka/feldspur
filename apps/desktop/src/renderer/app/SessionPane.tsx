/**
 * Ein Einsatz: Schritte, Detailleiste und alle Dialoge, die dazugehören.
 *
 * Hier liegt die Ansicht des Einsatzes (`SessionView`, gebaut im Hauptprozess von `apps/desktop/src/main/view.ts`).
 * Sie ist der einzige Stand: Ändernde Aufrufe über `window.feldspur` liefern die neue Ansicht mit zurück, und
 * `setView` ersetzt die alte ganz. Die Oberfläche rechnet also keine Lagen selbst nach. Die Schritte und Dialoge
 * bekommen die Ansicht und Rückrufe; welche Quelle gewählt ist und welcher Dialog offen ist, steht ebenfalls hier.
 * `App.tsx` hängt die Komponente mit `key={sessionId}` ein: Ein anderer Einsatz beginnt mit frischem Stand.
 */
import { Tabs } from "radix-ui";
import { Fragment, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ProjectInfo, SessionPatch, SessionView } from "../../shared/api.ts";
import { Collect } from "../Collect.tsx";
import { DiaryEditor } from "../DiaryEditor.tsx";
import { ExportStep } from "../ExportStep.tsx";
import { useExport } from "../exportState.tsx";
import { formatDay } from "../format.ts";
import { importTabText, registerImportView, useImport } from "../importState.ts";
import { Inspector } from "../Inspector.tsx";
import { OriginalsBanner, OriginalsDialog } from "../Originals.tsx";
import { isMac } from "../keys.ts";
import { asPlaces, checkQueue, firstOpen, placesAfter, type Todo } from "../inspector/status.ts";
import { rowStart } from "../review/tracks.ts";
import { Review } from "../Review.tsx";
import { PlaybackProvider } from "../playback.tsx";
import { Preview } from "../Preview.tsx";
import { QuickSearch, useJump, type JumpTargets, type Reveal } from "../SearchDialog.tsx";
import type { Hit } from "../search.ts";
import { SessionDetails } from "../SessionDetails.tsx";
import { SourceActionsProvider, type SourceActions } from "../SourceMenu.tsx";
import { Transcriber } from "../Transcriber.tsx";
import { Watch } from "../Watch.tsx";
import { Sync } from "../Sync.tsx";
import { Button, cx, ErrorBanner } from "../ui.tsx";

import { PREVIEW_STEPS } from "./start.tsx";
import { StrayDropHint } from "./strayDrop.tsx";
import { HistoryGlyph, UndoToast, useHistory, type HistoryState } from "./history.tsx";
import type { Guard, Step } from "../App.tsx";
import { contextFor } from "../context/parts.tsx";

const api = window.feldspur;

/** Füllt die mittlere und rechte Spalte des Rasters von `App.tsx`: `<main>` mit den Schritten, daneben `Inspector`. */
export function SessionPane({
  sessionId,
  initialStep,
  initialReveal,
  guard,
  strayDrop,
  onProject,
  onDeleted,
  onHistory,
  onStep,
  initialJump,
  onJumped,
  onSearchAll,
}: {
  sessionId: string;
  /** Treffer der Suche über alle Einsätze (Issue #207): nach dem Laden dorthin springen wie aus der Suche. */
  initialJump?: Hit | null;
  /** Der Sprung zu `initialJump` ist erfolgt (danach gilt er nicht noch einmal). */
  onJumped?: () => void;
  /** „In allen Einsätzen suchen“ im Suchdialog; fehlt, solange das Projekt nur einen Einsatz hat. */
  onSearchAll?: (query: string) => void;
  /** Schritt, in dem der Einsatz beginnt (Sprung aus der Übersicht); ohne ihn entscheidet der Einsatz selbst. */
  initialStep?: Step | null;
  /** Sprungziel beim Öffnen (Feldkalender in der Übersicht). */
  initialReveal?: Reveal | null;
  guard: Guard;
  /** Zähler aus `useStrayDrop`: Dateien wurden neben „Einsammeln“ gezogen. */
  strayDrop: number;
  onProject: (p: ProjectInfo) => void;
  /** Der Einsatz wurde gelöscht; `p` ist das Projekt danach. */
  onDeleted: (p: ProjectInfo) => void;
  /** Jeder neu gelesene Stand des Verlaufs. */
  onHistory?: (h: HistoryState) => void;
  /** Der offene Schritt (null: noch beim Laden); die App blendet danach den Griff der Seitenleiste ein oder aus. */
  onStep?: (step: Step | null) => void;
}) {
  const [view, setView] = useState<SessionView | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [transcribeId, setTranscribeId] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(initialStep ?? null);
  useEffect(() => onStep?.(step), [onStep, step]);
  const [selected, setSelected] = useState<string | null>(null);
  const [diaryPage, setDiaryPage] = useState<string | null>(null);
  const exporting = useExport();
  const importing = useImport();
  const [searching, setSearching] = useState(false);
  const [originals, setOriginals] = useState(false);
  /** Sprungziel auf der Zeitachse (Suche); n zählt hoch, damit derselbe Sprung erneut greift. */
  const [reveal, setReveal] = useState<(Reveal & { n: number }) | null>(
    initialReveal ? { ...initialReveal, n: 1 } : null,
  );
  const history = useHistory(view, sessionId, guard, setView, onProject, onHistory);
  /** „Lage passt“ läuft: weitere Bestätigungen (zweites Strg+Enter, Doppelklick) bis zur Antwort verwerfen. */
  const confirming = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    void guard(() => api.getSession(sessionId)).then((v) => {
      if (!v) return;
      setView(v);
      setStep((s) => s ?? (v.rows.length ? "review" : "collect"));
    });
  }, [sessionId, guard]);

  // Das Ergebnis eines Einsammelns kommt über `importState.ts` hier an, auch wenn es endet, während ein anderer
  // Schritt offen ist (Issue #258): Der Schritt „Einsammeln“ wird beim Wechsel abgebaut, diese Komponente nicht.
  // Die neue Ansicht stößt auch `useHistory` an; Einsammeln leert den Verlauf, die Knöpfe müssen das zeigen.
  useEffect(() => registerImportView(sessionId, setView), [sessionId]);

  if (!view || !step) return <main className="col-span-2 p-8 text-muted">Wird geladen…</main>;

  /** Antwort eines ändernden Aufrufs übernehmen; nach einem Fehler (`guard` liefert undefined) bleibt die Ansicht. */
  const update = (p: Promise<SessionView | undefined>) => void p.then((v) => v && setView(v));
  const sourceActions: SourceActions = {
    remove: (id) => {
      if (selected === id) setSelected(null);
      update(guard(() => api.removeSource(id)));
    },
    move: (id, target) => update(guard(() => api.moveSource(id, target))),
    mergeDevices: (from, into) => update(guard(() => api.mergeDevices(from, into))),
    setDeviceUtc: (id, utc) => update(guard(() => api.setDeviceUtc(id, utc))),
    setDeviceTimeZone: (id, tz) => update(guard(() => api.setDeviceTimeZone(id, tz))),
    rereadDevice: (id) =>
      void guard(() => api.rereadDevice(id)).then((r) => {
        if (!r) return;
        const missing = r.missing.length ? `nicht gefunden: ${r.missing.join(", ")}` : "";
        if (r.changed) {
          const n = r.changed === 1 ? "1 Quelle geändert" : `${r.changed} Quellen geändert`;
          history.note(missing ? `${n}, ${missing}` : n);
        } else history.info(`Zeitbelege neu gelesen: nichts geändert${missing ? `, ${missing}` : ""}.`);
        setView(r.view);
      }),
    clearDeviceChecks: (id) => update(guard(() => api.clearDeviceChecks(id))),
    setPartOf: (id, mainId) => update(guard(() => api.setPartOf(id, mainId))),
    setSourceKind: (id, kind) => update(guard(() => api.setSourceKind(id, kind))),
    setFollows: (id, prevId) => update(guard(() => api.setFollows(id, prevId))),
    preview: setPreviewId,
    transcribe: setTranscribeId,
    setContext: (id, on) => update(guard(() => api.setContext(`source:${id}`, on))),
    openDiary: setDiaryPage,
  };
  /** Neues Kontextstück als Text ohne Scan; danach gleich gewählt, damit Titel und Text rechts bereitstehen. */
  const createContextText = () =>
    void guard(() => api.createContextText(sessionId, { title: "", text: "" })).then((r) => {
      if (!r) return;
      setView(r.view);
      setSelected(r.key);
    });
  const saveDetails = async (patch: SessionPatch) => {
    const res = await guard(() => api.updateSession(sessionId, patch));
    if (!res) return false;
    setView(res.view);
    onProject(res.project);
    return true;
  };
  const deleteSession = () => void guard(() => api.deleteSession(sessionId)).then((p) => p && onDeleted(p));
  const unsynced = view.devices.filter((d) => !d.isReference && d.offsetMs === null).length;
  const hasRef = view.devices.some((d) => d.isReference);
  const unplaced = view.rows.filter((r) => r.status === "unplaced").length;
  const toCheck = asPlaces(checkQueue(view.rows), view.conflictGroups).length;
  const purpose = new Map<string, string>(PREVIEW_STEPS);
  const steps: { id: Step; n: number; title: string; badge: string | null; warn?: boolean }[] = [
    {
      id: "collect",
      n: 1,
      title: "Einsammeln",
      // Während des Einsammelns der Fortschritt wie bei „Ausgeben“, damit er in jedem Schritt zu sehen ist (Issue
      // #258); die Zahl der Quellen ändert sich bis zum Ende ohnehin nicht.
      badge:
        importing.job?.sessionId === view.session.id
          ? importTabText(importing.job.progress)
          : view.rows.length
            ? `${view.rows.length}`
            : null,
    },
    {
      id: "sync",
      n: 2,
      title: "Abgleichen",
      badge: !view.devices.length
        ? null
        : !hasRef
          ? "Referenz fehlt"
          : view.proposals.length
            ? `${view.proposals.length} zu prüfen`
            : unsynced
              ? `${unsynced} ohne Abgleich`
              : "✓",
      warn: !hasRef || unsynced > 0 || view.proposals.length > 0,
    },
    {
      id: "review",
      n: 3,
      title: "Durchsehen",
      // Dieselben Wörter wie überall: „zu prüfen“ heißt bestätigen, „ohne …“ heißt, es fehlt noch etwas.
      badge: unplaced
        ? `${unplaced} ohne Zeit`
        : toCheck
          ? `${toCheck} zu prüfen`
          : view.episodes
            ? `${view.episodes.length} Episoden`
            : null,
      warn: unplaced > 0 || toCheck > 0,
    },
    { id: "watch", n: 4, title: "Vorschau", badge: null },
    {
      id: "export",
      n: 5,
      title: "Ausgeben",
      badge: exporting.job?.sessionId === view.session.id ? `läuft ${exporting.job.percent} %` : null,
    },
  ];
  const selectedRow = view.rows.find((r) => r.id === selected) ?? null;
  const selectedContext = contextFor(view, selected);
  /** Sprung zu einem offenen Punkt: Schritt wechseln und die betroffene Quelle wählen. */
  const go = (t: Todo) => {
    setStep(t.step);
    if (t.sourceId) {
      setSelected(t.sourceId);
      const r = view.rows.find((x) => x.id === t.sourceId);
      if (t.step === "review" && r?.startMs != null) setReveal((old) => ({ fromMs: r.startMs!, n: (old?.n ?? 0) + 1 }));
    }
  };
  /**
   * „Lage passt“. In Durchsehen geht es danach zur nächsten zu prüfenden Stelle (vorab bestimmt, damit die
   * Reihenfolge der Prüfliste gilt); ist keine mehr übrig, bleibt die Auswahl und der Hinweis sagt es.
   */
  const confirm = (id: string, startMs: number) => {
    if (confirming.current) return;
    confirming.current = true;
    const order = step === "review" ? placesAfter(checkQueue(view.rows), view.conflictGroups, id) : null;
    void guard(() => api.confirmPlacement(id, startMs)).then((v) => {
      confirming.current = false;
      if (!v) return;
      const queue = checkQueue(v.rows);
      if (order && !queue.length) history.note("Alle Stellen geprüft");
      setView(v);
      const next = order && firstOpen(order, queue, v.conflictGroups);
      if (!next) return;
      setSelected(next.id);
      setReveal((old) => ({ fromMs: rowStart(next), n: (old?.n ?? 0) + 1 }));
    });
  };
  const tabContent = "flex-1 overflow-auto px-6 pt-5 pb-8 data-[state=inactive]:hidden";

  return (
    <PlaybackProvider>
      <SourceActionsProvider value={sourceActions}>
        <Tabs.Root
          value={step}
          onValueChange={(v) => setStep(v as Step)}
          // Die Vorschau braucht die ganze Breite (Video und Text nebeneinander); die Detailleiste entfällt dort.
          className={cx("flex min-w-0 flex-col overflow-hidden", step === "watch" && "col-span-2")}
          asChild
        >
          <main>
            <header className="border-b border-line bg-panel px-6 pt-4">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="font-serif text-[1.05rem] text-muted italic">{formatDay(view.session.date)}</span>
                <h1 className="text-[1.6rem] leading-tight font-semibold">{view.session.title}</h1>
                {view.session.place && (
                  <span className="font-serif text-[1.05rem] text-muted italic">{view.session.place}</span>
                )}
                <Button variant="link" size="sm" onClick={() => setEditing(true)}>
                  Einsatzdaten bearbeiten…
                </Button>
                {/* Eigene Zeile in der Mitte statt an der Grundlinie: Symbole haben keine Grundlinie wie Text. */}
                <span className="ml-auto flex items-center gap-0.5 self-center">
                  <span className="flex items-center gap-0.5" role="group" aria-label="Verlauf">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="inline-grid size-7 place-items-center px-0! py-0!"
                      aria-label="Rückgängig"
                      data-testid="undo"
                      disabled={!history.state.undo}
                      title={
                        history.state.undo
                          ? `Rückgängig: ${history.state.undo} (${isMac ? "⌘Z" : "Strg+Z"})`
                          : "Nichts rückgängig zu machen"
                      }
                      onClick={() => history.step(false)}
                    >
                      <HistoryGlyph />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="inline-grid size-7 place-items-center px-0! py-0!"
                      aria-label="Wiederholen"
                      disabled={!history.state.redo}
                      title={
                        history.state.redo
                          ? `Wiederholen: ${history.state.redo} (${isMac ? "⇧⌘Z" : "Strg+Y"})`
                          : "Nichts zu wiederholen"
                      }
                      onClick={() => history.step(true)}
                    >
                      <HistoryGlyph redo />
                    </Button>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7"
                    onClick={() => setSearching(true)}
                    title="Mitschrift, Notizen, Tagebuch, Quellen und Episoden durchsuchen, auch nach Uhrzeit"
                  >
                    Suchen <kbd className="ml-1 font-mono text-[0.78rem] text-muted">{isMac ? "⌘K" : "Strg+K"}</kbd>
                  </Button>
                </span>
              </div>
              {/* Die fünf Schritte als Weg: Wegmarken, verbunden durch eine gestrichelte Spur.
               */}
              <Tabs.List className="mt-3 -mb-px flex items-center @container" aria-label="Arbeitsschritte">
                {steps.map((s, i) => (
                  <Fragment key={s.id}>
                    {i > 0 && (
                      <span
                        aria-hidden
                        className="mx-1 h-0 max-w-14 min-w-3 flex-1 border-t-2 border-dashed border-line-2"
                      />
                    )}
                    <Tabs.Trigger
                      value={s.id}
                      title={`${s.badge ? `${s.title}: ${s.badge}` : s.title}\n${purpose.get(s.title) ?? ""}`.trim()}
                      className="group flex min-w-0 flex-none cursor-pointer items-center gap-2 border-b-[3px] border-transparent px-1.5 pt-1.5 pb-2.5 whitespace-nowrap text-ink-2 hover:text-ink data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-ink"
                    >
                      <span className="grid size-[22px] flex-none place-items-center rounded-full border border-line-2 bg-panel font-serif text-[0.85rem] text-muted group-data-[state=active]:border-accent group-data-[state=active]:bg-accent group-data-[state=active]:text-accent-ink">
                        {s.n}
                      </span>
                      {/* Im schmalen Fenster zeigen die anderen Schritte nur ihre Nummer, damit alle vier erreichbar
                          bleiben; der Name steht weiter für Screenreader und im Tooltip. */}
                      <span className="@max-[34rem]:group-data-[state=inactive]:sr-only">{s.title}</span>
                      {s.badge && (
                        <>
                          {/* Außen nur sichtbar/unsichtbar (not-sr-only setzt das Padding auf 0), innen die Pille. */}
                          <span className="sr-only @min-[50rem]:not-sr-only">
                            <span
                              className={cx(
                                "inline-block rounded-full px-2 py-px text-[0.8rem] leading-snug font-normal whitespace-nowrap",
                                s.warn ? "bg-warn-soft text-warn" : "bg-sunken text-muted",
                              )}
                            >
                              {s.badge}
                            </span>
                          </span>
                          {s.warn && <span aria-hidden className="size-2 rounded-full bg-warn @min-[50rem]:hidden" />}
                        </>
                      )}
                    </Tabs.Trigger>
                  </Fragment>
                ))}
              </Tabs.List>
            </header>
            <OriginalsBanner view={view} onOpen={() => setOriginals(true)} />
            <ErrorBanner className="mx-6 mt-2" />
            <Tabs.Content value="collect" className={tabContent}>
              <Collect
                view={view}
                guard={guard}
                selected={selected}
                onSelect={setSelected}
                onRename={(id, label) => update(guard(() => api.renameDevice(id, label)))}
                onOpenDiary={setDiaryPage}
                onTranscribe={setTranscribeId}
                onNext={() => setStep("sync")}
                onSetDate={(date) => saveDetails({ date })}
              />
            </Tabs.Content>
            <Tabs.Content value="sync" className={tabContent}>
              <Sync
                view={view}
                guard={guard}
                onView={setView}
                onReference={(id) => update(guard(() => api.setReference(id)))}
                onOffset={(id, ms) => update(guard(() => api.setDeviceOffset(id, ms)))}
                onNext={() => setStep("review")}
                onSelect={setSelected}
              />
            </Tabs.Content>
            {/* Durchsehen bleibt geladen, damit Zoom und Ausschnitt einen Schrittwechsel überstehen. */}
            <Tabs.Content value="review" className={tabContent} forceMount>
              <Review
                view={view}
                active={step === "review"}
                onConfirm={(r) => confirm(r.id, r.startMs!)}
                selected={selected}
                onSelect={setSelected}
                onNext={() => setStep("watch")}
                onEpisodes={(on) => void saveDetails({ episodes: on })}
                onEpisodeEdit={(e) =>
                  update(
                    guard(() =>
                      e.kind === "edge"
                        ? api.moveEpisodeEdge(sessionId, e.edge, e.fromMs, e.toMs)
                        : e.kind === "loud"
                          ? api.addEpisodeAround(sessionId, e.atMs)
                          : api.resetEpisodes(sessionId),
                    ),
                  )
                }
                reveal={reveal}
                apply={(fn) => update(guard(fn))}
                onCreateText={createContextText}
                onOpen={(t) =>
                  t.kind === "transcribe"
                    ? setTranscribeId(t.sourceId)
                    : t.kind === "diary"
                      ? setDiaryPage(t.id)
                      : setPreviewId(t.sourceId)
                }
              />
            </Tabs.Content>
            <Tabs.Content value="watch" className="min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden">
              <Watch
                view={view}
                covered={transcribeId !== null || diaryPage !== null || searching || editing}
                jump={{
                  onSource: setSelected,
                  onTranscribe: setTranscribeId,
                  onDiary: setDiaryPage,
                  onReview: () => setStep("review"),
                  onReveal: (r) => setReveal((old) => ({ ...r, n: (old?.n ?? 0) + 1 })),
                }}
                onSync={(id) => go({ text: "", step: "sync", sourceId: id, action: "" })}
                onNext={() => setStep("export")}
              />
            </Tabs.Content>
            <Tabs.Content value="export" className={tabContent}>
              <ExportStep
                view={view}
                onGo={go}
                onView={setView}
                onOriginals={() => setOriginals(true)}
                onWatch={() => setStep("watch")}
              />
            </Tabs.Content>
          </main>
        </Tabs.Root>
        {step !== "watch" && (
          <Inspector
            view={view}
            // In Ausgeben zählt der Stand des ganzen Einsatzes, nicht eine einzelne Quelle.
            row={step === "export" ? null : selectedRow}
            context={step === "export" ? null : selectedContext}
            step={step}
            onClose={() => setSelected(null)}
            onGo={go}
            actions={{
              diaryNote: (id, clock) => update(guard(() => api.setDiaryNote(id, clock))),
              addTime: async (input) => {
                const v = await guard(() => api.addTime(input));
                if (v) setView(v);
                return !!v;
              },
              confirm,
              decide: (input) => update(guard(() => api.decidePlacement(input))),
              decideMany: (sourceIds, kind, reason) => update(guard(() => api.decideMany({ sourceIds, kind, reason }))),
              setDeviceUtc: (id, utc) => update(guard(() => api.setDeviceUtc(id, utc))),
              setDeviceOffset: (id, ms) => update(guard(() => api.setDeviceOffset(id, ms))),
              goSync: () => go({ text: "", step: "sync", action: "" }),
              trustDeviceClock: (id) => update(guard(() => api.setDeviceOffset(id, 0))),
              setReference: (id) => update(guard(() => api.setReference(id))),
              toggleEvidence: (id, enabled) => update(guard(() => api.setEvidenceEnabled(id, enabled))),
              removeEvidence: (id) => update(guard(() => api.removeEvidence(id))),
              setLevel: (id, input) => update(guard(() => api.setLevel(id, input))),
              measureLevel: async (id) => {
                const v = await guard(() => api.measureLevel(id));
                if (v) setView(v);
              },
              openDiary: setDiaryPage,
              transcribe: setTranscribeId,
              apply: (fn) => update(guard(fn)),
              relinkOriginal: (id) => void guard(() => api.relinkOriginal(id)).then((v) => v && setView(v)),
              openOriginals: () => setOriginals(true),
              importTranscript: async (id, mode) => {
                const r = await guard(() => api.importTranscript(id, { mode }));
                if (!r) return null;
                setView(r.view);
                return { count: r.count, dropped: r.dropped };
              },
            }}
          />
        )}
        <DiaryEditor
          view={view}
          pageId={diaryPage}
          onPage={setDiaryPage}
          onClose={() => setDiaryPage(null)}
          guard={guard}
          onView={setView}
        />
        <Transcriber
          view={view}
          sourceId={transcribeId}
          onSource={setTranscribeId}
          onClose={(summary) => {
            setTranscribeId(null);
            if (summary) history.info(summary);
          }}
          guard={guard}
          onView={setView}
        />
        <Preview view={view} sourceId={previewId} onClose={() => setPreviewId(null)} />
        {initialJump && (
          <InitialJump
            view={view}
            hit={initialJump}
            onDone={() => onJumped?.()}
            onSource={setSelected}
            onTranscribe={setTranscribeId}
            onDiary={setDiaryPage}
            onReview={() => setStep("review")}
            onReveal={(r) => setReveal((old) => ({ ...r, n: (old?.n ?? 0) + 1 }))}
          />
        )}
        <QuickSearch
          view={view}
          open={searching}
          onOpenChange={setSearching}
          onSearchAll={onSearchAll}
          onSource={setSelected}
          onTranscribe={setTranscribeId}
          onDiary={setDiaryPage}
          onReview={() => setStep("review")}
          onReveal={(r) => setReveal((old) => ({ ...r, n: (old?.n ?? 0) + 1 }))}
        />
        <OriginalsDialog view={view} open={originals} onOpenChange={setOriginals} onView={setView} guard={guard} />
        <SessionDetails
          view={view}
          open={editing}
          onOpenChange={setEditing}
          onSave={saveDetails}
          onDelete={deleteSession}
        />
        <UndoToast
          view={view}
          toast={history.toast}
          onAction={history.step}
          onClose={history.dismiss}
          onSource={setSelected}
          onTranscribe={setTranscribeId}
          onDiary={setDiaryPage}
          onReview={() => setStep("review")}
          onReveal={(r) => setReveal((old) => ({ ...r, n: (old?.n ?? 0) + 1 }))}
        />
        {step === "collect" ? (
          <StrayDropHint n={strayDrop} text="Dateien im gestrichelten Feld von „Einsammeln“ ablegen." />
        ) : (
          <StrayDropHint
            n={strayDrop}
            text="Dateien kommen über „Einsammeln“ in den Einsatz."
            action="Einsammeln öffnen"
            onAction={() => setStep("collect")}
          />
        )}
      </SourceActionsProvider>
    </PlaybackProvider>
  );
}

/**
 * Sprung zu einem Treffer der Suche über alle Einsätze, einmal nach dem Laden des Einsatzes (Issue #207). Liegt im
 * PlaybackProvider, weil der Sprung in eine Aufnahme dort die Stelle setzt.
 */
function InitialJump({
  view,
  hit,
  onDone,
  ...targets
}: { view: SessionView; hit: Hit; onDone: () => void } & JumpTargets) {
  const jump = useJump(view, targets);
  const go = useEffectEvent(() => {
    jump(hit);
    onDone();
  });
  useEffect(() => go(), [hit]);
  return null;
}
