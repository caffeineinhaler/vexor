import { describe, it, expect } from 'vitest';
import { computeSafeRoute } from '../src/engines/routing.js';
import { createInitialState } from '../src/engines/store.js';

describe('Congestion-aware Dijkstra safe evacuation routing', () => {
  it('routes away from congested Main Stage toward clear exits during a surge', () => {
    const state = createInitialState();
    const stage = state.zones.find((z) => z.id === 'Z-STAGE');
    stage.density = 94; // Critical surge
    const gateB = state.gates.find((g) => g.id === 'G-B');
    gateB.state = 'Closed';

    const route = computeSafeRoute({ x: 26, y: 30 }, 'exit', {
      zones: state.zones,
      gates: state.gates,
      incidents: state.incidents,
      anchor: state.venueAnchor,
      avoidCrowds: true
    });

    expect(route).not.toBeNull();
    expect(route.targetNode.gateId).not.toBe('G-B');
    expect(route.distanceMeters).toBeGreaterThan(0);
    expect(route.steps.length).toBeGreaterThan(0);
  });

  it('finds medical post when goal is medical', () => {
    const state = createInitialState();
    const route = computeSafeRoute({ x: 48, y: 22 }, 'medical', {
      zones: state.zones,
      gates: state.gates,
      incidents: state.incidents,
      anchor: state.venueAnchor,
      avoidCrowds: true
    });

    expect(route.targetNode.kind).toBe('medical');
    expect(route.etaSeconds).toBeGreaterThan(0);
  });
});
