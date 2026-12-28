#!/usr/bin/env bash
# Build dist/AI-Team-Room.apk (signed with a debug key, for sideloading).
# Needs a JDK 17+ and the Android SDK (platform android-34, build-tools 34.0.0).
#   export JAVA_HOME=/path/to/jdk
#   export ANDROID_SDK_ROOT=/path/to/android-sdk
#   npm run build:apk
set -euo pipefail
cd "$(dirname "$0")/.."

: "${JAVA_HOME:?Set JAVA_HOME to your JDK folder}"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT to your Android SDK folder}}"
BUILD_TOOLS_VERSION="${BUILD_TOOLS_VERSION:-34.0.0}"
PLATFORM="${PLATFORM:-android-34}"
BT="$SDK/build-tools/$BUILD_TOOLS_VERSION"
ANDROID_JAR="$SDK/platforms/$PLATFORM/android.jar"

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$ANDROID_JAR"; do
  [ -e "$tool" ] || { echo "Missing: $tool"; echo "Install it with sdkmanager: platforms;$PLATFORM build-tools;$BUILD_TOOLS_VERSION"; exit 1; }
done

BUILD=dist/build-apk
rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" dist

echo "Compiling Java..."
"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 17 -target 17 -cp "$ANDROID_JAR" -d "$BUILD/classes" \
  android/src/com/mhamedshasho/aiteamroom/MainActivity.java

echo "Dexing..."
# shellcheck disable=SC2046
"$BT/d8" --lib "$ANDROID_JAR" --min-api 24 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "Packaging APK..."
"$BT/aapt2" link \
  --manifest android/AndroidManifest.xml \
  -I "$ANDROID_JAR" \
  -A android/assets \
  --min-sdk-version 24 --target-sdk-version 34 \
  -o "$BUILD/unsigned.apk"
"$JAVA_HOME/bin/jar" uf "$BUILD/unsigned.apk" -C "$BUILD/dex" classes.dex

echo "Aligning and signing (debug key)..."
"$BT/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
KEYSTORE=dist/debug.keystore
if [ ! -f "$KEYSTORE" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" -storepass android \
    -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=AI Team Room, O=Shasho, C=SY" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --out dist/AI-Team-Room.apk "$BUILD/aligned.apk"
"$BT/apksigner" verify --verbose dist/AI-Team-Room.apk | head -5
echo "Built dist/AI-Team-Room.apk"
