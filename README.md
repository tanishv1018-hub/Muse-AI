# Muse

Muse is a GoStudio.ai product engineering prototype for creating and refining images in a conversation. Start from an editable prompt, review the proposed model, and use the result as context for the next edit.

## Version 1

- Image generation and conversational editing through the fal Agent SDK.
- Editable prompt starters, inline results, browser-local history, and resumable polling.
- Reference preview for JPEG, PNG, and WebP. Demo mode uses bundled artwork and local color filters without calling fal.
- Reviewer sign-in and a protected Agent API.

## Version 2 priorities

1. **Durable image storage.** Keep results and references available after provider links expire.
2. **Reference cropping.** Let creators choose what part of an image to send for editing.
3. **Per-user projects and spending limits.** Give collaborators separate history and credit budgets.
4. **Video.** Add duration and cost controls before supporting higher-cost media.

## Stack and local setup

Node.js 24, Next.js 16 App Router, React 19, TypeScript, and `@fal-ai/client@1.11.0-alpha.4`.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. The development server runs in demo mode with live mode off and reviewer credentials unset. On Windows, use `npm.cmd` if PowerShell blocks `npm`.

### Environment

Copy [`.env.example`](.env.example) to `.env.local` and replace the placeholders as needed. Reviewer configuration is required in production.

| Variable | Example or placeholder |
| --- | --- |
| `MUSE_PUBLIC_ORIGIN` | `http://127.0.0.1:3000` locally, or `<exact-https-origin>` |
| `MUSE_REVIEWER_USERNAME` | `<reviewer-username>` |
| `MUSE_REVIEWER_PASSWORD` | `<unique-password-at-least-12-characters>` |
| `MUSE_SESSION_SECRET` | `<random-secret-at-least-32-bytes>` |
| `MUSE_LIVE` | `0` for demo, `1` for live Agent requests |
| `FAL_KEY` | `<server-only-fal-agent-key>` for live mode |

## Agent workflow

The server checks the reviewer session and request origin. Muse requests a one-step plan, pins an approved endpoint, and checks the review checkpoint before approval. It polls by response ID. A follow-up uses the same Agent conversation and references the prior image artifact. FLUX Schnell is the default generation model, and Nano Banana 2.1 Edit is requested for edits.

## Verification

- **Live browser test.** Reviewer sign-in worked. FLUX Schnell generated a winter mountain cabin, then a conversational edit added northern lights while retaining the cabin and original composition.
- **Live SDK smoke test.** FLUX Schnell produced the [white mug](docs/evidence/white-mug.jpg), and Nano Banana 2.1 Edit used that artifact to produce the [blue mug](docs/evidence/blue-mug.png).
- **Browser replay and demo.** Replay covered approvals, polling, inline images, download, and history. The mobile demo checked reference preview, removal, and a local filter. These checks made no live inference requests.
- **Automated checks.** 18 tests, the TypeScript check, and the production build passed.

```sh
npm test
npm run build
npm exec -- tsc --noEmit --incremental false
```

## Known limitations

V1 is image-only. History stays in one browser, and provider media links can expire. Live editing of a newly uploaded file remains unverified.

See the [product engineering write-up](WRITEUP.md).
