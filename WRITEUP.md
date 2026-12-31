# Muse · Product engineering write-up

## User problem

A creator may know how an image should feel and still struggle to write a first prompt or describe a precise revision. The harder part often comes after generation. A change like “make the mug blue” should preserve the subject and composition. Muse makes that loop visible in one conversation, with the original beside each revision in the thread.

## V1 priorities

I prioritized getting to a first image, making one targeted edit, and recovering the thread. Editable starters reduce the blank-page problem. Inline images and short refinement actions give users a place to judge each result. A local reference preview shows what will be attached before a user chooses to send it. The reviewer can also try the interface in demo mode without spending credits.

## Technical decisions

I used a single Next.js app so reviewer sessions, fal credentials, and Agent requests share a server boundary. Muse uses the fal Agent SDK to pin the media endpoint in a one-step plan and check the approval target. Separate polling and mutation limits let a slow job continue without consuming the generation budget for requests. Response IDs support observation after an interruption, and reusing a mutation key helps recover an uncertain submission.

## V1 versus V2

Browser-local history made it possible to ship a complete creative loop with limited infrastructure. It stays on one browser, and provider media URLs may expire. Durable assets are the first V2 priority because users need earlier results to keep editing. Cropping follows so they can control reference inputs. Per-user ownership and credit limits come before expanding to higher-cost media such as video.

## Key learnings

Agent discovery, plan approval, and media execution each needed separate verification. fal reported one FLUX Schnell generation and one Nano Banana 2.1 Edit. The edit referenced the generated mug and preserved the scene while changing its color. Browser replay let me verify the review and history interactions without repeating paid operations. The local upload preview works. Uploading a new file to fal and editing it live remains unverified.
