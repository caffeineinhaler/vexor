import type { IncidentRecord, PointXY, RouteGoal, RouteResult, VenueAnchor, VenueGate, VenueNode, VenueZone } from '../types/vexor';
import { getWasmExports } from '../wasm/vexorWasm';
import { venueDistanceMeters } from './gps';

export const VENUE_NODES: VenueNode[] = [
  { id: 'N-STAGE', label: 'Main Stage Plaza', kind: 'zone', zoneId: 'Z-STAGE', x: 20, y: 27 },
  { id: 'N-FOOD', label: 'Food & Hydration Court', kind: 'zone', zoneId: 'Z-FOOD', x: 77, y: 27 },
  { id: 'N-NORTH', label: 'North Concourse', kind: 'zone', zoneId: 'Z-NORTH', x: 49, y: 25 },
  { id: 'N-CMD', label: 'Central Command Hub', kind: 'command', zoneId: 'Z-CMD', x: 50, y: 50 },
  { id: 'N-VIP', label: 'VIP Skydeck', kind: 'zone', zoneId: 'Z-VIP', x: 28, y: 52 },
  { id: 'N-MED1', label: 'Medical Post Alpha', kind: 'medical', zoneId: 'Z-NORTH', x: 63, y: 40 },
  { id: 'N-MED2', label: 'Medical Post Bravo', kind: 'medical', zoneId: 'Z-FOOD', x: 83, y: 46 },
  { id: 'N-WATER', label: 'Hydration Station West', kind: 'water', zoneId: 'Z-VIP', x: 40, y: 69 },
  { id: 'G-GATEA', label: 'Gate A (North Main)', kind: 'exit', gateId: 'G-A', zoneId: 'Z-NORTH', x: 49, y: 7 },
  { id: 'G-GATEB', label: 'Gate B (Stage West)', kind: 'exit', gateId: 'G-B', zoneId: 'Z-STAGE', x: 7, y: 42 },
  { id: 'G-EAST', label: 'East Relief Exit', kind: 'exit', gateId: 'G-EAST', zoneId: 'Z-FOOD', x: 93, y: 55 },
  { id: 'G-WEST', label: 'West Emergency Egress', kind: 'exit', gateId: 'G-WEST', zoneId: 'Z-WEST', x: 18, y: 92 },
  { id: 'G-SOUTH', label: 'South Transit Plaza', kind: 'exit', gateId: 'G-SOUTH', zoneId: 'Z-SOUTH', x: 68, y: 92 }
];

export const VENUE_EDGES: ReadonlyArray<[string, string]> = [
  ['N-STAGE', 'N-NORTH'],
  ['N-STAGE', 'N-VIP'],
  ['N-STAGE', 'G-GATEB'],
  ['N-NORTH', 'G-GATEA'],
  ['N-NORTH', 'N-FOOD'],
  ['N-NORTH', 'N-CMD'],
  ['N-NORTH', 'N-MED1'],
  ['N-FOOD', 'N-MED1'],
  ['N-FOOD', 'N-MED2'],
  ['N-FOOD', 'G-EAST'],
  ['N-CMD', 'N-VIP'],
  ['N-CMD', 'N-MED1'],
  ['N-CMD', 'N-WATER'],
  ['N-CMD', 'G-SOUTH'],
  ['N-MED1', 'N-MED2'],
  ['N-MED2', 'G-EAST'],
  ['N-MED2', 'G-SOUTH'],
  ['N-VIP', 'G-GATEB'],
  ['N-VIP', 'N-WATER'],
  ['N-VIP', 'G-WEST'],
  ['N-WATER', 'G-WEST'],
  ['N-WATER', 'G-SOUTH'],
  ['G-GATEB', 'G-WEST']
];

function computeCorridorCost(
  dist: number,
  zone: VenueZone | undefined,
  incidents: IncidentRecord[],
  avoidCrowds: boolean
): number {
  const density = zone ? zone.density : 0;
  const activeHigh = zone
    ? incidents.filter(
        (inc) =>
          inc.status !== 'Closed' &&
          inc.zone === zone.name &&
          (inc.severity === 'critical' || inc.severity === 'high')
      ).length
    : 0;

  const wasm = getWasmExports();
  if (wasm) {
    return wasm.vexor_corridor_cost(dist, density, activeHigh, avoidCrowds ? 1 : 0);
  }

  let multiplier = 1;
  if (density >= 90) multiplier += avoidCrowds ? 7.5 : 2.5;
  else if (density >= 80) multiplier += avoidCrowds ? 4.2 : 1.6;
  else if (density >= 65) multiplier += avoidCrowds ? 1.8 : 1.2;

  if (activeHigh > 0) multiplier += activeHigh * (avoidCrowds ? 4.0 : 1.5);
  return Math.max(4, dist) * multiplier;
}

