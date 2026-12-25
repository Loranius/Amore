# Visual testing with Playwright

The `Visual Preview` GitHub Actions workflow builds the current branch, starts the Vite preview server, opens it in Chromium with a Pixel 8 Pro-sized viewport, and uploads screenshots plus the Playwright HTML report as an artifact.

## What is captured

- the public login screen on every run;
- the full Wishlist page and the bubble area when authenticated visual-test secrets are configured;
- traces, videos, and failure screenshots when a test fails.

## Authentication secrets

Add these repository secrets in GitHub Actions settings:

- `VISUAL_USER_EMAIL` — the email of a dedicated visual-test account;
- `VISUAL_USER_PASSWORD` — its password.

Do not commit them to the repository. Without these secrets the workflow remains successful: specs that need a signed-in user are skipped, and the rest run.

## Safety and isolation

The preview bundle is built with the production Supabase address, so a spec can reach the live database. A spec that runs without a signed-in user must call `sealSupabase(page)` from `e2e/visual/sealedPortal.ts` first: it aborts every Supabase request the spec has not faked by name and returns the list of them, which the spec asserts to be empty.

Playwright is installed only inside the visual-preview CI job with a pinned version. It is not included in the production application bundle and does not change runtime code, Supabase data, or the normal CI workflow.

Artifacts are retained for 14 days and can be downloaded from the completed GitHub Actions run.
