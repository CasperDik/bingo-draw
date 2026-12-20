# Releasing Bingo Draw on Google Play

Everything that can be automated is done: every push to `main` deploys the website
(GitHub Pages) **and** builds the Android app (Actions → "Build Android app" → Artifacts):

| Artifact | What it is |
|---|---|
| `bingo-draw-N-debug-apk` | Sideload on your phone to test (unzip, open the `.apk`) |
| `bingo-draw-N-release-aab-UNSIGNED` | Proves the release build works; **not** uploadable yet |
| `bingo-draw-N-release-aab` | Signed bundle to upload to Play (appears once the secrets below exist) |

`N` = build number = number of commits on `main`. It is also the Android `versionCode`
(always increasing, as Play requires) and shows in the app under Settings ("Version 1.0.N").

Technical requirements already met: targets **Android 16 / API 36** (Play's minimum for new apps
since 31 Aug 2026), edge-to-edge safe areas, portrait, no native libraries (`.so`) so the 64-bit and 16 KB page-size rules don't apply,
vibration permission declared, privacy policy hosted.

## Steps only you can do

### 1. Signing key (once, ~5 min)
On your own computer (needs Java; Android Studio includes it):
```
keytool -genkeypair -v -keystore bingo-release.jks -alias bingo -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 bingo-release.jks > keystore.b64      # macOS: base64 -i bingo-release.jks -o keystore.b64
```
Back up `bingo-release.jks` and its passwords (password manager). **Never commit it.**

GitHub → repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
|---|---|
| `KEYSTORE_BASE64` | contents of `keystore.b64` |
| `KEYSTORE_PASSWORD` | the keystore password |
| `KEY_ALIAS` | `bingo` |
| `KEY_PASSWORD` | the key password (same as keystore password if you pressed Enter) |

Then Actions → "Build Android app" → Run workflow. The artifact is now `…-release-aab` (no `UNSIGNED`).

This key is your **upload key**. With Play App Signing (default for new apps) Google holds the real
signing key, so if you lose the upload key you can ask Play support to reset it.

### 2. Google Play developer account
https://play.google.com/console – one-time registration fee, identity verification.
New **personal** accounts must run a **closed test** with a minimum number of testers for a
minimum number of days before they can publish to production. Check the current minimums in
Play Console when you sign up (I could not verify today's numbers).
An **organisation** account (needs a D-U-N-S number) skips this.

### 3. Create the app in Play Console
- App name `Bingo Draw`, default language English, **App**, **Free**.
- Package name is fixed by the first upload: `com.casperdik.bingodraw` (cannot change later).

### 4. App content (Policy → App content)
| Form | Answer |
|---|---|
| Privacy policy | `https://casperdik.github.io/bingo-draw/privacy.html` |
| Ads | No ads |
| App access | All functionality available without restrictions |
| Content rating (IARC) | Category "Game"/"Entertainment"; answer **No** to violence, sex, language, drugs; **gambling: No** – no real money, no prizes, no simulated gambling with currency. Expected rating: Everyone / PEGI 3 |
| Target audience | **13+** (choosing under-13 pulls the app into the stricter Families policy) |
| Data safety | **No data collected, no data shared** (sensors are used on-device only, nothing is stored off-device, no network) |
| Government app / Financial / Health | No |

### 5. Store listing + contact details
Copy text and graphics from `store/` (see `store/listing.md`). Play requires a **public contact email**
on the listing. Put the same address in `public/privacy.html` (replace `CONTACT_EMAIL_HERE`) and push.

### 6. Upload and test
1. Testing → **Closed testing** → create track → upload the signed `.aab` → add testers (email list or Google Group) → roll out.
2. Share the opt-in link with testers; keep the test running for the required period.
3. Apply for production access (Dashboard), then Production → create release with the same or a newer `.aab`.

### 7. Updates later
Push to `main` → download the new signed `.aab` → Production → Create new release → upload.
The version code increases automatically.

## Optional later
- Automate uploads (Play Developer API service account + `r0adkll/upload-google-play`).
- iPhone/App Store: the code already handles iOS motion permission; needs a Mac with Xcode
  and an Apple Developer account ($99/yr).
