export type UserRole = 'user' | 'staff' | 'admin';
export type PortalScreen = 'landing' | 'portal';
export type VenueScenario = 'normal' | 'surge' | 'evacuation';
export type PowerModeKey = 'low' | 'balanced' | 'high';
export type ManualPowerMode = 'auto' | 'low' | 'high';
export type RouteGoal = 'exit' | 'medical' | 'water' | string;
export type ScanOutcome = 'APPROVED' | 'WARN' | 'DENIED';
export type GateState = 'Open' | 'Hold Entry' | 'Closed';

export interface VenueAnchor {
  name: string;
  lat: number;
  lng: number;
  widthMeters: number;
  heightMeters: number;
}

export interface PointXY {
  x: number;
  y: number;
}

export interface VenueZone {
  id: string;
  name: string;
  density: number;
  capacity: number;
  areaSqm: number;
  inflowPerMin: number;
  outflowPerMin: number;
  gate: string;
  staff: number;
  response: string;
  x: number;
  y: number;
  radiusMeters: number;
}

export interface VenueGate {
  id: string;
  name: string;
  kind: string;
  state: GateState;
  requiredTier: string;
  queueMin: number;
  scansPerMin: number;
  x: number;
  y: number;
}

export interface AttendeeRecord {
  rfid: string;
  nfcUid: string;
  name: string;
  tier: string;
  zone: string;
  status: 'Inside' | 'Exited' | 'Revoked';
  risk: string;
  contact: string;
  ice: string;
  x: number;
  y: number;
  revoked?: boolean;
}

export interface StaffUnit {
  id: string;
  name: string;
  role: string;
  zone: string;
  status: string;
  last: string;
  load: string;
  x: number;
  y: number;
}

export interface SafetyAlert {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  audience: string;
  zone: string;
  time: string;
  message: string;
  ack: number;
  read: boolean;
  channel: string;
}

export interface IncidentRecord {
  id: string;
  type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  zone: string;
  location: string;
  reporter: string;
  status: string;
  owner: string;
  sla: string;
  created: string;
  description: string;
  affected: string;
  actions: string[];
  x: number;
  y: number;
}

export interface ResourceItem {
  name: string;
  type: string;
  zone: string;
  status: string;
  eta: string;
  stock: number;
  x: number;
  y: number;
}

export interface ChecklistItem {
  id: string;
  name: string;
  owner: string;
  due: string;
  progress: number;
  status: string;
}

export interface ScanRecord {
  time: string;
  tag: string;
  name: string;
  gate: string;
  direction: 'entry' | 'exit';
  outcome: ScanOutcome;
  message: string;
  queuedOffline?: boolean;
}

export interface MeshPacket {
  id: string;
  kind: string;
  zone: string;
  payload: string;
  originTag: string;
  hops: number;
  maxHops: number;
  transport: string;
  timestamp: string;
}

export interface AuditEntry {
  time: string;
  actor: string;
  type: string;
  action: string;
}

export interface RadioProfile {
  mode: PowerModeKey;
  label: string;
  gpsIntervalMs: number;
  gpsAccuracyMode: 'balanced' | 'high';
  rfBand: string;
  bleDutyPct: number;
  meshRelayEnabled: boolean;
  wakeLockRecommended: boolean;
  estimatedDrain: string;
}

export interface VenueNode {
  id: string;
  label: string;
  kind: 'zone' | 'command' | 'medical' | 'water' | 'exit';
  zoneId: string;
  gateId?: string;
  x: number;
  y: number;
}

export interface RouteStep {
  step: number;
  label: string;
  kind: string;
}

export interface RouteResult {
  targetNode: VenueNode;
  nodePath: VenueNode[];
  pathXY: PointXY[];
  distanceMeters: number;
  etaSeconds: number;
  etaLabel: string;
  avoidedZones: string[];
  safetyScore: number;
  steps: RouteStep[];
}

export interface ZonePressure {
  currentHeadcount: number;
  peoplePerSqm: number;
  netInflowPerMin: number;
  minutesToThreshold: number | null;
  level: 'Normal' | 'Watch' | 'Critical';
}

export interface GpsState {
  mode: 'live' | 'simulated';
  status: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  insidePerimeter: boolean;
  routeGoal: RouteGoal;
  avoidCrowds: boolean;
}

export interface RfidSessionState {
  activeGateId: string;
  direction: 'entry' | 'exit';
  overrideAntiPassback: boolean;
  offlineMode: boolean;
  nfcActive: boolean;
  nfcStatus: string;
  lastScanResult: ScanRecord | null;
}

export interface ToastNotice {
  id: string;
  title: string;
  message: string;
  tone: 'success' | 'warn' | 'danger' | 'info';
}

export interface AppState {
  version: number;
  appVersion: string;
  screen: PortalScreen;
  role: UserRole | null;
  page: string;
  scenario: VenueScenario;
  battery: { pct: number; charging: boolean; supported: boolean };
  manualPowerMode: ManualPowerMode;
  sosActive: boolean;
  deadReckoningSteps: number;
  meshPackets: MeshPacket[];
  venueAnchor: VenueAnchor;
  gps: GpsState;
  rfidSession: RfidSessionState;
  user: {
    name: string;
    rfid: string;
    nfcUid: string;
    tier: string;
    seat: string;
    emergencyContact: string;
  };
  staffUser: {
    id: string;
    name: string;
    role: string;
    zone: string;
    shift: string;
  };
  adminUser: {
    id: string;
    name: string;
  };
  anonymous: boolean;
  selectedZoneId: string | null;
  offlineScanQueue: ScanRecord[];
  recentScans: ScanRecord[];
  zones: VenueZone[];
  gates: VenueGate[];
  attendees: AttendeeRecord[];
  staff: StaffUnit[];
  alerts: SafetyAlert[];
  incidents: IncidentRecord[];
  myReports: Array<{ id: string; type: string; status: string; time: string; summary: string }>;
  resources: ResourceItem[];
  checklists: ChecklistItem[];
  audit: AuditEntry[];
  settings: {
    capacityThreshold: number;
    autoEscalate: boolean;
    sms: boolean;
    email: boolean;
    pa: boolean;
    anonymous: boolean;
    medicalPrivacy: boolean;
  };
}
