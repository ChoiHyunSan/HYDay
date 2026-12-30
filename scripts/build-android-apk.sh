#!/usr/bin/env bash
set -euo pipefail

variant=${1:-production}
case "$variant" in
  production|demo) ;;
  *)
    echo "Usage: scripts/build-android-apk.sh [production|demo]" >&2
    exit 2
    ;;
esac

if [[ -z "${JAVA_HOME:-}" && -d "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home" ]]; then
  export JAVA_HOME="/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"
  export PATH="$JAVA_HOME/bin:$PATH"
fi
if [[ -z "${ANDROID_HOME:-}" && -d "$HOME/Library/Android/sdk" ]]; then
  export ANDROID_HOME="$HOME/Library/Android/sdk"
fi
command -v java >/dev/null
command -v node >/dev/null

root="$(cd "$(dirname "$0")/.." && pwd)"
output_dir="${DAYTWO_OUTPUT_DIR:-$root/artifacts/android}"
if [[ "$output_dir" != /* ]]; then
  output_dir="$root/$output_dir"
fi
version="${DAYTWO_APK_VERSION:-$(node -p "require('$root/app.json').expo.version")}"
abis="${DAYTWO_ANDROID_ABIS:-arm64-v8a}"

if [[ "$variant" == "demo" ]]; then
  export EXPO_PUBLIC_APP_VARIANT=demo
  apk_filename="hyday-demo-v${version}.apk"
else
  unset EXPO_PUBLIC_APP_VARIANT || true
  apk_filename="hyday-v${version}.apk"
fi

export EXPO_NO_TELEMETRY=1
export CI=1

if [[ "${DAYTWO_BUILD_IN_PLACE:-0}" == "1" ]]; then
  build_dir="$root"
else
  stage="$(mktemp -d "${TMPDIR:-/tmp}/daytwo-android-${variant}.XXXXXX")"
  trap 'rm -rf "$stage"' EXIT
  rsync -a --exclude='/.git' --exclude='/.agents' --exclude='/.codex' --exclude='/node_modules' \
    --exclude='/artifacts' --exclude='/android' --exclude='/ios' --exclude='/dist' --exclude='/coverage' \
    --exclude='/design' --exclude='/.expo' --exclude='/.env*' --exclude='/.idea' "$root/" "$stage/"
  if [[ "$(uname -s)" == Darwin ]]; then
    cp -cR "$root/node_modules" "$stage/node_modules"
  else
    cp -a "$root/node_modules" "$stage/node_modules"
  fi
  build_dir="$stage"
fi

if command -v ccache >/dev/null 2>&1; then
  export CCACHE_BASEDIR="${CCACHE_BASEDIR:-$build_dir}"
  export CCACHE_NOHASHDIR="${CCACHE_NOHASHDIR:-true}"
  export CCACHE_PCH_EXTSUM="${CCACHE_PCH_EXTSUM:-true}"
  export CCACHE_COMPILERCHECK="${CCACHE_COMPILERCHECK:-content}"
  export CCACHE_COMPRESS="${CCACHE_COMPRESS:-true}"
  export CCACHE_SLOPPINESS="${CCACHE_SLOPPINESS:-pch_defines,time_macros,include_file_mtime,include_file_ctime}"
  export CMAKE_C_COMPILER_LAUNCHER="${CMAKE_C_COMPILER_LAUNCHER:-ccache}"
  export CMAKE_CXX_COMPILER_LAUNCHER="${CMAKE_CXX_COMPILER_LAUNCHER:-ccache}"
fi

cd "$build_dir"
./node_modules/.bin/expo prebuild --platform android --no-install --clean
node -e '
  const fs = require("fs");
  const file = "android/gradle.properties";
  const updates = {
    "org.gradle.jvmargs": "-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+UseParallelGC",
    "kotlin.daemon.jvmargs": "-Xmx2048m -XX:+UseParallelGC",
    "org.gradle.caching": "true",
    "org.gradle.parallel": "true",
    "org.gradle.vfs.watch": "false",
    "reactNativeDevServerIp": "localhost",
    "reactNativeDevServerPort": "8081",
    "android.enableMinifyInReleaseBuilds": "true",
    "android.enableShrinkResourcesInReleaseBuilds": "true",
    "android.enablePngCrunchInReleaseBuilds": "true",
    "android.enableBundleCompression": "true",
    "expo.useLegacyPackaging": "true",
    "expo.gif.enabled": "false",
  };
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const seen = new Set();
  const next = lines.map((line) => {
    const m = line.match(/^([A-Za-z0-9_.-]+)=/);
    if (m && Object.prototype.hasOwnProperty.call(updates, m[1])) {
      seen.add(m[1]);
      return `${m[1]}=${updates[m[1]]}`;
    }
    return line;
  });
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) next.push(`${k}=${v}`);
  }
  fs.writeFileSync(file, next.join("\n") + "\n");
'

gradle_args=(
  --no-daemon
  --build-cache
  --parallel
  "-PreactNativeArchitectures=${abis}"
  -x lintVitalAnalyzeRelease
  -x lintVitalReportRelease
  -x lintVitalRelease
)

if [[ -n "${DAYTWO_KEYSTORE_PATH:-}" ]]; then
  if [[ ! -f "$DAYTWO_KEYSTORE_PATH" ]]; then
    echo "Keystore file not found: $DAYTWO_KEYSTORE_PATH" >&2
    exit 1
  fi
  : "${DAYTWO_KEYSTORE_PASSWORD:?DAYTWO_KEYSTORE_PASSWORD is required when DAYTWO_KEYSTORE_PATH is set}"
  : "${DAYTWO_KEY_ALIAS:?DAYTWO_KEY_ALIAS is required when DAYTWO_KEYSTORE_PATH is set}"
  : "${DAYTWO_KEY_PASSWORD:?DAYTWO_KEY_PASSWORD is required when DAYTWO_KEYSTORE_PATH is set}"
  gradle_args+=(
    "-PDAYTWO_UPLOAD_STORE_FILE=${DAYTWO_KEYSTORE_PATH}"
    "-PDAYTWO_UPLOAD_STORE_PASSWORD=${DAYTWO_KEYSTORE_PASSWORD}"
    "-PDAYTWO_UPLOAD_KEY_ALIAS=${DAYTWO_KEY_ALIAS}"
    "-PDAYTWO_UPLOAD_KEY_PASSWORD=${DAYTWO_KEY_PASSWORD}"
  )
fi

(cd android && ./gradlew "${gradle_args[@]}" :app:assembleRelease)

built_apk="android/app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "$built_apk" ]]; then
  echo "Expected APK not found at $built_apk" >&2
  exit 1
fi

unzip -tq "$built_apk" >/dev/null

# Verify APK signature and 16 KB page-size alignment when Android build-tools are installed
build_tools_dir=""
if [[ -n "${ANDROID_HOME:-}" && -d "$ANDROID_HOME/build-tools" ]]; then
  build_tools_dir="$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1 || true)"
fi
if [[ -n "$build_tools_dir" && -x "$build_tools_dir/apksigner" ]]; then
  cert_output="$("$build_tools_dir/apksigner" verify --print-certs "$built_apk")"
  printf '%s\n' "$cert_output"
  if [[ -n "${DAYTWO_KEYSTORE_PATH:-}" ]] && grep -q "CN=Android Debug" <<< "$cert_output"; then
    echo "Release signing failed: APK was unexpectedly signed with Android Debug certificate." >&2
    exit 1
  fi
fi
if [[ -n "$build_tools_dir" && -x "$build_tools_dir/zipalign" ]]; then
  "$build_tools_dir/zipalign" -c -P 16 -v 4 "$built_apk" >/dev/null
fi

mkdir -p "$output_dir"
cp "$built_apk" "$output_dir/${apk_filename}.new"
mv "$output_dir/${apk_filename}.new" "$output_dir/${apk_filename}"

(
  cd "$output_dir"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$apk_filename" > "${apk_filename}.sha256"
  else
    shasum -a 256 "$apk_filename" > "${apk_filename}.sha256"
  fi
)

printf '%s\n' "$output_dir/${apk_filename}"
