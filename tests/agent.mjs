import test from "node:test";
import assert from "node:assert/strict";
import { createAgentHandler } from "../app/api/agent/handler.ts";

const host = "127.0.0.1:3000";
const photo = "data:image/jpeg;base64,YQ==";
const approval = { kind: "approval", decision: "approve" };
const answer = { action: "answer", id: "response", request: "input", key: "answer", answer: approval };
const create = { action: "create", key: "create", prompt: "A ceramic mug" };

function pending(endpoint, { revision = 3, pinned = true, target = "step", inputId = "input" } = {}) {
  return {
    output: [{
      type: "message",
      content: [{
        type: "fal.block", kind: "plan", id: "plan", revision: 3,
        data: { steps: [{ id: "step", endpoint_id: endpoint, model_pinned: pinned }] },
      }],
    }],
    pending_inputs: [{
      id: inputId, kind: "approval", status: "pending",
      target: { item_id: target, revision }, accepted_answers: ["approve", "reject"],
    }],
  };
}

function harness({ proposed = {}, onCreate, onAnswer, onUpload, plans, queue, live = true } = {}) {
  let time = 0;
  const calls = { create: [], answer: [], reads: 0, uploads: 0 };
  const snapshot = {
    id: "response", output: [], pending_inputs: [], artifacts: [], final_artifacts: [],
    fal: { phase: "running" }, ...proposed,
  };
  const handler = createAgentHandler({
    now: () => time,
    isLive: () => live,
    createClient: () => ({
      agent: { plans, queue, responses: {
        retrieve: async () => { calls.reads++; return snapshot; },
        create: async (...args) => { calls.create.push(args); return onCreate ? onCreate(snapshot) : snapshot; },
        answer: async (...args) => { calls.answer.push(args); return onAnswer ? onAnswer(snapshot) : snapshot; },
      } },
      storage: { upload: async () => {
        calls.uploads++;
        return onUpload ? onUpload() : "https://example.test/reference.jpg";
      } },
    }),
  });
  return {
    calls, snapshot, setTime: (value) => { time = value; },
    post: (body) => handler(new Request("http://" + host + "/api/agent", {
      method: "POST", headers: { host, origin: "http://" + host, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })),
  };
}

test("all six exact endpoints pass the revision-bound approval check", async () => {
  for (const endpoint of [
    "fal-ai/flux/schnell", "fal-ai/flux/dev", "google/nano-banana-2.1",
    "openai/gpt-image-2", "google/nano-banana-2.1/edit", "openai/gpt-image-2/edit",
  ]) {
    const h = harness({ proposed: pending(endpoint) });
    assert.equal((await h.post(answer)).status, 200);
    assert.deepEqual(h.calls.answer[0], ["response", { input_request_id: "input", answer: approval }, { idempotencyKey: "answer" }]);
  }
});

test("missing, unknown, unpinned and mismatched proposal endpoints fail closed", async () => {
  for (const proposed of [
    pending(undefined), pending("fal-ai/flux/schnell/extra"), pending("fal-ai/veo3"),
    pending("fal-ai/flux/schnell", { pinned: false }),
    pending("fal-ai/flux/schnell", { revision: 2 }),
    pending("fal-ai/flux/schnell", { target: "unknown" }),
  ]) {
    const h = harness({ proposed });
    assert.equal((await h.post(answer)).status, 422);
    assert.equal(h.calls.answer.length, 0);
    assert.equal((await h.post({ ...answer, key: "reject", answer: { ...approval, decision: "reject" } })).status, 200);
  }
});

test("a whole-plan approval checks every step and stale inputs are rejected", async () => {
  const proposed = pending("fal-ai/flux/dev", { target: "plan" });
  proposed.output[0].content[0].data.steps.push({ id: "second", endpoint_id: "fal-ai/veo3", model_pinned: true });
  const h = harness({ proposed });
  assert.equal((await h.post(answer)).status, 422);
  assert.equal((await h.post({ ...answer, key: "stale", request: "old-input" })).status, 409);
  assert.equal((await h.post({ ...answer, key: "invalid", answer: { ...approval, decision: "maybe" } })).status, 400);
  assert.equal(h.calls.answer.length, 0);
});

test("disabled live mode blocks mutations and reads", async () => {
  const h = harness({ live: false });
  assert.equal((await h.post({ ...create, photo })).status, 403);
  assert.equal((await h.post(answer)).status, 403);
  assert.equal((await h.post({ action: "read", id: "response" })).status, 403);
  assert.equal(h.calls.create.length + h.calls.answer.length + h.calls.uploads + h.calls.reads, 0);
});

test("a runtime approval must link to the exact pinned step in the Agent queue", async () => {
  for (const linkedStep of ["wrong-step", "step"]) {
    const draft = pending("fal-ai/flux/schnell");
    const plan = draft.output[0].content[0];
    draft.output[0].content.unshift({
      ...plan, id: "previous-plan", revision: 2,
    });
    let h;
    h = harness({
      proposed: { ...draft, status: "completed", pending_inputs: [] },
      plans: {
        update: async (id, change) => {
          assert.equal(id, "plan");
          assert.equal(change.expected_revision, 3);
          assert.equal(change.steps[0].endpoint_id, "fal-ai/flux/schnell");
          assert.equal(change.steps[0].model_pinned, true);
          assert.equal(change.steps[0].requires_approval, true);
          return { ...plan, revision: 4, data: { steps: change.steps } };
        },
        run: async (id, input) => {
          assert.equal(id, "plan");
          assert.equal(input.expected_revision, 4);
          Object.assign(h.snapshot, { output: [], status: "in_progress", pending_inputs: [{
            ...draft.pending_inputs[0], target: { item_id: "runtime", revision: 12345 },
          }] });
          return h.snapshot;
        },
      },
      queue: { retrieve: async () => ({ items: [{
        turnId: "runtime", requiresApproval: true,
        planStep: { planBlockId: "plan", planStepId: linkedStep },
      }] }) },
    });
    assert.equal((await h.post({ action: "run-plan", id: "response", key: "run" })).status, 200);
    assert.equal((await h.post(answer)).status, linkedStep === "step" ? 200 : 422);
    assert.equal(h.calls.answer.length, linkedStep === "step" ? 1 : 0);
  }
});

test("1.5-second polling can continue for four minutes without exhausting mutation capacity", async () => {
  const h = harness();
  for (let i = 0; i < 160; i++) {
    h.setTime(i * 1500);
    assert.equal((await h.post({ action: "read", id: "response" })).status, 200);
  }
  for (let i = 0; i < 8; i++) {
    assert.equal((await h.post({ ...create, key: "new-" + i })).status, 200);
  }
  assert.equal((await h.post(answer)).status, 429);
  const throttled = await h.post(create);
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get("Retry-After"), "60");
  assert.equal((await h.post({ action: "read", id: "response" })).status, 200);
  h.setTime(159 * 1500 + 60_000);
  assert.equal((await h.post(create)).status, 200);
  const settings = h.calls.create.at(-1)[0].fal.generation_settings_overrides;
  assert.equal(settings.groups["text-to-image"].model, "fal-ai/flux/schnell");
  assert.equal(settings.groups["text-to-image"].fields.num_images.value, 1);
});

