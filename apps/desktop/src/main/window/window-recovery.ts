/**
 * What happens when the window's page is gone or hangs: the page runs in a process of its own, and when that one crashes
 * or gets stuck, the window stays white and answers to nothing, not even to its menu. The main process and the open
 * project are unharmed by it, so the page is reloaded. Every such event goes into a file of its own
 * (`window-problems.log` in the app's log folder), also in the packaged app: without it nobody could say afterwards
 * whether the page crashed, hung or ran out of memory.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { toMilliseconds } from "@feldspur/core/time";
import { app, type BrowserWindow } from "electron";

/** What the recovery asks and tells the person. */
export interface WindowRecoverySteps {
  /** Asked when the page crashed again right after it was reloaded: whether to try once more. */
  mayLoadAgain: () => Promise<boolean>;
  /**
   * Asked when the page does not answer any more: whether to give it up; what was typed last is lost then. The question
   * goes away with `abortSignal`, when the page answers again; what is answered then no longer counts.
   */
  mayGiveUpHanging: (abortSignal: AbortSignal) => Promise<boolean>;
  /** Told once the page is there again. */
  onLoadedAnew: () => void;
  /** Runs when the person does not want to load the page once more. */
  quit: () => void;
}

/** A page that crashes again this soon after it was reloaded would do so for ever: from then on the person decides. */
const CRASHES_AGAIN_DURATION_MS = toMilliseconds({ minutes: 1 });

/**
 * Reloads the page of `window` when its process is gone, and offers to when it hangs. Notes both, and when a helper
 * process of the app (graphics, sound) is gone, which Chromium starts again by itself.
 */
export function recoverWindow(window: BrowserWindow, steps: WindowRecoverySteps): void {
  let loadedAnewAtMs = Number.NEGATIVE_INFINITY;
  /** Takes back the question whether to give up a hanging page; `null`: not asked. */
  let hangingQuestion: AbortController | null = null;

  const loadAnew = () => {
    if (window.isDestroyed()) return;
    loadedAnewAtMs = performance.now();
    window.webContents.once("did-finish-load", steps.onLoadedAnew);
    window.webContents.reload();
  };
  const handlePageGone = async (reason: string) => {
    const hasCrashedAgain = performance.now() - loadedAnewAtMs < CRASHES_AGAIN_DURATION_MS;
    if (!hasCrashedAgain) return loadAnew();
    window.webContents.removeListener("did-finish-load", steps.onLoadedAnew);
    noteWindowProblem(`page gone again right after it was loaded anew (${reason})`);
    if (await steps.mayLoadAgain()) loadAnew();
    else steps.quit();
  };

  window.webContents.on("render-process-gone", (_event, { reason, exitCode }) => {
    if (reason === "clean-exit") return;
    noteWindowProblem(`page gone (${reason}, exit code ${exitCode})`);
    // Not within the event: Chromium is still taking the old process down.
    setImmediate(() => void handlePageGone(reason));
  });
  window.on("unresponsive", () => {
    if (hangingQuestion) return;
    const question = new AbortController();
    hangingQuestion = question;
    noteWindowProblem("page hangs");
    void steps.mayGiveUpHanging(question.signal).then((isGivenUp) => {
      if (question.signal.aborted) return;
      hangingQuestion = null;
      if (!isGivenUp || window.isDestroyed()) return;
      // The person ended this page: reloading it is what they asked for, not a repeated crash.
      loadedAnewAtMs = Number.NEGATIVE_INFINITY;
      // Ends the hanging process; `render-process-gone` then reloads the page. Calling a reload directly would wait for
      // the hanging process.
      window.webContents.forcefullyCrashRenderer();
    });
  });
  window.on("responsive", () => {
    noteWindowProblem("page answers again");
    hangingQuestion?.abort();
    hangingQuestion = null;
  });
  app.on("child-process-gone", (_event, { type, reason, exitCode, name }) => {
    if (reason !== "clean-exit") noteWindowProblem(`helper process gone: ${name ?? type} (${reason}, ${exitCode})`);
  });
}

/** Notes a problem of the window with its time, the version and the memory the app's processes take. */
function noteWindowProblem(problem: string): void {
  const memory = app
    .getAppMetrics()
    .map(({ type, memory: { workingSetSize } }) => `${type} ${Math.round(workingSetSize / 1024)} MB`)
    .join(", ");
  const line = `${Temporal.Now.zonedDateTimeISO().toString()} Feldspur ${app.getVersion()} ${process.platform}: ${problem} [${memory}]\n`;
  process.stderr.write(line);
  try {
    mkdirSync(app.getPath("logs"), { recursive: true });
    appendFileSync(getWindowProblemsPath(), line);
  } catch {
    // A full disk must not keep the window from coming back.
  }
}

/** The file with the problems of the window, for a report. Names no project and no file of the person. */
function getWindowProblemsPath() {
  return join(app.getPath("logs"), "window-problems.log");
}
