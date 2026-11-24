# SeedSpace

An offline-first content workflow for creators. This project currently ships a fully working local browser experience: idea capture, editing, workflow stages, AI-style drafting helpers, a publishing calendar, streak motivation, brand customization, dark mode, and PWA offline caching.

## Run locally

```powershell
npm install
npm run dev
```

Then open the local URL Vite prints. Build the production bundle with `npm run build`.

## Run anywhere with Docker

Docker builds the frontend in an isolated Node 20 container and serves only the generated static application with an unprivileged Nginx server. No local Node installation or local `node_modules` directory is needed at runtime.

```powershell
docker compose up --build
```

Open `http://localhost:8080`. Stop it with `docker compose down`.

To create a portable image for another machine or registry:

```powershell
docker build -t seedspace:1.0.0 .
docker save -o seedspace-1.0.0.tar seedspace:1.0.0
```

On a machine with Docker installed, load and run it:

```powershell
docker load -i seedspace-1.0.0.tar
docker run --rm -p 8080:8080 seedspace:1.0.0
```

## Data model and sync boundary

The current app deliberately persists optimistically to browser storage so it works without a connection. To add the hosted layer described in the SeedSpace architecture:

1. Copy `.env.example` to `.env.local` and fill the public Supabase fields.
2. Add `@supabase/supabase-js` and replace the two local persistence effects in `src/App.tsx` with a write-through repository (IndexedDB/Dexie first, Supabase second).
3. Keep Anthropic credentials only in the Supabase `claude` Edge Function—never in a `VITE_*` variable.
4. Route the two AI studio actions through that function, queueing operations while `navigator.onLine` is false.

The UI was designed to make that swap straightforward: ideas are expressed by the `Idea` type in `src/types.ts`, and all writes pass through the component-level `update` / `create` functions.
