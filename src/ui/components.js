import { esc, icon } from './icons.js';
import { calculateZonePressure } from '../engines/telemetry.js';

export function badge(label, tone = 'muted') {
  return `<span class="badge badge-${esc(tone)}">${esc(label)}</span>`;
}

export function statusTone(value) {
  const v = String(value || '').toLowerCase();
  if (
    v.includes('critical') ||
    v.includes('high') ||
    v.includes('denied') ||
    v.includes('revoked') ||
    v.includes('closed') && v.includes('gate')
  ) {
    return 'red';
  }
  if (
    v.includes('medium') ||
    v.includes('watch') ||
    v.includes('triage') ||
    v.includes('assigned') ||
    v.includes('responding') ||
    v.includes('progress') ||
    v.includes('hold') ||
    v.includes('warn') ||
    v.includes('elevated')
  ) {
    return 'amber';
  }
  if (
    v.includes('low') ||
    v.includes('normal') ||
    v.includes('open') ||
    v.includes('available') ||
    v.includes('active') ||
    v.includes('ready') ||
    v.includes('approved') ||
    v.includes('verified') ||
    v.includes('completed') ||
    v.includes('inside') ||
    v.includes('closed') ||
    v.includes('on track') ||
    v.includes('operational')
  ) {
    return 'green';
  }
  if (v.includes('vip') || v.includes('all-access')) return 'blue';
  return 'muted';
}

export function statusBadge(value) {
  return badge(value, statusTone(value));
}

export function statCard({ label, value, sub, iconName, tone = 'muted', badgeText = null }) {
  return `
    <article class="stat-card">
      <div class="stat-head">
        <div class="stat-icon">${icon(iconName)}</div>
        ${badgeText ? badge(badgeText, tone) : ''}
      </div>
      <div class="stat-value mono">${esc(value)}</div>
      <div class="stat-label">${esc(label)}</div>
      <p class="stat-sub">${esc(sub)}</p>
    </article>
  `;
}

export function themeToggleButton(storedTheme) {
  const mode = storedTheme || 'system';
  const label = mode === 'dark' ? 'Dark' : mode === 'light' ? 'Light' : 'Auto';
  const ico = mode === 'dark' ? 'moon' : mode === 'light' ? 'sun' : 'monitor';
  return `<button type="button" class="btn btn-ghost btn-sm" data-action="cycle-theme" aria-label="Theme mode: ${label}. Click to switch theme">${icon(ico)}<span>${label}</span></button>`;
}

export function scenarioPills(current) {
  const items = [
    ['normal', 'Normal Flow'],
    ['surge', 'Stage Surge'],
    ['evacuation', 'Evac Drill']
  ];
  return `
    <div class="segmented" role="group" aria-label="Live venue scenario presets">
      ${items
        .map(
          ([key, label]) =>
            `<button type="button" class="seg-btn ${current === key ? 'is-active' : ''}" data-action="scenario" data-scenario="${key}" aria-pressed="${current === key}">${esc(label)}</button>`
        )
        .join('')}
    </div>
  `;
}

export function alertItem(a, { showAck = true } = {}) {
  return `
    <article class="row-card ${a.read ? '' : 'is-unread'}">
      <div class="row-main">
        <div class="row-top">
          <div class="row-title-wrap">
            <span class="mono subtle">${esc(a.id)} · ${esc(a.time)}</span>
            <h3>${esc(a.title)}</h3>
          </div>
          ${statusBadge(a.severity)}
        </div>
        <p class="row-copy">${esc(a.message)}</p>
        <div class="chip-row">
          ${badge(a.zone, 'muted')}
          ${badge(a.channel, 'blue')}
          <span class="meta-text mono">${esc(a.ack)}% acknowledged</span>
        </div>
        <div class="meter-track" aria-hidden="true"><span style="--val:${Math.min(100, Math.max(0, a.ack))}%"></span></div>
      </div>
      ${
        showAck
          ? `<div class="row-actions">
               <button type="button" class="btn ${a.read ? 'btn-ghost' : 'btn-primary'} btn-sm" data-action="ack-alert" data-id="${esc(a.id)}">
                 ${icon('check')}<span>${a.read ? 'Acked' : 'Acknowledge'}</span>
               </button>
             </div>`
          : ''
      }
    </article>
  `;
}

export function incidentRow(inc, { showAdvance = false } = {}) {
  return `
    <article class="row-card">
      <div class="row-main">
        <div class="row-top">
          <div class="row-title-wrap">
            <span class="mono subtle">${esc(inc.id)} · ${esc(inc.created)} · SLA ${esc(inc.sla)}</span>
            <h3>${esc(inc.type)} — ${esc(inc.zone)}</h3>
          </div>
          <div class="chip-row">
            ${statusBadge(inc.severity)}
            ${statusBadge(inc.status)}
          </div>
        </div>
        <p class="row-copy">${esc(inc.description)}</p>
        <div class="chip-row">
          <span class="meta-text">${icon('map')} ${esc(inc.location)}</span>
          <span class="meta-text">${icon('user')} ${esc(inc.owner)}</span>
          <span class="meta-text subtle">${esc(inc.reporter)}</span>
        </div>
      </div>
      ${
        showAdvance && inc.status !== 'Closed'
          ? `<div class="row-actions">
               <button type="button" class="btn btn-ghost btn-sm" data-action="advance-incident" data-id="${esc(inc.id)}">
                 ${icon('check')}<span>Advance</span>
               </button>
             </div>`
          : ''
      }
    </article>
  `;
}

export function zonePressureCard(zone, threshold) {
  const p = calculateZonePressure(zone, threshold);
  const etaText =
    p.minutesToThreshold === 0
      ? 'At critical threshold'
      : p.minutesToThreshold !== null
        ? `~${p.minutesToThreshold} min to ${threshold}%`
        : 'Outflow balanced';
  return `
    <article class="zone-card">
      <div class="zone-head">
        <div>
          <h3>${esc(zone.name)}</h3>
          <span class="meta-text mono">${p.currentHeadcount.toLocaleString()} / ${zone.capacity.toLocaleString()} guests</span>
        </div>
        ${statusBadge(p.level)}
      </div>
      <div class="zone-metrics">
        <span class="stat-value-sm mono">${zone.density}%</span>
        <span class="meta-text mono">${p.peoplePerSqm} ppl/m² · ${p.netInflowPerMin >= 0 ? '+' : ''}${p.netInflowPerMin}/min</span>
      </div>
      <div class="meter-track ${p.level === 'Critical' ? 'is-danger' : p.level === 'Watch' ? 'is-warn' : ''}">
        <span style="--val:${Math.min(100, zone.density)}%"></span>
      </div>
      <div class="zone-foot">
        <span class="meta-text">${esc(etaText)}</span>
        <span class="meta-text">${zone.staff} staff · ${esc(zone.response)}</span>
      </div>
    </article>
  `;
}

export function resourceCard(r) {
  return `
    <article class="resource-card">
      <div class="zone-head">
        <div>
          <h3>${esc(r.name)}</h3>
          <span class="meta-text">${esc(r.type)} · ${esc(r.zone)}</span>
        </div>
        ${statusBadge(r.status)}
      </div>
      <div class="meter-track"><span style="--val:${Math.min(100, r.stock)}%"></span></div>
      <div class="zone-foot">
        <span class="meta-text mono">Readiness ${r.stock}%</span>
        <span class="meta-text mono">ETA ${esc(r.eta)}</span>
      </div>
    </article>
  `;
}
