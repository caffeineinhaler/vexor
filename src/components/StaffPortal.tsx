import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Nfc, Radio, RefreshCw, ScanLine, ShieldAlert, UserPlus, WifiOff, Zap } from 'lucide-react';
import { createHidScannerListener, getScannerCapabilities, startCameraQrScanner, startWebNfcScan } from '../engines/rfid';
import { vexorStore } from '../state/useVexorStore';
import type { AppState } from '../types/vexor';

interface StaffPortalProps {
  state: AppState;
  onOpenIssueBand: () => void;
  onOpenIncidentDialog: () => void;
}

export function StaffPortal({ state, onOpenIssueBand, onOpenIncidentDialog }: StaffPortalProps) {
  const [manualTag, setManualTag] = useState('VX-2026-176');
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nfcStopRef = useRef<(() => void) | null>(null);
  const camStopRef = useRef<(() => void) | null>(null);

  const gateSelectId = useId();
  const tagInputId = useId();
  const scanCaptionId = useId();

  const caps = getScannerCapabilities();

  useEffect(() => {
    const stopHid = createHidScannerListener((code) => {
      vexorStore.processGateScan(code);
    });
    return () => {
      stopHid();
      nfcStopRef.current?.();
      camStopRef.current?.();
    };
  }, []);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    vexorStore.processGateScan(manualTag);
  };

  const toggleWebNfc = async () => {
    if (state.rfidSession.nfcActive) {
      nfcStopRef.current?.();
      nfcStopRef.current = null;
      vexorStore.setRfidSession({ nfcActive: false, nfcStatus: 'NFC scanner stopped.' });
      return;
    }
    const stop = await startWebNfcScan(
      (tag) => vexorStore.processGateScan(tag),
      (status) => vexorStore.setRfidSession({ nfcActive: status.active, nfcStatus: status.message })
    );
    nfcStopRef.current = stop;
  };

  const toggleCamera = async () => {
    if (cameraOpen) {
      camStopRef.current?.();
      camStopRef.current = null;
      setCameraOpen(false);
      return;
    }
    setCameraOpen(true);
    requestAnimationFrame(async () => {
      if (!videoRef.current || !canvasRef.current) return;
      const stop = await startCameraQrScanner(
        videoRef.current,
        canvasRef.current,
        (code) => {
          vexorStore.processGateScan(code.split('|')[0]);
          camStopRef.current?.();
          camStopRef.current = null;
          setCameraOpen(false);
        },
        (err) => {
          vexorStore.setRfidSession({ nfcStatus: err });
          setCameraOpen(false);
        }
      );
      camStopRef.current = stop;
    });
  };

  const lastResult = state.rfidSession.lastScanResult;

  return (
    <div className="portal-grid">
      <div className="portal-main-col">
        <section className="glass-panel">
          <div className="panel-head">
            <div>
              <span className="status-eyebrow">
                <ScanLine size={14} aria-hidden="true" /> Gate &amp; Field RFID Terminal
              </span>
              <h2>Multi-Modal Access Control</h2>
              <p className="muted">{state.rfidSession.nfcStatus}</p>
            </div>
            <div className="toolbar">
              <button type="button" className="btn-secondary" onClick={onOpenIssueBand}>
                <UserPlus size={15} aria-hidden="true" />
                <span>Issue Wristband</span>
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenIncidentDialog}>
                <ShieldAlert size={15} aria-hidden="true" />
                <span>Log Field Incident</span>
              </button>
            </div>
          </div>

          <div className="form-row">
            <div className="field-group">
              <label htmlFor={gateSelectId}>Active Gate Portal</label>
              <select
                id={gateSelectId}
                value={state.rfidSession.activeGateId}
                onChange={(e) => vexorStore.setRfidSession({ activeGateId: e.target.value })}
              >
                {state.gates.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.state} · {g.requiredTier})
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <span className="field-label">Direction</span>
              <div className="toolbar">
                <button
                  type="button"
                  className={`chip-btn ${state.rfidSession.direction === 'entry' ? 'is-active' : ''}`}
                  onClick={() => vexorStore.setRfidSession({ direction: 'entry' })}
                >
                  Entry Check-In
                </button>
                <button
                  type="button"
                  className={`chip-btn ${state.rfidSession.direction === 'exit' ? 'is-active' : ''}`}
                  onClick={() => vexorStore.setRfidSession({ direction: 'exit' })}
                >
                  Exit Check-Out
                </button>
              </div>
            </div>
          </div>

          <form onSubmit={handleScanSubmit} className="scan-form">
            <div className="field-group grow">
              <label htmlFor={tagInputId}>Wristband RFID / NFC UID / HID Wedge Capture</label>
              <input
                id={tagInputId}
                type="text"
                data-rfid-capture="true"
                value={manualTag}
                onChange={(e) => setManualTag(e.target.value)}
                placeholder="VX-2026-041"
              />
            </div>
            <button type="submit" className="btn-primary">
              Verify &amp; Scan
            </button>
          </form>

          <div className="toolbar preset-row" role="group" aria-label="Quick test wristband tags and hardware modes">
            {[
              { tag: 'VX-2026-014', label: 'Kavya (Duplicate)' },
              { tag: 'VX-2026-176', label: 'Ishaan (Exited -> Re-enter)' },
              { tag: 'VX-2026-109', label: 'Sneha (Medical Note)' },
              { tag: 'VX-2026-999', label: 'Revoked Band' }
            ].map((item) => (
              <button
                key={item.tag}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setManualTag(item.tag);
                  vexorStore.processGateScan(item.tag);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="toolbar">
            <button type="button" className="btn-secondary" onClick={toggleWebNfc}>
              <Nfc size={15} aria-hidden="true" />
              <span>{state.rfidSession.nfcActive ? 'Stop Web NFC' : caps.webNfc ? 'Start Web NFC' : 'Web NFC (Android Chrome)'}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={toggleCamera}>
              <Camera size={15} aria-hidden="true" />
              <span>{cameraOpen ? 'Close Camera QR' : 'Camera QR Scanner'}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={() => vexorStore.runUhfPortalBurst()}>
              <Zap size={15} aria-hidden="true" />
              <span>UHF 860–960MHz Portal Burst</span>
            </button>
          </div>

          {cameraOpen && (
            <div className="camera-box">
              <video ref={videoRef} playsInline muted className="camera-preview" />
              <canvas ref={canvasRef} hidden />
            </div>
          )}

          {lastResult && (
            <div className={`scan-verdict verdict-${lastResult.outcome.toLowerCase()}`} role="status">
              <strong>
                {lastResult.outcome}: {lastResult.tag}
              </strong>
              <span>{lastResult.message}</span>
            </div>
          )}
        </section>

        <section className="glass-panel">
          <div className="panel-head-tight">
            <h3 id={scanCaptionId}>Recent Gate Checkpoints</h3>
            <span className="mono">{state.recentScans.length} records</span>
          </div>
          <div tabIndex={0} role="region" aria-labelledby={scanCaptionId} className="table-wrapper">
            <table className="vexor-table table-scans">
              <caption className="visually-hidden">Recent RFID and QR gate scan verifications</caption>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Tag</th>
                  <th scope="col">Guest</th>
                  <th scope="col">Gate</th>
                  <th scope="col">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {state.recentScans.slice(0, 12).map((row, idx) => (
                  <tr key={`${row.tag}-${row.time}-${idx}`}>
                    <th scope="row" className="mono">{row.time}</th>
                    <td className="mono">{row.tag}</td>
                    <td>{row.name}</td>
                    <td>{row.gate}</td>
                    <td>
                      <span className={`outcome-pill outcome-${row.outcome.toLowerCase()}`}>
                        {row.outcome}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside className="portal-side-col" aria-label="Offline scan queue and incident queue">
        <section className="glass-panel">
          <div className="panel-head-tight">
            <h3>
              <WifiOff size={16} aria-hidden="true" /> Offline Edge Buffer
            </h3>
            <span className="mono">{state.offlineScanQueue.length} queued</span>
          </div>
          <p className="muted small">
            Enforces anti-passback and revocations locally if venue fiber or LTE drops.
          </p>
          <div className="toolbar">
            <button
              type="button"
              className={`chip-btn ${state.rfidSession.offlineMode ? 'is-active' : ''}`}
              onClick={() => vexorStore.setRfidSession({ offlineMode: !state.rfidSession.offlineMode })}
            >
              {state.rfidSession.offlineMode ? 'Offline Mode Active' : 'Simulate Cell Blackout'}
            </button>
            <button
              type="button"
              className={`chip-btn ${state.rfidSession.overrideAntiPassback ? 'is-active' : ''}`}
              onClick={() =>
                vexorStore.setRfidSession({ overrideAntiPassback: !state.rfidSession.overrideAntiPassback })
              }
            >
              Override Anti-Passback
            </button>
          </div>
          <button
            type="button"
            className="btn-primary full-width"
            onClick={() => vexorStore.syncOfflineScans()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Reconcile Offline Queue</span>
          </button>
        </section>

        <section className="glass-panel">
          <div className="panel-head-tight">
            <h3>
              <Radio size={16} aria-hidden="true" /> Active Field Dispatch
            </h3>
          </div>
          <ul className="compact-list">
            {state.incidents.slice(0, 5).map((inc) => (
              <li key={inc.id} className={`alert-item sev-${inc.severity}`}>
                <div className="alert-top">
                  <strong>
                    {inc.id} · {inc.type}
                  </strong>
                  <span className="mono">{inc.status}</span>
                </div>
                <p>
                  {inc.zone} · Owner: {inc.owner}
                </p>
                {inc.status !== 'Closed' && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => vexorStore.advanceIncident(inc.id)}
                  >
                    Advance Workflow →
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
