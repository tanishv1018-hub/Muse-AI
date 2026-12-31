import { createFalClient } from "@fal-ai/client";
import type { NextRequest } from "next/server";
import { isLive } from "../../mode";
import { authorizeAgent, reviewerConfig } from "../../auth.mjs";
import { createAgentHandler } from "./handler";

const handleAgent = createAgentHandler({
  createClient: () => createFalClient({ retry: { maxRetries: 0 } }),
  isLive,
});

export async function POST(req: NextRequest) {
  const status = authorizeAgent(req, reviewerConfig());
  if (status !== 200) {
    return Response.json({
      error: status === 401 ? "Sign in to use the Agent." : "Agent access is unavailable.",
    }, { status });
  }
  return handleAgent(req);
}
