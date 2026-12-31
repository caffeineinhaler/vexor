import { esc, icon } from './icons.js';
import { generateCommandRecommendations } from '../engines/telemetry.js';
import { alertItem, badge, incidentRow, scenarioPills, statCard, statusBadge, zonePressureCard } from './components.js';
import { renderVenueMap } from './venueMap.js';

export function renderAdminPage(state, ctx, storedTheme) {
  const page = state.page || 'command';
  if (page === 'incidents') return adminIncidentsPage(state);
  if (page === 'map') return adminMapPage(state, ctx);
  if (page === 'analytics') return adminAnalyticsPage(state, ctx);
  if (page === 'people') return adminPeoplePage(state);
  if (page === 'alerts') return adminAlertsPage(state);
  if (page === 'compliance') return adminCompliancePage(state);
  if (page === 'settings') return adminSettingsPage(state, storedTheme);
  return adminCommandPage(state, ctx);
}

function adminCommandPage(state, ctx) {
  const open = state.incidents.filter((i) => i.status !== 'Closed');
  const recs = generateCommandRecommendations(state);
  const totalScansPerMin = state.gates.reduce((sum, g) => sum + (g.scansPerMin || 0), 0);

  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Executive Safety Operations</span>
        <h1>Command Center</h1>
        <p>${esc(state.venueAnchor.name)} · Live crowd pressure, GPS telemetry, gate flow, and responder dispatch.</p>
      </div>
      <div class="toolbar">
        ${scenarioPills(state.scenario)}
        <button type="button" class="btn btn-danger" data-action="trigger-emergency-alert">${icon('shieldAlert')}<span>Emergency Broadcast</span></button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:16px">
      ${statCard({ label: 'Live Venue Population', value: ctx.totalInside.toLocaleString(), sub: 'Tracked via RFID Entry − Exit', iconName: 'users', badgeText: 'Synced', tone: 'green' })}
      ${statCard({ label: 'Gate Flow Rate', value: `${totalScansPerMin}/min`, sub: `${state.gates.filter((g) => g.state === 'Open').length} of ${state.gates.length} gates open`, iconName: 'scan', badgeText: 'Healthy', tone: 'blue' })}
      ${statCard({ label: 'Open Incidents', value: open.length, sub: `${open.filter((i) => i.severity === 'critical').length} critical priority`, iconName: 'alert', badgeText: open.length > 0 ? 'Active' : 'Clear', tone: open.length > 0 ? 'red' : 'green' })}
      ${statCard({ label: 'Safe GPS Anchor', value: `${state.venueAnchor.widthMeters}×${state.venueAnchor.heightMeters}m`, sub: `${state.venueAnchor.lat.toFixed(4)}, ${state.venueAnchor.lng.toFixed(4)}`, iconName: 'compass', badgeText: 'Calibrated', tone: 'green' })}
    </div>

    <div class="grid-2-asym">
      <div class="stack-col">
        <section class="apple-panel" aria-labelledby="cmd-map-title">
          <div class="panel-head">
            <div>
              <h2 id="cmd-map-title" class="panel-title">Live Venue Digital Twin</h2>
              <p class="panel-sub">Real-time density halos, gates, active incidents, and safe exit corridors</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-action="open-dialog" data-dialog="calibrate">${icon('compass')}<span>Calibrate GPS</span></button>
          </div>
          <div class="panel-body">${renderVenueMap(state, ctx, { interactiveGps: true })}</div>
        </section>

        <section class="apple-panel" aria-labelledby="cmd-inc-title">
          <div class="panel-head">
            <div><h2 id="cmd-inc-title" class="panel-title">Priority Incident Queue</h2></div>
            <button type="button" class="btn btn-ghost btn-sm" data-action="nav" data-page="incidents">Full Matrix</button>
          </div>
          <div class="panel-body stack-col">
            ${state.incidents.slice(0, 4).map((i) => incidentRow(i, { showAdvance: true })).join('')}
          </div>
        </section>
      </div>

      <div class="stack-col">
        <section class="apple-panel" aria-labelledby="cmd-recs-title">
          <div class="panel-head">
            <div>
              <h2 id="cmd-recs-title" class="panel-title">Crowd Crush Early Warnings</h2>
              <p class="panel-sub">Automated InSite + Halo tactical actions</p>
            </div>
            ${badge(`${recs.length}`, 'blue')}
          </div>
          <div class="panel-body stack-col">
            ${recs
              .map(
                (r) => `
                <article class="row-card">
                  <div class="row-main">
                    <div class="row-top">
                      <h3>${esc(r.title)}</h3>
                      ${statusBadge(r.severity)}
                    </div>
                    <p class="row-copy">${esc(r.detail)}</p>
                  </div>
                </article>
              `
              )
              .join('')}
          </div>
        </section>

        <section class="apple-panel" aria-labelledby="gate-ctrl-title">
          <div class="panel-head">
            <div>
              <h2 id="gate-ctrl-title" class="panel-title">Live Gate Flow Control</h2>
              <p class="panel-sub">Click any gate to cycle Open / Hold Entry / Closed</p>
            </div>
          </div>
          <div class="panel-body stack-col">
            ${state.gates
              .map(
                (g) => `
                <div class="gate-control-row">
                  <div>
                    <div class="strong">${esc(g.name)}</div>
                    <span class="meta-text mono">${g.scansPerMin}/min · Queue ${g.queueMin}m · Tier ${esc(g.requiredTier)}</span>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm" data-action="toggle-gate" data-id="${esc(g.id)}">
                    ${statusBadge(g.state)}
                  </button>
                </div>
              `
              )
              .join('')}
          </div>
        </section>
      </div>
    </div>
  `;
}

function adminIncidentsPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Halo-Style Investigation</span>
        <h1>Incident Matrix</h1>
        <p>Full lifecycle SLA tracking, escalation ownership, and exportable records.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-outline" data-action="export-audit-csv">${icon('download')}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" data-action="export-audit-json">${icon('download')}<span>Export JSON Pack</span></button>
      </div>
    </div>

    <section class="apple-panel" aria-labelledby="inc-table-caption">
      <div class="panel-body">
        <div tabindex="0" role="region" aria-labelledby="inc-table-caption" class="table-wrapper">
          <table>
            <caption id="inc-table-caption">Live and closed venue incidents</caption>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Type</th>
                <th scope="col">Severity</th>
                <th scope="col">Zone</th>
                <th scope="col">Status</th>
                <th scope="col">Owner</th>
                <th scope="col">SLA</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              ${state.incidents
                .map(
                  (i) => `
                  <tr>
                    <th scope="row" class="mono">${esc(i.id)}</th>
                    <td>${esc(i.type)}</td>
                    <td>${statusBadge(i.severity)}</td>
                    <td>${esc(i.zone)}</td>
                    <td>${statusBadge(i.status)}</td>
                    <td>${esc(i.owner)}</td>
                    <td class="mono">${esc(i.sla)}</td>
                    <td>
                      ${
                        i.status !== 'Closed'
                          ? `<button type="button" class="btn btn-ghost btn-sm" data-action="advance-incident" data-id="${esc(i.id)}">${icon('check')}<span>Advance</span></button>`
                          : '<span class="meta-text">Closed</span>'
                      }
                    </td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function adminMapPage(state, ctx) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Spatial Intelligence</span>
        <h1>Live Zone Pressure &amp; GPS Map</h1>
        <p>Fruin crowd density (people/m²), inflow balance, and WGS84 coordinate anchoring.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="open-dialog" data-dialog="calibrate">${icon('compass')}<span>Calibrate Venue GPS</span></button>
      </div>
    </div>

    <div class="grid-3" style="margin-bottom:16px">
      ${state.zones.map((z) => zonePressureCard(z, state.settings.capacityThreshold)).join('')}
    </div>

    <section class="apple-panel" aria-labelledby="full-map-title">
      <div class="panel-head">
        <div>
          <h2 id="full-map-title" class="panel-title">${esc(state.venueAnchor.name)} Digital Twin</h2>
          <p class="panel-sub">Origin ${state.venueAnchor.lat.toFixed(5)}, ${state.venueAnchor.lng.toFixed(5)} · Footprint ${state.venueAnchor.widthMeters}m × ${state.venueAnchor.heightMeters}m</p>
        </div>
        ${statusBadge('Live')}
      </div>
      <div class="panel-body">${renderVenueMap(state, ctx, { interactiveGps: true })}</div>
    </section>
  `;
}

function adminAnalyticsPage(state) {
  const hourly = [
    ['09h', 34],
    ['10h', 52],
    ['11h', 63],
    ['12h', 78],
    ['13h', 96],
    ['14h', 84],
    ['15h', 69],
    ['16h', 48]
  ];
  const mix = [
    ['Medical', 42],
    ['Crowd', 74],
    ['Security', 28],
    ['Infra', 36],
    ['Lost', 31],
    ['RFID', 22]
  ];
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Predictive Telemetry</span>
        <h1>Analytics &amp; Flow Intelligence</h1>
        <p>Entry throughput curves, incident distribution, and capacity risk modeling.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="export-audit-json">${icon('download')}<span>Export Report</span></button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom:16px">
      ${statCard({ label: 'Peak Entry Rate', value: '2,840/hr', sub: 'Achieved with NFC/RFID tap lanes', iconName: 'scan', tone: 'green' })}
      ${statCard({ label: 'Avg Dispatch SLA', value: '3.4 min', sub: '24% faster with GPS matching', iconName: 'activity', tone: 'green' })}
      ${statCard({ label: 'Offline Sync Rate', value: '100%', sub: 'Zero dropped scans during surge', iconName: 'wifi', tone: 'blue' })}
      ${statCard({ label: 'Reports / 1k Guests', value: '0.28', sub: 'Below 0.50 industry benchmark', iconName: 'file', tone: 'green' })}
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="chart-entry-title">
        <div class="panel-head"><h2 id="chart-entry-title" class="panel-title">Hourly RFID Gate Entry Load (%)</h2></div>
        <div class="panel-body">
          <div class="bar-chart" role="img" aria-label="Hourly entry load peaking at 96 percent at 13 hours">
            ${hourly
              .map(
                ([lbl, val]) => `
                <div class="bar-col">
                  <span class="bar-val mono">${val}%</span>
                  <div class="bar-fill" style="height:${val}%"></div>
                  <span class="bar-lbl">${lbl}</span>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="apple-panel" aria-labelledby="chart-mix-title">
        <div class="panel-head"><h2 id="chart-mix-title" class="panel-title">Incident Mix by Category</h2></div>
        <div class="panel-body">
          <div class="bar-chart" role="img" aria-label="Incident counts led by Crowd and Medical categories">
            ${mix
              .map(
                ([lbl, val]) => `
                <div class="bar-col">
                  <span class="bar-val mono">${val}</span>
                  <div class="bar-fill is-accent" style="height:${val}%"></div>
                  <span class="bar-lbl">${lbl}</span>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      </section>
    </div>
  `;
}

function adminPeoplePage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">RFID Credential Registry</span>
        <h1>Attendees, Wristbands &amp; Responders</h1>
        <p>Issue new RFID bands, revoke lost/stolen wristbands instantly, and view ICE safety flags.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="open-dialog" data-dialog="issue">${icon('plus')}<span>Issue Wristband</span></button>
      </div>
    </div>

    <section class="apple-panel" aria-labelledby="rfid-table-caption">
      <div class="panel-body">
        <div tabindex="0" role="region" aria-labelledby="rfid-table-caption" class="table-wrapper">
          <table>
            <caption id="rfid-table-caption">Registered RFID wristbands and live venue status</caption>
            <thead>
              <tr>
                <th scope="col">RFID Tag</th>
                <th scope="col">Attendee</th>
                <th scope="col">Tier</th>
                <th scope="col">Zone</th>
                <th scope="col">Status</th>
                <th scope="col">Safety / ICE</th>
                <th scope="col">Control</th>
              </tr>
            </thead>
            <tbody>
              ${state.attendees
                .map(
                  (a) => `
                  <tr>
                    <th scope="row" class="mono">${esc(a.rfid)}</th>
                    <td>${esc(a.name)}</td>
                    <td>${statusBadge(a.tier)}</td>
                    <td>${esc(a.zone)}</td>
                    <td>${statusBadge(a.status)}</td>
                    <td>${esc(a.risk)} · <span class="mono subtle">${esc(a.ice)}</span></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm" data-action="toggle-revoke" data-rfid="${esc(a.rfid)}">
                        ${esc(a.status === 'Revoked' ? 'Restore' : 'Revoke')}
                      </button>
                    </td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function adminAlertsPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Targeted Mass Notification</span>
        <h1>Broadcast Composer</h1>
        <p>Zone-scoped alerts across App Push, SMS, and Venue PA systems.</p>
      </div>
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="compose-title">
        <div class="panel-head"><h2 id="compose-title" class="panel-title">New Broadcast</h2></div>
        <form id="adminBroadcastForm" class="panel-body form-grid">
          <div>
            <label for="ad-sev">Severity</label>
            <select id="ad-sev" name="severity">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high" selected>High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label for="ad-zone">Target Zone</label>
            <select id="ad-zone" name="zone">
              <option>All zones</option>
              ${state.zones.map((z) => `<option>${esc(z.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="ad-audience">Audience</label>
            <select id="ad-audience" name="audience">
              <option>All attendees &amp; staff</option>
              <option>Main Stage zone only</option>
              <option>Field Staff &amp; Medical</option>
              <option>VIP Skydeck</option>
            </select>
          </div>
          <div>
            <label for="ad-channel">Channels</label>
            <select id="ad-channel" name="channel">
              <option>App, SMS, PA</option>
              <option>App &amp; Digital Signage</option>
              <option>Staff Radio + App</option>
            </select>
          </div>
          <div class="field-full">
            <label for="ad-title">Headline</label>
            <input id="ad-title" name="title" value="Use North Concourse for Main Stage egress" required />
          </div>
          <div class="field-full">
            <label for="ad-msg">Actionable Instruction</label>
            <textarea id="ad-msg" name="message" required>Follow green Vexor GPS markers toward North Concourse and East Relief Exit for rapid departure.</textarea>
          </div>
          <div class="field-full toolbar">
            <button type="submit" class="btn btn-primary">${icon('send')}<span>Send Targeted Alert</span></button>
          </div>
        </form>
      </section>

      <section class="apple-panel" aria-labelledby="alert-history-title">
        <div class="panel-head"><h2 id="alert-history-title" class="panel-title">Broadcast History</h2></div>
        <div class="panel-body stack-col">${state.alerts.map((a) => alertItem(a, { showAck: false })).join('')}</div>
      </section>
    </div>
  `;
}

function adminCompliancePage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Post-Event Regulatory Trail</span>
        <h1>Compliance &amp; Immutable Audit</h1>
        <p>Timestamped history of RFID gates, SOS dispatches, broadcasts, and threshold actions.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-outline" data-action="export-audit-csv">${icon('download')}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" data-action="export-audit-json">${icon('download')}<span>Export JSON</span></button>
      </div>
    </div>

    <section class="apple-panel" aria-labelledby="audit-table-caption">
      <div class="panel-body">
        <div tabindex="0" role="region" aria-labelledby="audit-table-caption" class="table-wrapper">
          <table>
            <caption id="audit-table-caption">Chronological operational audit trail</caption>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Actor</th>
                <th scope="col">Event Type</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              ${state.audit
                .map(
                  (a) => `
                  <tr>
                    <th scope="row" class="mono">${esc(a.time)}</th>
                    <td>${esc(a.actor)}</td>
                    <td>${statusBadge(a.type)}</td>
                    <td>${esc(a.action)}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}

function adminSettingsPage(state, storedTheme) {
  const s = state.settings;
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Policy &amp; Free Edge Deployment</span>
        <h1>Settings &amp; Scalability</h1>
        <p>Configure crowd thresholds, appearance, privacy rules, and zero-cost global hosting.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-outline" data-action="reset-demo">${icon('reset')}<span>Reset Demo Data</span></button>
      </div>
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="threshold-title">
        <div class="panel-head"><h2 id="threshold-title" class="panel-title">Crowd &amp; Privacy Guardrails</h2></div>
        <div class="panel-body stack-col">
          <div>
            <label for="capRange">Critical Density Threshold: <span id="capVal" class="mono">${s.capacityThreshold}%</span></label>
            <input id="capRange" type="range" min="60" max="98" value="${s.capacityThreshold}" data-action="set-threshold" />
          </div>
          ${settingSwitch('autoEscalate', 'Auto-Escalate Critical SOS', 'Promote unassigned critical alerts automatically after SLA threshold', s.autoEscalate)}
          ${settingSwitch('anonymous', 'Anonymous Attendee Reporting', 'Mask attendee identity from field stewards while keeping Command ICE access', s.anonymous)}
          ${settingSwitch('medicalPrivacy', 'Medical Privacy Redaction', 'Restrict sensitive medical notes to authorized Paramedic & Command tiers', s.medicalPrivacy)}
        </div>
      </section>

      <section class="apple-panel" aria-labelledby="theme-deploy-title">
        <div class="panel-head"><h2 id="theme-deploy-title" class="panel-title">Appearance &amp; Edge Deployment</h2></div>
        <div class="panel-body stack-col">
          <div>
            <label>Color Scheme</label>
            <div class="segmented" role="group" aria-label="Color theme preference">
              ${[
                ['system', 'System'],
                ['light', 'Light'],
                ['dark', 'Dark']
              ]
                .map(
                  ([val, lbl]) =>
                    `<button type="button" class="seg-btn ${(storedTheme || 'system') === val ? 'is-active' : ''}" data-action="set-theme" data-theme="${val}">${lbl}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="edge-box">
            <h3>Adaptive Low/High-Freq &amp; Zero-Crash Architecture (v${esc(state.appVersion)})</h3>
            <p class="edge-copy">
              Active Profile: <strong>${esc(state.manualPowerMode.toUpperCase())}</strong> · Rust native core (<code>core/vexor-core</code>) + Cloudflare Pages static edge bundle (<code>dist/</code>) + offline Service Worker (<code>sw.js</code>) + BLE/P2P Mesh store-and-forward (<strong>${state.meshPackets.length}</strong> relayed packets).
            </p>
            <pre class="code-mini" tabindex="0"><code>npm run build
npx wrangler pages deploy dist --project-name=vexor-web</code></pre>
          </div>
        </div>
      </section>
    </div>
  `;
}

function settingSwitch(key, title, desc, isOn) {
  return `
    <div class="switch-row">
      <button
        type="button"
        role="switch"
        aria-checked="${isOn}"
        class="apple-switch ${isOn ? 'is-on' : ''}"
        data-action="toggle-setting"
        data-key="${key}"
        aria-label="${esc(title)}"
      ></button>
      <div>
        <div class="strong">${esc(title)}</div>
        <p class="meta-text">${esc(desc)}</p>
      </div>
    </div>
  `;
}
