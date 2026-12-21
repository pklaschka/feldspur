import { Trans } from "@lingui/react/macro";
import { MessagePage } from "../../ui/index.ts";

/**
 * What the room “Transkription” says on the right when its address names a recording, diary entry or context item
 * the session does not hold (any more): that it is gone, and that the list on the left leads on.
 */
export function MissingSubjectMessage() {
  return (
    <MessagePage
      heading="h2"
      title={
        <Trans comment="Heading in the room “Transkription” when the address names a recording, diary entry or context item that was deleted">
          Das gibt es nicht mehr.
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Transkription”, below “Das gibt es nicht mehr.”: the list on the left of the room offers everything that is there">
          Wähl links aus, womit du weitermachst.
        </Trans>
      </p>
    </MessagePage>
  );
}
