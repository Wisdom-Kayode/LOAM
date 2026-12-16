# Loam

Loam is an offline-first creator studio for capturing ideas, developing scripts, scheduling posts, and tracking a publishing rhythm. Local studios stay in their browser. Signed-in studios cache work by account ID and sync with the owner-protected Supabase loam_workspaces table. Copy existing local ideas and conversations explicitly after sign-in. Signed-in users can use the Claude-powered AI helper when the backend is configured.

## Local preview

Use Node 22 or later.

```powershell
npm ci
npm run build
npm run preview
node scripts/security-check.mjs
```

Open the URL Vite prints. The local studio works without a hosted account or an API key. Use `npm run dev` for development. To test the Docker build, use `docker compose up --build` and open `http://localhost:8080`.

## Configure a staging release

### Vercel analytics

The app includes Vercel Web Analytics and Speed Insights in production builds. Local development does not send analytics. Query strings and URL fragments are removed before reporting; no workspace content or account profile fields are attached. Studio tabs currently share the same URL, so these integrations measure visits and performance rather than individual tab usage.

In the Vercel project, enable **Analytics** and **Speed Insights** before deploying. Use the Vite preset, `npm run build`, and output directory `dist` (also specified in `vercel.json`). Add the public environment settings from `.env.example` to the appropriate deployment environment.

After deployment, visit the production URL in a browser without tracking blockers and check DevTools Network for successful `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js` requests and subsequent collection requests. A 404 usually means the feature was not enabled before that deployment; enable it and redeploy. Collection requests must not return the app HTML. Then check the Vercel Analytics and Speed Insights dashboards; performance data needs real visits and may take time to appear. The local preview cannot verify Vercel's hosted collection endpoints.

1. Copy `.env.example` to `.env.local`. Set the Supabase URL and public anon key, the public contact email, and the public Turnstile site key. The contact email appears on the Privacy Policy and Terms pages. For Docker, supply the public settings with `docker compose --env-file .env.local build`. The Docker build includes the configured Supabase origin in the Nginx Content Security Policy.
2. Link the Supabase CLI to a **staging** project and apply the files under `supabase/migrations`. Matching reversal scripts are under `supabase/rollbacks`.
3. Set the staging server variables from `supabase/.env.example` in your ignored `supabase/.env`. Start with AI disabled and an explicit daily budget. Run the following only after checking that the CLI is linked to staging.

   ```powershell
   supabase db push
   supabase secrets set --env-file supabase/.env
   supabase functions deploy ai-chat
   supabase functions deploy delete-account
   ```

4. In Supabase Auth, configure the staging Site URL and exact redirect allowlist, email confirmation and delivery, a 10-character minimum password, refresh rotation, a JWT lifetime of at most one hour, Turnstile, and conservative rate limits. Keep the Turnstile secret and Anthropic key on the server.
5. Serve the static build over HTTPS with history fallback so `/privacy` and `/terms` load directly. Apply the headers in `nginx.conf` and include the exact Supabase HTTPS and WSS origins if using another static host.
6. Before enabling public registration, verify email confirmation, Turnstile, account switching, account deletion with a disposable account, rejected requests without a valid JWT, RLS with two test accounts, and request and budget limits on staging. Verify the PWA update, recording permissions, and offline launch on supported devices. Set the Anthropic workspace spend limit and alert before enabling AI.

## Code layout

- `src/App.tsx` owns session startup, workspace state, navigation, and screen composition.
- `src/screens` contains the workspace pages and public policy pages.
- `src/components` contains the shared modal, icons, logo, and idea editing controls.
- `src/lib` contains planning calculations, Supabase configuration, and the single browser AI client.
- `src/styles.css` defines light and dark tokens, responsive layout, and shared control styles.
- `supabase/functions` and `supabase/migrations` contain the server-side functions and data policies.

## Hosted authentication setup

LOAM uses Supabase project `cusstwxaugsfixmrwcve` in Wisdom-Kayode's Org (eu-west-1). Local public URL/key are in ignored `.env.local`; configure the same public values in Vercel before deploying. Never put service-role or secret keys in VITE variables.

The hosted project has email/password auth and email confirmation enabled. The requested owner account was created through Supabase Auth. Confirmation remains required; no verification bypass or direct password-table changes were made. A live recovery request was accepted and `auth.users.recovery_sent_at` was verified.

Supabase's default local Site URL is localhost:3000, so the same app is also served there during development for confirmation/recovery links. In the hosted Dashboard, set Site URL and allowed redirects to the real production origin and explicitly allow localhost:5173 for development. Local `supabase/config.toml` does not update hosted settings automatically. The current connector does not expose Auth configuration changes.

Configure Google OAuth in the Supabase Dashboard. The login and signup screens discover the enabled provider from the public auth settings. Keep the client secret exclusively in the provider configuration. Production confirmation/recovery delivery requires an appropriate SMTP provider; the default Supabase sender has recipient/rate restrictions. Email request acceptance alone does not verify inbox delivery.
