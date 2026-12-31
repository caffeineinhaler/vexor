import { VENUE_EDGES, VENUE_NODES } from '../engines/routing.js';
import { esc } from './icons.js';

/**
 * Interactive High-DPI SVG Venue Digital Twin.
 * Renders walkways, zone density heat halos, gates, responders, incidents,
 * Dijkstra safe routes, and live GPS coordinates with click-to-reposition support.
 */
export function renderVenueMap(state, ctx, { compact = false, interactiveGps = true } = {}) {
  const W = 1000;
  const H = 640;
  const px = (xPct) => ((xPct / 100) * W).toFixed(1);
  const py = (yPct) => ((yPct / 100) * H).toFixed(1);

  const nodeById = new Map(VENUE_NODES.map((n) => [n.id, n]));
  const edgesSvg = VENUE_EDGES.map(([aId, bId]) => {
    const a = nodeById.get(aId);
    const b = nodeById.get(bId);
    if (!a || !b) return '';
    return `<line x1="${px(a.x)}" y1="${py(a.y)}" x2="${px(b.x)}" y2="${py(b.y)}" class="map-corridor"/>`;
  }).join('');

  const zonesSvg = state.zones
    .map((z) => {
      const cx = px(z.x);
      const cy = py(z.y);
      const r = Math.max(54, Math.min(120, Math.round((z.radiusMeters || 60) * 1.45)));
      const cls =
        z.density >= (state.settings?.capacityThreshold || 85)
          ? 'is-critical'
          : z.density >= 65
            ? 'is-watch'
            : 'is-normal';
      return `
        <g class="map-zone ${cls}">
          <circle cx="${cx}" cy="${cy}" r="${r}" class="zone-halo"/>
          <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.56)}" class="zone-core"/>
          <rect x="${Number(cx) - 72}" y="${Number(cy) - 22}" width="144" height="44" rx="12" class="zone-pill"/>
          <text x="${cx}" y="${Number(cy) - 3}" text-anchor="middle" class="zone-label">${esc(z.name)}</text>
          <text x="${cx}" y="${Number(cy) + 14}" text-anchor="middle" class="zone-sub mono">${z.density}% · ${z.staff} staff</text>
        </g>
      `;
    })
    .join('');

  const route = ctx?.route;
  let routeSvg = '';
  if (route?.pathXY?.length > 1) {
    const pts = route.pathXY.map((p) => `${px(p.x)},${py(p.y)}`).join(' ');
    const target = route.targetNode;
    routeSvg = `
      <polyline points="${pts}" class="map-safe-route-glow"/>
      <polyline points="${pts}" class="map-safe-route"/>
      <circle cx="${px(target.x)}" cy="${py(target.y)}" r="16" class="route-target-ring"/>
    `;
  }

  const gatesSvg = state.gates
    .map((g) => {
      const gx = Number(px(g.x));
      const gy = Number(py(g.y));
      const gCls = g.state === 'Closed' ? 'is-closed' : g.state === 'Hold Entry' ? 'is-hold' : 'is-open';
      return `
        <g class="map-gate ${gCls}">
          <rect x="${gx - 42}" y="${gy - 14}" width="84" height="28" rx="8" class="gate-chip"/>
          <text x="${gx}" y="${gy + 4}" text-anchor="middle" class="gate-label">${esc(g.id)} · ${esc(g.state)}</text>
        </g>
      `;
    })
    .join('');

  const incidentsSvg = state.incidents
    .filter((i) => i.status !== 'Closed')
    .slice(0, 5)
    .map((i) => {
      const ix = px(i.x ?? 50);
      const iy = py(i.y ?? 50);
      return `
        <g class="map-incident">
          <circle cx="${ix}" cy="${iy}" r="18" class="incident-pulse"/>
          <circle cx="${ix}" cy="${iy}" r="7" class="incident-dot"/>
        </g>
      `;
    })
    .join('');

  const medSvg = state.resources
    .filter((r) => r.type === 'Medical' || r.type === 'Welfare')
    .map((r) => {
      const rx = Number(px(r.x ?? 50));
      const ry = Number(py(r.y ?? 50));
      const isMed = r.type === 'Medical';
      return `
        <g class="map-service ${isMed ? 'is-med' : 'is-water'}">
          <circle cx="${rx}" cy="${ry}" r="11" class="service-dot"/>
          <text x="${rx}" y="${ry + 4}" text-anchor="middle" class="service-glyph">${isMed ? '+' : 'W'}</text>
        </g>
      `;
    })
    .join('');

  const ux = Number(px(state.gps.x));
  const uy = Number(py(state.gps.y));
  const tagY = uy < 68 ? uy + 14 : uy - 34;
  const tagTextY = uy < 68 ? uy + 28 : uy - 20;
  const gpsPinSvg = `
    <g class="map-gps-pin">
      <circle cx="${ux}" cy="${uy}" r="28" class="gps-accuracy"/>
      <circle cx="${ux}" cy="${uy}" r="10" class="gps-ring"/>
      <circle cx="${ux}" cy="${uy}" r="6" class="gps-dot"/>
      <rect x="${ux - 38}" y="${tagY}" width="76" height="20" rx="6" class="gps-tag"/>
      <text x="${ux}" y="${tagTextY}" text-anchor="middle" class="gps-tag-text">YOU (GPS)</text>
    </g>
  `;

  return `
    <div class="venue-map-shell ${compact ? 'is-compact' : ''}">
      <svg
        class="venue-svg ${interactiveGps ? 'is-interactive' : ''}"
        viewBox="0 0 ${W} ${H}"
        role="img"
        aria-label="Live SafeFlow venue digital twin map showing zones, gates, safe GPS exit path, and your current position"
        ${interactiveGps ? 'data-action="map-move-gps"' : ''}
      >
        <defs>
          <pattern id="sfGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" class="map-grid-line"/>
          </pattern>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" class="map-bg"/>
        <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="20" fill="url(#sfGrid)" class="map-perimeter"/>
        ${edgesSvg}
        ${zonesSvg}
        ${routeSvg}
        ${medSvg}
        ${incidentsSvg}
        ${gatesSvg}
        ${gpsPinSvg}
      </svg>
      <div class="map-legend">
        <span><i class="dot dot-gps"></i>Your GPS</span>
        <span><i class="dot dot-route"></i>Safe Route</span>
        <span><i class="dot dot-warn"></i>Watch (65%+)</span>
        <span><i class="dot dot-crit"></i>Surge (85%+)</span>
        <span><i class="dot dot-med"></i>Medical (+)</span>
        ${interactiveGps ? '<span class="legend-hint">Click map to test GPS position</span>' : ''}
      </div>
    </div>
  `;
}
