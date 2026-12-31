# Muse

Muse turns a prompt into an image you can keep editing in the same conversation. Review the proposed model before running it, then ask for a specific change while keeping the original in view. Built for the GoStudio.ai product engineering internship assignment.

<img src="preview.png" width="820" alt="Muse demo workspace showing the image prompt, reference attachment control, and three illustrated prompt starters">

*Muse in demo mode with bundled starter artwork.*

## Version 1

- Generate images and refine them through follow-up prompts with the fal Agent SDK.
- Review the proposed model, approve the run, and view results inline.
- Start from an editable example or preview a JPEG, PNG, or WebP reference image.
- Reopen browser-local conversations, resume polling, and open original images.
- Sign in as a reviewer or explore the local demo with sample artwork and color filters.

## Version 2 priorities

1. **Durable image storage.** Keep results and references available after provider links expire.
2. **Reference cropping.** Let creators choose which part of an image to send for editing.
3. **Per-user projects and spending limits.** Give collaborators separate history and credit budgets.
4. **Video.** Add duration and cost controls before supporting higher-cost media.

## Architecture

**Stack** — Node.js 24, Next.js 16 App Router, React 19, TypeScript, and `@fal-ai/client@1.11.0-alpha.4`.

```mermaid
flowchart TB
    subgraph Browser
        Studio["Next.js studio"]
        History["Browser-local conversation history"]
        Studio <-->|Read and save threads| History
    end

    subgraph "Next.js server"
        Auth["Reviewer authentication"]
        Routes["Server API routes"]
        SDK["fal Agent SDK"]
        Auth -->|Checks session and origin| Routes
        Routes --> SDK
    end

    Studio -->|Sign in| Auth
    Studio <-->|Agent requests and results| Routes
    SDK --> Generate["Approved generation models<br/>FLUX Schnell, FLUX Dev, Nano Banana 2.1, GPT Image 2"]
    SDK --> Edit["Approved editing models<br/>Nano Banana 2.1 Edit, GPT Image 2 Edit"]
```

## Agent workflow

```mermaid
flowchart TD
    Prompt["User submits a prompt"] --> Draft["Agent drafts a one-step image plan"]
    Draft --> Model{"Proposed model on the V1 allowlist?"}
    Model -->|No| Block["Block the run"]
    Model -->|Yes| Pin["Pin the endpoint and request a checkpoint"]
    Pin --> Review{"User approves?"}
    Review -->|No| Stop["Decline the run"]
    Review -->|Yes| Check{"Server can verify the pinned target?"}
    Check -->|No| Block
    Check -->|Yes| Run["Generate or edit one image"]
    Run --> Result["Poll by response ID and render the result"]
    Result --> Followup["Follow-up carries the conversation and prior image artifact"]
    Followup --> Draft
```

### Technical decisions

| Decision | Implementation |
| --- | --- |
| Server-side credentials | The fal API key stays in the server environment. The Agent route checks the reviewer session and request origin before contacting fal. |
| Model validation | The route checks the proposed endpoint against the V1 allowlist. Before forwarding approval, it verifies the pinned target against the plan or fal queue data. |
| Separate rate limits | Status reads and mutations have separate limits so polling does not consume the budget for prompts, plan runs, and approvals. |
| Idempotent retries | Retried mutations reuse their original key. The server rejects a changed payload with the same key and shares the result of an in-flight duplicate. |
| Image context | A follow-up includes the Agent conversation ID and references the prior result by artifact ID, giving fal the image to refine. |
| Browser-local history | Threads are stored in `localStorage`, with separate histories for demo and live mode. |

## Verified output

| Original generation · FLUX Schnell | Conversational edit · Nano Banana 2.1 Edit |
| :---: | :---: |
| <img src="docs/evidence/white-mug.jpg" width="380" alt="Original fal generation of a white ceramic mug on a dark wooden table"> | <img src="docs/evidence/blue-mug.png" width="380" alt="Conversational edit showing the same mug in blue with the framing and background preserved"> |

The live SDK smoke test generated the white mug and used its artifact as the reference for the blue edit in the same Agent conversation.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. With live mode off and reviewer credentials unset, the development server opens in demo mode. On Windows, use `npm.cmd` if PowerShell blocks `npm`.

### Environment

Copy [`.env.example`](.env.example) to `.env.local`. Reviewer configuration is required in production.

| Variable | Example or placeholder |
| --- | --- |
| `MUSE_PUBLIC_ORIGIN` | `http://127.0.0.1:3000` locally, or `<exact-https-origin>` |
| `MUSE_REVIEWER_USERNAME` | `<reviewer-username>` |
| `MUSE_REVIEWER_PASSWORD` | `<unique-password-at-least-12-characters>` |
| `MUSE_SESSION_SECRET` | `<random-secret-at-least-32-bytes>` |
| `MUSE_LIVE` | `0` for demo, `1` for live Agent requests |
| `FAL_KEY` | `<server-only-fal-agent-key>` for live mode |

## Verification

- **Live browser test.** Reviewer sign-in worked. FLUX Schnell generated a winter mountain cabin. A conversational edit added northern lights and preserved the cabin and composition.
- **Browser replay and local demo.** Replay covered approvals, polling, image rendering, download, and history. Mobile demo checks covered reference preview, removal, and a local filter. These checks made no live inference requests.
- **Automated checks.** All 18 tests, the TypeScript check, and the production build passed.

```sh
npm test
npm run build
npm exec -- tsc --noEmit --incremental false
```

## Known limitations

V1 is image-only. History stays in one browser, and provider media links can expire. Live editing of a newly uploaded file remains unverified.

See the [product engineering write-up](WRITEUP.md).
