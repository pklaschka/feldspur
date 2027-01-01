// @vitest-environment happy-dom
/**
 * “Erweiterte Tonspurkontrolle” (advanced audio track control) of the exported HTML file
 * (`packages/media/src/viewer/runtime.ts`): which video it takes for its own, and what is to be heard: its own playback
 * of the granted file, or the audio tracks a browser on WebKit (Safari) switches itself. In the app's DOM stand-in,
 * because the viewer's script runs in a browser.
 */
import { ProjectStore } from "@feldspur/core";
import { createSessionTranscript, getViewerParts } from "@feldspur/media";
import { runViewer } from "@feldspur/media/viewer-runtime";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { getViewerScript } from "../../../../packages/media/src/viewer/html.ts";
import type { Mp4AudioInfo, Mp4AudioTrack } from "../../../../packages/media/src/viewer/mp4-audio.ts";
import { stubHighlights } from "../stand-in-highlights.ts";

interface ViewerWindow {
  feldspur: {
    state: { knownHandle: unknown };
    grant: (file: File, handle: null) => Promise<boolean>;
    setTrackControl: (mode: "mix" | "free") => void;
  };
}

const AUDIO_TRACK: Mp4AudioTrack = {
  index: 0,
  trackId: 2,
  title: "Mischung aller Geräte",
  codec: "mp4a.40.2",
  audioSpecificConfig: null,
  sampleRate: 48_000,
  channels: 2,
  offsets: new Float64Array(),
  sizes: new Uint32Array(),
  times: new Float64Array(),
  durations: new Float64Array(),
};

const SAMPLE_RATE = 48_000;

beforeEach(() => {
  stubHighlights();
  vi.stubGlobal("AudioDecoder", { isConfigSupported: () => Promise.resolve({ supported: true }) });
  vi.stubGlobal(
    "AudioContext",
    class {
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: () => {} });
      createAnalyser = () => ({ connect: () => {} });
      close = () => Promise.resolve();
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Viewer: the script as the HTML file embeds it", () => {
  it("runs from its source text alone, with nothing of the modules it was written in", async () => {
    // Given: the page, and no viewer from a test before
    document.body.innerHTML = getPageHtml();
    Reflect.deleteProperty(window, "feldspur");
    // When: the text between the page's script tags runs, where only the browser's globals exist. A name taken from
    // the module around `runViewer`, `readMp4Audio` or `attachTooltips` would be unknown here.
    new Function(getViewerScript())();
    // Then: the viewer stands
    expect(document.getElementById("video-duration")!.textContent).toBe(" von 0:00:00");
    // And: it reads a file with the reader embedded beside it
    expect(await getViewer().grant(new File(["no video"], "Markt.mp4"), null)).toBe(false);
    expect(getText("track-control-chosen-file")).toBe("Markt.mp4 · kein MP4-Video");
  });
});

describe("Viewer: which video “Erweiterte Tonspurkontrolle” takes", () => {
  it.each`
    video                               | comment                                                                | seconds | isTaken
    ${"its own"}                        | ${"Feldspur-Montage, Montage-ID FS-AAAA-BBBB. Quellen: Ton.wav."}      | ${60}   | ${true}
    ${"one re-encoded without comment"} | ${""}                                                                  | ${60}   | ${true}
    ${"one with a comment of its own"}  | ${"Verkleinert für den Vortrag"}                                       | ${60}   | ${true}
    ${"one of another session"}         | ${"Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: Ton.wav."}      | ${60}   | ${false}
    ${"one that only cites its ID"}     | ${"Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: FS-AAAA-BBBB."} | ${60}   | ${false}
    ${"one from before the ID"}         | ${"Feldspur-Montage. Quellen: Ton.wav."}                               | ${60}   | ${false}
    ${"one of another length"}          | ${""}                                                                  | ${90}   | ${false}
  `("$video: $isTaken", async ({ comment, seconds, isTaken }) => {
    expect(await grantVideo(comment, seconds)).toBe(isTaken);
    expect(document.getElementById("track-control-error")!.hidden).toBe(isTaken);
  });

  it("says of a video of another session by which montage ID it differs", async () => {
    // When
    await grantVideo("Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: Ton.wav.");
    // Then
    expect(getText("track-control-error-heading")).toBe("Das ist ein anderes Video.");
    expect(getText("track-control-chosen-file")).toBe("Markt.mp4 · 0:01:00 · 2 Tonspuren · Montage-ID FS-DDDD-EEEE");
    expect(getText("track-control-expected-file")).toBe(
      "Wochenmarkt.mp4 · 0:01:00 · 2 Tonspuren · Montage-ID FS-AAAA-BBBB",
    );
  });
});

