import type { PointXY, VenueAnchor, VenueZone } from '../types/vexor';
import { getWasmExports } from '../wasm/vexorWasm';

const EARTH_RADIUS_M = 6371000;
const METERS_PER_DEG_LAT = 110574;
const WALK_SPEED_MPS = 1.25;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in meters (delegates to Rust WASM when loaded).
 */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (![lat1, lng1, lat2, lng2].every((v) => Number.isFinite(v))) return 0;
  const wasm = getWasmExports();
  if (wasm) {
    return wasm.vexor_haversine_meters(lat1, lng1, lat2, lng2);
  }
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * 1D Kalman measurement blend suppressing indoor multipath spikes (Rust WASM-accelerated).
 */
export function kalmanBlend(prev: number, measurement: number, accuracyMeters: number): number {
  const wasm = getWasmExports();
  if (wasm) {
    return wasm.vexor_kalman_blend(prev, measurement, accuracyMeters);
  }
  if (!Number.isFinite(prev)) return Number.isFinite(measurement) ? measurement : 0;
  if (!Number.isFinite(measurement)) return prev;
  const acc = Math.max(1.5, Math.min(120, accuracyMeters));
  const variance = acc * acc;
  const processNoise = 16;
  const gain = Math.max(0.08, Math.min(0.92, processNoise / (processNoise + variance * 0.12)));
  return prev + gain * (measurement - prev);
}

export function venueXYToLatLng(
  xPct: number,
  yPct: number,
  anchor?: Partial<VenueAnchor> | null
): { lat: number; lng: number } {
  const lat0 = Number(anchor?.lat) || 19.076;
  const lng0 = Number(anchor?.lng) || 72.8777;
  const widthM = Number(anchor?.widthMeters) || 520;
  const heightM = Number(anchor?.heightMeters) || 360;

  const dxMeters = ((xPct - 50) / 100) * widthM;
  const dyMeters = ((50 - yPct) / 100) * heightM;
  const metersPerDegLng = 111320 * Math.max(0.1, Math.cos(toRadians(lat0)));

  return {
    lat: Number((lat0 + dyMeters / METERS_PER_DEG_LAT).toFixed(6)),
    lng: Number((lng0 + dxMeters / metersPerDegLng).toFixed(6))
  };
}

export function projectToVenueXY(lat: number, lng: number, anchor?: Partial<VenueAnchor> | null) {
  const lat0 = Number(anchor?.lat) || 19.076;
  const lng0 = Number(anchor?.lng) || 72.8777;
  const widthM = Number(anchor?.widthMeters) || 520;
  const heightM = Number(anchor?.heightMeters) || 360;

  const metersPerDegLng = 111320 * Math.max(0.1, Math.cos(toRadians(lat0)));
  const dxMeters = (lng - lng0) * metersPerDegLng;
  const dyMeters = (lat - lat0) * METERS_PER_DEG_LAT;

  const rawX = 50 + (dxMeters / widthM) * 100;
  const rawY = 50 - (dyMeters / heightM) * 100;
  const insidePerimeter = rawX >= 0 && rawX <= 100 && rawY >= 0 && rawY <= 100;

  return {
    x: Math.max(4, Math.min(96, Number(rawX.toFixed(2)))),
    y: Math.max(4, Math.min(96, Number(rawY.toFixed(2)))),
    rawX: Number(rawX.toFixed(2)),
    rawY: Number(rawY.toFixed(2)),
    distanceFromCenterMeters: Math.round(Math.hypot(dxMeters, dyMeters)),
    insidePerimeter
  };
}

export function venueDistanceMeters(aXY: PointXY, bXY: PointXY, anchor?: Partial<VenueAnchor> | null): number {
  const widthM = Number(anchor?.widthMeters) || 520;
  const heightM = Number(anchor?.heightMeters) || 360;
  const dx = ((bXY.x - aXY.x) / 100) * widthM;
  const dy = ((bXY.y - aXY.y) / 100) * heightM;
  return Math.hypot(dx, dy);
}

