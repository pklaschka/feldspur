/**
 * The Vite plugin for the standalone React DevTools (`scripts/react-devtools.ts`): only active with `vp dev` and the
 * switch, and it loosens the page's Content Security Policy only by the DevTools socket.
 */
import { describe, expect, it } from "vite-plus/test";
import { reactDevtools } from "./react-devtools.ts";

type Apply = (config: object, env: { command: "build" | "serve" }) => boolean;
type IndexHtml = { handler: (html: string) => { html: string; tags: { attrs: { src: string } }[] } };

const page = (policy: string) => `<head><meta
      http-equiv="Content-Security-Policy"
      content="${policy}"
    /></head>`;

describe("React DevTools plugin", () => {
  it.each`
    enabled  | command    | active
    ${true}  | ${"serve"} | ${true}
    ${true}  | ${"build"} | ${false}
    ${false} | ${"serve"} | ${false}
  `("enabled=$enabled with $command is active: $active", ({ enabled, command, active }) => {
    const apply = reactDevtools(enabled).apply as unknown as Apply;
    expect(apply({}, { command })).toBe(active);
  });

  it.each`
    policy                                                      | expected
    ${"default-src 'self'; connect-src 'self' feldspur-media:"} | ${"default-src 'self'; connect-src 'self' feldspur-media: ws://localhost:8097"}
    ${"default-src 'self'; frame-src 'self'"}                   | ${"default-src 'self'; frame-src 'self'; connect-src 'self' ws://localhost:8097"}
  `("allows the DevTools socket in “$policy”", ({ policy, expected }) => {
    const { html, tags } = (reactDevtools(true).transformIndexHtml as unknown as IndexHtml).handler(page(policy));
    expect(html).toBe(page(expected));
    expect(tags[0]?.attrs.src).toBe("/@feldspur/react-devtools.js");
  });

  it("refuses a page without a Content-Security-Policy", () => {
    const transform = reactDevtools(true).transformIndexHtml as unknown as IndexHtml;
    expect(() => transform.handler("<head></head>")).toThrow("Content-Security-Policy");
  });
});
