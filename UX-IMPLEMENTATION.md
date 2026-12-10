# LOAM interaction and resilience implementation

## Implemented

The existing screens and visual identity remain in place. Settings, Calendar, Publishing Rhythm, Trash, the idea editor, and AI conversations now load in separate JavaScript chunks. Local data still opens synchronously; the app does not manufacture loading delays for it. Reusable skeletons cover actual screen-module loading and AI response loading. Home and Idea Bank remain immediately available.

Section and application error boundaries provide recovery controls. Module reads have a twelve-second attempt limit and at most two retries with exponential backoff. Navigation remains outside the section boundary. A cached failed module may require the provided Reload app action; retrying a render cannot force the browser to redownload it.

Connectivity events produce an honest offline banner. Editor changes are saved to an account-scoped local recovery slot after 350 ms, with a final pagehide persistence attempt. Capture resumes an unfinished draft. Save writes the idea to browser storage before closing the editor; quota errors leave the editor open. Explicitly discarding an editor removes its recovery slot. One unfinished editor is supported per workspace. Browser storage remains subject to device eviction and quota limits.

AI composer text is stored separately per workspace. Conversation state remains mounted when the assistant is minimized. AI calls preserve failed input, provide manual retry, block concurrent submissions, use a 35-second function-request timeout, and cancel on owning-component unmount. AI POSTs are never automatically replayed because a request may already have reached the provider. Known safe user messages are allowlisted; unknown errors receive generic recovery text. No raw provider response or sensitive props are logged.

The assistant opens in a native modal sheet with minimize and full-screen controls. The avatar is hidden when the sheet, editor, drawer, or software keyboard conflicts with its position. The sheet retains an inline avatar and status. Existing brown/cream vector artwork has separately rendered eyes and headset accents. State events drive thinking, response, error, and genuine microphone listening states; offline follows connectivity. Greeting occurs once per workspace mount, and successful transfer to an idea signals success. Idle floating and blinking are subtle. Animations can be disabled in Settings, respect reduced motion, and pause while the document is hidden. No speech playback or mouth animation is claimed.

Native modal navigation supplies keyboard trapping, Escape handling, backdrop dimming, and focus restoration. Empty Idea Bank and Calendar states now have actions. Trash notifications offer Undo. Buttons, panels, sheets, and loading placeholders share restrained CSS motion without a runtime animation dependency.

Initial HTML displays the official wordmark with a short fade while JavaScript loads. Session restoration uses the official standalone O mark and wordmark with gentle entry/illumination effects. There is no forced splash duration. Session initialization times out into recovery after twelve seconds. Local launches can complete too quickly to show the full animation. Full-wordmark reveal is implemented; independently revealing the remaining letters around a stationary O is not implemented. PWA launch colors match the light surface; platform-controlled native splash behavior is not customizable here.

Hash routes restore Home, Ideas, Calendar, Rhythm, Settings, and Trash after refresh. Authentication callback handling remains with Supabase. Ordinary screen changes never show the launch splash. Returning unauthenticated users who completed welcome enter the authentication form.

## Files and reusable components

- `src/components/Skeleton.tsx`: text, icon, avatar, button, card, and chart placeholders plus screen-level compositions.
- `src/components/ErrorBoundary.tsx`: application/section recovery.
- `src/components/AssistantSheet.tsx`: persistent, accessible assistant sheet.
- `src/components/AssistantAvatar.tsx`: layered vector avatar and expressions based on the existing artwork.
- `src/lib/connectivity.ts`: online/offline subscription.
- `src/lib/feedback.ts`: assistant state events and safe fallback error copy.
- `src/lib/loadScreen.ts`: bounded safe module-read retry.
- `src/App.tsx`: initialization, routing, boundaries, lazy screens, local save verification, recovery, Undo, and assistant orchestration.
- `src/main.tsx`: top-level error boundary.
- `src/SplashScreen.tsx` and `index.html`: initialization-only branding and bootstrap animation.
- `src/components/Modal.tsx`: focus restoration.
- `src/components/IdeaDrawer.tsx`: local draft persistence, microphone feedback, and AI cancellation.
- `src/screens/ClaudeScreen.tsx`: retained input, loading/error/retry states, concurrency guard, and contextual entry.
- `src/screens/IdeasScreen.tsx` and `src/screens/CalendarScreen.tsx`: actionable empty states.
- `src/screens/SettingsScreen.tsx` and `src/types.ts`: animation preference.
- `src/StudioEntry.tsx`: returning-user welcome preference.
- `src/lib/ai.ts`: request lifecycle and safe error handling.
- `src/styles.css`: motion, skeleton, sheet, accessibility, and reduced-motion rules.
- `public/manifest.webmanifest`: launch colors.
- `playwright.config.ts`, `tests/studio.spec.ts`, `package.json`, `package-lock.json`, `.gitignore`: browser tests and ignored generated results.

## Verification

Nine Chromium browser tests passed against the local development app: offline draft editing/recovery; route refresh; sheet expansion/minimize; drawer Escape/focus; 320px Settings with both themes and reduced motion; delayed screen loading; failed screen-module recovery; storage quota failure; and simulated AI failure/retry with duplicate-submission protection and retained conversations. AI provider behavior is mocked in that test: no real account, API call, or charge is involved.

Production TypeScript/Vite builds and the existing API security check passed. Mobile screenshots were captured for visual inspection. Tests run with `npm run test:e2e` while the local development server is running. `LOAM_TEST_URL` can change the base URL, but module-interception tests specifically target Vite development module URLs.

The sole new dependency is development-only `@playwright/test`, for repeatable browser tests. No production dependency or animation library was added.

## Not implemented or verified

There is no cloud workspace database/sync adapter configured. Consequently there is no remote-save badge, pending sync queue, cross-device conflict resolution, or promise of automatic online synchronization. A Supabase URL/public key, account-scoped database/storage schema, RLS policies, media storage, and an explicit conflict strategy are required before that work can be completed. Local recordings still consume browser storage. Simultaneous editing across browser tabs has no merge system.

Live Supabase expiry/refresh, real Anthropic failure modes, full cold offline PWA launch after installation, interrupted uploads/sync, and actual low-end Android hardware have not been verified. Upload and sync transports do not exist yet, so those scenarios cannot honestly be marked complete. Slow module delivery is simulated with delayed browser requests rather than a calibrated physical 3G link or CPU benchmark.

The current avatar is the existing vector approximation, not the original high-resolution 3D source. Higher-fidelity expressions require approved layered/sprite artwork. The current splash animates existing assets; it does not recreate the logo. No new asset generation is required for the implemented states.
