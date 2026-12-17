# LOAM Flutter mobile preview

This branch contains a separate Flutter app for reviewing LOAM's mobile layout, navigation, theming, and typed idea capture on Android and iOS. It uses the official LOAM logos and isolated sample content. Preview ideas reset when the process restarts.

Use Flutter 3.44.0, the SDK version used by branch CI. For a simulator or development device, generate platform runners once from this directory.

```sh
flutter create --platforms=android,ios,web --project-name loam_mobile .
flutter pub get
flutter analyze
flutter test
flutter run
```

Android builds require the Android SDK. iOS builds require macOS and Xcode. Physical-device checks still need to cover keyboard behavior, frame timing, theme changes, and gestures at both supported sizes.

Before any production release, connect account sign-in and sync, onboarding, recording and playback, Padi, scheduling, and the Publishing Rhythm calculations. Configure app IDs, signing, and OAuth callbacks in a separate test environment.
