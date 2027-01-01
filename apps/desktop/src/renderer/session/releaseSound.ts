/** Stopping a sound for good: what the player needs of a media element, and how it lets go of its file. */
/**
 * What the player needs of a media element. `HTMLAudioElement` fits; a test hands in its own.
 */
export interface Sound {
  /** Point in the file, in seconds. */
  currentTime: number;
  readonly paused: boolean;
  play: () => Promise<void>;
  pause: () => void;
  /** With `load()`, lets go of the file: `removeAttribute("src")`. */
  removeAttribute: (name: "src") => void;
  load: () => void;
}

/**
 * Stops a sound and lets go of its file. `pause()` alone keeps the media player in Chromium until the element is
 * collected, and a page may only hold a limited number of them: every start of playing makes new sounds.
 */
export function releaseSound(sound: Sound): void {
  sound.pause();
  sound.removeAttribute("src");
  sound.load();
}
