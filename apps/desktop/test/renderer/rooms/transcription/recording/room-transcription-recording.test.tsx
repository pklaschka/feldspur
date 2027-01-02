// @vitest-environment happy-dom
/**
 * Room “Transkription”, the playback column of an open recording: arrival at the point the address names in the real
 * player, the buttons and their keys (also from inside a text field), the waveform as a slider with keys and pointer,
 * “Ausschnitt”, “Ton hören von”, “Leises anheben”, the states without a playable medium, and the minimap that
 * follows the player and steps across a stretch without recordings.
 */
import type { VolumeSetting } from "@feldspur/core/volume";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import { playback, resetRoomStores, type Platform } from "../../../../../src/renderer/platform/index.ts";
import { transcription } from "../../../../../src/renderer/rooms/transcription/store.ts";
import type { SessionView, VolumeView } from "../../../../../src/shared/api/index.ts";
import { click, closeApps, fire, openApp, press, settle, settleAfter, type } from "../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;
/** V-02 starts at 10:33:12 and is 19:04 long; 8:22 into it is 10:41:34. */
const V2_START_PLAIN_DATE_TIME_MS = getSessionPlainDateTimeMs(10, 33) + 12_000;
const V2_DURATION_MS = 1_144_000;
/** Long enough that a click on the video no longer waits for a second press (`useVideoClickHandlers.ts`). */
const LONGER_THAN_SECOND_PRESS_WAIT_MS = 250;

const VOLUME: VolumeView = {
  volumeSetting: { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false },
  volumeLevelDb: -26,
  isVolumeLevelMeasured: true,
  appliedGainDb: 6,
};
/** The session with a volume setting on V-02, so “Leises anheben” has something to switch. */
const VIEW_WITH_VOLUME: SessionView = {
  ...TRANSCRIPTION_VIEW,
  sources: TRANSCRIPTION_VIEW.sources.map((source) => (source.id === "v2" ? { ...source, volume: VOLUME } : source)),
};

const getWaveformPeaks = vi.fn<Platform["getWaveformPeaks"]>(
  async (_sourceId, fromMediaMs, toMediaMs, bucketCount) => ({
    fromMediaMs,
    toMediaMs,
    bucketMs: (toMediaMs - fromMediaMs) / bucketCount,
    min: new Float32Array(bucketCount),
    max: new Float32Array(bucketCount),
    rms: new Float32Array(bucketCount),
  }),
);

