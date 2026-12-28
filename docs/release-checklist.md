# LOAM release checks

## Server writes

The workspace API, including the Vercel proxy, is the path that previously stored the complete client workspace document. Supabase checked the outer JSON structure and account ownership. The new database trigger also checks the editable fields in profiles, ideas, schedules, recordings, attachments, messages, and serialized idea drafts. LOAM rejects an unsupported document before it can replace the saved workspace. Composer drafts remain plain text.

| Write path | Trusted values and accepted input |
| --- | --- |
| Supabase workspace REST and Vercel proxy | Row-level security binds the owner to the signed-in account. The workspace trigger validates the document. Updates use a revision check. |
| Supabase profile REST | Clients can edit only their own display name. The server creates the profile on sign-up with the free plan. |
| Padi | The Edge Function accepts a feature and input text. The server selects the account, model, quotas, and cost for the usage record. |
| Reminder registration and removal | Accepts a subscription and time zone, or an endpoint to remove. The server gets the owner from the verified session. |
| Home Screen handoff | Uses the verified session or handoff cookie. The server creates and expires the handoff record. |
| Account deletion | Uses the verified session and a server-side rate limit. The delete request takes no JSON fields. |
| Supabase Auth | Supabase issues the authenticated role. LOAM reads editable user metadata for display names only. LOAM has no application admin role or client-accessible elevation route. |

Keep account identifiers, ownership, roles, admin flags, permissions, plans, billing, entitlements, tokens, and service credentials out of editable records. Treat user metadata and imported files as untrusted. If LOAM adds a product admin role, restrict elevation to an existing verified administrator on the server.

## Verification

- `node tests/workspace-write-policy.mjs` applies the workspace and profile policies in an isolated PostgreSQL instance. It verifies rejected extra fields and unchanged privilege for a normal fixture account.
- `node tests/edge-write-policy.mjs` invokes all four Edge handlers with stubbed dependencies and an ordinary fixture session. It asserts that requests with extra privileged fields never reach a write. Hosted Supabase Auth is managed separately.
- `npx playwright test tests/release-checklist.spec.ts` checks rapid submits, friendly error feedback, draft recovery, and a simulated mobile keyboard in light and dark themes.
- Before release, verify a real iPhone and Android Home Screen installation with a physical software keyboard. Check sign-up, password reset, planning, idea editing, and Padi with the keyboard open. Check the saved input after closing or navigating back, and both themes on each device.
