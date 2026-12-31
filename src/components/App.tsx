import { useEffect, useId, useRef, useState } from 'react';
import { Moon, Radio, RotateCcw, Sun } from 'lucide-react';
import { watchLiveGPS } from '../engines/gps';
import { probeBatteryStatus } from '../engines/powerMode';
import { useVexorStore, vexorStore } from '../state/useVexorStore';
import type { IncidentRecord, ToastNotice, UserRole } from '../types/vexor';
import { isWasmActive } from '../wasm/vexorWasm';
import { AppDialog } from './AppDialog';
import { AttendeePortal } from './AttendeePortal';
import { CommandPortal } from './CommandPortal';
import { LandingView } from './LandingView';
import { StaffPortal } from './StaffPortal';

type DialogKind = null | 'report' | 'issue-band' | 'broadcast' | 'calibrate';

export function App() {
  const { state, ctx } = useVexorStore();
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [gpsActive, setGpsActive] = useState(false);
  const [activeDialog, setActiveDialog] = useState<DialogKind>(null);
  const [themePref, setThemePref] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('color-scheme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore
    }
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  });

  const gpsWatcherRef = useRef<{ stop: () => void } | null>(null);

  // Dialog form state
  const [reportType, setReportType] = useState('Crowd Risk');
  const [reportSeverity, setReportSeverity] = useState<IncidentRecord['severity']>('high');
  const [reportZone, setReportZone] = useState('Main Stage');
  const [reportLocation, setReportLocation] = useState('Barricade East');
  const [reportDesc, setReportDesc] = useState('');

  const [bandName, setBandName] = useState('');
  const [bandTier, setBandTier] = useState('VIP');
  const [bandIce, setBandIce] = useState('+91 98200 55110');

  const [castTitle, setCastTitle] = useState('Corridor Divert Advisory');
  const [castSeverity, setCastSeverity] = useState<IncidentRecord['severity']>('high');
  const [castMsg, setCastMsg] = useState('Use East Relief Exit or North Concourse for fastest exit.');

  const [anchorName, setAnchorName] = useState(state.venueAnchor.name);
  const [anchorLat, setAnchorLat] = useState(String(state.venueAnchor.lat));
  const [anchorLng, setAnchorLng] = useState(String(state.venueAnchor.lng));
  const [anchorW, setAnchorW] = useState(String(state.venueAnchor.widthMeters));

  const fieldId = useId();

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', themePref);
    document.documentElement.style.colorScheme = themePref;
    document.documentElement.setAttribute('data-theme', themePref);
    try {
      localStorage.setItem('color-scheme', themePref);
    } catch {
      // Ignore
    }
  }, [themePref]);

  useEffect(() => {
    const unsubToasts = vexorStore.subscribeToasts((t) => {
      setToasts([t]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== t.id));
      }, 3400);
    });
    let stopBattery = () => {};
    void probeBatteryStatus((bat) => vexorStore.setBatteryStatus(bat)).then((stop) => {
      stopBattery = stop;
    });
    return () => {
      unsubToasts();
      stopBattery();
      gpsWatcherRef.current?.stop();
    };
  }, []);

  const toggleLiveGps = () => {
    if (gpsActive) {
      gpsWatcherRef.current?.stop();
      gpsWatcherRef.current = null;
      setGpsActive(false);
      vexorStore.notify({ title: 'Simulator Restored', message: 'Switched back to interactive map GPS.', tone: 'info' });
      return;
    }
    const watcher = watchLiveGPS(
      (fix) => vexorStore.updateGpsFromRealFix(fix),
      (err) => {
        setGpsActive(false);
        vexorStore.notify({ title: 'Device GPS Unavailable', message: err.message, tone: 'warn' });
      }
    );
    if (watcher.supported) {
      gpsWatcherRef.current = watcher;
      setGpsActive(true);
    }
  };

  const enterRole = (role: UserRole) => vexorStore.openPortal(role);

  return (
    <div className="vexor-root">
      <header className="top-nav">
        <div className="nav-inner">
          <button type="button" className="brand-btn" onClick={() => vexorStore.setScreen('landing')}>
            <span className="brand-mark" aria-hidden="true">
              V
            </span>
            <span className="brand-name">VEXOR</span>
            <span className="brand-tag">{isWasmActive() ? 'WASM' : 'TS'}</span>
          </button>

          <nav aria-label="Workspace roles" className="role-nav">
            <button
              type="button"
              className={`nav-pill ${state.screen === 'landing' ? 'is-active' : ''}`}
              onClick={() => vexorStore.setScreen('landing')}
            >
              Overview
            </button>
            <button
              type="button"
              className={`nav-pill ${state.screen === 'portal' && state.role === 'user' ? 'is-active' : ''}`}
              onClick={() => enterRole('user')}
            >
              Attendee Shield
            </button>
            <button
              type="button"
              className={`nav-pill ${state.screen === 'portal' && state.role === 'staff' ? 'is-active' : ''}`}
              onClick={() => enterRole('staff')}
            >
              Gate Scanner
            </button>
            <button
              type="button"
              className={`nav-pill ${state.screen === 'portal' && state.role === 'admin' ? 'is-active' : ''}`}
              onClick={() => enterRole('admin')}
            >
              Command Twin
            </button>
          </nav>

          <div className="nav-actions">
            <span className={`rf-status-chip mode-${ctx.radioProfile.mode}`}>
              <Radio size={13} aria-hidden="true" />
              <span>{ctx.radioProfile.label}</span>
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setThemePref((p) => (p === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${themePref === 'dark' ? 'light' : 'dark'} theme`}
            >
              {themePref === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => vexorStore.resetDemo()}
              aria-label="Reset venue simulation state"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {state.screen === 'landing' ? (
        <LandingView
          state={state}
          ctx={ctx}
          onEnterRole={enterRole}
          onMoveGps={(x, y) => vexorStore.setSimulatedGpsXY(x, y)}
          onScenario={(s) => vexorStore.applyScenario(s)}
        />
      ) : (
        <main id="main-content" className="portal-shell" tabIndex={-1}>
          {state.role === 'user' && (
            <AttendeePortal
              state={state}
              ctx={ctx}
              gpsActive={gpsActive}
              onToggleLiveGps={toggleLiveGps}
              onOpenReportDialog={() => setActiveDialog('report')}
            />
          )}
          {state.role === 'staff' && (
            <StaffPortal
              state={state}
              onOpenIssueBand={() => setActiveDialog('issue-band')}
              onOpenIncidentDialog={() => setActiveDialog('report')}
            />
          )}
          {state.role === 'admin' && (
            <CommandPortal
              state={state}
              ctx={ctx}
              onOpenBroadcast={() => setActiveDialog('broadcast')}
              onOpenCalibrate={() => setActiveDialog('calibrate')}
              onOpenIssueBand={() => setActiveDialog('issue-band')}
            />
          )}
        </main>
      )}

      <div className="toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-card tone-${t.tone}`}>
            <strong>{t.title}</strong>
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      <AppDialog
        open={activeDialog === 'report'}
        title="Log Safety / Hazard Incident"
        onClose={() => setActiveDialog(null)}
      >
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            vexorStore.submitIncident({
              type: reportType,
              severity: reportSeverity,
              zone: reportZone,
              location: reportLocation,
              description: reportDesc || `${reportType} reported near ${reportLocation}`,
              isStaff: state.role === 'staff'
            });
            setReportDesc('');
            setActiveDialog(null);
          }}
        >
          <div className="field-group">
            <label htmlFor={`${fieldId}-r-type`}>Incident Category</label>
            <select id={`${fieldId}-r-type`} value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option>Crowd Risk</option>
              <option>Medical</option>
              <option>Blocked Exit</option>
              <option>Security</option>
              <option>Infrastructure</option>
            </select>
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-r-sev`}>Severity</label>
            <select
              id={`${fieldId}-r-sev`}
              value={reportSeverity}
              onChange={(e) => setReportSeverity(e.target.value as IncidentRecord['severity'])}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-r-zone`}>Zone</label>
            <select id={`${fieldId}-r-zone`} value={reportZone} onChange={(e) => setReportZone(e.target.value)}>
              {state.zones.map((z) => (
                <option key={z.id} value={z.name}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-r-loc`}>Pinpoint Location</label>
            <input
              id={`${fieldId}-r-loc`}
              type="text"
              value={reportLocation}
              onChange={(e) => setReportLocation(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-r-desc`}>Details</label>
            <textarea
              id={`${fieldId}-r-desc`}
              rows={3}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Describe the hazard or medical need..."
            />
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn-secondary" onClick={() => setActiveDialog(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Dispatch Incident
            </button>
          </div>
        </form>
      </AppDialog>

      <AppDialog
        open={activeDialog === 'issue-band'}
        title="Pair & Issue RFID Wristband"
        onClose={() => setActiveDialog(null)}
      >
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            vexorStore.issueWristband({ name: bandName, tier: bandTier, ice: bandIce });
            setBandName('');
            setActiveDialog(null);
          }}
        >
          <div className="field-group">
            <label htmlFor={`${fieldId}-b-name`}>Attendee Full Name</label>
            <input
              id={`${fieldId}-b-name`}
              type="text"
              value={bandName}
              onChange={(e) => setBandName(e.target.value)}
              placeholder="e.g. Zara Kapoor"
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-b-tier`}>Access Tier</label>
            <select id={`${fieldId}-b-tier`} value={bandTier} onChange={(e) => setBandTier(e.target.value)}>
              <option>GA</option>
              <option>VIP</option>
              <option>All-Access</option>
              <option>Staff</option>
              <option>Medical</option>
            </select>
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-b-ice`}>Emergency ICE Phone</label>
            <input id={`${fieldId}-b-ice`} type="tel" value={bandIce} onChange={(e) => setBandIce(e.target.value)} />
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn-secondary" onClick={() => setActiveDialog(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Issue RFID Band
            </button>
          </div>
        </form>
      </AppDialog>

      <AppDialog
        open={activeDialog === 'broadcast'}
        title="Broadcast Venue Advisory"
        onClose={() => setActiveDialog(null)}
      >
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            vexorStore.sendBroadcast({ title: castTitle, severity: castSeverity, message: castMsg });
            setActiveDialog(null);
          }}
        >
          <div className="field-group">
            <label htmlFor={`${fieldId}-c-title`}>Headline</label>
            <input
              id={`${fieldId}-c-title`}
              type="text"
              value={castTitle}
              onChange={(e) => setCastTitle(e.target.value)}
              required
            />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-c-sev`}>Severity</label>
            <select
              id={`${fieldId}-c-sev`}
              value={castSeverity}
              onChange={(e) => setCastSeverity(e.target.value as IncidentRecord['severity'])}
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-c-msg`}>Guidance Message</label>
            <textarea
              id={`${fieldId}-c-msg`}
              rows={3}
              value={castMsg}
              onChange={(e) => setCastMsg(e.target.value)}
              required
            />
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn-secondary" onClick={() => setActiveDialog(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Send Broadcast
            </button>
          </div>
        </form>
      </AppDialog>

      <AppDialog
        open={activeDialog === 'calibrate'}
        title="Calibrate Venue GPS Anchor"
        onClose={() => setActiveDialog(null)}
      >
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            vexorStore.calibrateVenueAnchor({
              name: anchorName,
              lat: Number(anchorLat),
              lng: Number(anchorLng),
              widthMeters: Number(anchorW),
              heightMeters: state.venueAnchor.heightMeters
            });
            setActiveDialog(null);
          }}
        >
          <div className="field-group">
            <label htmlFor={`${fieldId}-g-name`}>Venue Name</label>
            <input id={`${fieldId}-g-name`} type="text" value={anchorName} onChange={(e) => setAnchorName(e.target.value)} required />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-g-lat`}>Center Latitude (WGS84)</label>
            <input id={`${fieldId}-g-lat`} type="number" step="0.0001" value={anchorLat} onChange={(e) => setAnchorLat(e.target.value)} required />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-g-lng`}>Center Longitude (WGS84)</label>
            <input id={`${fieldId}-g-lng`} type="number" step="0.0001" value={anchorLng} onChange={(e) => setAnchorLng(e.target.value)} required />
          </div>
          <div className="field-group">
            <label htmlFor={`${fieldId}-g-w`}>Perimeter Width (meters)</label>
            <input id={`${fieldId}-g-w`} type="number" min={100} max={5000} value={anchorW} onChange={(e) => setAnchorW(e.target.value)} required />
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn-secondary" onClick={() => setActiveDialog(null)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Anchor
            </button>
          </div>
        </form>
      </AppDialog>
    </div>
  );
}
