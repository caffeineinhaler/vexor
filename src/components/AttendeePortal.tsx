import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, BatteryCharging, Compass, Footprints, HeartPulse, MapPin, Navigation, Radio, Shield } from 'lucide-react';
import type { ComputedContext } from '../state/VexorStore';
import { vexorStore } from '../state/useVexorStore';
import type { AppState, ManualPowerMode } from '../types/vexor';
import { VenueFlowCanvas } from './VenueFlowCanvas';

interface AttendeePortalProps {
  state: AppState;
  ctx: ComputedContext;
  gpsActive: boolean;
  onToggleLiveGps: () => void;
  onOpenReportDialog: () => void;
}

export function AttendeePortal({ state, ctx, gpsActive, onToggleLiveGps, onOpenReportDialog }: AttendeePortalProps) {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(`${state.user.rfid}|${state.user.tier}|${state.user.nfcUid}`, {
      width: 200,
      margin: 1,
      color: { dark: '#0A0E17', light: '#FFFFFF' }
    })
      .then((url) => {
        if (mounted) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [state.user.rfid, state.user.tier, state.user.nfcUid]);

  const route = ctx.route;

  return (
    <div className="portal-grid">
      <div className="portal-main-col">
        <section className="glass-panel hero-sos-bar">
          <div>
            <span className="status-eyebrow">
              <MapPin size={14} aria-hidden="true" />
              {ctx.zoneMatch.zone ? `${ctx.zoneMatch.zone.name} (${ctx.zoneMatch.zone.density}% density)` : 'Venue Perimeter'}
            </span>
            <h2>Attendee Safety Shield</h2>
            <p className="muted">{state.gps.status}</p>
          </div>
          <div className="sos-action-group">
            <button
              type="button"
              className={`btn-sos ${state.sosActive ? 'is-triggered' : ''}`}
              onClick={() => vexorStore.triggerSOS()}
            >
              <AlertTriangle size={18} aria-hidden="true" />
              <span>{state.sosActive ? 'SOS Beacon Active (1Hz)' : 'Trigger GPS SOS'}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={onOpenReportDialog}>
              Report Hazard
            </button>
          </div>
        </section>

        <section className="glass-panel">
          <div className="panel-head">
            <div>
              <h3>Live Congestion-Aware Routing</h3>
              <p className="muted">Tap anywhere on the tactical map to relocate or follow the green evacuation path.</p>
            </div>
            <div className="toolbar">
              <button
                type="button"
                className={`chip-btn ${gpsActive ? 'is-active' : ''}`}
                onClick={onToggleLiveGps}
              >
                <Navigation size={14} aria-hidden="true" />
                <span>{gpsActive ? 'Stop Device GPS' : 'Use Device GPS'}</span>
              </button>
              <button
                type="button"
                className={`chip-btn ${state.gps.routeGoal === 'exit' ? 'is-active' : ''}`}
                onClick={() => vexorStore.setRouteGoal('exit')}
              >
                Nearest Exit
              </button>
              <button
                type="button"
                className={`chip-btn ${state.gps.routeGoal === 'medical' ? 'is-active' : ''}`}
                onClick={() => vexorStore.setRouteGoal('medical')}
              >
                <HeartPulse size={14} aria-hidden="true" />
                <span>Medical Post</span>
              </button>
              <button
                type="button"
                className={`chip-btn ${state.gps.avoidCrowds ? 'is-active' : ''}`}
                onClick={() => vexorStore.setRouteGoal(state.gps.routeGoal, !state.gps.avoidCrowds)}
              >
                Avoid Surges
              </button>
            </div>
          </div>

          <VenueFlowCanvas
            state={state}
            ctx={ctx}
            onMoveGps={(x, y) => vexorStore.setSimulatedGpsXY(x, y)}
            onSelectZone={(id) => vexorStore.selectZone(id)}
          />

          {route && (
            <div className="route-summary-bar">
              <div>
                <strong>Destination:</strong> {route.targetNode.label} ({route.distanceMeters} m · ETA {route.etaLabel})
              </div>
              <div className="route-steps-row">
                {route.steps.map((s) => (
                  <span key={s.step} className="step-pill">
                    {s.step}. {s.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="glass-panel">
          <div className="panel-head">
            <div>
              <h3>Indoor Dead-Reckoning &amp; P2P Mesh Relay</h3>
              <p className="muted">Step-vector navigation &amp; offline SOS relay when stadium concrete blocks satellite lock.</p>
            </div>
          </div>
          <div className="toolbar">
            {[0, 90, 180, 270].map((deg) => (
              <button
                key={deg}
                type="button"
                className="btn-secondary"
                onClick={() => vexorStore.stepDeadReckoning(deg)}
              >
                <Footprints size={14} aria-hidden="true" />
                <span>Step {deg === 0 ? 'North (0°)' : deg === 90 ? 'East (90°)' : deg === 180 ? 'South (180°)' : 'West (270°)'}</span>
              </button>
            ))}
            <button type="button" className="btn-secondary" onClick={() => vexorStore.relayMeshEmergency()}>
              <Radio size={14} aria-hidden="true" />
              <span>Broadcast Mesh SOS</span>
            </button>
          </div>
        </section>
      </div>

      <aside className="portal-side-col" aria-label="Attendee digital pass and adaptive radio telemetry">
        <section className="glass-panel pass-card">
          <div className="pass-header">
            <Shield size={18} aria-hidden="true" />
            <span>Digital Wristband Pass</span>
            <span className="tier-pill">{state.user.tier}</span>
          </div>
          {qrUrl && (
            <div className="qr-frame">
              <img src={qrUrl} alt={`QR credential for ${state.user.rfid}`} width={164} height={164} />
            </div>
          )}
          <dl className="pass-meta">
            <div>
              <dt>Attendee</dt>
              <dd>{state.user.name}</dd>
            </div>
            <div>
              <dt>RFID Tag</dt>
              <dd className="mono">{state.user.rfid}</dd>
            </div>
            <div className="pass-span-full">
              <dt>NFC UID</dt>
              <dd className="mono">{state.user.nfcUid}</dd>
            </div>
            <div>
              <dt>Section</dt>
              <dd>{state.user.seat}</dd>
            </div>
          </dl>
        </section>

        <section className="glass-panel">
          <div className="panel-head-tight">
            <h3>
              <BatteryCharging size={16} aria-hidden="true" /> Adaptive RF Scheduler
            </h3>
            <span className="mono">{state.battery.pct}%</span>
          </div>
          <p className="muted small">{ctx.radioProfile.rfBand}</p>
          <div className="toolbar" role="group" aria-label="Radio power mode">
            {(['auto', 'low', 'high'] as ManualPowerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip-btn ${state.manualPowerMode === m ? 'is-active' : ''}`}
                onClick={() => vexorStore.setManualPowerMode(m)}
              >
                {m === 'auto' ? 'Auto Smart' : m === 'low' ? 'Low-Freq Eco' : 'High-Freq Tactical'}
              </button>
            ))}
          </div>
          <dl className="compact-kv">
            <div>
              <dt>GPS Cadence</dt>
              <dd className="mono">{ctx.radioProfile.gpsIntervalMs / 1000}s</dd>
            </div>
            <div>
              <dt>BLE Duty</dt>
              <dd className="mono">{ctx.radioProfile.bleDutyPct}%</dd>
            </div>
            <div>
              <dt>Estimated Drain</dt>
              <dd className="mono">{ctx.radioProfile.estimatedDrain}</dd>
            </div>
          </dl>
        </section>

        <section className="glass-panel">
          <div className="panel-head-tight">
            <h3>
              <Compass size={16} aria-hidden="true" /> Safety Broadcasts
            </h3>
            <button type="button" className="link-btn" onClick={() => vexorStore.ackAllAlerts()}>
              Ack All
            </button>
          </div>
          <ul className="compact-list">
            {state.alerts.slice(0, 4).map((a) => (
              <li key={a.id} className={`alert-item sev-${a.severity}`}>
                <div className="alert-top">
                  <strong>{a.title}</strong>
                  <span className="mono">{a.time}</span>
                </div>
                <p>{a.message}</p>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
