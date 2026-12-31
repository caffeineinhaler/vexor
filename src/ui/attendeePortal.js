import { esc, icon } from './icons.js';
import { alertItem, badge, resourceCard, statCard, statusBadge } from './components.js';
import { renderVenueMap } from './venueMap.js';

export function renderAttendeePage(state, ctx) {
  const page = state.page || 'overview';
  if (page === 'report') return attendeeReportPage(state);
  if (page === 'alerts') return attendeeAlertsPage(state);
  if (page === 'resources') return attendeeResourcesPage(state, ctx);
  return attendeeOverviewPage(state, ctx);
}

function attendeeOverviewPage(state, ctx) {
  const currentZone = ctx.zoneMatch.zone;
  const route = ctx.route;
  const unread = state.alerts.filter((a) => !a.read).length;

  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Attendee Safety Hub</span>
        <h1>Welcome, ${esc(state.user.name)}</h1>
        <p>Your live GPS position, digital RFID wristband pass, and safest crowd-free exit routes.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-danger" data-action="open-dialog" data-dialog="sos">
          ${icon('shieldAlert')}<span>Emergency SOS</span>
        </button>
        <button type="button" class="btn btn-primary" data-action="nav" data-page="report">
          ${icon('plus')}<span>Report Issue</span>
        </button>
      </div>
    </div>

    <div class="gps-strip apple-panel">
      <div class="gps-strip-info">
        <div class="stat-icon">${icon('compass')}</div>
        <div>
          <div class="strong">${esc(state.gps.status)} · ${badge(ctx.radioProfile.label, ctx.radioProfile.mode === 'high' ? 'red' : ctx.radioProfile.mode === 'balanced' ? 'amber' : 'green')}</div>
          <div class="meta-text mono">
            Lat ${state.gps.lat.toFixed(5)} · Lng ${state.gps.lng.toFixed(5)} · ${esc(ctx.radioProfile.rfBand)} (${ctx.radioProfile.gpsIntervalMs / 1000}s GNSS · Battery ${state.battery.pct}%)
          </div>
        </div>
      </div>
      <div class="toolbar">
        <div class="segmented" role="group" aria-label="Power and frequency mode">
          ${[
            ['auto', 'Auto RF'],
            ['low', 'Low-Freq Eco'],
            ['high', 'High-Freq']
          ]
            .map(
              ([m, lbl]) =>
                `<button type="button" class="seg-btn ${state.manualPowerMode === m ? 'is-active' : ''}" data-action="set-power-mode" data-mode="${m}">${lbl}</button>`
            )
            .join('')}
        </div>
        <button type="button" class="btn ${state.gps.mode === 'live' ? 'btn-primary' : 'btn-outline'} btn-sm" data-action="toggle-live-gps">
          ${icon('navigation')}<span>${state.gps.mode === 'live' ? 'Stop GPS' : 'Real GPS'}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="dead-reckoning-step">
          ${icon('compass')}<span>Indoor Step (+12m)</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="mesh-relay-sos">
          ${icon('radio')}<span>Mesh Relay</span>
        </button>
      </div>
    </div>

    <div class="grid-4" style="margin-top:16px">
      ${statCard({
        label: 'Current Zone',
        value: currentZone ? `${currentZone.density}%` : 'Safe',
        sub: currentZone ? `${currentZone.name} · ${currentZone.staff} stewards` : 'Venue perimeter',
        iconName: 'map',
        badgeText: currentZone?.density >= 85 ? 'Surge' : currentZone?.density >= 65 ? 'Watch' : 'Clear',
        tone: currentZone?.density >= 85 ? 'red' : currentZone?.density >= 65 ? 'amber' : 'green'
      })}
      ${statCard({
        label: 'Nearest Safe Exit',
        value: route ? route.etaLabel : '2 min',
        sub: route ? `${route.targetNode.label} (${route.distanceMeters} m)` : 'East Relief Exit',
        iconName: 'navigation',
        badgeText: route ? `Safety ${route.safetyScore}%` : 'Open',
        tone: 'green'
      })}
      ${statCard({
        label: 'Nearest Medical',
        value: ctx.nearestMedical ? `${ctx.nearestMedical.distanceMeters} m` : '120 m',
        sub: ctx.nearestMedical ? `${ctx.nearestMedical.item.name} · ${ctx.nearestMedical.etaLabel}` : 'First Aid ready',
        iconName: 'lifeBuoy',
        badgeText: 'Available',
        tone: 'green'
      })}
      ${statCard({
        label: 'Safety Alerts',
        value: `${unread} Unread`,
        sub: `${state.myReports.length} personal reports tracked`,
        iconName: 'bell',
        badgeText: unread > 0 ? 'Action' : 'Clear',
        tone: unread > 0 ? 'amber' : 'green'
      })}
    </div>

    <div class="grid-2-asym" style="margin-top:16px">
      <section class="apple-panel" aria-labelledby="wayfinding-title">
        <div class="panel-head">
          <div>
            <h2 id="wayfinding-title" class="panel-title">GPS Safe Wayfinding &amp; Digital Twin</h2>
            <p class="panel-sub">Click anywhere on the map to preview live GPS route recalculation</p>
          </div>
          <div class="segmented" role="group" aria-label="Wayfinding destination">
            ${[
              ['exit', 'Safe Exit'],
              ['medical', 'Medical'],
              ['water', 'Water']
            ]
              .map(
                ([goal, label]) =>
                  `<button type="button" class="seg-btn ${state.gps.routeGoal === goal ? 'is-active' : ''}" data-action="route-goal" data-goal="${goal}">${label}</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="panel-body">
          ${renderVenueMap(state, ctx, { interactiveGps: true })}
          ${
            route
              ? `<div class="route-steps">
                   <div class="route-summary">
                     <strong>${esc(route.targetNode.label)}</strong>
                     <span class="mono">${route.distanceMeters} m · ${route.etaLabel}</span>
                     ${
                       route.avoidedZones.length > 0
                         ? badge(`Avoids ${route.avoidedZones.join(', ')}`, 'green')
                         : ''
                     }
                   </div>
                   <ol class="step-pills">
                     ${route.steps.map((s) => `<li><span class="step-num">${s.step}</span>${esc(s.label)}</li>`).join('')}
                   </ol>
                 </div>`
              : ''
          }
        </div>
      </section>

      <div class="stack-col">
        <section class="apple-panel pass-card" aria-labelledby="pass-title">
          <div class="panel-head">
            <div>
              <h2 id="pass-title" class="panel-title">Digital RFID Wristband Pass</h2>
              <p class="panel-sub">Works offline for rapid gate &amp; medical verification</p>
            </div>
            ${statusBadge(state.user.tier)}
          </div>
          <div class="panel-body pass-layout">
            <div class="qr-frame" data-qr-code="${esc(state.user.rfid)}" aria-label="QR wristband pass for ${esc(state.user.rfid)}"></div>
            <dl class="pass-meta">
              <div><dt>Tag ID</dt><dd class="mono strong">${esc(state.user.rfid)}</dd></div>
              <div><dt>NFC UID</dt><dd class="mono">${esc(state.user.nfcUid)}</dd></div>
              <div><dt>Seat / Sector</dt><dd>${esc(state.user.seat)}</dd></div>
              <div><dt>ICE Contact</dt><dd class="mono">${esc(state.user.emergencyContact)}</dd></div>
            </dl>
          </div>
        </section>

        <section class="apple-panel" aria-labelledby="priority-alert-title">
          <div class="panel-head">
            <div>
              <h2 id="priority-alert-title" class="panel-title">Latest Venue Notice</h2>
              <p class="panel-sub">Verified broadcast from Command</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-action="nav" data-page="alerts">All Alerts</button>
          </div>
          <div class="panel-body">
            ${state.alerts[0] ? alertItem(state.alerts[0]) : '<p class="meta-text">No active notices.</p>'}
          </div>
        </section>
      </div>
    </div>
  `;
}

function attendeeReportPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Direct Command Link</span>
        <h1>Report an Incident</h1>
        <p>Automatically attaches your verified zone &amp; GPS lock so responders reach you faster.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-danger" data-action="open-dialog" data-dialog="sos">${icon('shieldAlert')}<span>Instant SOS</span></button>
        <button type="button" class="btn btn-outline" data-action="nav" data-page="overview">${icon('shield')}<span>Back to Hub</span></button>
      </div>
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="report-form-title">
        <div class="panel-head">
          <div>
            <h2 id="report-form-title" class="panel-title">Incident Details</h2>
            <p class="panel-sub">GPS Coordinates: ${state.gps.lat.toFixed(5)}, ${state.gps.lng.toFixed(5)}</p>
          </div>
          ${statusBadge('Encrypted')}
        </div>
        <form id="userIncidentForm" class="panel-body form-grid">
          <div>
            <label for="u-type">Category</label>
            <select id="u-type" name="type" required>
              <option>Medical</option>
              <option>Crowd Risk</option>
              <option>Security</option>
              <option>Harassment</option>
              <option>Fire or Smoke</option>
              <option>Infrastructure</option>
              <option>Lost Property</option>
              <option>Accessibility Support</option>
            </select>
          </div>
          <div>
            <label for="u-sev">Severity</label>
            <select id="u-sev" name="severity" required>
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label for="u-zone">Zone</label>
            <select id="u-zone" name="zone" required>
              ${state.zones.map((z) => `<option>${esc(z.name)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="u-people">People Affected</label>
            <input id="u-people" name="affected" placeholder="e.g. 1 person, small group" />
          </div>
          <div class="field-full">
            <label for="u-loc">Landmark / Specific Location</label>
            <input id="u-loc" name="location" placeholder="e.g. Near Vendor Stall 3, Main Stage Left" required />
          </div>
          <div class="field-full">
            <label for="u-desc">What happened?</label>
            <textarea id="u-desc" name="description" placeholder="Describe symptoms, crowd pressure, or safety hazard..." required></textarea>
          </div>
          <div class="field-full switch-row">
            <button
              type="button"
              role="switch"
              aria-checked="${state.anonymous}"
              class="apple-switch ${state.anonymous ? 'is-on' : ''}"
              data-action="toggle-anon"
              aria-label="Submit anonymously"
            ></button>
            <div>
              <div class="strong">Submit anonymously</div>
              <p class="meta-text">Hides your RFID profile from field stewards; retained strictly for life-safety dispatch.</p>
            </div>
          </div>
          <div class="field-full toolbar">
            <button type="submit" class="btn btn-primary">${icon('send')}<span>Submit Report</span></button>
            <button type="reset" class="btn btn-outline">${icon('x')}<span>Clear</span></button>
          </div>
        </form>
      </section>

      <section class="apple-panel" aria-labelledby="my-reports-title">
        <div class="panel-head">
          <div>
            <h2 id="my-reports-title" class="panel-title">My Submitted Reports</h2>
            <p class="panel-sub">Real-time status tracking from Command</p>
          </div>
        </div>
        <div class="panel-body stack-col">
          ${state.myReports
            .map(
              (r) => `
              <article class="row-card">
                <div class="row-main">
                  <div class="row-top">
                    <h3>${esc(r.id)} · ${esc(r.type)}</h3>
                    ${statusBadge(r.status)}
                  </div>
                  <p class="row-copy">${esc(r.summary)} · ${esc(r.time)}</p>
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

function attendeeAlertsPage(state) {
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Verified Safety Channel</span>
        <h1>Alerts &amp; Crowd Notices</h1>
        <p>Zone-targeted safety broadcasts with live acknowledgement sync.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-primary" data-action="ack-all">${icon('check')}<span>Acknowledge All</span></button>
      </div>
    </div>
    <div class="grid-3" style="margin-bottom:16px">
      ${statCard({ label: 'Unread', value: state.alerts.filter((a) => !a.read).length, sub: 'Pending your review', iconName: 'bell', tone: 'amber' })}
      ${statCard({ label: 'High / Critical', value: state.alerts.filter((a) => ['high', 'critical'].includes(a.severity)).length, sub: 'Priority instructions', iconName: 'alert', tone: 'red' })}
      ${statCard({ label: 'Avg Ack Rate', value: '88%', sub: 'Venue-wide compliance', iconName: 'checkCircle', tone: 'green' })}
    </div>
    <section class="apple-panel" aria-label="Safety alert feed">
      <div class="panel-body stack-col">
        ${state.alerts.map((a) => alertItem(a)).join('')}
      </div>
    </section>
  `;
}

function attendeeResourcesPage(state, ctx) {
  const contacts = [
    ['National Emergency', '112', 'Life-safety emergency dispatch'],
    ['On-Site Paramedics', '108', 'Ambulance & trauma posts Alpha/Bravo'],
    ['Fire & Evacuation', '101', 'Smoke, fire & egress marshals'],
    ['Venue Accessibility Desk', '+91 22 4000 1188', 'Wheelchair escort & sensory quiet room']
  ];
  return `
    <div class="page-head">
      <div>
        <span class="eyebrow">Offline-Ready Directory</span>
        <h1>Safe Routes &amp; Support Points</h1>
        <p>Medical tents, hydration stations, open emergency exits, and direct emergency numbers.</p>
      </div>
      <div class="toolbar">
        <button type="button" class="btn btn-danger" data-action="open-dialog" data-dialog="sos">${icon('shieldAlert')}<span>Emergency SOS</span></button>
      </div>
    </div>

    <div class="grid-2">
      <section class="apple-panel" aria-labelledby="res-map-title">
        <div class="panel-head">
          <div>
            <h2 id="res-map-title" class="panel-title">Interactive Support Map</h2>
            <p class="panel-sub">Shows nearest medical posts, hydration &amp; open exits</p>
          </div>
        </div>
        <div class="panel-body">${renderVenueMap(state, ctx, { interactiveGps: true })}</div>
      </section>

      <section class="apple-panel" aria-labelledby="hotline-title">
        <div class="panel-head">
          <div>
            <h2 id="hotline-title" class="panel-title">Emergency Hotlines</h2>
            <p class="panel-sub">Available even during cellular congestion</p>
          </div>
        </div>
        <div class="panel-body stack-col">
          ${contacts
            .map(
              ([name, num, sub]) => `
              <article class="row-card">
                <div class="row-main">
                  <h3>${esc(name)}</h3>
                  <p class="row-copy">${esc(sub)}</p>
                </div>
                <a class="btn btn-outline btn-sm mono" href="tel:${esc(num)}">${icon('phone')}<span>${esc(num)}</span></a>
              </article>
            `
            )
            .join('')}
        </div>
      </section>
    </div>

    <section class="apple-panel" style="margin-top:16px" aria-labelledby="station-list-title">
      <div class="panel-head">
        <div>
          <h2 id="station-list-title" class="panel-title">Live Venue Resources</h2>
          <p class="panel-sub">Real-time readiness &amp; stock telemetry</p>
        </div>
      </div>
      <div class="panel-body grid-3">${state.resources.map(resourceCard).join('')}</div>
    </section>
  `;
}