describe("Viewer: an address with a position (“Stelle kopieren”)", () => {
  it.each`
    video                                         | readyState
    ${"had its metadata before the script began"} | ${1}
    ${"gets its metadata later"}                  | ${0}
  `("puts a video that $video at the position, so it plays from there", ({ readyState }: { readyState: number }) => {
    // Given: the address names second 30
    location.hash = "#t=30";
    // The DOM stand-in does not know the constant the script compares `readyState` with.
    Object.assign(HTMLMediaElement, { HAVE_METADATA: 1 });
    onTestFinished(() => {
      location.hash = "";
      Reflect.deleteProperty(HTMLMediaElement, "HAVE_METADATA");
    });
    // When: the page opens
    showPage({ durationSeconds: 60, trackCount: 2, comment: "", audio: [AUDIO_TRACK] }, (video) => {
      Object.defineProperty(video, "readyState", { configurable: true, value: readyState });
      Object.defineProperty(video, "currentTime", { configurable: true, writable: true, value: 0 });
    });
    const video = document.querySelector("video")!;
    if (readyState === 0) {
      Object.defineProperty(video, "readyState", { configurable: true, value: 1 });
      video.dispatchEvent(new Event("loadedmetadata"));
    }
    // Then
    expect(video.currentTime).toBe(30);
  });
});

describe("Viewer: a video the browser remembers (“Erneut freigeben”)", () => {
  it("asks for the video anew when the remembered one is no longer at its place", async () => {
    // Given: access is allowed again, but the file was moved since
    showPage({ durationSeconds: 60, trackCount: 3, comment: "", audio: [AUDIO_TRACK, AUDIO_TRACK] });
    getViewer().state.knownHandle = {
      requestPermission: () => Promise.resolve("granted"),
      getFile: () => Promise.reject(new DOMException("moved", "NotFoundError")),
    };
    // When
    document.getElementById("track-control-allow-again")!.click();
    // Then: the wizard stands at the step that grants a video
    const wizard = document.querySelector<HTMLDialogElement>("#track-control")!;
    await vi.waitFor(() => expect(wizard.open).toBe(true));
    expect(wizard.dataset.at).toBe("2");
  });
});

/** A minute of audio in packets of half a second. */
const PLAYABLE_TRACK: Mp4AudioTrack = {
  ...AUDIO_TRACK,
  offsets: Float64Array.from({ length: 120 }, (_, packetIndex) => packetIndex),
  sizes: new Uint32Array(120).fill(1),
  times: Float64Array.from({ length: 120 }, (_, packetIndex) => packetIndex / 2),
  durations: new Float64Array(120).fill(0.5),
};

/** An `AudioData` as WebKit has it: after `close()` it says that it begins at 0. */
class WebKitAudioData {
  numberOfChannels = 1;
  numberOfFrames = SAMPLE_RATE / 2;
  sampleRate = SAMPLE_RATE;
  timestamp: number;
  constructor(timestamp: number) {
    this.timestamp = timestamp;
  }
  copyTo(samples: Float32Array) {
    samples.fill(0.5);
  }
  close() {
    this.timestamp = 0;
  }
}

