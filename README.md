# AdShield for Android (APK)

Android Chrome can't run extensions, so this is a small browser app (WebView) that carries
the extension's blocking engine: the same EasyList/EasyPrivacy/uBlock rules, pop-up and
click-hijack guards, in-player ad skipper and YouTube engine.

## Build the APK (no Android Studio needed)
1. Create a GitHub repo and upload the contents of this `android` folder (keep `.github`).
2. Open the repo's **Actions** tab, run **Build APK**, then download the `AdShield-apk` artifact.
3. Unzip, copy `app-debug.apk` to your phone, open it (allow "install unknown apps").

## Or build locally
Open this folder in Android Studio and press Run, or: `gradle assembleDebug`.

## Update the filter lists
From the parent folder: `python3 tools/build_filters.py --download && python3 tools/make_android.py`
