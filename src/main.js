import QRCode from 'qrcode';
import { VexorStore, APP_VERSION } from './engines/store.js';
import { watchLiveGPS } from './engines/gps.js';
import { probeBatteryStatus } from './engines/powerMode.js';
import { createHidScannerListener, startCameraQrScanner, startWebNfcScan } from './engines/rfid.js';
import { buildAuditCsv, triggerFileDownload } from './engines/telemetry.js';
import { esc, icon, vexorLogo } from './ui/icons.js';
import { themeToggleButton } from './ui/components.js';
import { attachLightDismissFallback, renderDialogContent } from './ui/dialogs.js';
import { renderLanding } from './ui/landing.js';
import { renderAttendeePage } from './ui/attendeePortal.js';
import { renderStaffPage } from './ui/staffPortal.js';
import { renderAdminPage } from './ui/adminPortal.js';

const store = new VexorStore();
const qrSvgCache = new Map();

let stopGpsWatcher = null;
let stopNfcWatcher = null;
let stopCameraWatcher = null;
let stopHidListener = null;

function getStoredTheme() {
  try {
    return localStorage.getItem('color-scheme');
  } catch {
    return null;
  }
}

function applyTheme(choice) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const val = choice === 'light' || choice === 'dark' ? choice : 'light dark';
  if (meta) meta.setAttribute('content', val);
  try {
    if (val === 'light dark') {
      localStorage.removeItem('color-scheme');
    } else {
      localStorage.setItem('color-scheme', val);
    }
  } catch {
    // Ignore storage block
  }
}

function cycleTheme() {
  const currentSystemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const stored = getStoredTheme();
  const effectiveDark = stored ? stored === 'dark' : currentSystemDark;
  const target = effectiveDark ? 'light' : 'dark';
  const systemMode = currentSystemDark ? 'dark' : 'light';
  applyTheme(target === systemMode ? 'system' : target);
  renderApp();
}

function pushToast(title, message, tone = 'info') {
  const wrap = document.getElementById('toastStack');
  const live = document.getElementById('liveAnnouncer');
  if (live) live.textContent = `${title}: ${message}`;
  if (!wrap) return;
  const node = document.createElement('div');
  node.className = `toast-card is-${tone}`;
  const strong = document.createElement('strong');
  strong.textContent = title;
  const span = document.createElement('span');
  span.textContent = message;
  node.append(strong, span);
  wrap.appendChild(node);
  setTimeout(() => node.remove(), 4200);
}

function navConfig(role) {
  if (role === 'user') {
    return [
      ['overview', 'Safety Hub', 'shield'],
      ['report', 'Report', 'plus'],
      ['alerts', 'Alerts', 'bell'],
      ['resources', 'Resources', 'map']
    ];
  }
  if (role === 'staff') {
    return [
      ['scanner', 'Gate RFID', 'scan'],
      ['overview', 'Shift Ops', 'shield'],
      ['incidents', 'Incidents', 'alert'],
      ['checklists', 'Checklists', 'clipboard'],
      ['resources', 'Resources', 'map']
    ];
  }
  return [
    ['command', 'Command', 'shield'],
    ['incidents', 'Incidents', 'alert'],
    ['map', 'GPS Map', 'map'],
    ['analytics', 'Analytics', 'activity'],
    ['people', 'RFID Registry', 'users'],
    ['alerts', 'Broadcasts', 'bell'],
    ['compliance', 'Compliance', 'file'],
    ['settings', 'Settings', 'settings']
  ];
}