describe("Viewer: own playback of a device track", () => {
  it("starts the sound where the video is, also where closed audio data forget their time (Safari)", async () => {
    // Given: an output whose clock stands at 100 s, and a video at 10 s
    const output = stubSoundOutput();
    // When
    await hearDeviceAlone();
    await vi.waitFor(() => expect(output.starts.length).toBeGreaterThanOrEqual(2));
    // Then: the block from second 10 is timed as if begun at 100 s, the one from second 12 two seconds after it
    const getBlockStart = ({ when, offset }: { when: number; offset: number }) => when - offset;
    expect(getBlockStart(output.starts[0]!)).toBeCloseTo(100);
    expect(getBlockStart(output.starts[1]!)).toBeCloseTo(102);
    // And: only the device is to be heard, not the mix of the video
    expect(document.querySelector("video")!.muted).toBe(true);
    expect(getText("mix-state")).toBe("Nur Gerät 1");
  });

  it.each`
    fault                | canDecode | canPlay  | isMixBack
    ${"decodes nothing"} | ${false}  | ${true}  | ${true}
    ${"plays nothing"}   | ${true}   | ${false} | ${true}
    ${"has no fault"}    | ${true}   | ${true}  | ${false}
  `("a browser that $fault: says so and brings back the mix: $isMixBack", async ({ canDecode, canPlay, isMixBack }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    onTestFinished(() => void vi.useRealTimers());
    // Given
    const output = stubSoundOutput({ canDecode, canPlay });
    await hearDeviceAlone();
    const video = document.querySelector("video")!;
    // When: six seconds pass
    for (let tickCount = 0; tickCount < 30; tickCount++) {
      output.currentTime += 0.2;
      video.currentTime += 0.2;
      await vi.advanceTimersByTimeAsync(200);
    }
    // Then
    expect(video.muted).toBe(!isMixBack);
    expect(getToastText()).toBe(
      isMixBack ? "Dieser Browser spielt die gewählten Tonspuren nicht ab. Zu hören ist wieder die Mischung." : "",
    );
    expect(getText("mix-state")).toBe(isMixBack ? "Zu hören: alle Geräte" : "Nur Gerät 1");
  });

  it("does not take the silence after each jump for a fault while someone moves through the video", async () => {
    // Given: a device alone, playing and to be heard
    const output = stubSoundOutput();
    await hearDeviceAlone();
    await vi.waitFor(() => expect(output.starts.length).toBeGreaterThan(0));
    const video = document.querySelector("video")!;
    // When: thirty jumps follow each other faster than the sound can start again
    for (let jumpCount = 0; jumpCount < 30; jumpCount++) {
      output.starts.length = 0;
      video.currentTime += 1;
      video.dispatchEvent(new Event("seeked"));
    }
    // Then: the device stays alone, nothing is said
    expect(getToastText()).toBe("");
    expect(getText("mix-state")).toBe("Nur Gerät 1");
  });
});

