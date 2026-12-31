import { findNearestByGPS } from './gps.js';

/**
 * Crowd Crush Forecasting, SLA Analytics, and Post-Event Audit Export Engine.
 */

/**
 * Compute Crowd Crush Pressure index (people/m² and forecast minutes until threshold).
 */
export function calculateZonePressure(zone, thresholdPct = 85) {
  const density = Number(zone.density) || 0;
  const capacity = Math.max(100, Number(zone.capacity) || 3000);
  const areaSqm = Math.max(50, Number(zone.areaSqm) || 800);
  const currentHeadcount = Math.round((density / 100) * capacity);
  const peoplePerSqm = Number((currentHeadcount / areaSqm).toFixed(2));
  const netInflowPerMin = (Number(zone.inflowPerMin) || 0) - (Number(zone.outflowPerMin) || 0);

  let minutesToThreshold = null;
  if (density >= thresholdPct) {
    minutesToThreshold = 0;
  } else if (netInflowPerMin > 0) {
    const remainingHeadcount = ((thresholdPct - density) / 100) * capacity;
    minutesToThreshold = Math.max(1, Math.round(remainingHeadcount / netInflowPerMin));
  }

  let level = 'Normal';
  if (density >= thresholdPct || peoplePerSqm >= 4.0) {
    level = 'Critical';
  } else if (density >= thresholdPct - 15 || (minutesToThreshold !== null && minutesToThreshold <= 12)) {
    level = 'Watch';
  }

  return {
    currentHeadcount,
    peoplePerSqm,
    netInflowPerMin,
    minutesToThreshold,
    level
  };
}

/**
 * Generate real-time operational recommendations blending InSite thresholds + Halo triage.
 */
export function generateCommandRecommendations(state) {
  const recs = [];
  const threshold = Number(state.settings?.capacityThreshold) || 85;

  for (const zone of state.zones || []) {
    const p = calculateZonePressure(zone, threshold);
    if (p.level === 'Critical') {
      recs.push({
        id: `REC-${zone.id}`,
        severity: 'critical',
        title: `Divert inflow away from ${zone.name}`,
        detail: `${zone.density}% capacity (${p.peoplePerSqm} ppl/m²). Open relief route and hold inbound gates.`
      });
    } else if (p.minutesToThreshold !== null && p.minutesToThreshold <= 15) {
      recs.push({
        id: `REC-${zone.id}`,
        severity: 'medium',
        title: `${zone.name} reaching ${threshold}% in ~${p.minutesToThreshold} min`,
        detail: `Net inflow +${p.netInflowPerMin}/min. Pre-position 2 stewards at ${zone.gate}.`
      });
    }
  }

  const unassignedCritical = (state.incidents || []).filter(
    (i) => i.status === 'Triage' && (i.severity === 'critical' || i.severity === 'high')
  );
  for (const inc of unassignedCritical) {
    const nearest = findNearestByGPS(
      { x: inc.x ?? 50, y: inc.y ?? 50 },
      state.staff || [],
      state.venueAnchor,
      (s) => s.status !== 'Responding'
    );
    recs.push({
      id: `REC-${inc.id}`,
      severity: 'critical',
      title: `Dispatch nearest unit to ${inc.id} (${inc.zone})`,
      detail: nearest
        ? `${nearest.item.name} (${nearest.item.role}) is ${nearest.distanceMeters} m away (ETA ${nearest.etaLabel}).`
        : 'All responders currently tasked — escalate to Command reserve.'
    });
  }

  if ((state.offlineScanQueue || []).length > 0) {
    recs.push({
      id: 'REC-OFFLINE',
      severity: 'medium',
      title: `${state.offlineScanQueue.length} offline RFID gate scans awaiting sync`,
      detail: 'Edge cache is preserving anti-passback locally until uplink stabilizes.'
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'REC-OK',
      severity: 'low',
      title: 'All zones within safe crowd density parameters',
      detail: 'GPS perimeter, RFID gates, and responder SLAs are operating smoothly.'
    });
  }

  return recs;
}

/**
 * Build downloadable compliance audit pack (JSON + CSV) without external dependencies.
 */
export function buildAuditCsv(auditEntries = []) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Time', 'Actor', 'Type', 'Action']];
  for (const a of auditEntries) {
    rows.push([a.time, a.actor, a.type, a.action]);
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}

export function triggerFileDownload(filename, content, mimeType = 'text/plain;charset=utf-8') {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
