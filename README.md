# Bingo Draw
90 balls driven by the phone motion sensors: tilt = gravity, shake = shuffle. Tap to draw. Vite + vanilla JS + Capacitor (Android).

    npm install
    npm run dev                 # try in a browser (Space = draw, S = shake)
    npm run build && npx cap add android   # once
    npm run android             # build, sync, open in Android Studio -> Run

Needs Android Studio (or the Android SDK + JDK 21) to produce the APK.

## Android app / Google Play
CI (`.github/workflows/android.yml`) builds a debug APK on every push (Actions → run → Artifacts) and, once the
signing secrets exist, a signed `.aab` for Google Play. App ID: `com.casperdik.bingodraw`.
Privacy policy page: `/privacy.html` on the Pages site. Store icon: `assets/play-store-icon-512.png`.
