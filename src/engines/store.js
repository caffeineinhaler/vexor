import { detectZone, findNearestByGPS, projectToVenueXY, venueXYToLatLng } from './gps.js';
import { computeSafeRoute } from './routing.js';
import { evaluateUhfPortalBurst, evaluateWristbandScan, normalizeTagId } from './rfid.js';
import { notifyNativePowerMode, selectRadioProfile, syncScreenWakeLock, triggerEmergencyHaptics } from './powerMode.js';
import { computeDeadReckoningDelta, MeshRelayBus } from './mesh.js';

/**
 * Crash-proof reactive store for Vexor v2.2.0.
 * Guards against corrupted localStorage, missing sensors, and runtime exceptions.
 */

const STORAGE_KEY = 'vexor-state-v2_1';
export const APP_VERSION = '2.2.0';

export function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function createInitialState() {
  const anchor = {
    name: 'Metro Arena & Grounds',
    lat: 19.076,
    lng: 72.8777,
    widthMeters: 520,
    heightMeters: 360
  };

  return {
    version: 4,
    appVersion: APP_VERSION,
    screen: 'landing', // 'landing' | 'portal'
    role: null,        // 'user' | 'staff' | 'admin'
    page: 'overview',
    scenario: 'normal',
    battery: { pct: 86, charging: false, supported: false },
    manualPowerMode: 'auto', // 'auto' | 'low' | 'high'
    sosActive: false,
    deadReckoningSteps: 0,
    meshPackets: [
      { id: 'PKT-INIT-01', kind: 'MESH_SYNC', zone: 'Main Stage', payload: 'BLE 5.3 + UWB anchor beacon verified', originTag: 'VX-GW-01', hops: 1, maxHops: 5, transport: 'BLE/P2P Mesh Bridge', timestamp: '14:44:10' }
    ],
    venueAnchor: anchor,
    gps: {
      mode: 'simulated', // 'live' | 'simulated'
      status: 'Ready — simulated venue GPS active',
      x: 48,
      y: 22,
      ...venueXYToLatLng(48, 22, anchor),
      accuracy: 4,
      heading: 180,
      insidePerimeter: true,
      routeGoal: 'exit',
      avoidCrowds: true
    },
    rfidSession: {
      activeGateId: 'G-B',
      direction: 'entry',
      overrideAntiPassback: false,
      offlineMode: false,
      nfcActive: false,
      nfcStatus: 'Tap NFC, scan QR, use USB/BT RFID scanner, or enter tag ID.',
      lastScanResult: null
    },
    user: {
      name: 'Aarav Shah',
      rfid: 'VX-2026-041',
      nfcUid: '04:A3:9B:22:7F:10:80',
      tier: 'All-Access',
      seat: 'Block B · Row 14',
      emergencyContact: '+91 98200 11223'
    },
    staffUser: {
      id: 'S-104',
      name: 'Ravi Kumar',
      role: 'Gate & Security Lead',
      zone: 'Main Stage',
      shift: '14:00 – 22:00'
    },
    adminUser: {
      id: 'A-001',
      name: 'Venue Command Director'
    },
    anonymous: false,
    selectedZoneId: null,
    offlineScanQueue: [],
    recentScans: [
      { time: '14:45', tag: 'VX-2026-041', name: 'Aarav Shah', gate: 'Gate A', direction: 'entry', outcome: 'APPROVED', message: 'Entry verified' },
      { time: '14:43', tag: 'VX-2026-083', name: 'Rohan Verma', gate: 'Gate B', direction: 'entry', outcome: 'APPROVED', message: 'Entry verified (Watch)' },
      { time: '14:40', tag: 'VX-2026-176', name: 'Ishaan Gupta', gate: 'West Exit', direction: 'exit', outcome: 'APPROVED', message: 'Exit recorded' }
    ],
    zones: [
      { id: 'Z-STAGE', name: 'Main Stage', density: 84, capacity: 12000, areaSqm: 2600, inflowPerMin: 165, outflowPerMin: 110, gate: 'Gate B', staff: 18, response: '2 min', x: 20, y: 27, radiusMeters: 78 },
      { id: 'Z-FOOD', name: 'Food Court', density: 66, capacity: 4500, areaSqm: 1400, inflowPerMin: 60, outflowPerMin: 55, gate: 'East Relief', staff: 10, response: '3 min', x: 77, y: 27, radiusMeters: 62 },
      { id: 'Z-NORTH', name: 'North Concourse', density: 44, capacity: 6000, areaSqm: 1900, inflowPerMin: 48, outflowPerMin: 52, gate: 'Gate A', staff: 9, response: '4 min', x: 49, y: 25, radiusMeters: 64 },
      { id: 'Z-VIP', name: 'VIP Skydeck', density: 51, capacity: 1800, areaSqm: 720, inflowPerMin: 22, outflowPerMin: 20, gate: 'Gate B', staff: 6, response: '2 min', x: 28, y: 52, radiusMeters: 50 },
      { id: 'Z-WEST', name: 'West Egress', density: 28, capacity: 5000, areaSqm: 1800, inflowPerMin: 20, outflowPerMin: 65, gate: 'West Exit', staff: 6, response: '4 min', x: 20, y: 74, radiusMeters: 60 },
      { id: 'Z-SOUTH', name: 'South Transit', density: 35, capacity: 7000, areaSqm: 2400, inflowPerMin: 35, outflowPerMin: 72, gate: 'South Plaza', staff: 8, response: '3 min', x: 68, y: 74, radiusMeters: 65 }
    ],
    gates: [
      { id: 'G-A', name: 'Gate A (North Main)', kind: 'Entry/Exit', state: 'Open', requiredTier: 'Any', queueMin: 4, scansPerMin: 92, x: 49, y: 7 },
      { id: 'G-B', name: 'Gate B (Stage West)', kind: 'Entry/Exit', state: 'Open', requiredTier: 'Any', queueMin: 8, scansPerMin: 128, x: 7, y: 42 },
      { id: 'G-EAST', name: 'East Relief Exit', kind: 'Relief Exit', state: 'Open', requiredTier: 'Any', queueMin: 1, scansPerMin: 64, x: 93, y: 55 },
      { id: 'G-WEST', name: 'West Emergency Egress', kind: 'Emergency Exit', state: 'Open', requiredTier: 'Any', queueMin: 0, scansPerMin: 38, x: 18, y: 92 },
      { id: 'G-SOUTH', name: 'South Transit Plaza', kind: 'Entry/Exit', state: 'Open', requiredTier: 'Any', queueMin: 2, scansPerMin: 75, x: 68, y: 92 },
      { id: 'G-VIP', name: 'VIP Skydeck Portal', kind: 'Restricted', state: 'Open', requiredTier: 'VIP', queueMin: 1, scansPerMin: 24, x: 13, y: 58 }
    ],
    attendees: [
      { rfid: 'VX-2026-041', nfcUid: '04:A3:9B:22:7F:10:80', name: 'Aarav Shah', tier: 'All-Access', zone: 'North Concourse', status: 'Inside', risk: 'Normal', contact: 'Verified', ice: '+91 98200 11223', x: 48, y: 22 },
      { rfid: 'VX-2026-014', nfcUid: '04:B7:11:44:9A:2C:11', name: 'Kavya Reddy', tier: 'GA', zone: 'Gate A', status: 'Inside', risk: 'Normal', contact: 'Verified', ice: '+91 98200 22334', x: 47, y: 12 },
      { rfid: 'VX-2026-083', nfcUid: '04:C9:33:80:1E:4D:02', name: 'Rohan Verma', tier: 'GA', zone: 'Main Stage', status: 'Inside', risk: 'Watch', contact: 'Verified', ice: '+91 98200 33445', x: 22, y: 27 },
      { rfid: 'VX-2026-109', nfcUid: '04:D1:55:21:6B:9F:33', name: 'Sneha Joshi', tier: 'VIP', zone: 'Food Court', status: 'Inside', risk: 'Medical note (Asthma)', contact: 'Verified', ice: '+91 98200 44556', x: 74, y: 29 },
      { rfid: 'VX-2026-176', nfcUid: '04:E4:77:09:3C:12:44', name: 'Ishaan Gupta', tier: 'GA', zone: 'Outside', status: 'Exited', risk: 'Normal', contact: 'Verified', ice: '+91 98200 55667', x: 18, y: 90 },
      { rfid: 'VX-2026-205', nfcUid: '04:F8:99:12:4D:8E:55', name: 'Ananya Iyer', tier: 'VIP', zone: 'VIP Skydeck', status: 'Inside', risk: 'Accessibility support', contact: 'Verified', ice: '+91 98200 66778', x: 28, y: 54 },
      { rfid: 'VX-2026-999', nfcUid: '04:FF:00:11:22:33:44', name: 'Test Revoked Band', tier: 'GA', zone: 'Unknown', status: 'Revoked', risk: 'Lost / Revoked', contact: 'Blocked', ice: 'N/A', x: 50, y: 50 }
    ],
    staff: [
      { id: 'S-101', name: 'Priya Sharma', role: 'Zone Lead', zone: 'Main Stage', status: 'Active', last: '14:44', load: 'High', x: 24, y: 28 },
      { id: 'S-104', name: 'Ravi Kumar', role: 'Security Lead', zone: 'Gate B', status: 'Active', last: '14:45', load: 'Medium', x: 12, y: 42 },
      { id: 'S-112', name: 'Deepa Nair', role: 'Facilities & Egress', zone: 'West Egress', status: 'On task', last: '14:39', load: 'Medium', x: 22, y: 76 },
      { id: 'S-118', name: 'Meera Singh', role: 'Paramedic Team 1', zone: 'North Concourse', status: 'Available', last: '14:43', load: 'Low', x: 64, y: 38 },
      { id: 'S-122', name: 'Dr. Kabir Rao', role: 'Paramedic Team 2', zone: 'Food Court', status: 'Responding', last: '14:45', load: 'High', x: 82, y: 46 },
      { id: 'S-126', name: 'Arjun Mehta', role: 'Guest Services', zone: 'Gate A', status: 'Active', last: '14:41', load: 'Low', x: 46, y: 14 }
    ],
    alerts: [
      { id: 'ALT-1048', severity: 'high', title: 'Main Stage crowd density building', audience: 'All attendees & stage staff', zone: 'Main Stage', time: '14:42', message: 'Main Stage approaching 85% capacity. Use North Concourse or East Relief Exit for smoother movement.', ack: 81, read: false, channel: 'App, SMS, PA' },
      { id: 'ALT-1047', severity: 'medium', title: 'Gate B inbound queue ~8 min', audience: 'Inbound attendees', zone: 'Gate B', time: '14:31', message: 'Gate A & South Plaza lanes have shorter wait times (<4 min) with rapid RFID tap entry.', ack: 89, read: true, channel: 'App' },
      { id: 'ALT-1046', severity: 'low', title: 'Hydration & medical reminder', audience: 'All attendees', zone: 'Food Court', time: '14:05', message: 'Free water refill points are active at West Hydration & Food Court. Tap GPS Safe Route for directions.', ack: 94, read: false, channel: 'App' }
    ],
    incidents: [
      { id: 'INC-2207', type: 'Crowd Risk', severity: 'high', zone: 'Main Stage', location: 'Front-left barricade', reporter: 'Staff: Priya Sharma', status: 'Triage', owner: 'Ravi Kumar', sla: '9 min', created: '14:38', description: 'Density spike before headline act. Left barrier line requires steward reinforcement.', affected: '40–60 guests', actions: ['Dispatch two field stewards', 'Divert via East relief lane'], x: 12, y: 18 },
      { id: 'INC-2206', type: 'Medical', severity: 'critical', zone: 'Food Court', location: 'Vendor lane 3', reporter: 'RFID: VX-2026-109', status: 'Responding', owner: 'Dr. Kabir Rao', sla: '3 min', created: '14:35', description: 'Guest dehydration / asthma flare near vendor lane 3. GPS ping confirmed.', affected: '1 person', actions: ['Paramedic Team 2 en route', 'Water station notified'], x: 85, y: 19 },
      { id: 'INC-2205', type: 'Infrastructure', severity: 'medium', zone: 'West Egress', location: 'Exit W2 beacon', reporter: 'Staff: Deepa Nair', status: 'Assigned', owner: 'Facilities & Egress', sla: '18 min', created: '14:18', description: 'Wayfinding beacon power flicker reported at W2 turnstile.', affected: 'Corridor lighting', actions: ['Backup battery check'], x: 11, y: 78 },
      { id: 'INC-2204', type: 'Lost Property', severity: 'low', zone: 'North Concourse', location: 'Gate A RFID lane 2', reporter: 'RFID: VX-2026-014', status: 'Closed', owner: 'Arjun Mehta', sla: 'Closed', created: '13:52', description: 'Recovered smartphone matched via wristband ID at Gate A desk.', affected: '1 person', actions: ['Owner verified via RFID'], x: 49, y: 14 }
    ],
    myReports: [
      { id: 'RPT-7103', type: 'Medical', status: 'Responding', time: '14:35', summary: 'Assistance requested near Food Court' },
      { id: 'RPT-7091', type: 'Lost Property', status: 'Closed', time: '13:52', summary: 'Phone inquiry at Gate A' }
    ],
    resources: [
      { name: 'Paramedic Team 1', type: 'Medical', zone: 'North Concourse', status: 'Available', eta: '2 min', stock: 90, x: 64, y: 38 },
      { name: 'Paramedic Team 2', type: 'Medical', zone: 'Food Court', status: 'Responding', eta: '3 min', stock: 68, x: 82, y: 46 },
      { name: 'East Relief Exit', type: 'Egress Route', zone: 'East Concourse', status: 'Open', eta: 'Ready', stock: 100, x: 92, y: 54 },
      { name: 'West Emergency Egress', type: 'Egress Route', zone: 'West Egress', status: 'Open', eta: 'Ready', stock: 100, x: 18, y: 84 },
      { name: 'RFID Gate Kit (8x NFC/HID)', type: 'Access Hardware', zone: 'All Gates', status: 'Available', eta: 'Online', stock: 95, x: 48, y: 8 },
      { name: 'Hydration Station West', type: 'Welfare', zone: 'VIP / West', status: 'Open', eta: 'Ready', stock: 74, x: 34, y: 68 }
    ],
    checklists: [
      { id: 'CHK-302', name: 'Main Stage perimeter barrier & crush sensors', owner: 'Priya Sharma', due: '15:00', progress: 75, status: 'In progress' },
      { id: 'CHK-301', name: 'Emergency exit lighting & GPS beacon sweep', owner: 'Deepa Nair', due: '15:30', progress: 50, status: 'In progress' },
      { id: 'CHK-298', name: 'Medical AED & offline RFID cache sync', owner: 'Meera Singh', due: '16:00', progress: 90, status: 'On track' }
    ],
    audit: [
      { time: '14:45', actor: 'Command', type: 'Alert', action: 'Sent density advisory ALT-1048 for Main Stage' },
      { time: '14:43', actor: 'Ravi Kumar', type: 'Incident', action: 'Triaged INC-2207 at Main Stage barricade' },
      { time: '14:40', actor: 'GPS Engine', type: 'Automation', action: 'Main Stage inflow +55/min detected via RFID gates' },
      { time: '14:35', actor: 'RFID VX-2026-109', type: 'SOS/Report', action: 'Medical report logged with GPS coordinates' }
    ],
    settings: {
      capacityThreshold: 85,
      autoEscalate: true,
      sms: true,
      email: true,
      pa: true,
      anonymous: true,
      medicalPrivacy: true
    }
  };
}

