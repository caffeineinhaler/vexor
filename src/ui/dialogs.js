import { esc, icon } from './icons.js';

/**
 * Native <dialog> modal manager following Modern Web Guidance:
 * - showModal() for focus containment & inert background
 * - closedby="any" + pointer-bounds light-dismiss fallback
 * - <form method="dialog"> for clean cancellation
 */

export function renderDialogContent(kind, state, ctx) {
  if (kind === 'tour') {
    return `
      <div class="dialog-head">
        <div>
          <span class="eyebrow">2-Minute Walkthrough</span>
          <h1 id="dialog-title">How SafeFlow Works</h1>
        </div>
        <form method="dialog"><button type="submit" class="icon-btn" aria-label="Close walkthrough">${icon('x')}</button></form>
      </div>
      <div class="dialog-body grid-3-compact">
        <article class="tour-step">
          <div class="stat-icon">${icon('qr')}</div>
          <h2>1. Tap In & Digital Pass</h2>
          <p>Attendees tap their RFID/NFC wristband or scan their QR pass at entry gates—validating VIP tiers, preventing duplicate passback, and working offline if cell towers congest.</p>
        </article>
        <article class="tour-step">
          <div class="stat-icon">${icon('compass')}</div>
          <h2>2. Live GPS & Safe Routing</h2>
          <p>Real device GPS locks onto the calibrated venue blueprint. Weighted Dijkstra routing guides guests away from 85%+ crowd bottlenecks toward open exits or medical aid.</p>
        </article>
        <article class="tour-step">
          <div class="stat-icon">${icon('shieldAlert')}</div>
          <h2>3. Instant SOS & Command</h2>
          <p>One-tap SOS attaches GPS coordinates and RFID medical info, auto-dispatches the nearest responder, and forecasts crowd crush pressure before bottlenecks occur.</p>
        </article>
      </div>
      <div class="dialog-foot">
        <button type="button" class="btn btn-outline" data-action="launch-role" data-role="user">${icon('user')} Try Attendee Portal</button>
        <button type="button" class="btn btn-outline" data-action="launch-role" data-role="staff">${icon('scan')} Try Gate Scanner</button>
        <button type="button" class="btn btn-primary" data-action="launch-role" data-role="admin">${icon('shield')} Open Command Center</button>
      </div>
    `;
  }

  if (kind === 'sos') {
    const zoneName = ctx.zoneMatch.zone?.name || 'Venue Grounds';
    const med = ctx.nearestMedical;
    return `
      <div class="dialog-head">
        <div>
          <span class="eyebrow eyebrow-danger">Emergency Beacon</span>
          <h1 id="dialog-title">Send Live GPS SOS?</h1>
        </div>
        <form method="dialog"><button type="submit" class="icon-btn" aria-label="Cancel SOS">${icon('x')}</button></form>
      </div>
      <form id="sosConfirmForm" class="dialog-body form-stack">
        <div class="sos-preview">
          <div><strong>Zone:</strong> ${esc(zoneName)}</div>
          <div class="mono"><strong>GPS:</strong> ${state.gps.lat.toFixed(5)}, ${state.gps.lng.toFixed(5)} (±${state.gps.accuracy}m)</div>
          <div><strong>RFID Badge:</strong> ${esc(state.user.rfid)} (${esc(state.user.name)})</div>
          ${med ? `<div><strong>Nearest Responder:</strong> ${esc(med.item.name)} · ${med.distanceMeters} m (${med.etaLabel})</div>` : ''}
        </div>
        <div>
          <label for="sos-category">Emergency Type</label>
          <select id="sos-category" name="category">
            <option value="Medical SOS">Medical Emergency</option>
            <option value="Crowd Crush SOS">Crowd Surge / Crush Risk</option>
            <option value="Security SOS">Security / Harassment Threat</option>
            <option value="Fire / Hazard SOS">Fire, Smoke, or Structural Hazard</option>
          </select>
        </div>
        <div>
          <label for="sos-note">Details (optional)</label>
          <textarea id="sos-note" name="note" rows="2" placeholder="Describe what happened or mobility needs..."></textarea>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn btn-ghost" data-action="close-dialog" autofocus>Cancel</button>
          <button type="submit" class="btn btn-danger">${icon('shieldAlert')} Dispatch Emergency SOS</button>
        </div>
      </form>
    `;
  }

  if (kind === 'calibrate') {
    const a = state.venueAnchor;
    return `
      <div class="dialog-head">
        <div>
          <span class="eyebrow">GPS Digital Twin</span>
          <h1 id="dialog-title">Calibrate Venue GPS Anchor</h1>
        </div>
        <form method="dialog"><button type="submit" class="icon-btn" aria-label="Close calibration">${icon('x')}</button></form>
      </div>
      <form id="calibrateForm" class="dialog-body form-grid">
        <div class="field-full">
          <label for="cal-name">Venue Name</label>
          <input id="cal-name" name="name" value="${esc(a.name)}" required />
        </div>
        <div>
          <label for="cal-lat">Center Latitude (WGS84)</label>
          <input id="cal-lat" name="lat" type="number" step="0.000001" value="${esc(a.lat)}" required />
        </div>
        <div>
          <label for="cal-lng">Center Longitude (WGS84)</label>
          <input id="cal-lng" name="lng" type="number" step="0.000001" value="${esc(a.lng)}" required />
        </div>
        <div>
          <label for="cal-w">Venue Width (meters)</label>
          <input id="cal-w" name="widthMeters" type="number" min="100" max="5000" value="${esc(a.widthMeters)}" required />
        </div>
        <div>
          <label for="cal-h">Venue Depth (meters)</label>
          <input id="cal-h" name="heightMeters" type="number" min="100" max="5000" value="${esc(a.heightMeters)}" required />
        </div>
        <div class="dialog-foot field-full">
          <button type="button" class="btn btn-outline" data-action="anchor-to-current-gps">${icon('compass')} Use Current Device GPS</button>
          <button type="submit" class="btn btn-primary">${icon('check')} Save Venue Calibration</button>
        </div>
      </form>
    `;
  }

  if (kind === 'issue') {
    return `
      <div class="dialog-head">
        <div>
          <span class="eyebrow">RFID Provisioning</span>
          <h1 id="dialog-title">Issue New RFID Wristband</h1>
        </div>
        <form method="dialog"><button type="submit" class="icon-btn" aria-label="Close wristband form">${icon('x')}</button></form>
      </div>
      <form id="issueWristbandForm" class="dialog-body form-grid">
        <div class="field-full">
          <label for="wb-name">Attendee / Staff Name</label>
          <input id="wb-name" name="name" placeholder="e.g. Mira Deshmukh" required autofocus />
        </div>
        <div>
          <label for="wb-tier">Access Tier</label>
          <select id="wb-tier" name="tier">
            <option value="GA">GA (General Admission)</option>
            <option value="VIP">VIP</option>
            <option value="All-Access">All-Access</option>
            <option value="Staff">Staff</option>
            <option value="Medical">Medical</option>
          </select>
        </div>
        <div>
          <label for="wb-ice">Emergency ICE Phone</label>
          <input id="wb-ice" name="ice" type="tel" autocomplete="tel" placeholder="+91 98..." />
        </div>
        <div class="field-full">
          <label for="wb-med">Medical / Accessibility Flag (optional)</label>
          <input id="wb-med" name="medicalNote" placeholder="e.g. EpiPen carrier, wheelchair escort" />
        </div>
        <div class="dialog-foot field-full">
          <button type="button" class="btn btn-ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn btn-primary">${icon('plus')} Activate Wristband</button>
        </div>
      </form>
    `;
  }

  return '';
}

export function attachLightDismissFallback(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) dialog.close();
  });
}
