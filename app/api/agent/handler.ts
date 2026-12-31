import { createHash } from "node:crypto";
import type {
  AgentAnswer,
  AgentPlanBlock,
  AgentPlanStep,
  AgentRequest,
  AgentResponseView,
  FalClient,
} from "@fal-ai/client";

const generationEndpoints = [
  "fal-ai/flux/schnell",
  "fal-ai/flux/dev",
  "google/nano-banana-2.1",
  "openai/gpt-image-2",
];
const editEndpoints = ["google/nano-banana-2.1/edit", "openai/gpt-image-2/edit"];
const allowedEndpoints = new Set([...generationEndpoints, ...editEndpoints]);

type Command = {
  fingerprint: string;
  expires: number;
  imageUrl?: string;
  approvalChecked?: boolean;
  updatedPlan?: AgentPlanBlock;
  running?: Promise<AgentResponseView>;
};

class RequestError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[!-~]{1,100}$/.test(value);
}

function planBlocks(snapshot: AgentResponseView): AgentPlanBlock[] {
  return snapshot.output.flatMap((item) => item.type === "message"
    ? item.content.filter((part): part is AgentPlanBlock =>
        part.type === "fal.block" && part.kind === "plan" &&
        Array.isArray((part.data as { steps?: unknown } | null)?.steps))
    : []);
}

function approvalIsAllowed(snapshot: AgentResponseView, target: { item_id: string; revision: number }, savedPlan?: AgentPlanBlock) {
  const matches: AgentPlanStep[][] = [];
  const plans = planBlocks(snapshot);
  if (!plans.length && savedPlan) plans.push(savedPlan);
  for (const part of plans) {
    if (part.revision !== target.revision) continue;
    if (part.id === target.item_id) matches.push(part.data.steps);
    for (const step of part.data.steps) {
      if (step?.id === target.item_id) matches.push([step]);
    }
  }
  return matches.length === 1 && matches[0].length > 0 && matches[0].every(
    (step) => step?.model_pinned === true && allowedEndpoints.has(step.endpoint_id ?? ""),
  );
}