export class VexorStore {
  constructor({ persist = true } = {}) {
    this.persist = persist;
    this.listeners = new Set();
    this.state = this.loadInitialState();
    this.mesh = new MeshRelayBus((pkt) => {
      this.state.meshPackets.unshift(pkt);
      if (this.state.meshPackets.length > 20) this.state.meshPackets.pop();
      this.notify({ type: 'toast', title: `Mesh Relay (${pkt.hops}/${pkt.maxHops})`, message: `${pkt.zone}: ${pkt.payload}`, tone: 'warn' });
    });
  }

  loadInitialState() {
    const fallback = createInitialState();
    if (!this.persist || typeof localStorage === 'undefined') return fallback;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 4 || !Array.isArray(parsed.zones) || !Array.isArray(parsed.incidents)) {
        return fallback;
      }
      return {
        ...fallback,
        ...parsed,
        battery: { ...fallback.battery, ...(parsed.battery || {}) },
        rfidSession: { ...fallback.rfidSession, ...(parsed.rfidSession || {}), nfcActive: false },
        gps: { ...fallback.gps, ...(parsed.gps || {}) },
        settings: { ...fallback.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return fallback;
    }
  }

  save() {
    if (!this.persist || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Gracefully ignore storage quota / private mode failures
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(event) {
    this.save();
    for (const fn of this.listeners) {
      try {
        fn(this.state, event);
      } catch (err) {
        console.error('[VexorStore] subscriber error:', err);
      }
    }
  }

  getState() {
    return this.state;
  }

  getComputedContext() {
    const s = this.state;
    const zoneMatch = detectZone({ x: s.gps.x, y: s.gps.y }, s.zones, s.venueAnchor);
    const route = computeSafeRoute({ x: s.gps.x, y: s.gps.y }, s.gps.routeGoal || 'exit', {
      zones: s.zones,
      gates: s.gates,
      incidents: s.incidents,
      anchor: s.venueAnchor,
      avoidCrowds: s.gps.avoidCrowds !== false
    });
    const nearestMedical = findNearestByGPS(
      { x: s.gps.x, y: s.gps.y },
      s.resources,
      s.venueAnchor,
      (r) => r.type === 'Medical'
    );
    const nearestExit = findNearestByGPS(
      { x: s.gps.x, y: s.gps.y },
      s.gates,
      s.venueAnchor,
      (g) => g.state !== 'Closed' && g.kind.includes('Exit')
    );
    const totalInside = s.zones.reduce(
      (sum, z) => sum + Math.round(((Number(z.density) || 0) / 100) * (Number(z.capacity) || 0)),
      0
    );
    const radioProfile = selectRadioProfile({
      batteryPct: s.battery?.pct ?? 85,
      isCharging: s.battery?.charging ?? false,
      zoneDensityPct: zoneMatch.zone?.density ?? 45,
      sosActive: Boolean(s.sosActive),
      manualMode: s.manualPowerMode || 'auto'
    });
    return { zoneMatch, route, nearestMedical, nearestExit, totalInside, radioProfile };
  }

  setManualPowerMode(mode) {
    this.state.manualPowerMode = ['auto', 'low', 'high'].includes(mode) ? mode : 'auto';
    const { radioProfile } = this.getComputedContext();
    notifyNativePowerMode(radioProfile);
    syncScreenWakeLock(radioProfile.wakeLockRecommended);
    this.notify({
      type: 'toast',
      title: `Radio Profile: ${radioProfile.label}`,
      message: `${radioProfile.rfBand} · GPS every ${radioProfile.gpsIntervalMs / 1000}s`,
      tone: radioProfile.mode === 'high' ? 'warn' : 'success'
    });
  }

  setBatteryStatus(bat) {
    this.state.battery = { ...this.state.battery, ...bat };
    const { radioProfile } = this.getComputedContext();
    notifyNativePowerMode(radioProfile);
    this.notify();
  }

  stepDeadReckoning(headingDeg = 90) {
    const delta = computeDeadReckoningDelta(headingDeg, 12, this.state.venueAnchor);
    this.state.deadReckoningSteps += 1;
    this.setSimulatedGpsXY(
      this.state.gps.x + delta.dxPct,
      this.state.gps.y + delta.dyPct,
      `Inertial Dead-Reckoning (${headingDeg}° · Step #${this.state.deadReckoningSteps})`
    );
  }

  relayMeshEmergency(message = 'Zero-cell P2P SOS emergency relay active') {
    const ctx = this.getComputedContext();
    const pkt = this.mesh.broadcast({
      kind: 'SOS_RELAY',
      zone: ctx.zoneMatch.zone?.name || 'Venue',
      payload: message,
      originTag: this.state.user.rfid
    });
    this.state.meshPackets.unshift(pkt);
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Mesh Relay',
      type: 'Mesh',
      action: `Broadcast ${pkt.id} (${pkt.transport}) in ${pkt.zone}`
    });
    this.notify({
      type: 'toast',
      title: `Mesh Packet Sent · ${pkt.id}`,
      message: `Relayed via ${pkt.transport} (TTL ${pkt.maxHops} hops).`,
      tone: 'warn'
    });
    return pkt;
  }