export function computeSafeRoute(
  startXY: PointXY,
  targetGoal: RouteGoal = 'exit',
  options: {
    zones?: VenueZone[];
    gates?: VenueGate[];
    incidents?: IncidentRecord[];
    anchor?: VenueAnchor | null;
    avoidCrowds?: boolean;
  } = {}
): RouteResult | null {
  const { zones = [], gates = [], incidents = [], anchor = null, avoidCrowds = true } = options;
  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const gateById = new Map(gates.map((g) => [g.id, g]));
  const nodeById = new Map(VENUE_NODES.map((n) => [n.id, n]));

  const targets = VENUE_NODES.filter((n) => {
    if (n.id === targetGoal) return true;
    if (n.kind !== targetGoal) return false;
    if (n.gateId) {
      const gate = gateById.get(n.gateId);
      if (gate && gate.state === 'Closed') return false;
    }
    return true;
  });

  if (targets.length === 0) return null;

  interface Edge {
    to: string;
    cost: number;
    dist: number;
  }

  const adj = new Map<string, Edge[]>();
  for (const n of VENUE_NODES) adj.set(n.id, []);

  for (const [aId, bId] of VENUE_EDGES) {
    const a = nodeById.get(aId);
    const b = nodeById.get(bId);
    if (!a || !b) continue;
    const dist = Math.max(10, venueDistanceMeters(a, b, anchor));
    const costA = computeCorridorCost(dist, zoneById.get(a.zoneId), incidents, avoidCrowds);
    const costB = computeCorridorCost(dist, zoneById.get(b.zoneId), incidents, avoidCrowds);
    const cost = Math.max(costA, costB);
    adj.get(aId)!.push({ to: bId, cost, dist });
    adj.get(bId)!.push({ to: aId, cost, dist });
  }

  const startRanked = [...VENUE_NODES]
    .map((n) => ({ node: n, dist: Math.max(4, venueDistanceMeters(startXY, n, anchor)) }))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);

  adj.set('__START__', []);
  for (const entry of startRanked) {
    const cost = computeCorridorCost(entry.dist, zoneById.get(entry.node.zoneId), incidents, avoidCrowds);
    adj.get('__START__')!.push({ to: entry.node.id, cost, dist: entry.dist });
  }

  const distCost = new Map<string, number>([['__START__', 0]]);
  const realMeters = new Map<string, number>([['__START__', 0]]);
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const queue: string[] = ['__START__'];

  while (queue.length > 0) {
    queue.sort((a, b) => (distCost.get(a) ?? Infinity) - (distCost.get(b) ?? Infinity));
    const u = queue.shift();
    if (!u || visited.has(u)) continue;
    visited.add(u);

    for (const edge of adj.get(u) || []) {
      const alt = (distCost.get(u) ?? Infinity) + edge.cost;
      if (alt < (distCost.get(edge.to) ?? Infinity)) {
        distCost.set(edge.to, alt);
        realMeters.set(edge.to, (realMeters.get(u) ?? 0) + edge.dist);
        prev.set(edge.to, u);
        queue.push(edge.to);
      }
    }
  }

  let bestTarget: VenueNode | null = null;
  let bestScore = Infinity;
  for (const t of targets) {
    const c = distCost.get(t.id) ?? Infinity;
    if (c < bestScore) {
      bestScore = c;
      bestTarget = t;
    }
  }

  if (!bestTarget || !Number.isFinite(bestScore)) return null;

  const nodePath: VenueNode[] = [];
  let cur: string | undefined = bestTarget.id;
  while (cur && cur !== '__START__') {
    const node = nodeById.get(cur);
    if (node) nodePath.unshift(node);
    cur = prev.get(cur);
  }

  const totalMeters = Math.round(realMeters.get(bestTarget.id) || 0);
  const etaSeconds = Math.max(15, Math.round(totalMeters / 1.25));
  const avoidedZones = zones
    .filter((z) => z.density >= 80 && !nodePath.some((n) => n.zoneId === z.id))
    .map((z) => z.name);

  return {
    targetNode: bestTarget,
    nodePath,
    pathXY: [{ x: startXY.x, y: startXY.y }, ...nodePath.map((n) => ({ x: n.x, y: n.y }))],
    distanceMeters: totalMeters,
    etaSeconds,
    etaLabel: etaSeconds < 60 ? `${etaSeconds} sec` : `${Math.ceil(etaSeconds / 60)} min`,
    avoidedZones,
    safetyScore: Math.max(60, Math.min(99, Math.round(100 - (bestScore / Math.max(totalMeters, 1) - 1) * 10))),
    steps: nodePath.map((n, idx) => ({ step: idx + 1, label: n.label, kind: n.kind }))
  };
}
