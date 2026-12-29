#!/bin/bash
# APK üretir. Kullanım: KEYSTORE=/yol/anahtar.jks KEYPASS=... ./build.sh  (Ubuntu: aapt apksigner zipalign dalvik-exchange android-sdk-platform-23)
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
VC=${VC:-1}
rm -rf build && mkdir -p build/cls build/assets/www/fonts/noto
W=build/assets/www
cp ../index.html ../leaflet.min.js ../leaflet.min.css ../maplibre-gl.js ../maplibre-gl.css ../*.png ../manifest.webmanifest $W/
cp ../fonts/noto/*.pbf $W/fonts/noto/
[ -f seed.json ] && cp seed.json $W/
javac -nowarn --release 8 -encoding utf-8 -cp $JAR -d build/cls src/com/kuryecebi/app/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/cls
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I $JAR --min-sdk-version 26 --target-sdk-version 34 --version-code $VC --version-name 1.$VC -F build/u.apk
(cd build && aapt add u.apk classes.dex >/dev/null)
zipalign -f -p 4 build/u.apk build/a.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --out build/KuryeCebi.apk build/a.apk
apksigner verify build/KuryeCebi.apk
