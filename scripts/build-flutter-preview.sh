#!/usr/bin/env bash
set -euo pipefail

ref="${VERCEL_GIT_COMMIT_REF:-}"
target="${VERCEL_ENV:-}"
if [[ "$ref" != "codex/flutter-web" && ( "$ref" != "main" || "$target" != "production" ) && "${LOAM_BUILD_FLUTTER_PREVIEW:-}" != "1" ]]; then
  exec npm run build
fi

if ! command -v flutter >/dev/null 2>&1; then
  sdk_dir="$(mktemp -d)"
  git clone --depth 1 --branch 3.50.3 https://github.com/flutter/flutter.git "$sdk_dir/flutter"
  export PATH="$sdk_dir/flutter/bin:$PATH"
fi

export CI=true
export FLUTTER_SUPPRESS_ANALYTICS=true
(
  cd flutter_web
  flutter build web --release --no-web-resources-cdn --output=../public/flutter-ui
)
export VITE_LOAM_FLUTTER_WEB=1
npm run build
