import test from "node:test";
import assert from "node:assert/strict";
import {
  authorizeAgent, createReviewerSession, reviewerConfig, reviewerCookie,
  reviewerMatches, validReviewerSession,
} from "../app/auth.mjs";

const settings = {
  MUSE_PUBLIC_ORIGIN: "https://muse.example.test",
  MUSE_REVIEWER_USERNAME: "test-reviewer",
  MUSE_REVIEWER_PASSWORD: "fixture-password-only",
  MUSE_SESSION_SECRET: "fixture-session-secret-".repeat(2),
};
const config = reviewerConfig(settings);

test("reviewer configuration requires HTTPS or loopback and rejects missing secrets", () => {
  assert.equal(reviewerConfig({ ...settings, MUSE_SESSION_SECRET: "" }), null);
  assert.equal(reviewerConfig({ ...settings, MUSE_PUBLIC_ORIGIN: "http://muse.example.test" }), null);
  assert.equal(reviewerConfig({ ...settings, MUSE_PUBLIC_ORIGIN: settings.MUSE_PUBLIC_ORIGIN + "/path" }), null);
  assert.equal(reviewerConfig({ ...settings, MUSE_PUBLIC_ORIGIN: "http://localhost:3000" }).secure, false);
});

test("credentials and session cookies reject tampering, expiration and credential rotation", () => {
  const now = 1_800_000_000_000;
  const token = createReviewerSession(config, now);
  assert.ok(reviewerMatches(config, settings.MUSE_REVIEWER_USERNAME, settings.MUSE_REVIEWER_PASSWORD));
  assert.equal(reviewerMatches(config, settings.MUSE_REVIEWER_USERNAME, "wrong"), false);
  assert.equal(validReviewerSession(config, token, now), true);
  assert.equal(validReviewerSession(config, token + "x", now), false);
  const last = token.at(-1) === "A" ? "B" : "A";
  assert.equal(validReviewerSession(config, token.slice(0, -1) + last, now), false);
  assert.equal(validReviewerSession(config, token, now + 8 * 3600_000), false);
  assert.equal(validReviewerSession({ ...config, password: "rotated-password" }, token, now), false);
});

test("production cookie is host-only, HTTP-only, Secure and same-site", () => {
  assert.equal(config.cookieName, "__Host-muse_reviewer");
  assert.deepEqual(reviewerCookie(config), {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 28800,
  });
  assert.equal(reviewerCookie(config, true).maxAge, 0);
});

test("Agent access requires configured origin and authenticated session", () => {
  const token = createReviewerSession(config);
  const req = (origin, cookie) => ({
    headers: new Headers(origin ? { origin } : {}),
    cookies: { get: (name) => name === config.cookieName ? { value: cookie } : undefined },
  });
  assert.equal(authorizeAgent(req(config.origin, token), null), 503);
  assert.equal(authorizeAgent(req(config.origin), config), 401);
  assert.equal(authorizeAgent(req(config.origin, "junk"), config), 401);
  assert.equal(authorizeAgent(req("https://other.example.test", token), config), 403);
  assert.equal(authorizeAgent(req(null, token), config), 403);
  assert.equal(authorizeAgent(req(config.origin, token), config), 200);
});