function present(r: AgentResponseView) {
  const media = (r.final_artifacts?.length ? r.final_artifacts : r.artifacts).flatMap((a) =>
    (a.files || [])
      .filter((f) => /^https:\/\//.test(f.url) && /^image\//.test(f.mime_type))
      .map((f) => ({ url: f.url, video: false, artifact: a.id })),
  );
  const plan = planBlocks(r).at(-1);
  const step = plan?.data.steps.length === 1 ? plan.data.steps[0] : undefined;
  return Response.json({
    id: r.id,
    conversation: r.fal.conversation_id,
    phase: r.fal.phase,
    status: r.status,
    text: r.output_text,
    media,
    pending: r.pending_inputs?.[0],
    plan: r.status === "completed" && !media.length && step?.endpoint_id &&
      allowedEndpoints.has(step.endpoint_id) ? { endpoint: step.endpoint_id } : undefined,
    error: r.fal.pending_submission
      ? "Answer paused. Check the request in fal."
      : r.error
        ? "Generation stopped. Check your fal request log."
        : undefined,
  });
}

export function createAgentHandler({
  createClient,
  isLive,
  now = Date.now,
}: {
  createClient: () => Pick<FalClient, "agent" | "storage">;
  isLive: () => boolean;
  now?: () => number;
}) {
  const reads: number[] = [];
  const mutations: number[] = [];
  const commands = new Map<string, Command>();
  const executionPlans = new Map<string, { plan: AgentPlanBlock; expires: number }>();

  return async function POST(req: Request) {
    if (!req.headers.get("content-type")?.startsWith("application/json")) {
      return Response.json({ error: "Expected a JSON request." }, { status: 415 });
    }

    if (!isLive()) return Response.json({ error: "Live mode is disabled." }, { status: 403 });

    try {
      const body = await req.json().catch(() => null);
      const { action, id, key, photo, prompt, conversation, previous, artifact, answer, request } = body ?? {};
      if (
        !["read", "create", "answer", "run-plan"].includes(action) ||
        (action !== "read" && !isId(key)) ||
        (action !== "create" && !isId(id)) ||
        (action === "answer" && !isId(request))
      ) throw new RequestError(400, "Invalid Agent request.");

      const time = now();
      const attempts = action === "read" ? reads : mutations;
      const limit = action === "read" ? 120 : 8;
      while (attempts.length && attempts[0] <= time - 60_000) attempts.shift();
      if (attempts.length >= limit) {
        const retryAfter = Math.ceil((attempts[0] + 60_000 - time) / 1000);
        return Response.json(
          { error: "Too many requests. Try again shortly." },
          { status: 429, headers: { "Retry-After": String(retryAfter) } },
        );
      }
      attempts.push(time);

      const client = createClient();
      const api = client.agent.responses;
      if (action === "read") return present(await api.retrieve(id));

      if (action === "create") {
        if (typeof prompt !== "string" || !prompt.trim() || prompt.trim().length > 3000) {
          throw new RequestError(400, "Prompt must contain 1 to 3000 characters.");
        }
        if (
          (conversation !== undefined && !isId(conversation)) ||
          (previous !== undefined && !isId(previous)) ||
          (conversation !== undefined && previous !== undefined) ||
          (artifact !== undefined && !isId(artifact))
        ) throw new RequestError(400, "Invalid prior response or artifact.");
        if (photo != null && (
          typeof photo !== "string" || photo.length > 2_200_000 ||
          (photo !== "" && !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo))
        )) throw new RequestError(400, "Invalid reference image.");
      }

      for (const [savedKey, saved] of commands) {
        if (!saved.running && saved.expires <= time) commands.delete(savedKey);
      }
      for (const [responseId, saved] of executionPlans) {
        if (saved.expires <= time) executionPlans.delete(responseId);
      }
      const fingerprint = createHash("sha256").update(JSON.stringify(body)).digest("hex");
      let command = commands.get(key);
      if (command && command.fingerprint !== fingerprint) {
        throw new RequestError(409, "This retry key belongs to a different request.");
      }
      if (!command) {
        command = { fingerprint, expires: time + 60 * 60_000 };
        commands.set(key, command);
      }
      const entry = command;
      const options = { idempotencyKey: key };
      if (entry.running) return present(await entry.running);

      async function execute() {
        if (action === "run-plan") {
          const draft = await api.retrieve(id);
          // Follow-up responses may replay older plans before the newly drafted one.
          const plan = planBlocks(draft).at(-1);
          const step = plan?.data.steps[0];
          if (draft.status !== "completed" || draft.artifacts.length || plan?.data.steps.length !== 1 ||
            !step?.endpoint_id || !allowedEndpoints.has(step.endpoint_id)) {
            throw new RequestError(422, "Muse can run only a completed, single-image plan using an approved model.");
          }
          const conversation = draft.fal.conversation_id;
          entry.updatedPlan ??= await client.agent.plans.update(plan.id, {
            conversation,
            expected_revision: plan.revision,
            steps: [{
              id: step.id,
              label: step.label,
              endpoint_id: step.endpoint_id,
              model_pinned: true,
              requires_approval: true,
            }],
          }, { idempotencyKey: key + ":pin" });
          const updated = entry.updatedPlan;
          const pinned = updated.data.steps[0];
          if (updated.id !== plan.id || updated.data.steps.length !== 1 ||
            pinned.id !== step.id || pinned.endpoint_id !== step.endpoint_id ||
            !pinned.model_pinned || !pinned.requires_approval) {
            throw new RequestError(422, "fal did not confirm the pinned model and review checkpoint.");
          }
          const run = await client.agent.plans.run(updated.id, {
            conversation, expected_revision: updated.revision,
          }, options);
          executionPlans.set(run.id, { plan: updated, expires: entry.expires });
          return run;
        }
        if (action === "answer") {
          const snapshot = await api.retrieve(id);
          const pending = snapshot.pending_inputs.find((item) => item.id === request && item.status === "pending");
          if (!pending) {
            if (!entry.approvalChecked) throw new RequestError(409, "This Agent input is no longer pending.");
            if (snapshot.fal.pending_submission?.input_request_id !== request) return snapshot;
          } else if (pending.kind === "approval") {
            if (answer?.kind !== "approval" || !pending.accepted_answers.includes(answer.decision)) {
              throw new RequestError(400, "Invalid approval decision.");
            }
            if (answer.decision === "approve") {
              const saved = executionPlans.get(id)?.plan;
              let allowed = approvalIsAllowed(snapshot, pending.target, saved);
              if (!allowed && saved && !planBlocks(snapshot).length) {
                const step = saved.data.steps[0];
                const queue = await client.agent.queue.retrieve(snapshot.fal.conversation_id);
                const matching = queue.items.filter((item) => item.turnId === pending.target.item_id);
                const item = matching[0];
                allowed = matching.length === 1 && item.requiresApproval &&
                  item.planStep?.planBlockId === saved.id && item.planStep.planStepId === step.id &&
                  step.model_pinned === true && step.requires_approval === true &&
                  allowedEndpoints.has(step.endpoint_id ?? "");
              }
              if (!allowed) {
                throw new RequestError(422, "Approval blocked. The proposed model is missing, unpinned, or outside the allowed endpoints. Reject this proposal to continue.");
              }
            }
          } else if (answer?.kind !== "answers" || !Array.isArray(answer.answers)) {
            throw new RequestError(400, "Invalid clarification answer.");
          }
          entry.approvalChecked = true;
          return api.answer(id, { input_request_id: request, answer: answer as AgentAnswer }, options);
        }

        if (photo && !entry.imageUrl) {
          const file = new File([Buffer.from(photo.split(",")[1], "base64")], "reference.jpg", {
            type: "image/jpeg",
          });
          entry.imageUrl = await client.storage.upload(file);
        }
        const editing = Boolean(entry.imageUrl || artifact);
        const endpoint = editing ? editEndpoints[0] : generationEndpoints[0];
        const text = [
          "Draft a single-step plan for exactly one image using " + endpoint + ". Do not substitute another endpoint.",
          editing ? "Use the supplied image and preserve the subject unless asked otherwise." : "",
          "Pin the proposed endpoint and await review before generating.",
          "User request: " + prompt.trim(),
        ].filter(Boolean).join("\n");
        let input: AgentRequest["input"] = text;
        if (entry.imageUrl || artifact) {
          input = [{
            role: "user",
            content: [
              { type: "input_text", text },
              entry.imageUrl
                ? { type: "input_image", image_url: entry.imageUrl }
                : { type: "fal.input_artifact", artifact_id: artifact },
            ],
          }];
        }
        return api.create({
          ...(conversation ? { conversation } : { previous_response_id: previous }),
          input,
          fal: {
            generation_settings_overrides: {
              reviewBeforeGenerating: true,
              ...(editing ? {} : {
                preferredModels: { "text-to-image": generationEndpoints[0] },
                groups: {
                  "text-to-image": {
                    model: generationEndpoints[0],
                    fields: {
                      num_images: {
                        value: 1,
                        sourceEndpointId: generationEndpoints[0],
                        label: "Number of images",
                      },
                    },
                  },
                },
              }),
            },
          },
        }, options);
      }

      entry.running = execute();
      try {
        return present(await entry.running);
      } finally {
        entry.running = undefined;
      }
    } catch (error) {
      if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
      const status = (error as { status?: number } | null)?.status ?? 0;
      const messages: Record<number, string> = {
        401: "Check your fal key.",
        402: "Check available fal credits.",
        403: "Access denied. Check fal Agent and generation-settings permissions.",
        409: "fal rejected a conflicting request. Resume or start a new thread.",
      };
      return Response.json(
        { error: messages[status] || "Could not reach the agent. Retry the same request." },
        { status: 502 },
      );
    }
  };
}