describe("Viewer: a browser that switches the audio tracks itself (Safari)", () => {
  beforeEach(() => void stubSoundOutput());
  /** Shows a page whose video knew its tracks before the script began to listen. */
  function showPageWithBrowserTracks(deviceCount: number, canSwitch = true) {
    const browserTracks = createBrowserTracks(deviceCount + 1, canSwitch);
    showPage(
      {
        durationSeconds: 60,
        trackCount: deviceCount + 2,
        comment: "",
        audio: Array(deviceCount + 1).fill(AUDIO_TRACK),
      },
      (video) => Object.defineProperty(video, "audioTracks", { configurable: true, value: browserTracks }),
    );
    return () => browserTracks.map((browserTrack) => browserTrack.enabled);
  }
  const getStep = () => {
    const dialog = document.querySelector<HTMLDialogElement>("#track-control")!;
    return dialog.open ? dialog.dataset.at : null;
  };

  const click = (id: string) => document.getElementById(id)!.click();
  const isHidden = (id: string) => document.getElementById(id)!.hidden;
  /** The steps the wizard announces in its header. */
  const getAnnouncedSteps = () =>
    [...document.querySelectorAll<HTMLElement>("#track-control-steps li")]
      .filter((stepElement) => !stepElement.hidden)
      .map((stepElement) => stepElement.textContent);

  it("needs no video with two devices: every choice is one of them or both", () => {
    const getEnabledTracks = showPageWithBrowserTracks(2);
    // When: the wizard is opened and followed
    click("track-control-button");
    expect(getAnnouncedSteps()).toEqual(["Worum es geht", "Einzelspuren hören"]);
    expect(isHidden("track-control-why")).toBe(true);
    click("track-control-next");
    // Then: it is at the end at once
    expect(getStep()).toBe("3");
    expect(isHidden("track-control-several-solo")).toBe(false);
    document.querySelector<HTMLDialogElement>("#track-control")!.close();
    // When / Then: solo switches the track, both together are the mix, and nothing asks for the video
    clickSolo(1);
    expect(getEnabledTracks()).toEqual([false, false, true]);
    clickSolo(0);
    expect(getEnabledTracks()).toEqual([true, false, false]);
    expect(getStep()).toBeNull();
    expect(getToastText()).toBe("");
  });

  it("shows the whole wizard with granting the video at once where a choice can need it", async () => {
    showPageWithBrowserTracks(3);
    // When
    click("track-control-button");
    // Then: the first step already says that and why the video is to be granted, for Safari
    expect(getAnnouncedSteps()).toEqual(["Worum es geht", "Video freigeben", "Einzelspuren hören"]);
    expect(isHidden("track-control-why")).toBe(false);
    const shownReason = document.querySelector("#track-control-why [data-for-browser]:not([hidden])")!.textContent;
    expect(shownReason).toContain("Safari spielt aus einer Videodatei immer nur eine Tonspur");
    click("track-control-next");
    expect(getStep()).toBe("2");
    // When: the video is granted, and several devices are chosen
    await getViewer().grant(new File([], "Markt.mp4"), null);
    document.querySelector<HTMLDialogElement>("#track-control")!.close();
    // Then: the short guide says that several devices can be chosen
    click("track-control-button");
    expect(getStep()).toBe("3");
    expect(getText("track-control-done-heading")).toBe("Die Einzelspuren sind frei");
    expect(isHidden("track-control-several-solo")).toBe(false);
    document.querySelector<HTMLDialogElement>("#track-control")!.close();
    clickSolo(0);
    clickSolo(2);
    // Then: no second dialog
    expect(getStep()).toBeNull();
    expect(getText("mix-state")).toBe("Nur Gerät 1, Gerät 3");
  });

  it("changes nothing when the wizard is closed instead of granting", () => {
    showPageWithBrowserTracks(3);
    click("track-control-button");
    click("track-control-next");
    // When
    document.querySelector<HTMLDialogElement>("#track-control")!.close();
    // Then: as before, and the button begins at the beginning
    expect(getText("mix-state")).toBe("Zu hören: Mischung");
    click("track-control-button");
    expect(getStep()).toBe("1");
  });

  it("goes on without the video when asked to, and opens no dialog by itself afterwards", () => {
    const getEnabledTracks = showPageWithBrowserTracks(3);
    click("track-control-button");
    click("track-control-next");
    // When
    click("track-control-without-video");
    // Then: at the end, without claiming that the video was granted; the way there stays open
    expect(getStep()).toBe("3");
    expect(getAnnouncedSteps()).toEqual(["Worum es geht", "Einzelspuren hören"]);
    expect(getText("track-control-done-heading")).toBe("Du kannst jedes Gerät einzeln hören");
    expect(isHidden("track-control-grant")).toBe(false);
    // And: the short guide does not promise a choice of several devices, which only the video can play
    expect(isHidden("track-control-several-solo")).toBe(true);
    document.querySelector<HTMLDialogElement>("#track-control")!.close();
    // When / Then: a single device plays
    clickSolo(0);
    expect(getEnabledTracks()).toEqual([false, true, false, false]);
    // When: a second one
    clickSolo(2);
    // Then: a message instead of a dialog, and the mix meanwhile
    expect(getStep()).toBeNull();
    expect(getToastText()).toBe(
      "Für diese Auswahl braucht Safari das Video: Gib es über „Einzelspuren“ frei. Zu hören ist die Mischung.",
    );
    expect(getEnabledTracks()).toEqual([true, false, false, false]);
    expect(getText("mix-state")).toBe("Zu hören: Mischung, das Video ist nicht freigegeben");
    // And: the button leads straight to granting
    click("track-control-button");
    expect(getStep()).toBe("2");
  });

  it("does not ask for the video where the browser could not read it (Safari before 26)", () => {
    // Given: a browser that switches the tracks itself, but cannot decode audio from a file
    vi.stubGlobal("AudioDecoder", undefined);
    showPageWithBrowserTracks(3);
    getViewer().setTrackControl("free");
    // When: two of three devices
    clickSolo(0);
    clickSolo(2);
    // Then: it says what this browser can do, and the button leads to the short guide, not to granting
    expect(getStep()).toBeNull();
    expect(getToastText()).toBe("Dieser Browser spielt nur ein Gerät oder alle zusammen. Zu hören ist die Mischung.");
    expect(getText("mix-state")).toBe("Zu hören: Mischung, dieser Browser spielt nur ein Gerät oder alle");
    document.getElementById("track-control-button")!.click();
    expect(getStep()).toBe("3");
    expect(getText("track-control-limits")).toBe("Dieser Browser spielt nur ein Gerät oder alle zusammen.");
    expect(isHidden("track-control-several-solo")).toBe(true);
  });

  it("offers the way over the file for a browser that switches, but plays the wrong track", () => {
    showPageWithBrowserTracks(2);
    document.getElementById("track-control-button")!.click();
    document.getElementById("track-control-next")!.click();
    expect(document.getElementById("track-control-grant")!.hidden).toBe(false);
    document.getElementById("track-control-grant")!.click();
    expect(getStep()).toBe("2");
  });

  it("says when the browser does not take the switch, and goes the way over the file from then on", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    onTestFinished(() => void vi.useRealTimers());
    showPageWithBrowserTracks(2, false);
    getViewer().setTrackControl("free");
    // When
    clickSolo(0);
    vi.advanceTimersByTime(1000);
    // Then
    expect(getToastText()).toBe("Dieser Browser schaltet die Tonspuren nicht selbst um. Gib dafür das Video frei.");
    document.getElementById("track-control-button")!.click();
    document.getElementById("track-control-next")!.click();
    expect(getStep()).toBe("2");
  });
});

