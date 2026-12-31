# Muse demo · 4 minutes 15 seconds

## Prepare before recording

- Start Muse with reviewer variables configured and `MUSE_LIVE=0`. Use a disposable reviewer account and keep its password, session secret, and API key out of the recording.
- Have the [white mug](docs/evidence/white-mug.jpg) and [blue mug](docs/evidence/blue-mug.png) open in adjacent tabs. If the earlier live thread is still available, show its saved history while leaving the existing results intact. Otherwise use the saved files and identify them as evidence from the genuine SDK run.
- This walkthrough makes no new fal calls. If someone later approves a live take, use the two prompts below in the authenticated live app, review each pinned plan, and await its result before continuing. Budget for one generation and one edit.

| Time | Show | Suggested narration |
| --- | --- | --- |
| 0:00–0:30 | Open the reviewer page, enter the username, and sign in off-camera or with the fields hidden. | “Muse is an image creative agent. This reviewer session gates the studio and the server endpoint that talks to fal.” |
| 0:30–1:00 | Show the composer, prompt starters, and history. Select **Solar tide** to show that a starter fills an editable prompt. | “A starter gets you past a blank prompt. You can change it before you send.” |
| 1:00–2:00 | Show the genuine white mug result or its saved thread. Point to the prompt below and explain **Review plan** and **approve**. | “This was generated in the verified fal Agent run. The one-step plan pinned FLUX Schnell and asked for approval. Fal recorded one image execution. I’m showing the saved result today.” |
| 2:00–2:50 | Show the blue result beside the white original. Point out the handle, table, and framing. | “I asked for a color change in the same conversation. Nano Banana 2.1 Edit received the original artifact and returned this blue mug. The original stays available as a reference.” |
| 2:50–3:30 | Back in demo mode, start a new thread. Attach the white mug JPEG, show the reference preview, then remove and reattach it. Send a short prompt if you want it inline. | “Muse previews and resizes the image locally. This step shows the browser upload preview. Editing a newly uploaded file through fal remains unverified.” |
| 3:30–4:15 | In demo mode, select **History**, reopen the thread, and select **Download sample**. If showing the saved live thread, point out **Open original**. | “History lets me reopen the conversation on this browser. Demo images download locally. Live images link to the original provider artifact.” |

## Prompts from the verified run

**Generate with `fal-ai/flux/schnell`**

> Create a photorealistic product photograph of a white ceramic coffee mug on a dark wooden table.

**Edit in the same conversation with `google/nano-banana-2.1/edit`**

> Change the mug's color to blue while preserving the composition and background.
