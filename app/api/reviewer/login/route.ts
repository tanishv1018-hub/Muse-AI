import { NextResponse, type NextRequest } from "next/server";
import {
  createReviewerSession,
  isSameOrigin,
  reviewerConfig,
  reviewerCookie,
  reviewerMatches,
} from "../../../auth.mjs";

const attempts: number[] = [];

export async function POST(req: NextRequest) {
  const config = reviewerConfig();
  if (!config) return new Response("Reviewer access is not configured.", { status: 503 });
  if (!isSameOrigin(req, config)) return new Response("Forbidden", { status: 403 });
  const now = Date.now();
  while (attempts.length && attempts[0] <= now - 60_000) attempts.shift();
  if (attempts.length >= 10) {
    return new Response("Too many sign-in attempts. Try again in a minute.", {
      status: 429, headers: { "Retry-After": "60" },
    });
  }
  attempts.push(now);
  if (!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return new Response("Unsupported sign-in request.", { status: 415 });
  }
  const form = await req.formData().catch(() => null);
  if (!form || !reviewerMatches(config, form.get("username"), form.get("password"))) {
    return NextResponse.redirect(config.origin + "/?login=invalid", 303);
  }
  const response = NextResponse.redirect(config.origin + "/", 303);
  response.cookies.set(config.cookieName, createReviewerSession(config), reviewerCookie(config));
  return response;
}
