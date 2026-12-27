#!/bin/sh
# Use a persistent release key outside the source tree. Never ship a debug APK.
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${VITE_DEFAULT_SERVER_ORIGIN:?Set the API server origin, without /api}"
keys="${THEO_SIGNING_DIR:-$HOME/.local/share/theo/android-signing}"
tools="$ANDROID_HOME/build-tools/${ANDROID_BUILD_TOOLS:-35.0.0}"
test -r "$keys/theo.p12" && test -r "$keys/store.pass" || {
    echo "Missing release signing key or password in $keys" >&2
    exit 1
}
pnpm cap:sync
android/gradlew -p android :app:assembleRelease "$@"
mkdir -p dist-release
temp=$(mktemp -d dist-release/build.XXXXXX)
trap 'rm -f "$temp/aligned.apk" "$temp/theo.apk" && rmdir "$temp"' EXIT
"$tools/zipalign" -P 16 -f 4 android/app/build/outputs/apk/release/app-release-unsigned.apk "$temp/aligned.apk"
"$tools/apksigner" sign --ks "$keys/theo.p12" --ks-key-alias theo \
    --ks-pass "file:$keys/store.pass" --v4-signing-enabled false \
    --out "$temp/theo.apk" "$temp/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$temp/theo.apk"
"$tools/zipalign" -c -P 16 4 "$temp/theo.apk"
# JS can read a fallback version even when the native updater is missing.
# Check the packaged activity and manifest before replacing the release artifact.
analyzer="$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
"$tools/aapt" dump permissions "$temp/theo.apk" | grep -Fq 'android.permission.REQUEST_INSTALL_PACKAGES' || {
    echo "Missing APK installation permission" >&2
    exit 1
}
"$analyzer" dex code --class com.graythorn.theo.MainActivity "$temp/theo.apk" |
    awk '/Lcom\/graythorn\/theo\/AppUpdaterPlugin;/ { plugin="updater" }
         /Lcom\/graythorn\/theo\/BackupExportPlugin;/ { plugin="backup" }
         /->registerPlugin\(/ { registered[plugin]=1; plugin="" }
         END { exit !(registered["updater"] && registered["backup"]) }' || {
    echo "Cannot verify updater and backup export registration in the packaged MainActivity" >&2
    exit 1
}
mv "$temp/theo.apk" dist-release/theo.apk
sha256sum dist-release/theo.apk
