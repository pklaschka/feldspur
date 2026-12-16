/**
 * Placeholder for an area that is not built: title and one sentence on what the area is for.
 */
import type { ReactNode } from "react";
import { MessagePage, type MessagePageProps } from "./MessagePage.tsx";

/**
 * Title and one sentence for an area that is not built.
 *
 * @param props.heading Level of the title: inside the frame the header already carries the page's `h1`, the
 *   placeholder then steps down to `h2`.
 */
export function Placeholder(props: { title: string; heading?: MessagePageProps["heading"]; children: ReactNode }) {
  return (
    <MessagePage as="section" title={props.title} heading={props.heading}>
      <p>{props.children}</p>
    </MessagePage>
  );
}
