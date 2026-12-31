import { useId } from 'react';
import { Activity, AlertOctagon, CheckCircle2, Compass, Download, Megaphone, Shield, Sliders, Users } from 'lucide-react';
import { buildAuditCsv, calculateZonePressure, generateCommandRecommendations, triggerFileDownload } from '../engines/telemetry';
import type { ComputedContext } from '../state/VexorStore';
import { vexorStore } from '../state/useVexorStore';
import type { AppState } from '../types/vexor';
import { VenueFlowCanvas } from './VenueFlowCanvas';

interface CommandPortalProps {
  state: AppState;
  ctx: ComputedContext;
  onOpenBroadcast: () => void;
  onOpenCalibrate: () => void;
  onOpenIssueBand: () => void;
}

export function CommandPortal({ state, ctx, onOpenBroadcast, onOpenCalibrate, onOpenIssueBand }: CommandPortalProps) {
  const zoneTableCaptionId = useId();
  const auditCaptionId = useId();
  const recs = generateCommandRecommendations(state);
  const peakDensity = Math.max(...state.zones.map((z) => z.density));
  const openIncidents = state.incidents.filter((i) => i.status !== 'Closed').length;

  const exportCsv = () => {
    const csv = buildAuditCsv(state.audit);
    triggerFileDownload(`vexor-audit-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    vexorStore.notify({ title: 'Audit Exported', message: 'Compliance CSV downloaded.', tone: 'success' });
  };

  return (
    <div className="command-layout">
      <section className="kpi-strip" aria-label="Venue command metrics">
        <div className="kpi-card">
          <Users size={16} aria-hidden="true" />
          <span className="kpi-label">Total Inside Venue</span>
          <strong className="mono">{ctx.totalInside.toLocaleString()}</strong>
        </div>
        <div className="kpi-card">
          <Activity size={16} aria-hidden="true" />
          <span className="kpi-label">Peak Zone Saturation</span>
          <strong className={`mono ${peakDensity >= 85 ? 'text-danger' : ''}`}>{peakDensity}%</strong>
        </div>
        <div className="kpi-card">
          <AlertOctagon size={16} aria-hidden="true" />
          <span className="kpi-label">Active Incidents</span>
          <strong className="mono">{openIncidents}</strong>
        </div>
        <div className="kpi-card">
          <Shield size={16} aria-hidden="true" />
          <span className="kpi-label">Active Scenario</span>
          <strong className="cap">{state.scenario}</strong>
        </div>
      </section>

      <div className="portal-grid">
        <div className="portal-main-col">
          <section className="glass-panel">
            <div className="panel-head">
              <div>
                <h3>Digital Twin &amp; Scenario Simulation</h3>
                <p className="muted">Inspect real-time corridor flow, re-route surges, and test controlled evacuation drills.</p>
              </div>
              <div className="toolbar">
                {(['normal', 'surge', 'evacuation'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    className={`chip-btn ${state.scenario === sc ? 'is-active' : ''}`}
                    onClick={() => vexorStore.applyScenario(sc)}
                  >
                    {sc === 'normal' ? 'Normal Flow' : sc === 'surge' ? 'Stage Surge (93%)' : 'Evacuation Drill'}
                  </button>
                ))}
                <button type="button" className="btn-secondary" onClick={onOpenCalibrate}>
                  <Compass size={14} aria-hidden="true" />
                  <span>GPS Anchor</span>
                </button>
                <button type="button" className="btn-primary" onClick={onOpenBroadcast}>
                  <Megaphone size={14} aria-hidden="true" />
                  <span>Broadcast Alert</span>
                </button>
              </div>
            </div>

            <VenueFlowCanvas
              state={state}
              ctx={ctx}
              onMoveGps={(x, y) => vexorStore.setSimulatedGpsXY(x, y)}
              onSelectZone={(id) => vexorStore.selectZone(id)}
            />
          </section>

          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3 id={zoneTableCaptionId}>Crowd Crush Early-Warning Pressure</h3>
              <span className="muted small">Threshold: {state.settings.capacityThreshold}% / 4.0 ppl/m²</span>
            </div>
            <div tabIndex={0} role="region" aria-labelledby={zoneTableCaptionId} className="table-wrapper">
              <table className="vexor-table table-zones">
                <caption className="visually-hidden">Real-time crowd density, net inflow rate, and crush ETA by zone</caption>
                <thead>
                  <tr>
                    <th scope="col">Zone</th>
                    <th scope="col">Fill %</th>
                    <th scope="col">Pressure</th>
                    <th scope="col">Net Flow</th>
                    <th scope="col">Crush ETA</th>
                  </tr>
                </thead>
                <tbody>
                  {state.zones.map((z) => {
                    const p = calculateZonePressure(z, state.settings.capacityThreshold);
                    return (
                      <tr key={z.id}>
                        <th scope="row">{z.name}</th>
                        <td className="mono">{z.density}%</td>
                        <td className="mono">{p.peoplePerSqm} ppl/m²</td>
                        <td className="mono">
                          {p.netInflowPerMin >= 0 ? `+${p.netInflowPerMin}/m` : `${p.netInflowPerMin}/m`}
                        </td>
                        <td>
                          <span className={`outcome-pill outcome-${p.level === 'Critical' ? 'denied' : p.level === 'Watch' ? 'warn' : 'approved'}`}>
                            {p.minutesToThreshold === null ? 'Draining' : p.minutesToThreshold === 0 ? 'Breached' : `~${p.minutesToThreshold} min`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3 id={auditCaptionId}>Compliance &amp; Dispatch Audit Log</h3>
              <button type="button" className="btn-secondary" onClick={exportCsv}>
                <Download size={14} aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
            <div tabIndex={0} role="region" aria-labelledby={auditCaptionId} className="table-wrapper">
              <table className="vexor-table table-audit">
                <caption className="visually-hidden">Immutable operational audit trail</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Category</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.audit.slice(0, 8).map((entry, idx) => (
                    <tr key={`${entry.time}-${idx}`}>
                      <th scope="row" className="mono">{entry.time}</th>
                      <td>{entry.actor}</td>
                      <td>{entry.type}</td>
                      <td>{entry.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="portal-side-col" aria-label="Automated recommendations and gate controls">
          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3>
                <Sliders size={16} aria-hidden="true" /> Automated Recommendations
              </h3>
            </div>
            <ul className="compact-list">
              {recs.map((rec) => (
                <li key={rec.id} className={`alert-item sev-${rec.severity}`}>
                  <strong>{rec.title}</strong>
                  <p>{rec.detail}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3>Gate State Control</h3>
            </div>
            <ul className="compact-list">
              {state.gates.map((g) => (
                <li key={g.id} className="gate-control-row">
                  <div>
                    <strong>{g.name}</strong>
                    <p className="muted small">
                      {g.scansPerMin} scans/m · Queue ~{g.queueMin}m
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`chip-btn state-${g.state.toLowerCase().replace(/\s+/g, '-')}`}
                    onClick={() => vexorStore.toggleGateState(g.id)}
                  >
                    {g.state}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3>RFID Registry</h3>
              <button type="button" className="link-btn" onClick={onOpenIssueBand}>
                + Issue Band
              </button>
            </div>
            <ul className="compact-list">
              {state.attendees.slice(0, 5).map((a) => (
                <li key={a.rfid} className="gate-control-row">
                  <div>
                    <strong>{a.name}</strong>
                    <p className="mono muted small">
                      {a.rfid} · {a.tier} · {a.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => vexorStore.toggleWristbandRevocation(a.rfid)}
                  >
                    {a.status === 'Revoked' ? 'Restore' : 'Revoke'}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="glass-panel">
            <div className="panel-head-tight">
              <h3>
                <CheckCircle2 size={16} aria-hidden="true" /> Safety Checklists
              </h3>
            </div>
            <ul className="compact-list">
              {state.checklists.map((chk) => (
                <li key={chk.id} className="gate-control-row">
                  <div>
                    <strong>{chk.name}</strong>
                    <p className="muted small">
                      {chk.owner} · {chk.progress}%
                    </p>
                  </div>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => vexorStore.completeChecklistStep(chk.id)}
                  >
                    +25%
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
