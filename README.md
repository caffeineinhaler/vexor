<div align="center">

# SafeFlow

### High-Density Venue Entry, Exit & Emergency Response OS (GPS + RFID)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Build: Vite](https://img.shields.io/badge/Build-Vite%208-646CFF.svg)](vite.config.js)
[![Tests: Vitest](https://img.shields.io/badge/Tests-Vitest%2015%2F15%20Passing-30D158.svg)](tests/)
[![Hosting: Cloudflare Pages](https://img.shields.io/badge/Deploy-Cloudflare%20Pages%20Free-F38020.svg)](wrangler.toml)
[![Offline: PWA Ready](https://img.shields.io/badge/Offline-Service%20Worker-0071E3.svg)](public/sw.js)
[![Mobile: Android WebView](https://img.shields.io/badge/Android-SDK%20Wrapper-3DDC84.svg)](android/)

</div>

---

## Problem Statement

High-density live events (stadium concerts, music festivals, sporting arenas, transit hubs) face three critical failure modes when crowd sizes scale:

1. **Entry Bottlenecks & Ticket Fraud:** Slow manual checks create dangerous outside perimeter queues, while cloned passes bypass static scanning.
2. **Exit Crush Risks:** Static exit signage sends crowds blindly into congested corridors or active incident zones.
3. **Delayed Emergency Response:** During medical emergencies or crowd surges, cell towers congest, responders lack exact meter-level location context, and command rooms lack early-warning density forecasts.

**SafeFlow** solves all three by combining **real-time GPS geofencing & congestion-aware Dijkstra routing** with **multi-modal RFID/NFC/QR gate access control** inside a crash-resilient, edge-hosted web platform and companion Android wrapper.

---

## Competitive Feature Matrix (Blended + Novel Capabilities)

| Capability | Industry Inspiration | SafeFlow Implementation |
| :--- | :--- | :--- |
| **RFID Gate Control & Tiering** | Intellitix | Multi-modal gate terminal supporting **Web NFC (`NDEFReader`)**, **USB/Bluetooth HID keyboard-wedge RFID**, **Camera QR (`BarcodeDetector` + `jsQR`)**, VIP tier enforcement, and instant wristband revocation |
| **Anti-Passback & Reconciliation** | Enterprise Access Systems | Blocks duplicate entry scans without prior exit (`PASSBACK_DUPLICATE`) with supervisor override & live net inside headcount |
| **Live GPS & Geofencing** | Crowd Connected / CriticalArc | Real `navigator.geolocation.watchPosition` WGS84 projection onto any calibrated venue footprint with Haversine meter distance & walking ETA |
| **One-Tap SOS & Proximity Dispatch** | CriticalArc SafeZone | Attaches GPS coordinates + accuracy + RFID ICE/medical metadata and auto-matches closest available responder by meter distance |
| **Spatial Venue Digital Twin** | OnePlan | High-DPI vector blueprint showing live zone halos, gate status (`Open` / `Hold` / `Closed`), responders, incidents, and interactive GPS testing |
| **Incident Triage & Audit Pack** | Halo Solutions | Structured `Triage → Assigned → Responding → Monitoring → Closed` workflow with SLA timers and 1-click JSON/CSV compliance export |
| **Crush Early-Warning Forecast** | *SafeFlow Innovation* | Calculates Fruin density (`people/m²`) + net inflow rate (`inflow - outflow/min`) to predict **minutes until critical threshold** before crush conditions occur |
| **Weighted Safe Evacuation Graph** | *SafeFlow Innovation* | Dynamic Dijkstra pathfinder automatically routes guests *around* >85% surge zones and critical hazards to the safest open Exit, Medical Post, or Hydration point |
| **Offline-Resilient Stadium Mode** | *SafeFlow Innovation* | Service Worker (`sw.js`) caches the app shell locally; Gate Terminal buffers scans offline and reconciles when uplink returns |

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["Edge-Cached Web App & Android WebView"]
    UI["Three Role Portals\n(Attendee · Gate Staff · Command)"]
    GPS["GPS Engine\n(WGS84 -> Venue XY · Haversine · Geofence)"]
    ROUTE["Safe Router\n(Congestion-Weighted Dijkstra)"]
    RFID["RFID / NFC Engine\n(Web NFC · HID Wedge · jsQR · Anti-Passback)"]
    TELEM["Crush Predictor & Audit\n(ppl/m² · Forecast ETA · CSV/JSON)"]
    STORE["Crash-Safe Store + SW\n(Schema Recovery · Offline Queue)"]
  end

  UI --> GPS & ROUTE & RFID & TELEM
  GPS --> ROUTE
  GPS & ROUTE & RFID & TELEM --> STORE
```

---

## Quick Start (Local Development & Testing)

```bash
# 1. Install dependencies
npm install

# 2. Run automated unit & resilience tests (15/15)
npm test

# 3. Start local dev server
npm run dev

# 4. Build zero-server static production bundle (outputs dist/)
npm run build
```

---

## Free, High-Scale Deployment (Millions of Users, $0 Origin Cost)

Unlike container-based trial tiers that sleep, throttle, or hit RAM limits under viral traffic spikes, SafeFlow compiles to a **pure static edge bundle (`dist/`)** with an offline **Service Worker (`public/sw.js`)** and strict security/caching headers (`public/_headers`).

### Option A: Cloudflare Pages (Recommended — Free & Unlimited Static Bandwidth)

- **Free Tier Limits:** **Unlimited bandwidth & unlimited static requests**, global 300+ edge PoPs, commercial use permitted, zero cold starts or origin crashes.
- **Deploy via CLI:**
  ```bash
  npm run build
  npx wrangler pages deploy dist --project-name=safeflow-web
  ```
- **Or connect GitHub directly in Cloudflare Dashboard:**
  - **Build command:** `npm run build`
  - **Build output directory:** `dist`

### Option B: GitHub Pages (Included CI Workflow)

A ready-to-use GitHub Actions workflow is included at [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). Enable **Settings → Pages → Source: GitHub Actions** in your repository to deploy automatically on every push to `main`.

---

## Android Companion App

The extracted & upgraded Android wrapper lives under [`android/`](android/). It includes:
- Fullscreen immersive `WebView` (`MainActivity.java`) with `ACCESS_FINE_LOCATION`, `CAMERA`, and `NFC` permissions wired for live GPS and QR/NFC scanning.
- Editable deployment URL setup dialog (`DEFAULT_URL = "https://safeflow-web.pages.dev"`) so you can point the APK to your Cloudflare Pages URL without recompiling.

---

## Repository Structure

```text
├── .github/workflows/deploy-pages.yml   # GitHub Pages automated CI/CD
├── android/                             # Android Studio / Gradle WebView project
├── public/
│   ├── _headers                         # Cloudflare CSP, HSTS-ready & immutable cache headers
│   ├── _redirects                       # SPA fallback routing
│   ├── icon.svg                         # Adaptive vector app mark
│   ├── manifest.webmanifest             # PWA installability manifest
│   ├── sw.js                            # Offline-first stadium Service Worker
│   └── theme-init.js                    # Zero-FOUC system/light/dark bootstrap
├── src/
│   ├── engines/
│   │   ├── gps.js                       # WGS84 projection, Haversine, geofencing, live GPS watcher
│   │   ├── rfid.js                      # Web NFC, HID keyboard wedge, jsQR/BarcodeDetector, anti-passback
│   │   ├── routing.js                   # Weighted Dijkstra congestion-aware safe evacuation solver
│   │   ├── store.js                     # Crash-safe reactive state store & scenario presets
│   │   └── telemetry.js                 # Crowd crush forecasting & JSON/CSV compliance exports
│   ├── styles/main.css                  # Apple-inspired light/dark CSS architecture
│   ├── ui/                              # Landing, Attendee, Gate Staff, Command, Digital Twin & Dialogs
│   └── main.js                          # App entrypoint, delegated router & error boundary
├── tests/                               # Vitest test suite (GPS, routing, RFID, store recovery)
├── index.html                           # Semantic HTML5 shell
├── package.json                         # Dependencies & npm scripts
├── vite.config.js                       # Vite 8 build & Vitest configuration
├── wrangler.toml                        # Cloudflare Pages configuration
├── LICENSE                              # MIT License
└── README.md
```

---

## Modern / Gen Z Brand Name Concepts

If you decide to rebrand **SafeFlow** for launch, hackathon pitches, or commercial rollout:

| Name | Vibe / Hook | Positioning |
| :--- | :--- | :--- |
| **Vexor** | Sharp, kinetic, futuristic | *"Zero bottlenecks. Instant response."* |
| **PulseGrid** | Live crowd telemetry & spatial intelligence | Real-time venue heartbeat & RFID pulse |
| **GateZero** | Frictionless entry & zero-crush exits | Anti-queue RFID gates + AI egress |
| **FlowState** | Smooth Gen Z wellness/kinetic energy | Keeping 100k+ crowds moving effortlessly |
| **Kinetix** | High-energy motion & crowd physics | Crowd-crush prevention & GPS wayfinding |
| **BeaconX** | Modern safety & emergency clarity | Tap-in wristband + instant GPS rescue |

---

## Third-Party Open Source Libraries

- [Lucide](https://lucide.dev/) (ISC) — Crisp vector iconography
- [node-qrcode](https://github.com/soldair/node-qrcode) (MIT) — Offline SVG QR pass generation
- [jsQR](https://github.com/cozmo/jsQR) (Apache-2.0) — Cross-browser camera QR decoding
- [Vite](https://vitejs.dev/) & [Vitest](https://vitest.dev/) (MIT) — Build tooling and testing

---

## License

Released under the [MIT License](LICENSE).
