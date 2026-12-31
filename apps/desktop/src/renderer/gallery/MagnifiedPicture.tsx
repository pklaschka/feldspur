/**
 * The magnifier of `ui` over a photo, for the state gallery: the lens at the spot the keyboard is at, as it stands
 * until the pointer comes over the picture.
 */
import { Magnifier } from "../ui/index.ts";
import { StageRow, Stage } from "./stage/index.ts";
import styles from "./MagnifiedPicture.module.css";

const PICTURE_ADDRESS = new URL("./picture.svg", import.meta.url).href;

/** A photo with the magnifier on the spot of it that the keyboard is at. */
export function MagnifiedPicture() {
  return (
    <Stage title="Magnifier">
      <StageRow label="On the keyboard's spot, twice as large">
        <div className={styles.magnifiedPicture}>
          <img className={styles.picture} src={PICTURE_ADDRESS} alt="Beispielfoto" data-magnified-picture />
          <Magnifier getMagnifiedElement={getPicture} keyboardPoint={{ x: 0.4, y: 0.5 }} />
        </div>
      </StageRow>
    </Stage>
  );
}

/** Finds the photo the lens copies from. */
function getPicture() {
  return document.querySelector<HTMLImageElement>("[data-magnified-picture]");
}
