import { cookies } from "next/headers";
import { Asterisk } from "lucide-react";
import Studio from "./studio";
import { isLive } from "./mode";
import { reviewerConfig, validReviewerSession } from "./auth.mjs";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const config = reviewerConfig();
  if (config && validReviewerSession(config, (await cookies()).get(config.cookieName)?.value)) {
    return <Studio live={isLive()} reviewer />;
  }
  if (!config && process.env.NODE_ENV === "development" && !isLive()) return <Studio live={false} />;
  const invalid = (await searchParams).login === "invalid";
  return (
    <>
      <header><div className="logo"><Asterisk size={35} strokeWidth={3} /> Muse</div></header>
      <main className="reviewer-login">
        <h1>Reviewer sign-in</h1>
        {config ? (
          <form className="composer" method="post" action="/api/reviewer/login">
            <label>Username<input name="username" autoComplete="username" maxLength={256} required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={1024} required /></label>
            {invalid && <p role="alert">Username or password is incorrect.</p>}
            <button className="black" type="submit">Sign in</button>
          </form>
        ) : <p>Reviewer access is unavailable.</p>}
      </main>
    </>
  );
}
