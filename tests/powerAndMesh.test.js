import { describe, it, expect } from 'vitest';
import { selectRadioProfile } from '../src/engines/powerMode.js';
import { computeDeadReckoningDelta, MeshRelayBus } from '../src/engines/mesh.js';
import { evaluateUhfPortalBurst } from '../src/engines/rfid.js';
import { createInitialState } from '../src/engines/store.js';

describe('Adaptive Low/High-Frequency RF engine', () => {
  it('uses Low-Freq Eco mode during low battery in safe zones', () => {
    const p = selectRadioProfile({ batteryPct: 16, isCharging: false, zoneDensityPct: 35, sosActive: false, manualMode: 'auto' });
    expect(p.mode).toBe('low');
    expect(p.gpsIntervalMs).toBe(20000);
    expect(p.bleDutyPct).toBe(10);
  });

  it('overrides battery saving and activates High-Freq Tactical during SOS', () => {
    const p = selectRadioProfile({ batteryPct: 5, isCharging: false, zoneDensityPct: 20, sosActive: true, manualMode: 'low' });
    expect(p.mode).toBe('high');
    expect(p.gpsIntervalMs).toBe(1000);
    expect(p.meshRelayEnabled).toBe(true);
    expect(p.wakeLockRecommended).toBe(true);
  });

  it('ramps to High-Freq automatically at 85%+ crowd surge', () => {
    const p = selectRadioProfile({ batteryPct: 80, isCharging: false, zoneDensityPct: 89, sosActive: false, manualMode: 'auto' });
    expect(p.mode).toBe('high');
  });
});

describe('Zero-cell Mesh Relay & Dead-Reckoning', () => {
  it('deduplicates repeated mesh packets and enforces max hop limit', () => {
    const received = [];
    const bus = new MeshRelayBus((pkt) => received.push(pkt));
    const pkt = bus.createPacket({ kind: 'SOS', zone: 'Main Stage', payload: 'Need medic' });
    expect(bus.receive(pkt)).toBe(true);
    expect(bus.receive(pkt)).toBe(false); // duplicate blocked
    expect(bus.receive({ id: 'EXPIRED', hops: 5, maxHops: 5 })).toBe(false);
    expect(received.length).toBe(1);
    bus.destroy();
  });

  it('computes dead-reckoning coordinate shift accurately', () => {
    const dNorth = computeDeadReckoningDelta(0, 36, { widthMeters: 520, heightMeters: 360 });
    expect(dNorth.dxPct).toBeCloseTo(0, 2);
    expect(dNorth.dyPct).toBeCloseTo(-10, 1);
  });

  it('evaluates UHF 860-960MHz multi-tag portal bursts', () => {
    const s = createInitialState();
    const res = evaluateUhfPortalBurst(['VX-2026-176', 'VX-2026-999'], {
      attendees: s.attendees,
      gate: s.gates[0],
      direction: 'entry'
    });
    expect(res[0].outcome).toBe('APPROVED');
    expect(res[1].outcome).toBe('DENIED');
  });
});
