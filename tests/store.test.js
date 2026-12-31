import { describe, it, expect, beforeEach } from 'vitest';
import { SafeFlowStore } from '../src/engines/store.js';

describe('SafeFlowStore crash resilience & workflows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('recovers gracefully from corrupted localStorage payload', () => {
    localStorage.setItem('safeflow-state-v3', '{corrupted-json!!!');
    const store = new SafeFlowStore();
    expect(store.getState().zones.length).toBeGreaterThan(0);
    expect(store.getState().screen).toBe('landing');
  });

  it('triggers SOS with live GPS coordinates and assigns closest responder', () => {
    const store = new SafeFlowStore({ persist: false });
    const beforeCount = store.getState().incidents.length;
    const inc = store.triggerSOS({ category: 'Medical SOS', note: 'Need paramedic' });
    expect(store.getState().incidents.length).toBe(beforeCount + 1);
    expect(inc.severity).toBe('critical');
    expect(inc.location).toContain('GPS');
    expect(store.getState().audit[0].type).toBe('SOS');
  });

  it('queues offline RFID scans and reconciles them cleanly', () => {
    const store = new SafeFlowStore({ persist: false });
    store.getState().rfidSession.offlineMode = true;
    store.processGateScan('SF-2026-176', { gateId: 'G-A', direction: 'entry' });
    expect(store.getState().offlineScanQueue.length).toBe(1);
    const synced = store.syncOfflineScans();
    expect(synced).toBe(1);
    expect(store.getState().offlineScanQueue.length).toBe(0);
  });

  it('issues and revokes wristbands dynamically', () => {
    const store = new SafeFlowStore({ persist: false });
    const band = store.issueWristband({ name: 'Zara Kapoor', tier: 'VIP', ice: '+91 99999 00000' });
    expect(band.rfid).toMatch(/^SF-2026-/);
    store.toggleWristbandRevocation(band.rfid);
    expect(store.getState().attendees[0].status).toBe('Revoked');
  });
});
