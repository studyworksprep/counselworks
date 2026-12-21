import { serve } from "inngest/next";
import { inngest } from "@/lib/queue/inngest";
import { allFunctions } from "@/lib/queue/functions";

// One campus step allows 20 seconds of retrieval and 45 seconds of extraction.
export const maxDuration = 120;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: allFunctions,
});
