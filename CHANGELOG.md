# Changelog

All notable changes to **Vexor** follow [Semantic Versioning](https://semver.org/).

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
