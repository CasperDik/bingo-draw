# Bingo Draw

Bingo ball machine for your phone: tilt to roll the balls, shake to mix them (with vibration),
tap to draw the next number. Number of balls is configurable (default 90).

- **Web:** https://casperdik.github.io/bingo-draw/ (Add to Home screen in Chrome)
- **Android:** Capacitor app `com.casperdik.bingodraw`, built by CI on every push to `main`
- **Releasing to Google Play:** see [`docs/PLAY_RELEASE.md`](docs/PLAY_RELEASE.md); store texts and graphics in [`store/`](store/)

## Develop

    npm install
    npm run dev              # browser; Space = draw, S = shake
    npm run build && npx cap sync android && npx cap open android   # Android Studio (optional)

Stack: Vite + vanilla JS, canvas physics, DeviceMotion API, Capacitor 8 (Haptics, App).
Icons/splash come from `assets/` via `npx capacitor-assets generate --android`.
