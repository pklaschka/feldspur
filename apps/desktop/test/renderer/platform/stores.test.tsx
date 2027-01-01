// @vitest-environment happy-dom
/**
 * UI state outside React (`apps/desktop/src/renderer/platform`): playback and the building block for a room's store.
 */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  createRoomStore,
  onPosition,
  playback,
  resetRoomStores,
  usePlayback,
} from "../../../src/renderer/platform/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("Playback", () => {
  beforeEach(() => playback.reset());

  it("starts without a position and stopped", () => {
    expect(playback.get()).toEqual({ positionPlainDateTimeMs: null, playing: false, isWarmingUp: false });
  });

  it("reports only changes of position, not start and stop", () => {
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
    expect(playback.get()).toEqual({ positionPlainDateTimeMs: 5000, playing: false, isWarmingUp: false });
  });
});

describe("playback in a component", () => {
  it("re-renders only when the selected value changes, not on every new position", async () => {
    let drawn = 0;
    function TestButton() {
      // Counts how often it is drawn, which the React Compiler rightly refuses in a component.
      "use no memo";
      drawn++;
      return <button>{usePlayback((state) => state.playing) ? "playing" : "stopped"}</button>;
    }
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(<TestButton />));
    await act(async () => {
      for (let ms = 0; ms < 600; ms += 16) playback.tick(ms);
    });
    expect([host.textContent, drawn]).toEqual(["stopped", 1]);
    await act(async () => playback.play());
    expect([host.textContent, drawn]).toEqual(["playing", 2]);
    act(() => root.unmount());
    playback.reset();
  });
});

describe("a room's store", () => {
  type State = { ids: string[]; dragging: boolean };
  type Event = { type: "select"; id: string } | { type: "drag" } | { type: "clear" };
  const start: State = { ids: [], dragging: false };
  const step = (state: State, event: Event): State | void => {
    if (event.type === "select") state.ids.push(event.id);
    else if (event.type === "drag") state.dragging = true;
    else return start;
  };

  it("turns state and event into the next state without changing the old one", () => {
    const room = createRoomStore("probe", start, step);
    const before = room.get();
    room.send({ type: "select", id: "a" });
    room.send({ type: "drag" });
    expect(room.get()).toEqual({ ids: ["a"], dragging: true });
    expect(before).toEqual({ ids: [], dragging: false });
    room.send({ type: "clear" });
    expect(room.get()).toBe(start);
  });

  it("keeps unchanged parts so selectors do not re-render needlessly", () => {
    const room = createRoomStore("probe", start, step);
    room.send({ type: "select", id: "a" });
    const ids = room.get().ids;
    room.send({ type: "drag" });
    expect(room.get().ids).toBe(ids);
  });

  it("leaves no draft in a state that a transition returns anew: it can be sent to a frame", () => {
    interface NestedState {
      view: { positionSeconds: number; titles: string[] } | null;
      count: number;
    }
    type NestedEvent = { type: "show"; view: NestedState["view"] } | { type: "count" };
    const room = createRoomStore<NestedState, NestedEvent>("probe", { view: null, count: 0 }, (state, event) =>
      event.type === "show" ? { ...state, view: event.view } : { ...state, count: state.count + 1 },
    );
    room.send({ type: "show", view: { positionSeconds: 9, titles: ["Rekorder"] } });
    room.send({ type: "count" });
    expect(structuredClone(room.get())).toEqual({ view: { positionSeconds: 9, titles: ["Rekorder"] }, count: 1 });
  });

  it("clears all room stores and playback when the session changes", () => {
    const storeA = createRoomStore("a", start, step);
    const storeB = createRoomStore("b", start, step);
    storeA.send({ type: "select", id: "x" });
    storeB.send({ type: "drag" });
    playback.seek(1);
    resetRoomStores();
    expect([storeA.get(), storeB.get(), playback.get().positionPlainDateTimeMs]).toEqual([start, start, null]);
  });
});
