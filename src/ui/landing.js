import { esc, icon, vexorLogo } from './icons.js';
import { scenarioPills, statusBadge, themeToggleButton } from './components.js';
import { renderVenueMap } from './venueMap.js';

export function renderLanding(state, ctx, storedTheme) {
  const openCount = state.incidents.filter((i) => i.status !== 'Closed').length;
  const maxZone = [...state.zones].sort((a, b) => b.density - a.density)[0];

  return `
    <div class="landing-shell">
      <header class="glass-topbar">
        <div class="brand-lockup">
          <div class="brand-emblem">${vexorLogo('landing')}</div>
          <div>
            <div class="brand-name">Vexor</div>
            <div class="brand-tag">Crowd Flow &amp; Safety OS</div>
          </div>
        </div>
        <div class="topbar-actions">
          ${scenarioPills(state.scenario)}
          <button type="button" class="btn btn-ghost btn-sm" data-action="open-dialog" data-dialog="tour">${icon('sparkles')}<span>Quick Tour</span></button>
          ${themeToggleButton(storedTheme)}
        </div>
      </header>

      <main id="main-content" tabindex="-1" class="landing-main">
        <section class="hero-grid" aria-labelledby="hero-title">
          <div class="hero-copy">
            <span class="eyebrow">GPS + RFID High-Density Venue Platform</span>
            <h1 id="hero-title">Entry, exit, and emergency response. Perfected for massive crowds.</h1>
            <p class="hero-lead">
              Built for stadiums, music festivals, and transit plazas. Vexor fuses sub-second RFID wristband gates, live device GPS geofencing, congestion-aware evacuation routing, and predictive crowd-crush command—all running crash-free on global edge infrastructure.
            </p>
            <div class="hero-cta-row">
              <button type="button" class="btn btn-primary btn-lg" data-action="launch-role" data-role="admin">
                ${icon('shield')}<span>Command Center</span>
              </button>
              <button type="button" class="btn btn-outline btn-lg" data-action="launch-role" data-role="user">
                ${icon('user')}<span>Attendee Pass &amp; GPS</span>
              </button>
              <button type="button" class="btn btn-outline btn-lg" data-action="launch-role" data-role="staff">
                ${icon('scan')}<span>RFID Gate Terminal</span>
              </button>
            </div>
            <dl class="hero-metrics">
              <div class="metric-pill">
                <dt>Checked-in Population</dt>
                <dd class="mono">${ctx.totalInside.toLocaleString()}</dd>
              </div>
              <div class="metric-pill">
                <dt>Peak Zone Density</dt>
                <dd class="mono">${maxZone ? `${maxZone.density}% · ${esc(maxZone.name)}` : 'Balanced'}</dd>
              </div>
              <div class="metric-pill">
                <dt>Active Incidents</dt>
                <dd class="mono">${openCount} live · ~3 min SLA</dd>
              </div>
            </dl>
          </div>

          <section class="apple-panel hero-preview" aria-labelledby="preview-title">
            <div class="panel-head">
              <div>
                <h2 id="preview-title" class="panel-title">Live Venue Digital Twin</h2>
                <p class="panel-sub">${esc(state.venueAnchor.name)} · Click map to simulate GPS movement</p>
              </div>
              ${statusBadge(maxZone?.density >= 85 ? 'Watch' : 'Operational')}
            </div>
            <div class="panel-body">
              ${renderVenueMap(state, ctx, { compact: true, interactiveGps: true })}
              ${
                ctx.route
                  ? `<div class="route-banner">
                       <div>
                         <strong>Safe GPS Route → ${esc(ctx.route.targetNode.label)}</strong>
                         <span class="meta-text mono">${ctx.route.distanceMeters} m · ${ctx.route.etaLabel} · Safety ${ctx.route.safetyScore}/100</span>
                       </div>
                       <button type="button" class="btn btn-ghost btn-sm" data-action="launch-role" data-role="user">${icon('navigation')}<span>Open Guidance</span></button>
                     </div>`
                  : ''
              }
            </div>
          </section>
        </section>

        <section class="section-block" aria-labelledby="portals-heading">
          <div class="section-header">
            <h2 id="portals-heading">Three dedicated workspaces. Zero friction.</h2>
            <p>Tailored for first-time festival guests, frontline gate stewards, and enterprise safety directors.</p>
          </div>
          <div class="grid-3">
            ${roleCard({
              role: 'user',
              badgeText: 'First-Time Ready',
              tone: 'blue',
              iconName: 'user',
              title: 'Attendee Experience',
              desc: 'Digital RFID/QR pass, real-time GPS zone lock, congestion-free exit routing, and one-tap SOS beacon.',
              bullets: ['Live GPS safe-exit pathfinder', 'One-tap GPS SOS + ICE lookup', 'Offline-cached emergency card']
            })}
            ${roleCard({
              role: 'staff',
              badgeText: 'Gate & Field Ops',
              tone: 'green',
              iconName: 'scan',
              title: 'RFID Gate & Field Portal',
              desc: 'Multi-modal Web NFC, USB/Bluetooth HID scanner, Camera QR, anti-passback, and offline gate queueing.',
              bullets: ['Anti-passback & revocation guard', 'Offline resilient scan sync', 'Live incident triage & checklists']
            })}
            ${roleCard({
              role: 'admin',
              badgeText: 'Enterprise Command',
              tone: 'amber',
              iconName: 'shield',
              title: 'Command Center',
              desc: 'Crowd-crush pressure forecasting, GPS anchor calibration, gate flow control, and compliance audit packs.',
              bullets: ['Minutes-to-threshold crush forecast', 'Zone-targeted multi-channel alerts', 'JSON & CSV regulatory audit export']
            })}
          </div>
        </section>

        <section class="section-block" aria-labelledby="blend-heading">
          <div class="section-header">
            <h2 id="blend-heading">Industry-proven capabilities, elevated.</h2>
            <p>Combines proven patterns from global venue platforms with resilient edge-native GPS and RFID intelligence.</p>
          </div>
          <div class="grid-4">
            ${featureTile('qr', 'Gate & Anti-Passback', 'RFID wristband tiering, duplicate-tap blocking, and lost-band instant revocation (inspired by Intellitix).')}
            ${featureTile('compass', 'Live GPS Geofencing', 'Real-time WGS84 projection onto any stadium blueprint with Haversine distance & ETA (inspired by Crowd Connected).')}
            ${featureTile('shieldAlert', 'SOS & Proximity Dispatch', 'One-tap emergency beacon matches closest idle responder by live meter distance (inspired by SafeZone).')}
            ${featureTile('activity', 'Crush Forecast & Offline Edge', 'Predicts minutes until critical density and runs 100% static on Cloudflare Edge without crashing.')}
          </div>
        </section>
      </main>
    </div>
  `;
}

function roleCard({ role, badgeText, tone, iconName, title, desc, bullets }) {
  return `
    <article class="role-card">
      <div class="role-card-top">
        <div class="portal-badge">${icon(iconName, 'icon-lg')}</div>
        ${statusBadge(badgeText)}
      </div>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
      <ul class="check-list">
        ${bullets.map((b) => `<li>${icon('checkCircle')}<span>${esc(b)}</span></li>`).join('')}
      </ul>
      <button type="button" class="btn btn-${tone === 'blue' ? 'primary' : 'outline'} btn-full" data-action="launch-role" data-role="${role}">
        <span>Open ${esc(title)}</span>${icon('chevronRight')}
      </button>
    </article>
  `;
}

function featureTile(iconName, title, copy) {
  return `
    <article class="feature-tile">
      <div class="stat-icon">${icon(iconName)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(copy)}</p>
    </article>
  `;
}
