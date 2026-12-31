import type { ManualPowerMode, PowerModeKey, RadioProfile } from '../types/vexor';
import { getWasmExports } from '../wasm/vexorWasm';

let activeWakeLock: { release: () => Promise<void>; addEventListener: (ev: string, cb: () => void) => void } | null = null;

const PROFILES: Record<PowerModeKey, RadioProfile> = {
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

export function selectRadioProfile(options: {
  batteryPct?: number;
  isCharging?: boolean;
  zoneDensityPct?: number;
  sosActive?: boolean;
  manualMode?: ManualPowerMode;
} = {}): RadioProfile {
  const { batteryPct = 85, isCharging = false, zoneDensityPct = 45, sosActive = false, manualMode = 'auto' } = options;

  const wasm = getWasmExports();
  if (wasm) {
    const manualCode = manualMode === 'low' ? 0 : manualMode === 'high' ? 2 : -1;
    const code = wasm.vexor_select_power_mode(batteryPct, isCharging ? 1 : 0, zoneDensityPct, sosActive ? 1 : 0, manualCode);
    return code === 2 ? PROFILES.high : code === 1 ? PROFILES.balanced : PROFILES.low;
  }

  let mode: PowerModeKey = 'low';
  if (sosActive) mode = 'high';
  else if (manualMode === 'low') mode = 'low';
  else if (manualMode === 'high') mode = 'high';
  else if (zoneDensityPct >= 85) mode = 'high';
  else if (!isCharging && batteryPct <= 20) mode = 'low';
  else if (zoneDensityPct < 60 && !isCharging && batteryPct <= 45) mode = 'low';
  else if (zoneDensityPct >= 65 || isCharging) mode = 'balanced';

  return PROFILES[mode];
}

export async function probeBatteryStatus(
  onUpdate: (info: { pct: number; charging: boolean; supported: boolean }) => void
): Promise<() => void> {
  const nav = navigator as unknown as {
    getBattery?: () => Promise<{
      level?: number;
      charging?: boolean;
      addEventListener: (ev: string, cb: () => void) => void;
      removeEventListener: (ev: string, cb: () => void) => void;
    }>;
  };
  if (typeof navigator === 'undefined' || typeof nav.getBattery !== 'function') {
    return () => {};
  }
  try {
    const bat = await nav.getBattery();
    const emit = () => {
      onUpdate({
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

export async function syncScreenWakeLock(shouldKeepAwake: boolean): Promise<boolean> {
  const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<typeof activeWakeLock> } }).wakeLock;
  if (typeof navigator === 'undefined' || !wl) return false;
  try {
    if (shouldKeepAwake && !activeWakeLock) {
      activeWakeLock = await wl.request('screen');
      activeWakeLock?.addEventListener('release', () => {
        activeWakeLock = null;
      });
      return true;
    }
    if (!shouldKeepAwake && activeWakeLock) {
      await activeWakeLock.release();
      activeWakeLock = null;
    }
  } catch {
    // Gracefully ignore when browser tab is backgrounded
  }
  return false;
}

export function triggerEmergencyHaptics(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180, 90, 360]);
    }
  } catch {
    // Ignore on non-haptic devices
  }
}