  runUhfPortalBurst() {
    const gate = this.state.gates.find((g) => g.id === this.state.rfidSession.activeGateId) || this.state.gates[0];
    const dir = this.state.rfidSession.direction || 'entry';
    const burstTags = ['VX-2026-014', 'VX-2026-083', 'VX-2026-176', 'VX-2026-999'];
    const outcomes = evaluateUhfPortalBurst(burstTags, {
      attendees: this.state.attendees,
      gate,
      direction: dir
    });
    let approved = 0;
    let flagged = 0;
    for (const res of outcomes) {
      if (res.outcome === 'APPROVED') {
        approved += 1;
        if (res.attendee) res.attendee.status = res.nextStatus;
      } else {
        flagged += 1;
      }
      this.state.recentScans.unshift({
        time: nowTime(),
        tag: res.tag,
        name: res.attendee?.name || 'Unknown',
        gate: `${gate.name} (UHF)`,
        direction: dir,
        outcome: res.outcome,
        message: res.message,
        queuedOffline: Boolean(this.state.rfidSession.offlineMode)
      });
    }
    this.state.audit.unshift({
      time: nowTime(),
      actor: `${gate.name} UHF`,
      type: 'UHF Burst',
      action: `860-960MHz sweep: ${approved} approved, ${flagged} flagged`
    });
    this.notify({
      type: 'toast',
      title: 'UHF 860-960MHz Portal Burst',
      message: `Processed ${burstTags.length} wristbands in 12ms: ${approved} approved, ${flagged} flagged.`,
      tone: flagged > 0 ? 'warn' : 'success'
    });
    return outcomes;
  }

