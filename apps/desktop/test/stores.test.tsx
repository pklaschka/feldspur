// @vitest-environment happy-dom
/**
 * Zustand der Oberfläche außerhalb von React (`apps/desktop/src/renderer/platform`): die Wiedergabe und die
 * Bauform für den Store eines Raums.
 */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { createRoomStore, onPosition, playback, resetRoomStores, usePlayback } from "../src/renderer/platform/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("Wiedergabe", () => {
  beforeEach(() => playback.reset());

  it("beginnt ohne Position und steht", () => {
    expect(playback.get()).toEqual({ positionMs: null, playing: false });
  });

  it("meldet nur Änderungen der Position, nicht Start und Halt", () => {
    const seen: (number | null)[] = [];
    const stop = onPosition((ms) => seen.push(ms));
    playback.seek(1000);
    playback.play();
    playback.tick(1040);
    playback.tick(1040);
    playback.pause();
    stop();
    playback.seek(5000);
    expect(seen).toEqual([1000, 1040]);
    expect(playback.get()).toEqual({ positionMs: 5000, playing: false });
  });
});

describe("Wiedergabe in einer Komponente", () => {
  it("zeichnet nur neu, wenn sich das Gewählte ändert, nicht bei jeder neuen Position", async () => {
    let drawn = 0;
    function Knopf() {
      drawn++;
      return <button>{usePlayback((state) => state.playing) ? "läuft" : "steht"}</button>;
    }
    const host = document.createElement("div");
    await act(async () => createRoot(host).render(<Knopf />));
    await act(async () => {
      for (let ms = 0; ms < 600; ms += 16) playback.tick(ms);
    });
    expect([host.textContent, drawn]).toEqual(["steht", 1]);
    await act(async () => playback.play());
    expect([host.textContent, drawn]).toEqual(["läuft", 2]);
    playback.reset();
  });
});

describe("Store eines Raums", () => {
  type State = { ids: string[]; dragging: boolean };
  type Event = { type: "select"; id: string } | { type: "drag" } | { type: "clear" };
  const start: State = { ids: [], dragging: false };
  const step = (state: State, event: Event): State | void => {
    if (event.type === "select") state.ids.push(event.id);
    else if (event.type === "drag") state.dragging = true;
    else return start;
  };

  it("macht aus Zustand und Ereignis den nächsten Zustand, ohne den alten zu ändern", () => {
    const room = createRoomStore("probe", start, step);
    const before = room.get();
    room.send({ type: "select", id: "a" });
    room.send({ type: "drag" });
    expect(room.get()).toEqual({ ids: ["a"], dragging: true });
    expect(before).toEqual({ ids: [], dragging: false });
    room.send({ type: "clear" });
    expect(room.get()).toBe(start);
  });

  it("lässt unveränderte Teile stehen, damit Selektoren nicht unnötig neu zeichnen lassen", () => {
    const room = createRoomStore("probe", start, step);
    room.send({ type: "select", id: "a" });
    const ids = room.get().ids;
    room.send({ type: "drag" });
    expect(room.get().ids).toBe(ids);
  });

  it("leert beim Wechsel des Einsatzes alle Raum-Stores und die Wiedergabe", () => {
    const a = createRoomStore("a", start, step);
    const b = createRoomStore("b", start, step);
    a.send({ type: "select", id: "x" });
    b.send({ type: "drag" });
    playback.seek(1);
    resetRoomStores();
    expect([a.get(), b.get(), playback.get().positionMs]).toEqual([start, start, null]);
  });
});