function renderPortalShell(state, ctx, storedTheme) {
  const nav = navConfig(state.role);
  const roleName =
    state.role === 'user' ? 'Attendee Hub' : state.role === 'staff' ? 'Gate & Field Ops' : 'Command Center';
  const actorName =
    state.role === 'user' ? state.user.name : state.role === 'staff' ? state.staffUser.name : state.adminUser.name;

  const pageBody =
    state.role === 'user'
      ? renderAttendeePage(state, ctx)
      : state.role === 'staff'
        ? renderStaffPage(state, ctx)
        : renderAdminPage(state, ctx, storedTheme);

  const navButtons = nav
    .map(
      ([id, label, ico]) =>
        `<button type="button" class="nav-item ${state.page === id ? 'is-active' : ''}" data-action="nav" data-page="${id}">${icon(ico)}<span>${label}</span></button>`
    )
    .join('');

  return `
    <div class="portal-shell">
      <aside class="portal-sidebar" aria-label="Workspace navigation">
        <div class="brand-lockup">
          <div class="brand-emblem">${vexorLogo('side')}</div>
          <div>
            <div class="brand-name">Vexor</div>
            <div class="brand-tag">${esc(roleName)}</div>
          </div>
        </div>
        <div class="chip-row">
          <span class="badge badge-blue">${esc(actorName)}</span>
          <span class="badge badge-muted mono">v${esc(APP_VERSION)}</span>
        </div>
        <nav class="nav-stack" aria-label="Primary">${navButtons}</nav>
        <div class="sidebar-footer">
          ${themeToggleButton(storedTheme)}
          <button type="button" class="btn btn-outline btn-sm" data-action="exit-portal">${icon('logOut')}<span>Exit Portal</span></button>
        </div>
      </aside>

      <div class="portal-content">
        <header class="glass-topbar">
          <div class="brand-lockup">
            <div class="brand-emblem">${vexorLogo('top')}</div>
            <div>
              <div class="brand-name">${esc(roleName)}</div>
              <div class="brand-tag">${esc(state.venueAnchor.name)}</div>
            </div>
          </div>
          <div class="topbar-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-action="open-dialog" data-dialog="tour">${icon('sparkles')}<span>Tour</span></button>
            <span class="mobile-only-actions">
              ${themeToggleButton(storedTheme)}
              <button type="button" class="btn btn-outline btn-sm" data-action="exit-portal">${icon('logOut')}<span>Exit</span></button>
            </span>
          </div>
        </header>

        <main id="main-content" tabindex="-1" class="portal-main">${pageBody}</main>
        <nav class="mobile-dock" aria-label="Mobile navigation">${navButtons}</nav>
      </div>
    </div>
  `;
}

async function hydrateQrPasses() {
  const nodes = document.querySelectorAll('[data-qr-code]');
  for (const el of nodes) {
    const code = el.getAttribute('data-qr-code');
    if (!code) continue;
    try {
      let svg = qrSvgCache.get(code);
      if (!svg) {
        svg = await QRCode.toString(code, {
          type: 'svg',
          margin: 1,
          color: { dark: '#1D1D1F', light: '#FFFFFF' }
        });
        qrSvgCache.set(code, svg);
      }
      el.innerHTML = svg;
    } catch {
      el.textContent = code;
    }
  }
}

function stopMediaScanners() {
  if (stopCameraWatcher) {
    stopCameraWatcher();
    stopCameraWatcher = null;
  }
  if (stopNfcWatcher) {
    stopNfcWatcher();
    stopNfcWatcher = null;
    store.getState().rfidSession.nfcActive = false;
  }
}

function renderApp() {
  try {
    const root = document.getElementById('app');
    if (!root) return;
    const state = store.getState();
    const ctx = store.getComputedContext();
    const storedTheme = getStoredTheme();

    document.title =
      state.screen === 'landing'
        ? 'Vexor — Crowd Flow & Safety OS'
        : `${state.role === 'user' ? 'Attendee' : state.role === 'staff' ? 'Gate Staff' : 'Command'} | Vexor`;

    root.innerHTML =
      state.screen === 'landing' ? renderLanding(state, ctx, storedTheme) : renderPortalShell(state, ctx, storedTheme);

    hydrateQrPasses();

    // Manage HID RFID keyboard-wedge listener exclusively while inside Staff Gate Terminal
    if (state.screen === 'portal' && state.role === 'staff' && state.page === 'scanner') {
      if (!stopHidListener) {
        stopHidListener = createHidScannerListener((tag) => {
          store.processGateScan(tag);
        });
      }
    } else if (stopHidListener) {
      stopHidListener();
      stopHidListener = null;
      stopMediaScanners();
    }
  } catch (err) {
    console.error('[Vexor] Render guard caught error:', err);
    showRecoveryBanner(err?.message);
  }
}

