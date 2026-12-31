/**
 * Typed bridge into core/vexor-core compiled to WebAssembly (`public/vexor_core.wasm`).
 * Loads asymmetrically at boot and switches geodesy/Kalman/routing/crush math from
 * TypeScript parity fallbacks to native compiled Rust WASM instructions seamlessly.
 */

export interface VexorWasmExports {
  vexor_select_power_mode(
    batteryPct: number,
    isCharging: number,
    zoneDensityPct: number,
    sosActive: number,
    manualMode: number
  ): number;
  vexor_haversine_meters(lat1: number, lng1: number, lat2: number, lng2: number): number;
  vexor_kalman_blend(prev: number, measurement: number, accuracyMeters: number): number;
  vexor_corridor_cost(
    distanceMeters: number,
    zoneDensityPct: number,
    activeCriticalIncidents: number,
    avoidCrowds: number
  ): number;
  vexor_crush_eta_minutes(
    densityPct: number,
    thresholdPct: number,
    capacity: number,
    inflowPerMin: number,
    outflowPerMin: number
  ): number;
}

let wasmInstanceExports: VexorWasmExports | null = null;
let wasmInitPromise: Promise<boolean> | null = null;

export async function initVexorWasm(): Promise<boolean> {
  if (wasmInstanceExports) return true;
  if (wasmInitPromise) return wasmInitPromise;

  wasmInitPromise = (async () => {
    if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
      return false;
    }
    try {
      const wasmUrl = './vexor_core.wasm';
      const response = await fetch(wasmUrl, { cache: 'no-cache' });
      if (!response.ok) return false;
      const buffer = await response.arrayBuffer();
      const result = await WebAssembly.instantiate(buffer, {});
      const ex = result.instance.exports as unknown as Partial<VexorWasmExports>;
      if (
        typeof ex.vexor_haversine_meters === 'function' &&
        typeof ex.vexor_select_power_mode === 'function' &&
        typeof ex.vexor_kalman_blend === 'function' &&
        typeof ex.vexor_corridor_cost === 'function' &&
        typeof ex.vexor_crush_eta_minutes === 'function'
      ) {
        wasmInstanceExports = ex as VexorWasmExports;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  return wasmInitPromise;
}

export function isWasmActive(): boolean {
  return wasmInstanceExports !== null;
}

export function getWasmExports(): VexorWasmExports | null {
  return wasmInstanceExports;
}
