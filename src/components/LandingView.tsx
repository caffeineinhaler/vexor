import { Activity, ArrowRight, Cpu, Download, Radio, ShieldCheck, Smartphone, Users, Zap } from 'lucide-react';
import { isWasmActive } from '../wasm/vexorWasm';
import type { ComputedContext } from '../state/VexorStore';
import type { AppState, UserRole } from '../types/vexor';
import { VenueFlowCanvas } from './VenueFlowCanvas';

interface LandingViewProps {
  state: AppState;
  ctx: ComputedContext;
  onEnterRole: (role: UserRole) => void;
  onMoveGps: (x: number, y: number) => void;
  onScenario: (scenario: AppState['scenario']) => void;
}

export function LandingView({ state, ctx, onEnterRole, onMoveGps, onScenario }: LandingViewProps) {
  const wasmLive = isWasmActive();

  return (
    <main id="main-content" className="landing-shell" tabIndex={-1}>
      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow-row">
            <span className="badge-glow">
              <Cpu size={14} aria-hidden="true" />
              {wasmLive ? 'Rust WebAssembly Active' : 'TypeScript + Rust Core Ready'}
            </span>
            <span className="badge-subtle">Android Native v{state.appVersion}</span>
          </div>

          <h1 className="hero-title">
            Zero-crush crowd flow, rebuilt from bare metal to browser.
          </h1>
          <p className="hero-lead">
            <strong>Vexor</strong> orchestrates venue entry, dynamic evacuation routing, and rapid responder dispatch using
            a <strong>TypeScript + React + Rust WebAssembly</strong> web command platform paired with a{' '}
            <strong>100% native Kotlin Jetpack Compose + Rust NDK</strong> Android app.
          </p>

          <div className="cta-cluster">
            <button type="button" className="btn-primary" onClick={() => onEnterRole('admin')}>
              <span>Launch Command Twin</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button type="button" className="btn-secondary" onClick={() => onEnterRole('user')}>
              <Users size={16} aria-hidden="true" />
              <span>Attendee Shield</span>
            </button>
            <button type="button" className="btn-secondary" onClick={() => onEnterRole('staff')}>
              <Radio size={16} aria-hidden="true" />
              <span>Gate &amp; RFID Scanner</span>
            </button>
            <a
              className="btn-ghost"
              href="https://github.com/caffeineinhaler/vexor/releases/latest"
              target="_blank"
              rel="noreferrer"
            >
              <Download size={16} aria-hidden="true" />
              <span>Android Kotlin APK</span>
            </a>
          </div>

          <dl className="hero-metrics">
            <div className="metric-box">
              <dt>Live Venue Headcount</dt>
              <dd className="mono">{ctx.totalInside.toLocaleString()}</dd>
            </div>
            <div className="metric-box">
              <dt>Adaptive Radio State</dt>
              <dd>{ctx.radioProfile.label}</dd>
            </div>
            <div className="metric-box">
              <dt>Closest Unblocked Exit</dt>
              <dd>{ctx.nearestExit ? `${ctx.nearestExit.distanceMeters} m` : 'Open'}</dd>
            </div>
          </dl>
        </div>

        <div className="hero-preview-card">
          <div className="preview-toolbar">
            <span className="preview-label">
              <Activity size={15} aria-hidden="true" />
              <span>Live Corridor Particle Engine — Click anywhere to move GPS</span>
            </span>
            <div className="scenario-pills" role="group" aria-label="Simulate venue scenario">
              {(['normal', 'surge', 'evacuation'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`chip-btn ${state.scenario === key ? 'is-active' : ''}`}
                  onClick={() => onScenario(key)}
                >
                  {key === 'normal' ? 'Normal' : key === 'surge' ? 'Stage Surge' : 'Evacuation'}
                </button>
              ))}
            </div>
          </div>
          <VenueFlowCanvas state={state} ctx={ctx} compact interactive onMoveGps={onMoveGps} />
        </div>
      </section>

      <section className="feature-bento" aria-label="Vexor platform pillars">
        <article className="bento-card">
          <div className="bento-icon">
            <Smartphone size={20} aria-hidden="true" />
          </div>
          <h2>100% Native Android (Zero WebView)</h2>
          <p>
            Written from scratch in Kotlin + Jetpack Compose Material 3 with CameraX + ZXing QR decoding, hardware
            NFC (`NfcAdapter`), L1+L5 GNSS satellite telemetry, barometric step dead-reckoning, and Rust JNI `.so`.
          </p>
        </article>

        <article className="bento-card">
          <div className="bento-icon">
            <Zap size={20} aria-hidden="true" />
          </div>
          <h2>Adaptive Low/High-Freq Radio FSM</h2>
          <p>
            Preserves battery in calm crowds (20s GPS cadence, passive BLE, on-demand NFC) and automatically shifts
            to 1Hz tactical GNSS, UHF 860–960MHz portal sweeps, WakeLock, and P2P mesh on surges or SOS.
          </p>
        </article>

        <article className="bento-card">
          <div className="bento-icon">
            <ShieldCheck size={20} aria-hidden="true" />
          </div>
          <h2>Shared Rust Core Across Platforms</h2>
          <p>
            The exact same Rust algorithms in `core/vexor-core` run in Android via NDK JNI and in the browser via
            WebAssembly — ensuring identical Haversine geodesy, Kalman GNSS smoothing, and crush ETA forecasts.
          </p>
        </article>
      </section>
    </main>
  );
}