function showRecoveryBanner(message) {
  const root = document.getElementById('app');
  if (!root) return;
  root.innerHTML = `
    <main class="landing-main" style="max-inline-size:640px">
      <section class="apple-panel panel-body stack-col">
        <h1>Vexor Safe Recovery</h1>
        <p class="row-copy">A temporary UI error occurred (${esc(message || 'Unexpected state')}). Your local operational data is safe.</p>
        <div class="toolbar">
          <button type="button" class="btn btn-primary" data-action="reset-demo">Reset Demo State</button>
          <button type="button" class="btn btn-outline" data-action="exit-portal">Return Home</button>
        </div>
      </section>
    </main>
  `;
}

function openDialog(kind) {
  const dialog = document.getElementById('appDialog');
  if (!dialog) return;
  const html = renderDialogContent(kind, store.getState(), store.getComputedContext());
  if (!html) return;
  dialog.innerHTML = html;
  if (!dialog.open) dialog.showModal();
}

function closeDialog() {
  const dialog = document.getElementById('appDialog');
  if (dialog?.open) dialog.close();
}

async function toggleLiveGps() {
  const state = store.getState();
  if (stopGpsWatcher) {
    stopGpsWatcher();
    stopGpsWatcher = null;
    state.gps.mode = 'simulated';
    state.gps.status = 'Switched to interactive map simulator';
    store.notify({ type: 'toast', title: 'GPS Paused', message: 'Click anywhere on the venue map to simulate coordinates.', tone: 'info' });
    return;
  }

  state.gps.status = 'Requesting high-accuracy GPS fix…';
  renderApp();
  const watcher = watchLiveGPS(
    (fix) => store.updateGpsFromRealFix(fix),
    (err) => {
      stopGpsWatcher = null;
      state.gps.mode = 'simulated';
      state.gps.status = err.message;
      store.notify({ type: 'toast', title: 'GPS Fallback Active', message: err.message, tone: 'warn' });
    }
  );
  if (watcher.supported) {
    stopGpsWatcher = watcher.stop;
  }
}

async function toggleWebNfc() {
  const sess = store.getState().rfidSession;
  if (stopNfcWatcher) {
    stopNfcWatcher();
    stopNfcWatcher = null;
    sess.nfcActive = false;
    sess.nfcStatus = 'NFC antenna paused.';
    store.notify();
    return;
  }

  stopNfcWatcher = await startWebNfcScan(
    (tag) => store.processGateScan(tag),
    (status) => {
      sess.nfcActive = status.active;
      sess.nfcStatus = status.message;
      store.notify({ type: 'toast', title: 'Web NFC', message: status.message, tone: status.active ? 'success' : 'warn' });
    }
  );
}

async function toggleCameraQr() {
  const box = document.getElementById('cameraScannerBox');
  const btn = document.getElementById('cameraToggleBtn');
  const video = document.getElementById('qrVideo');
  const canvas = document.getElementById('qrCanvas');
  if (!box || !video || !canvas) return;

  if (stopCameraWatcher) {
    stopCameraWatcher();
    stopCameraWatcher = null;
    box.classList.add('hidden');
    if (btn) btn.textContent = 'Camera QR Scan';
    return;
  }

  box.classList.remove('hidden');
  if (btn) btn.textContent = 'Stop Camera';
  stopCameraWatcher = await startCameraQrScanner(
    video,
    canvas,
    (code) => {
      if (stopCameraWatcher) {
        stopCameraWatcher();
        stopCameraWatcher = null;
      }
      box.classList.add('hidden');
      store.processGateScan(code);
    },
    (errMsg) => {
      box.classList.add('hidden');
      if (btn) btn.textContent = 'Camera QR Scan';
      stopCameraWatcher = null;
      pushToast('Camera QR Unavailable', errMsg, 'warn');
    }
  );
}