describe("room “Transkription”: playback column", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(() => {
    players = standInForPlayersAndWebAudio();
    getWaveformPeaks.mockClear();
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    playback.reset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe("arrival", () => {
    it("puts the real player at the point the address names, paused, and shows time and point", async () => {
      // Given an address with V-02 at 8:22
      // When the room opens there
      await openRoom("source=v2&at=502000");
      // Then the media element is at that point and does not play
      expect(getPositionMediaMs()).toBe(502_000);
      expect(players.play).not.toHaveBeenCalled();
      // And the head and the time below the picture say what is open and at which point it is
      expect(getPane().querySelector("header")!.textContent).toContain("V-02C0002.MP4Kamera Stativ");
      expect(getPane().querySelector("figcaption")!.textContent).toBe("10:41:34 Stelle 8:22");
      // And the playhead of the minimap is at that time
      expect(playback.get().positionPlainDateTimeMs).toBe(V2_START_PLAIN_DATE_TIME_MS + 502_000);
      expect(getMinimap().getAttribute("aria-valuetext")).toBe("10:41");
    });

    it("opens a recording again where it was left", async () => {
      // Given V-02 was left at 1:40
      const { history } = await openRoom("source=v2&at=100000");
      await settleAfter(() => history.push(`${ROOM}?source=v1`));
      expect(getPane().querySelector("header")!.textContent).toContain("V-01");
      expect(getPositionMediaMs()).toBe(0);
      // When it is opened again without a point in the address
      await settleAfter(() => history.push(`${ROOM}?source=v2`));
      // Then it is at that point again
      expect(getPositionMediaMs()).toBe(100_000);
    });
  });

  describe("buttons and keys", () => {
    it("plays and pauses with the main button, going a second back on resuming", async () => {
      await openRoom("source=v2&at=502000");
      // When “Abspielen” is clicked
      await click(getButton("Abspielen"));
      // Then the media element plays from a second before, and the button offers to pause
      expect(players.isPlaying(getMedium())).toBe(true);
      expect(getPositionMediaMs()).toBe(501_000);
      // When “Anhalten” is clicked
      await click(getButton("Anhalten"));
      // Then it is paused, and the point is kept for the next visit
      expect(players.isPlaying(getMedium())).toBe(false);
      expect(getButton("Abspielen")).toBeDefined();
      expect(transcription.get().positionMediaMsBySourceId.v2).toBe(501_000);
    });

    it("plays and pauses with F4, also while the focus is in a text field, going a second back on resuming", async () => {
      await openRoom("source=v2&at=502000");
      document.querySelector<HTMLInputElement>('main nav input[type="search"]')!.focus();
      await pressKey("F4");
      expect(players.isPlaying(getMedium())).toBe(true);
      expect(getPositionMediaMs()).toBe(501_000);
      // A held key does not flicker
      await pressKey("F4", { repeat: true });
      expect(players.isPlaying(getMedium())).toBe(true);
      await pressKey("F4");
      expect(players.isPlaying(getMedium())).toBe(false);
    });

    it("plays with F4 while a line is being edited, and leaves the line in work", async () => {
      await openRoom("source=v2&at=502000");
      await settleAfter(() => transcription.send({ type: "editTranscriptLine", transcriptLineId: "line-v2-0" }));
      await pressKey("F4");
      expect(players.isPlaying(getMedium())).toBe(true);
      expect(transcription.get().editedTranscriptLineId).toBe("line-v2-0");
    });

    it.each`
      key         | modifiers
      ${"Escape"} | ${{}}
      ${"F4"}     | ${{ altKey: true }}
      ${"F4"}     | ${{ shiftKey: true }}
      ${"F4"}     | ${{ ctrlKey: true }}
    `("plays nothing with $key and $modifiers", async ({ key, modifiers }) => {
      await openRoom("source=v2&at=502000");
      await pressKey(key, modifiers);
      expect(players.isPlaying(getMedium())).toBe(false);
    });

    it("names F4 at “Abspielen” and F8 and F9 at the skips, not F3 and F5", async () => {
      await openRoom("source=v2");
      expect(["Abspielen", "− 5 s", "+ 5 s"].map((text) => getButton(text).getAttribute("aria-keyshortcuts"))).toEqual([
        "F4",
        "F8",
        "F9",
      ]);
    });

    it.each`
      control                 | act                                | positionMediaMs
      ${"the button “− 5 s”"} | ${() => click(getButton("− 5 s"))} | ${497_000}
      ${"the button “+ 5 s”"} | ${() => click(getButton("+ 5 s"))} | ${507_000}
      ${"F8"}                 | ${() => pressKey("F8")}            | ${497_000}
      ${"F9"}                 | ${() => pressKey("F9")}            | ${507_000}
      ${"F3"}                 | ${() => pressKey("F3")}            | ${497_000}
      ${"F5"}                 | ${() => pressKey("F5")}            | ${507_000}
    `("skips five seconds with $control", async ({ act, positionMediaMs }) => {
      await openRoom("source=v2&at=502000");
      document.querySelector<HTMLInputElement>('main nav input[type="search"]')!.focus();
      await act();
      expect(getPositionMediaMs()).toBe(positionMediaMs);
    });

    it("steps the tempo with F7 and Shift + F7, stays at the ends, and keeps it for the next recording", async () => {
      await openRoom("source=v2");
      expect(getButton("Tempo").textContent).toContain("Tempo 1,0×");
      await pressKey("F7");
      expect(getMedium().playbackRate).toBe(0.75);
      expect(getButton("Tempo").textContent).toContain("Tempo 0,75×");
      await pressKey("F7");
      await pressKey("F7");
      expect(getMedium().playbackRate).toBe(0.5);
      await pressKey("F7", { shiftKey: true });
      expect(getMedium().playbackRate).toBe(0.75);
      // And the tempo is said to screen readers
      expect(document.querySelector("[aria-live]")?.textContent ?? "").toContain("Tempo 0,75×");
    });

    it("chooses a tempo from the menu", async () => {
      await openRoom("source=v2");
      await click(getButton("Tempo"));
      const tempoItems = [...getPane().querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')];
      expect(tempoItems.map((item) => item.textContent)).toEqual(["0,5×", "0,75×", "1,0×", "1,25×", "1,5×", "2,0×"]);
      await click(tempoItems[4]);
      expect(getMedium().playbackRate).toBe(1.5);
    });

    it("opens the import dialog for the open recording", async () => {
      await openRoom("source=v2");
      await click(getButton("Transkript importieren…"));
      expect(transcription.get().recordingTranscriptImportSourceId).toBe("v2");
    });
  });

  describe("clicks on the video", () => {
    const clickVideo = async (clickCount: number) => {
      await fire(getMedium(), new MouseEvent("mousedown", { bubbles: true, cancelable: true, detail: clickCount }));
      await fire(getMedium(), new MouseEvent("click", { bubbles: true, detail: clickCount }));
    };
    const finishDoubleClick = async () => {
      await clickVideo(2);
      await fire(getMedium(), new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
    };
    const waitLongerThanForSecondPress = () =>
      act(() => new Promise((resolve) => void setTimeout(resolve, LONGER_THAN_SECOND_PRESS_WAIT_MS)));

    it("plays with one click and pauses with the next", async () => {
      await openRoom("source=v2&at=502000");
      for (const isPlayingAfterwards of [true, false]) {
        await clickVideo(1);
        await waitLongerThanForSecondPress();
        expect(players.isPlaying(getMedium())).toBe(isPlayingAfterwards);
      }
    });

    it.each`
      state        | isPlaying
      ${"paused"}  | ${false}
      ${"playing"} | ${true}
    `("leaves a $state video alone in a double click, which opens the lightbox", async ({ isPlaying }) => {
      // Given
      await openRoom("source=v2&at=502000");
      if (isPlaying) await click(getButton("Abspielen"));
      const playbackEventNames: string[] = [];
      for (const eventName of ["play", "pause"])
        getMedium().addEventListener(eventName, () => playbackEventNames.push(eventName));
      // When
      await clickVideo(1);
      await finishDoubleClick();
      await waitLongerThanForSecondPress();
      // Then
      expect(getLightboxVideo()).not.toBeNull();
      expect(playbackEventNames).toEqual([]);
      expect(players.isPlaying(getMedium())).toBe(isPlaying);
    });

    it("plays on after a slow double click, whose first click had already paused", async () => {
      // Given
      await openRoom("source=v2&at=502000");
      await click(getButton("Abspielen"));
      // When
      await clickVideo(1);
      await waitLongerThanForSecondPress();
      await finishDoubleClick();
      // Then
      expect(getLightboxVideo()).not.toBeNull();
      expect(players.isPlaying(getMedium())).toBe(true);
    });

    it("shows at once whether the click plays or pauses, for the eye only, until the sign has faded", async () => {
      await openRoom("source=v2&at=502000");
      for (const playbackAction of ["play", "pause"]) {
        // When
        await clickVideo(1);
        // Then: the sign does not wait for a possible second press
        expect(getPlaybackActionSign()!.dataset.playbackAction).toBe(playbackAction);
        expect(getPlaybackActionSign()!.getAttribute("aria-hidden")).toBe("true");
        // When
        await waitLongerThanForSecondPress();
        await fire(getPlaybackActionSign()!, new Event("animationend", { bubbles: true }));
        // Then
        expect(getPlaybackActionSign()).toBeNull();
      }
    });

    it("leaves no sign behind when a second press makes it a double click", async () => {
      await openRoom("source=v2&at=502000");
      await clickVideo(1);
      await finishDoubleClick();
      await waitLongerThanForSecondPress();
      expect(getPlaybackActionSign()).toBeNull();
    });

    it("shows no sign on a recording that cannot be played, where the click has no effect", async () => {
      await openRoom("source=v2&at=502000");
      await fire(getMedium(), new Event("error"));
      await clickVideo(1);
      expect(getPlaybackActionSign()).toBeNull();
    });

    it("takes a quick third and fourth click for a second double click", async () => {
      await openRoom("source=v2&at=502000");
      for (const clickCount of [1, 2, 3, 4]) await clickVideo(clickCount);
      await waitLongerThanForSecondPress();
      expect(players.play).not.toHaveBeenCalled();
    });

    it("keeps playing when a key starts the playback while the click that is to start it still waits", async () => {
      await openRoom("source=v2&at=502000");
      await clickVideo(1);
      await pressKey("F4");
      await waitLongerThanForSecondPress();
      expect(players.isPlaying(getMedium())).toBe(true);
    });

    it.each`
      way                        | address
      ${"opening another video"} | ${`${ROOM}?source=v1`}
      ${"leaving the room"}      | ${`/session/${SESSION_ID}/material`}
    `("drops a click that still waits on $way", async ({ address }) => {
      const { history } = await openRoom("source=v2&at=502000");
      await clickVideo(1);
      await settleAfter(() => history.push(address));
      await waitLongerThanForSecondPress();
      expect(players.play).not.toHaveBeenCalled();
    });
  });

  describe("“Groß ansehen”", () => {
    it.each`
      way                              | open
      ${"a double click on the video"} | ${() => fire(getMedium(), new MouseEvent("dblclick", { bubbles: true }))}
      ${"the button in its corner"}    | ${() => click(getEnlargeButton())}
    `("opens the video in the lightbox with $way, at the point of the playback", async ({ open }) => {
      // Given V-02 at 8:22
      await openRoom("source=v2&at=502000");
      expect(getLightboxVideo()).toBeNull();
      // When
      await open();
      // Then the lightbox names the file and shows a silent picture at the same point
      expect(getLightbox()!.querySelector("h1")!.textContent).toBe("V-02 C0002.MP4");
      expect(getLightboxVideo()!.muted).toBe(true);
      expect(Math.round(getLightboxVideo()!.currentTime * 1000)).toBe(502_000);
    });

    it("leaves the key F to typing beside a recording: it does not open the video in the lightbox", async () => {
      // Given: a video open; letters typed outside a field go to the row for a new line
      await openRoom("source=v2&at=502000");
      expect(getEnlargeButton()!.hasAttribute("aria-keyshortcuts")).toBe(false);
      // When
      await press({ key: "f", code: "KeyF" });
      // Then
      expect(getLightboxVideo()).toBeNull();
    });

    it("plays and pauses from the lightbox, by its button and by the space bar, both pictures together", async () => {
      // Given the video of V-02 in the lightbox
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      // When “Abspielen” below the video is clicked
      await click(getLightboxButton("Abspielen"));
      // Then the room's player plays, and the lightbox picture runs along
      expect(players.isPlaying(getMedium())).toBe(true);
      expect(players.isPlaying(getLightboxVideo()!)).toBe(true);
      // When the space bar is pressed in the lightbox
      await pressInLightbox(" ", "Space");
      // Then both are paused
      expect(players.isPlaying(getMedium())).toBe(false);
      expect(players.isPlaying(getLightboxVideo()!)).toBe(false);
      expect(getLightboxButton("Abspielen")).toBeDefined();
    });

    it("plays and pauses with a click on the video, with the same sign as on the small picture", async () => {
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      for (const playbackAction of ["play", "pause"]) {
        await click(getLightboxVideo());
        expect(players.isPlaying(getMedium())).toBe(playbackAction === "play");
        expect(getPlaybackActionSign()!.dataset.playbackAction).toBe(playbackAction);
      }
    });

    it("goes five seconds back and on with the buttons below the video", async () => {
      // Given the video of V-02 in the lightbox at 8:22
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      // When / Then
      await click(getLightboxButton("+ 5 s"));
      expect(getPositionMediaMs()).toBe(507_000);
      await click(getLightboxButton("− 5 s"));
      expect(getPositionMediaMs()).toBe(502_000);
    });

    it("has the tempo, the choice of sound and the strokes of the transcript lines below the video lightbox", async () => {
      // Given the video of V-02 in the lightbox
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      const lightbox = getLightbox()!;
      // Then
      expect(lightbox.querySelector('[role="slider"]')!.getAttribute("aria-label")).toBe("Stelle in der Aufnahme");
      expect(lightbox.querySelector("select")).not.toBeNull();
      expect(lightbox.textContent).toContain("Stelle 8:22 von 19:04");
      expect(lightbox.textContent).toContain("Striche im Balken: Zeilen im Transkript");
    });

    it("seeks the room's playback where the seek bar of the video lightbox is pressed", async () => {
      // Given the video of V-02 in the lightbox, its seek bar 1000 px wide
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      const seekBar = getLightbox()!.querySelector<HTMLElement>('[role="slider"]')!;
      vi.spyOn(seekBar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 40));
      // When pressed in its middle
      await fire(seekBar, new MouseEvent("pointerdown", { clientX: 500, button: 0, bubbles: true }));
      // Then the playback is in the middle of the 19:04
      expect(getPositionMediaMs()).toBe(572_000);
    });

    it("leaves the keys to “Ton hören von” and to the open menu of the tempo", async () => {
      // Given the video of V-02 in the lightbox at 8:22
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      const pressKeyOn = async (element: HTMLElement, key: string, code = key) => {
        element.focus();
        const keydown = new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true });
        await fire(element, keydown);
        return keydown;
      };
      // When Space is pressed on the choice, then it opens by it and nothing plays
      const spaceKeydown = await pressKeyOn(getLightbox()!.querySelector("select")!, " ", "Space");
      expect(spaceKeydown.defaultPrevented).toBe(false);
      expect(players.isPlaying(getMedium())).toBe(false);
      // When keys are pressed on an entry of the menu or of the open choice, then the playback stays as it is
      for (const entry of [
        getLightbox()!.querySelector<HTMLElement>('[role="menuitemcheckbox"]')!,
        getLightbox()!.querySelector<HTMLElement>("select option")!,
      ]) {
        await pressKeyOn(entry, "F4");
        await pressKeyOn(entry, "F9");
      }
      expect(players.isPlaying(getMedium())).toBe(false);
      expect(getPositionMediaMs()).toBe(502_000);
    });

    it("stays open and says so when the video turns out unplayable while it is in the lightbox", async () => {
      // Given the video of V-02 in the lightbox
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      // When the room's player gives up
      await fire(getMedium(), new Event("error"));
      // Then
      expect(getLightbox()!.querySelector('[role="alert"]')!.textContent).toContain("V-02 lässt sich nicht abspielen.");
      // When “Erneut laden”, then the room's player loads its media element once more
      const load = vi.spyOn(getMedium(), "load").mockImplementation(() => undefined);
      await click(getLightboxButton("Erneut laden"));
      expect(load).toHaveBeenCalledTimes(1);
    });

    it("stays open, says why and leads to the originals when the video's folder has gone since the session was read", async () => {
      // Given the video of V-02 in the lightbox; its folder is renamed after the session was read
      let isFolderGone = false;
      const { history } = await openRoom("source=v2&at=502000", {
        getSession: async () => ({
          ...TRANSCRIPTION_VIEW,
          sources: TRANSCRIPTION_VIEW.sources.map((source) =>
            source.id === "v2" && isFolderGone ? { ...source, file: "missing" as const } : source,
          ),
        }),
      });
      await click(getEnlargeButton());
      isFolderGone = true;
      // When the room's player gives up
      await fire(getMedium(), new Event("error"));
      // Then the session is read again, and the lightbox says what the room now knows
      const trouble = getLightbox()!.querySelector('[role="alert"]')!;
      expect(trouble.textContent).toContain("V-02 lässt sich nicht abspielen.");
      expect(trouble.textContent).toContain("Feldspur findet das Original nicht.");
      expect(getLightboxButton("Erneut laden")).toBeDefined();
      // When “Originale suchen…”
      await click(getLightboxButton("Originale suchen…"));
      // Then
      expect(history.location.pathname).toBe("/project/originals");
    });

    it("takes the room's keys for playing, skipping and the tempo, but none of its other keys", async () => {
      // Given the video of V-02 in the lightbox
      await openRoom("source=v2&at=502000");
      await click(getEnlargeButton());
      // When, Then: F4 plays from a second before and pauses
      await pressInLightbox("F4");
      expect(players.isPlaying(getMedium())).toBe(true);
      await pressInLightbox("F4");
      expect(players.isPlaying(getMedium())).toBe(false);
      expect(getPositionMediaMs()).toBe(501_000);
      // And the skips move both pictures
      for (const [key, positionMediaMs] of [
        ["F9", 506_000],
        ["F5", 511_000],
        ["F8", 506_000],
        ["F3", 501_000],
      ] as const) {
        await pressInLightbox(key);
        expect(getPositionMediaMs()).toBe(positionMediaMs);
        expect(Math.round(getLightboxVideo()!.currentTime * 1000)).toBe(positionMediaMs);
      }
      // And F7 slows down (the tempo before is the one the last recording was left with)
      const playbackRateBefore = getMedium().playbackRate;
      await pressInLightbox("F7");
      expect(getMedium().playbackRate).toBeLessThan(playbackRateBefore);
      // And the search of the room waits behind the dialog
      const focusedElement = document.activeElement;
      await pressInLightbox("f", "KeyF", { ctrlKey: true });
      expect(document.activeElement).toBe(focusedElement);
    });

    it("leaves Space to the cross and to the row for new lines, and names F4 at “Abspielen”", async () => {
      await openRoom("source=v2&at=502000");
      // Outside the video lightbox Space is typed, or presses what has the focus
      await pressKey(" ", { code: "Space" });
      expect(players.isPlaying(getMedium())).toBe(false);
      await click(getEnlargeButton());
      expect(getLightboxButton("Abspielen").getAttribute("aria-keyshortcuts")).toBe("F4");
      // When Space goes down on the cross
      const closeButton = getLightbox()!.querySelector<HTMLElement>('button[aria-label="Schließen"]')!;
      closeButton.focus();
      await fire(
        closeButton,
        new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }),
      );
      // Then nothing plays: the press is the button's
      expect(players.isPlaying(getMedium())).toBe(false);
    });

    it("is not offered for a sound recording", async () => {
      await openRoom("source=a1");
      expect(getEnlargeButton()).toBeNull();
    });
  });

  describe("waveform", () => {
    it("is a slider that says where the playback stands", async () => {
      await openRoom("source=v2&at=502000");
      const waveform = getWaveform();
      expect(waveform.getAttribute("aria-label")).toBe("Stelle in der Aufnahme");
      expect(waveform.getAttribute("aria-valuetext")).toBe("8:22 von 19:04");
      expect(waveform.getAttribute("aria-valuenow")).toBe("502");
      expect(waveform.getAttribute("aria-valuemax")).toBe("1144");
    });

    it.each`
      key             | shiftKey | positionMediaMs
      ${"ArrowRight"} | ${false} | ${503_000}
      ${"ArrowLeft"}  | ${false} | ${501_000}
      ${"ArrowRight"} | ${true}  | ${507_000}
      ${"ArrowLeft"}  | ${true}  | ${497_000}
      ${"Home"}       | ${false} | ${0}
      ${"End"}        | ${false} | ${V2_DURATION_MS}
    `("goes to $positionMediaMs with $key (Shift: $shiftKey)", async ({ key, shiftKey, positionMediaMs }) => {
      await openRoom("source=v2&at=502000");
      await fire(getWaveform(), new KeyboardEvent("keydown", { key, shiftKey, bubbles: true }));
      expect(getPositionMediaMs()).toBe(positionMediaMs);
    });

    it("leaves arrow keys with Alt to the commands", async () => {
      await openRoom("source=v2&at=502000");
      await fire(getWaveform(), new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true }));
      expect(getPositionMediaMs()).toBe(502_000);
    });

    it("seeks to the point under the pointer and on while it is dragged, within the stretch shown at the press", async () => {
      // Given V-02 at 8:22 with 30 s shown: the stretch runs from 8:14.5 to 8:44.5
      await openRoom("source=v2&at=502000");
      // When the pointer goes down in the middle of the waveform
      await pressPointerOnWaveform("pointerdown", 0.5);
      // Then the playback is 15 s after the left edge
      expect(getPositionMediaMs()).toBe(509_500);
      // When it is dragged to the right edge and on beyond it
      await pressPointerOnWaveform("pointermove", 1);
      expect(getPositionMediaMs()).toBe(524_500);
      await pressPointerOnWaveform("pointermove", 1.5);
      expect(getPositionMediaMs()).toBe(524_500);
      // And after the pointer lifted, moving it seeks no more
      await pressPointerOnWaveform("pointerup", 1);
      await pressPointerOnWaveform("pointermove", 0);
      expect(getPositionMediaMs()).toBe(524_500);
    });

    it("takes a press on the strip below as a point of the whole file", async () => {
      await openRoom("source=v2&at=502000");
      const overview = getWaveform().querySelector("[data-waveform-overview]")!;
      await pressPointerOnWaveform("pointerdown", 0.25, overview);
      expect(getPositionMediaMs()).toBe(V2_DURATION_MS / 4);
    });

    it("fetches the peaks in tiles of the chosen window duration, and anew for another one", async () => {
      await openRoom("source=v2&at=502000");
      // 8:22 with 30 s shown is in the tile from 8:00 to 8:30; the neighbours are fetched too
      const getRequestedTiles = () =>
        getWaveformPeaks.mock.calls.map(([, fromMediaMs, toMediaMs]) => [fromMediaMs, toMediaMs]);
      expect(getRequestedTiles().slice(-4)).toEqual([
        [450_000, 480_000],
        [480_000, 510_000],
        [510_000, 540_000],
        [540_000, 570_000],
      ]);
      // When “10 s” is chosen
      getWaveformPeaks.mockClear();
      await click([...getPane().querySelectorAll("label")].find((label) => label.textContent === "10 s"));
      // Then the tiles are ten seconds long
      expect(getRequestedTiles()[0]).toEqual([480_000, 490_000]);
    });

    it("marks the lines and notes of the stretch it holds", async () => {
      const note = {
        id: "n1",
        sourceId: "v2",
        fromMediaMs: 500_000,
        toMediaMs: 520_000,
        text: "noch mitschreiben",
        done: false,
      };
      await openRoom("source=v2&at=502000", {}, { ...TRANSCRIPTION_VIEW, sourceNotes: [note] });
      const noteBand = getWaveform().querySelector<HTMLElement>("[data-source-note-id]")!;
      expect(noteBand.dataset.tooltip).toBe("noch mitschreiben");
      expect(getWaveform().querySelectorAll('[data-tooltip="Zeile"]').length).toBeGreaterThan(0);
      // When the band is pressed
      await pressPointerOnWaveform("pointerdown", 0.5, noteBand);
      // Then the note is pointed out in the list
      expect(transcription.get().highlight).toEqual({ kind: "sourceNote", sourceNoteId: "n1" });
    });

    it("says so when the waveform cannot be computed, and still plays", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      await openRoom("source=v2", { getWaveformPeaks: async () => Promise.reject(new Error("no sound track")) });
      expect(getPane().textContent).toContain("Die Wellenform lässt sich nicht berechnen.");
      await click(getButton("Abspielen"));
      expect(players.isPlaying(getMedium())).toBe(true);
      error.mockRestore();
    });
  });

  describe("“Ton hören von”", () => {
    it("offers the recordings that run at the same time and lets the chosen one sound in place of the own", async () => {
      await openRoom("source=v2&at=502000");
      const select = getAudioSourceSelect();
      expect([...select.options].map((option) => option.textContent)).toEqual(["dieser Aufnahme", "A-01 ZOOM0001"]);
      // When the recorder is chosen and the video plays
      await type(select, "a1");
      expect(transcription.get().audioSourceIdBySourceId).toEqual({ v2: "a1" });
      await click(getButton("Abspielen"));
      // Then the video is silent and a second player sounds
      expect(getMedium().muted).toBe(true);
      expect(players.play).toHaveBeenCalledTimes(2);
      // When the own sound is chosen again
      await type(select, "v2");
      expect(getMedium().muted).toBe(false);
      expect(transcription.get().audioSourceIdBySourceId).toEqual({});
    });

    it("is greyed out for a recording that runs alone", async () => {
      await openRoom("source=a2");
      expect(getAudioSourceSelect().disabled).toBe(true);
      expect(getPane().textContent).toContain("Keine andere Aufnahme läuft zur selben Zeit.");
    });

    it("says whose sound plays where the chosen recording does not run", async () => {
      // Given A-01 open (10:02 to 12:31) with the sound of V-02 chosen, which starts at 10:33
      await openRoom("source=a1&at=60000");
      await type(getAudioSourceSelect(), "v2");
      const statusTexts = [...getPane().querySelectorAll('p[role="status"]')].map((status) => status.textContent);
      expect(statusTexts).toContain("V-02 läuft hier nicht. Du hörst A-01.");
    });
  });

  describe("“Leises anheben”", () => {
    it("switches the stored setting of the recording that is heard", async () => {
      const setVolumeSetting = vi.fn(async (_sourceId: string, _volumeSetting: VolumeSetting) => VIEW_WITH_VOLUME);
      await openRoom("source=v2", { setVolumeSetting }, VIEW_WITH_VOLUME);
      expect(getQuietPartsSwitch().checked).toBe(false);
      await click(getQuietPartsSwitch());
      expect(setVolumeSetting).toHaveBeenCalledExactlyOnceWith("v2", {
        ...VOLUME.volumeSetting,
        isVolumeCompressed: true,
      });
    });

    it("is greyed out for a recording without a volume setting", async () => {
      await openRoom("source=v2");
      expect(getQuietPartsSwitch().disabled).toBe(true);
    });
  });

  describe("without a playable medium", () => {
    it("shows a note in place of picture and waveform while the original is missing", async () => {
      await openRoom("source=v4");
      expect(getPane().textContent).toContain(
        "Das Original fehlt. Die Zeilen kannst du lesen und ändern, abspielen geht erst wieder, wenn die Datei da ist.",
      );
      expect(getPane().querySelector("video, audio, [role='slider']")).toBeNull();
      expect(getPane().querySelector("a")!.getAttribute("href")).toBe(`/session/${SESSION_ID}/material?source=v4`);
      expect(getButton("Abspielen").disabled).toBe(true);
      expect(getButton("+ 5 s").disabled).toBe(true);
      expect(getButton("Tempo").disabled).toBe(true);
      // And F4 starts nothing
      await pressKey("F4");
      expect(players.play).not.toHaveBeenCalled();
    });

    it("says that a file cannot be played and greys the buttons out", async () => {
      await openRoom("source=v2");
      await fire(getMedium(), new Event("error"));
      expect(getPane().textContent).toContain(
        "V-02 lässt sich nicht abspielen. Die Zeilen kannst du trotzdem lesen und ändern.",
      );
      expect(getButton("Abspielen").disabled).toBe(true);
    });

    it("shows progress and greys the buttons out until the medium is ready", async () => {
      vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
      await openRoom("source=v2&at=502000");
      expect(getPane().querySelector("progress")).not.toBeNull();
      expect(getButton("Abspielen").disabled).toBe(true);
      // When the media element has read its header
      await fire(getMedium(), new Event("loadedmetadata"));
      // Then it is at the point of the address and can play
      expect(getPane().querySelector("progress")).toBeNull();
      expect(getPositionMediaMs()).toBe(502_000);
      expect(getButton("Abspielen").disabled).toBe(false);
    });
  });

  describe("minimap", () => {
    it("moves the open recording to a time it runs at", async () => {
      await openRoom("source=v2&at=502000");
      await fire(getMinimap(), new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      expect(getPositionMediaMs()).toBe(562_000);
      expect(playback.get().positionPlainDateTimeMs).toBe(V2_START_PLAIN_DATE_TIME_MS + 562_000);
    });

    it("steps across a stretch without recordings to the next recording", async () => {
      // Given A-01 open half a minute before its end at 12:31; nothing runs until A-02 starts at 13:05
      const { history } = await openRoom("source=a1&at=8910000");
      // When → asks for a minute later
      await fire(getMinimap(), new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      await act(settle);
      // Then A-02 is open at its start
      expect(history.location.search).toBe("?source=a2&at=0");
      // When ← steps back from there
      await fire(getMinimap(), new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
      await act(settle);
      // Then A-01 is open a minute before its end
      expect(history.location.search).toBe("?source=a1&at=8880000");
    });
  });
});

function getButton(text: string) {
  return [...getPane().querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.includes(text),
  )!;
}

/** “Groß ansehen” in the corner of the video; `null` where it is not offered. */
function getEnlargeButton() {
  return getPane().querySelector<HTMLButtonElement>('button[aria-label="Groß ansehen"]');
}

/** The second `<video>` of the recording, in the lightbox; `null` while that is closed. */
/** The brief sign on a video that says whether the click on it plays or pauses. */
function getPlaybackActionSign() {
  return document.querySelector<HTMLElement>("[data-playback-action]");
}

function getLightboxVideo() {
  return getLightbox()?.querySelector<HTMLVideoElement>("video") ?? null;
}

function getLightbox() {
  return document.querySelector<HTMLDialogElement>("dialog[open]");
}

/** Presses a key with the focus on the heading of the video lightbox, where it starts. */
function pressInLightbox(key: string, code = key, modifiers: KeyboardEventInit = {}) {
  return fire(
    getLightbox()!.querySelector("h1")!,
    new KeyboardEvent("keydown", { key, code, ...modifiers, bubbles: true, cancelable: true }),
  );
}

function getLightboxButton(text: string) {
  return [...getLightbox()!.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.includes(text),
  )!;
}

function getPane() {
  return document.querySelector<HTMLElement>("main section section")!;
}

function getAudioSourceSelect() {
  return getPane().querySelector<HTMLSelectElement>("select")!;
}
function getQuietPartsSwitch() {
  return getPane().querySelector<HTMLInputElement>('input[role="switch"]')!;
}
function getMinimap() {
  return document.querySelector<HTMLElement>('main [role="slider"]')!;
}
function getPositionMediaMs() {
  return Math.round(getMedium().currentTime * 1000);
}

function getMedium() {
  return getPane().querySelector<HTMLMediaElement>("video, audio")!;
}

function openRoom(search: string, calls: Partial<Platform> = {}, sessionView: SessionView = TRANSCRIPTION_VIEW) {
  return openApp(`${ROOM}?${search}`, PROJECT, { getSession: async () => sessionView, getWaveformPeaks, ...calls });
}

function pressKey(key: string, more: KeyboardEventInit = {}) {
  return press({ key, code: key, ...more });
}

/** Presses the pointer on the waveform at a fraction of its width (it is 300 px wide in these tests). */
async function pressPointerOnWaveform(eventType: string, waveformFraction: number, target: Element = getWaveform()) {
  const waveform = getWaveform();
  waveform.getBoundingClientRect = () => new DOMRect(0, 0, 300, 72);
  waveform.setPointerCapture = () => {};
  for (const part of waveform.querySelectorAll<HTMLElement>("*"))
    part.getBoundingClientRect = () => new DOMRect(0, 72, 300, 4);
  await fire(
    target,
    new PointerEvent(eventType, { clientX: waveformFraction * 300, button: 0, pointerId: 1, bubbles: true }),
  );
}

function getWaveform() {
  return getPane().querySelector<HTMLElement>('[role="slider"]')!;
}
