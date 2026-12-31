import { esc, icon } from './icons.js';
import { getScannerCapabilities } from '../engines/rfid.js';
import { alertItem, badge, incidentRow, resourceCard, statCard, statusBadge, zonePressureCard } from './components.js';

export function renderStaffPage(state, ctx) {
  const page = state.page || 'scanner';
  if (page === 'overview') return staffOverviewPage(state, ctx);
  if (page === 'incidents') return staffIncidentsPage(state);
  if (page === 'checklists') return staffChecklistsPage(state);
  if (page === 'resources') return staffResourcesPage(state);
  return staffScannerPage(state);
}

function staffScannerPage(state) {
  const caps = getScannerCapabilities();
  const sess = state.rfidSession;
  const activeGate = state.gates.find((g) => g.id === sess.activeGateId) || state.gates[0];
  const last = sess.lastScanResult;

  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Multi-Modal Gate Access</span>
        <h1>RFID &amp; NFC Gate Terminal</h1>
        <p>Supports Web NFC tap, USB/Bluetooth HID RFID wedge readers, Camera QR fallback, anti-passback, and offline edge sync.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn ${sess.offlineMode ? 'btn-warning' : 'btn-outline'}" data-action="toggle-offline-gate">
          ${icon(sess.offlineMode ? 'wifiOff' : 'wifi')}<span>${sess.offlineMode ? 'Offline Edge Mode ON' : 'Online Sync'}</span>
        </button>
        ${
          state.offlineScanQueue.length > 0
            ? `<button type="button" class="btn btn-primary" data-action="sync-offline-scans">
                 ${icon('check')}<span>Sync ${state.offlineScanQueue.length} Queued</span>
               </button>`
            : ''
        }
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:16px">
      ${statCard({ label: 'Active Gate', value: activeGate.id, sub: `${activeGate.name} (${activeGate.requiredTier})`, iconName: 'scan', badgeText: activeGate.state, tone: activeGate.state === 'Open' ? 'green' : 'amber' })}
      ${statCard({ label: 'Throughput', value: `${activeGate.scansPerMin}/m`, sub: `Queue wait ~${activeGate.queueMin} min`, iconName: 'activity', tone: 'blue' })}
      ${statCard({ label: 'HID & Web NFC', value: caps.webNfc ? 'NFC Ready' : 'HID + QR', sub: caps.webNfc ? 'Android NDEFReader available' : 'USB/BT wedge listener active', iconName: 'radio', tone: 'green' })}
      ${statCard({ label: 'Offline Queue', value: state.offlineScanQueue.length, sub: sess.offlineMode ? 'Local edge cache buffering' : 'Real-time cloud ledger', iconName: sess.offlineMode ? 'wifiOff' : 'wifi', tone: sess.offlineMode ? 'amber' : 'green' })}
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="gate-terminal-title">
        <div class="panel-head">
          <div>
            <h2 id="gate-terminal-title" class="panel-title">Gate Control &amp; Reader</h2>
            <p class="panel-sub">${esc(sess.nfcStatus)}</p>
          </div>
          ${statusBadge(sess.direction === 'entry' ? 'Entry Lane' : 'Exit Lane')}
        </div>

        <div class="panel-body form-grid">
          <div>
            <label for="gate-select">Gate Lane</label>
            <select id="gate-select" data-action="change-gate">
              ${state.gates
                .map(
                  (g) =>
                    `<option value="${esc(g.id)}" ${g.id === sess.activeGateId ? 'selected' : ''}>${esc(g.name)} [${esc(g.requiredTier)}]</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label>Scan Direction</label>
            <div class="segmented">
              <button type="button" class="seg-btn ${sess.direction === 'entry' ? 'is-active' : ''}" data-action="scan-direction" data-dir="entry">Entry</button>
              <button type="button" class="seg-btn ${sess.direction === 'exit' ? 'is-active' : ''}" data-action="scan-direction" data-dir="exit">Exit</button>
            </div>
          </div>

          <div class="field-full switch-row">
            <button
              type="button"
              role="switch"
              aria-checked="${sess.overrideAntiPassback}"
              class="apple-switch ${sess.overrideAntiPassback ? 'is-on' : ''}"
              data-action="toggle-passback-override"
              aria-label="Override anti-passback check"
            ></button>
            <div>
              <div class="strong">Supervisor Anti-Passback Override</div>
              <p class="meta-text">Allow re-entry without prior exit scan (for verified steward exceptions).</p>
            </div>
          </div>

          <form id="rfidManualForm" class="field-full inline-input-row">
            <label for="rfid-input" class="visually-hidden">RFID Tag ID or NFC UID</label>
            <input
              id="rfid-input"
              name="tag"
              data-rfid-capture
              placeholder="Tap NFC/HID scanner or enter tag (e.g. VX-2026-041)"
              value="VX-2026-041"
            />
            <button type="submit" class="btn btn-primary">${icon('scan')}<span>Verify Tag</span></button>
          </form>

          <div class="field-full toolbar">
            <button type="button" class="btn ${sess.nfcActive ? 'btn-success' : 'btn-outline'} btn-sm" data-action="toggle-web-nfc">
              ${icon('radio')}<span>${sess.nfcActive ? 'NFC Listening… (Stop)' : 'Start Web NFC'}</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-action="uhf-portal-burst">
              ${icon('activity')}<span>UHF 860–960MHz Portal Burst</span>
            </button>
            <button type="button" class="btn btn-outline btn-sm" data-action="toggle-camera-qr" id="cameraToggleBtn">
              ${icon('camera')}<span>Camera QR Scan</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="open-dialog" data-dialog="issue">
              ${icon('plus')}<span>Issue Wristband</span>
            </button>
          </div>

          <div id="cameraScannerBox" class="field-full camera-box hidden">
            <video id="qrVideo" playsinline muted></video>
            <canvas id="qrCanvas" hidden></canvas>
            <div class="camera-hint">Point camera at attendee QR pass — scans automatically.</div>
          </div>

          <div class="field-full">
            <div class="meta-text" style="margin-bottom:8px">Quick Simulation Tags:</div>
            <div class="chip-row">
              <button type="button" class="btn btn-ghost btn-sm" data-action="quick-scan" data-tag="VX-2026-041">VX-2026-041 (All-Access)</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="quick-scan" data-tag="VX-2026-109">VX-2026-109 (VIP Medical)</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="quick-scan" data-tag="VX-2026-176">VX-2026-176 (Exited)</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="quick-scan" data-tag="VX-2026-999">VX-2026-999 (Revoked)</button>
            </div>
          </div>

          ${
            last
              ? `<div class="field-full scan-result-banner is-${last.outcome.toLowerCase()}">
                   <div class="row-top">
                     <strong>${esc(last.outcome)}: ${esc(last.tag)} — ${esc(last.name)}</strong>
                     ${statusBadge(last.outcome)}
                   </div>
                   <p>${esc(last.message)}</p>
                 </div>`
              : ''
          }
        </div>
      </section>

      <section class="apple-panel" aria-labelledby="scan-feed-title">
        <div class="panel-head">
          <div>
            <h2 id="scan-feed-title" class="panel-title">Live Gate Scan Ledger</h2>
            <p class="panel-sub">Instant anti-passback &amp; offline queue markers</p>
          </div>
          ${badge(`${state.recentScans.length} events`, 'muted')}
        </div>
        <div class="panel-body stack-col">
          ${state.recentScans
            .slice(0, 8)
            .map(
              (sc) => `
              <article class="row-card">
                <div class="row-main">
                  <div class="row-top">
                    <h3><span class="mono">${esc(sc.tag)}</span> · ${esc(sc.name)}</h3>
                    <div class="chip-row">
                      ${sc.queuedOffline ? badge('Queued', 'amber') : ''}
                      ${statusBadge(sc.outcome)}
                    </div>
                  </div>
                  <p class="row-copy">${esc(sc.time)} · ${esc(sc.gate)} (${esc(sc.direction)}) — ${esc(sc.message)}</p>
                </div>
              </article>
            `
            )
            .join('')}
        </div>
      </section>
    </div>
  `;
}

function staffOverviewPage(state) {
  const open = state.incidents.filter((i) => i.status !== 'Closed');
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Shift Dashboard</span>
        <h1>${esc(state.staffUser.name)} · ${esc(state.staffUser.role)}</h1>
        <p>Zone ${esc(state.staffUser.zone)} · Shift ${esc(state.staffUser.shift)}</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="nav" data-page="scanner">${icon('scan')}<span>Open Gate Scanner</span></button>
        <button type="button" class="btn btn-outline" data-action="nav" data-page="incidents">${icon('plus')}<span>Log Incident</span></button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:16px">
      ${statCard({ label: 'Assigned Zone', value: state.staffUser.zone, sub: 'Active radio channel', iconName: 'radio', tone: 'green' })}
      ${statCard({ label: 'Open Queue', value: open.length, sub: 'Requiring field follow-up', iconName: 'alert', tone: 'amber' })}
      ${statCard({ label: 'Fastest SLA', value: '3 min', sub: 'Paramedic response clock', iconName: 'activity', tone: 'red' })}
      ${statCard({ label: 'Checklist Sync', value: '72%', sub: `${state.checklists.length} active shift sweeps`, iconName: 'clipboard', tone: 'blue' })}
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="staff-queue-title">
        <div class="panel-head">
          <div><h2 id="staff-queue-title" class="panel-title">Priority Incident Queue</h2></div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="nav" data-page="incidents">Manage All</button>
        </div>
        <div class="panel-body stack-col">
          ${open.slice(0, 4).map((i) => incidentRow(i, { showAdvance: true })).join('')}
        </div>
      </section>

      <section class="apple-panel" aria-labelledby="staff-zones-title">
        <div class="panel-head">
          <div><h2 id="staff-zones-title" class="panel-title">Zone Crowd Pressure</h2></div>
        </div>
        <div class="panel-body grid-2">
          ${state.zones.slice(0, 4).map((z) => zonePressureCard(z, state.settings.capacityThreshold)).join('')}
        </div>
      </section>
    </div>

    <section class="apple-panel" style="margin-top:16px" aria-labelledby="staff-alerts-title">
      <div class="panel-head"><h2 id="staff-alerts-title" class="panel-title">Active Command Notices</h2></div>
      <div class="panel-body stack-col">${state.alerts.slice(0, 2).map((a) => alertItem(a)).join('')}</div>
    </section>
  `;
}

function staffIncidentsPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Field Triage</span>
        <h1>Incident Logging &amp; Dispatch</h1>
        <p>Submit field observations, update live status clocks, and coordinate responders.</p>
      </div>
    </div>
    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="staff-log-title">
        <div class="panel-head"><h2 id="staff-log-title" class="panel-title">Log Field Incident</h2></div>
        <form id="staffIncidentForm" class="panel-body form-grid">
          <div>
            <label for="s-type">Category</label>
            <select id="s-type" name="type">
              <option>Crowd Risk</option>
              <option>Medical</option>
              <option>Security</option>
              <option>Fire or Smoke</option>
              <option>Infrastructure</option>
              <option>Lost Property</option>
            </select>
          </div>
          <div>
            <label for="s-sev">Severity</label>
            <select id="s-sev" name="severity">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high" selected>High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label for="s-zone">Zone</label>
            <select id="s-zone" name="zone">
              ${state.zones.map((z) => `<option>${esc(z.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="s-owner">Assign Unit</label>
            <select id="s-owner" name="owner">
              ${state.staff.map((s) => `<option>${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field-full">
            <label for="s-loc">Exact Location</label>
            <input id="s-loc" name="location" placeholder="e.g. Main Stage Left Barricade" required />
          </div>
          <div class="field-full">
            <label for="s-desc">Situation Notes</label>
            <textarea id="s-desc" name="description" placeholder="Describe observed hazard and actions taken..." required></textarea>
          </div>
          <div class="field-full toolbar">
            <button type="submit" class="btn btn-primary">${icon('send')}<span>Dispatch Incident</span></button>
          </div>
        </form>
      </section>

      <section class="apple-panel" aria-labelledby="staff-inc-list-title">
        <div class="panel-head">
          <h2 id="staff-inc-list-title" class="panel-title">Active Queue</h2>
          ${badge(`${state.incidents.filter((i) => i.status !== 'Closed').length} open`, 'amber')}
        </div>
        <div class="panel-body stack-col">
          ${state.incidents.map((i) => incidentRow(i, { showAdvance: true })).join('')}
        </div>
      </section>
    </div>
  `;
}

function staffChecklistsPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Safety Readiness</span>
        <h1>Shift Inspections &amp; Checklists</h1>
        <p>Verified pre-show and live-event compliance sweeps.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="advance-checklist">${icon('check')}<span>Advance Next Check</span></button>
      </div>
    </div>
    <div class="grid-3">
      ${state.checklists
        .map(
          (c) => `
          <article class="apple-panel panel-body">
            <div class="row-top">
              <div>
                <span class="mono subtle">${esc(c.id)} · Due ${esc(c.due)}</span>
                <h3>${esc(c.name)}</h3>
              </div>
              ${statusBadge(c.status)}
            </div>
            <p class="meta-text">Owner: ${esc(c.owner)}</p>
            <div class="meter-track"><span style="--val:${c.progress}%"></span></div>
            <div class="zone-foot">
              <span class="mono strong">${c.progress}% complete</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="advance-checklist" data-id="${esc(c.id)}">+25%</button>
            </div>
          </article>
        `
        )
        .join('')}
    </div>
  `;
}

function staffResourcesPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Deployment Status</span>
        <h1>Field Resources &amp; Responders</h1>
        <p>Live readiness of medical posts, relief exits, and hardware pools.</p>
      </div>
    </div>
    <div class="grid-3" style="margin-bottom:16px">${state.resources.map(resourceCard).join('')}</div>
    <section class="apple-panel" aria-labelledby="staff-roster-title">
      <div class="panel-head"><h2 id="staff-roster-title" class="panel-title">Active Responders</h2></div>
      <div class="panel-body stack-col">
        ${state.staff
          .map(
            (s) => `
            <article class="row-card">
              <div class="row-main">
                <div class="row-top">
                  <h3>${esc(s.name)} — ${esc(s.role)}</h3>
                  <div class="chip-row">${statusBadge(s.status)}${statusBadge(s.load)}</div>
                </div>
                <p class="row-copy">${esc(s.zone)} · Last GPS heartbeat ${esc(s.last)}</p>
              </div>
            </article>
          `
          )
          .join('')}
      </div>
    </section>
  `;
}