export function detectZone(posXY: PointXY, zones: VenueZone[], anchor?: Partial<VenueAnchor> | null) {
  if (!Array.isArray(zones) || zones.length === 0) {
    return { zone: null as VenueZone | null, inside: false, distanceMeters: 0 };
  }
  let best: VenueZone | null = null;
  let bestDist = Infinity;
  let inside = false;

  for (const z of zones) {
    const dist = venueDistanceMeters(posXY, { x: z.x, y: z.y }, anchor);
    const radiusM = Number(z.radiusMeters) || 58;
    const isInside = dist <= radiusM;
    if (isInside && (!inside || dist < bestDist)) {
      best = z;
      bestDist = dist;
      inside = true;
    } else if (!inside && dist < bestDist) {
      best = z;
      bestDist = dist;
    }
  }

  return {
    zone: best,
    inside,
    distanceMeters: Math.round(bestDist)
  };
}

export interface NearestResult<T> {
  item: T;
  distanceMeters: number;
  etaSeconds: number;
  etaLabel: string;
}

export function findNearestByGPS<T extends PointXY & { lat?: number; lng?: number }>(
  originXY: PointXY,
  candidates: T[],
  anchor: Partial<VenueAnchor> | null | undefined,
  filterFn: (item: T) => boolean = () => true
): NearestResult<T> | null {
  const originLatLng = venueXYToLatLng(originXY.x, originXY.y, anchor);
  let nearest: T | null = null;
  let minMeters = Infinity;

  for (const item of candidates) {
    if (!filterFn(item)) continue;
    const targetLatLng =
      Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ? { lat: item.lat as number, lng: item.lng as number }
        : venueXYToLatLng(item.x, item.y, anchor);
    const meters = haversineMeters(originLatLng.lat, originLatLng.lng, targetLatLng.lat, targetLatLng.lng);
    if (meters < minMeters) {
      minMeters = meters;
      nearest = item;
    }
  }

  if (!nearest) return null;
  const roundedMeters = Math.max(5, Math.round(minMeters));
  const etaSeconds = Math.max(10, Math.round(roundedMeters / WALK_SPEED_MPS));
  return {
    item: nearest,
    distanceMeters: roundedMeters,
    etaSeconds,
    etaLabel: etaSeconds < 60 ? `${etaSeconds}s` : `${Math.ceil(etaSeconds / 60)} min`
  };
}

export interface GpsFix {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
}

export function watchLiveGPS(
  onFix: (fix: GpsFix) => void,
  onError?: (err: { code: string | number; message: string }) => void
): { supported: boolean; stop: () => void } {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onError?.({ code: 'UNSUPPORTED', message: 'Geolocation API is unavailable in this browser.' });
    return { supported: false, stop: () => {} };
  }

  let watchId: number | null = null;
  try {
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy, heading, speed } = position.coords;
        onFix({
          lat: latitude,
          lng: longitude,
          accuracy: Math.round(accuracy || 0),
          heading: Number.isFinite(heading) ? Math.round(heading as number) : null,
          speed: Number.isFinite(speed) ? Number((speed as number).toFixed(1)) : null,
          timestamp: position.timestamp || Date.now()
        });
      },
      (err) => {
        const map: Record<number, string> = {
          1: 'Location permission denied. Using interactive venue GPS simulator.',
          2: 'GPS signal unavailable indoors. Using venue GPS simulator.',
          3: 'GPS fix timed out. Switching to resilient fallback.'
        };
        onError?.({
          code: err?.code || 'ERROR',
          message: map[err?.code] || err?.message || 'Unable to acquire GPS fix.'
        });
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  } catch (err) {
    onError?.({ code: 'EXCEPTION', message: err instanceof Error ? err.message : 'GPS initialization failed.' });
    return { supported: false, stop: () => {} };
  }

  return {
    supported: true,
    stop: () => {
      try {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      } catch {
        // Ignore teardown issues
      }
    }
  };
}
