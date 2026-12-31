# Muse

## Version 1

- Image-first chat with editable prompt starters, follow-up refinements, progress, and inline results.
- Real image generation and conversational editing through the fal Agent SDK. Muse pins the proposed model and checks the approval checkpoint before allowing a run to proceed.
- Local reference-image preview for JPEG, PNG, and WebP, with resize and simple color filters in demo mode.
- Browser-local conversation history, resumable polling, original-image links, and light and dark themes.
- Reviewer sign-in and a protected Agent API. Demo mode uses bundled artwork and makes no fal calls.

## Version 2 priorities

1. **Durable image storage.** Preserve previous results and references after provider links expire so users can return to and refine earlier work.
2. **Crop and frame references.** Let users control the area sent for editing, especially when a product photo has a busy background.
3. **Per-user projects and spending limits.** Support teams with independent history, ownership, and credit budgets when the app moves beyond a single reviewer account.
4. **Video with cost and duration controls.** Add higher-cost media after the image workflow and spending controls are established.

## Overview and stack

Muse is a GoStudio.ai product engineering assignment prototype for creators who want to develop an image through short prompts and small revisions. A user can start from a suggested prompt or an image, review the model plan, and keep the original visible while iterating in the same conversation.

Next.js **16.5.3** App Router serves the React **19.3.1** interface and TypeScript server routes. The Node.js server uses **`@fal-ai/client@1.11.0-alpha.4`** for Agent responses, approvals, plans, and storage. On the live path, the browser posts to `/api/agent`. The route checks the reviewer session and exact origin, drafts and pins a one-step image plan, verifies checkpoints, and polls fal by response ID. Follow-ups carry the conversation ID and prior artifact. Read and mutation limits are separate, and mutation retries reuse their idempotency keys. History stays in browser storage. The server keeps the fal credential in its environment.

V1 is image-only. FLUX Schnell is the default generation endpoint, and Nano Banana 2.1 Edit is requested for reference edits. The server accepts checkpoints only for the assignment's six approved endpoints. The app checks the pinned plan or fal's queue linkage to verify the approval target.

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

On Windows, use `npm.cmd` if PowerShell blocks `npm`. Open `http://127.0.0.1:3000`. With live mode off and reviewer credentials unset, the development server opens in demo mode. Try **Solar tide**, send the prompt, select **Cooler tones**, and reopen the thread from **History**.

### Environment and reviewer login

Copy [`.env.example`](.env.example) to `.env.local` and fill in the values for the mode you want to run. These examples are placeholders.

| Variable | Example | Purpose |
| --- | --- | --- |
| `MUSE_PUBLIC_ORIGIN` | `http://127.0.0.1:3000` | Exact browser origin. Use the production HTTPS origin without a path or trailing slash. |
| `MUSE_REVIEWER_USERNAME` | `<reviewer-username>` | Reviewer sign-in name. |
| `MUSE_REVIEWER_PASSWORD` | `<unique-password-at-least-12-characters>` | Reviewer sign-in password. |
| `MUSE_SESSION_SECRET` | `<independent-random-secret>` | Server signing secret of at least 32 bytes. |
| `MUSE_LIVE` | `0` | `0` for demo mode, `1` for live fal requests. |
| `FAL_KEY` | `<fal-agent-api-key>` | Server-only credential required for live mode. |

Generate a session secret in a private terminal with `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`. With reviewer access configured, open the exact configured origin and sign in. Production requires reviewer configuration. Sessions expire after eight hours and use HTTP-only, same-site cookies with the Secure flag on HTTPS. Share the deployed URL and reviewer credentials privately.

For a read-only Agent access check, run `node --env-file=.env.local check.mjs`. The check queries the model list. To perform a billable workflow with valid credentials and an approved budget, set `MUSE_LIVE=1` and restart. Send a prompt, choose **Review plan for…**, and approve the pinned endpoint. Write a follow-up in the same conversation to refine the result. Reject a checkpoint whose endpoint cannot be verified.

## Verified results and limits

| Check | Result |
| --- | --- |
| Real fal generation | One `fal-ai/flux/schnell` execution returned a [white ceramic mug](docs/evidence/white-mug.jpg) on a dark wood table. |
| Real fal conversational edit | One `google/nano-banana-2.1/edit` execution used the original artifact in the same Agent conversation and returned a [blue mug](docs/evidence/blue-mug.png) with the framing and background preserved. Fal reported one execution per endpoint. |
| Desktop browser replay | Chromium at 1440 × 900 replayed the saved fal responses through plan approval, polling, image display, download, and history. The browser replay made no live inference requests. Muse's production API separately returned both genuine artifact records. |
| Mobile browser demo | Chromium at 390 × 844 checked the layout, reference upload preview and removal, and a local filter. Live fal storage upload and editing from a newly uploaded file remain unverified. |
| Automated checks | 18 tests, the TypeScript check, and the webpack production build passed. |

Live browser inference through the final reviewer flow and direct browser downloads from the fal CDN remain unverified. Demo downloads and the replay download were exercised locally. Live media links can expire, browser storage has a quota, and closing the page does not cancel an accepted fal task.

```sh
npm test
npm run build
npm exec -- tsc --noEmit --incremental false
```

## Deploy on Render

1. Connect the standalone repository to one **Render Node Web Service**. Use a single instance because rate limits, upload reuse, and verified plan links live in the server process. Set `NODE_VERSION` to `24.22.1`. [Render Next.js setup](https://render.com/docs/deploy-nextjs-app) · [Render Node version setup](https://render.com/docs/node-version)
2. Set the build command to `npm ci && npm run build` and the start command to `npm exec -- next start --hostname 0.0.0.0`. Render supplies `PORT`.
3. Set the environment variables above in Render. Use the exact Render HTTPS origin and `MUSE_LIVE=0` for the first deployment. Enter reviewer credentials and the session secret in the dashboard.
4. Deploy and check reviewer sign-in, sign-out, and HTTP 401 for a signed-out, same-origin Agent POST. Set `MUSE_LIVE=1` only when a valid fal Agent key and the credit budget are confirmed. Share the URL and reviewer login details privately.

See the [product write-up](WRITEUP.md) and [four-minute demo script](DEMO.md).
