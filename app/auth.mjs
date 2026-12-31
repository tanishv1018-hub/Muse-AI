import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const sessionSeconds = 8 * 60 * 60;

function equal(left, right) {
  const digest = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

export function reviewerConfig(env = process.env) {
  const username = env.MUSE_REVIEWER_USERNAME;
  const password = env.MUSE_REVIEWER_PASSWORD;
  const secret = env.MUSE_SESSION_SECRET;
  if (!username?.trim() || username.length > 256 || !password || password.length < 12 ||
    password.length > 1024 || !secret || Buffer.byteLength(secret) < 32) return null;

  try {
    const url = new URL(env.MUSE_PUBLIC_ORIGIN ?? "");
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((!local && url.protocol !== "https:") || url.origin !== env.MUSE_PUBLIC_ORIGIN) return null;
    return {
      username, password, secret, origin: url.origin, secure: !local,
      cookieName: local ? "muse_reviewer" : "__Host-muse_reviewer",
    };
  } catch {
    return null;
  }
}

export function reviewerMatches(config, username, password) {
  if (typeof username !== "string" || typeof password !== "string" ||
    username.length > 256 || password.length > 1024) return false;
  const userMatches = equal(config.username, username);
  const passwordMatches = equal(config.password, password);
  return userMatches && passwordMatches;
}

function sign(config, payload) {
  return createHmac("sha256", config.secret)
    .update(JSON.stringify([config.origin, config.username, config.password, payload]))
    .digest("base64url");
}

export function createReviewerSession(config, now = Date.now()) {
  const expires = Math.floor(now / 1000) + sessionSeconds;
  const payload = expires + "." + randomBytes(16).toString("base64url");
  return payload + "." + sign(config, payload);
}

export function validReviewerSession(config, value, now = Date.now()) {
  if (!config || typeof value !== "string" || !/^\d{1,12}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const [expires, nonce, signature] = value.split(".");
  const remaining = Number(expires) - Math.floor(now / 1000);
  return remaining > 0 && remaining <= sessionSeconds && equal(signature, sign(config, expires + "." + nonce));
}

export function isSameOrigin(req, config) {
  return Boolean(config && req.headers.get("origin") === config.origin);
}

export function authorizeAgent(req, config) {
  if (!config) return 503;
  if (!isSameOrigin(req, config)) return 403;
  const cookie = req.cookies.get(config.cookieName)?.value;
  return validReviewerSession(config, cookie) ? 200 : 401;
}

/** @returns {{httpOnly: boolean, secure: boolean, sameSite: "strict", path: string, maxAge: number}} */
export function reviewerCookie(config, ending = false) {
  return { httpOnly: true, secure: config.secure, sameSite: "strict", path: "/", maxAge: ending ? 0 : sessionSeconds };
}
