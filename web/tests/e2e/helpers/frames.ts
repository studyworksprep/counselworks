import type { BrowserContext } from "@playwright/test";

/** How long a real animation frame may take before the fallback steps in. */
const FRAME_TIMEOUT_MS = 500;
const STALL_MESSAGE = "[e2e] animation frame stalled";

const guarded = new WeakSet<BrowserContext>();

/**
 * React reveals streamed content (everything behind a loading.tsx) from a
 * requestAnimationFrame callback. When the browser stops producing frames the
 * content arrives but stays in a hidden element, so the page sits on its
 * skeleton and every locator times out; if React then re-renders, the same
 * content exists twice (react/react#36741, open as of 2026-12). People are
 * unaffected in a visible tab, and a hidden tab catches up when shown, but a
 * headless CI browser has nobody to bring it to the front.
 *
 * Real frames still win. Only a frame that is over 500 ms late is replaced by
 * a timer, and each page that needed it is logged, so the CI log shows whether
 * stalls are happening. Applies to the app's own origin only.
 */
export async function guardAnimationFrames(context: BrowserContext) {
  if (guarded.has(context)) return;
  guarded.add(context);

  const reported = new Set<string>();
  context.on("console", (message) => {
    if (message.text() !== STALL_MESSAGE) return;
    const url = message.page()?.url() ?? "unknown page";
    if (reported.has(url)) return;
    reported.add(url);
    console.log(`${STALL_MESSAGE}: ${url}`);
  });

  const origin = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").origin;
  await context.addInitScript(
    ({ origin, timeout, stallMessage }) => {
      if (window.location.origin !== origin) return;
      const request = window.requestAnimationFrame.bind(window);
      const cancel = window.cancelAnimationFrame.bind(window);
      const timers = new Map<number, number>();

      window.requestAnimationFrame = (callback) => {
        const id = request((time) => {
          window.clearTimeout(timers.get(id));
          timers.delete(id);
          callback(time);
        });
        timers.set(
          id,
          window.setTimeout(() => {
            timers.delete(id);
            cancel(id);
            console.warn(stallMessage);
            callback(performance.now());
          }, timeout)
        );
        return id;
      };
      window.cancelAnimationFrame = (id) => {
        window.clearTimeout(timers.get(id));
        timers.delete(id);
        cancel(id);
      };
    },
    { origin, timeout: FRAME_TIMEOUT_MS, stallMessage: STALL_MESSAGE }
  );
}
