import type { Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";

/**
 * Clerk Backend API helpers for the golden-path suite (fix plan 7.10).
 *
 * Personas are provisioned as real users in the Clerk DEV instance via the
 * Backend API (idempotent), then signed in with @clerk/testing's
 * ticket-based signIn — no UI scraping of the Clerk widget, no emails.
 * The app's claim path (resolveUserAndFirm) links each first sign-in to its
 * pre-staged `invited_` placeholder row by email, exactly like a real
 * invitee who signs up with the invited address.
 */

const CLERK_API_URL = process.env.CLERK_API_URL ?? "https://api.clerk.com";

/** Clerk's documented 429 backoff hint, in seconds, when it sends one. */
const DEFAULT_RETRY_AFTER_S = 10;
const MAX_ATTEMPTS = 4;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const devSessionPages = new WeakSet<Page>();

/** Report when the app sends a signed-in page back to /sign-in. The page then
 * just looks empty to the test that was using it. Logs Clerk's own reason and
 * which cookies were sent, by name only: their values are credentials.
 */
function reportLostSessions(page: Page) {
  page.on("response", async (response) => {
    const request = response.request();
    if (response.status() < 300 || response.status() > 399) return;
    const location = response.headers()["location"];
    if (!location || new URL(location, response.url()).pathname !== "/sign-in") return;
    const headers = await request.allHeaders().catch(() => ({}) as Record<string, string>);
    const cookies = (headers.cookie ?? "").split(";").map((cookie) => cookie.split("=")[0].trim())
      .filter((name) => name.startsWith("__")).sort().join(", ");
    const { "x-clerk-auth-status": status, "x-clerk-auth-reason": reason } = response.headers();
    console.log(
      `[e2e] signed-in page sent to /sign-in from ${new URL(response.url()).pathname} ` +
        `(${request.isNavigationRequest() ? "page load" : "background request"}): ` +
        `status=${status ?? "none"} reason=${reason ?? "none"} cookies=[${cookies}]`
    );
  });
}

/** Make page loads finish when their content is showing, not just received.
 * React holds streamed content in a hidden element for a moment before it
 * reveals it (at most about 2.3 seconds after loading starts). If the page
 * re-renders in that window, the same text exists twice, one copy hidden, and
 * strict locators fail on a page that looks right. Nothing is skipped: a page
 * that never reveals its content is logged and its assertions still fail.
 * "Not found" pages keep an empty hidden element for good, so those are ignored.
 */
function waitForStreamedContent(page: Page) {
  const revealed = async () => {
    // Timed polling, because a stalled browser also stops animation frames.
    await page
      .waitForFunction(() => [...document.querySelectorAll('div[hidden][id^="S:"]')].every((held) => !held.textContent?.trim()), undefined, { polling: 50, timeout: 5_000 })
      .catch(() => {
        if (!page.isClosed()) console.log(`[e2e] streamed content still hidden after 5s at ${new URL(page.url()).pathname}`);
      });
  };
  const goto = page.goto.bind(page), reload = page.reload.bind(page);
  page.goto = async (...args) => {
    const response = await goto(...args);
    await revealed();
    return response;
  };
  page.reload = async (...args) => {
    const response = await reload(...args);
    await revealed();
    return response;
  };
}

/** Whether a session JWT still has a few seconds left. Reads the expiry only;
 * the app verifies the token itself. */
function isUnexpired(token: string): boolean {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { exp?: number };
    return typeof exp === "number" && exp * 1000 > Date.now() + 5_000;
  } catch {
    return false;
  }
}

/** Clerk's development cookie rewrite can briefly make authenticated RSC
 * requests appear signed out (clerk/javascript#10411). Use the signed-in
 * browser's own session JWT for requests to this local app only. Production
 * keys, external destinations (including Stripe), and signed-out requests
 * never receive an injected header. This exercises the same Clerk identity
 * and application authorization without depending on the dev-cookie rewrite.
 *
 * Page loads need this too. Mid-rewrite a browser can hold a valid __session
 * while its __client_uat cookies already read 0, which Clerk treats as signed
 * out ("session-token-and-uat-missing") and the app answers with /sign-in.
 * Two kinds of page load keep Clerk's normal cookie handling: the auth pages,
 * and /api/ downloads, whose redirects would carry the header elsewhere.
 */