/** Shows the page of a montage with one device and grants access to a video with this comment and length. */
function grantVideo(comment: string, durationSeconds = 60): Promise<boolean> {
  showPage({ durationSeconds, trackCount: 3, comment, audio: [AUDIO_TRACK, AUDIO_TRACK] });
  return getViewer().grant(new File([], "Markt.mp4"), null);
}

function getViewer() {
  return (window as unknown as ViewerWindow).feldspur;
}

/**
 * Starts the script of the page for a montage of one minute with an audio track for each device after the mix.
 *
 * @param info What the script reads from the video file.
 * @param prepareVideo Changes the page's `<video>` before the script starts.
 */
function showPage(info: Mp4AudioInfo, prepareVideo: (video: HTMLVideoElement) => void = () => {}): void {
  const deviceNames = info.audio.slice(1).map((_, deviceIndex) => `Gerät ${deviceIndex + 1}`);
  document.body.innerHTML = getPageHtml();
  const viewerDataElement = document.getElementById("feldspur-daten")!;
  const viewerData = JSON.parse(viewerDataElement.textContent) as Record<string, unknown>;
  Object.assign(viewerData, {
    montageId: "FS-AAAA-BBBB-CCCC",
    durationMs: 60_000,
    audio: ["Mischung aller Geräte", ...deviceNames],
    lanes: deviceNames.map((title, deviceIndex) => ({
      title,
      kind: "audio",
      ref: false,
      audio: deviceIndex + 1,
      clips: [],
    })),
  });
  viewerDataElement.textContent = JSON.stringify(viewerData);
  prepareVideo(document.querySelector("video")!);
  runViewer(() => Promise.resolve(info));
}

/** The page of an exported HTML file in the document, from a session without material. */
function getPageHtml(): string {
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
  const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
  store.close();
  return getViewerParts(sessionTranscript, { mediaFileName: "Wochenmarkt.mp4", stills: new Map() }).body;
}

