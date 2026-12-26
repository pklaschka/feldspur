/** What the field keeps outside rendering about its draft and the project. */
export interface ImageDescriptionDraftMemory {
  /** The draft as the handlers left it, for saves that run later or while the sheet is being left. */
  draft: string;
  /** What the project holds as far as the field knows: what it opened with, sent, or was told from elsewhere. */
  savedText: string;
  /** Why the last save failed; `null` while none did. */
  lastError: unknown;
  /** The timer of the pause after the last key press. */
  pauseTimer: ReturnType<typeof setTimeout> | undefined;
}

/** Whether the project does not hold the draft yet. Blanks at its ends do not count, the project drops them. */
export function isImageDescriptionDraftUnsaved({ draft, savedText }: ImageDescriptionDraftMemory): boolean {
  return draft.trim() !== savedText;
}