function bindEvents() {
  const dialog = document.getElementById('appDialog');
  attachLightDismissFallback(dialog);
  dialog?.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const s = store.getState();

    switch (action) {
      case 'cycle-theme':
        cycleTheme();
        break;
      case 'set-theme':
        applyTheme(target.getAttribute('data-theme'));
        renderApp();
        break;
      case 'launch-role':
        closeDialog();
        store.openPortal(target.getAttribute('data-role'));
        break;
      case 'exit-portal':
        stopMediaScanners();
        store.setScreen('landing');
        break;
      case 'nav':
        store.setPage(target.getAttribute('data-page'));
        break;
      case 'open-dialog':
        openDialog(target.getAttribute('data-dialog'));
        break;
      case 'close-dialog':
        closeDialog();
        break;
      case 'scenario':
        store.applyScenario(target.getAttribute('data-scenario'));
        break;
      case 'toggle-live-gps':
        toggleLiveGps();
        break;
      case 'simulate-gps-stage':
        store.setSimulatedGpsXY(21, 26, 'Simulated GPS near Main Stage Plaza');
        pushToast('GPS Updated', 'Moved simulated pin near Main Stage — safe route updated.', 'info');
        break;
      case 'set-power-mode':
        store.setManualPowerMode(target.getAttribute('data-mode'));
        break;
      case 'dead-reckoning-step':
        store.stepDeadReckoning(115);
        pushToast('Dead-Reckoning Step', 'Estimated +12m indoor heading shift without satellite GPS.', 'info');
        break;
      case 'mesh-relay-sos':
        store.relayMeshEmergency('Peer-to-peer zero-cell relay heartbeat / SOS packet');
        break;
      case 'uhf-portal-burst':
        store.runUhfPortalBurst();
        break;
      case 'route-goal':
        store.setRouteGoal(target.getAttribute('data-goal'));
        break;
      case 'map-move-gps': {
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const x = ((event.clientX - rect.left) / rect.width) * 100;
          const y = ((event.clientY - rect.top) / rect.height) * 100;
          store.setSimulatedGpsXY(x, y);
        }
        break;
      }
      case 'toggle-anon':
        s.anonymous = !s.anonymous;
        store.notify();
        break;
      case 'ack-alert':
        store.ackAlert(target.getAttribute('data-id'));
        break;
      case 'ack-all':
        store.ackAllAlerts();
        break;
      case 'advance-incident':
        store.advanceIncident(target.getAttribute('data-id'));
        break;
      case 'scan-direction':
        s.rfidSession.direction = target.getAttribute('data-dir');
        store.notify();
        break;
      case 'toggle-passback-override':
        s.rfidSession.overrideAntiPassback = !s.rfidSession.overrideAntiPassback;
        store.notify();
        break;
      case 'toggle-offline-gate':
        s.rfidSession.offlineMode = !s.rfidSession.offlineMode;
        store.notify({
          type: 'toast',
          title: s.rfidSession.offlineMode ? 'Offline Edge Mode Active' : 'Online Mode',
          message: s.rfidSession.offlineMode
            ? 'Gate scans will validate against local cache & buffer until sync.'
            : 'Real-time gate verification active.',
          tone: s.rfidSession.offlineMode ? 'warn' : 'success'
        });
        break;
      case 'sync-offline-scans':
        store.syncOfflineScans();
        break;
      case 'quick-scan': {
        const tag = target.getAttribute('data-tag');
        const input = document.getElementById('rfid-input');
        if (input) input.value = tag;
        store.processGateScan(tag);
        break;
      }
      case 'toggle-web-nfc':
        toggleWebNfc();
        break;
      case 'toggle-camera-qr':
        toggleCameraQr();
        break;
      case 'advance-checklist':
        store.completeChecklistStep(target.getAttribute('data-id'));
        break;
      case 'toggle-gate':
        store.toggleGateState(target.getAttribute('data-id'));
        break;
      case 'toggle-revoke':
        store.toggleWristbandRevocation(target.getAttribute('data-rfid'));
        break;
      case 'trigger-emergency-alert':
        store.sendBroadcast({
          severity: 'critical',
          title: 'Emergency Action Required',
          message: 'Follow green Vexor GPS exit markers calmly. All emergency egress gates are open.',
          zone: 'All zones',
          audience: 'All attendees & staff',
          channel: 'App, SMS, PA, Signage'
        });
        break;
      case 'toggle-setting': {
        const key = target.getAttribute('data-key');
        if (key in s.settings) {
          s.settings[key] = !s.settings[key];
          store.notify();
        }
        break;
      }
      case 'anchor-to-current-gps':
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const latInput = document.getElementById('cal-lat');
              const lngInput = document.getElementById('cal-lng');
              if (latInput) latInput.value = pos.coords.latitude.toFixed(6);
              if (lngInput) lngInput.value = pos.coords.longitude.toFixed(6);
              pushToast('GPS Captured', 'Populated center coordinates from device GPS.', 'success');
            },
            () => pushToast('GPS Unavailable', 'Enter venue coordinates manually.', 'warn')
          );
        }
        break;
      case 'export-audit-csv': {
        const csv = buildAuditCsv(s.audit);
        triggerFileDownload('vexor-audit-pack.csv', csv, 'text/csv;charset=utf-8');
        pushToast('Audit Exported', 'Downloaded vexor-audit-pack.csv', 'success');
        break;
      }
      case 'export-audit-json': {
        const payload = JSON.stringify(
          { exportedAt: new Date().toISOString(), venue: s.venueAnchor, zones: s.zones, incidents: s.incidents, audit: s.audit },
          null,
          2
        );
        triggerFileDownload('vexor-compliance-pack.json', payload, 'application/json');
        pushToast('Compliance Pack Exported', 'Downloaded vexor-compliance-pack.json', 'success');
        break;
      }
      case 'reset-demo':
        store.resetDemo();
        break;
      default:
        break;
    }
  });

  document.addEventListener('change', (event) => {
    const t = event.target;
    if (t.matches('[data-action="change-gate"]')) {
      store.getState().rfidSession.activeGateId = t.value;
      store.notify();
    }
  });

  document.addEventListener('input', (event) => {
    const t = event.target;
    if (t.matches('[data-action="set-threshold"]')) {
      const val = Number(t.value) || 85;
      store.getState().settings.capacityThreshold = val;
      const out = document.getElementById('capVal');
      if (out) out.textContent = `${val}%`;
      store.save();
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.method === 'dialog') return;
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());

    if (form.id === 'sosConfirmForm') {
      closeDialog();
      store.triggerSOS({ category: data.category, note: data.note || undefined });
      return;
    }
    if (form.id === 'calibrateForm') {
      closeDialog();
      store.calibrateVenueAnchor(data);
      return;
    }
    if (form.id === 'issueWristbandForm') {
      closeDialog();
      store.issueWristband(data);
      return;
    }
    if (form.id === 'userIncidentForm') {
      store.submitIncident({ ...data, isStaff: false });
      store.setPage('overview');
      return;
    }
    if (form.id === 'staffIncidentForm') {
      store.submitIncident({ ...data, isStaff: true });
      form.reset();
      return;
    }
    if (form.id === 'rfidManualForm') {
      store.processGateScan(data.tag);
      return;
    }
    if (form.id === 'adminBroadcastForm') {
      store.sendBroadcast(data);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      applyTheme(e.newValue || 'system');
      renderApp();
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

window.addEventListener('error', (event) => {
  console.error('[Vexor] Global error:', event.error || event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('[Vexor] Unhandled rejection:', event.reason);
});

// Bi-directional native bridge hooks called by Android / iOS native Location & CoreNFC services
window.__vexorNativeGps = (lat, lng, accuracy = 5) => {
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    store.updateGpsFromRealFix({ lat, lng, accuracy });
  }
};

window.__vexorNativeNfc = (tag) => {
  if (tag) {
    store.processGateScan(String(tag));
  }
};

store.subscribe((_, event) => {
  renderApp();
  if (event?.type === 'toast') {
    pushToast(event.title, event.message, event.tone);
  }
});

bindEvents();
renderApp();
registerServiceWorker();
probeBatteryStatus((bat) => store.setBatteryStatus(bat));
