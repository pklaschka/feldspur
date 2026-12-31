/**
 * The jump target in the address moves the playback all rooms share (`playback` in `platform`): whoever comes from the
 * search, the field calendar or “Zeigen” finds the playhead at the jump target, in whichever room it opens.
 */
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { getSessionViewQuery, playback, usePlatform } from "../../platform/index.ts";
import { findJumpTargetPlainDateTimeMs, type JumpTargetSearch } from "./jumpTarget.ts";

/**
 * Moves the shared playback to the point the address names, whenever the address names a new one. Playback continues
 * or stays paused, as it was. Call it in the page of a room, below the session's page that clears the playback when
 * the session changes.
 *
 * @param sessionId The open session, whose view says where its files and episodes lie.
 * @param isRoomOpen False where the address names no room: then nothing asks for the session's view.
 */
export function useSeekToJumpTarget(sessionId: string, isRoomOpen: boolean): void {
  const platform = usePlatform();
  const jumpTarget: JumpTargetSearch = useSearch({ strict: false });
  const { data: sessionView } = useQuery({ ...getSessionViewQuery(platform, sessionId), enabled: isRoomOpen });
  const jumpTargetPlainDateTimeMs = sessionView ? findJumpTargetPlainDateTimeMs(jumpTarget, sessionView) : null;
  // The playback lives outside React; the address is its source here, so it follows in an effect.
  useEffect(() => {
    if (jumpTargetPlainDateTimeMs !== null) playback.seek(jumpTargetPlainDateTimeMs);
  }, [jumpTargetPlainDateTimeMs]);
}
