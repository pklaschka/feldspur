import { useState } from "react";

/**
 * Whether the photo shown was open already before its subject opened on the sheet: stacking it, taking it out of its
 * stack, and undoing or redoing either give the open photo another subject. Then nobody has gone to the sheet to
 * describe a photo, and its text field must not take the focus: Mod + Z would belong to the field, not to the stack.
 *
 * @param photoId The photo shown.
 * @param photoSubjectId The photo on top of its stack; for a single photo the photo itself.
 * @returns `false` after someone opened the photo. The answer stays as it is until the subject changes, also while one
 *   looks through the photos of a stack.
 */
export function useWasPhotoOpenBefore(photoId: string, photoSubjectId: string): boolean {
  const [lastShown, setLastShown] = useState({ photoId, photoSubjectId, wasPhotoOpenBefore: false });
  const isSameSubject = lastShown.photoSubjectId === photoSubjectId;
  // Set while rendering and not in an effect: the sheet of the new subject must know it as it opens.
  if (!isSameSubject || lastShown.photoId !== photoId) {
    const wasPhotoOpenBefore = isSameSubject ? lastShown.wasPhotoOpenBefore : lastShown.photoId === photoId;
    setLastShown({ photoId, photoSubjectId, wasPhotoOpenBefore });
  }
  return lastShown.wasPhotoOpenBefore;
}
