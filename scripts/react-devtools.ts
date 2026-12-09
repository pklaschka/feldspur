/**
 * Connects the UI to the standalone React DevTools (`npx react-devtools@8`, see AGENTS.md) while developing with
 * `vp dev`. Opt-in with `FELDSPUR_REACT_DEVTOOLS=1`, because without a running DevTools window the renderer would try
 * to reconnect and log a failed WebSocket every few seconds.
 *
 * Only for the dev server (`apply: "serve"`): `vp build` never sees this plugin, so neither the backend of the
 * DevTools nor the loosened Content Security Policy can end up in the shipped app.
 *
 * Why the standalone window and not the Chrome extension: Electron can load extensions, but the Manifest V3 React
 * DevTools extension only partly works there. The standalone window speaks to the page over a WebSocket and works the
 * same in Electron and in a browser (the state gallery at `http://localhost:5173/gallery.html`).
 */
import type { Plugin } from "vite-plus";

const PUBLIC_ID = "/@feldspur/react-devtools.js";
const RESOLVED_ID = "\0feldspur-react-devtools";
const PORT = 8097;

// The hook must exist before `react-dom` is evaluated and before the Fast Refresh preamble of `@vitejs/plugin-react`,
// which otherwise installs a stub hook that the DevTools then leave alone. The plugin puts this module in its own
// `<script type="module">` at the very top of `<head>`; module scripts run in document order.
const BACKEND = `import { initialize, connectToDevTools } from "react-devtools-core";
initialize();
connectToDevTools({ port: ${PORT}, retryConnectionDelay: 2000 });
`;

const CSP_CONTENT = /(http-equiv="Content-Security-Policy"\s+content=")([^"]*)"/;

/**
 * Allows the WebSocket to the DevTools window in the page's Content Security Policy: appended to `connect-src`, or as
 * a new `connect-src` where the page only has `default-src` (the state gallery).
 *
 * @param html The page as Vite reads it from `src/renderer`.
 * @returns The page with the loosened policy; throws if the page has no policy in a `<meta>` tag.
 */
function allowDevtoolsSocket(html: string): string {
  const socket = `ws://localhost:${PORT}`;
  if (!CSP_CONTENT.test(html)) throw new TypeError("react-devtools: page without a Content-Security-Policy <meta> tag");
  return html.replace(CSP_CONTENT, (_match, start: string, policy: string) => {
    const directives = policy
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean);
    const connect = directives.findIndex((part) => part.startsWith("connect-src "));
    if (connect === -1) directives.push(`connect-src 'self' ${socket}`);
    else directives[connect] += ` ${socket}`;
    return `${start}${directives.join("; ")}"`;
  });
}

/**
 * The plugin; it does nothing unless enabled.
 *
 * @param enabled Whether to connect to the DevTools window; by default from `FELDSPUR_REACT_DEVTOOLS=1`.
 */
export function reactDevtools(enabled = process.env.FELDSPUR_REACT_DEVTOOLS === "1"): Plugin {
  return {
    name: "feldspur:react-devtools",
    apply: (_config, { command }) => enabled && command === "serve",
    resolveId: (id) => (id === PUBLIC_ID ? RESOLVED_ID : undefined),
    load: (id) => (id === RESOLVED_ID ? BACKEND : undefined),
    transformIndexHtml: {
      // "post" with "head-prepend": the tag lands above those of all other plugins.
      order: "post",
      handler: (html) => ({
        html: allowDevtoolsSocket(html),
        tags: [{ tag: "script", attrs: { type: "module", src: PUBLIC_ID }, injectTo: "head-prepend" }],
      }),
    },
  };
}
