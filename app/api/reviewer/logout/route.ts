import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin, reviewerConfig, reviewerCookie } from "../../../auth.mjs";

export async function POST(req: NextRequest) {
  const config = reviewerConfig();
  if (!config || !isSameOrigin(req, config)) return new Response("Forbidden", { status: 403 });
  const response = NextResponse.redirect(config.origin + "/", 303);
  response.cookies.set(config.cookieName, "", reviewerCookie(config, true));
  return response;
}