test("burst reads have their own limit and cannot block create", async () => {
  const h = harness();
  const read = { action: "read", id: "response" };
  for (let i = 0; i < 120; i++) assert.equal((await h.post(read)).status, 200);
  assert.equal((await h.post(read)).status, 429);
  assert.equal((await h.post(create)).status, 200);
});

test("create retry reuses the upload, exact Agent body, and idempotency key", async () => {
  let first = true;
  const h = harness({ onCreate: (r) => {
    if (first) { first = false; throw Error("Acknowledgement lost"); }
    return r;
  } });
  assert.equal((await h.post({ ...create, photo })).status, 502);
  assert.equal((await h.post({ ...create, photo })).status, 200);
  assert.equal(h.calls.uploads, 1);
  assert.deepEqual(h.calls.create[0], h.calls.create[1]);
  const [payload, options] = h.calls.create[0];
  assert.equal(options.idempotencyKey, create.key);
  assert.equal(payload.fal.generation_settings_overrides.reviewBeforeGenerating, true);
  assert.equal(payload.input[0].content[1].image_url, "https://example.test/reference.jpg");
  assert.equal((await h.post({ ...create, photo, prompt: "Different" })).status, 409);
});

test("concurrent retries share one upload and a failed upload can be retried", async () => {
  let release;
  const upload = new Promise((resolve) => { release = resolve; });
  let attempts = 0;
  const h = harness({ onUpload: () => {
    if (++attempts === 1) throw Error("Upload failed");
    return upload;
  } });
  assert.equal((await h.post({ ...create, photo })).status, 502);
  const first = h.post({ ...create, photo });
  const second = h.post({ ...create, photo });
  await new Promise((resolve) => setImmediate(resolve));
  release("https://example.test/reference.jpg");
  assert.deepEqual((await Promise.all([first, second])).map((r) => r.status), [200, 200]);
  assert.equal(h.calls.uploads, 2);
  assert.equal(h.calls.create.length, 1);
});

test("an approval with an uncertain acknowledgement can only replay the validated command", async () => {
  const h = harness({
    proposed: pending("fal-ai/flux/schnell"),
    onAnswer: (snapshot) => {
      snapshot.pending_inputs = [];
      throw Error("Acknowledgement lost");
    },
  });
  assert.equal((await h.post(answer)).status, 502);
  assert.equal((await h.post(answer)).status, 200);
  assert.equal((await h.post({ ...answer, key: "different" })).status, 409);
  assert.equal(h.calls.answer.length, 1);
});
