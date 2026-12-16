/**
 * Placeholder for an area that does not exist yet: title and one sentence on what is being built here. Only for the
 * time of the rebuild (#251); the building block disappears with stage 10.
 */
import type { ReactNode } from "react";
import { MessagePage, type MessagePageProps } from "./MessagePage.tsx";

/**
 * Title and one sentence for an area that does not exist yet.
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
