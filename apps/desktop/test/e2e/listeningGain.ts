/**
 * How loud an original is heard in the running app: the room “Vorschau” silences a device track behind the media
 * element, in Web Audio (`setListeningGain`), so the element itself does not say it.
 */

/** What `trackListeningGains` adds to every page. */
export interface WindowWithListeningGains {
  /** The factor the sound of a media element is heard with, all gains on its way together; 0: silenced. */
  getListeningGain: (mediaElement: HTMLMediaElement) => number;
}

/**
 * Runs in every page before its own scripts (`addInitScript`): remembers how Web Audio is connected, so
 * `getListeningGain` can follow the sound of a media element to the loudspeakers.
 */
export function trackListeningGains(): void {
  const sourceByElement = new WeakMap<HTMLMediaElement, AudioNode>();
  const nextNodeByNode = new WeakMap<AudioNode, AudioNode>();
  const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown;
  AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
    nextNodeByNode.set(this, args[0] as AudioNode);
    return connect.apply(this, args);
  } as typeof AudioNode.prototype.connect;
  const { createMediaElementSource } = AudioContext.prototype;
  AudioContext.prototype.createMediaElementSource = function (this: AudioContext, mediaElement) {
    const sourceNode = createMediaElementSource.call(this, mediaElement);
    sourceByElement.set(mediaElement, sourceNode);
    return sourceNode;
  };
  (window as unknown as WindowWithListeningGains).getListeningGain = (mediaElement) => {
    let listeningGain = mediaElement.muted ? 0 : mediaElement.volume;
    for (let node = sourceByElement.get(mediaElement); node; node = nextNodeByNode.get(node))
      if (node instanceof GainNode) listeningGain *= node.gain.value;
    return listeningGain;
  };
}