async function stabilizeLocalDevSession(page: Page) {
  const key = process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const origin = new URL(page.url()).origin;
  if (!key?.startsWith("pk_test_") || !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) || devSessionPages.has(page)) return;
  devSessionPages.add(page);
  reportLostSessions(page);
  waitForStreamedContent(page);
  await page.route(url => url.origin === origin && !url.pathname.startsWith("/_next/static/"), async route => {
    // Read the existing cookies directly: evaluating browser JS here can stall
    // a navigation. An expired token is left for Clerk's normal handshake.
    if (route.request().isNavigationRequest()) {
      const { pathname } = new URL(route.request().url());
      const session = /^\/(sign-in|sign-up|api)(\/|$)/.test(pathname) ? undefined
        : (await page.context().cookies(origin)).find(cookie => cookie.name === "__session")?.value;
      if (!session || !isUnexpired(session)) { await route.continue(); return; }
      await route.continue({ headers: { ...route.request().headers(), authorization: `Bearer ${session}` } });
      return;
    }
    const headers = await route.request().allHeaders();
    const token = headers.cookie?.split(";").map(cookie => cookie.trim())
      .find(cookie => cookie.startsWith("__session="))?.slice("__session=".length);
    if (!token || headers.authorization) { await route.continue(); return; }
    await route.continue({ headers: { ...headers, authorization: `Bearer ${token}` } });
  });
}

/**
 * Clerk's Backend API rate-limits, and CI runners share egress IPs, so 429 is
 * a normal condition rather than an error. Retry on 429 (and on 5xx, which is
 * equally transient), honouring Retry-After when present. Everything else
 * fails immediately — a 401 means the secret key is wrong and no amount of
 * waiting fixes it.
 */
