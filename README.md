<div align="center">

<img src="public/icon.svg" width="96" height="96" alt="Vexor Logo" />

# Vexor

### High-Density Venue Entry, Exit & Emergency Response OS (GPS + RFID + Mesh)

[![Version](https://img.shields.io/badge/Version-2.2.0-00F5D4.svg)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Rust Core](https://img.shields.io/badge/Core-Rust%20Zero--GC-DEA584.svg)](core/vexor-core/)
[![Tests: Vitest + Cargo](https://img.shields.io/badge/Tests-26%20Passing-30D158.svg)](tests/)
[![Hosting: Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages%20Free-F38020.svg)](wrangler.toml)
[![Platforms: Web · Android · iOS](https://img.shields.io/badge/Platforms-Web%20%7C%20Android%20%7C%20iOS-8B5CF6.svg)](ios/)

</div>

---

## Optimal Architecture & Language Choice (Battery + RF + Resilience)

Running continuous GPS + Bluetooth + RFID scanning at massive events will drain attendee batteries quickly in pure interpreted JS. **Vexor v2.2.0** combines a **Rust native core** (`core/vexor-core`) with **Native Android (Java/Kotlin)**, **Native iOS (Swift/SwiftUI)**, and an **Edge-cached PWA shell**:

| Layer | Language / Technology | Why It Wins |
| :--- | :--- | :--- |
| **Shared Telemetry & RF Core** | **Rust (`core/vexor-core`, C-ABI FFI)** | Zero garbage-collection pauses, minimal CPU wake time, memory-safe geodesy & power state machine |
| **iOS Mobile App** | **Swift / SwiftUI (`ios/`)** | Direct `CoreLocation` adaptive accuracy, `CoreNFC` (`13.56MHz`), `MultipeerConnectivity` peer mesh |
| **Android Mobile App** | **Java / Android SDK (`android/`)** | Direct `LocationManager` adaptive intervals, `VexorNativeBridge`, `NFC`, `CAMERA`, hardware GPS |
| **Edge Web & PWA** | **Vite ES Modules + Service Worker** | 0ms edge CDN response on **Cloudflare Pages** (free unlimited bandwidth), offline stadium cache |

---

## Adaptive Low-Frequency & High-Frequency Engine

| Situation | Mode | GNSS / Location | RF / Sensor Stack |
| :--- | :--- | :--- | :--- |
| **Calm / Low Battery (<20%)** | **Low-Freq Eco** | 20s interval / 25–100m filter | `LF 125kHz` / `HF 13.56MHz` tap-on-demand + `BLE 10%` passive beacon |
| **Watch Zone (65–84%)** | **Balanced Ops** | 5s interval / 8m filter | `HF 13.56MHz NFC` + `BLE 5.3 (35%)` + Mesh Relay ready |
| **Surge (85%+) / Emergency SOS** | **High-Freq Tactical** | **1 Hz** L1+L5 GNSS + Dead-Reckoning | `UHF 860–960MHz RAIN` bursts + `UWB 6.5GHz` ranging + WakeLock + Mesh |

### "If Everything Goes Down" Resilience Stack
1. **Zero-Cell Mesh Relay:** `BroadcastChannel` + iOS `MultipeerConnectivity` + Android Nearby/BLE hooks relay deduplicated SOS packets (TTL 5 hops) phone-to-phone when stadium cell towers congest.
2. **Inertial Dead-Reckoning Fallback:** Estimates indoor heading/step movement (`computeDeadReckoningDelta`) when concrete roofs block satellite GPS.
3. **Offline Edge Gate Cache:** Gate terminals verify RFID wristbands locally and buffer scan ledgers until network uplink returns.

---

## Competitive Feature Matrix (Blended + Novel)

| Capability | Industry Inspiration | Vexor Implementation |
| :--- | :--- | :--- |
| **Multi-Band RFID & UHF Gate Burst** | Intellitix | Web NFC (`13.56MHz`), USB/BT HID wedge, Camera QR (`jsQR`), and **UHF 860–960MHz portal burst sweeps** |
| **Anti-Passback & Tiering** | Enterprise Access Systems | Duplicate entry blocking (`PASSBACK_DUPLICATE`), VIP tier enforcement, instant lost-band revocation |
| **Live GPS & Safe Evacuation** | Crowd Connected / OnePlan | WGS84 geodesy, geofencing, and **congestion-weighted Dijkstra** avoiding >85% surge zones |
| **One-Tap SOS & Proximity Dispatch** | CriticalArc SafeZone / Halo | Attaches GPS + RFID medical/ICE data, triggers haptics & WakeLock, dispatches nearest unit by meters |
| **Crush Early-Warning Forecast** | *Vexor Innovation* | Fruin `people/m²` pressure + net inflow rate predicts **minutes until critical threshold** |

---

## Version Control & CI/CD

- **Semantic Versioning:** Tracked in [`VERSION`](VERSION) and [`CHANGELOG.md`](CHANGELOG.md), synchronized across [`package.json`](package.json), [`Cargo.toml`](core/vexor-core/Cargo.toml), [`android/app/build.gradle`](android/app/build.gradle), [`ios/Vexor/Info.plist`](ios/Vexor/Info.plist), and [`public/sw.js`](public/sw.js).
- **Automated CI:** [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) runs `cargo test`, `npm test`, `npm run build`, and deploys `dist/` to GitHub Pages on pushes/tags.

---

## Quick Start & Free Deployment

```bash
# Run Rust native core tests (5 tests)
cargo test --manifest-path core/vexor-core/Cargo.toml

# Run Web/Engine Vitest suite (21 tests)
npm test

# Build zero-server static production bundle (outputs dist/)
npm run build

# Deploy FREE with unlimited static bandwidth on Cloudflare Pages
npx wrangler pages deploy dist --project-name=vexor-web
```

- **Android Project:** Open [`android/`](android/) in Android Studio (applicationId `com.vexor.app`, `versionName "2.2.0"`).
- **iOS Project:** Open [`ios/Vexor.xcodeproj`](ios/Vexor.xcodeproj) in Xcode on macOS (bundle ID `com.vexor.app`, iOS 16+, Swift 5.9).

---

## License

Released under the [MIT License](LICENSE).
