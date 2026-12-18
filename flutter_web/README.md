# LOAM Flutter Web PWA preview

This branch embeds one Flutter Web runtime in the existing PWA. Flutter draws the publishing charts on Today and Publishing Rhythm. React still owns routing, the accessible chart labels, account sign-in and sync, the Idea Bank, Calendar, voice capture, Padi, installation, and the service worker.

The SVG chart remains visible until Flutter paints a frame. If Flutter cannot load, the SVG is still available. Flutter is loaded as the chart enters the viewport. The PWA shell does not precache the Flutter engine, so installation and the existing offline cache do not depend on a large renderer download. Normal local builds exclude the Flutter component unless enabled explicitly. Vercel production builds on main and the Flutter Web preview branch include it.

## Build and run the preview

Use Flutter 3.50.3 and the existing Vite environment. The preview build is enabled automatically for the Vercel branch `codex/flutter-web`. On a development machine, run the following commands.

```sh
cd flutter_web
flutter test
flutter build web --release --no-web-resources-cdn --output=../public/flutter-ui
cd ..
VITE_LOAM_FLUTTER_WEB=1 npm run build
npm run preview
```

In PowerShell, set `$env:VITE_LOAM_FLUTTER_WEB='1'` before running `npm.cmd run build`. Run the browser checks against a preview build with `LOAM_EXPECT_FLUTTER=1` and `LOAM_TEST_URL` set to that server.

## Home Screen gate

Use the same HTTPS preview origin for install and test. On Android, install from the browser menu. On iPhone 16, open the preview in Safari and use Add to Home Screen. Open each installed app from its icon.

Verify that the Flutter charts match in Light, Dark, and System; both Today tiles reach Publishing Rhythm; returning from Calendar or Settings redraws the chart; and an offline relaunch still shows the SVG chart. Verify sign-in with a disposable account, synced ideas, voice recording and playback, Padi, scheduling, and saved history before considering a production rollout. Vercel preview access must allow both browsing and standalone launch. Use a preview-specific Google redirect only if needed for a complete sign-in test.

This is the first migration slice. Physical Home Screen verification on Android and iPhone 16 follows the production release.
