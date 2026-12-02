/**
 * Anmelden von IPC-Aufrufen. Alle Dateien in diesem Ordner nutzen `handle` statt `ipcMain.handle`, damit Fehler
 * auf einem Weg in die Oberfläche kommen: als `FeldspurError` mit Kennung, Modul und Kanal
 * (`packages/core/src/errors.ts`), nicht als Satz in einer Zeichenkette.
 *
 * Electron reicht von einem geworfenen Fehler nur den Text weiter. Deshalb antwortet jeder Kanal mit einem Umschlag
 * (`IpcReply`); die Brücke (`apps/desktop/src/preload/preload.ts`) packt ihn aus.
 */
import { ipcMain } from "electron";
import { toFeldspurError, toWire } from "@feldspur/core/errors";
import type { IpcReply } from "../../shared/api.ts";

/** Wie `ipcMain.handle`, mit einheitlicher Fehlerübertragung. Fremde Fehler gelten als unerwartet (`bug`). */
export function handle<A extends unknown[], R>(
  channel: string,
  handler: (e: Electron.IpcMainInvokeEvent, ...args: A) => R | Promise<R>,
): void {
  ipcMain.handle(channel, async (e, ...args): Promise<IpcReply<R>> => {
    try {
      return { ok: true, value: await handler(e, ...(args as A)) };
    } catch (thrown) {
      const error = toFeldspurError(thrown, "main/ipc");
      report(error, channel);
      return { ok: false, error: toWire(error, channel) };
    }
  });
}

/** Zeile fürs Protokoll der Entwicklung. Eingaben und belegte Vorgänge sind Alltag und stehen dort nicht. */
function report(error: ReturnType<typeof toFeldspurError>, channel: string): void {
  if (error.kind === "input" || error.kind === "busy") return;
  console.error(`[fehler] ${channel} ${error.origin} ${error.message}`);
  if (error.kind === "bug") console.error(error.stack);
}