function getToastText() {
  return document.getElementById("toast")!.classList.contains("show") ? getText("toast").replaceAll("\u00a0", " ") : "";
}

function getText(id: string) {
  return document.getElementById(id)!.textContent;
}

/**
 * Stands in for the decoder and the audio output of a browser.
 *
 * @param canDecode Whether the decoder gives anything back.
 * @param canPlay Whether what is started reaches the output.
 * @returns The clock of the output, and where in it the sources were started, each with the second of its buffer.
 */
function stubSoundOutput({ canDecode = true, canPlay = true } = {}) {
  const output = { currentTime: 100, starts: [] as { when: number; offset: number }[] };
  vi.stubGlobal(
    "AudioDecoder",
    class {
      static isConfigSupported = () => Promise.resolve({ supported: true });
      state = "configured";
      private readonly callbacks: { output: (audioData: WebKitAudioData) => void };
      constructor(callbacks: { output: (audioData: WebKitAudioData) => void }) {
        this.callbacks = callbacks;
      }
      configure() {}
      decode({ timestamp }: { timestamp: number }) {
        if (canDecode) this.callbacks.output(new WebKitAudioData(timestamp));
      }
      flush = () => Promise.resolve();
      close() {
        this.state = "closed";
      }
    },
  );
  vi.stubGlobal(
    "EncodedAudioChunk",
    class {
      timestamp: number;
      constructor({ timestamp }: { timestamp: number }) {
        this.timestamp = timestamp;
      }
    },
  );
  vi.stubGlobal(
    "AudioContext",
    class {
      destination = {};
      get currentTime() {
        return output.currentTime;
      }
      createGain = () => ({ gain: { value: 1 }, connect: () => {} });
      createAnalyser = () => ({
        fftSize: 16,
        connect: () => {},
        getFloatTimeDomainData: (samples: Float32Array) => samples.fill(canPlay && output.starts.length ? 0.5 : 0),
      });
      createBuffer = (_channelCount: number, frameCount: number, sampleRate: number) => {
        const samples = new Float32Array(frameCount);
        return {
          sampleRate,
          duration: frameCount / sampleRate,
          copyToChannel: (source: Float32Array, _channel: number, frameOffset: number) =>
            samples.set(source, frameOffset),
          getChannelData: () => samples,
        };
      };
      createBufferSource = () => ({
        connect: () => {},
        addEventListener: () => {},
        stop: () => {},
        disconnect: () => {},
        start: (when: number, offset = 0) => output.starts.push({ when, offset }),
      });
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
    },
  );
  return output;
}

/** Shows a page with one device whose video plays at second 10, grants the video and puts the device solo. */
async function hearDeviceAlone() {
  showPage({ durationSeconds: 60, trackCount: 3, comment: "", audio: [PLAYABLE_TRACK, PLAYABLE_TRACK] }, letPlayAt(10));
  await getViewer().grant(new File(["x".repeat(200)], "Markt.mp4"), null);
  clickSolo(0);
}

function clickSolo(deviceIndex: number) {
  return document.querySelector<HTMLElement>(`.lane[data-lane="${deviceIndex}"] .solo`)!.click();
}

/** Makes the `<video>` say that it plays at `currentTime`. */
function letPlayAt(currentTime: number) {
  return (video: HTMLVideoElement) => {
    Object.defineProperty(video, "paused", { configurable: true, get: () => false });
    Object.defineProperty(video, "currentTime", { configurable: true, writable: true, value: currentTime });
  };
}

/** The audio tracks of a video as WebKit offers them; `canSwitch`: whether it takes what is set. */
function createBrowserTracks(trackCount: number, canSwitch = true) {
  let enabledTrackIndex = 0;
  return Array.from({ length: trackCount }, (_, trackIndex) => ({
    get enabled() {
      return enabledTrackIndex === trackIndex;
    },
    // Only one track at a time, as in Safari: switching off the chosen one leaves none.
    set enabled(isEnabled: boolean) {
      if (!canSwitch) return;
      if (isEnabled) enabledTrackIndex = trackIndex;
      else if (enabledTrackIndex === trackIndex) enabledTrackIndex = -1;
    },
  }));
}
