import { describe, it, expect } from 'vitest';
import {
  detectZone,
  findNearestByGPS,
  haversineMeters,
  kalmanBlend,
  projectToVenueXY,
  venueXYToLatLng
} from '../src/engines/gps';

describe('GPS geodesy & venue projection', () => {
  const anchor = { lat: 19.076, lng: 72.8777, widthMeters: 520, heightMeters: 360 };

  it('computes accurate Haversine distance between center and offset point', () => {
    const p1 = venueXYToLatLng(50, 50, anchor);
    const p2 = venueXYToLatLng(75, 50, anchor);
    const d = haversineMeters(p1.lat, p1.lng, p2.lat, p2.lng);
    expect(d).toBeGreaterThan(125);
    expect(d).toBeLessThan(135);
  });

  it('Kalman filter suppresses low-accuracy multipath spikes', () => {
    const noisy = kalmanBlend(19.076, 19.08, 90);
    const crisp = kalmanBlend(19.076, 19.08, 3);
    expect(crisp).toBeGreaterThan(noisy);
  });

  it('round-trips venue XY to lat/lng and back cleanly', () => {
    const coords = venueXYToLatLng(24, 30, anchor);
    const back = projectToVenueXY(coords.lat, coords.lng, anchor);
    expect(back.insidePerimeter).toBe(true);
    expect(back.x).toBeCloseTo(24, 0);
    expect(back.y).toBeCloseTo(30, 0);
  });

  it('clamps coordinates outside venue perimeter without crashing', () => {
    const proj = projectToVenueXY(20.0, 73.5, anchor);
    expect(proj.insidePerimeter).toBe(false);
    expect(proj.x).toBe(96);
    expect(proj.y).toBe(4);
  });

  it('detects containing geofence zone accurately', () => {
    const zones = [
      { id: 'Z1', name: 'Main Stage', density: 80, capacity: 12000, areaSqm: 2600, inflowPerMin: 100, outflowPerMin: 90, gate: 'Gate B', staff: 10, response: '2m', x: 20, y: 24, radiusMeters: 78 },
      { id: 'Z2', name: 'Food Court', density: 40, capacity: 4500, areaSqm: 1400, inflowPerMin: 50, outflowPerMin: 50, gate: 'East', staff: 5, response: '3m', x: 76, y: 26, radiusMeters: 62 }
    ];
    const match = detectZone({ x: 21, y: 25 }, zones, anchor);
    expect(match.inside).toBe(true);
    expect(match.zone?.id).toBe('Z1');
  });

  it('finds nearest available responder by GPS distance', () => {
    const staff = [
      { id: 'S1', name: 'Far Unit', status: 'Active', x: 85, y: 80 },
      { id: 'S2', name: 'Busy Unit', status: 'Responding', x: 21, y: 25 },
      { id: 'S3', name: 'Near Unit', status: 'Available', x: 28, y: 30 }
    ];
    const nearest = findNearestByGPS({ x: 20, y: 24 }, staff, anchor, (s) => s.status !== 'Responding');
    expect(nearest?.item.id).toBe('S3');
    expect(nearest?.distanceMeters).toBeGreaterThan(0);
  });
});
