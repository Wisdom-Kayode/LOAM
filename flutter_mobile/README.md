# LOAM Flutter mobile preview

The Flutter app lives on a separate branch. It uses the existing Supabase workspace and Padi function without database changes. Only the public client key is bundled. Users still authenticate and the database enforces workspace ownership. The Android Actions artifact is a profile build for device testing.

## Run on a device

Install Flutter 3.44.0. For Android, use the Android SDK and a USB-debugging device. For iOS, use macOS, Xcode, and an iPhone with signing configured. Run these commands from `flutter_mobile`.

```sh
flutter create --empty --platforms=android,ios --project-name loam_mobile .
python3 tool/configure_mobile.py
flutter pub get
flutter analyze
flutter test
flutter devices
flutter run --profile --dart-define-from-file=loam.public.json --dart-define=LOAM_ENABLE_GOOGLE=true
```

The preview supports existing email/password and Google accounts. Android CI enables Google. The exact callback app.loamstudio://auth-callback is allowlisted alongside the existing web callback. Google opens in the system browser and uses PKCE to return to the preview.

For iPhone, open ios/Runner.xcworkspace in Xcode on a Mac. Select a signing team and a unique bundle identifier, then select your iPhone as the run destination. Run the command above from the same Mac to include the Google build setting. The native callback scheme remains app.loamstudio even if your bundle identifier differs.

## Device acceptance

Use a disposable account with permission to consume Padi's existing budget. On each phone, sign in and relaunch. Record a short idea, deny permission once, allow it, and play the saved idea. Confirm the recording opens on the other device and on the web. Schedule the idea, mark it published, and compare the chart and weekly goal across clients. Ask Padi for one reply and confirm its history restores after relaunch. Repeat Light, Dark, and System after a phone theme change.

Compare frame timings in Flutter DevTools in profile mode while opening and dismissing the capture sheet, typing with the keyboard up, scrolling a populated Idea Bank, and switching tabs. Record the model, OS version, and refresh rate. Both devices should finish the scenario without dropped input, overflowing controls, or unexpected reloads.

The preview reacts to workspace change notifications and checks the server revision on resume, pull-to-refresh, and periodically in the foreground. Saves require connectivity. Typed and voice drafts remain in the open capture sheet if a save fails. The preview does not yet have durable offline editing, standalone app-store signing, or documented playback compatibility for every older recording codec.
