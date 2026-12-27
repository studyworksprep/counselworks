import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { handlers, serve } = vi.hoisted(() => {
  const handlers = { GET: vi.fn(), POST: vi.fn(), PUT: vi.fn() };
  return { handlers, serve: vi.fn(() => handlers) };
});

vi.mock("inngest/next", () => ({ serve }));
vi.mock("@/lib/queue/inngest", () => ({ inngest: {} }));
vi.mock("@/lib/queue/functions", () => ({ allFunctions: [] }));

describe("Inngest deployment isolation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("blocks discovery, sync and execution on preview even with a signing key", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("INNGEST_SIGNING_KEY", "fixture");
    const route = await import("@/app/api/inngest/route");
    for (const method of ["GET", "PUT", "POST"] as const) {
      const response = await route[method](new NextRequest("https://fixture.invalid/api/inngest", { method }), undefined);
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(serve).not.toHaveBeenCalled();
  });

  it.each(["production", undefined])("preserves the SDK handlers in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment);
    const route = await import("@/app/api/inngest/route");
    expect(serve).toHaveBeenCalledOnce();
    expect(route).toMatchObject(handlers);
  });
});
