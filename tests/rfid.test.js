import { describe, it, expect } from 'vitest';
import { evaluateWristbandScan, normalizeTagId } from '../src/engines/rfid.js';
import { createInitialState } from '../src/engines/store.js';

describe('RFID wristband gate validation & anti-passback', () => {
  it('normalizes tag identifiers cleanly', () => {
    expect(normalizeTagId(' vx-2026-041 \n')).toBe('VX-2026-041');
  });

  it('blocks revoked wristbands immediately', () => {
    const s = createInitialState();
    const gate = s.gates[0];
    const res = evaluateWristbandScan('VX-2026-999', {
      attendees: s.attendees,
      gate,
      direction: 'entry'
    });
    expect(res.outcome).toBe('DENIED');
    expect(res.reasonCode).toBe('REVOKED_WRISTBAND');
  });

  it('enforces anti-passback on duplicate entry unless overridden', () => {
    const s = createInitialState();
    const gate = s.gates[0];
    // VX-2026-041 starts Inside
    const blocked = evaluateWristbandScan('VX-2026-041', {
      attendees: s.attendees,
      gate,
      direction: 'entry',
      overrideAntiPassback: false
    });
    expect(blocked.outcome).toBe('WARN');
    expect(blocked.reasonCode).toBe('PASSBACK_DUPLICATE');

    const allowed = evaluateWristbandScan('VX-2026-041', {
      attendees: s.attendees,
      gate,
      direction: 'entry',
      overrideAntiPassback: true
    });
    expect(allowed.outcome).toBe('APPROVED');
  });

  it('enforces VIP tier on restricted portal', () => {
    const s = createInitialState();
    const vipGate = s.gates.find((g) => g.id === 'G-VIP');
    // VX-2026-176 is GA and Exited
    const res = evaluateWristbandScan('VX-2026-176', {
      attendees: s.attendees,
      gate: vipGate,
      direction: 'entry'
    });
    expect(res.outcome).toBe('DENIED');
    expect(res.reasonCode).toBe('TIER_MISMATCH');
  });
});
