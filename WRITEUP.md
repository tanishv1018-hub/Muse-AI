# Muse · Product engineering write-up

## User problem

Creators often know what they want to change in an image without knowing how to phrase the first prompt. Small edits should preserve the parts that already work. Muse keeps the prompt, original image, and revisions in the same conversation so the creator can see what changed.

## V1 priorities

The first version focuses on one complete loop: generate an image, make a targeted edit, and reopen the conversation later. Editable starters help users get going. Inline results make edits easy to compare, and a local reference preview shows what the user selected before sending it. Demo mode lets reviewers try the interface without spending credits.

## Technical decisions

Next.js keeps reviewer sessions, the fal credential, and Agent requests on the server. Muse pins an approved endpoint in a one-step plan and checks the approval target before execution. Polling has a separate limit from generation requests. A response ID lets the app resume checking an existing run, and a retry can reuse the original request key.

## V1 and V2 trade-offs

Browser-local history was enough for a single-reviewer prototype. It stays on one device, and fal media links can expire. Durable storage comes first in V2 so users can return to previous work. Cropping follows to give users more control over reference images. Per-user ownership and credit limits come before adding video.

## What the tests showed

Agent access, an approved plan, and a returned image needed separate checks. In the live browser test, FLUX Schnell generated a winter cabin. A follow-up added northern lights while keeping the cabin and composition. Replay covered the interface without running inference again. The browser reference preview was tested locally. Live editing of a newly uploaded image remains unverified.
