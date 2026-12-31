# VEXOR

> **Zero-Crush Crowd Intelligence & Rapid Venue Response**  
> Dedicated **TypeScript + React 19 + Rust WebAssembly** command platform paired with a **100% Native Kotlin + Jetpack Compose + Rust NDK Android** application (zero WebView).

[![Version](https://img.shields.io/badge/Version-3.0.0-00F5D4.svg)](CHANGELOG.md)
[![Android](https://img.shields.io/badge/Android-Kotlin%20Compose%20%2B%20Rust%20NDK-30D158.svg)](android/)
[![Web](https://img.shields.io/badge/Web-TypeScript%205%20%2B%20React%2019%20%2B%20Rust%20WASM-0A84FF.svg)](src/)
[![License: MIT](https://img.shields.io/badge/License-MIT-white.svg)](LICENSE)

---

## Architecture

Vexor eliminates browser wrappers on mobile and unifies safety algorithms inside one shared zero-allocation **Rust core** (`core/vexor-core`):

| Layer | Technology Stack | Key Responsibilities |
|---|---|---|
| **Shared Native Core** | **Rust (`core/vexor-core`)** | Haversine geodesy, 1D Kalman GNSS multipath smoothing, Dijkstra corridor cost penalties, barometric elevation math, crowd-crush ETA forecasting, and Low/High-Freq RF state selection (`libvexor_core.so` JNI & `vexor_core.wasm`). |
| **Native Android App** | **Kotlin + Jetpack Compose (Material 3) + CameraX + ZXing + SQLite** | 100% native UI (zero `WebView`), live Compose `Canvas` tactical map, hardware `GnssStatus` satellite telemetry, `SensorManager` barometer/step/compass dead reckoning, `NfcAdapter` ISO-14443/NDEF scanner, CameraX QR decoder, BLE SOS beacons, and offline SQLite buffer. |
| **Web Command Twin** | **TypeScript 5 + React 19 + Vite + Rust WebAssembly** | Static edge SPA (`dist/` + `vexor_core.wasm`) deployable free to GitHub Pages & Cloudflare Pages for millions of concurrent users, with 60fps crowd flow canvas, Attendee Shield, Gate Scanner, and Command Operations Center. |

---

## Downloads & Live Deployments

- **Native Android APKs & Releases:** [GitHub Releases (`v3.0.0`)](https://github.com/caffeineinhaler/vexor/releases)
- **Live Web Command Platform:** [GitHub Pages Deployment](https://caffeineinhaler.github.io/vexor/)

---

## Local Development

### Web Platform (TypeScript + React + Rust Core)
```bash
npm install
npm run typecheck
npm test
npm run build
```

### Rust Core Verification
```bash
cargo test --manifest-path core/vexor-core/Cargo.toml
```

### Android Native App (Kotlin Compose + Rust NDK)
1. Compile Android NDK `.so` shared libraries (`arm64-v8a`, `armeabi-v7a`, `x86_64`) into `android/app/src/main/jniLibs/` (automated in [`.github/workflows/build-mobile.yml`](.github/workflows/build-mobile.yml)).
2. Open [`android/`](android/) in **Android Studio** or run:
```bash
gradle -p android assembleDebug assembleRelease
```

---

## License

Licensed under the [MIT License](LICENSE).
