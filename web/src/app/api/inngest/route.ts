import { serve } from "inngest/next";
import { inngest } from "@/lib/queue/inngest";
import { allFunctions } from "@/lib/queue/functions";

// One campus step allows 20 seconds of retrieval and 45 seconds of extraction.
export const maxDuration = 120;

// A preview must never sync the shared app ID and redirect production jobs,
// even if a signing key is accidentally added back to its environment.
const unavailable = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
export const { GET, POST, PUT } = process.env.VERCEL_ENV === "preview"
  ? { GET: unavailable, POST: unavailable, PUT: unavailable }
  : serve({ client: inngest, functions: allFunctions });
