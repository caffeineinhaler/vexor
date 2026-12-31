/**
 * Adaptive Low-Frequency / High-Frequency Power & RF State Machine.
 * Keeps battery drain minimal during calm periods while ramping to 1 Hz GNSS,
 * UHF RAIN RFID, UWB ranging, WakeLock, and Mesh relay during surges or SOS.
 */

let activeWakeLock = null;

export function selectRadioProfile({
  batteryPct = 85,
  isCharging = false,
  zoneDensityPct = 45,
  sosActive = false,
  manualMode = 'auto' // 'auto' | 'low' | 'high'
} = {}) {
  let mode = 'low';
  if (sosActive) {
    mode = 'high';
  } else if (manualMode === 'low') {
    mode = 'low';
  } else if (manualMode === 'high') {
    mode = 'high';
  } else if (zoneDensityPct >= 85) {
    mode = 'high';
  } else if (!isCharging && batteryPct <= 20) {
    mode = 'low';
  } else if (zoneDensityPct < 60 && !isCharging && batteryPct <= 45) {
    mode = 'low';
  } else if (zoneDensityPct >= 65 || isCharging) {
    mode = 'balanced';
  }

  const profiles = {
    low: {
      mode: 'low',
      label: 'Low-Freq Eco',
      gpsIntervalMs: 20000,
      gpsAccuracyMode: 'balanced',
      rfBand: 'LF 125kHz / HF 13.56MHz On-Demand + Passive BLE',
      bleDutyPct: 10,
      meshRelayEnabled: false,
      wakeLockRecommended: false,
      estimatedDrain: '~1.4% / hr'
    },
    balanced: {
      mode: 'balanced',
      label: 'Balanced Ops',
      gpsIntervalMs: 5000,
      gpsAccuracyMode: 'balanced',
      rfBand: 'HF 13.56MHz NFC + BLE 5.3 + Standard GNSS',
      bleDutyPct: 35,
      meshRelayEnabled: true,
      wakeLockRecommended: false,
      estimatedDrain: '~3.6% / hr'
    },
    high: {
      mode: 'high',
      label: 'High-Freq Tactical',
      gpsIntervalMs: 1000,
      gpsAccuracyMode: 'high',
      rfBand: 'UHF 860–960MHz RAIN + UWB 6.5GHz + L1/L5 GNSS + Mesh',
      bleDutyPct: 100,
      meshRelayEnabled: true,
      wakeLockRecommended: true,
      estimatedDrain: '~7.8% / hr (Override active)'
    }
  };

  return profiles[mode];
}

export async function probeBatteryStatus(onUpdate) {
  if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') {
    return () => {};
  }
  try {
    const bat = await navigator.getBattery();
    const emit = () => {
      onUpdate?.({
        pct: Math.round((bat.level ?? 0.85) * 100),
        charging: Boolean(bat.charging),
        supported: true
      });
    };
    emit();
    bat.addEventListener('levelchange', emit);
    bat.addEventListener('chargingchange', emit);
    return () => {
      bat.removeEventListener('levelchange', emit);
      bat.removeEventListener('chargingchange', emit);
    };
  } catch {
    return () => {};
  }
}

export async function syncScreenWakeLock(shouldKeepAwake) {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
  try {
    if (shouldKeepAwake && !activeWakeLock) {
      activeWakeLock = await navigator.wakeLock.request('screen');
      activeWakeLock.addEventListener('release', () => {
        activeWakeLock = null;
      });
      return true;
    }
    if (!shouldKeepAwake && activeWakeLock) {
      await activeWakeLock.release();
      activeWakeLock = null;
    }
  } catch {
    // Gracefully ignore when browser tab is hidden or permission restricted
  }
  return false;
}

export function triggerEmergencyHaptics() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180, 90, 360]);
    }
  } catch {
    // Ignore on non-haptic devices
  }
}

/**
 * Notify Android or iOS native wrapper shells to reconfigure CLLocationManager / FusedLocation + NFC radios.
 */
export function notifyNativePowerMode(profile) {
  try {
    if (typeof window === 'undefined') return;
    if (window.VexorNativeBridge?.setPowerProfile) {
      window.VexorNativeBridge.setPowerProfile(profile.mode, profile.gpsIntervalMs);
    }
    if (window.webkit?.messageHandlers?.vexorNative?.postMessage) {
      window.webkit.messageHandlers.vexorNative.postMessage({
        action: 'setPowerProfile',
        mode: profile.mode,
        gpsIntervalMs: profile.gpsIntervalMs,
        meshRelayEnabled: profile.meshRelayEnabled
      });
    }
  } catch {
    // Ignore bridge errors in standard browser sessions
  }
}
