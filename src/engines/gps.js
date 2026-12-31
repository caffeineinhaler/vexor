/**
 * GPS Geodesy, Venue Coordinate Projection, Geofencing & Proximity Engine.
 * Converts real WGS84 (lat, lng) coordinates into venue space (0..100% map & meters)
 * and calculates Haversine distances and walking ETAs.
 */

const EARTH_RADIUS_M = 6371000;
const METERS_PER_DEG_LAT = 110574;
const WALK_SPEED_MPS = 1.25; // Crowd-adjusted walking speed (~4.5 km/h)

export function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every((v) => Number.isFinite(v))) return 0;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Convert venue percentage coordinates (0..100) into real WGS84 latitude/longitude
 * anchored around `anchor = { lat, lng, widthMeters, heightMeters }`.
 */
export function venueXYToLatLng(xPct, yPct, anchor) {
  const lat0 = Number(anchor?.lat) || 19.076;
  const lng0 = Number(anchor?.lng) || 72.8777;
  const widthM = Number(anchor?.widthMeters) || 520;
  const heightM = Number(anchor?.heightMeters) || 360;

  const dxMeters = ((xPct - 50) / 100) * widthM;
  const dyMeters = ((50 - yPct) / 100) * heightM; // North is up (lower yPct)

  const metersPerDegLng = 111320 * Math.max(0.1, Math.cos(toRadians(lat0)));
  return {
    lat: Number((lat0 + dyMeters / METERS_PER_DEG_LAT).toFixed(6)),
    lng: Number((lng0 + dxMeters / metersPerDegLng).toFixed(6))
  };
}

/**
 * Project real WGS84 (lat, lng) into clamped venue map coordinates (0..100%)
 * and report raw meter offsets + whether the coordinate lies inside the venue perimeter.
 */
export function projectToVenueXY(lat, lng, anchor) {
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

/**
 * Euclidean distance in meters inside the calibrated venue plane.
 */
export function venueDistanceMeters(aXY, bXY, anchor) {
  const widthM = Number(anchor?.widthMeters) || 520;
  const heightM = Number(anchor?.heightMeters) || 360;
  const dx = ((bXY.x - aXY.x) / 100) * widthM;
  const dy = ((bXY.y - aXY.y) / 100) * heightM;
  return Math.hypot(dx, dy);
}

/**
 * Geofence zone detection: returns the containing zone or nearest zone with meter distance.
 */
export function detectZone(posXY, zones, anchor) {
  if (!Array.isArray(zones) || zones.length === 0) {
    return { zone: null, inside: false, distanceMeters: 0 };
  }
  let best = null;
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

/**
 * Find nearest candidate (exit gate, medical team, responder) by real Haversine / venue distance.
 */
export function findNearestByGPS(originXY, candidates, anchor, filterFn = () => true) {
  const originLatLng = venueXYToLatLng(originXY.x, originXY.y, anchor);
  let nearest = null;
  let minMeters = Infinity;

  for (const item of candidates) {
    if (!filterFn(item)) continue;
    const targetLatLng =
      Number.isFinite(item.lat) && Number.isFinite(item.lng)
        ? { lat: item.lat, lng: item.lng }
        : venueXYToLatLng(item.x, item.y, anchor);
    const meters = haversineMeters(
      originLatLng.lat,
      originLatLng.lng,
      targetLatLng.lat,
      targetLatLng.lng
    );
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

/**
 * Safe browser Geolocation watcher wrapper with graceful fallback if unavailable or denied.
 */
export function watchLiveGPS(onFix, onError) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    onError?.({ code: 'UNSUPPORTED', message: 'Geolocation API is unavailable in this browser.' });
    return { supported: false, stop: () => {} };
  }

  let watchId = null;
  try {
    watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy, heading, speed } = position.coords;
        onFix?.({
          lat: latitude,
          lng: longitude,
          accuracy: Math.round(accuracy || 0),
          heading: Number.isFinite(heading) ? Math.round(heading) : null,
          speed: Number.isFinite(speed) ? Number(speed.toFixed(1)) : null,
          timestamp: position.timestamp || Date.now()
        });
      },
      (err) => {
        const map = {
          1: 'Location permission denied. Using interactive venue GPS mode.',
          2: 'GPS signal unavailable indoors. Using venue GPS simulator.',
          3: 'GPS fix timed out. Switching to resilient fallback.'
        };
        onError?.({
          code: err?.code || 'ERROR',
          message: map[err?.code] || err?.message || 'Unable to acquire GPS fix.'
        });
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000
      }
    );
  } catch (err) {
    onError?.({ code: 'EXCEPTION', message: err?.message || 'GPS initialization failed.' });
    return { supported: false, stop: () => {} };
  }

  return {
    supported: true,
    stop: () => {
      try {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      } catch {
        // Ignore cleanup failures on torn-down contexts
      }
    }
  };
}