async function clerkApi<T>(path: string, init?: RequestInit): Promise<T> {
  let lastBody = "";
  let lastStatus = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(`${CLERK_API_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });

    if (res.ok) return (await res.json()) as T;

    lastStatus = res.status;
    lastBody = await res.text();

    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === MAX_ATTEMPTS) break;

    const headerSeconds = Number(res.headers.get("retry-after"));
    const waitSeconds = Number.isFinite(headerSeconds) && headerSeconds > 0
      ? headerSeconds
      : DEFAULT_RETRY_AFTER_S * attempt; // linear backoff when unhinted
    console.warn(
      `[e2e] Clerk API ${path} → ${res.status}; retrying in ${waitSeconds}s ` +
        `(attempt ${attempt}/${MAX_ATTEMPTS})`
    );
    await sleep(waitSeconds * 1000);
  }

  throw new Error(
    `Clerk API ${path} → ${lastStatus} after ${MAX_ATTEMPTS} attempt(s): ${lastBody}`
  );
}

interface ClerkUser {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
}

/**
 * Prefixes of the run-unique users the suites create (~5 per run: golden
 * path student + two parents, welcome-spec counselor + parent). The stable
 * staff logins (e2e-owner / e2e-counselor) are not run-suffixed and never
 * match these.
 */
const EPHEMERAL_EMAIL_PREFIXES = [
  "e2e-student-",
  "e2e-parent1-",
  "e2e-parent2-",
  "w-counselor-",
  "w-parent-",
];

/**
 * Old enough that a concurrently running suite's fresh users are never
 * touched; stale ones from finished runs always are.
 */
const STALE_AFTER_MS = 60 * 60 * 1000;

/**
 * Delete leftover run-unique test users from the Clerk dev instance.
 *
 * Every suite run creates ~5 users that nothing deleted, and the dev
 * instance hard-caps at 100 users — on 2026-08-13 the gate went red with
 * "user quota exceeded" (403) once the cap filled, failing every PR's E2E
 * job regardless of its content. Runs from global setup, so the instance
 * self-heals before each suite; best-effort because a cleanup hiccup must
 * not fail the gate on its own.
 */
export async function cleanupStaleTestUsers(): Promise<void> {
  interface ClerkUserRecord {
    id: string;
    created_at: number; // epoch ms
    email_addresses?: { email_address: string }[];
  }
  try {
    // The 100-user cap guarantees one max-size page sees every user.
    const users = await clerkApi<ClerkUserRecord[]>(
      "/v1/users?limit=100&order_by=created_at"
    );
    const cutoff = Date.now() - STALE_AFTER_MS;
    const stale = users.filter(
      (u) =>
        u.created_at < cutoff &&
        (u.email_addresses ?? []).some(
          (e) =>
            e.email_address.includes("+clerk_test@") &&
            EPHEMERAL_EMAIL_PREFIXES.some((p) =>
              e.email_address.startsWith(p)
            )
        )
    );
    for (const u of stale) {
      await clerkApi(`/v1/users/${u.id}`, { method: "DELETE" });
      await sleep(150); // stay politely under the Backend API rate limit
    }
    if (stale.length > 0) {
      console.log(
        `[e2e] deleted ${stale.length} stale test user(s) from the Clerk dev instance`
      );
    }
  } catch (e) {
    console.warn(`[e2e] stale-user cleanup failed (continuing): ${e}`);
  }
}

/** Ensure the test identity and fixture name; returns the Clerk user id. */
export async function ensureClerkUser(
  email: string,
  firstName: string,
  lastName: string
): Promise<string> {
  const existing = await clerkApi<ClerkUser[]>(
    `/v1/users?email_address=${encodeURIComponent(email)}`
  );
  if (existing.length > 0) {
    const user = existing[0];
    // Reused development identities retain names from earlier runs. The real
    // portal claim correctly copies those names, so align designated test users
    // with their fixture before signing in. Never rename a non-test account.
    if (process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") &&
        email.includes("+clerk_test@") &&
        (user.first_name !== firstName || user.last_name !== lastName)) {
      await clerkApi(`/v1/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ first_name: firstName, last_name: lastName }),
      });
    }
    return user.id;
  }

  const created = await clerkApi<ClerkUser>("/v1/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [email],
      first_name: firstName,
      last_name: lastName,
      skip_password_requirement: true,
    }),
  });
  return created.id;
}

/**
 * Sign this page's context in as the given (already existing) Clerk user
 * and land on `landingPath`.
 */
export async function signInAs(
  page: Page,
  email: string,
  landingPath = "/dashboard"
): Promise<void> {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email });
  await stabilizeLocalDevSession(page);
  try {
    await page.goto(landingPath);
  } catch (error) {
    // Clerk can finish its own post-sign-in redirect during this navigation.
    // Only retry that observed browser interruption; real network failures
    // still fail the gate. No form submission is replayed here.
    if (!(error instanceof Error) || !error.message.includes("net::ERR_ABORTED")) throw error;
    await page.waitForLoadState("domcontentloaded");
    await page.goto(landingPath);
  }
  // The FIRST authenticated navigation can lose its target: with the
  // just-minted session not fully settled, the app resolves the user as
  // unaffiliated and 307s to /welcome, which then forwards to the role
  // home — CI traces on 2026-08-13 showed /students → 307 /welcome →
  // /dashboard, failing the step even though the session was valid (same
  // family as the middleware clock-skew blip). One follow-up navigation
  // lands correctly. Users who genuinely belong somewhere else (the
  // welcome-spec's unaffiliated personas) are redirected identically on
  // the retry, so their tests see the same final page as before.
  if (new URL(page.url()).pathname !== landingPath) {
    await page.goto(landingPath);
  }
}