  openPortal(role, page = null) {
    const valid = ['user', 'staff', 'admin'];
    const safeRole = valid.includes(role) ? role : 'user';
    const defaultPages = { user: 'overview', staff: 'scanner', admin: 'command' };
    this.state.screen = 'portal';
    this.state.role = safeRole;
    this.state.page = page || defaultPages[safeRole];
    this.notify({ type: 'toast', title: 'Portal Active', message: `${safeRole === 'user' ? 'Attendee' : safeRole === 'staff' ? 'Gate & Field Staff' : 'Command Center'} ready.`, tone: 'success' });
  }

  setScreen(screen) {
    this.state.screen = screen === 'portal' ? 'portal' : 'landing';
    this.notify();
  }

  setPage(page) {
    this.state.page = page;
    this.notify();
  }

  updateGpsFromRealFix(fix) {
    const proj = projectToVenueXY(fix.lat, fix.lng, this.state.venueAnchor);
    this.state.gps.mode = 'live';
    this.state.gps.lat = Number(fix.lat.toFixed(6));
    this.state.gps.lng = Number(fix.lng.toFixed(6));
    this.state.gps.x = proj.x;
    this.state.gps.y = proj.y;
    this.state.gps.accuracy = fix.accuracy || 5;
    this.state.gps.heading = fix.heading;
    this.state.gps.insidePerimeter = proj.insidePerimeter;
    this.state.gps.status = proj.insidePerimeter
      ? `Live GPS lock (±${this.state.gps.accuracy} m)`
      : `Live GPS outside venue (${proj.distanceFromCenterMeters} m from center — clamped to map)`;
    this.notify();
  }

