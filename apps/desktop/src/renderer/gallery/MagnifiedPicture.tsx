/**
 * The magnifier of `ui` over a photo, for the state gallery: the lens resting where the keyboard would be, as it stands
 * until the pointer comes.
 */
import { Magnifier } from "../ui/index.ts";
import { StageRow, Stage } from "./stage/index.ts";
import styles from "./MagnifiedPicture.module.css";

const PICTURE_ADDRESS = new URL("./picture.svg", import.meta.url).href;

/** A photo with the magnifier resting on a spot of it. */
export function MagnifiedPicture() {
  return (
    <Stage title="Magnifier">
      <StageRow label="Resting on a spot, twice as large">
        <div className={styles.magnifiedPicture}>
          <img className={styles.picture} src={PICTURE_ADDRESS} alt="Beispielfoto" data-magnified-picture />
          <Magnifier getMagnifiedElement={getPicture} restingPoint={{ x: 0.4, y: 0.5 }} />
        </div>
      </StageRow>
    </Stage>
  );
}

/** Finds the photo the lens copies from. */
function getPicture() {
  return document.querySelector<HTMLImageElement>("[data-magnified-picture]");
}
