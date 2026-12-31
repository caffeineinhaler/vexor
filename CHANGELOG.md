# Changelog

All notable changes to **Vexor** follow [Semantic Versioning](https://semver.org/).

## [3.0.0] - 2026-12-31

### Breaking / Major Architecture Upgrade
- **100% Native Android App (`android/`) — Zero WebView**: Removed WebView wrappers completely and rebuilt the Android application in **Kotlin + Jetpack Compose (Material 3)** featuring:
  - Native Compose `Canvas` tactical venue map with animated Dijkstra evacuation vectors, thermal crowd saturation halos, and compass heading beams.
  - Real `LocationManager` + `GnssStatus` satellite tracking (`used/visible`, L1/L5 carrier band detection) + Kalman GNSS filtering via Rust JNI.
  - Real hardware `SensorManager` barometer altitude, step detector pedometer, and magnetometer azimuth indoor dead-reckoning.
  - Native `CameraX` + `ZXing` live QR wristband scanner, `NfcAdapter.enableReaderMode` ISO-14443/NDEF reader, USB/BT HID scanner capture, and `UHF 860–960MHz` portal sweep mode.
  - Native Android `SQLiteOpenHelper` offline scan queue, BLE SOS advertising relay, emergency `VibrationEffect` haptics, and `ACTION_SEND` CSV audit export.
- **Website Migrated to TypeScript 5 + React 19 + Rust WebAssembly (`src/`, `core/vexor-core`)**: Strict TypeScript static types, React 19 UI, animated 60fps Canvas corridor particle simulator, accessible `<dialog>` modals, responsive container-query tables, light/dark color schemes, and `core/vexor-core` compiled to `vexor_core.wasm`.
- **Removed iOS Target**: Removed `ios/` project and macOS iOS CI job to focus dedicated engineering velocity on Web and Native Android.

## [2.2.0] - 2026-12-31

### Added & Verified
- **Offline Native Mobile Web Bundles (`android/app/src/main/assets/www/`, `ios/Vexor/www/`)**: Bundled compiled Vexor web engine directly inside both native Android APK (`https://app.vexor.local/` via `WebViewClient.shouldInterceptRequest`) and native iOS `.app`/`.ipa` (`vexor://localhost/` via `WKURLSchemeHandler`) for 100% zero-cell venue startup, with live toggle to remote Cloudflare/GitHub Pages endpoints.
- **Rust NDK & Core FFI Integration**: Compiled `core/vexor-core` JNI shared libraries (`arm64-v8a`, `armeabi-v7a`, `x86_64`) into Android APKs (`VexorNativeCore.java`) and static ARM64 binary (`libvexor_core.a`) into iOS (`VexorCoreBridge.swift`), verified in GitHub Actions CI.
- **Native Hardware Bridge Upgrades**: Added Android `NfcAdapter.enableReaderMode`, runtime `LocationManager` coordinate injection (`__vexorNativeGps`), multi-density Android launcher icons (`mdpi`–`xxxhdpi`), iOS `AppIcon-1024`, shared Xcode scheme (`Vexor.xcscheme`), and `Combine` bindings across `LocationService`, `NfcService`, and `MeshRelayService`.
- **Automated APK & IPA CI/CD (`.github/workflows/build-mobile.yml`)**: Compiles Rust native binaries and packages `Vexor-android-debug.apk`, `Vexor-android-release-unsigned.apk`, and unsigned `Vexor-ios-unsigned.ipa` with automated GitHub Release attachment on tags.

## [2.1.0] - 2026-12-31

### Added
- **Rust Cross-Platform Core (`core/vexor-core`)**: Zero-GC, C-ABI FFI core implementing Haversine geodesy, adaptive RF/GPS power state machine, and crowd-crush forecasting for Android, iOS, and Wasm targets.
- **Adaptive Low-Frequency / High-Frequency Engine (`src/engines/powerMode.js`)**: Automatically shifts between battery-saving Low-Freq Eco (20s GPS, passive BLE + on-demand 125kHz/13.56MHz RFID) and High-Freq Tactical (1Hz multi-band GNSS, UHF 860-960MHz RAIN RFID, UWB 6.5GHz, WakeLock, haptics) on surges or SOS.
- **Zero-Cell Mesh Relay & Dead-Reckoning (`src/engines/mesh.js`)**: Peer-to-peer SOS hop relay (`BroadcastChannel` + native Android Nearby / iOS MultipeerConnectivity hooks) and indoor step/heading fallback.
- **UHF RAIN RFID Portal Burst (`evaluateUhfPortalBurst`)**: Simultaneous multi-tag gate sweep mode in the Gate Terminal.
- **Native iOS SwiftUI App (`ios/`)**: Full `Vexor.xcodeproj` + SwiftPM package with `LocationService` (`CoreLocation`), `NfcService` (`CoreNFC`), `MeshRelayService` (`MultipeerConnectivity`), and `WebBridgeView`.
- **Android Native Bridge (`android/`)**: Added `VexorNativeBridge` (`@JavascriptInterface`) and adaptive `LocationManager` frequency scheduling (`versionCode 2`, `versionName 2.1.0`).
- **Version Control & CI/CD**: Added `VERSION`, `CHANGELOG.md`, synchronized semantic versions across Web/Rust/Android/iOS, and automated Rust + Vite + Vitest CI checks.

## [2.0.0] - 2026-12-31

### Added
- Full rebrand to **Vexor** with custom obsidian-cyan-violet geometric prism logo and adaptive Android icon.
- Real GPS projection, geofencing, weighted Dijkstra evacuation routing, multi-modal RFID/NFC/QR gate scanner, Crowd Crush early-warning predictor, and Cloudflare Pages edge hosting configuration.

## [1.0.0] - 2026-11-18

### Added
- Initial venue safety interface prototype and Android WebView wrapper extraction.