  setSimulatedGpsXY(xPct, yPct, label = null) {
    const x = Math.max(4, Math.min(96, Number(xPct) || 50));
    const y = Math.max(4, Math.min(96, Number(yPct) || 50));
    const coords = venueXYToLatLng(x, y, this.state.venueAnchor);
    this.state.gps.mode = 'simulated';
    this.state.gps.x = Number(x.toFixed(1));
    this.state.gps.y = Number(y.toFixed(1));
    this.state.gps.lat = coords.lat;
    this.state.gps.lng = coords.lng;
    this.state.gps.accuracy = 4;
    this.state.gps.insidePerimeter = true;
    this.state.gps.status = label || `Simulated GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;
    this.notify();
  }

  setRouteGoal(goal, avoidCrowds = this.state.gps.avoidCrowds) {
    this.state.gps.routeGoal = goal;
    this.state.gps.avoidCrowds = Boolean(avoidCrowds);
    this.notify();
  }

  calibrateVenueAnchor({ name, lat, lng, widthMeters, heightMeters }) {
    this.state.venueAnchor = {
      name: String(name || this.state.venueAnchor.name).trim() || 'Vexor Venue',
      lat: Number.isFinite(Number(lat)) ? Number(lat) : this.state.venueAnchor.lat,
      lng: Number.isFinite(Number(lng)) ? Number(lng) : this.state.venueAnchor.lng,
      widthMeters: Math.max(100, Math.min(5000, Number(widthMeters) || 520)),
      heightMeters: Math.max(100, Math.min(5000, Number(heightMeters) || 360))
    };
    const coords = venueXYToLatLng(this.state.gps.x, this.state.gps.y, this.state.venueAnchor);
    this.state.gps.lat = coords.lat;
    this.state.gps.lng = coords.lng;
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Admin',
      type: 'GPS Anchor',
      action: `Calibrated GPS origin to ${this.state.venueAnchor.lat.toFixed(5)}, ${this.state.venueAnchor.lng.toFixed(5)}`
    });
    this.notify({ type: 'toast', title: 'GPS Anchor Saved', message: `Venue coordinates anchored to ${this.state.venueAnchor.name}.`, tone: 'success' });
  }

  processGateScan(rawTag, { gateId, direction, overrideAntiPassback } = {}) {
    const activeGateId = gateId || this.state.rfidSession.activeGateId;
    const dir = direction || this.state.rfidSession.direction || 'entry';
    const override = overrideAntiPassback ?? this.state.rfidSession.overrideAntiPassback;
    const gate = this.state.gates.find((g) => g.id === activeGateId) || this.state.gates[0];

    const result = evaluateWristbandScan(rawTag, {
      attendees: this.state.attendees,
      gate,
      direction: dir,
      overrideAntiPassback: override
    });

    const scanRecord = {
      time: nowTime(),
      tag: result.tag || normalizeTagId(rawTag) || 'UNKNOWN',
      name: result.attendee?.name || 'Unregistered Guest',
      gate: gate?.name || 'Gate',
      direction: dir,
      outcome: result.outcome,
      message: result.message,
      queuedOffline: Boolean(this.state.rfidSession.offlineMode)
    };

    if (result.outcome === 'APPROVED' && result.attendee) {
      result.attendee.status = result.nextStatus;
      result.attendee.zone = dir === 'exit' ? 'Outside' : gate?.name?.split(' ')[0] === 'VIP' ? 'VIP Skydeck' : gate?.name || result.attendee.zone;
      if (gate) {
        gate.scansPerMin = Math.min(240, (gate.scansPerMin || 40) + 2);
      }
    }

    if (result.reasonCode === 'REVOKED_WRISTBAND') {
      this.state.audit.unshift({
        time: nowTime(),
        actor: 'RFID Gate',
        type: 'Security',
        action: `Blocked revoked band ${scanRecord.tag} at ${scanRecord.gate}`
      });
    } else {
      this.state.audit.unshift({
        time: nowTime(),
        actor: gate?.name || 'RFID Gate',
        type: 'RFID',
        action: `${result.outcome}: ${scanRecord.tag} (${dir})`
      });
    }

    this.state.recentScans.unshift(scanRecord);
    if (this.state.recentScans.length > 30) this.state.recentScans.pop();

    if (this.state.rfidSession.offlineMode) {
      this.state.offlineScanQueue.push(scanRecord);
    }

    this.state.rfidSession.lastScanResult = scanRecord;
    const tone = result.outcome === 'APPROVED' ? 'success' : result.outcome === 'WARN' ? 'warn' : 'danger';
    this.notify({ type: 'toast', title: `RFID ${result.outcome}`, message: result.message, tone });
    return scanRecord;
  }

  syncOfflineScans() {
    const count = this.state.offlineScanQueue.length;
    if (count === 0) {
      this.notify({ type: 'toast', title: 'Queue Clear', message: 'No offline RFID scans pending.', tone: 'info' });
      return 0;
    }
    this.state.offlineScanQueue = [];
    this.state.rfidSession.offlineMode = false;
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Edge Sync',
      type: 'RFID',
      action: `Synced ${count} offline-queued gate scans to command log`
    });
    this.notify({ type: 'toast', title: 'Offline Scans Synced', message: `Reconciled ${count} cached wristband scans.`, tone: 'success' });
    return count;
  }

  issueWristband({ name, tier, ice, medicalNote }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const num = 300 + this.state.attendees.length;
    const rfid = `VX-2026-${num}`;
    const nfcUid = `04:${((num >> 4) & 0xff).toString(16).padStart(2, '0').toUpperCase()}:${(num & 0xff).toString(16).padStart(2, '0').toUpperCase()}:8A:4C:19:01`;
    const record = {
      rfid,
      nfcUid,
      name: cleanName,
      tier: tier || 'GA',
      zone: 'Gate A',
      status: 'Inside',
      risk: medicalNote ? `Medical note (${medicalNote})` : 'Normal',
      contact: 'Verified',
      ice: ice || 'Not provided',
      x: 48,
      y: 12
    };
    this.state.attendees.unshift(record);
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Accreditation',
      type: 'RFID',
      action: `Issued wristband ${rfid} (${record.tier}) to ${cleanName}`
    });
    this.notify({ type: 'toast', title: 'Wristband Issued', message: `${rfid} paired with ${cleanName}.`, tone: 'success' });
    return record;
  }

  toggleWristbandRevocation(rfid) {
    const target = this.state.attendees.find((a) => a.rfid === rfid);
    if (!target) return;
    if (target.status === 'Revoked') {
      target.status = 'Inside';
      target.risk = 'Normal';
    } else {
      target.status = 'Revoked';
      target.risk = 'Lost / Revoked';
    }
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Admin',
      type: 'RFID',
      action: `${target.status === 'Revoked' ? 'Revoked' : 'Restored'} wristband ${target.rfid}`
    });
    this.notify({
      type: 'toast',
      title: target.status === 'Revoked' ? 'Wristband Revoked' : 'Wristband Restored',
      message: `${target.rfid} (${target.name}) is now ${target.status}.`,
      tone: target.status === 'Revoked' ? 'warn' : 'success'
    });
  }

  triggerSOS({ category = 'Medical / Safety SOS', note = 'Immediate emergency assistance requested via GPS SOS beacon.' } = {}) {
    this.state.sosActive = true;
    const ctx = this.getComputedContext();
    notifyNativePowerMode(ctx.radioProfile);
    syncScreenWakeLock(true);
    triggerEmergencyHaptics();
    const zoneName = ctx.zoneMatch.zone?.name || 'Venue Grounds';
    const id = `SOS-${2210 + this.state.incidents.length}`;
    const nearest = findNearestByGPS(
      { x: this.state.gps.x, y: this.state.gps.y },
      this.state.staff,
      this.state.venueAnchor,
      (s) => s.status !== 'Responding'
    );
    const owner = nearest ? nearest.item.name : 'Command Dispatch';
    const eta = nearest ? nearest.etaLabel : '2 min';

    const incident = {
      id,
      type: category,
      severity: 'critical',
      zone: zoneName,
      location: `GPS ${this.state.gps.lat.toFixed(5)}, ${this.state.gps.lng.toFixed(5)} (±${this.state.gps.accuracy}m)`,
      reporter: `RFID ${this.state.user.rfid} (${this.state.user.name})`,
      status: 'Responding',
      owner,
      sla: eta,
      created: nowTime(),
      description: note,
      affected: '1 person (Live GPS Ping)',
      actions: [`${owner} auto-dispatched via proximity`, 'Live GPS tracking locked'],
      x: this.state.gps.x,
      y: this.state.gps.y
    };

    this.state.incidents.unshift(incident);
    this.state.myReports.unshift({
      id: id.replace('SOS', 'RPT'),
      type: category,
      status: 'Responding',
      time: nowTime(),
      summary: `SOS at ${zoneName} · ETA ${eta} (${owner})`
    });
    this.state.audit.unshift({
      time: nowTime(),
      actor: `SOS ${this.state.user.rfid}`,
      type: 'SOS',
      action: `${id} triggered at ${zoneName} (${this.state.gps.lat.toFixed(5)}, ${this.state.gps.lng.toFixed(5)}) -> assigned ${owner}`
    });
    if (nearest?.item) {
      nearest.item.status = 'Responding';
      nearest.item.load = 'High';
    }
    const pkt = this.mesh.broadcast({
      kind: 'SOS_BEACON',
      zone: zoneName,
      payload: `${id} (${category}) · GPS ${this.state.gps.lat.toFixed(5)}, ${this.state.gps.lng.toFixed(5)}`,
      originTag: this.state.user.rfid
    });
    this.state.meshPackets.unshift(pkt);
    this.notify({
      type: 'toast',
      title: `SOS Sent · ${id} (High-Freq Active)`,
      message: `${owner} dispatched (${nearest ? `${nearest.distanceMeters} m away, ETA ${eta}` : 'Command active'}) + Mesh relayed.`,
      tone: 'danger'
    });
    return incident;
  }

  submitIncident({ type, severity, zone, location, description, affected, owner, isStaff = false }) {
    const id = `INC-${2210 + this.state.incidents.length}`;
    const zObj = this.state.zones.find((z) => z.name === zone) || this.state.zones[0];
    const reporter = isStaff
      ? `Staff: ${this.state.staffUser.name}`
      : this.state.anonymous
        ? 'Anonymous Attendee'
        : `RFID: ${this.state.user.rfid}`;

    const inc = {
      id,
      type: type || 'Crowd Risk',
      severity: severity || 'medium',
      zone: zone || zObj?.name || 'North Concourse',
      location: String(location || 'Not specified').trim(),
      reporter,
      status: isStaff ? 'Assigned' : 'Triage',
      owner: owner || (isStaff ? this.state.staffUser.name : 'Command Triage'),
      sla: severity === 'critical' ? '3 min' : '12 min',
      created: nowTime(),
      description: String(description || '').trim(),
      affected: String(affected || 'Not specified').trim(),
      actions: [isStaff ? 'Field assessment logged' : 'Triage verification'],
      x: zObj?.x ?? this.state.gps.x,
      y: zObj?.y ?? this.state.gps.y
    };

    this.state.incidents.unshift(inc);
    if (!isStaff) {
      this.state.myReports.unshift({
        id: id.replace('INC', 'RPT'),
        type: inc.type,
        status: 'Submitted',
        time: nowTime(),
        summary: `${inc.type} at ${inc.location}`
      });
      this.state.anonymous = false;
    }
    this.state.audit.unshift({
      time: nowTime(),
      actor: reporter,
      type: 'Incident',
      action: `Created ${id} (${inc.severity}) in ${inc.zone}`
    });
    this.notify({
      type: 'toast',
      title: 'Incident Logged',
      message: `${id} routed to ${inc.owner}.`,
      tone: inc.severity === 'critical' ? 'danger' : 'success'
    });
    return inc;
  }

  advanceIncident(id) {
    const inc = this.state.incidents.find((x) => x.id === id);
    if (!inc) return;
    const flow = ['Triage', 'Assigned', 'Responding', 'Monitoring', 'Closed'];
    const idx = flow.indexOf(inc.status);
    const next = flow[Math.min(idx + 1, flow.length - 1)] || 'Assigned';
    inc.status = next;
    if (next === 'Closed') inc.sla = 'Closed';
    this.state.audit.unshift({
      time: nowTime(),
      actor: this.state.role === 'admin' ? 'Command' : this.state.staffUser.name,
      type: 'Incident',
      action: `Advanced ${id} to ${next}`
    });
    this.notify({ type: 'toast', title: 'Incident Updated', message: `${id} moved to ${next}.`, tone: 'success' });
  }

  sendBroadcast({ title, message, severity = 'high', audience = 'All attendees & staff', zone = 'All zones', channel = 'App, SMS, PA' }) {
    const id = `ALT-${1050 + this.state.alerts.length}`;
    this.state.alerts.unshift({
      id,
      severity,
      title: String(title || 'Safety Advisory').trim(),
      audience,
      zone,
      time: nowTime(),
      message: String(message || 'Follow staff instructions.').trim(),
      ack: 0,
      read: false,
      channel
    });
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Command',
      type: 'Alert',
      action: `Broadcast ${id} (${severity}) to ${audience}`
    });
    this.notify({
      type: 'toast',
      title: `Broadcast ${id} Sent`,
      message: `Delivered via ${channel} to ${audience}.`,
      tone: severity === 'critical' ? 'danger' : 'success'
    });
  }

  ackAlert(id) {
    const a = this.state.alerts.find((x) => x.id === id);
    if (!a) return;
    a.read = true;
    a.ack = Math.min(100, a.ack + 7);
    this.notify({ type: 'toast', title: 'Alert Acknowledged', message: `${a.id} acknowledgement synced.`, tone: 'success' });
  }

  ackAllAlerts() {
    for (const a of this.state.alerts) {
      a.read = true;
      a.ack = Math.max(a.ack, 97);
    }
    this.notify({ type: 'toast', title: 'All Notices Acknowledged', message: 'Your safety status is up to date.', tone: 'success' });
  }

  toggleGateState(gateId) {
    const g = this.state.gates.find((x) => x.id === gateId);
    if (!g) return;
    const cycle = ['Open', 'Hold Entry', 'Closed'];
    const next = cycle[(cycle.indexOf(g.state) + 1) % cycle.length];
    g.state = next;
    this.state.audit.unshift({
      time: nowTime(),
      actor: 'Command',
      type: 'Gate Control',
      action: `${g.name} switched to ${next}`
    });
    this.notify({ type: 'toast', title: `${g.name}`, message: `Gate state set to ${next}.`, tone: next === 'Closed' ? 'warn' : 'success' });
  }

  completeChecklistStep(id) {
    const item = id
      ? this.state.checklists.find((c) => c.id === id)
      : this.state.checklists.find((c) => c.progress < 100);
    if (!item) return;
    item.progress = Math.min(100, item.progress + 25);
    item.status = item.progress >= 100 ? 'Completed' : 'In progress';
    this.notify({ type: 'toast', title: item.id, message: `${item.name} is ${item.progress}% complete.`, tone: 'success' });
  }

  applyScenario(scenarioKey) {
    const s = this.state;
    s.scenario = scenarioKey;
    if (scenarioKey === 'normal') {
      const fresh = createInitialState();
      s.zones = fresh.zones;
      s.gates = fresh.gates;
      s.alerts = fresh.alerts;
      s.gps.routeGoal = 'exit';
      this.notify({ type: 'toast', title: 'Scenario: Normal Flow', message: 'Standard high-density entry/exit telemetry loaded.', tone: 'success' });
      return;
    }

    if (scenarioKey === 'surge') {
      const stage = s.zones.find((z) => z.id === 'Z-STAGE');
      const food = s.zones.find((z) => z.id === 'Z-FOOD');
      if (stage) {
        stage.density = 93;
        stage.inflowPerMin = 240;
        stage.outflowPerMin = 85;
      }
      if (food) {
        food.density = 79;
        food.inflowPerMin = 95;
      }
      const gateB = s.gates.find((g) => g.id === 'G-B');
      if (gateB) {
        gateB.state = 'Hold Entry';
        gateB.queueMin = 16;
      }
      s.alerts.unshift({
        id: `ALT-${1050 + s.alerts.length}`,
        severity: 'critical',
        title: 'Surge Warning: Main Stage at 93% capacity',
        audience: 'Main Stage & Gate B',
        zone: 'Main Stage',
        time: nowTime(),
        message: 'Gate B inbound paused. Vexor Dijkstra routes redirected to North Concourse & East Relief Exit.',
        ack: 42,
        read: false,
        channel: 'App, SMS, PA'
      });
      s.gps.x = 34;
      s.gps.y = 37;
      s.gps.routeGoal = 'exit';
      this.notify({ type: 'toast', title: 'Scenario: Main Stage Surge', message: 'Crush early-warning active — safe routes avoid Main Stage.', tone: 'warn' });
      return;
    }

    if (scenarioKey === 'evacuation') {
      for (const g of s.gates) {
        g.state = 'Open';
        g.queueMin = 2;
      }
      const stage = s.zones.find((z) => z.id === 'Z-STAGE');
      if (stage) {
        stage.density = 95;
        stage.inflowPerMin = 0;
        stage.outflowPerMin = 310;
      }
      s.alerts.unshift({
        id: `ALT-${1050 + s.alerts.length}`,
        severity: 'critical',
        title: 'CONTROLLED EVACUATION DRILL ACTIVE',
        audience: 'All attendees & staff',
        zone: 'All zones',
        time: nowTime(),
        message: 'Proceed calmly along your green Vexor GPS exit path. All emergency gates are wide open.',
        ack: 68,
        read: false,
        channel: 'App, SMS, PA, Signage'
      });
      s.gps.routeGoal = 'exit';
      this.notify({ type: 'toast', title: 'Scenario: Evacuation Drill', message: 'All exits unlocked & safe GPS egress guidance active.', tone: 'danger' });
    }
  }

  resetDemo() {
    const fresh = createInitialState();
    fresh.screen = this.state.screen;
    fresh.role = this.state.role;
    fresh.page = this.state.page;
    this.state = fresh;
    this.notify({ type: 'toast', title: 'Workspace Reset', message: 'Default venue state restored.', tone: 'info' });
  }
}
